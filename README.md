# Heartheartart Timeline

With Chrome and uv installed, run `uv run main.py` from the repository root.
Sign in in each tab as needed. Press Enter in the terminal to close Chrome.
The six tabs share the persistent `data/browser-profile/` directory. Each site manages
its own session. Use only one running instance per profile.

Pixiv opens followed illustrations, Discord opens direct messages, Bilibili
opens the dynamic feed, and Skeb and VGen open their home pages. These five
use interactive login. Set both `HHA_X_USERNAME` and `HHA_X_PASSWORD` to enable
automatic X sign-in, or sign in manually on X Home.

At the terminal prompt, replace SITE with x, pixiv, skeb, vgen, discord,
bilibili or all. A blank line closes the browser.

- `login SITE` opens the sign-in page or dialog. Finish authentication in
  Chrome before searching. Skeb uses X authorization.
- `search SITE QUERY` opens results in the existing tab. For example,
  `search pixiv night sky` searches Pixiv artwork. `search all night sky`
  sends the query to every service. Select a Discord server or DM in Chrome
  first to search messages there.
- `home SITE` returns to the starting page.

## Search downloads

Run `download pixiv night sky` or `download all night sky` at the prompt.
This starts a new search, scrolls through results and follows recognized
next-page controls. Sign in first and select a Discord conversation if needed.
The scan stops after five idle checks without a next page or 500 scan steps.
It collects rendered img elements from the results, including previews, without
opening individual posts. CSS backgrounds, canvas, videos, hidden content and
images without available response bytes are skipped. Chrome still loads the
resources needed to display the page. Only static PNGs are saved (first frame
for animated images).

The local filter skips common UI assets, tiny previews, extreme aspect ratios,
nearly blank images and duplicate pixels. It limits input to 25 MB and 32 MP.
In `data/artworks/<site>/`, `unflagged` means no local warning, not verified safe.
The local check uses nearby labels and a color heuristic. It can miss risky
images and flag harmless ones.

Set `HHA_GEMINI_API_KEY` before launching to enable Gemini 3.1 Flash-Lite review.
Use a free-tier project to avoid paid usage. The app cannot enforce billing.
Only flagged images are sent to Google as JPEG previews up to 512 pixels,
including flagged Discord images if selected. Leave the key unset for local
processing only. Gemini verdicts go to `accepted` or `nsfw`. Missing keys,
blocked replies, quota errors and uncertain results leave files in `pending`.
Repeat the download to retry pending images encountered again.

## Storage and moderation

Run all processes from the repository root with the same storage settings.
Downloads are saved locally and indexed after each site's download. Run
`uv run python -m heartheartart_timeline.catalog` to index existing downloads
or resume an interrupted sync. Keep data/artworks/heartheartart.sqlite3 with the images.
It records Discord message IDs, reviewer IDs and final decisions.

For an optional S3-compatible mirror set HHA_STORAGE_BUCKET, AWS_ACCESS_KEY_ID,
AWS_SECRET_ACCESS_KEY and AWS_DEFAULT_REGION. Set HHA_STORAGE_ENDPOINT_URL for
non-AWS providers. Use a private bucket. Run the catalog command before
switching readers to object storage. All risk levels are mirrored. Reads
use the configured bucket, and local files remain available on disk.

Gemini LOW and MEDIUM results wait for human review. Set HHA_DISCORD_BOT_TOKEN,
HHA_DISCORD_REVIEW_CHANNEL_ID and HHA_DISCORD_REVIEWER_IDS (comma-separated numeric
user IDs). Invite the bot to a private review channel with View Channel,
Send Messages and Attach Files permissions. Start one worker in its own shell.

```sh
uv run python -m heartheartart_timeline.bot
```

The bot checks the queue every 20 seconds and sends spoiler previews.
Approve publishes the image and Reject keeps it private. The first authorized
decision wins. Without the bot, queued images stay private. Unflagged and
Gemini SAFE images publish automatically. NSFW and pending images stay hidden.
Without a Gemini key, locally flagged images stay pending.

## Local timeline

```sh
uv run uvicorn heartheartart_timeline.api:app --factory --host 127.0.0.1
```

GET /api/timeline?limit=100&offset=0 returns newest downloads first (maximum
500 per page). GET /api/images/{image_id} returns a published PNG or 404.
See http://127.0.0.1:8000/docs. The read API has no authentication. Keep it
local, especially when downloading from private conversations. Never serve
the downloads directory directly.

In a separate terminal run `cd frontend`, `npm ci`, then
`NEXT_PUBLIC_HHA_TIMELINE_URL=/api/timeline npm run dev` to preview the latest page
at http://127.0.0.1:3000.
The default frontend feed stays unchanged. The feed uses download time,
blank credits and local image links because the scraper lacks post metadata.
The frontend's AI flag defaults to false and does not certify provenance.

## Upgrading configuration

Export the variables in .env.example as needed. Python reads the process
environment. HHA_ names take priority over the previous unprefixed names,
including S3_BUCKET and S3_ENDPOINT_URL for storage. AWS SDK variables
retain their standard names. The frontend accepts NEXT_PUBLIC_TIMELINE_URL
as a fallback.

Existing downloads/ and .profile/ directories take precedence over new
paths. Stop old processes and back up the database before upgrading.
Opening an existing catalog.sqlite3 migrates the images table to artworks
in one transaction and preserves the filename and review history.
The timeline API returns storage_key alongside the legacy r2_key.
