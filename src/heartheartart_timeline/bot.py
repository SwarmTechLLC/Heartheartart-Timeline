import asyncio
import logging
from io import BytesIO

import discord
from discord.ext import tasks
from PIL import Image

from .settings import required_setting
from .catalog import ArtworkCatalog, open_catalog


def preview(data: bytes) -> BytesIO:
    output = BytesIO()
    with Image.open(BytesIO(data)) as image:
        image.thumbnail((1024, 1024))
        image.convert("RGB").save(output, "JPEG", quality=85)
    output.seek(0)
    return output


class ReviewButtons(discord.ui.View):
    def __init__(self, store: ArtworkCatalog, channel: int, reviewers: set[int]):
        super().__init__(timeout=None)
        self.store = store
        self.channel = channel
        self.reviewers = reviewers

    async def decide(self, interaction: discord.Interaction, approve: bool):
        if (
            interaction.channel_id != self.channel
            or interaction.user.id not in self.reviewers
        ):
            await interaction.response.send_message(
                "Reviewer access required.", ephemeral=True
            )
            return
        changed = self.store.record_decision(
            interaction.message.id, interaction.user.id, approve
        )
        if not changed:
            await interaction.response.send_message(
                "Review already closed or unavailable.", ephemeral=True
            )
            return
        result = "Approved" if approve else "Rejected"
        await interaction.response.edit_message(
            content=f"{result} by {interaction.user.id}", attachments=[], view=None
        )

    @discord.ui.button(
        label="Approve", custom_id="timeline:approve", style=discord.ButtonStyle.success
    )
    async def approve(self, interaction, button):
        await self.decide(interaction, True)

    @discord.ui.button(
        label="Reject", custom_id="timeline:reject", style=discord.ButtonStyle.danger
    )
    async def reject(self, interaction, button):
        await self.decide(interaction, False)


class ArtworkReviewBot(discord.Client):
    def __init__(self, store: ArtworkCatalog, channel: int, reviewers: set[int]):
        super().__init__(intents=discord.Intents.none())
        self.store = store
        self.channel_id = channel
        self.reviewers = reviewers

    async def setup_hook(self):
        self.add_view(ReviewButtons(self.store, self.channel_id, self.reviewers))
        self.dispatch_reviews.start()

    @tasks.loop(seconds=20)
    async def dispatch_reviews(self):
        await self.wait_until_ready()
        try:
            rows = self.store.pending_reviews()
            if not rows:
                return
            channel = await self.fetch_channel(self.channel_id)
            for row in rows:
                try:
                    data = await asyncio.to_thread(
                        self.store.storage.get, row["storage_key"]
                    )
                    file = discord.File(
                        await asyncio.to_thread(preview, data),
                        filename="SPOILER_review.jpg",
                    )
                    message = await channel.send(
                        f"{row['platform']} · {row['risk_level']} risk · {row['id']}",
                        file=file,
                        view=ReviewButtons(self.store, self.channel_id, self.reviewers),
                    )
                    self.store.record_dispatch(row["id"], message.id)
                except Exception:
                    logging.exception("Failed to dispatch %s", row["id"])
        except Exception:
            logging.exception("Review queue unavailable")


if __name__ == "__main__":
    bot = ArtworkReviewBot(
        open_catalog(),
        int(required_setting("DISCORD_REVIEW_CHANNEL_ID")),
        {int(value) for value in required_setting("DISCORD_REVIEWER_IDS").split(",")},
    )
    bot.run(required_setting("DISCORD_BOT_TOKEN"))
