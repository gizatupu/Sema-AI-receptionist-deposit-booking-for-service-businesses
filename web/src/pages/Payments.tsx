import { useEffect, useMemo, useState } from 'react'
import { CheckCircle2, CircleDollarSign, Clock, Download, Lock, Search, Undo2, Wallet } from 'lucide-react'
import { api, type Appointment, type Payment } from '../api'
import { useApp } from '../App'
import { StkModal } from '../components/StkModal'
import { Avatar, Badge, Card, EmptyState, Modal, Segmented, Spinner, StatCard, useToast } from '../components/ui'
import { fmtDay, fmtTime, money, paymentMeta, relTime } from '../lib'

export default function PaymentsPage() {
  const { business, tick, bump } = useApp()
  const { push } = useToast()
  const [payments, setPayments] = useState<Payment[] | null>(null)
  const [filter, setFilter] = useState<'all' | 'pending' | 'success' | 'refunded'>('all')
  const [query, setQuery] = useState('')
  const [stk, setStk] = useState<Payment | null>(null)
  const [requestOpen, setRequestOpen] = useState(false)
  const [awaiting, setAwaiting] = useState<Appointment[]>([])

  const load = () => {
    api
      .get<Payment[]>(`/payments?business=${business.slug}`)
      .then(setPayments)
      .catch(() => {})
  }

  useEffect(load, [business.slug, tick])

  const stats = useMemo(() => {
    const list = payments || []
    return {
      held: list.filter((p) => p.status === 'success').reduce((s, p) => s + p.amount, 0),
      pending: list.filter((p) => p.status === 'pending').reduce((s, p) => s + p.amount, 0),
      refunded: list.filter((p) => p.status === 'refunded').reduce((s, p) => s + p.amount, 0),
      count: list.length,
    }
  }, [payments])

  const filtered = useMemo(
    () =>
      (payments || []).filter((p) => {
        if (filter !== 'all' && p.status !== filter) return false
        if (query && !`${p.customer_name} ${p.receipt} ${p.appointment_code}`.toLowerCase().includes(query.toLowerCase())) return false
        return true
      }),
    [payments, filter, query],
  )

  const openRequest = async () => {
    const appts = await api.get<Appointment[]>(`/appointments?business=${business.slug}&status=pending`)
    setAwaiting(appts.filter((a) => a.deposit_status === 'awaiting'))
    setRequestOpen(true)
  }

  const requestDeposit = async (appt: Appointment) => {
    const payment = await api.post<Payment>('/payments/stk-push', {
      business: business.slug,
      appointment_id: appt.id,
      phone: appt.customer_phone,
      amount: appt.deposit_amount,
    })
    setRequestOpen(false)
    setStk(payment)
    bump()
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] sm:text-3xl leading-tight">Deposits & payments</h1>
          <p className="text-sm text-muted mt-1">
            M-PESA STK push, card holds and refunds — reconciled against every booking.
          </p>
        </div>
        <button className="btn-primary" onClick={() => void openRequest()}>
          <Wallet size={15} /> Request a deposit
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Collected" value={money(stats.held, business.currency)} sub={`${stats.count} transactions`} icon={<CircleDollarSign size={14} />} />
        <StatCard label="Awaiting PIN" value={money(stats.pending, business.currency)} sub="STK prompts open" icon={<Clock size={14} />} tone="clay" />
        <StatCard label="Refunded" value={money(stats.refunded, business.currency)} sub="outside policy window" icon={<Undo2 size={14} />} tone="sky" />
        <StatCard
          label="Deposit coverage"
          value={`${Math.round((stats.held / Math.max(1, stats.held + stats.pending)) * 100)}%`}
          sub="of requested deposits collected"
          icon={<Lock size={14} />}
          tone="violet"
        />
      </div>

      <Card className="overflow-hidden">
        <div className="p-3 border-b border-line flex flex-wrap items-center gap-2 justify-between">
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'pending', label: 'Pending' },
              { value: 'success', label: 'Paid' },
              { value: 'refunded', label: 'Refunded' },
            ]}
          />
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-2.5 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or receipt"
                className="input !py-1.5 !pl-8 !text-xs !w-44"
              />
            </div>
            <a className="btn-outline btn-sm" href={`/api/calendar.ics?business=${business.slug}`}>
              <Download size={13} /> Export
            </a>
          </div>
        </div>

        {!payments ? (
          <div className="py-16 grid place-items-center">
            <Spinner className="text-brand" />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState icon={<Wallet size={18} />} title="No payments here" hint="Try a different filter." />
        ) : (
          <div className="divide-y divide-line">
            {filtered.slice(0, 40).map((p) => (
              <div key={p.id} className="flex flex-col sm:flex-row sm:items-center gap-2 px-3.5 py-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                <span
                  className={`h-9 w-9 rounded-xl grid place-items-center text-xs font-bold shrink-0 ${
                    p.provider === 'mpesa' ? 'bg-emerald-50 text-emerald-700' : 'bg-indigo-50 text-indigo-700'
                  }`}
                >
                  {p.provider === 'mpesa' ? 'M' : 'C'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-[13px] font-semibold truncate">{p.customer_name}</p>
                    <Badge className={paymentMeta[p.status]?.cls}>{paymentMeta[p.status]?.label}</Badge>
                  </div>
                  <p className="text-[11px] text-muted truncate">
                    {p.provider === 'mpesa' ? 'M-PESA' : 'Card'} · {p.msisdn_pretty} · {p.appointment_code || 'no booking'}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold whitespace-nowrap">{money(p.amount, p.currency)}</p>
                  <p className="text-[10px] text-muted whitespace-nowrap">{p.receipt || relTime(p.created_at)}</p>
                </div>
                </div>
                <div className="flex gap-1.5 justify-end sm:ml-2">
                  {p.status === 'pending' && (
                    <button
                      className="btn-outline btn-sm"
                      onClick={async () => {
                        const fresh = await api.get<Payment>(`/payments/${p.id}`)
                        setStk(fresh)
                      }}
                    >
                      Open prompt
                    </button>
                  )}
                  {p.status === 'success' && (
                    <button
                      className="btn-ghost btn-sm"
                      onClick={async () => {
                        await api.post(`/payments/${p.id}/refund`, { reason: 'Refunded by business' })
                        push({ title: 'Refunded', detail: `${money(p.amount, p.currency)} to ${p.customer_name}` })
                        load()
                        bump()
                      }}
                    >
                      <Undo2 size={13} /> Refund
                    </button>
                  )}
                  {p.status === 'refunded' && (
                    <span className="chip bg-sky-50 text-sky-700">
                      <CheckCircle2 size={10} /> settled
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-4">
        <div className="flex items-start gap-3">
          <span className="h-9 w-9 rounded-xl bg-mint text-brand-dark grid place-items-center shrink-0">
            <Lock size={15} />
          </span>
          <div>
            <p className="text-sm font-semibold">How deposit holds work</p>
            <p className="text-[12px] text-muted mt-1 leading-relaxed">
              A slot is held for 15 minutes while the M-PESA prompt runs. On payment the deposit is locked to the booking
              and shown as <em>held</em>. It is applied to the bill at check-in, refunded if the customer cancels
              outside the {business.cancel_window_hours}-hour window, or forfeited as a no-show fee.
            </p>
          </div>
        </div>
      </Card>

      <Modal open={requestOpen} onClose={() => setRequestOpen(false)} title="Request a deposit" subtitle="Bookings still waiting on payment">
        <div className="space-y-2 max-h-[50vh] overflow-y-auto">
          {awaiting.length === 0 && <p className="text-sm text-muted py-6 text-center">Every booking is paid up. Nice.</p>}
          {awaiting.map((a) => (
            <button
              key={a.id}
              onClick={() => void requestDeposit(a)}
              className="w-full flex items-center gap-2.5 rounded-xl border border-line px-3 py-2.5 text-left hover:border-brand/40 hover:bg-sand/50"
            >
              <Avatar name={a.customer_name} size={32} />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-medium truncate">{a.customer_name}</p>
                <p className="text-[11px] text-muted truncate">
                  {a.service_name} · {fmtDay(a.start_at)} {fmtTime(a.start_at)}
                </p>
              </div>
              <span className="text-xs font-semibold">{money(a.deposit_amount, business.currency)}</span>
            </button>
          ))}
        </div>
      </Modal>

      {stk && (
        <StkModal
          payment={stk}
          onClose={() => setStk(null)}
          onSettled={() => {
            load()
            bump()
          }}
        />
      )}
    </div>
  )
}
