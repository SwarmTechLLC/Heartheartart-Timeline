import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { coverIndex, selectFeaturedEntry } from '../src/archive.ts'

// Use a fixed local zone so the tests also exercise midnight boundaries on UTC build machines.
process.env.TZ = 'America/Los_Angeles'
const now = new Date('2026-01-01T02:00:00Z') // Dec 31, 18:00 locally
const entry = posted_at => ({ posted_at, ai_generated: false, images: [{ url: 'first' }, { url: 'second' }] })

test('latest local-day entry wins over a newer post from the next local day', () => {
  const late = entry('2025-12-31T23:55:00-08:00')
  const earlier = entry('2026-01-01T00:15:00Z')
  const tomorrow = entry('2026-01-01T08:00:00Z')
  const entries = Object.freeze([late, tomorrow, earlier])
  assert.equal(selectFeaturedEntry(entries, now), late)
  assert.equal(selectFeaturedEntry([...entries].reverse(), now), late)
})

test('local today is checked before UTC today even if their dates differ', () => {
  const localOnly = entry('2025-12-31T22:00:00Z')
  const utcOnly = entry('2026-01-01T10:00:00Z')
  assert.equal(selectFeaturedEntry([utcOnly, localOnly], now), localOnly)
})

test('without local matches, select the newest UTC match before falling back to the entire feed', () => {
  const first = entry('2026-01-01T08:05:00Z')
  const last = entry('2026-01-02T00:59:59+01:00')
  const later = entry('2026-01-02T00:00:00Z')
  assert.equal(selectFeaturedEntry([first, later, last], now), last)
})

test('an unsorted historic feed falls back to the latest post and its first image', () => {
  const { entries } = JSON.parse(readFileSync(new URL('../timeline-sample.json', import.meta.url)))
  const post = entries.find(item => item.id === 'pixiv:153813143')
  assert.equal(coverIndex(post), 2)
  const picked = selectFeaturedEntry([entry('2024-06-01'), post, entry('2026-12-27T17:29:59Z')], new Date('2027-01-14T15:00:00Z'))
  assert.equal(picked.images[0].url, post.images[0].url)
})

test('empty, invalid, AI-generated and imageless posts cannot become the hero', () => {
  const candidate = entry(now.toISOString())
  const invalid = [entry('invalid'), { ...candidate, ai_generated: true }, { ...candidate, images: [] }]
  assert.equal(selectFeaturedEntry([]), undefined)
  assert.equal(selectFeaturedEntry(invalid, now), undefined)
  const older = entry('2025-12-30T12:00:00Z')
  assert.equal(selectFeaturedEntry([...invalid, older], now), older)
})
