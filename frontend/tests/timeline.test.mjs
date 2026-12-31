import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { readSnapshot } from '../src/timeline.ts'
import { fetchSnapshot, TIMELINE_URL } from '../src/useArchive.ts'

const timeline = JSON.parse(readFileSync(new URL('../timeline-sample.json', import.meta.url)))
const [first, second] = timeline.entries

test('the browser fetches the feed directly, reuses unchanged snapshots and forwards cancellation', async t => {
  assert.equal(TIMELINE_URL, 'https://fanart.xiaoyuan151.top/timeline.json')
  const controller = new AbortController()
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({
    ...timeline, entries: [second, { ...first, ai_generated: true }, first],
  }))
  const snapshot = await fetchSnapshot(controller.signal)
  assert.deepEqual(snapshot.data.entries, [first, second])
  assert.equal(await fetchSnapshot(controller.signal, snapshot), snapshot)
  const [url, options] = request.mock.calls[0].arguments
  assert.equal(url, TIMELINE_URL)
  assert.equal(options.cache, 'no-store')
  assert.equal(options.signal.aborted, false)
  controller.abort()
  assert.equal(options.signal.aborted, true)
})

test('HTTP errors reject even when the body looks like a valid timeline', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(timeline, { status: 503 }))
  await assert.rejects(fetchSnapshot(new AbortController().signal), /503/)
})

test('legacy URLs are rewritten in parsed entries while raw responses determine snapshot reuse', () => {
  const legacy = 'https://neuro-fanart.pages.dev'
  const current = 'https://fanart.xiaoyuan151.top'
  const path = '/img/art%20one.jpg?size=full&v=2#detail'
  const entry = {
    ...first, text: legacy, source_url: legacy,
    images: [
      { url: legacy + path, original_url: legacy + '/original.jpg' },
      { url: legacy + '/img/two.png', original_url: 'https://i.pximg.net/two.png' },
    ],
  }
  const source = JSON.stringify({ ...timeline, entries: [entry] })
  const snapshot = readSnapshot(source)
  assert.deepEqual(snapshot.data.entries, [{
    ...entry, source_url: current,
    images: [
      { url: current + path, original_url: current + '/original.jpg' },
      { url: current + '/img/two.png', original_url: 'https://i.pximg.net/two.png' },
    ],
  }])
  assert.equal(snapshot.source, source)
  assert.equal(readSnapshot(source, snapshot), snapshot)
  const updated = readSnapshot(JSON.stringify(snapshot.data), snapshot)
  assert.notEqual(updated, snapshot)
  assert.deepEqual(updated.data, snapshot.data)
})

test('image URLs on other origins, including the timeline site, stay unchanged', () => {
  const images = [
    'https://i.pximg.net/art.jpg',
    'https://pbs.twimg.com/media/art.jpg',
    'https://neuro-fanart-timeline.pages.dev/img/art.jpg',
    'https://neuro-fanart.pages.dev.example.org/img/art.jpg',
    'https://neuro-fanart.pages.dev:8443/img/art.jpg',
    'http://neuro-fanart.pages.dev/img/art.jpg',
  ].map(url => ({ url }))
  const entry = { ...first, images }
  const snapshot = readSnapshot(JSON.stringify({ ...timeline, entries: [entry] }))
  assert.deepEqual(snapshot.data.entries, [entry])
})

test('unchanged responses reuse state, timestamp and same-timestamp edits both refresh it', () => {
  const source = JSON.stringify(timeline)
  const snapshot = readSnapshot(source)
  assert.equal(readSnapshot(source, snapshot), snapshot)
  const changed = readSnapshot(JSON.stringify({ ...timeline, entries: [{ ...first, title: 'New title' }] }), snapshot)
  assert.notEqual(changed, snapshot)
  assert.equal(changed.data.entries[0].title, 'New title')
  const updated = readSnapshot(JSON.stringify({ ...timeline, generated_at: '2026-12-29T00:00:00Z' }), snapshot)
  assert.notEqual(updated, snapshot)
  assert.equal(updated.data.generated_at, '2026-12-29T00:00:00Z')
})

test('refreshes retain only non-AI entries with images, newest first, and reject invalid data', () => {
  const source = JSON.stringify({ ...timeline, entries: [second, { ...first, ai_generated: true }, { ...second, images: [] }, first] })
  const snapshot = readSnapshot(source)
  assert.deepEqual(snapshot.data.entries, [first, second])
  for (const invalid of ['<html>', '{}', '{"entries":[],"generated_at":"invalid"}']) {
    assert.throws(() => readSnapshot(invalid, snapshot))
  }
  const broken = JSON.stringify({ ...timeline, entries: [{ ...first, tags: null }] })
  assert.throws(() => readSnapshot(broken, snapshot))
  assert.equal(readSnapshot(source, snapshot), snapshot)
})
