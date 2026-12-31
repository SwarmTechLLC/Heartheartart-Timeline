import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import App from '../src/App.tsx'
import Lightbox from '../src/Lightbox.tsx'
import { LanguageProvider, browserPreferences, TimeZoneSwitcher } from '../src/Language.tsx'
import { RemovalDialog } from '../src/Removal.tsx'
import { messages } from '../src/i18n.ts'

process.env.TZ = 'Asia/Kathmandu'
const local = Intl.DateTimeFormat().resolvedOptions().timeZone
const sample = JSON.parse(readFileSync(new URL('../timeline-sample.json', import.meta.url)))
const entry = { ...sample.entries[0], title: '星 & Moon #1', source_url: 'https://example.test/art?a=1&b=2' }

test('localized time zone preferences and removal requests', async t => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const preferences = {}
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: key => preferences[key] ?? null },
  })
  t.after(() => {
    delete globalThis.localStorage
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
  })
  const render = (component, props = {}) =>
    renderToStaticMarkup(createElement(LanguageProvider, { initial: browserPreferences() }, createElement(component, props)))

  for (const [locale, copy] of Object.entries(messages)) {
    await t.test(locale, () => {
      preferences.language = locale
      const html = render(App)
      const header = html.match(/<header>(.*?)<\/header>/s)[1]
      assert.ok(header.includes(`<select aria-label="${copy.language}"`))
      assert.match(header, /<\/select><\/label><label class="language timezone"/)
      assert.ok(header.includes(`<select aria-label="${copy.timeZone}"`))
      assert.ok(header.includes(`<option value="" selected="">${copy.localTime} · ${local} (GMT+5:45)</option>`))
      assert.ok(header.includes(`<option value="${local}">${local} (GMT+5:45)</option>`))
      assert.match(header, /America\/Los_Angeles \(GMT-[78]\)/)
      assert.match(header, /Asia\/Kolkata \(GMT\+5:30\)/)
      assert.match(header, /Europe\/Kyiv \(GMT\+[23]\)/)

      const footer = html.match(/<footer.*?<\/footer>/s)[0]
      const contact = '<a href="mailto:contact@swarmtech.llc">contact@swarmtech.llc</a>'
      const r = copy.removal
      assert.ok(footer.includes(contact) && footer.includes(r.request))
      assert.ok(render(Lightbox, { entry }).includes(r.request))
      const dialog = render(RemovalDialog, { entry })
      assert.ok(dialog.includes(contact) && dialog.includes(r.title))
      assert.ok(dialog.includes(r.response) && dialog.includes(r.dmca))
      assert.match(dialog, /2–3\s*(?:business days|个工作日|個工作天|営業日|робочих днів|일)/)
      assert.match(dialog, /DMCA/)
      for (const text of [r.reference, r.requester, r.email, r.emailHint, r.reason, r.submit, r.preferEmail, r.draft, r.copy, r.close]) {
        assert.ok(dialog.includes(text), text)
      }
      for (const key of ['requester', 'requesterHint', 'email', 'emailHint', 'submit', 'submitting', 'successTitle',
        'successMessage', 'referenceId', 'done', 'submitError', 'required', 'invalidEmail', 'tooLong', 'preferEmail']) {
        const text = key === 'tooLong' ? r.tooLong(4000) : r[key]
        assert.ok(text.trim(), key)
        if (key === 'tooLong') assert.match(text, /4000/)
        if (locale !== 'en') assert.notEqual(text, key === 'tooLong' ? messages.en.removal.tooLong(4000) : messages.en.removal[key])
      }
      assert.match(dialog, /<form\b[^>]*>.*<button[^>]*type="submit".*<\/form>/s)
      assert.match(dialog, /<input[^>]*type="email"[^>]*>/)
      assert.match(dialog, /<details><summary>.*<button type="button".*<\/details>/s)
      const link = dialog.match(/href="(mailto:contact@swarmtech\.llc\?[^"]+)"/)[1]
      const { searchParams } = new URL(link.replaceAll('&amp;', '&'))
      assert.ok(searchParams.get('subject').includes(r.title))
      for (const value of [entry.title, entry.id, entry.author_name, '@' + entry.author_handle, entry.source_url, r.requester, r.email, r.reason]) {
        assert.ok(searchParams.get('body').includes(value), value)
      }
      const blank = render(RemovalDialog)
      assert.doesNotMatch(blank, /<dl>/)
      assert.match(blank, /<form\b/)
      assert.equal(blank.match(/required=""/g)?.length, 4)
    })
  }
  preferences.timezone = 'Not/AZone'
  assert.match(render(TimeZoneSwitcher), /value="" selected=""/)
  preferences.timezone = 'Asia/Shanghai'
  assert.match(render(TimeZoneSwitcher), /value="Asia\/Shanghai" selected=""/)
})
