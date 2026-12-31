from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import IsolatedAsyncioTestCase
from unittest.mock import AsyncMock, Mock

from fastapi.testclient import TestClient
from PIL import Image

from heartheartart_timeline.api import create_app
from heartheartart_timeline.bot import ArtworkReviewBot, ReviewButtons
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
            save_image(data.getvalue(), "nsfw", self.root / "pixiv", lambda _: risk)
        self.store.sync_artworks()

    async def test_review(self):
        client = TestClient(create_app(self.store))
        queue = self.store.pending_reviews()
        self.assertEqual({r["risk_level"] for r in queue}, {"low", "medium"})
        self.assertEqual(len(client.get("/api/timeline").json()["entries"]), 1)
        url = "/api/images/" + queue[0]["id"]
        self.assertEqual(client.get(url).status_code, 404)
        bot = ArtworkReviewBot(self.store, 42, {7})
        bot.wait_until_ready = AsyncMock()
        channel = AsyncMock()
        channel.send.side_effect = [Mock(id=100), Mock(id=101)]
        bot.fetch_channel = AsyncMock(return_value=channel)
        await bot.dispatch_reviews()
        await bot.dispatch_reviews()
        self.assertEqual(channel.send.await_count, 2)
        view = ReviewButtons(self.store, 42, {7})
        event = Mock(
            channel_id=42, user=Mock(id=8), message=Mock(id=100), response=AsyncMock()
        )
        await view.decide(event, True)
        self.assertEqual(client.get(url).status_code, 404)
        event.user.id = 7
        await view.decide(event, True)
        self.assertFalse(self.store.record_decision(100, 7, False))
        self.assertTrue(self.store.record_decision(101, 7, False))
        self.store.sync_artworks()
        self.assertEqual(
            client.get(url).content, self.store.storage.get(queue[0]["storage_key"])
        )
        self.assertEqual(client.get("/api/images/" + queue[1]["id"]).status_code, 404)
        self.assertEqual(len(client.get("/api/timeline").json()["entries"]), 2)
        self.assertEqual(client.get("/api/timeline?limit=0").status_code, 422)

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
