import { useMemo } from 'react'
import { selectFeaturedEntry, type Timeline, type TimelineEntry } from './archive'
import { authorKey } from './authors'
import { Icon } from './Icons'
import { useLanguage } from './Language'

export default function Hero({ data, open, viewAuthor }: {
  data?: Timeline, open: (entry: TimelineEntry) => void, viewAuthor: (key: string) => void
}) {
  const { t, date, label, titleOf, locale, timeZone } = useLanguage()
  const { featured, stats } = useMemo(() => {
    const entries = data?.entries ?? []
    return {
      featured: selectFeaturedEntry(entries, new Date(), timeZone),
      stats: [
        ['stack', 'entries', entries.length],
        ['image', 'artworks', entries.reduce((sum, item) => sum + item.images.length, 0)],
        ['users', 'artists', new Set(entries.map(authorKey)).size],
      ] as const,
    }
  }, [data, timeZone])
  const entries = data?.entries
  const start = entries?.length ? date(entries.at(-1)!.posted_at) : '—'
  const end = entries?.length ? date(entries[0].posted_at) : '—'
  const title = featured && titleOf(featured)

  return <section className="hero">
    {featured && <img key={featured.images[0].url} className="backdrop" src={featured.images[0].url} alt="" fetchPriority="high"
      data-artwork={featured.id} onError={event => { event.currentTarget.hidden = true }}/>}
    <div className="wrap banner">
      <div className="intro">
        <div className="eyebrow">
          <svg width="34" height="18" viewBox="0 0 34 18" fill="none" aria-hidden="true"><path d="M1 9h6l3-5 4 11 4-14 4 11 3-6 2 3h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
          {t.eyebrow}
        </div>
        <h1 tabIndex={-1}>{t.headline}</h1>
        <p className="subtitle">{t.subtitle}</p>
        <div className="stats">
          {stats.map(([icon, key, n]) => <span key={key}><Icon name={icon}/><b>{data ? n.toLocaleString(locale) : '—'}</b>{label(key, n)}</span>)}
          <span><Icon name="calendar"/>{start === end ? start : `${start} – ${end}`}</span>
        </div>
      </div>
      {featured && title && <div className="featured">
        <button className="featured-open" onClick={() => open(featured)}
          title={title} aria-label={t.open(title, featured.author_name)}>
          <Icon name="image" size={15}/><strong className="truncate">{title}</strong>
        </button>
        <span>·</span>
        <button className="featured-credit" aria-label={t.author.view(featured.author_name)} onClick={() => viewAuthor(authorKey(featured))}>
          <span className="truncate">{featured.author_name}</span>
        </button>
        <Icon name="expand" size={14}/>
      </div>}
    </div>
  </section>
}
