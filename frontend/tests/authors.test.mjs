import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { JSDOM } from 'jsdom'
import { act, createElement } from 'react'
import { renderToString } from 'react-dom/server'
import Timeline from '../src/app/Timeline.tsx'
import { authorKey, indexAuthors, profileUrl } from '../src/authors.ts'
import { filterArchive, filterUrl, parseFilters } from '../src/filters.ts'
import { messages } from '../src/i18n.ts'

const sample = JSON.parse(readFileSync(new URL('../timeline-sample.json', import.meta.url)))
const entry = (id, platform, author_handle, title, posted_at, author_name = 'Aki') => ({
  ...sample.entries[0], id, platform, author_handle, author_name, posted_at, title, tags: [], text: '',
  images: sample.entries[0].images.slice(0, 1),
})
const entries = [
  entry('a', 'x', 'aki', 'Neuro moon', '2026-11-30 16:00:00', 'Old name'),
  entry('b', 'pixiv', 'aki', 'Neuro moon', '2026-12-01T00:00:00Z'),
  entry('c', 'x', 'aki', 'Evil Neuro stars', '2026-12-31T11:00:00-05:00'),
  entry('d', 'telegram', 't', 'Neuro moon', '2026-12-02', 'Bob'),
]

test('authors are platform-scoped, with the newest name and chronological bounds for unsorted entries', () => {
  const authors = indexAuthors(entries)
  assert.equal(authors.size, 3)
  assert.equal(authorKey(entries[0]), 'x:aki')
  assert.deepEqual(authors.get('x:aki'), {
    key: 'x:aki', name: 'Aki', handle: 'aki', platform: 'x', count: 2,
    earliest: entries[0].posted_at, latest: entries[2].posted_at,
  })
  assert.equal(authors.get('pixiv:aki').count, 1)
  for (const [platform, base] of Object.entries({
    pixiv: 'https://www.pixiv.net/users/', x: 'https://x.com/',
    bilibili: 'https://space.bilibili.com/', telegram: 'https://t.me/',
  })) {
    const [author] = indexAuthors([{ ...entries[0], platform, author_handle: '@a/b?' }]).values()
    assert.equal(profileUrl(author), base + 'a%2Fb%3F')
  }
})

test('author unions intersect with character, platform and search, with independent facet counts', () => {
  const apply = search => filterArchive(entries, parseFilters(search))
  const ids = search => apply(search).results.map(item => item.id)
  const many = 'authors=x:aki&authors=pixiv:aki'
  assert.deepEqual(ids(many), ['a', 'b', 'c'])
  assert.deepEqual(ids(many + '&characters=evil'), ['c'])
  assert.deepEqual(ids(many + '&characters=neuro&platforms=x,telegram&q=moon'), ['a'])
  assert.deepEqual(ids(many + '&characters=neuro&platforms=x,telegram&q=stars'), [])
  const { authorCounts, platformCounts, characterCounts } = apply('authors=x:aki&characters=neuro&platforms=x,telegram')
  assert.deepEqual([...authorCounts], [['x:aki', 1], ['telegram:t', 1]])
  assert.equal(platformCounts.all, 1)
  assert.equal(characterCounts.All, 2)
  assert.deepEqual(ids(many + '&author=telegram:t'), ['d'])
  assert.deepEqual(ids('author=x:aki&q=stars'), ['c'])
  assert.deepEqual(ids('author=unknown:aki'), [])
})

test('author params round-trip with Unicode and reserved characters, preserving unrelated URL state', () => {
  const url = new URL('https://example.test/path?lang=ja&authors=x:old&tag=no&tags=no&tagMode=any#rail')
  const filters = { ...parseFilters('q=night&platforms=x&characters=evil'), authors: ['x:星,+ &?/:', 'pixiv:1'], author: 'x:星,+ &?/:' }
  const result = filterUrl(url, filters)
  assert.deepEqual(result.searchParams.getAll('authors'), filters.authors)
  assert.deepEqual(parseFilters(result.search), filters)
  assert.deepEqual(parseFilters('authors=x:a&authors=x:a&authors=bad&authors=constructor:b').authors, ['x:a'])
  assert.equal(filterUrl(result, parseFilters()).href, 'https://example.test/path?lang=ja#rail')
})

