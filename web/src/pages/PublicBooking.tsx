import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
  Wallet,
} from 'lucide-react'
import { api, type Appointment, type Payment, type Service, type Staff } from '../api'
import { StkModal } from '../components/StkModal'
import { Avatar, Spinner, useToast, ToastProvider } from '../components/ui'
import { dayKey, fmtDay, fmtLongDay, fmtTime, money } from '../lib'

type PublicBiz = {
  business: {
    id: string
    slug: string
    name: string
    type: string
    emoji: string
    accent: string
    tagline: string
    address: string
    city: string
    phone: string
    currency: string
    open_hours: { start: number; end: number; days: number[] }
    deposit_pct: number
    min_deposit: number
    cancel_window_hours: number
    reschedule_limit: number
    ai_name: string
    whatsapp_number: string
  }
  services: Service[]
  staff: Staff[]
}

function NotFound({ slug }: { slug: string }) {
  return (
    <div className="min-h-screen bg-sand grid place-items-center px-4">
      <div className="card w-full max-w-md p-8 text-center">
        <span className="inline-grid h-12 w-12 place-items-center rounded-2xl bg-mint text-brand mx-auto">
          <CalendarDays size={22} />
        </span>
        <h1 className="font-display text-[22px] mt-3">This booking page is not live</h1>
        <p className="text-[13px] text-muted mt-2 leading-relaxed">
          {slug ? `We could not find a business at /book/${slug}. ` : ''}
          Check the link you were sent, or ask the business to share their booking page again.
        </p>
        <p className="text-[12px] text-muted mt-4">
          Powered by Sema · the assistant that answers when you cannot
        </p>
      </div>
    </div>
  )
}

