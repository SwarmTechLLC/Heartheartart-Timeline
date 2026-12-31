export const platforms = { pixiv: 'Pixiv', x: 'X', bilibili: 'Bilibili', telegram: 'Telegram', discord: 'Discord', vgen: 'VGen', skeb: 'Skeb' }
export type Platform = keyof typeof platforms
export const characterIds = { neuro: 'Neuro-sama', evil: 'Evil Neuro' } as const
export type SelectedCharacter = typeof characterIds[keyof typeof characterIds]
export type Character = 'All' | SelectedCharacter
export type Sort = 'newest' | 'oldest' | 'quality'
export type Metrics = {
  likes?: number | null
  bookmarks?: number | null
  views?: number | string | null
  reposts?: number | null
  coins?: number | null
}
export interface ArchiveImage {
  url: string
  r2_key: string
  original_url: string
  bytes: number
  sha256: string
}
export interface TimelineEntry {
  id: string
  platform: Platform
  platform_id: string
  posted_at: string
  author_name: string
  author_handle: string
  title: string
  text: string
  source_url: string
  tags: string[]
  ai_generated: boolean
  metrics: Metrics
  quality_score: number
  images: ArchiveImage[]
}
export interface Timeline {
  version: number
  generated_at: string
  entries: TimelineEntry[]
  total_bytes: number
}

export function localTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch { return 'UTC' }
}

// Normalize the feed's ISO variants before parsing. Never let Date.parse infer local time.
export function parseUTC(value: string): number {
  if (typeof value !== 'string') return NaN
  const match = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::(\d{2})(?:\.(\d+))?)?)?(Z|[+-]\d{2}:?\d{2})?$/i.exec(value.trim())
  if (!match) return NaN
  const [, day, time = '00:00', seconds = '00', fraction = '', zone = 'Z'] = match
  // Date.parse can silently roll e.g. February 30 into the next month.
  const dayOfMonth = Number(day.slice(8))
  if (dayOfMonth > 28 && new Date(day + 'T00:00:00Z').getUTCDate() !== dayOfMonth) return NaN
  const offset = zone.toUpperCase().replace(/^([+-]\d{2})(\d{2})$/, '$1:$2')
  const millis = fraction.slice(0, 3).padEnd(3, '0')
  return Date.parse(`${day}T${time}:${seconds}.${millis}${offset}`)
}

const calendars = new Map<string, Intl.DateTimeFormat>()
export function dayKey(value: string | number, timeZone: string) {
  const timestamp = typeof value === 'number' ? value : parseUTC(value)
  if (!Number.isFinite(timestamp)) return 'unknown'
  const calendar = calendars.get(timeZone) ?? new Intl.DateTimeFormat('en', {
    year: 'numeric', month: '2-digit', day: '2-digit', timeZone,
  })
  calendars.set(timeZone, calendar)
  const parts = calendar.formatToParts(timestamp)
  const part = (type: string) => parts.find(p => p.type === type)!.value
  return `${part('year').padStart(4, '0')}-${part('month')}-${part('day')}`
}

export function groupByDay(entries: readonly TimelineEntry[], timeZone: string, sort: Sort) {
  const groups = new Map<string, TimelineEntry[]>()
  for (const entry of entries) {
    const day = dayKey(entry.posted_at, timeZone)
    const group = groups.get(day)
    if (group) group.push(entry)
    else groups.set(day, [entry])
  }
  // Quality ranks posts within a day, never one day against another.
  const byPost = compare(sort)
  for (const group of groups.values()) group.sort(byPost)
  return [...groups].sort(([a], [b]) => sort === 'oldest' ? a.localeCompare(b) : b.localeCompare(a))
}

// Prefer the selected calendar day, then today's UTC date, then the newest available post.
export function selectFeaturedEntry(entries: readonly TimelineEntry[], now = new Date(), timeZone = localTimeZone()) {
  let selected: TimelineEntry | undefined
  let bestRank = -1
  let latest = -Infinity
  const today = dayKey(now.getTime(), timeZone)
  const utcDay = dayKey(now.getTime(), 'UTC')
  for (const entry of entries) {
    if (entry.ai_generated || !entry.images[0]?.url) continue
    const timestamp = parseUTC(entry.posted_at)
    if (!Number.isFinite(timestamp)) continue
    const rank = dayKey(timestamp, timeZone) === today ? 2 : dayKey(timestamp, 'UTC') === utcDay ? 1 : 0
    if (rank > bestRank || (rank === bestRank && timestamp > latest)) {
      selected = entry
      bestRank = rank
      latest = timestamp
    }
  }
  return selected
}

