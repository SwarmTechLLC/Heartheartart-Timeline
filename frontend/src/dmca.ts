export const DMCA_ENDPOINT = 'https://fanart.xiaoyuan151.top/api/dmca'

export const limits = { name: 4000, email: 4000, work_url: 4000, statement: 20000 }
export type Field = keyof typeof limits
export type DmcaPayload = Record<Field, string>
export type Details = [label: string, value: string][]
type Errors = Partial<Record<Field, 'required' | 'invalidEmail' | 'tooLong'>>

export function formatLines(details: Details) {
  return details.map(([label, value]) => `${label}: ${value.trim()}`).join('\n')
}

export function buildDmcaPayload(fields: DmcaPayload, artwork: Details = []): DmcaPayload {
  const reason = fields.statement.trim()
  // Artwork metadata must never satisfy the required reason on its own.
  return {
    name: fields.name.trim(),
    email: fields.email.trim(),
    work_url: fields.work_url.trim(),
    statement: reason && artwork.length ? `${reason}\n\n${formatLines(artwork)}`.trim() : reason,
  }
}

export function validateDmca(payload: DmcaPayload): Errors {
  const errors: Errors = {}
  for (const field of Object.keys(limits) as Field[]) {
    const value = payload[field].trim()
    if (!value) errors[field] = 'required'
    else if (value.length > limits[field]) errors[field] = 'tooLong'
    else if (field === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) errors.email = 'invalidEmail'
  }
  return errors
}
