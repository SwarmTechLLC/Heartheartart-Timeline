import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { date, displayTitle, localTimeZone, metric, type TimelineEntry, type Metrics } from './archive'
import { countLabel, detectLocale, isLocale, languageCodes, languages, messages, type Locale } from './i18n'
import { Icon } from './Icons'

function browserLocale() {
  return detectLocale(navigator.languages, navigator.language)
}

function preference(): Locale | '' {
  try {
    const stored = localStorage.getItem('hha.language') ?? localStorage.getItem('language')
    if (isLocale(stored)) return stored
  } catch { /* Storage may be disabled. */ }
  return ''
}

const presets = [
  'UTC', 'America/Los_Angeles', 'America/New_York', 'America/Chicago', 'America/Denver',
  'America/Sao_Paulo', 'Europe/London', 'Europe/Berlin', 'Europe/Kyiv', 'Asia/Shanghai',
  'Asia/Taipei', 'Asia/Tokyo', 'Asia/Seoul', 'Asia/Singapore', 'Asia/Kolkata',
  'Australia/Sydney', 'Pacific/Auckland',
]

function offsetFormatter(timeZone: string) {
  try {
    return new Intl.DateTimeFormat('en', { timeZone, timeZoneName: 'shortOffset' })
  } catch { /* Unknown zone in storage or an older browser's time zone database. */ }
}

function zonePreference() {
  try {
    const zone = localStorage.getItem('hha.timezone') ?? localStorage.getItem('timezone')
    if (zone && !/^[+-]/.test(zone) && offsetFormatter(zone)) return zone
  } catch { /* Storage may be disabled. */ }
  return ''
}

export function browserPreferences() {
  return {
    now: Date.now(), localZone: localTimeZone(), zone: zonePreference(),
    automatic: browserLocale(), manual: preference(),
  }
}

function localize(locale: Locale, manual: string, choose: (code: string) => void,
  localZone: string, zone: string, chooseZone: (zone: string) => void, now: number) {
  const t = messages[locale]
  const rules = new Intl.PluralRules(locale)
  const timeZone = zone || localZone
  return {
    locale, t, manual, choose, localZone, zone, timeZone, chooseZone, now,
    label: (key: 'entries' | 'artworks' | 'artists', n: number) => countLabel(t[key], rules.select(n)),
    date: (value: string, format?: Parameters<typeof date>[1]) => date(value, format, locale, timeZone),
    titleOf: (entry: TimelineEntry) => displayTitle(entry, t.untitled),
    metric: (value: Metrics['views']) => metric(value, locale),
  }
}

const LanguageContext = createContext<ReturnType<typeof localize> | null>(null)
export function useLanguage() {
  const language = useContext(LanguageContext)
  if (!language) throw new Error('Missing LanguageProvider')
  return language
}

export function LanguageProvider({ children, initial }: {
  children: ReactNode, initial: ReturnType<typeof browserPreferences>
}) {
  const [settings, setSettings] = useState(initial)
  const { manual, automatic, localZone, zone, now } = settings
  const locale = manual || automatic
  const value = useMemo(() => localize(locale, manual, choose, localZone, zone, chooseZone, now),
    [locale, manual, localZone, zone, now])

  useEffect(() => {
    setSettings(browserPreferences())
    const update = () => setSettings(prev => ({ ...prev, automatic: browserLocale() }))
    window.addEventListener('languagechange', update)
    return () => window.removeEventListener('languagechange', update)
  }, [])

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  function choose(code: string) {
    const next = isLocale(code) ? code : ''
    setSettings(prev => ({ ...prev, manual: next }))
    try {
      if (next) localStorage.setItem('hha.language', next)
      else { localStorage.removeItem('hha.language'); localStorage.removeItem('language') }
    } catch { /* Keep the in-memory choice for this visit. */ }
  }

  function chooseZone(next: string) {
    setSettings(prev => ({ ...prev, zone: next }))
    try {
      if (next) localStorage.setItem('hha.timezone', next)
      else { localStorage.removeItem('hha.timezone'); localStorage.removeItem('timezone') }
    } catch { /* Keep the in-memory choice for this visit. */ }
  }

  return <LanguageContext value={value}>{children}</LanguageContext>
}

export function LanguageSwitcher() {
  const { t, locale, manual, choose } = useLanguage()
  return <label className="language" title={t.language + ' · ' + languages[locale]}>
    <Icon name="globe" size={17}/><span>{languageCodes[locale]}</span><Icon name="chevron" size={14}/>
    <select aria-label={t.language} name="language" value={manual} onChange={e => choose(e.target.value)}>
      <option value="">{t.auto}</option>
      {Object.entries(languages).map(([code, name]) => <option key={code} lang={code} value={code}>{name}</option>)}
    </select>
  </label>
}

export function TimeZoneSwitcher() {
  const { t, timeZone, zone, localZone, chooseZone, now } = useLanguage()
  const [focusedAt, setFocusedAt] = useState<number>()
  const offsets = useMemo(() => {
    const zones = new Set([...presets, localZone, timeZone])
    const options = new Map<string, string>()
    for (const name of zones) {
      const offset = offsetFormatter(name)?.formatToParts(focusedAt ?? now).find(p => p.type === 'timeZoneName')
      if (offset) options.set(name, offset.value)
    }
    return options
  }, [localZone, timeZone, now, focusedAt])
  const label = (name: string) => `${name} (${offsets.get(name)})`
  const local = `${t.localTime} · ${label(localZone)}`
  return <label className="language timezone" title={`${t.timeZone} · ${zone ? label(zone) : local}`}>
    <Icon name="clock" size={17}/><span>{offsets.get(timeZone)}</span><Icon name="chevron" size={14}/>
    <select aria-label={t.timeZone} name="timezone" value={zone} onFocus={() => setFocusedAt(Date.now())} onChange={e => chooseZone(e.target.value)}>
      <option value="">{local}</option>
      {[...offsets.keys()].map(name => <option key={name} value={name}>{label(name)}</option>)}
    </select>
  </label>
}
