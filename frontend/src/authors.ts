import { parseUTC, type Platform, type TimelineEntry } from './archive.ts'

export function authorKey(entry: Pick<TimelineEntry, 'platform' | 'author_handle'>) {
  return entry.platform + ':' + entry.author_handle
}

export interface Author {
  key: string
  platform: Platform
  handle: string
  name: string
  count: number
  earliest: string
  latest: string
}

export function indexAuthors(entries: readonly TimelineEntry[]) {
  const authors = new Map<string, Author>()
  for (const entry of entries) {
    const key = authorKey(entry)
    const author = authors.get(key)
    const handle = entry.author_handle.replace(/^@/, '')
    const name = entry.author_name || '@' + handle
    const posted = entry.posted_at
    if (!author) {
      authors.set(key, { key, platform: entry.platform, handle, name, count: 1, earliest: posted, latest: posted })
      continue
    }
    author.count++
    const time = parseUTC(posted)
    if (time < parseUTC(author.earliest)) author.earliest = posted
    if (time > parseUTC(author.latest)) {
      author.latest = posted
      author.name = name
    }
  }
  return authors
}

const profiles: Record<Platform, string> = {
  discord: 'https://discord.com/users/', vgen: 'https://vgen.co/', skeb: 'https://skeb.jp/@',
  pixiv: 'https://www.pixiv.net/users/',
  x: 'https://x.com/',
  bilibili: 'https://space.bilibili.com/',
  telegram: 'https://t.me/',
}

export function profileUrl({ platform, handle }: Author) {
  return profiles[platform] + encodeURIComponent(handle)
}
