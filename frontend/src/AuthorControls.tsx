import { useEffect, useMemo, useRef, useState } from 'react'
import { normalize, platforms } from './archive'
import { profileUrl, type Author } from './authors'
import { Icon, PlatformIcon } from './Icons'
import { useLanguage } from './Language'

interface PickerProps {
  authors: Map<string, Author>
  counts: Map<string, number>
  selected: string[]
  toggle: (key: string) => void
  view: (key: string) => void
}

export function AuthorPicker(props: PickerProps) {
  const { t, locale } = useLanguage()
  const [open, setOpen] = useState(false)
  return <>
    <button className="author-filter" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      <Icon name="users"/>{t.author.filter}
      {props.selected.length > 0 && <b>{props.selected.length.toLocaleString(locale)}</b>}
      <Icon name="chevron" size={15}/>
    </button>
    {open && <PickerDialog {...props} close={() => setOpen(false)}/>}
  </>
}

function PickerDialog({ authors, counts, selected, toggle, view, close }: PickerProps & { close: () => void }) {
  const { t: { author: copy }, label, locale } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const [search, setSearch] = useState('')
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  const sorted = useMemo(() => {
    const collator = new Intl.Collator(locale, { sensitivity: 'base', numeric: true })
    return [...authors.values()].sort((a, b) =>
      (counts.get(b.key) ?? 0) - (counts.get(a.key) ?? 0) || collator.compare(a.name, b.name))
  }, [authors, counts, locale])
  const term = normalize(search)
  const matches = sorted.filter(({ name, handle, platform }) =>
    !term || normalize(name + ' @' + handle + ' ' + platforms[platform]).includes(term))

  return <dialog className="author-picker" ref={dialog} aria-labelledby="picker-title" onCancel={close}
    onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="picker-body">
      <h2 id="picker-title">{copy.picker}</h2>
      <label className="picker-search">
        <Icon name="search"/>
        <input type="search" autoFocus value={search} placeholder={copy.search} aria-label={copy.search}
          onChange={event => setSearch(event.target.value)}/>
      </label>
      <div className="author-options">
        {!matches.length && <p role="status">{copy.noResults}</p>}
        {matches.map(({ key, name, handle, platform }) => {
          const count = counts.get(key) ?? 0
          const account = ' · ' + platforms[platform] + ' @' + handle
          const viewLabel = copy.view(name) + account
          return <div className="author-option" key={key}>
            <label>
              <input type="checkbox" checked={selected.includes(key)} onChange={() => toggle(key)}
                aria-label={copy.select(name) + account}/>
              <PlatformIcon platform={platform} size={20}/>
            </label>
            <button onClick={() => view(key)} aria-label={viewLabel} title={viewLabel}>
              <strong className="truncate">{name}</strong>
              <span className="truncate">@{handle}</span>
            </button>
            <span className="author-count">{count.toLocaleString(locale)} {label('entries', count)}</span>
          </div>
        })}
      </div>
      <div className="picker-actions">
        <span role="status">{copy.selected} · {selected.length.toLocaleString(locale)}</span>
        <button onClick={close}>{copy.done}</button>
      </div>
    </div>
  </dialog>
}

export function AuthorHeader({ author, back }: { author?: Author, back: () => void }) {
  const { t: { author: copy }, date, label, locale } = useLanguage()
  const start = author && date(author.earliest, 'longDate')
  const end = author && date(author.latest, 'longDate')
  return <section className="author-header">
    <div className="wrap">
      <button className="back-link" onClick={back}><Icon name="left"/>{copy.back}</button>
      {author ? <>
        <div className="eyebrow"><Icon name="timeline"/>{copy.timeline}</div>
        <div className="author-heading">
          <h1 tabIndex={-1}>{author.name}</h1>
          <a href={profileUrl(author)} target="_blank" rel="noopener noreferrer">
            {copy.profile}<Icon name="external" size={15}/>
          </a>
        </div>
        <div className="author-stats">
          <span className="author-badge"><PlatformIcon platform={author.platform}/>{platforms[author.platform]} @{author.handle}</span>
          <span><Icon name="stack" size={16}/>{author.count.toLocaleString(locale)} {label('entries', author.count)}</span>
          <span title={copy.dates}><Icon name="calendar" size={16}/>
            <span>{start === end ? start : start + ' – ' + end}</span>
          </span>
        </div>
      </> : <h1 tabIndex={-1}>{copy.missing}</h1>}
    </div>
  </section>
}
