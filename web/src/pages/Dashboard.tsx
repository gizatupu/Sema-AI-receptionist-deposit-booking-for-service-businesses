import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  CalendarDays,
  CircleDollarSign,
  Clock,
  MessageSquare,
  PhoneCall,
  Plus,
  Sparkles,
  TrendingDown,
  UserCheck,
  Wallet,
  Zap,
} from 'lucide-react'
import { api, type Dashboard as DashboardData } from '../api'
import { useApp } from '../App'
import { AppointmentDrawer } from '../components/AppointmentDrawer'
import { BookingModal } from '../components/BookingModal'
import { Avatar, Badge, Card, EmptyState, SectionTitle, Spinner, StatCard } from '../components/ui'
import { channelMeta, dayNum, depositMeta, fmtDay, fmtTime, money, moneyShort, monthAbbr, relTime, statusMeta } from '../lib'

const ICONS: Record<string, typeof Zap> = {
  lock: Wallet,
  phone: PhoneCall,
  calendar: CalendarDays,
  alert: TrendingDown,
  cash: CircleDollarSign,
  spark: Sparkles,
  bell: Clock,
  star: Sparkles,
  check: UserCheck,
  x: TrendingDown,
  user: MessageSquare,
  reschedule: CalendarDays,
}

export default function Dashboard() {
  const { business, tick, bump } = useApp()
  const [data, setData] = useState<DashboardData | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [booking, setBooking] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .get<DashboardData>(`/dashboard?business=${business.slug}`)
      .then((res) => !cancelled && setData(res))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [business.slug, tick])

  if (!data) {
    return (
      <div className="py-24 grid place-items-center text-muted text-sm gap-2">
        <Spinner className="text-brand" size={20} />
        Loading today…
      </div>
    )
  }

  const k = data.kpis
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const maxAmount = Math.max(...data.series.map((s) => s.amount), 1)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-muted font-medium">
            {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
          <h1 className="font-display text-[26px] sm:text-3xl leading-tight mt-0.5">
            {greeting}, {business.owner_name.split(' ').slice(-1)[0]}.
          </h1>
          <p className="text-sm text-muted mt-1">
            {business.ai_name} answered {k.calls_handled} calls and qualified {k.leads} leads this month.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/inbox" className="btn-outline">
            <MessageSquare size={15} /> Inbox
            {data.unread > 0 && (
              <span className="ml-1 rounded-full bg-clay text-white text-[10px] px-1.5 py-0.5">{data.unread}</span>
            )}
          </Link>
          <button className="btn-primary" onClick={() => setBooking(true)}>
            <Plus size={15} /> New booking
          </button>
        </div>
      </div>

      <Card className="!bg-forest !border-forest text-white overflow-hidden relative">
        <div className="absolute inset-0 grain opacity-40 pointer-events-none" />
        <div className="relative p-4 sm:p-5 flex flex-wrap items-center gap-x-8 gap-y-4">
          <div className="flex items-center gap-3">
            <span className="h-10 w-10 rounded-xl bg-mint/15 grid place-items-center">
              <Sparkles size={18} className="text-emerald-300" />
            </span>
            <div>
              <p className="text-sm font-semibold flex items-center gap-2">
                {business.ai_name} is live
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 live-dot" />
              </p>
              <p className="text-[11px] text-mint/60">{business.voice_number} · SMS · WhatsApp · after hours</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-7 gap-y-2 text-[13px]">
            <div>
              <p className="text-mint/50 text-[10px] uppercase tracking-wider">Missed calls recovered</p>
              <p className="font-display text-lg leading-tight">{k.calls_recovered}</p>
            </div>
            <div>
              <p className="text-mint/50 text-[10px] uppercase tracking-wider">Handled without staff</p>
              <p className="font-display text-lg leading-tight">{k.ai_resolution}%</p>
            </div>
            <div>
              <p className="text-mint/50 text-[10px] uppercase tracking-wider">Avg. reply</p>
              <p className="font-display text-lg leading-tight">{k.avg_reply_seconds}s</p>
            </div>
            <div>
              <p className="text-mint/50 text-[10px] uppercase tracking-wider">Deposits awaiting</p>
              <p className="font-display text-lg leading-tight">{money(k.deposits_awaiting, business.currency)}</p>
            </div>
          </div>
          <Link
            to="/calls"
            className="ml-auto hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:text-white"
          >
            See call transcripts <ArrowUpRight size={13} />
          </Link>
        </div>
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Deposits held"
          value={money(k.held, business.currency)}
          sub={`${k.bookings_month} bookings this month`}
          icon={<Wallet size={14} />}
          tone="brand"
          spark={data.series.map((s) => s.amount)}
        />
        <StatCard
          label="Collected (30d)"
          value={money(k.collected, business.currency)}
          sub="M-PESA + card, settled instantly"
          icon={<CircleDollarSign size={14} />}
          tone="sky"
        />
        <StatCard
          label="Bookings today"
          value={`${k.bookings_today}`}
          sub={data.today.filter((a) => a.status === 'pending').length + ' awaiting deposit'}
          icon={<CalendarDays size={14} />}
          tone="violet"
          spark={data.series.map((s) => s.bookings)}
        />
        <StatCard
          label="No-show rate"
          value={`${k.no_show_rate}%`}
          sub="deposits cut no-shows sharply"
          icon={<TrendingDown size={14} />}
          tone="clay"
        />
      </div>

      <div className="grid lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 space-y-4">
          <Card className="p-4">
            <SectionTitle
              title="Today's schedule"
              hint={`${data.today.length} appointments · ${data.today.filter((a) => a.deposit_status === 'held').length} with deposits held`}
              action={
                <Link to="/calendar" className="btn-ghost !text-xs">
                  Open calendar <ArrowUpRight size={13} />
                </Link>
              }
            />
            {data.today.length === 0 ? (
              <EmptyState
                icon={<CalendarDays size={18} />}
                title="Nothing booked today"
                hint="A quiet day — the assistant is still answering."
              />
            ) : (
              <div className="divide-y divide-line">
                {data.today.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => setSelected(a.id)}
                    className="w-full flex items-center gap-3 py-2.5 text-left hover:bg-sand/60 -mx-2 px-2 rounded-lg transition"
                  >
                    <div className="w-14 shrink-0">
                      <p className="text-sm font-semibold text-ink">{fmtTime(a.start_at)}</p>
                      <p className="text-[10px] text-muted">{a.duration_min}m</p>
                    </div>
                    <span className="h-8 w-1 rounded-full shrink-0" style={{ background: a.color || '#0E7C66' }} />
                    <Avatar name={a.customer_name} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-ink truncate">{a.customer_name}</p>
                      <p className="text-[11px] text-muted truncate">
                        {a.service_name} · {a.staff_name}
                      </p>
                    </div>
                    <div className="hidden sm:block text-right">
                      <p className="text-xs font-semibold">{money(a.deposit_amount, business.currency)}</p>
                      <p className="text-[10px] text-muted">deposit</p>
                    </div>
                    <Badge className={statusMeta[a.status]?.cls}>{statusMeta[a.status]?.label}</Badge>
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <SectionTitle title="Recovered revenue" hint="Deposits collected and bookings saved, last 7 days" />
            <div className="flex items-end gap-1.5">
              {data.series.map((s) => (
                <div key={s.date} className="flex-1 flex flex-col items-center gap-1.5 group">
                  <span className="text-[10px] font-semibold text-muted opacity-0 group-hover:opacity-100 transition">
                    {moneyShort(s.amount)}
                  </span>
                  <div className="w-full flex items-end justify-center" style={{ height: 96 }}>
                    <div
                      className="w-full rounded-t-md bg-brand/20 group-hover:bg-brand/40 transition-all relative overflow-hidden"
                      style={{ height: Math.max(6, (s.amount / maxAmount) * 92) }}
                    >
                      <div className="absolute inset-x-0 bottom-0 bg-brand rounded-t-md" style={{ height: '42%' }} />
                    </div>
                  </div>
                  <span className="text-[10px] text-muted">{s.label}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 pt-3 border-t border-line flex flex-wrap gap-x-6 gap-y-1 text-[11px] text-muted">
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-brand" /> Deposits collected
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-brand/20" /> Bookings created
              </span>
              <span className="ml-auto font-semibold text-ink">
                {money(data.series.reduce((sum, s) => sum + s.amount, 0), business.currency)} this week
              </span>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <Card className="p-4">
            <SectionTitle
              title="Live activity"
              hint="Everything the front desk did"
              action={<span className="h-1.5 w-1.5 rounded-full bg-brand live-dot mt-1.5" />}
            />
            <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
              {data.activity.map((a) => {
                const Icon = ICONS[a.icon] || Sparkles
                return (
                  <div key={a.id} className="flex gap-2.5">
                    <span className="h-7 w-7 rounded-lg bg-sand grid place-items-center shrink-0 text-brand">
                      <Icon size={13} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-medium text-ink leading-snug">{a.title}</p>
                      <p className="text-[11px] text-muted leading-snug">{a.detail}</p>
                      <p className="text-[10px] text-muted/70 mt-0.5">{relTime(a.at)}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          </Card>

          <Card className="p-4">
            <SectionTitle title="Where bookings come from" />
            <div className="space-y-2">
              {Object.entries(data.channels)
                .sort((a, b) => b[1] - a[1])
                .map(([channel, count]) => {
                  const total = Object.values(data.channels).reduce((a, b) => a + b, 0) || 1
                  const pct = Math.round((count / total) * 100)
                  return (
                    <div key={channel}>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="capitalize text-ink/80 font-medium">{channel}</span>
                        <span className="text-muted">{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-sand overflow-hidden">
                        <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
            </div>
            <div className="mt-3 pt-3 border-t border-line flex items-center gap-2">
              <span className="chip bg-mint text-brand-dark">
                <Zap size={11} /> AI
              </span>
              <p className="text-[11px] text-muted">{k.ai_resolution}% of conversations closed without a human</p>
            </div>
          </Card>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7 p-4">
          <SectionTitle
            title="Recent deposits"
            hint="Held, captured and refunded"
            action={
              <Link to="/payments" className="btn-ghost !text-xs">
                All payments <ArrowUpRight size={13} />
              </Link>
            }
          />
          <div className="divide-y divide-line">
            {data.payments.map((p) => (
              <div key={p.id} className="flex items-center gap-3 py-2.5">
                <span
                  className={`h-8 w-8 rounded-lg grid place-items-center text-xs font-bold ${
                    p.provider === 'mpesa' ? 'bg-emerald-50 text-emerald-700' : 'bg-indigo-50 text-indigo-700'
                  }`}
                >
                  {p.provider === 'mpesa' ? 'M' : 'C'}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{p.customer_name}</p>
                  <p className="text-[11px] text-muted">
                    {p.provider === 'mpesa' ? 'M-PESA' : 'Card'} · {p.receipt || p.checkout_id.slice(0, 12)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold">{money(p.amount, p.currency)}</p>
                  <Badge
                    className={
                      p.status === 'success'
                        ? depositMeta.held.cls
                        : p.status === 'refunded'
                          ? depositMeta.refunded.cls
                          : depositMeta.awaiting.cls
                    }
                  >
                    {p.status}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-5 p-4">
          <SectionTitle
            title="Next up"
            hint="Coming in soon"
            action={
              <Link to="/calendar" className="btn-ghost !text-xs">
                Calendar
              </Link>
            }
          />
          <div className="space-y-2">
            {data.upcoming.slice(0, 4).map((a) => (
              <button
                key={a.id}
                onClick={() => setSelected(a.id)}
                className="w-full flex items-center gap-3 rounded-xl border border-line px-3 py-2 text-left hover:border-brand/40 hover:bg-sand/50 transition"
              >
                <div className="text-center w-10 shrink-0">
                  <p className="text-[10px] uppercase text-muted">{monthAbbr(a.start_at)}</p>
                  <p className="text-sm font-bold leading-none">{dayNum(a.start_at)}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{a.customer_name}</p>
                  <p className="text-[11px] text-muted truncate">
                    {fmtTime(a.start_at)} · {a.service_name}
                  </p>
                </div>
                <Badge className={channelMeta[a.source]?.cls || 'bg-sand text-muted'}>
                  {channelMeta[a.source]?.label || a.source}
                </Badge>
              </button>
            ))}
          </div>
        </Card>
      </div>

      <AppointmentDrawer appointmentId={selected} onClose={() => setSelected(null)} onChanged={bump} />
      <BookingModal open={booking} onClose={() => setBooking(false)} onBooked={bump} />
    </div>
  )
}
