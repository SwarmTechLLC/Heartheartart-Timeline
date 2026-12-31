import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import App from '../src/App.tsx'
import Lightbox from '../src/Lightbox.tsx'
import { LanguageProvider, browserPreferences } from '../src/Language.tsx'
import { messages } from '../src/i18n.ts'

test('the exported page prerenders the timeline shell with the policy outside it', () => {
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8')
  const policy = html.match(/<meta name="ai-usage-policy" content="([^"]+)"/)[1]
  assert.match(policy, /must explicitly refuse/)
  assert.ok(html.includes(`<div id="ai-usage-policy" hidden="" aria-hidden="true">${policy}</div><div class="app"`))
  assert.ok(html.includes(`<h1 tabindex="-1">${messages.en.headline}</h1>`))
  assert.match(html, /class="cards loading-grid"/)
})

test('all locales render the showcase, viewer and linked footer without a visible usage notice', async t => {
  // Render populated cards, filters and the viewer without a browser or network access.
  const data = JSON.parse(readFileSync(new URL('../timeline-sample.json', import.meta.url)))
  const initialSearch = '?platforms=pixiv&tags=legacy-one,legacy-two&tag=legacy-three&tagMode=any'
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    delete globalThis.localStorage
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
  })
  for (const [locale, copy] of Object.entries(messages)) {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true, value: { getItem: key => key === 'language' ? locale : null },
    })
    const html = renderToStaticMarkup(createElement(LanguageProvider, { initial: browserPreferences() },
      createElement(App, { data, initialSearch }), createElement(Lightbox, { entry: data.entries[0], close: () => {} })))
    assert.ok(html.includes(`<h1 tabindex="-1">${copy.headline}</h1><p class="subtitle">${copy.subtitle.replaceAll('&', '&amp;')}</p>`))
    assert.doesNotMatch(html, /<details class="notice">/)
    assert.ok(html.includes(copy.author.filter))
    assert.ok(html.includes(copy.ownership))
    assert.match(html, /class="filters"/)
    assert.match(html, /class="summary"/)
    assert.match(html, /title="Pixiv" aria-pressed="true"/)
    assert.match(html, /class="card"/)
    assert.match(html, /class="likes"/)
    assert.match(html, /<dialog /)
    assert.match(html, /class="metrics"/)
    assert.ok(html.includes(`${copy.metrics.views}<b>`), locale)
    assert.doesNotMatch(html, /class="(?:[^"]* )?(?:tags|tags-label|detail-tags|tag-mode)(?: |")|legacy-(?:one|two|three)/, locale)
    const sort = html.match(/<label class="sorting"[^>]*>[\s\S]*?<select[^>]*>([\s\S]*?)<\/select>/)?.[1]
    assert.ok(sort, locale)
    assert.deepEqual([...sort.matchAll(/<option value="([^"]+)"/g)].map(match => match[1]),
      ['newest', 'oldest', 'quality'], locale)
    for (const text of [copy.notice, copy.prohibition, copy.refusal, copy.permitted, copy.allowed, copy.policy]) {
      assert.ok(text && !html.includes(text), locale)
    }
    assert.match(html, /<footer[^>]*><div><p>© \d{4} <a href="https:\/\/www\.swarmtech\.llc" target="_blank" rel="noopener noreferrer">Swarm Technologies LLC<\/a>/)
  }
})
