import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import type { TimelineEntry } from './archive'
import { buildDmcaPayload, DMCA_ENDPOINT, formatLines, limits, validateDmca, type Details, type DmcaPayload } from './dmca'
import { Icon } from './Icons'
import { useLanguage } from './Language'

const contact = 'contact@swarmtech.llc'

export function CopyrightContact() {
  const { t } = useLanguage()
  return <span>{t.removal.contact} <a href={`mailto:${contact}`}>{contact}</a></span>
}

async function copyRequest(text: string, dialog: HTMLDialogElement) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // The rest of the document is inert while the modal is open.
    if (!dialog.open) return false
    const previous = document.activeElement
    const field = document.createElement('textarea')
    field.value = text
    field.readOnly = true
    field.style.cssText = 'position:fixed;top:0;opacity:0'
    dialog.append(field)
    try {
      field.select()
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      field.remove()
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }
}

function EmailFallback({ fields, details, failed }: { fields: DmcaPayload, details: Details, failed: boolean }) {
  const { t: { removal: t } } = useLanguage()
  const [status, setStatus] = useState<'copied' | 'failed'>()
  const subject = `Heartheartart · ${t.title}`
  const body = subject + '\n\n' + formatLines([
    [t.requester, fields.name], [t.email, fields.email], [t.reference, fields.work_url],
    ...details, [t.reason, fields.statement],
  ])
  const draft = `mailto:${contact}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`

  useEffect(() => setStatus(undefined), [body])

  return <details open={failed}>
    <summary>{t.preferEmail}</summary>
    <div className="outbound removal-actions">
      <a href={draft}>{t.draft}<Icon name="external" size={16}/></a>
      <button type="button" aria-live="polite" onClick={async event => {
        const copied = await copyRequest(body, event.currentTarget.closest('dialog')!)
        setStatus(copied ? 'copied' : 'failed')
      }}>{status === 'copied' ? t.copied : t.copy}</button>
    </div>
    <div role="status">{status === 'failed' && t.failed}</div>
    {status === 'failed' && <textarea readOnly aria-label={t.title} value={body} rows={6} onFocus={e => e.target.select()}/>}
  </details>
}

type Submission = { state: 'idle' | 'submitting' } | { state: 'success', id?: string } | { state: 'error', error?: string }

async function submitRequest(payload: DmcaPayload, artworkId?: string): Promise<Submission> {
  try {
    const response = await fetch(DMCA_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, artwork_id: artworkId }),
    })
    const result = await response.json()
    if (response.ok && result?.ok === true) {
      return { state: 'success', id: typeof result.id === 'string' ? result.id.trim() : undefined }
    }
    const error = typeof result?.error === 'string' ? result.error.trim() : ''
    return { state: 'error', error: error.length <= 200 ? error : undefined }
  } catch {
    return { state: 'error' }
  }
}

export function RemovalDialog({ entry, close }: { entry?: TimelineEntry, close: () => void }) {
  const { t: { removal: t }, titleOf } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const feedback = useRef<HTMLDivElement>(null)
  const inFlight = useRef(false)
  const [fields, setFields] = useState<DmcaPayload>({
    name: '', email: '', work_url: entry?.source_url || entry?.id || '', statement: '',
  })
  const [showErrors, setShowErrors] = useState(false)
  const [submission, setSubmission] = useState<Submission>({ state: 'idle' })
  const submitting = submission.state === 'submitting'

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  useEffect(() => {
    feedback.current?.focus()
  }, [submission])

  const handle = entry?.author_handle ? '@' + entry.author_handle.replace(/^@/, '') : ''
  const details: Details = entry ? [
    [t.artwork, titleOf(entry)],
    [t.id, entry.id],
    [t.author, `${entry.author_name} ${handle}`.trim()],
  ] : []
  const controls = [
    ['name', t.requester, t.requesterHint],
    ['email', t.email, t.emailHint],
    ['work_url', t.reference, t.referenceHint],
    ['statement', t.reason, t.reasonHint],
  ] as const
  const payload = buildDmcaPayload(fields, details)
  const errors = validateDmca(payload)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || submitting) return
    const invalid = controls.find(([name]) => errors[name])
    if (invalid) {
      setShowErrors(true)
      event.currentTarget.querySelector<HTMLElement>(`[name="${invalid[0]}"]`)?.focus()
      return
    }
    inFlight.current = true
    setSubmission({ state: 'submitting' })
    setSubmission(await submitRequest(payload, entry?.id))
    inFlight.current = false
  }

  return <dialog className="removal" ref={dialog} aria-labelledby="removal-title" onClose={close}
    onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
    <div className="removal-content">
      <div className="removal-heading">
        <h2 id="removal-title">{submission.state === 'success' ? t.successTitle : t.title}</h2>
        <button className="round" aria-label={t.close} onClick={() => dialog.current?.close()}><Icon name="close"/></button>
      </div>
      <div className="removal-notice">
        <CopyrightContact/>
        <p>{t.response} {t.dmca}</p>
      </div>
      {submission.state === 'success' ? <>
        <div ref={feedback} tabIndex={-1} className="removal-success">
          <p>{t.successMessage}</p>
          {submission.id && <p>{t.referenceId}: <strong>{submission.id}</strong></p>}
        </div>
        <button className="removal-primary" onClick={() => dialog.current?.close()}>{t.done}</button>
      </> : <form noValidate aria-busy={submitting} onSubmit={submit}>
        {entry && <dl>{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        {controls.map(([name, label, placeholder]) => {
          const error = showErrors && errors[name]
          const id = `removal-${name}`
          const props = {
            id, name, placeholder, required: true, disabled: submitting, value: fields[name],
            'aria-invalid': !!error, 'aria-describedby': error ? `${id}-error` : undefined,
            onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
              setFields({ ...fields, [name]: e.target.value }),
          }
          const extra = payload[name].length - fields[name].trim().length
          return <div className="removal-field" key={name}>
            <label htmlFor={id}>{label}</label>
            {name === 'statement' ? <textarea {...props} rows={3}/> :
              <input {...props} type={name === 'email' ? 'email' : 'text'} autoComplete={name === 'work_url' ? 'off' : name}/>}
            {error && <span className="removal-error" id={`${id}-error`}>
              {error === 'tooLong' ? t.tooLong(limits[name] - extra) : t[error]}
            </span>}
          </div>
        })}
        <button className="removal-primary" type="submit" disabled={submitting} aria-live="polite">
          {submitting ? t.submitting : t.submit}
        </button>
        {submission.state === 'error' && <div role="alert" className="removal-error" ref={feedback} tabIndex={-1}>
          {t.submitError} {submission.error}
        </div>}
        {!submitting && <EmailFallback fields={fields} details={details} failed={submission.state === 'error'}/>}
      </form>}
    </div>
  </dialog>
}
