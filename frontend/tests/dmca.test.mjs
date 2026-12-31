import assert from 'node:assert/strict'
import { test } from 'node:test'
import { JSDOM } from 'jsdom'
import { act, createElement } from 'react'
import { LanguageProvider, browserPreferences } from '../src/Language.tsx'
import { RemovalDialog } from '../src/Removal.tsx'
import { buildDmcaPayload, DMCA_ENDPOINT, validateDmca } from '../src/dmca.ts'
import { messages } from '../src/i18n.ts'

const entry = {
  title: '星 & Moon', id: 'x-123', author_name: 'Artist', author_handle: '@art',
  source_url: 'https://example.test/art?a=1&b=2',
}
const fields = { name: 'Ada', email: 'ada+art@example.test', work_url: entry.source_url, statement: 'My work.\nPlease remove it.' }
const details = [['Title', entry.title], ['Artwork ID', entry.id], ['Artist', 'Artist @art']]
const statement = `${fields.statement}\n\nTitle: 星 & Moon\nArtwork ID: x-123\nArtist: Artist @art`

test('DMCA payload trims exactly four API fields and appends artwork details only to a supplied reason', () => {
  const padded = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, `  ${value} \n`]))
  assert.deepEqual(buildDmcaPayload({ ...padded, extra: true }), fields)
  assert.deepEqual(buildDmcaPayload(padded, details), { ...fields, statement })
  assert.deepEqual(validateDmca(buildDmcaPayload({ ...fields, statement: '  ' }, details)), { statement: 'required' })
  assert.deepEqual(validateDmca(buildDmcaPayload({ ...fields, statement: 'x'.repeat(20000) }, details)), { statement: 'tooLong' })
})

test('validation rejects missing values, malformed email and overlong fields, allowing the exact limits', () => {
  for (const [key, max] of Object.entries({ name: 4000, email: 4000, work_url: 4000, statement: 20000 })) {
    assert.deepEqual(validateDmca({ ...fields, [key]: ' \t\n' }), { [key]: 'required' })
    const value = fields[key].padStart(max, 'x')
    assert.deepEqual(validateDmca({ ...fields, [key]: value }), {})
    assert.deepEqual(validateDmca({ ...fields, [key]: 'x' + value }), { [key]: 'tooLong' })
  }
  for (const email of ['invalid', 'a@b', 'a@@b.co', 'a b@example.test']) {
    assert.deepEqual(validateDmca({ ...fields, email }), { email: 'invalidEmail' })
  }
})

