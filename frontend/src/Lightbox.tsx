import { useEffect, useRef, useState } from 'react'
import { cleanCaption, coverIndex, fileSize, platforms, type TimelineEntry } from './archive'
import { authorKey } from './authors'
import { useLanguage } from './Language'
import { Icon, PlatformIcon } from './Icons'
import { Artwork } from './Browse'

interface LightboxProps {
  entry: TimelineEntry
  initialIndex?: number
  close: () => void
  requestRemoval: () => void
  viewAuthor: (key: string) => void
}

const metrics = ['likes', 'bookmarks', 'views', 'reposts', 'coins'] as const

export default function Lightbox({ entry, initialIndex, close, requestRemoval, viewAuthor }: LightboxProps) {
  const { t, locale, date, titleOf, metric } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const touchStart = useRef(0)
  const [requestedIndex, setIndex] = useState(() => initialIndex ?? coverIndex(entry))
  const [dimensions, setDimensions] = useState<Record<string, string>>({})
  const { images, platform } = entry
  const index = Math.min(requestedIndex, images.length - 1)
  const image = images[index]
  const title = titleOf(entry)
  const caption = cleanCaption(entry.text)
  const move = (step: number) => setIndex((index + step + images.length) % images.length)

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    const oldOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      element.close()
      document.body.style.overflow = oldOverflow
    }
  }, [])
  useEffect(() => {
    const list = strip.current
    if (!list) return
    const target = list.children[index] as HTMLElement
    list.scrollTo({ left: target.offsetLeft - (list.clientWidth - target.clientWidth) / 2, behavior: 'smooth' })
  }, [index, images.length])

  return <dialog ref={dialog} aria-labelledby="art-title" onCancel={close}
    onClick={event => { if (event.target === event.currentTarget) close() }}
    onKeyDown={event => {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        move(event.key === 'ArrowRight' ? 1 : -1)
      }
    }}>
    <div className="lightbox">
      <button aria-label={t.close} className="round close" onClick={close}><Icon name="close" size={21}/></button>
      <div className="viewer">
        <div className="stage"
          onTouchStart={event => { touchStart.current = event.touches[0].clientX }}
          onTouchEnd={event => {
            const delta = event.changedTouches[0].clientX - touchStart.current
            if (Math.abs(delta) > 60) move(delta < 0 ? 1 : -1)
          }}>
          <Artwork key={image.url} src={image.url} alt={title + ' — ' + (index + 1)} eager
            onLoad={el => setDimensions(prev => ({ ...prev, [image.url]: el.naturalWidth + ' × ' + el.naturalHeight }))}/>
          {images.length > 1 && <>
            <span className="position" aria-live="polite">{index + 1} / {images.length}</span>
            <button className="round prev" aria-label={t.previous} onClick={() => move(-1)}><Icon name="left" size={22}/></button>
            <button className="round next" aria-label={t.next} onClick={() => move(1)}><Icon name="right" size={22}/></button>
          </>}
        </div>
        {images.length > 1 && <div className="strip" ref={strip}>
          {images.map((img,i) => <button key={img.r2_key} aria-pressed={i === index} aria-label={t.show(i + 1)} onClick={() => setIndex(i)}>
            <img src={img.url} alt="" loading="lazy"/>
          </button>)}
        </div>}
      </div>
      <aside className="details">
        <div className="source"><PlatformIcon platform={platform}/>{platforms[platform]}<span>·</span><time dateTime={entry.posted_at} title={date(entry.posted_at, 'full')}>{date(entry.posted_at)}</time></div>
        <h2 id="art-title">{title}</h2>
        <button className="credit" onClick={() => viewAuthor(authorKey(entry))} aria-label={t.author.view(entry.author_name)}>
          {entry.author_name} <span>@{entry.author_handle.replace(/^@/, '')}</span>
        </button>
        {caption && caption !== title && <p className="caption" tabIndex={0}>{caption}</p>}
        <div className="metrics">
          {metrics.map(key => entry.metrics[key] != null && <span key={key}><Icon name={key === 'likes' ? 'heart' : key} size={16}/>{t.metrics[key]}<b>{metric(entry.metrics[key])}</b></span>)}
          <span><Icon name="sparkle" size={16}/>{t.quality}<b>{entry.quality_score.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b></span>
        </div>
        <div className="specs">{dimensions[image.url] && dimensions[image.url] + ' px · '}{fileSize(image.bytes, locale)}</div>
        <div className="outbound">
          <a href={entry.source_url} target="_blank" rel="noopener noreferrer">{t.source(platforms[platform])} <Icon name="external" size={17}/></a>
          <a href={image.url} target="_blank" rel="noopener noreferrer">{t.full} <Icon name="external" size={17}/></a>
        </div>
        <div className="id">{entry.id}</div>
        <button className="request-removal" aria-haspopup="dialog" onClick={requestRemoval}>{t.removal.request}</button>
      </aside>
    </div>
  </dialog>
}