// The third variant in this set shows the unobstructed illustration.
const covers: Record<string, number> = { 'pixiv:153813143': 2 }
export function coverIndex(entry: TimelineEntry) {
  const index = covers[entry.id]
  return entry.images[index] ? index : 0
}

export function cleanCaption(text: string) {
  return text.replace(/\[图片\]/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
}
export function displayTitle(entry: TimelineEntry, untitled = 'Untitled Artwork') {
  if (entry.title.trim()) return entry.title.trim()
  const line = cleanCaption(entry.text).replace(/https?:\/\/\S+|#[\p{L}\p{M}\p{N}_-]+/gu, '').trim().split('\n')[0]
  if (!line) return untitled
  const chars = [...line.trim()]
  return chars.length > 80 ? chars.slice(0, 79).join('') + '…' : line.trim()
}

export function numericMetric(value: Metrics['views']) {
  if (typeof value === 'number') return value
  const match = value?.replace(/,/g, '').trim().match(/^([\d.]+)\s*([kmb]?)$/i)
  if (!match || !Number.isFinite(Number(match[1]))) return null
  const units: Record<string, number> = { K: 1e3, M: 1e6, B: 1e9 }
  return Math.round(Number(match[1]) * (units[match[2].toUpperCase()] ?? 1))
}
const compact = new Map<string, Intl.NumberFormat>()
export function metric(value: Metrics['views'], locale = 'en') {
  const n = numericMetric(value)
  if (n == null) return '—'
  const formatter = compact.get(locale) ?? new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 })
  compact.set(locale, formatter)
  return formatter.format(n)
}
export function fileSize(bytes: number, locale = 'en') {
  const large = bytes >= 1048576
  return (bytes / (large ? 1048576 : 1024)).toLocaleString(locale, {
    style: 'unit', unit: large ? 'megabyte' : 'kilobyte', maximumFractionDigits: large ? 2 : 0,
  })
}
const formats = {
  longDate: { day: 'numeric', month: 'long', year: 'numeric' },
  short: { day: 'numeric', month: 'short', year: 'numeric' },
  day: { month: 'short', day: 'numeric' },
  full: { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short' },
} satisfies Record<string, Intl.DateTimeFormatOptions>
const dates = new Map<string, Intl.DateTimeFormat>()
export function date(value: string, format: keyof typeof formats = 'short', locale = 'en', timeZone = 'UTC') {
  const timestamp = parseUTC(value)
  if (!Number.isFinite(timestamp)) return '—'
  const key = locale + ':' + format + ':' + timeZone
  const formatter = dates.get(key) ?? new Intl.DateTimeFormat(locale, { ...formats[format], timeZone })
  dates.set(key, formatter)
  return formatter.format(timestamp)
}

export const normalize = (value: string) => value.normalize('NFKC').toLowerCase().trim()
export const tagKey = (tag: string) => normalize(tag).replace(/[-_\s]/g, '')
export function sameTag(a: string, b: string) {
  return tagKey(a) === tagKey(b)
}

export function matches(entry: TimelineEntry, character: Character, query = '') {
  if (character !== 'All' && !matchingCharacters(entry).includes(character)) return false
  if (!query.trim()) return true
  const text = normalize([entry.title, cleanCaption(entry.text), entry.author_name, '@' + entry.author_handle, ...entry.tags].join(' '))
  return normalize(query).replace(/^#/, '').split(/\s+/).every(term => text.includes(term))
}

export function matchingCharacters(entry: TimelineEntry) {
  const keys = entry.tags.map(tagKey)
  const title = normalize(displayTitle(entry))
  const present: SelectedCharacter[] = []
  if (keys.some(t => /evilneuro|^evil$|イビル|邪恶/.test(t)) ||
      /\bevil|evilneuro|neuroevil|イビル/.test(title)) present.push('Evil Neuro')
  if (keys.some(t => /^(neuro|ネウロ様|ネウロさま)/.test(t)) ||
      /\bneuro|ネウロ様/.test(title.replace(/evil[- ]?neuro/g, ''))) present.push('Neuro-sama')
  return present
}

export function compare(sort: Sort) {
  return (a: TimelineEntry, b: TimelineEntry) => {
    const chronological = parseUTC(a.posted_at) - parseUTC(b.posted_at)
    if (sort === 'oldest') return chronological
    if (sort === 'quality') return b.quality_score - a.quality_score || -chronological
    return -chronological
  }
}
