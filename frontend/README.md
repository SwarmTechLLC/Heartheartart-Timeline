# Heartheartart Timeline

A Next.js App Router site for the latest Neuro-sama and Evil Neuro fanart. Next.js prerenders the page with React 19 and TypeScript. The browser loads the latest artwork and restores filters and preferences. The interface uses custom CSS, locally bundled fonts, and custom SVG icons.

## Run locally

Use Node.js 22.13 or later and npm.

```sh
npm ci
npm run dev
```

Open [the development site](http://127.0.0.1:3000). To use the [local Python API](../README.md#local-timeline), start it on port 8000 and run `NEXT_PUBLIC_HHA_TIMELINE_URL=/api/timeline npm run dev`. The development server proxies `/api/` requests to that API. Static builds have no proxy. Next.js embeds any `NEXT_PUBLIC_HHA_TIMELINE_URL` override at build time.

By default, the browser fetches [the latest timeline](https://fanart.xiaoyuan151.top/timeline.json) directly, validates the response, and sorts the artwork. The feed must allow cross-origin requests from the site. If the first request fails, visitors can retry. Tests use `timeline-sample.json` as a local fixture.

## Verify and build

```sh
npm test
npm run preview
```

`npm test` runs `npm run build` first, which type-checks and exports the static site to `dist`. The Node tests cover snapshot cleanup, filters, metric parsing, sorting, locale detection, localized formatting, featured artwork selection across time zones, direct timeline fetching, and the built policy files. `npm run preview` serves the export at the local address printed in the terminal.

## Deploy to Cloudflare Pages

Use `npm run build` as the build command and `dist` as the output directory. Deploy the complete contents of `dist`, including `_headers`, which applies the image usage opt-outs to all static responses. This site requires no Workers, Pages Functions, API keys, or environment variables.

## Browsing posts

- Gallery is the default. Sort by newest first, oldest first, or highest quality score. Timeline groups posts by day. Sorting by score ranks posts within each day, with the newest day first.
- Choose one character or select All to clear the character filter. You can select multiple platforms and use the Artists picker to check individual accounts. Each group and text search apply together. Counts reflect the other filters.
- Open an artist’s daily timeline by selecting their name on a card, in the viewer, on the banner, or in the picker. The timeline takes precedence over the main author selection until you return. Character, platform, and search filters remain active.
- The URL reflects the filters and search without creating history entries. For example, `?characters=neuro&platforms=pixiv,x&q=sky` restores a filtered view. Older links with several characters keep the first recognized character. Each selected account gets an `authors=platform:handle` parameter. Entering or leaving an `?author=platform:handle` timeline creates a browser history entry.
- Visible tabs check the feed every minute and recheck stale data on focus or return. Failed background requests leave the last successful snapshot in place. An open viewer follows updates to its post and closes if the post disappears.
- The UI excludes entries marked as AI-generated and entries without images. Artist counts use platform and handle. Feed timestamps without offsets are read as UTC. Dates, daily counts, and jump links use the selected time zone, which defaults to the browser’s zone and is saved under `timezone`.
- The banner shows the first image from the newest post on the selected calendar day. If there are no matches, it checks today in UTC, then falls back to the latest post overall. The title opens that image in the viewer.
- The interface follows the browser’s preferred supported language, defaulting to English. The globe menu offers English, Simplified Chinese, Traditional Chinese, Japanese, Ukrainian, and Korean. Choosing a language saves it under `language` in local storage. Choosing “Use browser language” clears the override. Original captions and artist names are preserved.
- The full-resolution link opens the selected image. Dimensions come from the loaded image, and file sizes come from the feed.
- Use `/` to focus search. In the viewer, use the arrow keys, swipe, or select a thumbnail. Escape closes the viewer.

## Image use and attribution

All images remain the property of their respective creators. Each artwork links back to its original post. The site strictly prohibits image collection for AI training, including fine-tuning and LoRA training. Legitimate bulk downloads for personal archival, offline viewing, backups, fan collections, and other non-training purposes are permitted.
