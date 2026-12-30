export type Business = {
  id: string
  slug: string
  name: string
  type: string
  owner_name: string
  phone: string
  email: string
  address: string
  city: string
  currency: string
  emoji: string
  accent: string
  tagline: string
  ai_name: string
  ai_persona: string
  greeting: string
  open_hours: { start: number; end: number; days: number[] }
  deposit_pct: number
  min_deposit: number
  cancel_window_hours: number
  reschedule_limit: number
  no_show_fee_pct: number
  reminder_24h: number
  reminder_2h: number
  review_request: number
  mpesa_shortcode: string
  mpesa_env: string
  stripe_connected: number
  whatsapp_number: string
  voice_number: string
  services: Service[]
  staff: Staff[]
  automations: Automation[]
}

export type Service = {
  id: string
  name: string
  description: string
  duration_min: number
  price: number
  deposit_type: string
  deposit_value: number
  category: string
  active: number
  color: string
}

export type Staff = {
  id: string
  name: string
  role: string
  initials: string
  work_days: number[]
  start_hour: number
  end_hour: number
}

export type Appointment = {
  id: string
  customer_id: string
  customer_name: string
  customer_phone: string
  customer_email: string
  service_id: string
  service_name: string
  service_price: number
  duration_min: number
  staff_id: string
  staff_name: string
  staff_initials: string
  start_at: string
  end_at: string
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show'
  source: string
  deposit_status: 'awaiting' | 'held' | 'captured' | 'refunded' | 'forfeited' | 'none'
  deposit_amount: number
  deposit_ref: string
  notes: string
  code: string
  reschedule_count: number
  color?: string
}

export type Payment = {
  id: string
  appointment_id: string
  appointment_code?: string
  customer_name: string
  customer_phone: string
  msisdn_pretty: string
  provider: 'mpesa' | 'card'
  amount: number
  currency: string
  status: 'pending' | 'success' | 'failed' | 'refunded'
  receipt: string
  checkout_id: string
  purpose: string
  note: string
  created_at: string
  start_at?: string
}

export type Message = {
  id: string
  direction: 'inbound' | 'outbound'
  body: string
  channel: string
  at: string
  status: string
  meta: {
    ai?: boolean
    staff?: boolean
    action?: string
    automation?: string
    appointment_id?: string
    payment_id?: string
  }
}

export type Conversation = {
  id: string
  customer_id: string
  customer_name: string
  customer_phone: string
  customer_tags: string[]
  channel: 'sms' | 'whatsapp' | 'voice'
  status: string
  unread: number
  ai_handled: number
  intent: string
  preview: string
  last_message_at: string
}

export type Call = {
  id: string
  caller_name: string
  phone: string
  duration_s: number
  started_at: string
  transcript: { speaker: string; text: string }[]
  summary: string
  outcome: string
  quote: { items: { name: string; qty: number; unit: number; amount: number }[]; total: number; currency: string } | null
  recording: number
}

export type Automation = {
  id: string
  key: string
  name: string
  description: string
  channel: string
  enabled: number
  config: Record<string, unknown>
}

export type Activity = {
  id: string
  kind: string
  title: string
  detail: string
  at: string
  icon: string
}

export type Dashboard = {
  kpis: {
    calls_handled: number
    calls_recovered: number
    leads: number
    bookings_today: number
    bookings_month: number
    collected: number
    held: number
    no_show_rate: number
    ai_resolution: number
    avg_reply_seconds: number
    deposits_awaiting: number
  }
  today: Appointment[]
  upcoming: Appointment[]
  series: { date: string; label: string; amount: number; bookings: number }[]
  channels: Record<string, number>
  activity: Activity[]
  payments: Payment[]
  unread: number
}

async function req<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  })
  if (!res.ok) {
    let message = 'Something went wrong'
    try {
      const body = await res.json()
      message = body.detail || body.error || message
    } catch {
      /* ignore */
    }
    throw new Error(message)
  }
  return (await res.json()) as T
}

export const api = {
  get: <T,>(path: string) => req<T>(path),
  post: <T,>(path: string, body?: unknown) =>
    req<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}) }),
  patch: <T,>(path: string, body?: unknown) =>
    req<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
  put: <T,>(path: string, body?: unknown) =>
    req<T>(path, { method: 'PUT', body: JSON.stringify(body ?? {}) }),
}

export type Bootstrap = {
  business: Business
  businesses: { id: string; slug: string; name: string; type: string; emoji: string; accent: string }[]
  server_time: string
}
