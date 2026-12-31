import { compare, parseUTC, platforms, type Timeline, type TimelineEntry } from './archive.ts'

export interface Snapshot {
  source: string
  data: Timeline
}

// The feed can still reference the old image host. Leave captions and other text intact.
function normalizeUrl(key: string, value: unknown) {
  if (typeof value !== 'string' || !(key === 'url' || key.endsWith('_url'))) return value
  return value.replace(/^https:\/\/neuro-fanart\.pages\.dev(?=[/?#]|$)/, 'https://fanart.xiaoyuan151.top')
}

// Reject a broken refresh before missing fields can reach the cards or open viewer.
function validEntry(entry: TimelineEntry) {
  return typeof entry.id === 'string' && Object.hasOwn(platforms, entry.platform) &&
    Number.isFinite(parseUTC(entry.posted_at)) &&
    typeof entry.title === 'string' && typeof entry.text === 'string' &&
    typeof entry.author_handle === 'string' && typeof entry.author_name === 'string' &&
    Array.isArray(entry.tags) && entry.tags.every(tag => typeof tag === 'string') &&
    entry.metrics && Number.isFinite(entry.quality_score) &&
    Array.isArray(entry.images) && entry.images.every(image => typeof image.url === 'string' && image.url.length > 0)
}

// Compare the response before parsing and sorting, including edits with the same generated_at.
export function readSnapshot(source: string, previous?: Snapshot): Snapshot {
  if (previous?.source === source) return previous
  const data: Timeline = JSON.parse(source, normalizeUrl)
  if (!Array.isArray(data.entries) || !Number.isFinite(parseUTC(data.generated_at))) {
    throw new Error('Invalid timeline')
  }
  data.entries = data.entries.filter(entry => entry.ai_generated === false && entry.images.length)
  if (!data.entries.every(validEntry)) throw new Error('Invalid timeline entry')
  data.entries.sort(compare('newest'))
  return { source, data }
}
