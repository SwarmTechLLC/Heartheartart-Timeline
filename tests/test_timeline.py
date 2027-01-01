from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, Mock, call

import discord
from fastapi.testclient import TestClient
from PIL import Image

from heartheartart_timeline.api import create_app
from heartheartart_timeline.bot import ArtworkReviewBot
from heartheartart_timeline.catalog import ArtworkCatalog
from heartheartart_timeline.images import save_image
from heartheartart_timeline.storage.local import LocalStorage
from heartheartart_timeline.storage.objects import ObjectStorage


class TimelineTests(IsolatedAsyncioTestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.store = ArtworkCatalog(self.root, LocalStorage(self.root))
        for i, risk in enumerate(["low", "medium", "pending", "nsfw", "accepted"]):
            data = BytesIO()
            Image.linear_gradient("L").resize((200 + i, 200)).save(data, "PNG")
            save_image(
                data.getvalue(), "nsfw", self.root / "pixiv", lambda _, r=risk: r
            )
        self.store.sync_artworks()

    def test_public_links_and_internal_routes(self):
        client = TestClient(create_app(self.store))
        self.assertEqual(client.get("/api/timeline").status_code, 404)
        entry = client.get("/timeline").json()["entries"][0]
        url = entry["images"][0]["url"]
        self.assertEqual(url, f"/api/images/{entry['id']}")
        self.assertEqual(client.get(url.removeprefix("/api")).status_code, 200)

    async def dispatch(self, count):
        self.bot = ArtworkReviewBot(self.store, 42, {7})
        self.assertTrue(self.bot.intents.guild_reactions)
        self.bot.wait_until_ready = AsyncMock()
        self.messages = {i: AsyncMock(id=i) for i in range(100, 100 + count)}
        channel = AsyncMock()
        channel.send.side_effect = list(self.messages.values())
        self.bot.fetch_channel = AsyncMock(return_value=channel)
        partial = Mock()
        partial.get_partial_message.side_effect = self.messages.__getitem__
        self.bot.get_partial_messageable = Mock(return_value=partial)
        await self.bot.dispatch_reviews()
        await self.bot.dispatch_reviews()
        self.assertEqual(channel.send.await_count, count)
        for message in self.messages.values():
            self.assertEqual(
                message.add_reaction.await_args_list, [call("✅"), call("❌")]
            )
        return channel

    async def react(self, message_id, emoji, user=7, channel=42, is_bot=False):
        await self.bot.on_raw_reaction_add(
            Mock(
                message_id=message_id,
                emoji=emoji,
                user_id=user,
                channel_id=channel,
                member=Mock(bot=is_bot),
            )
        )

    async def test_removal_decisions(self):
        client = TestClient(create_app(self.store))
        entry = client.get("/timeline").json()["entries"][0]
        fields = {
            "name": "Ada",
            "email": "a@example.org",
            "work_url": entry["source_url"],
            "statement": "@everyone " + "x" * 5000,
        }
        self.assertEqual(
            client.post("/dmca", json={**fields, "name": " "}).status_code, 422
        )
        first = client.post("/dmca", json=fields)
        self.assertEqual(first.status_code, 202)
        self.assertTrue(first.json()["ok"])
        second = client.post(
            "/dmca", json={**fields, "artwork_id": entry["id"], "work_url": "original"}
        )
        self.assertNotEqual(first.json()["id"], second.json()["id"])
        client.post("/dmca", json={**fields, "work_url": "unmatched"})
        channel = await self.dispatch(5)
        notice = channel.send.await_args_list[0]
        self.assertIn(first.json()["id"], notice.args[0])
        self.assertIn(entry["id"], notice.args[0])
        self.assertNotIn("@everyone", notice.args[0])
        self.assertIn(fields["statement"], notice.kwargs["file"].fp.read().decode())
        url = entry["source_url"].removeprefix("/api")
        await self.react(100, "✅", user=8)
        await self.react(100, "❌")
        await self.react(100, "✅")
        await self.react(102, "✅")
        self.assertIn("manual", self.messages[102].edit.await_args.kwargs["content"])
        self.assertEqual(client.get(url).status_code, 200)
        self.bot.store = ArtworkCatalog(self.root, LocalStorage(self.root))
        await self.react(101, "✅")
        await self.react(101, "❌")
        self.messages[101].edit.assert_awaited_once()
        self.store.sync_artworks()
        self.assertEqual(client.get(url).status_code, 404)
        self.assertEqual(client.get("/timeline").json()["entries"], [])
        with self.store.connect() as db:
            rows = db.execute(
                "SELECT status, reviewer_discord_id FROM removal_requests ORDER BY created_at"
            ).fetchall()
        self.assertEqual(
            [tuple(r) for r in rows],
            [("rejected", 7), ("approved", 7), ("approved", 7)],
        )

    async def test_resume_existing_review_after_reaction_error(self):
        await self.dispatch(2)
        bot = ArtworkReviewBot(self.store, 42, {7})
        bot.wait_until_ready = AsyncMock()
        bot.get_partial_messageable = self.bot.get_partial_messageable
        bot.fetch_channel = AsyncMock()
        old = self.messages[100]
        old.add_reaction.reset_mock()
        old.add_reaction.side_effect = [
            discord.HTTPException(Mock(status=503, reason="unavailable"), "retry"),
            None,
            None,
        ]
        with self.assertLogs("heartheartart_timeline.bot", level="ERROR"):
            await bot.dispatch_reviews()
        await bot.dispatch_reviews()
        await bot.dispatch_reviews()
        bot.fetch_channel.assert_not_awaited()
        old.edit.assert_awaited_with(view=None)
        self.assertEqual(
            old.add_reaction.await_args_list, [call("✅"), call("✅"), call("❌")]
        )

    async def test_review(self):
        client = TestClient(create_app(self.store))
        queue = self.store.pending_reviews()
        self.assertEqual({r["risk_level"] for r in queue}, {"low", "medium"})
        self.assertEqual(len(client.get("/timeline").json()["entries"]), 1)
        url = "/images/" + queue[0]["id"]
        self.assertEqual(client.get(url).status_code, 404)
        await self.dispatch(2)
        await self.react(100, "✅", user=8)
        await self.react(100, "✅", channel=43)
        await self.react(100, "✅", is_bot=True)
        await self.react(100, "👍")
        self.assertEqual(client.get(url).status_code, 404)
        await self.react(100, "✅")
        await self.react(100, "❌")
        self.messages[100].edit.assert_awaited_once()
        self.assertFalse(self.store.record_decision(100, 7, False))
        await self.react(101, "❌")
        self.assertFalse(self.store.record_decision(101, 7, True))
        self.store.sync_artworks()
        self.assertEqual(
            client.get(url).content, self.store.storage.get(queue[0]["storage_key"])
        )
        self.assertEqual(client.get("/images/" + queue[1]["id"]).status_code, 404)
        self.assertEqual(len(client.get("/timeline").json()["entries"]), 2)
        self.assertEqual(client.get("/timeline?limit=0").status_code, 422)

    def test_object_store(self):
        s3 = Mock()
        remote = ArtworkCatalog(self.root, ObjectStorage(s3, "private"), mirror=True)
        remote.sync_artworks()
        remote.sync_artworks()
        self.assertEqual(s3.put_object.call_count, 5)
        item = remote.published_artworks(1, 0)[0]
        data = self.store.storage.get(item["storage_key"])
        s3.get_object.return_value = {"Body": BytesIO(data)}
        self.assertEqual(remote.storage.get(item["storage_key"]), data)
        s3.get_object.assert_called_once_with(Bucket="private", Key=item["storage_key"])