test('removal dialog with mocked fetch', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected submission') })
  const { window } = new JSDOM('<div id="root"></div>', { url: 'https://example.test/' })
  const { document } = window
  window.localStorage.setItem('language', 'en')
  // jsdom doesn't implement the modal methods or clipboard.
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true }
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false
    this.dispatchEvent(new window.Event('close'))
  }
  const clipboard = { writeText: t.mock.fn(async () => {}) }
  Object.defineProperty(window.navigator, 'clipboard', { value: clipboard })
  const globals = {
    window, document, HTMLElement: window.HTMLElement, localStorage: window.localStorage,
    navigator: window.navigator, IS_REACT_ACT_ENVIRONMENT: true,
  }
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  t.after(() => window.close())
  const { createRoot } = await import('react-dom/client')
  const r = messages.en.removal
  const get = selector => document.querySelector(selector)
  const input = name => get(`[name="${name}"]`)
  const submit = () => get('form').requestSubmit()
  const fill = values => act(() => {
    for (const [name, value] of Object.entries(values)) {
      const el = input(name)
      // Use the native setter to simulate editing a React-controlled field.
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, value)
      el.dispatchEvent(new window.Event('input', { bubbles: true }))
    }
  })
  async function mount(t, artwork) {
    fetch.mock.resetCalls()
    const root = createRoot(get('#root'))
    const close = t.mock.fn()
    await act(() => root.render(createElement(LanguageProvider, { initial: browserPreferences() }, createElement(RemovalDialog, { entry: artwork, close }))))
    t.after(async () => { await act(() => root.unmount()) })
    assert.ok(get('dialog').open)
    assert.equal(get('details').open, false)
    return close
  }

  await t.test('invalid form focuses the first error and sends nothing', async t => {
    await mount(t)
    assert.equal(input('work_url').value, '')
    await act(submit)
    assert.equal(document.activeElement, input('name'))
    assert.equal(document.querySelectorAll('[aria-invalid=true]').length, 4)
    await fill({ ...fields, email: 'bad', statement: ' ' })
    await act(submit)
    assert.equal(document.activeElement, input('email'))
    assert.equal(document.getElementById(input('email').getAttribute('aria-describedby')).textContent, r.invalidEmail)
    assert.ok(get('form').textContent.includes(r.required))
    await fill({ email: fields.email, statement: 'x'.repeat(20001) })
    await act(submit)
    assert.equal(document.activeElement, input('statement'))
    assert.ok(get('form').textContent.includes(r.tooLong(20000)))
    assert.equal(fetch.mock.callCount(), 0)
  })

  await t.test('a single POST locks the form, then shows the reference ID and close button', async t => {
    const close = await mount(t, entry)
    const pending = Promise.withResolvers()
    fetch.mock.mockImplementationOnce(() => pending.promise)
    assert.equal(input('work_url').value, entry.source_url)
    await fill({ name: ' Ada ', email: fields.email, statement: `  ${fields.statement} ` })
    await act(() => { submit(); submit() })
    assert.equal(fetch.mock.callCount(), 1)
    const [url, options] = fetch.mock.calls[0].arguments
    assert.equal(DMCA_ENDPOINT, 'https://fanart.xiaoyuan151.top/api/dmca')
    assert.equal(url, DMCA_ENDPOINT)
    assert.equal(options.method, 'POST')
    assert.deepEqual(options.headers, { 'Content-Type': 'application/json' })
    assert.deepEqual(JSON.parse(options.body), { ...fields, statement })
    assert.equal(get('form').getAttribute('aria-busy'), 'true')
    assert.equal(get('[type=submit]').textContent, r.submitting)
    assert.ok([...document.querySelectorAll('form input, form textarea, form button')].every(el => el.disabled))
    await act(async () => pending.resolve(Response.json({ ok: true, id: 'abc123' })))
    assert.equal(get('form'), null)
    for (const text of [r.successTitle, r.successMessage, r.referenceId, 'abc123']) assert.ok(get('dialog').textContent.includes(text))
    const done = get('.removal-primary')
    assert.equal(done.textContent, r.done)
    await act(() => done.click())
    assert.equal(close.mock.callCount(), 1)
  })

  for (const [label, response, detail] of [
    ['400', () => Response.json({ error: 'missing/too long: email' }, { status: 400 }), 'missing/too long: email'],
    ['500', () => Response.json({ ok: true }, { status: 500 })],
    ['network rejection', () => Promise.reject(new Error('Offline'))],
    ['ok:false', () => Response.json({ ok: false, error: 'Not accepted' }), 'Not accepted'],
    ['missing ok', () => Response.json({ error: 'x'.repeat(500) })],
    ['invalid JSON', () => new Response('Not JSON')],
  ]) {
    await t.test(`${label} preserves fields and opens email and copy fallback`, async t => {
      await mount(t, entry)
      fetch.mock.mockImplementationOnce(response)
      await fill(fields)
      await act(submit)
      assert.equal(get('[role=alert]').textContent.trim(), [r.submitError, detail].filter(Boolean).join(' '))
      assert.equal(get('details').open, true)
      assert.equal(get('[type=submit]').disabled, false)
      const draft = new URL(get('details a').href)
      assert.equal(draft.protocol + draft.pathname, 'mailto:contact@swarmtech.llc')
      const body = draft.searchParams.get('body')
      for (const value of [...Object.values(fields), entry.title, entry.id, 'Artist @art']) assert.ok(body.includes(value), value)
      await act(() => get('details button').click())
      assert.equal(get('details button').textContent, r.copied)
      assert.deepEqual(clipboard.writeText.mock.calls.at(-1).arguments, [body])
      assert.equal(fetch.mock.callCount(), 1)
    })
  }

  await t.test('a footer request can be edited and retried after an error, including success without an ID', async t => {
    await mount(t)
    fetch.mock.mockImplementationOnce(() => Response.json({ ok: false }))
    await fill(fields)
    await act(submit)
    assert.ok(get('[role=alert]'))
    await fill({ work_url: 'new-id' })
    fetch.mock.mockImplementationOnce(() => Response.json({ ok: true }))
    await act(submit)
    assert.equal(fetch.mock.callCount(), 2)
    assert.deepEqual(JSON.parse(fetch.mock.calls[1].arguments[1].body), { ...fields, work_url: 'new-id' })
    assert.ok(get('dialog').textContent.includes(r.successMessage))
    assert.ok(!get('dialog').textContent.includes(r.referenceId))
    assert.equal(get('[role=alert]'), null)
  })

  await t.test('email fallback works before submission, including manual copy and edits', async t => {
    await mount(t, { ...entry, source_url: '' })
    assert.equal(input('work_url').value, entry.id)
    await fill({ name: fields.name, email: fields.email, statement: fields.statement })
    await act(() => get('summary').click())
    clipboard.writeText.mock.mockImplementationOnce(async () => { throw new Error('Clipboard unavailable') })
    await act(() => get('details button').click())
    assert.equal(get('[role=status]').textContent, r.failed)
    assert.equal(get('textarea[readonly]').value, new URL(get('details a').href).searchParams.get('body'))
    await fill({ name: 'Another name' })
    assert.equal(get('textarea[readonly]'), null)
    assert.equal(fetch.mock.callCount(), 0)
  })
})
