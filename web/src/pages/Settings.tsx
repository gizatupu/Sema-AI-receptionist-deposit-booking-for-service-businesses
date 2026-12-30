import { useEffect, useState } from 'react'
import {
  Building2,
  Check,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  Link2,
  MessageSquare,
  Plus,
  Save,
  Smartphone,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react'
import { api, type Business, type Service, type Staff } from '../api'
import { useApp } from '../App'
import { Badge, Card, Field, SectionTitle, Segmented, Spinner, Toggle, useToast } from '../components/ui'
import { money } from '../lib'

const TABS = [
  { value: 'business', label: 'Business' },
  { value: 'services', label: 'Services' },
  { value: 'team', label: 'Team' },
  { value: 'policies', label: 'Policies' },
  { value: 'ai', label: 'AI receptionist' },
  { value: 'integrations', label: 'Integrations' },
  { value: 'app', label: 'Mobile app' },
] as const

type Tab = (typeof TABS)[number]['value']

export default function SettingsPage() {
  const { business, reload, bump } = useApp()
  const { push } = useToast()
  const [tab, setTab] = useState<Tab>('business')
  const [form, setForm] = useState<Business>(business)
  const [saving, setSaving] = useState(false)
  const [services, setServices] = useState<Service[]>(business.services)
  const [staff, setStaff] = useState<Staff[]>(business.staff)
  const [newService, setNewService] = useState({ name: '', price: '', duration_min: '30', deposit_value: '25' })

  useEffect(() => {
    setForm(business)
    setServices(business.services)
    setStaff(business.staff)
  }, [business])

  const set = <K extends keyof Business>(key: K, value: Business[K]) => setForm((f) => ({ ...f, [key]: value }))

  const save = async (extra?: Record<string, unknown>) => {
    setSaving(true)
    try {
      await api.put('/settings', {
        slug: business.slug,
        name: form.name,
        type: form.type,
        owner_name: form.owner_name,
        phone: form.phone,
        email: form.email,
        address: form.address,
        city: form.city,
        currency: form.currency,
        tagline: form.tagline,
        emoji: form.emoji,
        ai_name: form.ai_name,
        ai_persona: form.ai_persona,
        greeting: form.greeting,
        deposit_pct: Number(form.deposit_pct),
        min_deposit: Number(form.min_deposit),
        cancel_window_hours: Number(form.cancel_window_hours),
        reschedule_limit: Number(form.reschedule_limit),
        no_show_fee_pct: Number(form.no_show_fee_pct),
        reminder_24h: form.reminder_24h ? 1 : 0,
        reminder_2h: form.reminder_2h ? 1 : 0,
        review_request: form.review_request ? 1 : 0,
        mpesa_shortcode: form.mpesa_shortcode,
        mpesa_env: form.mpesa_env,
        whatsapp_number: form.whatsapp_number,
        voice_number: form.voice_number,
        stripe_connected: form.stripe_connected ? 1 : 0,
        open_hours: form.open_hours,
        ...extra,
      })
      await reload()
      bump()
      push({ title: 'Settings saved' })
    } catch (e) {
      push({ title: 'Could not save', detail: (e as Error).message, tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const addService = async () => {
    if (!newService.name || !newService.price) {
      push({ title: 'Add a name and price', tone: 'info' })
      return
    }
    await api.post('/services', {
      business: business.slug,
      name: newService.name,
      price: Number(newService.price),
      duration_min: Number(newService.duration_min),
      deposit_value: Number(newService.deposit_value),
      deposit_type: 'percent',
      category: 'General',
      color: '#0E7C66',
    })
    const fresh = await api.get<Service[]>(`/services?business=${business.slug}`)
    setServices(fresh)
    setNewService({ name: '', price: '', duration_min: '30', deposit_value: '25' })
    await reload()
    push({ title: 'Service added' })
  }

  const updateService = async (svc: Service, patch: Partial<Service>) => {
    setServices((prev) => prev.map((s) => (s.id === svc.id ? { ...s, ...patch } : s)))
    await api.patch(`/services/${svc.id}`, patch)
    await reload()
  }

  return (
    <div className="space-y-4 max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] sm:text-3xl leading-tight">Settings</h1>
          <p className="text-sm text-muted mt-1">Your business, your rules, your assistant.</p>
        </div>
        <button className="btn-primary" onClick={() => void save()} disabled={saving}>
          {saving ? <Spinner /> : <Save size={15} />} Save changes
        </button>
      </div>

      <div className="overflow-x-auto pb-1">
        <Segmented value={tab} onChange={setTab} options={TABS.map((t) => ({ value: t.value, label: t.label }))} />
      </div>

      {tab === 'business' && (
        <Card className="p-4">
          <SectionTitle title="Business profile" hint="Shown on your booking page, messages and invoices" />
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Business name">
              <input className="input" value={form.name} onChange={(e) => set('name', e.target.value)} />
            </Field>
            <Field label="Industry">
              <select className="input" value={form.type} onChange={(e) => set('type', e.target.value)}>
                {['clinic', 'salon', 'mechanic', 'contractor', 'spa', 'dental', 'law firm', 'other'].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Owner / lead">
              <input className="input" value={form.owner_name} onChange={(e) => set('owner_name', e.target.value)} />
            </Field>
            <Field label="Tagline">
              <input className="input" value={form.tagline} onChange={(e) => set('tagline', e.target.value)} />
            </Field>
            <Field label="Phone">
              <input className="input" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
            </Field>
            <Field label="Email">
              <input className="input" value={form.email} onChange={(e) => set('email', e.target.value)} />
            </Field>
            <Field label="Address">
              <input className="input" value={form.address} onChange={(e) => set('address', e.target.value)} />
            </Field>
            <Field label="City">
              <input className="input" value={form.city} onChange={(e) => set('city', e.target.value)} />
            </Field>
            <Field label="Currency">
              <input className="input" value={form.currency} onChange={(e) => set('currency', e.target.value)} />
            </Field>
            <Field label="Opening hours">
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  className="input"
                  value={form.open_hours?.start ?? 8}
                  onChange={(e) => set('open_hours', { ...form.open_hours, start: Number(e.target.value) })}
                />
                <span className="text-muted text-sm">to</span>
                <input
                  type="number"
                  className="input"
                  value={form.open_hours?.end ?? 18}
                  onChange={(e) => set('open_hours', { ...form.open_hours, end: Number(e.target.value) })}
                />
              </div>
            </Field>
          </div>
        </Card>
      )}

      {tab === 'services' && (
        <Card className="p-4">
          <SectionTitle title="Services & pricing" hint="Duration drives the calendar; deposit drives the hold" />
          <div className="space-y-2">
            {services.map((s) => (
              <div key={s.id} className="grid grid-cols-12 gap-2 items-center rounded-xl border border-line p-2.5">
                <div className="col-span-12 sm:col-span-5">
                  <input
                    className="input !py-1.5 !text-xs font-medium"
                    value={s.name}
                    onChange={(e) => setServices((prev) => prev.map((x) => (x.id === s.id ? { ...x, name: e.target.value } : x)))}
                    onBlur={(e) => void updateService(s, { name: e.target.value })}
                  />
                  <p className="text-[10px] text-muted mt-1">{s.category}</p>
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <p className="text-[9px] uppercase text-muted">Price</p>
                  <input
                    type="number"
                    className="input !py-1 !text-xs"
                    value={s.price}
                    onChange={(e) => setServices((prev) => prev.map((x) => (x.id === s.id ? { ...x, price: Number(e.target.value) } : x)))}
                    onBlur={(e) => void updateService(s, { price: Number(e.target.value) })}
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <p className="text-[9px] uppercase text-muted">Minutes</p>
                  <input
                    type="number"
                    className="input !py-1 !text-xs"
                    value={s.duration_min}
                    onChange={(e) => setServices((prev) => prev.map((x) => (x.id === s.id ? { ...x, duration_min: Number(e.target.value) } : x)))}
                    onBlur={(e) => void updateService(s, { duration_min: Number(e.target.value) })}
                  />
                </div>
                <div className="col-span-4 sm:col-span-3">
                  <p className="text-[9px] uppercase text-muted">
                    Deposit {s.deposit_type === 'fixed' ? `(${money(s.deposit_value, business.currency)})` : `(${s.deposit_value}%)`}
                  </p>
                  <input
                    type="number"
                    className="input !py-1 !text-xs"
                    value={s.deposit_value}
                    onChange={(e) => setServices((prev) => prev.map((x) => (x.id === s.id ? { ...x, deposit_value: Number(e.target.value) } : x)))}
                    onBlur={(e) => void updateService(s, { deposit_value: Number(e.target.value) })}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-xl bg-sand p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted mb-2">Add a service</p>
            <div className="grid grid-cols-12 gap-2">
              <input
                className="input col-span-12 sm:col-span-5 !text-xs"
                placeholder="Service name"
                value={newService.name}
                onChange={(e) => setNewService({ ...newService, name: e.target.value })}
              />
              <input
                className="input col-span-4 sm:col-span-2 !text-xs"
                placeholder="Price"
                type="number"
                value={newService.price}
                onChange={(e) => setNewService({ ...newService, price: e.target.value })}
              />
              <input
                className="input col-span-4 sm:col-span-2 !text-xs"
                placeholder="Minutes"
                type="number"
                value={newService.duration_min}
                onChange={(e) => setNewService({ ...newService, duration_min: e.target.value })}
              />
              <input
                className="input col-span-4 sm:col-span-1 !text-xs"
                placeholder="%"
                type="number"
                value={newService.deposit_value}
                onChange={(e) => setNewService({ ...newService, deposit_value: e.target.value })}
              />
              <button className="btn-dark col-span-12 sm:col-span-2 !text-xs" onClick={() => void addService()}>
                <Plus size={13} /> Add
              </button>
            </div>
          </div>
        </Card>
      )}

      {tab === 'team' && (
        <Card className="p-4">
          <SectionTitle title="Team & availability" hint="Slots are only offered when a person is free" />
          <div className="space-y-2">
            {staff.map((s) => (
              <div key={s.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                <span className="h-9 w-9 rounded-full bg-brand text-white grid place-items-center text-xs font-bold">
                  {s.initials}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{s.name}</p>
                  <p className="text-[11px] text-muted">{s.role}</p>
                </div>
                <div className="text-right text-[11px] text-muted">
                  <p>
                    {s.start_hour}:00 – {s.end_hour}:00
                  </p>
                  <p>{s.work_days.map((d) => ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'][d]).join(' ')}</p>
                </div>
                <Badge className="bg-mint text-brand-dark">
                  <Check size={10} /> active
                </Badge>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 text-[11px] text-muted">
            <Users size={13} /> Team members are managed in the seeded demo — add more from the API or ask support.
          </div>
        </Card>
      )}

      {tab === 'policies' && (
        <div className="grid lg:grid-cols-2 gap-3">
          <Card className="p-4">
            <SectionTitle title="Deposits" hint="Held on booking, applied to the bill" />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Default deposit %">
                <input
                  type="number"
                  className="input"
                  value={form.deposit_pct}
                  onChange={(e) => set('deposit_pct', Number(e.target.value))}
                />
              </Field>
              <Field label={`Minimum deposit (${business.currency})`}>
                <input
                  type="number"
                  className="input"
                  value={form.min_deposit}
                  onChange={(e) => set('min_deposit', Number(e.target.value))}
                />
              </Field>
              <Field label="No-show fee % of deposit">
                <input
                  type="number"
                  className="input"
                  value={form.no_show_fee_pct}
                  onChange={(e) => set('no_show_fee_pct', Number(e.target.value))}
                />
              </Field>
              <Field label="Reschedule limit">
                <input
                  type="number"
                  className="input"
                  value={form.reschedule_limit}
                  onChange={(e) => set('reschedule_limit', Number(e.target.value))}
                />
              </Field>
            </div>
            <Field label="Free cancellation window (hours)">
              <input
                type="number"
                className="input"
                value={form.cancel_window_hours}
                onChange={(e) => set('cancel_window_hours', Number(e.target.value))}
              />
            </Field>
            <div className="mt-3 rounded-xl bg-sand p-3 text-[11.5px] text-muted leading-relaxed">
              Example: a {money(12000, business.currency)} service holds{' '}
              {money(Math.max(Math.round((12000 * Number(form.deposit_pct)) / 100), Number(form.min_deposit)), business.currency)}.
              Cancelling inside {form.cancel_window_hours}h forfeits it; outside, it is refunded automatically.
            </div>
          </Card>

          <Card className="p-4">
            <SectionTitle title="Messages & reminders" hint="Sent over SMS and WhatsApp" />
            <div className="space-y-3">
              {[
                { key: 'reminder_24h' as const, label: '24-hour confirmation', hint: 'Reply C to confirm, R to reschedule' },
                { key: 'reminder_2h' as const, label: '2-hour travel nudge', hint: 'Address, parking, running-late option' },
                { key: 'review_request' as const, label: 'Review request', hint: '3 hours after a completed visit' },
              ].map((row) => (
                <div key={row.key} className="flex items-center justify-between gap-3 rounded-xl border border-line p-3">
                  <div>
                    <p className="text-[13px] font-medium">{row.label}</p>
                    <p className="text-[11px] text-muted">{row.hint}</p>
                  </div>
                  <Toggle
                    checked={!!form[row.key]}
                    onChange={(v) => set(row.key, (v ? 1 : 0) as never)}
                  />
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-start gap-2 text-[11px] text-muted">
              <Clock size={13} className="mt-0.5" /> Reminders are queued at booking time and cancelled on reschedule.
            </div>
          </Card>
        </div>
      )}

      {tab === 'ai' && (
        <div className="grid lg:grid-cols-2 gap-3">
          <Card className="p-4">
            <SectionTitle title="Assistant identity" hint="How it introduces itself to customers" />
            <Field label="Assistant name">
              <input className="input" value={form.ai_name} onChange={(e) => set('ai_name', e.target.value)} />
            </Field>
            <div className="mt-3">
              <Field label="Tone & rules">
                <textarea
                  className="input min-h-[90px]"
                  value={form.ai_persona}
                  onChange={(e) => set('ai_persona', e.target.value)}
                />
              </Field>
            </div>
            <div className="mt-3">
              <Field label="Greeting">
                <textarea
                  className="input min-h-[70px]"
                  value={form.greeting}
                  onChange={(e) => set('greeting', e.target.value)}
                />
              </Field>
            </div>
          </Card>

          <Card className="p-4">
            <SectionTitle title="What it can do" hint="Guardrails keep it safe" />
            <div className="space-y-2">
              {[
                'Answer price, hours and location questions instantly',
                'Qualify leads and offer only real, free slots',
                'Collect deposits with M-PESA STK push',
                'Reschedule within the policy, escalate anything clinical',
                'Hand off to a human and log the reason',
                'Never quote outside the price list or promise discounts',
              ].map((line) => (
                <div key={line} className="flex items-start gap-2 text-[12.5px] text-ink/80">
                  <Check size={14} className="mt-0.5 text-brand shrink-0" />
                  {line}
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-xl bg-mint/50 border border-brand/15 p-3 text-[11.5px] text-brand-dark">
              <Sparkles size={13} className="inline mr-1" />
              Conversations are logged with a transcript, summary and quote so you can audit every decision.
            </div>
          </Card>
        </div>
      )}

      {tab === 'integrations' && (
        <div className="grid sm:grid-cols-2 gap-3">
          <Card className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <span className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center font-bold text-xs">M</span>
                <div>
                  <p className="text-sm font-semibold">M-PESA (Daraja)</p>
                  <p className="text-[11px] text-muted">STK push · C2B · callbacks</p>
                </div>
              </div>
              <Badge className="bg-mint text-brand-dark">Connected</Badge>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-3">
              <Field label="Paybill / till">
                <input className="input !text-xs" value={form.mpesa_shortcode} onChange={(e) => set('mpesa_shortcode', e.target.value)} />
              </Field>
              <Field label="Environment">
                <select className="input !text-xs" value={form.mpesa_env} onChange={(e) => set('mpesa_env', e.target.value)}>
                  <option value="sandbox">Sandbox</option>
                  <option value="production">Production</option>
                </select>
              </Field>
            </div>
            <p className="text-[11px] text-muted mt-2 leading-relaxed">
              Add <code className="bg-sand px-1 rounded">MPESA_CONSUMER_KEY</code>,{' '}
              <code className="bg-sand px-1 rounded">MPESA_PASSKEY</code> and the callback URL to switch from simulation to
              live prompts. The callback route is already wired at <code className="bg-sand px-1 rounded">/api/webhooks/mpesa</code>.
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <span className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-700 grid place-items-center">
                  <CreditCard size={15} />
                </span>
                <div>
                  <p className="text-sm font-semibold">Card deposits</p>
                  <p className="text-[11px] text-muted">Visa / Mastercard holds</p>
                </div>
              </div>
              <Toggle checked={!!form.stripe_connected} onChange={(v) => set('stripe_connected', (v ? 1 : 0) as never)} />
            </div>
            <p className="text-[11.5px] text-muted mt-3 leading-relaxed">
              Card deposits work for international clients and corporate bookings. Authorisations are captured only after
              the appointment is attended.
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <span className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-700 grid place-items-center">
                  <MessageSquare size={15} />
                </span>
                <div>
                  <p className="text-sm font-semibold">WhatsApp & SMS</p>
                  <p className="text-[11px] text-muted">Two-way conversations</p>
                </div>
              </div>
              <Badge className="bg-mint text-brand-dark">Connected</Badge>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-3">
              <Field label="WhatsApp number">
                <input className="input !text-xs" value={form.whatsapp_number} onChange={(e) => set('whatsapp_number', e.target.value)} />
              </Field>
              <Field label="Voice number">
                <input className="input !text-xs" value={form.voice_number} onChange={(e) => set('voice_number', e.target.value)} />
              </Field>
            </div>
            <p className="text-[11px] text-muted mt-2">
              Inbound SMS webhook: <code className="bg-sand px-1 rounded">/api/webhooks/twilio</code>
            </p>
          </Card>

          <Card className="p-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <span className="h-9 w-9 rounded-xl bg-sky-50 text-sky-700 grid place-items-center">
                  <Link2 size={15} />
                </span>
                <div>
                  <p className="text-sm font-semibold">Calendar sync</p>
                  <p className="text-[11px] text-muted">Google Calendar · Outlook · Apple</p>
                </div>
              </div>
              <Badge className="bg-mint text-brand-dark">Live feed</Badge>
            </div>
            <p className="text-[11.5px] text-muted mt-3 leading-relaxed">
              Subscribe once in Google Calendar → “From URL” and every booking, move and cancellation appears instantly.
            </p>
            <div className="flex gap-2 mt-2">
              <a className="btn-outline btn-sm flex-1" href={`/api/calendar.ics?business=${business.slug}`}>
                <Download size={13} /> Download .ics
              </a>
              <button
                className="btn-ghost btn-sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(`${window.location.origin}/api/calendar.ics?business=${business.slug}`)
                  push({ title: 'Feed URL copied', detail: 'Paste it into Google Calendar → Add by URL' })
                }}
              >
                Copy feed URL
              </button>
            </div>
          </Card>
        </div>
      )}

      {tab === 'app' && (
        <div className="grid lg:grid-cols-2 gap-3">
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <span className="h-12 w-12 rounded-2xl bg-forest text-white grid place-items-center">
                <Smartphone size={22} />
              </span>
              <div>
                <p className="font-display text-lg leading-tight">Sema for Android</p>
                <p className="text-[11px] text-muted">Version 1.0 · Android 5.0+ · 12 KB</p>
              </div>
            </div>
            <a href="/download/sema.apk" className="btn-primary w-full mt-4">
              <Download size={15} /> Download APK
            </a>
            <p className="text-[11px] text-muted mt-2 leading-relaxed">
              Install the APK on any Android phone. It opens the same workspace, keeps you signed in, and works as a home
              screen app on iPhone via Safari → Share → Add to Home Screen.
            </p>
          </Card>
          <Card className="p-5">
            <SectionTitle title="Your booking link" hint="Share on WhatsApp, Instagram or your Google profile" />
            <div className="rounded-xl bg-sand border border-line p-3 font-mono text-[11px] break-all">
              {window.location.origin}/book/{business.slug}
            </div>
            <div className="flex gap-2 mt-3">
              <a className="btn-outline flex-1" href={`/book/${business.slug}`} target="_blank" rel="noreferrer">
                <ExternalLink size={14} /> Open page
              </a>
              <button
                className="btn-dark flex-1"
                onClick={() => {
                  void navigator.clipboard?.writeText(`${window.location.origin}/book/${business.slug}`)
                  push({ title: 'Booking link copied' })
                }}
              >
                Copy link
              </button>
            </div>
            <div className="mt-3 flex items-center gap-2 text-[11px] text-muted">
              <Building2 size={13} /> Clients book, pay a deposit and get reminders without calling.
            </div>
          </Card>
        </div>
      )}
    </div>
  )
}
