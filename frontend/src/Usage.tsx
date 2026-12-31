import { dayKey, platforms, type Platform } from './archive'
import { PlatformIcon } from './Icons'
import { useLanguage } from './Language'
import { CopyrightContact } from './Removal'

const sources: Record<Platform, string> = {
  discord: 'https://discord.com/', vgen: 'https://vgen.co/', skeb: 'https://skeb.jp/',
  pixiv: 'https://www.pixiv.net/', x: 'https://x.com/', bilibili: 'https://www.bilibili.com/', telegram: 'https://t.me/',
}

export function Footer({ updated, requestRemoval }: { updated?: string, requestRemoval: () => void }) {
  const { t, date, timeZone, now } = useLanguage()
  return <footer className="wrap">
    <div>
      <p>© {dayKey(now, timeZone).slice(0, 4)} <a href="https://www.swarmtech.llc" target="_blank" rel="noopener noreferrer">Swarm Technologies LLC</a>. {t.rights}</p>
      <p>{t.ownership}</p>
      <p className="copyright"><CopyrightContact/>
        <button className="request-removal" aria-haspopup="dialog" onClick={requestRemoval}>{t.removal.request}</button>
      </p>
      {updated && <time dateTime={updated}>{t.updated} {date(updated, 'full')}</time>}
    </div>
    <nav aria-label={t.sources}>
      {(Object.keys(sources) as Platform[]).map(site => <a key={site} href={sources[site]} target="_blank" rel="noopener noreferrer">
        <PlatformIcon platform={site} size={15}/>{platforms[site]}
      </a>)}
    </nav>
  </footer>
}