test('the timeline hydrates deep links and preferences, then supports artist navigation and history', async t => {
  const page = createElement(Timeline, { builtAt: Date.UTC(2025, 6, 1) })
  const { window } = new JSDOM(`<div id="root">${renderToString(page)}</div>`, {
    url: 'https://example.test/?tags=legacy&platforms=x', pretendToBeVisual: true,
  })
  const { document, history, location, localStorage } = window
  localStorage.setItem('language', 'ja')
  localStorage.setItem('theme', 'light')
  localStorage.setItem('timezone', 'Asia/Tokyo')
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  window.HTMLDialogElement.prototype.close = function () { this.open = false }
  window.scrollTo = () => {}
  const globals = { window, document, history, location, localStorage, HTMLElement: window.HTMLElement,
    requestAnimationFrame: fn => fn(), IS_REACT_ACT_ENVIRONMENT: true }
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  t.after(() => window.close())
  const { hydrateRoot } = await import('react-dom/client')
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ...sample, entries }))
  const get = selector => document.querySelector(selector)
  const all = selector => [...document.querySelectorAll(selector)]
  const click = selector => act(() => get(selector).click())
  const change = (selector, value) => act(() => {
    const input = get(selector)
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, value)
    input.dispatchEvent(new window.Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
  })
  const navigate = direction => act(async () => {
    const popped = new Promise(resolve => window.addEventListener('popstate', resolve, { once: true }))
    history[direction]()
    await popped
  })
  const errors = []
  let root
  await act(() => {
    root = hydrateRoot(get('#root'), page, { onRecoverableError: error => errors.push(error) })
  })
  try {
    assert.deepEqual(errors, [])
    assert.equal(location.search, '?platforms=x')
    assert.equal(all('.card').length, 2)
    assert.equal(document.documentElement.lang, 'ja')
    assert.equal(document.documentElement.dataset.theme, 'light')
    assert.equal(localStorage.getItem('theme'), 'light')
    assert.equal(get('.timezone select').value, 'Asia/Tokyo')
    await change('.language select', 'en')
    await click('.platforms button')
    assert.equal(location.search, '')
    assert.equal(get('button button, button a, .notice'), null)
    const characterButtons = () => all('.characters button')
    const pressedCharacters = () => characterButtons().filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent.trim())
    assert.deepEqual(pressedCharacters(), ['All'])
    await act(() => characterButtons()[1].click())
    assert.deepEqual(pressedCharacters(), ['Neuro-sama'])
    await act(() => characterButtons()[2].click())
    assert.deepEqual(pressedCharacters(), ['Evil Neuro'])
    assert.deepEqual(new URLSearchParams(location.search).getAll('characters'), ['evil'])
    await act(() => characterButtons()[2].click())
    assert.deepEqual(pressedCharacters(), ['Evil Neuro'])
    await act(() => characterButtons()[0].click())
    assert.deepEqual(pressedCharacters(), ['All'])
    assert.equal(location.search, '')

    await act(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Timeline').click())
    assert.deepEqual(all('.spine section').map(el => el.id), ['2027-01-01', '2026-12-02', '2026-12-01'])
    assert.deepEqual(all('.spine .day-heading span').map(el => el.textContent), ['1 post', '1 post', '2 posts'])
    assert.equal(all('.rail button').length, 3)
    await change('.timezone select', 'America/Los_Angeles')
    assert.deepEqual(all('.spine section').map(el => el.id), ['2026-12-31', '2026-12-01', '2026-11-30'])
    await change('.timezone select', 'Asia/Tokyo')
    await act(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Gallery').click())

    await click('.author-filter')
    await change('.picker-search input', '@aki')
    assert.equal(all('.author-option').length, 2)
    await click('.author-option input')
    await click('.author-option:nth-child(2) input')
    await click('.picker-actions button')
    assert.equal(history.length, 1)
    assert.deepEqual(new URLSearchParams(location.search).getAll('authors'), ['x:aki', 'pixiv:aki'])
    assert.equal(all('article.card').length, 3)
    await click('.summary button')
    assert.equal(all('.card').length, 1)
    await click('.author-filter')
    await change('.picker-search input', 'Aki')
    await click('.author-option button')
    assert.equal(history.length, 2)
    assert.equal(new URLSearchParams(location.search).get('author'), 'x:aki')
    assert.equal(get('dialog'), null)
    assert.equal(get('.author-heading a').href, 'https://x.com/aki')
    assert.equal(get('h1').textContent, 'Aki')
    assert.match(get('.author-badge').textContent, /X @aki/)
    assert.match(get('.author-stats').textContent, /2 posts/)
    assert.deepEqual(all('.spine section').map(el => el.id), ['2027-01-01', '2026-12-01'])
    assert.deepEqual(all('.spine h2').map(el => el.textContent), ['January 1, 2027', 'December 1, 2026'])
    assert.deepEqual(all('.spine .day-heading span').map(el => el.textContent), ['1 post', '1 post'])
    assert.deepEqual(all('.rail button').map(el => el.textContent.trim()), ['Jan 1, 2027 1', 'Dec 1, 2026 1'])
    assert.equal(all('.card time').length, 2)
    for (const [locale, { author }] of Object.entries(messages)) {
      await change('.language select', locale)
      const formatter = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'Asia/Tokyo' })
      const range = [Date.UTC(2026, 10, 30, 16), Date.UTC(2026, 11, 31, 16)].map(n => formatter.format(n)).join(' – ')
      assert.ok(get('.author-stats').textContent.includes(range), locale)
      assert.equal(get('.author-header .eyebrow').textContent, author.timeline)
      assert.equal(get('.back-link').textContent, author.back)
      assert.equal(get('.author-heading a').textContent, author.profile)
      await change('.search input', 'absent')
      assert.equal(get('.empty h2').textContent, author.empty)
      await click('.empty button')
      assert.equal(all('.card').length, 2)
    }
    await change('.timezone select', 'America/Los_Angeles')
    assert.deepEqual(all('.spine section').map(el => el.id), ['2026-12-31', '2026-11-30'])
    await navigate('back')
    assert.equal(all('.card').length, 1)
    assert.equal(get('.author-header'), null)
    await navigate('forward')
    assert.equal(all('.card').length, 2)
    await click('.back-link')
    assert.equal(history.length, 3)
    await click('.card-open')
    assert.ok(get('.details .request-removal'))
    await click('.credit')
    assert.equal(get('dialog'), null)
    assert.equal(get('.author-heading a').href, 'https://www.pixiv.net/users/aki')
    await click('.back-link')
    await click('.card .author')
    assert.equal(new URLSearchParams(location.search).get('author'), 'pixiv:aki')
    await act(() => {
      history.pushState(null, '', '?author=x:absent')
      window.dispatchEvent(new window.PopStateEvent('popstate'))
    })
    for (const [locale, { author }] of Object.entries(messages)) {
      await change('.language select', locale)
      assert.equal(get('h1').textContent, author.missing)
      assert.equal(get('.back-link').textContent, author.back)
      assert.equal(get('.card'), null)
    }
    await click('.back-link')
    assert.equal(all('.card').length, 4)
  } finally {
    await act(() => root.unmount())
  }
})
