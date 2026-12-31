import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanCaption, compare, displayTitle, matches, numericMetric, metric, sameTag } from '../src/archive.ts'

const { entries } = JSON.parse(readFileSync(new URL('../timeline-sample.json', import.meta.url)))

test('all snapshot entries have readable titles and clean captions', () => {
  for (const item of entries) {
    assert.ok(displayTitle(item).trim())
    assert.doesNotMatch(cleanCaption(item.text), /\[图片\]/)
  }
  assert.equal(displayTitle(entries.find(e => e.author_handle === 'skyrealplane')), 'Neuro can fly')
  assert.equal(displayTitle({ title: '', text: '#heartheartart [图片]' }), 'Untitled Artwork')
})

test('character matching and text search still recognize artwork tags', () => {
  const item = { ...entries[0], title: '', text: 'Test caption', tags: ['ネウロ様', 'evilneuro'] }
  assert.ok(matches(item, 'Neuro-sama', 'test'))
  assert.ok(matches(item, 'Evil Neuro', '@123428685'))
  assert.ok(matches(item, 'All', '#ネウロ様'))
  assert.ok(sameTag('NEURO-SAMA', 'neurosama'))
  assert.ok(!matches(item, 'All', 'hello'))
})

test('metric parsing and formatting work with sparse metrics', () => {
  const telegram = entries.find(e => e.platform === 'telegram')
  assert.equal(numericMetric(telegram.metrics.views), 2590)
  assert.equal(metric(telegram.metrics.views), '2.59K')
  assert.equal(numericMetric('1.4M'), 1400000)
  assert.equal(numericMetric(null), null)
})

test('sorting uses date or highest quality first, breaking quality ties by newest date', () => {
  const oldest = { posted_at: '2026-01-01', quality_score: 9 }
  const middle = { posted_at: '2026-01-02', quality_score: 9 }
  const newest = { posted_at: '2026-01-03', quality_score: 8 }
  const posts = [oldest, newest, middle]
  assert.deepEqual(posts.toSorted(compare('newest')), [newest, middle, oldest])
  assert.deepEqual(posts.toSorted(compare('oldest')), [oldest, middle, newest])
  assert.deepEqual(posts.toSorted(compare('quality')), [middle, oldest, newest])
})
