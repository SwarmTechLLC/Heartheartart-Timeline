import assert from 'node:assert/strict'
import { test } from 'node:test'
import { filterArchive, filterUrl, parseFilters, toggle } from '../src/filters.ts'

const entry = (id, platform, title, tags, author_name = 'Aki') =>
  ({ id, platform, title, tags, author_name, author_handle: 'artist', text: 'night sky' })
const entries = [
  entry(1, 'pixiv', 'Neuro-sama', ['Blue', 'sky', 'SKY']),
  entry(2, 'x', 'Evil Neuro', ['sky', 'fan_art']),
  entry(3, 'bilibili', 'Both', ['ネウロ様', 'evilneuro', 'blue', 'sky']),
  entry(4, 'telegram', 'Landscape', ['fan-art']),
  entry(5, 'x', 'Neuro', ['blue', 'sky'], 'Bob'),
]
const ids = search => filterArchive(entries, parseFilters(search)).results.map(e => e.id)

test('each character includes shared posts, and All includes unrelated posts too', () => {
  assert.deepEqual(ids('characters=evil'), [2, 3])
  assert.deepEqual(ids('characters=neuro'), [1, 3, 5])
  assert.deepEqual(ids(''), [1, 2, 3, 4, 5])
})

test('old multi-character links keep the first valid character in URL order', () => {
  assert.deepEqual(ids('characters=evil,neuro'), [2, 3])
  assert.deepEqual(ids('characters=neuro&characters=evil'), [1, 3, 5])
  const old = new URL('https://example.test/?characters=bad,%20evil&characters=neuro&platforms=x,pixiv#day')
  const filters = parseFilters(old.search)
  assert.deepEqual(filters.characters, ['Evil Neuro'])
  const url = filterUrl(old, filters)
  assert.deepEqual(url.searchParams.getAll('characters'), ['evil'])
  assert.deepEqual(parseFilters(url.search), filters)
  assert.equal(url.hash, '#day')
})

test('platforms form a union and toggling the last option off restores all', () => {
  assert.deepEqual(ids('platforms=pixiv,x'), [1, 2, 5])
  assert.deepEqual(ids('platforms=bilibili,telegram'), [3, 4])
  const filters = parseFilters('platforms=x')
  filters.platforms = toggle(filters.platforms, 'x')
  assert.equal(filterArchive(entries, filters).results.length, 5)
})

test('legacy tag parameters never filter results and are removed when syncing the URL', () => {
  const legacy = 'tags=blue,absent&tag=missing&tag=other&tagMode=any'
  assert.deepEqual(parseFilters(legacy), parseFilters())
  assert.deepEqual(ids(legacy), ids(''))
  const url = new URL(`https://example.test/?${legacy}&platforms=x&q=aki`)
  const filters = parseFilters(url.search)
  assert.deepEqual(filterArchive(entries, filters).results.map(e => e.id), [2])
  assert.equal(filterUrl(url, filters).search, '?platforms=x&q=aki')
})

test('groups intersect with search and counts respect the other groups', () => {
  const search = 'characters=neuro&platforms=pixiv,x&q=aki+night'
  assert.deepEqual(ids(search), [1])
  assert.deepEqual(ids('characters=evil&platforms=pixiv,x&q=aki'), [2])
  const { characterCounts, platformCounts } = filterArchive(entries, parseFilters(search))
  assert.deepEqual(platformCounts, { all: 2, pixiv: 1, x: 0, bilibili: 1, telegram: 0, discord: 0, vgen: 0, skeb: 0 })
  assert.deepEqual(characterCounts, { All: 2, 'Neuro-sama': 1, 'Evil Neuro': 1 })
  assert.deepEqual(ids(search + '+absent'), [])
})

test('URLs round-trip selections, preserve unrelated state, and omit cleared filters', () => {
  const start = new URL('https://example.test/path?lang=ja&platforms=telegram#anchor')
  const filters = parseFilters('?characters=neuro,evil,evil,bad&platforms=pixiv,x,x,bad&q=%23a%2Bb')
  assert.deepEqual(filters, {
    characters: ['Neuro-sama'], platforms: ['pixiv', 'x'], authors: [], author: '', query: '#a+b',
  })
  const url = filterUrl(start, filters)
  assert.deepEqual(parseFilters(url.search), filters)
  assert.equal(filterUrl(url, parseFilters()).href, 'https://example.test/path?lang=ja#anchor')
  assert.deepEqual(parseFilters('?characters=constructor&platforms=__proto__'), parseFilters())
})
