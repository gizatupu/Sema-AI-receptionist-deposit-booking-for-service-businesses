import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChevronRight, Lock, User, Wallet } from 'lucide-react'
import { api, type Appointment, type Payment } from '../api'
import { Field, Modal, Spinner, useToast } from './ui'
import { useApp } from '../App'
import { dayKey, fmtDay, fmtTime, money } from '../lib'
import { StkModal } from './StkModal'

type Slot = { start: string; staff_id: string; staff_name: string }

export function BookingModal({
  open,
  onClose,
  onBooked,
  prefill,
}: {
  open: boolean
  onClose: () => void
  onBooked?: () => void
  prefill?: { name?: string; phone?: string; serviceId?: string; notes?: string }
}) {
  const { business } = useApp()
  const { push } = useToast()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [serviceId, setServiceId] = useState('')
  const [staffId, setStaffId] = useState('')
  const [date, setDate] = useState(dayKey(new Date()))
  const [slots, setSlots] = useState<Slot[]>([])
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [slot, setSlot] = useState<Slot | null>(null)
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [payment, setPayment] = useState<Payment | null>(null)

  useEffect(() => {
    if (!open) return
    setName(prefill?.name || '')
    setPhone(prefill?.phone || '')
    setServiceId(prefill?.serviceId || business.services[0]?.id || '')
    setStaffId('')
    setDate(dayKey(new Date()))
    setSlot(null)
    setNotes(prefill?.notes || '')
    setPayment(null)
  }, [open, prefill?.name, prefill?.phone, prefill?.serviceId, business.services])

  const service = useMemo(() => business.services.find((s) => s.id === serviceId), [business.services, serviceId])

  const deposit = useMemo(() => {
    if (!service) return 0
    if (service.deposit_type === 'fixed') return service.deposit_value
    return Math.max(Math.round((service.price * service.deposit_value) / 100), business.min_deposit)
  }, [service, business.min_deposit])

  useEffect(() => {
    if (!open || !serviceId || !date) return
    let cancelled = false
    setLoadingSlots(true)
    setSlot(null)
    api
      .get<{ slots: Slot[] }>(
        `/availability?business=${business.slug}&service_id=${serviceId}&date=${date}${staffId ? `&staff_id=${staffId}` : ''}`,
      )
      .then((res) => !cancelled && setSlots(res.slots))
      .catch(() => !cancelled && setSlots([]))
      .finally(() => !cancelled && setLoadingSlots(false))
    return () => {
      cancelled = true
    }
  }, [open, serviceId, date, staffId, business.slug])

  const submit = async () => {
    if (!slot || !name || !phone) {
      push({ title: 'Add a name and phone number first', tone: 'info' })
      return
    }
    setBusy(true)
    try {
      const res = await api.post<{ appointment: Appointment; payment: Payment }>('/appointments', {
        business: business.slug,
        name,
        phone,
        service_id: serviceId,
        staff_id: slot.staff_id,
        start_at: slot.start,
        notes,
        provider: 'mpesa',
      })
      setPayment(res.payment)
      onBooked?.()
      push({
        title: 'Booking held',
        detail: `${res.appointment.customer_name} · ${fmtDay(res.appointment.start_at)} ${fmtTime(res.appointment.start_at)}`,
      })
    } catch (e) {
      push({ title: 'Could not book', detail: (e as Error).message, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const quickDates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() + i)
    return d
  })

  return (
    <>
      <Modal
        open={open && !payment}
        onClose={onClose}
        title="New booking"
        subtitle="Hold the slot and collect the deposit in one step."
        wide
        footer={
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] text-muted">Deposit to collect now</p>
              <p className="font-display text-lg leading-tight">{money(deposit, business.currency)}</p>
            </div>
            <div className="flex gap-2">
              <button className="btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button className="btn-primary" disabled={!slot || busy} onClick={() => void submit()}>
                {busy ? <Spinner /> : <Lock size={15} />} Hold & request deposit
              </button>
            </div>
          </div>
        }
      >
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Customer name">
            <div className="relative">
              <User size={15} className="absolute left-3 top-2.5 text-muted" />
              <input className="input pl-9" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Wanjiku Mwangi" />
            </div>
          </Field>
          <Field label="Phone (M-PESA)">
            <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+254 7.. ... ..." />
          </Field>
          <Field label="Service">
            <select className="input" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
              {business.services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {money(s.price, business.currency)} · {s.duration_min}m
                </option>
              ))}
            </select>
          </Field>
          <Field label="Staff">
            <select className="input" value={staffId} onChange={(e) => setStaffId(e.target.value)}>
              <option value="">Any available</option>
              {business.staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="mt-4">
          <p className="label">Day</p>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {quickDates.map((d) => {
              const key = dayKey(d)
              const active = key === date
              return (
                <button
                  key={key}
                  onClick={() => setDate(key)}
                  className={`shrink-0 rounded-xl border px-3 py-2 text-center transition ${
                    active ? 'border-brand bg-mint/50 text-brand-dark' : 'border-line bg-white text-muted hover:border-brand/40'
                  }`}
                >
                  <span className="block text-[10px] uppercase tracking-wide">{d.toLocaleDateString('en-GB', { weekday: 'short' })}</span>
                  <span className="block text-sm font-semibold">{d.getDate()}</span>
                </button>
              )
            })}
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="input !w-auto shrink-0 !text-xs"
            />
          </div>
        </div>

        <div className="mt-3">
          <div className="flex items-center justify-between">
            <p className="label !mb-0">Available times</p>
            {loadingSlots && <Spinner className="text-brand" />}
          </div>
          <div className="mt-2 grid grid-cols-3 sm:grid-cols-5 gap-1.5">
            {slots.map((s) => {
              const active = slot?.start === s.start
              return (
                <button
                  key={s.start}
                  onClick={() => setSlot(s)}
                  className={`rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                    active
                      ? 'border-brand bg-brand text-white'
                      : 'border-line bg-white text-ink/80 hover:border-brand/40 hover:bg-mint/30'
                  }`}
                >
                  {fmtTime(s.start)}
                </button>
              )
            })}
            {!loadingSlots && slots.length === 0 && (
              <p className="col-span-full text-xs text-muted py-2">No open slots that day — try another date.</p>
            )}
          </div>
        </div>

        <div className="mt-4">
          <Field label="Notes for the team">
            <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional — anything the assistant should know" />
          </Field>
        </div>

        {slot && service && (
          <div className="mt-4 rounded-xl bg-sand border border-line p-3 text-xs text-ink/75 space-y-1 animate-in">
            <p className="flex items-center gap-1.5 font-semibold text-ink">
              <CalendarDays size={13} /> {fmtDay(slot.start)} at {fmtTime(slot.start)} with {slot.staff_name}
            </p>
            <p className="flex items-center gap-1.5">
              <Wallet size={13} /> {service.name} · {money(service.price, business.currency)} total ·{' '}
              {money(deposit, business.currency)} deposit held, balance at the desk
            </p>
            <p className="flex items-center gap-1.5 text-muted">
              <ChevronRight size={13} /> Free cancellation up to {business.cancel_window_hours}h before
            </p>
          </div>
        )}
      </Modal>

      {payment && (
        <StkModal
          payment={payment}
          onClose={() => {
            setPayment(null)
            onClose()
          }}
          onSettled={() => {
            onBooked?.()
          }}
        />
      )}
    </>
  )
}
