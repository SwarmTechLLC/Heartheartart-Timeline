import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compare, date, dayKey, groupByDay, parseUTC, selectFeaturedEntry } from '../src/archive.ts'
import { languages } from '../src/i18n.ts'

// Catch accidental use of browser-local time, even on a UTC build machine.
process.env.TZ = 'America/Los_Angeles'
const instant = '2026-12-27T17:35:00+00:00'

test('ISO offsets are honored and missing offsets always mean UTC', () => {
  for (const value of [
    instant, '2026-12-27T17:35:00Z', '2026-12-27T17:35:00+0000',
    '2026-12-27T10:35:00-07:00', '2026-12-27T23:05:00+0530',
    '2026-12-27T17:35:00', '2026-12-27 17:35:00', '2026-12-27T17:35',
  ]) assert.equal(parseUTC(value), Date.UTC(2026, 11, 27, 17, 35), value)
  assert.equal(parseUTC('2026-12-27'), Date.UTC(2026, 11, 27))
  assert.equal(parseUTC('2026-12-28T13:33:51.444718+00:00'), Date.UTC(2026, 11, 28, 13, 33, 51, 444))
  assert.ok(compare('newest')({ posted_at: instant }, { posted_at: '2026-12-27 17:34:00' }) < 0)
  for (const value of ['', null, 'invalid', '2026-13-01', '2026-02-29', '2026-12-27T17:35:00+99:00']) {
    assert.ok(Number.isNaN(parseUTC(value)))
    assert.equal(date(value, 'full', 'ja', 'Asia/Tokyo'), '—')
    assert.equal(dayKey(value, 'UTC'), 'unknown')
  }
})

test('localized dates and full timestamps follow the selected zone, including its name or offset', () => {
  for (const locale of Object.keys(languages)) {
    for (const timeZone of ['Asia/Shanghai', 'Asia/Tokyo', 'America/Los_Angeles', 'UTC']) {
      const short = { day: 'numeric', month: 'short', year: 'numeric' }
      const full = { ...short, hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short' }
      for (const [format, options] of Object.entries({ short, full, longDate: { day: 'numeric', month: 'long', year: 'numeric' } })) {
        const expected = new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(new Date(instant))
        assert.equal(date('2026-12-27 17:35:00', format, locale, timeZone), expected)
      }
    }
  }
})

test('day keys cross calendar boundaries in the selected zone, including DST', () => {
  for (const zone of ['Asia/Shanghai', 'Asia/Tokyo']) {
    assert.equal(dayKey(instant, zone), '2026-12-28')
    assert.equal(dayKey('2026-12-31T17:35:00Z', zone), '2027-01-01')
  }
  const la = 'America/Los_Angeles'
  assert.equal(dayKey(instant, la), '2026-12-27')
  assert.equal(dayKey('2027-01-01T07:30:00Z', la), '2026-12-31')
  assert.equal(dayKey('2027-01-01T07:30:00Z', la), '2026-12-31')
  assert.equal(dayKey('2027-07-01T07:30:00Z', la), '2027-07-01')
  assert.equal(dayKey('2026-12-31T23:30:00-08:00', 'UTC'), '2027-01-01')
})

test('the featured post prioritizes today in the chosen zone over the browser day', () => {
  const now = new Date('2026-12-27T15:00:00Z')
  const posts = ['2026-12-27 14:00:00', instant].map(posted_at => ({ posted_at, images: [{ url: 'art' }] }))
  assert.equal(selectFeaturedEntry(posts, now, 'Asia/Shanghai'), posts[0])
  assert.equal(selectFeaturedEntry(posts, now, 'America/Los_Angeles'), posts[1])
})

test('timeline groups and sorts posts by day in the selected time zone', () => {
  const posts = [
    { id: 'a', posted_at: '2026-12-27 23:30:00', quality_score: 1 },
    { id: 'b', posted_at: '2026-12-28T00:30:00Z', quality_score: 9 },
    { id: 'c', posted_at: '2026-12-28T02:00:00Z', quality_score: 2 },
    { id: 'd', posted_at: '2026-12-28T16:00:00Z', quality_score: 5 },
  ]
  const grouped = (zone, sort) => groupByDay(posts, zone, sort).map(([day, items]) => [day, items.map(p => p.id)])
  assert.deepEqual(grouped('UTC', 'newest'), [['2026-12-28', ['d', 'c', 'b']], ['2026-12-27', ['a']]])
  assert.deepEqual(grouped('UTC', 'oldest'), [['2026-12-27', ['a']], ['2026-12-28', ['b', 'c', 'd']]])
  assert.deepEqual(grouped('UTC', 'quality'), [['2026-12-28', ['b', 'd', 'c']], ['2026-12-27', ['a']]])
  assert.deepEqual(grouped('Asia/Tokyo', 'newest'), [['2026-12-29', ['d']], ['2026-12-28', ['c', 'b', 'a']]])
})
