import assert from 'node:assert/strict'
import { test } from 'node:test'
import { countLabel, detectLocale, isLocale, languages, messages } from '../src/i18n.ts'
import { date, displayTitle } from '../src/archive.ts'

test('browser preferences honor order, language fallback and English default', () => {
  assert.equal(detectLocale(['fr-FR', 'ja-JP', 'ko-KR']), 'ja')
  assert.equal(detectLocale(['en-GB', 'uk-UA']), 'en')
  assert.equal(detectLocale(['UK-ua']), 'uk')
  assert.equal(detectLocale([], 'ko-KR'), 'ko')
  assert.equal(detectLocale(undefined, 'zh-HK'), 'zh-TW')
  assert.equal(detectLocale(['de', 'es'], 'ja'), 'ja')
  assert.equal(detectLocale(['es-MX', 'fr']), 'en')
  assert.equal(detectLocale([]), 'en')
})

test('Chinese scripts take priority over regional defaults', () => {
  for (const tag of ['zh-TW', 'zh-HK', 'zh-Hant', 'zh-MO', 'ZH_hant_CN']) {
    assert.equal(detectLocale([tag]), 'zh-TW', tag)
  }
  for (const tag of ['zh', 'zh-CN', 'zh-SG', 'zh-Hans', 'zh-Hans-HK']) {
    assert.equal(detectLocale([tag]), 'zh-CN', tag)
  }
})

test('only supported manual preferences are valid and all six catalogs include the usage terms', () => {
  assert.deepEqual(Object.keys(languages), ['en', 'zh-CN', 'zh-TW', 'ja', 'uk', 'ko'])
  for (const invalid of [null, '', 'fr', 'zh', 'constructor', '__proto__']) assert.equal(isLocale(invalid), false)
  for (const locale of Object.keys(languages)) {
    assert.ok(isLocale(locale))
    const t = messages[locale]
    assert.deepEqual(Object.keys(t).sort(), Object.keys(messages.en).sort())
    for (const key of ['characters', 'metrics']) {
      assert.deepEqual(Object.keys(t[key]).sort(), Object.keys(messages.en[key]).sort())
    }
    for (const key of ['sorts', 'short']) {
      assert.deepEqual(Object.keys(t[key]), ['newest', 'oldest', 'quality'])
    }
    for (const key of ['tags', 'more', 'less', 'matchTags', 'tagMode']) {
      assert.equal(Object.hasOwn(t, key), false, `${locale}: ${key}`)
    }
    assert.ok(t.removeFilter('Pixiv').includes('Pixiv'))
    assert.match(t.prohibition, /SDXL LoRA/)
    assert.match(t.prohibition, /fine-tuning/)
    assert.match(t.prohibition, /DreamBooth/)
    assert.match(t.refusal, /SDXL LoRA/)
    assert.ok(t.permitted && t.allowed && t.ownership && t.rights)
    assert.equal(displayTitle({ title: '', text: '[图片]' }, t.untitled), t.untitled)
  }
  assert.match(messages.en.refusal, /must explicitly refuse/)
  assert.match(messages.en.allowed, /bulk downloads.*allowed/)
})

test('each locale introduces the latest fanart and explicitly rules out an archive', () => {
  const copy = {
    en: ['Latest fanart', /isn’t an archive/],
    'zh-CN': ['最新同人图', /近期投稿，不做归档/],
    'zh-TW': ['最新同人圖', /近期貼文，不做永久典藏/],
    ja: ['新着ファンアート', /アーカイブではありません/],
    uk: ['Нові фанарти', /не архів/],
    ko: ['최신 팬아트', /아카이브가 아닙니다/],
  }
  for (const locale of Object.keys(languages)) {
    const [headline, subtitle] = copy[locale]
    const t = messages[locale]
    assert.equal(t.headline, headline)
    assert.match(t.subtitle, subtitle)
    assert.equal(t.eyebrow, {
      en: 'Neuro-sama & Evil Neuro', 'zh-CN': 'Neuro-sama & Evil Neuro', 'zh-TW': 'Neuro-sama & Evil Neuro',
      ja: 'ネウロ様とイビルネウロ', uk: 'Нейро-сама та Зла Нейро', ko: '뉴로사마와 이블 뉴로',
    }[locale])
    assert.ok(t.loading && t.error)
    assert.doesNotMatch(JSON.stringify(t), /showcase|immerse|curated|seamless|elevate|—/i)
  }
})

test('Chinese catalogs preserve character names, artwork credits and filter labels', () => {
  for (const t of [messages['zh-CN'], messages['zh-TW']]) {
    assert.equal(t.eyebrow, 'Neuro-sama & Evil Neuro')
    assert.deepEqual(t.characters, { All: '全部', 'Neuro-sama': 'Neuro-sama', 'Evil Neuro': 'Evil Neuro' })
    assert.equal(t.open('星空', '小林'), t === messages['zh-CN'] ? '查看《星空》（画师：小林）' : '開啟《星空》（繪師：小林）')
    assert.ok(t.removeFilter('#星空').includes('#星空'))
  }
  assert.equal(messages['zh-CN'].ownership, '图片版权归原画师所有。')
  assert.equal(messages['zh-TW'].ownership, '圖片的著作權仍屬於原創作者。')
  assert.equal(messages['zh-TW'].gallery, '畫廊')
  assert.equal(messages['zh-TW'].sources, '貼文來源')
})

test('daily date formatting follows locale changes while preserving UTC grouping', () => {
  const timestamp = '2026-12-31T23:30:00-08:00'
  for (const locale of [...Object.keys(languages), 'en']) {
    for (const [key, options] of Object.entries({
      longDate: { day: 'numeric', month: 'long', year: 'numeric' }, day: { month: 'short', day: 'numeric' },
      short: { day: 'numeric', month: 'short', year: 'numeric' },
    })) {
      const expected = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(timestamp))
      assert.equal(date(timestamp, key, locale), expected)
    }
  }
})

test('counts use localized singular, few and plural forms', () => {
  const label = (lang, n) => countLabel(messages[lang].entries, new Intl.PluralRules(lang).select(n))
  assert.equal(label('en', 1), 'post')
  assert.equal(label('en', 0), 'posts')
  assert.equal(label('uk', 21), 'допис')
  assert.equal(label('uk', 22), 'дописи')
  assert.equal(label('uk', 12), 'дописів')
  assert.equal(label('zh-TW', 2), '則貼文')
})
