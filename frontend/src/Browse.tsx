import { useEffect, useMemo, useRef, useState } from 'react'
import { coverIndex, groupByDay, platforms, type Sort, type TimelineEntry } from './archive'
import { authorKey } from './authors'
import { useLanguage } from './Language'
import { Icon, PlatformIcon } from './Icons'

export function Artwork({ src, alt, onLoad, eager = false }: {
  src: string
  alt: string
  onLoad?: (image: HTMLImageElement) => void
  eager?: boolean
}) {
  const { t } = useLanguage()
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading')
  return <span className={'art ' + status}>
    {status === 'failed' ? <span className="missing"><Icon name="image" size={30}/>{t.missing}</span> :
      <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setStatus('failed')}
        onLoad={event => { setStatus('loaded'); onLoad?.(event.currentTarget) }} />}
  </span>
}

type BrowseProps = { entries: TimelineEntry[], open: (entry: TimelineEntry) => void, viewAuthor: (key: string) => void }

export function Cards({ entries, open, viewAuthor }: BrowseProps) {
  const { t, date, titleOf, metric } = useLanguage()
  return <div className="cards">
    {entries.map((entry) => {
      const title = titleOf(entry)
      const cover = entry.images[coverIndex(entry)].url
      const credit = entry.author_name || '@' + entry.author_handle.replace(/^@/, '')
      const viewLabel = t.author.view(credit) + ' · ' + platforms[entry.platform]
      return <article key={entry.id} className="card">
        <button className="card-open" onClick={() => open(entry)} aria-label={t.open(title, credit)}>
          <span className="cover">
            <Artwork key={cover} src={cover} alt={title} />
            {entry.images.length > 1 && <span className="count"><Icon name="multiple" size={15}/>{entry.images.length}</span>}
          </span>
        </button>
        <span className="card-info">
          <span className="card-row">
            <strong className="truncate" title={title}>{title}</strong>
            {entry.metrics.likes != null && <span className="likes"><Icon name="heart" size={15}/>{metric(entry.metrics.likes)}</span>}
          </span>
          <span className="card-row secondary">
            <button className="author" title={viewLabel} aria-label={viewLabel} onClick={() => viewAuthor(authorKey(entry))}>
              <PlatformIcon platform={entry.platform} size={15}/><span className="truncate">{credit}</span>
            </button>
            <time dateTime={entry.posted_at} title={date(entry.posted_at, 'full')}>
              <span>{date(entry.posted_at)}</span><span>{date(entry.posted_at, 'day')}</span>
            </time>
          </span>
        </span>
      </article>
    })}
  </div>
}

export function TimelineView({ entries, sort, open, viewAuthor }: BrowseProps & { sort: Sort }) {
  const { t, date, timeZone, locale, label } = useLanguage()
  const days = useMemo(() => groupByDay(entries, timeZone, sort), [entries, timeZone, sort])
  const [active, setActive] = useState(days[0][0])
  const section = useRef<HTMLDivElement>(null)
  const rail = useRef<HTMLElement>(null)
  useEffect(() => {
    const sections = section.current!.querySelectorAll<HTMLElement>('section')
    function track() {
      // Find the last heading above the threshold without measuring every day on each scroll.
      let first = 0
      let last = sections.length - 1
      while (first < last) {
        const mid = Math.ceil((first + last) / 2)
        if (sections[mid].getBoundingClientRect().top <= 140) first = mid
        else last = mid - 1
      }
      const end = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
      setActive(sections[end ? sections.length - 1 : first].id)
    }
    track()
    window.addEventListener('scroll', track, { passive: true })
    return () => window.removeEventListener('scroll', track)
  }, [days])
  useEffect(() => {
    const nav = rail.current!
    const selected = nav.querySelector<HTMLElement>('[aria-current=true]')
    if (!selected) return
    const bounds = selected.getBoundingClientRect()
    const parent = nav.getBoundingClientRect()
    if (bounds.top < parent.top || bounds.bottom > parent.bottom) nav.scrollTop += bounds.top - parent.top - 40
    if (bounds.left < parent.left || bounds.right > parent.right) nav.scrollLeft += bounds.left - parent.left - 12
  }, [active, days, locale])

  return <div className="timeline">
    <nav className="rail" ref={rail} aria-label={t.jump}>
      {days.map(([day, items]) => <button key={day} aria-current={day === active}
        onClick={() => document.getElementById(day)?.scrollIntoView({ block: 'start' })}>
        {date(items[0].posted_at, 'short')} <span>{items.length.toLocaleString(locale)}</span>
      </button>)}
    </nav>
    <div className="spine" ref={section}>
      {days.map(([day, items]) => <section key={day} id={day}>
        <div className="day-heading">
          <h2>{date(items[0].posted_at, 'longDate')}</h2>
          <span>{items.length.toLocaleString(locale)} {label('entries', items.length)}</span>
        </div>
        <Cards entries={items} open={open} viewAuthor={viewAuthor}/>
      </section>)}
    </div>
  </div>
}
