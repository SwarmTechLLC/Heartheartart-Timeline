import asyncio
import logging
from io import BytesIO

import discord
from discord.ext import tasks
from PIL import Image

from .catalog import ArtworkCatalog, open_catalog
from .settings import required_setting

logger = logging.getLogger(__name__)


def preview(data: bytes) -> BytesIO:
    output = BytesIO()
    with Image.open(BytesIO(data)) as image:
        image.thumbnail((1024, 1024))
        image.convert("RGB").save(output, "JPEG", quality=85)
    output.seek(0)
    return output


DECISIONS = {"✅": True, "❌": False}


class ArtworkReviewBot(discord.Client):
    def __init__(self, store: ArtworkCatalog, channel: int, reviewers: set[int]):
        intents = discord.Intents.none()
        intents.guild_reactions = True
        super().__init__(
            intents=intents, allowed_mentions=discord.AllowedMentions.none()
        )
        self.store = store
        self.channel_id = channel
        self.reviewers = reviewers
        self.unprepared: set[int] | None = None

    async def setup_hook(self):
        self.dispatch_reviews.start()

    async def on_raw_reaction_add(self, payload: discord.RawReactionActionEvent):
        approve = DECISIONS.get(str(payload.emoji))
        if (
            approve is None
            or payload.channel_id != self.channel_id
            or payload.user_id not in self.reviewers
            or (self.user and payload.user_id == self.user.id)
            or (payload.member and payload.member.bot)
        ):
            return

        args = (payload.message_id, payload.user_id, approve)
        if self.store.record_decision(*args):
            result = "Image approved" if approve else "Image rejected"
        else:
            removal = self.store.decide_removal(*args)
            if removal is None:
                return
            result = f"DMCA {removal['id']} " + ("approved" if approve else "rejected")
            if approve:
                target = removal["artwork_id"]
                result += (
                    f" · hidden {target}" if target else " · manual removal required"
                )

        if self.unprepared is not None:
            self.unprepared.discard(payload.message_id)
        message = self.get_partial_messageable(self.channel_id).get_partial_message(
            payload.message_id
        )
        await message.edit(
            content=f"{payload.emoji} {result} by {payload.user_id}",
            attachments=[],
            view=None,
        )

    async def send_image(self, channel, row):
        data = await asyncio.to_thread(self.store.storage.get, row["storage_key"])
        file = discord.File(
            await asyncio.to_thread(preview, data), filename="SPOILER_review.jpg"
        )
        message = await channel.send(
            f"Image · {row['platform']} · {row['risk_level']} risk · {row['id']}\n"
            "✅ Publish · ❌ Reject",
            file=file,
        )
        self.store.record_dispatch(row["id"], message.id)
        return message

    async def send_removal(self, channel, row):
        target = row["artwork_id"] or "No matching artwork · manual follow-up required"
        details = (
            f"Name: {row['name']}\nEmail: {row['email']}\n"
            f"Work reference: {row['work_url']}\n\nStatement:\n{row['statement']}"
        )
        message = await channel.send(
            f"DMCA · {row['id']}\nTarget: {target}\n"
            "✅ Approve removal · ❌ Reject request",
            file=discord.File(BytesIO(details.encode()), filename="request.txt"),
        )
        self.store.dispatch_removal(row["id"], message.id)
        return message

    async def prepare_message(self, message, existing=False):
        try:
            if existing:
                await message.edit(view=None)
            for emoji in DECISIONS:
                await message.add_reaction(emoji)
        except discord.NotFound:
            logger.warning("Review message %s is unavailable", message.id)
        except discord.HTTPException:
            logger.exception("Could not add reactions to %s", message.id)
            return False
        return True

    @tasks.loop(seconds=20)
    async def dispatch_reviews(self):
        await self.wait_until_ready()
        try:
            if self.unprepared is None:
                self.unprepared = self.store.open_message_ids()
            for message_id in self.unprepared.copy():
                partial = self.get_partial_messageable(self.channel_id)
                message = partial.get_partial_message(message_id)
                if await self.prepare_message(message, existing=True):
                    self.unprepared.discard(message_id)

            channel = None
            for pending, send in (
                (self.store.pending_removals, self.send_removal),
                (self.store.pending_reviews, self.send_image),
            ):
                for row in pending():
                    if channel is None:
                        channel = await self.fetch_channel(self.channel_id)
                    try:
                        message = await send(channel, row)
                        if not await self.prepare_message(message):
                            self.unprepared.add(message.id)
                    except Exception:
                        logger.exception("Failed to dispatch %s", row["id"])
        except Exception:
            logger.exception("Review queue unavailable")


if __name__ == "__main__":
    bot = ArtworkReviewBot(
        open_catalog(),
        int(required_setting("DISCORD_REVIEW_CHANNEL_ID")),
        {int(value) for value in required_setting("DISCORD_REVIEWER_IDS").split(",")},
    )
    bot.run(required_setting("DISCORD_BOT_TOKEN"))
