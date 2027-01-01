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

Set `STORAGE_BACKEND=local` to keep all files on disk even when R2 keys are set.
For Cloudflare R2 set `STORAGE_BACKEND=r2`, `R2_BUCKET_NAME`, `R2_ENDPOINT_URL`,
`R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`. Use a private bucket. Run the catalog command before
switching readers to object storage. All risk levels are mirrored. Reads
use the configured bucket, and local files remain available on disk.

Gemini LOW and MEDIUM results wait for human review. Set DISCORD_BOT_TOKEN,
HHA_DISCORD_REVIEW_CHANNEL_ID and HHA_DISCORD_REVIEWER_IDS (comma-separated numeric
user IDs). Invite the bot to a private review channel with View Channel,
Send Messages, Attach Files, Read Message History and Add Reactions permissions.
Restrict the channel to reviewers because removal requests include personal
contact information. Start one worker in its own shell.

```sh
uv run python -m heartheartart_timeline.bot
```

The bot checks both queues every 20 seconds. Only configured reviewers in
the review channel can decide. The first authorized reaction wins.

| Review | ✅ | ❌ |
| --- | --- | --- |
| Image with spoiler preview | Publish artwork | Keep artwork private |
| DMCA with request.txt | Hide linked artwork | Leave visibility unchanged |

The bot removes attachments from the message after a decision. Request details
and decisions remain in SQLite. Approved removals exclude the artwork from
the timeline and image API while retaining the file. Requests with no matching
artwork ID or image URL require manual follow-up if approved.

Without the bot, requests stay queued and queued images stay private. Unflagged and
Gemini SAFE images publish automatically. NSFW and pending images stay hidden.
Without a Gemini key, locally flagged images stay pending.

## Local timeline

```sh
uv run uvicorn heartheartart_timeline.api:app --factory --host 127.0.0.1
```

GET /timeline?limit=100&offset=0 returns newest downloads first (maximum
500 per page). GET /images/{image_id} returns a published PNG or 404.
See http://127.0.0.1:8000/docs. The read API has no authentication. Keep it
local, especially when downloading from private conversations. Never serve
the downloads directory directly.

In a separate terminal run `cd frontend`, `npm ci`, then
`npm run dev` to preview the latest page
at http://127.0.0.1:3000.
The development server strips the public /api prefix. The feed uses download time,
blank credits and local image links because the scraper lacks post metadata.
The frontend's AI flag defaults to false and does not certify provenance.

## Docker Compose

The site name in `Gymbagfile` is `heartheart.art`. Point the site's DNS
to the host and allow inbound TCP ports 80 and 443 for automatic HTTPS.
Run `docker compose up --build -d` from the repository root. Compose reads
`.env` automatically. See `.env.example` for the available keys.

Gymbag serves the frontend at / and strips /api from requests to FastAPI.
The browser reads /api/timeline and /api/images/{image_id}. POST /api/dmca
queues removal requests locally and returns a reference ID.
Gymbag's site-wide `verify 3` challenges AI crawlers and suspicious clients
on all routes, including /api. Only Gymbag publishes ports. Keep the
`gymbag-certs` volume across restarts to preserve certificates and state.

Run interactive Chrome on the host with `uv run --env-file .env main.py`.
Compose shares `data/artworks` with the host. For legacy downloads, set
`HHA_ARTWORK_DIR=./downloads` in .env for Compose. Index existing files with
`docker compose run --rm api python -m heartheartart_timeline.catalog`.
The catalog uses SQLite. The reserved `POSTGRES_*` keys have no effect.

After configuring the three Discord settings above, start the optional bot
with `docker compose --profile review up --build`. Stop the stack with
`docker compose --profile review down`.

GitHub Actions runs both test suites, builds the backend and web images,
and checks the homepage and proxied timeline on pushes, pull requests and
manual runs. Images stay on the runner.

## Upgrading configuration

For host commands, export variables or use `uv run --env-file .env`.
`DISCORD_BOT_TOKEN` takes priority over `HHA_DISCORD_BOT_TOKEN`.
Host processes still support legacy S3 configuration with HHA_STORAGE_BUCKET
and HHA_STORAGE_ENDPOINT_URL (or S3_BUCKET and S3_ENDPOINT_URL) and AWS SDK
credentials when STORAGE_BACKEND and R2 settings are absent.

Existing downloads/ and .profile/ directories take precedence over new
paths. Stop old processes and back up the database before upgrading.
Opening an existing catalog.sqlite3 migrates the images table to artworks
in one transaction and preserves the filename and review history.
The timeline API returns storage_key alongside the legacy r2_key.
