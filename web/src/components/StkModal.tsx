import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Loader2, ShieldCheck, Smartphone, XCircle } from 'lucide-react'
import { api, type Payment } from '../api'
import { Modal, useToast } from './ui'
import { money, fmtTime } from '../lib'

export function StkModal({
  payment,
  onClose,
  onSettled,
}: {
  payment: Payment | null
  onClose: () => void
  onSettled?: (p: Payment) => void
}) {
  const [current, setCurrent] = useState<Payment | null>(payment)
  const [seconds, setSeconds] = useState(30)
  const { push } = useToast()
  const settled = useRef(false)

  useEffect(() => {
    setCurrent(payment)
    setSeconds(30)
    settled.current = false
  }, [payment?.id])

  useEffect(() => {
    if (!current || current.status !== 'pending') return
    const poll = setInterval(async () => {
      try {
        const fresh = await api.get<Payment>(`/payments/${current.id}`)
        setCurrent(fresh)
        if (fresh.status === 'success' && !settled.current) {
          settled.current = true
          onSettled?.(fresh)
        }
      } catch {
        /* keep polling */
      }
    }, 1500)
    const clock = setInterval(() => setSeconds((s) => Math.max(0, s - 1)), 1000)
    return () => {
      clearInterval(poll)
      clearInterval(clock)
    }
  }, [current?.id, current?.status])

  if (!current) return null

  const settle = async (success: boolean) => {
    const fresh = await api.post<Payment>(`/payments/${current.id}/simulate`, { success })
    setCurrent(fresh)
    if (success && !settled.current) {
      settled.current = true
      onSettled?.(fresh)
    }
    if (!success) push({ title: 'Customer declined the prompt', tone: 'info' })
  }

  const done = current.status === 'success'
  const failed = current.status === 'failed'

  return (
    <Modal open onClose={onClose} title="M-PESA deposit request" subtitle="Safaricom Daraja STK push · sandbox simulation">
      <div className="rounded-2xl bg-[#0F2E27] text-white p-4 shadow-lift">
        <div className="flex items-center justify-between text-[11px] text-mint/60">
          <span className="flex items-center gap-1.5">
            <Smartphone size={13} /> M-PESA
          </span>
          <span>{fmtTime(current.created_at)}</span>
        </div>

        {done ? (
          <div className="py-6 text-center animate-pop">
            <CheckCircle2 size={44} className="mx-auto text-emerald-400" />
            <p className="mt-2 text-sm font-semibold">Payment received</p>
            <p className="text-xs text-mint/70 mt-1">
              {money(current.amount, current.currency)} · receipt {current.receipt}
            </p>
          </div>
        ) : failed ? (
          <div className="py-6 text-center animate-pop">
            <XCircle size={44} className="mx-auto text-rose-400" />
            <p className="mt-2 text-sm font-semibold">Request declined</p>
            <p className="text-xs text-mint/70 mt-1">{current.note || 'Customer cancelled the prompt'}</p>
          </div>
        ) : (
          <div className="py-4 space-y-3">
            <p className="text-xs text-mint/70">Pay to</p>
            <p className="font-display text-lg leading-tight">Sema collections</p>
            <div className="rounded-xl bg-white/10 p-3">
              <p className="text-[11px] text-mint/60">Amount</p>
              <p className="font-display text-2xl">{money(current.amount, current.currency)}</p>
              <p className="text-[11px] text-mint/60 mt-1">
                {current.purpose === 'deposit' ? 'Booking deposit (deducted from final bill)' : current.purpose}
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-mint/70">
              <Loader2 size={13} className="animate-spin" />
              Waiting for {current.msisdn_pretty} to enter PIN · {seconds}s
            </div>
          </div>
        )}
      </div>

      {!done && !failed && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button className="btn-outline" onClick={() => void settle(false)}>
            <XCircle size={15} /> Decline
          </button>
          <button className="btn-primary" onClick={() => void settle(true)}>
            <CheckCircle2 size={15} /> Approve payment
          </button>
        </div>
      )}

      <div className="mt-3 flex items-start gap-2 text-[11px] text-muted">
        <ShieldCheck size={13} className="mt-0.5 shrink-0 text-brand" />
        <p>
          In live mode this is a real Safaricom STK push: the customer enters their M-PESA PIN on their handset and the
          callback confirms the booking automatically. Here the prompt is simulated so you can see both sides.
        </p>
      </div>
    </Modal>
  )
}
