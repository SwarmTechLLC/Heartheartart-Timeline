import { useEffect, useMemo, useRef, useState } from 'react'
import { compare, platforms, type Platform, type SelectedCharacter, type TimelineEntry, type Sort } from './archive'
import { characters, filterArchive, filterUrl, parseFilters, platformKeys, toggle } from './filters'
import type { useArchive } from './useArchive'
import Hero from './Hero'
import { LanguageSwitcher, TimeZoneSwitcher, useLanguage } from './Language'
import { indexAuthors } from './authors'
import { AuthorHeader, AuthorPicker } from './AuthorControls'
import { Footer } from './Usage'
import { Icon, PlatformIcon, PixelHeart } from './Icons'
import { Cards, TimelineView } from './Browse'
import Lightbox from './Lightbox'
import { RemovalDialog } from './Removal'

export default function App({ data, error, retry, initialSearch }: ReturnType<typeof useArchive> & { initialSearch?: string }) {
  const { t, locale, date, label: countLabel } = useLanguage()
  const { sorts } = t
  const [timelineMode, setTimelineMode] = useState(false)
  const [light, setLight] = useState(false)
  const [filters, setFilters] = useState(() => parseFilters(initialSearch))
  const [restored, setRestored] = useState(false)
  useEffect(() => {
    setFilters(parseFilters(location.search))
    try { setLight((localStorage.getItem('hha.theme') ?? localStorage.getItem('theme')) === 'light') } catch { setLight(false) }
    setRestored(true)
  }, [])
  const { query, author } = filters
  const authors = useMemo(() => indexAuthors(data?.entries ?? []), [data])
  const currentAuthor = authors.get(author)
  const timeline = !!author || timelineMode
  const setQuery = (query: string) => setFilters(prev => ({ ...prev, query }))
  const selectCharacter = (value?: SelectedCharacter) =>
    setFilters(prev => ({ ...prev, characters: value ? [value] : [] }))
  const selectPlatform = (value: Platform) =>
    setFilters(prev => ({ ...prev, platforms: toggle(prev.platforms, value) }))
  const selectAuthor = (value: string) =>
    setFilters(prev => ({ ...prev, authors: toggle(prev.authors, value) }))
  const clear = () => setFilters({ ...parseFilters(), author, authors: author ? filters.authors : [] })
  useEffect(() => {
    if (!restored) return
    const url = filterUrl(new URL(location.href), filters)
    if (url.href !== location.href) history.replaceState(null, '', url)
  }, [filters, restored])

  const [sort, setSort] = useState<Sort>('newest')
  const [removal, setRemoval] = useState<{ entry?: TimelineEntry }>()
  const [selected, setSelected] = useState<{ id: string, index?: number }>()
  function viewAuthor(key: string) {
    setSelected(undefined)
    if (key !== author) {
      const next = { ...filters, author: key }
      history.pushState(null, '', filterUrl(new URL(location.href), next))
      setFilters(next)
    }
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'instant' })
      document.querySelector('h1')?.focus({ preventScroll: true })
    })
  }
  useEffect(() => {
    const restore = () => {
      setSelected(undefined)
      setFilters(parseFilters(location.search))
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])
  const open = (entry: TimelineEntry) => setSelected({ id: entry.id })
  const selectedEntry = selected && data?.entries.find(entry => entry.id === selected.id)
  useEffect(() => {
    if (selected && !selectedEntry) setSelected(undefined)
  }, [selected, selectedEntry])
  const [scrolled, setScrolled] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !document.querySelector('dialog[open]') && e.target !== input.current) {
        e.preventDefault()
        input.current?.focus()
        window.scrollTo({ top: 0 })
      }
    }
    const onScroll = () => setScrolled(window.scrollY > 640)
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])
  useEffect(() => {
    if (!restored) return
    document.documentElement.dataset.theme = light ? 'light' : 'dark'
    try { localStorage.setItem('hha.theme', light ? 'light' : 'dark') } catch { /* Session only */ }
  }, [light, restored])

  const { results: matched, platformCounts, characterCounts, authorCounts } = useMemo(
    () => filterArchive(data?.entries ?? [], filters), [data, filters])
  const results = useMemo(() => timeline ? matched : [...matched].sort(compare(sort)), [matched, sort, timeline])
  const chips = [
    ...filters.characters.map(value => ({ key: 'character-' + value, label: t.characters[value], remove: () => selectCharacter() })),
    ...filters.platforms.map(value => ({ key: 'platform-' + value, label: platforms[value], remove: () => selectPlatform(value) })),
    ...(author ? [] : filters.authors.map(value => {
      const item = authors.get(value)
      const label = item ? platforms[item.platform] + ' · ' + item.name + ' @' + item.handle : value
      return { key: 'author-' + value, label, remove: () => selectAuthor(value) }
    })),
    ...(query.trim() ? [{ key: 'query', label: query.trim(), remove: () => setQuery('') }] : []),
  ]
  const countText = (count: number) => count.toLocaleString(locale) + ' ' + countLabel('entries', count)

  return <div className="app" data-character={filters.characters[0] ?? 'All'}>
    <header>
      <div className="wrap topbar">
        <a href="./" className="brand"><img src="/heart.svg" width="36" height="34" alt=""/><span>Heartheartart</span><span className="subbrand">{t.timeline}</span></a>
        {!author && <nav className="views" aria-label={t.view}>
          <button aria-pressed={!timeline} onClick={() => setTimelineMode(false)}><Icon name="gallery"/>{t.gallery}</button>
          <button aria-pressed={timeline} onClick={() => setTimelineMode(true)}><Icon name="timeline"/>{t.timeline}</button>
        </nav>}
        <div className="search">
          <Icon name="search" size={19}/>
          <input ref={input} aria-label={t.search} name="q" type="search" placeholder={t.search + '…'} value={query} onChange={e => setQuery(e.target.value)}/>
          {query ? <button aria-label={t.clearSearch} onClick={() => { setQuery(''); input.current?.focus() }}><Icon name="close" size={16}/></button> : <kbd>/</kbd>}
        </div>
        {data && <time className="updated" dateTime={data.generated_at} title={date(data.generated_at, 'full')}>
          <i/>{t.updated} {date(data.generated_at)}
        </time>}
        <div className="preferences">
          <LanguageSwitcher/>
          <TimeZoneSwitcher/>
          <button className="theme" aria-label={light ? t.dark : t.light} onClick={() => setLight(!light)}><Icon name={light ? 'moon' : 'sun'} size={21}/></button>
        </div>
      </div>
    </header>
    {author ? data && <AuthorHeader author={currentAuthor} back={() => viewAuthor('')}/> :
      <Hero data={data} open={entry => setSelected({ id: entry.id, index: 0 })} viewAuthor={viewAuthor}/>}
    <main className="wrap">
      {!data ? error ? <div className="empty" role="alert"><h2>{t.error}</h2><button onClick={retry}>{t.retry}</button></div>
        : <div role="status" className="cards loading-grid" aria-label={t.loading}>{Array.from({ length: 10 }, (_,i) => <div className="art loading" key={i}/>)}</div> :
        author && !currentAuthor ? null : <>
          <section aria-label={t.filters} className="filters">
            <div className="controls">
              <div className="characters" role="group" aria-label={t.character}>
                <button aria-pressed={!filters.characters.length} title={countText(characterCounts.All)}
                  onClick={() => selectCharacter()}>{t.characters.All}</button>
                {characters.map(c => <button key={c} onClick={() => selectCharacter(c)}
                  title={countText(characterCounts[c])} aria-pressed={filters.characters[0] === c}>
                  <PixelHeart broken={c === 'Evil Neuro'}/>
                  {t.characters[c]}
                </button>)}
              </div>
              <div className="platforms" role="group" aria-label={t.platform}>
                <button aria-pressed={!filters.platforms.length} onClick={() => setFilters({ ...filters, platforms: [] })}>
                  {t.characters.All} <span>{platformCounts.all}</span>
                </button>
                {platformKeys.map(p => <button key={p} title={platforms[p]} aria-pressed={filters.platforms.includes(p)} onClick={() => selectPlatform(p)}>
                  <PlatformIcon platform={p}/><span className="platform-name">{platforms[p]}</span> <span>{platformCounts[p]}</span>
                </button>)}
              </div>
              {!author && <AuthorPicker authors={authors} counts={authorCounts} selected={filters.authors}
                toggle={selectAuthor} view={viewAuthor}/>}
              <label className="sorting" title={sorts[sort]} data-sort={sort}>
                <Icon name="sort" size={18}/><span>{sorts[sort]}</span>
                <span className="sort-short">{t.short[sort]}</span>
                <Icon name="chevron" size={15}/>
                <select value={sort} aria-label={t.sort} name="sort" onChange={e => setSort(e.target.value as Sort)}>
                  {Object.entries(sorts).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                </select>
              </label>
            </div>
            {!!chips.length && <div className="summary">
              <span role="status">{countText(results.length)}</span>
              {chips.map(({ key, label, remove }) => <button onClick={remove} key={key} aria-label={t.removeFilter(label)}
                title={t.removeFilter(label)}><span className="truncate">{label}</span><Icon name="close" size={14}/></button>)}
              <button onClick={clear} aria-label={t.reset}>{t.clear}</button>
            </div>}
          </section>
          {!results.length ? <div className="empty"><Icon name="search" size={34}/><h2>{author ? t.author.empty : t.empty}</h2><button onClick={clear}>{t.reset}</button></div> :
            timeline ? <TimelineView entries={results} sort={sort} open={open} viewAuthor={viewAuthor}/> : <Cards entries={results} open={open} viewAuthor={viewAuthor}/>}
        </>}
    </main>
    <Footer updated={data?.generated_at} requestRemoval={() => setRemoval({})}/>
    {scrolled && <button className="to-top round" aria-label={t.top} onClick={() => window.scrollTo({ top: 0 })}><Icon name="up"/></button>}
    {selectedEntry && <Lightbox entry={selectedEntry} viewAuthor={viewAuthor} initialIndex={selected?.index} close={() => setSelected(undefined)}
      requestRemoval={() => setRemoval({ entry: selectedEntry })}/>}
    {removal && <RemovalDialog entry={removal.entry} close={() => setRemoval(undefined)}/>}
  </div>
}
