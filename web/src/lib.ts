export const TZ = 'Africa/Nairobi'
const OFFSET = '+03:00'

export const money = (n: number, currency = 'KES') =>
  `${currency} ${Math.round(n || 0).toLocaleString('en-KE')}`

export const moneyShort = (n: number) => {
  const v = Math.round(n || 0)
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(v % 1000 === 0 ? 0 : 1)}k`
  return `${v}`
}

/** Server timestamps are business-local (Africa/Nairobi) without an offset. */
export const dt = (iso: string) => new Date(iso.length <= 16 ? `${iso}:00${OFFSET}` : iso)

const fmt = (date: Date, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...opts }).format(date)

export const fmtTime = (iso: string) => fmt(dt(iso), { hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', '').toLowerCase()

export const fmtDay = (iso: string | Date) => fmt(typeof iso === 'string' ? dt(iso) : iso, { weekday: 'short', day: 'numeric', month: 'short' })

export const fmtLongDay = (iso: string | Date) => fmt(typeof iso === 'string' ? dt(iso) : iso, { weekday: 'long', day: 'numeric', month: 'long' })

export const hourOf = (iso: string) => Number(fmt(dt(iso), { hour: '2-digit', hour12: false }).replace(/\D/g, ''))

export const minuteOf = (iso: string) => Number(fmt(dt(iso), { minute: '2-digit' }).replace(/\D/g, ''))

export const dayKey = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)

export const isSameDay = (a: Date, b: Date) => dayKey(a) === dayKey(b)

export const addDays = (d: Date, n: number) => {
  const copy = new Date(d)
  copy.setDate(copy.getDate() + n)
  return copy
}

export const startOfWeek = (d: Date) => {
  const copy = new Date(d)
  const weekday = new Date(`${dayKey(copy)}T00:00:00Z`).getUTCDay()
  copy.setDate(copy.getDate() - ((weekday + 6) % 7))
  return copy
}

export const relTime = (iso: string) => {
  const diff = Math.max(0, Date.now() - dt(iso).getTime())
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days === 1) return 'yesterday'
  if (days < 7) return `${days}d ago`
  return fmtDay(iso)
}

export const relativeToNow = (iso: string) => {
  const mins = Math.round((dt(iso).getTime() - Date.now()) / 60000)
  if (Math.abs(mins) < 60) return mins >= 0 ? `in ${mins}m` : `${-mins}m ago`
  const hrs = Math.round(mins / 60)
  if (Math.abs(hrs) < 24) return hrs >= 0 ? `in ${hrs}h` : `${-hrs}h ago`
  const days = Math.round(hrs / 24)
  return days >= 0 ? `in ${days}d` : `${-days}d ago`
}

export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')

export const avatarTint = (name: string) => {
  const palette = ['#0E7C66', '#B45309', '#7C3AED', '#0369A1', '#BE185D', '#4D7C0F', '#C2410C']
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) % 9973
  return palette[hash % palette.length]
}

export const statusMeta: Record<string, { label: string; cls: string }> = {
  confirmed: { label: 'Confirmed', cls: 'bg-mint text-brand-dark' },
  pending: { label: 'Awaiting deposit', cls: 'bg-amber-100 text-amber-800' },
  completed: { label: 'Completed', cls: 'bg-slate-100 text-slate-600' },
  cancelled: { label: 'Cancelled', cls: 'bg-rose-50 text-rose-600' },
  no_show: { label: 'No-show', cls: 'bg-rose-100 text-rose-700' },
}

export const depositMeta: Record<string, { label: string; cls: string }> = {
  held: { label: 'Deposit held', cls: 'bg-mint text-brand-dark' },
  awaiting: { label: 'Deposit due', cls: 'bg-amber-100 text-amber-800' },
  captured: { label: 'Deposit applied', cls: 'bg-slate-100 text-slate-600' },
  refunded: { label: 'Refunded', cls: 'bg-sky-100 text-sky-700' },
  forfeited: { label: 'Forfeited', cls: 'bg-rose-100 text-rose-700' },
  none: { label: 'No deposit', cls: 'bg-slate-100 text-slate-500' },
}

export const paymentMeta: Record<string, { label: string; cls: string }> = {
  success: { label: 'Paid', cls: 'bg-mint text-brand-dark' },
  pending: { label: 'Pending', cls: 'bg-amber-100 text-amber-800' },
  failed: { label: 'Failed', cls: 'bg-rose-100 text-rose-700' },
  refunded: { label: 'Refunded', cls: 'bg-sky-100 text-sky-700' },
}

export const channelMeta: Record<string, { label: string; cls: string }> = {
  sms: { label: 'SMS', cls: 'bg-sky-50 text-sky-700 border border-sky-100' },
  whatsapp: { label: 'WhatsApp', cls: 'bg-emerald-50 text-emerald-700 border border-emerald-100' },
  voice: { label: 'Voice', cls: 'bg-violet-50 text-violet-700 border border-violet-100' },
  web: { label: 'Web', cls: 'bg-slate-50 text-slate-600 border border-slate-200' },
}

export const outcomeMeta: Record<string, { label: string; cls: string }> = {
  booked: { label: 'Booked', cls: 'bg-mint text-brand-dark' },
  recovered: { label: 'Recovered', cls: 'bg-emerald-100 text-emerald-800' },
  quote_sent: { label: 'Quote sent', cls: 'bg-amber-100 text-amber-800' },
  rescheduled: { label: 'Rescheduled', cls: 'bg-sky-100 text-sky-700' },
  info: { label: 'Info only', cls: 'bg-slate-100 text-slate-600' },
  missed: { label: 'Missed', cls: 'bg-rose-100 text-rose-700' },
}

export const toLocalInput = (iso: string) => iso.slice(0, 16)

export const monthName = (d: Date) => fmt(d, { month: 'long', year: 'numeric' })

export const dayNum = (iso: string) => fmt(dt(iso), { day: 'numeric' })
export const monthAbbr = (iso: string) => fmt(dt(iso), { month: 'short' })
export const weekdayShort = (iso: string) => fmt(dt(iso), { weekday: 'short' })
