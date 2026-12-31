'use client'

import App from '../App'
import { LanguageProvider } from '../Language'
import { useArchive } from '../useArchive'

export default function Timeline({ builtAt }: { builtAt: number }) {
  const archive = useArchive()
  return <LanguageProvider initial={{ now: builtAt, localZone: 'UTC', automatic: 'en', manual: '', zone: '' }}>
    <App {...archive}/>
  </LanguageProvider>
}