function BookingFlow() {
  const { slug = '' } = useParams()
  const { push } = useToast()
  const [data, setData] = useState<PublicBiz | null>(null)
  const [step, setStep] = useState(0)
  const [service, setService] = useState<Service | null>(null)
  const [staff, setStaff] = useState('')
  const [date, setDate] = useState(dayKey(new Date()))
  const [slots, setSlots] = useState<{ start: string; staff_id: string; staff_name: string }[]>([])
  const [slot, setSlot] = useState<{ start: string; staff_id: string; staff_name: string } | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [notes, setNotes] = useState('')
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [payment, setPayment] = useState<Payment | null>(null)
  const [booked, setBooked] = useState<Appointment | null>(null)
  const [busy, setBusy] = useState(false)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    api
      .get<PublicBiz>(`/public/${slug}`)
      .then((res) => {
        setData(res)
        document.title = `${res.business.name} · Book online`
      })
      .catch(() => setMissing(true))
  }, [slug])

  useEffect(() => {
    if (!service) return
    let cancelled = false
    setLoadingSlots(true)
    setSlot(null)
    api
      .get<{ slots: typeof slots }>(`/public/${slug}/availability?service_id=${service.id}&date=${date}${staff ? `&staff_id=${staff}` : ''}`)
      .then((res) => !cancelled && setSlots(res.slots))
      .catch(() => !cancelled && setSlots([]))
      .finally(() => !cancelled && setLoadingSlots(false))
    return () => {
      cancelled = true
    }
  }, [service, date, staff, slug])

  const deposit = useMemo(() => {
    if (!service || !data) return 0
    if (service.deposit_type === 'fixed') return service.deposit_value
    return Math.max(Math.round((service.price * service.deposit_value) / 100), data.business.min_deposit)
  }, [service, data])

  const dates = Array.from({ length: 10 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() + i)
    return d
  })

  if (missing) return <NotFound slug={slug} />

  if (!data) {
    return (
      <div className="min-h-screen grid place-items-center bg-sand">
        <Spinner className="text-brand" size={22} />
      </div>
    )
  }

  const b = data.business

  if (booked) {
    return (
      <div className="min-h-screen bg-sand px-4 py-10">
        <div className="max-w-md mx-auto">
          <div className="card p-6 text-center animate-pop">
            <div className="h-14 w-14 rounded-full bg-mint text-brand grid place-items-center mx-auto">
              <CheckCircle2 size={28} />
            </div>
            <h1 className="font-display text-2xl mt-3">You're booked</h1>
            <p className="text-sm text-muted mt-1">
              {fmtLongDay(booked.start_at)} at {fmtTime(booked.start_at)} with {booked.staff_name}
            </p>
            <div className="mt-4 rounded-xl bg-sand border border-line p-3 text-left space-y-1.5">
              <div className="flex justify-between text-[13px]">
                <span className="text-muted">Service</span>
                <span className="font-medium">{booked.service_name}</span>
              </div>
              <div className="flex justify-between text-[13px]">
                <span className="text-muted">Deposit paid</span>
                <span className="font-medium">{money(booked.deposit_amount, b.currency)}</span>
              </div>
              <div className="flex justify-between text-[13px]">
                <span className="text-muted">Balance at visit</span>
                <span className="font-medium">{money(booked.service_price - booked.deposit_amount, b.currency)}</span>
              </div>
              <div className="flex justify-between text-[13px]">
                <span className="text-muted">Booking code</span>
                <span className="font-mono font-semibold">{booked.code}</span>
              </div>
            </div>
            <p className="text-[11px] text-muted mt-3 leading-relaxed">
              A confirmation is on its way by SMS. Free cancellation up to {b.cancel_window_hours} hours before — reply to
              the message and {b.ai_name} will handle it.
            </p>
            <div className="mt-4 space-y-2">
              <a className="btn-primary w-full" href={`/api/appointments/${booked.id}/ics`}>
                <CalendarDays size={15} /> Add to calendar
              </a>
              <button
                className="btn-outline w-full"
                onClick={() => {
                  setBooked(null)
                  setStep(0)
                  setService(null)
                  setSlot(null)
                  setName('')
                  setPhone('')
                }}
              >
                Book another visit
              </button>
            </div>
          </div>
          <p className="text-center text-[11px] text-muted mt-4">
            Powered by <span className="font-semibold text-ink">Sema</span> · AI receptionist
          </p>
        </div>
      </div>
    )
  }

  const submit = async () => {
    if (!service || !slot) return
    if (!name || !phone) {
      push({ title: 'Add your name and phone', tone: 'info' })
      return
    }
    setBusy(true)
    try {
      const res = await api.post<{ appointment: Appointment; payment: Payment }>(`/public/${slug}/book`, {
        service_id: service.id,
        staff_id: slot.staff_id,
        start_at: slot.start,
        name,
        phone,
        email,
        notes,
        channel: 'web',
      })
      setPayment(res.payment)
    } catch (e) {
      push({ title: 'Could not complete booking', detail: (e as Error).message, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-sand sm:py-8 sm:px-4">
      <div className="mx-auto max-w-md sm:rounded-[26px] sm:overflow-hidden sm:shadow-lift bg-sand">
      <div className="relative overflow-hidden" style={{ background: `linear-gradient(135deg, ${b.accent} 0%, #0B1F1A 130%)` }}>
        <div className="absolute inset-0 grain opacity-20" />
        <div className="relative max-w-md mx-auto px-5 pt-8 pb-7 text-white">
          <div className="flex items-center gap-2.5">
            <span className="h-10 w-10 rounded-2xl bg-white/15 grid place-items-center font-display text-lg">
              {b.name.slice(0, 1)}
            </span>
            <div className="min-w-0">
              <p className="font-display text-xl leading-tight truncate">{b.name}</p>
              <p className="text-[11px] text-white/60">{b.tagline}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-[11px] text-white/70">
            <span className="flex items-center gap-1">
              <MapPin size={11} /> {b.address}
            </span>
            <span className="flex items-center gap-1">
              <Clock size={11} /> {b.open_hours?.start ?? 8}:00–{b.open_hours?.end ?? 18}:00
            </span>
            <span className="flex items-center gap-1">
              <Star size={11} className="text-amber-300" /> 4.9 · 212 reviews
            </span>
          </div>
        </div>
      </div>

      <div className="px-4 pt-3 pb-10">
        <div className="card p-4">
          <div className="flex items-center gap-1.5 mb-3">
            {['Service', 'Time', 'Details', 'Deposit'].map((label, i) => (
              <div key={label} className="flex items-center gap-1.5 flex-1">
                <span
                  className={`h-5 w-5 rounded-full grid place-items-center text-[10px] font-bold shrink-0 ${
                    i < step ? 'bg-brand text-white' : i === step ? 'bg-ink text-white' : 'bg-sand text-muted'
                  }`}
                >
                  {i < step ? <Check size={11} /> : i + 1}
                </span>
                <span className={`text-[10px] font-medium ${i === step ? 'text-ink' : 'text-muted'} hidden sm:block`}>{label}</span>
                {i < 3 && <span className="h-px flex-1 bg-line" />}
              </div>
            ))}
          </div>

          {step === 0 && (
            <div className="space-y-2 animate-in">
              <h2 className="font-display text-lg">What do you need?</h2>
              {data.services.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    setService(s)
                    setStep(1)
                  }}
                  className={`w-full flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                    service?.id === s.id ? 'border-brand bg-mint/30' : 'border-line hover:border-brand/40 hover:bg-sand/60'
                  }`}
                >
                  <span className="h-9 w-9 rounded-lg grid place-items-center text-white text-xs font-bold shrink-0" style={{ background: s.color }}>
                    {s.name.slice(0, 1)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold">{s.name}</span>
                    <span className="block text-[11px] text-muted">
                      {s.duration_min} min · {money(s.price, b.currency)}
                    </span>
                  </span>
                  <ChevronRight size={16} className="text-muted" />
                </button>
              ))}
              <div className="flex items-center gap-2 pt-1 text-[11px] text-muted">
                <ShieldCheck size={13} className="text-brand" /> Deposit is deducted from your final bill.
              </div>
            </div>
          )}

          {step === 1 && service && (
            <div className="animate-in">
              <button onClick={() => setStep(0)} className="btn-ghost btn-sm -ml-2 mb-1">
                <ArrowLeft size={13} /> Back
              </button>
              <h2 className="font-display text-lg">Pick a time</h2>
              <p className="text-[11px] text-muted">{service.name} · {service.duration_min} minutes</p>

              <div className="flex gap-1.5 overflow-x-auto py-2 -mx-1 px-1">
                {dates.map((d) => {
                  const key = dayKey(d)
                  const active = key === date
                  return (
                    <button
                      key={key}
                      onClick={() => setDate(key)}
                      className={`shrink-0 rounded-xl border px-2.5 py-2 text-center transition ${
                        active ? 'border-brand bg-brand text-white' : 'border-line bg-white text-muted'
                      }`}
                    >
                      <span className="block text-[9px] uppercase tracking-wide">{d.toLocaleDateString('en-GB', { weekday: 'short' })}</span>
                      <span className="block text-sm font-semibold">{d.getDate()}</span>
                    </button>
                  )
                })}
              </div>

              {data.staff.length > 1 && (
                <select className="input !text-xs mb-2" value={staff} onChange={(e) => setStaff(e.target.value)}>
                  <option value="">Any available team member</option>
                  {data.staff.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.role}
                    </option>
                  ))}
                </select>
              )}

              {loadingSlots ? (
                <div className="py-8 grid place-items-center">
                  <Spinner className="text-brand" />
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-1.5">
                  {slots.map((s) => (
                    <button
                      key={s.start}
                      onClick={() => setSlot(s)}
                      className={`rounded-lg border py-2 text-xs font-semibold transition ${
                        slot?.start === s.start ? 'border-brand bg-brand text-white' : 'border-line hover:border-brand/40'
                      }`}
                    >
                      {fmtTime(s.start)}
                    </button>
                  ))}
                  {slots.length === 0 && (
                    <p className="col-span-4 text-center text-xs text-muted py-6">Fully booked that day — try another date.</p>
                  )}
                </div>
              )}

              {slot && (
                <div className="mt-3 rounded-xl bg-sand border border-line p-2.5 text-[11.5px] flex items-center gap-2">
                  <CalendarDays size={13} className="text-brand" />
                  {fmtDay(slot.start)} at {fmtTime(slot.start)} with {slot.staff_name}
                </div>
              )}

              <button className="btn-primary w-full mt-3" disabled={!slot} onClick={() => setStep(2)}>
                Continue <ChevronRight size={15} />
              </button>
            </div>
          )}

          {step === 2 && service && slot && (
            <div className="animate-in">
              <button onClick={() => setStep(1)} className="btn-ghost btn-sm -ml-2 mb-1">
                <ArrowLeft size={13} /> Back
              </button>
              <h2 className="font-display text-lg">Your details</h2>
              <div className="space-y-2 mt-2">
                <input className="input" placeholder="Full name" value={name} onChange={(e) => setName(e.target.value)} />
                <input className="input" placeholder="M-PESA phone e.g. 0712 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} />
                <input className="input" placeholder="Email (optional)" value={email} onChange={(e) => setEmail(e.target.value)} />
                <textarea
                  className="input min-h-[64px]"
                  placeholder="Anything we should know? (optional)"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
              <div className="mt-3 rounded-xl border border-line p-2.5 text-[11.5px] space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted">{service.name}</span>
                  <span className="font-medium">{money(service.price, b.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Deposit today</span>
                  <span className="font-semibold text-brand">{money(deposit, b.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Balance at visit</span>
                  <span>{money(service.price - deposit, b.currency)}</span>
                </div>
              </div>
              <button className="btn-primary w-full mt-3" disabled={!name || !phone} onClick={() => setStep(3)}>
                Continue <ChevronRight size={15} />
              </button>
            </div>
          )}

          {step === 3 && service && slot && (
            <div className="animate-in">
              <button onClick={() => setStep(2)} className="btn-ghost btn-sm -ml-2 mb-1">
                <ArrowLeft size={13} /> Back
              </button>
              <h2 className="font-display text-lg">Confirm & pay deposit</h2>
              <div className="mt-2 rounded-xl bg-sand border border-line p-3 space-y-1.5 text-[12px]">
                <div className="flex justify-between">
                  <span className="text-muted">Service</span>
                  <span className="font-medium">{service.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">When</span>
                  <span className="font-medium">
                    {fmtDay(slot.start)}, {fmtTime(slot.start)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">With</span>
                  <span className="font-medium">{slot.staff_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Name</span>
                  <span className="font-medium">{name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted">Phone</span>
                  <span className="font-medium">{phone}</span>
                </div>
              </div>
              <div className="mt-3 rounded-xl border border-brand/30 bg-mint/40 p-3">
                <p className="text-[11px] text-brand-dark font-semibold uppercase tracking-wide">Deposit to pay now</p>
                <p className="font-display text-2xl text-brand-dark">{money(deposit, b.currency)}</p>
                <p className="text-[11px] text-muted mt-0.5">
                  Refundable if you cancel at least {b.cancel_window_hours}h before your visit.
                </p>
              </div>
              <button className="btn-primary w-full mt-3 !py-3" disabled={busy} onClick={() => void submit()}>
                {busy ? <Spinner /> : <Wallet size={16} />} Pay {money(deposit, b.currency)} with M-PESA
              </button>
              <p className="text-center text-[10px] text-muted mt-2 flex items-center justify-center gap-1">
                <Sparkles size={10} /> {b.ai_name}, the assistant, will text you a confirmation
              </p>
            </div>
          )}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {[
            { icon: ShieldCheck, label: 'Deposit protected' },
            { icon: Clock, label: 'Free reschedule' },
            { icon: Phone, label: 'Instant SMS' },
          ].map((item) => (
            <div key={item.label} className="card px-2 py-2.5 text-center">
              <item.icon size={14} className="mx-auto text-brand" />
              <p className="text-[9.5px] text-muted mt-1 leading-tight">{item.label}</p>
            </div>
          ))}
        </div>

        <p className="text-center text-[11px] text-muted mt-4">
          Questions? WhatsApp {b.whatsapp_number || b.phone} — {b.ai_name} replies instantly.
        </p>
      </div>
      </div>

      {payment && (
        <StkModal
          payment={payment}
          onClose={() => setPayment(null)}
          onSettled={async (p) => {
            if (p.appointment_id) {
              const appt = await api.get<Appointment>(`/appointments/${p.appointment_id}`)
              setBooked(appt)
            }
          }}
        />
      )}
    </div>
  )
}

export default function PublicBooking() {
  return (
    <ToastProvider>
      <BookingFlow />
    </ToastProvider>
  )
}
