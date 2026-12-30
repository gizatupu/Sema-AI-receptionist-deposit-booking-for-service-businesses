import { useEffect, useState } from 'react'
import {
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Download,
  Lock,
  Phone,
  RotateCcw,
  Undo2,
  UserX,
  Wallet,
  X,
} from 'lucide-react'
import { api, type Appointment, type Payment } from '../api'
import { useApp } from '../App'
import { Avatar, Badge, Drawer, Field, Spinner, useToast } from './ui'
import { depositMeta, fmtDay, fmtTime, money, statusMeta } from '../lib'
import { StkModal } from './StkModal'

type Detail = Appointment & { payments: Payment[]; reminders: { id: string; kind: string; send_at: string; status: string }[] }

export function AppointmentDrawer({
  appointmentId,
  onClose,
  onChanged,
}: {
  appointmentId: string | null
  onClose: () => void
  onChanged: () => void
}) {
  const { business } = useApp()
  const { push } = useToast()
  const [detail, setDetail] = useState<Detail | null>(null)
  const [busy, setBusy] = useState('')
  const [newTime, setNewTime] = useState('')
  const [showReschedule, setShowReschedule] = useState(false)
  const [payment, setPayment] = useState<Payment | null>(null)

  const load = async () => {
    if (!appointmentId) return
    const res = await api.get<Detail>(`/appointments/${appointmentId}`)
    setDetail(res)
    setNewTime(res.start_at)
  }

  useEffect(() => {
    setDetail(null)
    setShowReschedule(false)
    if (appointmentId) void load()
  }, [appointmentId])

  const act = async (path: string, body: unknown, label: string) => {
    if (!appointmentId) return
    setBusy(path)
    try {
      await api.post(`/appointments/${appointmentId}/${path}`, body)
      await load()
      onChanged()
      push({ title: label })
    } catch (e) {
      push({ title: 'Action failed', detail: (e as Error).message, tone: 'error' })
    } finally {
      setBusy('')
    }
  }

  const sendStk = async () => {
    if (!detail) return
    setBusy('stk')
    try {
      const res = await api.post<Payment>('/payments/stk-push', {
        business: business.slug,
        appointment_id: detail.id,
        phone: detail.customer_phone,
        amount: detail.deposit_amount,
      })
      setPayment(res)
      await load()
    } catch (e) {
      push({ title: 'Could not send prompt', detail: (e as Error).message, tone: 'error' })
    } finally {
      setBusy('')
    }
  }

  const refund = async () => {
    const successful = detail?.payments.find((p) => p.status === 'success')
    if (!successful) {
      push({ title: 'No captured payment to refund', tone: 'info' })
      return
    }
    await api.post(`/payments/${successful.id}/refund`, { reason: 'Refunded by business' })
    await load()
    onChanged()
    push({ title: 'Deposit refunded' })
  }

  return (
    <>
      <Drawer open={!!appointmentId} onClose={onClose}>
        {!detail ? (
          <div className="h-full grid place-items-center text-muted text-sm">
            <Spinner />
          </div>
        ) : (
          <div className="min-h-full flex flex-col">
            <div className="px-5 pt-5 pb-4 border-b border-line">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={detail.customer_name} size={42} />
                  <div className="min-w-0">
                    <p className="font-display text-lg leading-tight truncate">{detail.customer_name}</p>
                    <p className="text-xs text-muted flex items-center gap-1">
                      <Phone size={11} /> {detail.customer_phone}
                    </p>
                  </div>
                </div>
                <button onClick={onClose} className="btn-ghost !p-2 rounded-full">
                  <X size={18} />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-3">
                <Badge className={statusMeta[detail.status]?.cls}>{statusMeta[detail.status]?.label}</Badge>
                <Badge className={depositMeta[detail.deposit_status]?.cls}>{depositMeta[detail.deposit_status]?.label}</Badge>
                <Badge className="bg-sand text-muted">Booking {detail.code}</Badge>
              </div>
            </div>

            <div className="px-5 py-4 space-y-4 flex-1">
              <div className="rounded-xl border border-line p-3.5 bg-sand/50">
                <p className="font-semibold text-ink">{detail.service_name}</p>
                <p className="text-xs text-muted mt-0.5">
                  {fmtDay(detail.start_at)} · {fmtTime(detail.start_at)}–{fmtTime(detail.end_at)} · {detail.staff_name}
                </p>
                <div className="flex items-center justify-between mt-3 pt-3 border-t border-line">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-muted">Deposit</p>
                    <p className="font-display text-lg leading-tight">{money(detail.deposit_amount, business.currency)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] uppercase tracking-wider text-muted">Service price</p>
                    <p className="text-sm font-semibold">{money(detail.service_price, business.currency)}</p>
                  </div>
                </div>
                {detail.payments.length > 0 && (
                  <div className="mt-2 text-[11px] text-muted space-y-0.5">
                    {detail.payments.slice(0, 2).map((p) => (
                      <p key={p.id}>
                        {p.provider.toUpperCase()} · {p.status} · {p.receipt || p.checkout_id.slice(0, 14)}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {detail.status === 'pending' && (
                <button className="btn-clay w-full" onClick={() => void sendStk()} disabled={busy === 'stk'}>
                  {busy === 'stk' ? <Spinner /> : <Wallet size={15} />} Send M-PESA deposit request
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                {detail.status === 'pending' && (
                  <button className="btn-primary" onClick={() => void act('confirm', {}, 'Booking confirmed')} disabled={!!busy}>
                    <CheckCircle2 size={15} /> Confirm
                  </button>
                )}
                {(detail.status === 'confirmed' || detail.status === 'pending') && (
                  <button className="btn-outline" onClick={() => void act('complete', {}, 'Marked as attended')} disabled={!!busy}>
                    <CheckCircle2 size={15} /> Attended
                  </button>
                )}
                <button className="btn-outline" onClick={() => setShowReschedule((v) => !v)}>
                  <CalendarClock size={15} /> Reschedule
                </button>
                <button className="btn-outline" onClick={() => void act('no-show', {}, 'No-show fee applied')} disabled={!!busy}>
                  <UserX size={15} /> No-show
                </button>
                <button
                  className="btn-outline !text-rose-600"
                  onClick={() => void act('cancel', { by: 'business', reason: 'Cancelled by staff' }, 'Booking cancelled')}
                  disabled={!!busy}
                >
                  <X size={15} /> Cancel
                </button>
                {detail.deposit_status === 'held' && (
                  <button className="btn-outline" onClick={() => void act('capture-deposit', {}, 'Deposit applied to bill')} disabled={!!busy}>
                    <Lock size={15} /> Apply deposit
                  </button>
                )}
                {(detail.deposit_status === 'held' || detail.deposit_status === 'captured') && (
                  <button className="btn-outline" onClick={() => void refund()}>
                    <Undo2 size={15} /> Refund
                  </button>
                )}
              </div>

              {showReschedule && (
                <div className="rounded-xl border border-line p-3 animate-in">
                  <Field label="New date & time">
                    <input
                      type="datetime-local"
                      className="input"
                      value={newTime}
                      onChange={(e) => setNewTime(e.target.value)}
                    />
                  </Field>
                  <div className="flex items-center justify-between mt-2">
                    <p className="text-[11px] text-muted">
                      Move {detail.reschedule_count}/{business.reschedule_limit} · deposit carries over
                    </p>
                    <button
                      className="btn-primary btn-sm"
                      disabled={busy === 'reschedule'}
                      onClick={() => void act('reschedule', { start_at: newTime }, 'Appointment moved')}
                    >
                      {busy === 'reschedule' ? <Spinner size={13} /> : <RotateCcw size={13} />} Move booking
                    </button>
                  </div>
                </div>
              )}

              <div>
                <p className="label">Reminders queued</p>
                <div className="space-y-1">
                  {detail.reminders.length === 0 && <p className="text-xs text-muted">No reminders scheduled.</p>}
                  {detail.reminders.map((r) => (
                    <div key={r.id} className="flex items-center justify-between text-xs rounded-lg bg-sand px-2.5 py-1.5">
                      <span className="capitalize text-ink/80">{r.kind} reminder</span>
                      <span className="text-muted">
                        {r.status === 'sent' ? 'sent' : `${fmtDay(r.send_at)} ${fmtTime(r.send_at)}`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {detail.notes && (
                <div>
                  <p className="label">Notes</p>
                  <p className="text-xs text-ink/70 whitespace-pre-line rounded-lg bg-sand p-2.5">{detail.notes}</p>
                </div>
              )}

              <div className="flex gap-2">
                <a className="btn-ghost !text-xs" href={`/api/appointments/${detail.id}/ics`}>
                  <Download size={13} /> Add to calendar (.ics)
                </a>
                <a className="btn-ghost !text-xs" href={`/book/${business.slug}`} target="_blank" rel="noreferrer">
                  <CalendarPlus size={13} /> Booking page
                </a>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {payment && (
        <StkModal
          payment={payment}
          onClose={() => setPayment(null)}
          onSettled={async () => {
            await load()
            onChanged()
          }}
        />
      )}
    </>
  )
}
