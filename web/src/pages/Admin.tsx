import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  Download,
  ExternalLink,
  LifeBuoy,
  PauseCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Undo2,
  Users,
  Wallet,
} from 'lucide-react'
import {
  api,
  type AdminOverview,
  type LedgerEntry,
  type Provider,
  type ProviderDetail,
} from '../api'
import { Avatar, Badge, Card, Drawer, Field, Modal, Segmented, Spinner, StatCard, useToast } from '../components/ui'
import { fmtDay, fmtTime, money } from '../lib'

type Tab = 'providers' | 'money'

const STATUS_STYLE: Record<string, string> = {
  active: 'bg-mint text-brand-dark',
  trial: 'bg-violet-100 text-violet-700',
  paused: 'bg-claysoft text-clay',
}

const KIND_STYLE: Record<string, string> = {
  payment: 'bg-mint text-brand-dark',
  refund: 'bg-claysoft text-clay',
  payout: 'bg-sky-100 text-sky-700',
}

const PLAN_ORDER = ['starter', 'growth', 'scale']

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>('providers')
  const [overview, setOverview] = useState<AdminOverview | null>(null)
  const [providers, setProviders] = useState<Provider[]>([])
  const [days, setDays] = useState('30')
  const [loading, setLoading] = useState(true)
  const [active, setActive] = useState<Provider | null>(null)
  const [creating, setCreating] = useState(false)
  const [payoutFor, setPayoutFor] = useState<Provider | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const { push } = useToast()

  const load = useCallback(async () => {
    const [o, p] = await Promise.all([
      api.get<AdminOverview>(`/admin/overview?days=${days}`),
      api.get<{ providers: Provider[] }>(`/admin/providers?days=${days}`),
    ])
    setOverview(o)
    setProviders(p.providers)
    setActive((cur) => (cur ? p.providers.find((x) => x.id === cur.id) ?? null : null))
    setLoading(false)
  }, [days])

  useEffect(() => {
    setLoading(true)
    load().catch((err) => {
      push({ title: 'Could not load the console', detail: String(err.message), tone: 'error' })
      setLoading(false)
    })
  }, [load, push])

  const refresh = async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }

  if (loading || !overview) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner className="text-brand" size={22} />
      </div>
    )
  }

  const k = overview.kpis

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Platform</p>
          <h1 className="font-display text-[26px] sm:text-[30px] leading-tight mt-1">Service providers</h1>
          <p className="text-sm text-muted mt-1">
            Every clinic, salon, garage and contractor on Sema — details, income and refunds in one place.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-outline btn-sm" onClick={refresh} disabled={refreshing}>
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Refresh
          </button>
          <a
            className="btn-outline btn-sm"
            href={`/api/admin/ledger.csv?days=${days}`}
            target="_blank"
            rel="noreferrer"
          >
            <Download size={14} /> Export ledger
          </a>
          <button className="btn-primary btn-sm" onClick={() => setCreating(true)}>
            <Plus size={15} /> New provider
          </button>
        </div>
      </header>

      <section className="rounded-2xl bg-forest text-white px-5 py-4 sm:px-6 sm:py-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="h-10 w-10 rounded-xl bg-mint/15 border border-white/10 grid place-items-center">
              <ShieldCheck size={19} className="text-mint" />
            </span>
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-mint/60">Sema platform</p>
              <p className="font-display text-xl leading-tight">KES {Math.round(k.earnings).toLocaleString('en-KE')}</p>
              <p className="text-[11px] text-mint/60">earned in the last {overview.window_days} days</p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-8 gap-y-3">
            {[
              ['Gross processed', money(k.gross)],
              ['Platform fees', money(k.platform_fees)],
              ['Subscriptions', `${money(k.mrr)}/mo`],
              ['Awaiting settlement', money(k.balance)],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-[10px] uppercase tracking-wider text-mint/50">{label}</p>
                <p className="text-[15px] font-semibold mt-0.5 whitespace-nowrap">{value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {tab === 'providers' && <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Providers"
          value={`${k.providers_active}/${k.providers}`}
          sub={`${k.providers_paused} paused · ${k.bookings} bookings`}
          icon={<Building2 size={15} />}
        />
        <StatCard
          label="Refunded"
          value={money(k.refunds)}
          sub="returned to customers"
          icon={<Undo2 size={15} />}
          tone="clay"
        />
        <StatCard
          label="Settled out"
          value={money(k.payouts)}
          sub={`${money(k.balance)} still with Sema`}
          icon={<ArrowUpRight size={15} />}
          tone="sky"
        />
        <StatCard
          label="Platform earnings"
          value={money(k.earnings)}
          sub="commission + subscriptions"
          icon={<Wallet size={15} />}
          tone="violet"
        />
      </div>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={tab}
          onChange={(v) => setTab(v as Tab)}
          options={[
            { value: 'providers', label: 'Providers' },
            { value: 'money', label: 'Income & refunds' },
          ]}
        />
        <Segmented
          value={days}
          onChange={setDays}
          options={[
            { value: '7', label: '7 days' },
            { value: '30', label: '30 days' },
            { value: '90', label: '90 days' },
          ]}
        />
      </div>

      {tab === 'providers' ? (
        <ProvidersTab
          providers={providers}
          attention={overview.attention}
          onOpen={setActive}
          onPayout={(p) => setPayoutFor(p)}
        />
      ) : (
        <MoneyTab days={days} providers={providers} onChanged={load} />
      )}

      <ProviderDrawer
        provider={active}
        onClose={() => setActive(null)}
        onSaved={load}
        onPayout={(p) => setPayoutFor(p)}
      />
      <NewProviderModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={async (name) => {
          setCreating(false)
          await load()
          push({ title: 'Provider onboarded', detail: `${name} is live on a 14-day trial.`, tone: 'ok' })
        }}
      />
      <PayoutModal
        provider={payoutFor}
        onClose={() => setPayoutFor(null)}
        onDone={async (amount) => {
          setPayoutFor(null)
          await load()
          push({ title: 'Payout recorded', detail: `${money(amount)} settled to the provider.`, tone: 'ok' })
        }}
      />
    </div>
  )
}

function ProvidersTab({
  providers,
  attention,
  onOpen,
  onPayout,
}: {
  providers: Provider[]
  attention: AdminOverview['attention']
  onOpen: (p: Provider) => void
  onPayout: (p: Provider) => void
}) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')

  const filtered = useMemo(
    () =>
      providers.filter((p) => {
        const hit = `${p.name} ${p.owner_name} ${p.city} ${p.type} ${p.phone}`.toLowerCase()
        return hit.includes(query.toLowerCase()) && (status === 'all' || p.status === status)
      }),
    [providers, query, status],
  )

  return (
    <div className="space-y-4">
      {attention.length > 0 && (
        <Card className="p-4 border-clay/30 bg-claysoft/40">
          <div className="flex items-start gap-3">
            <LifeBuoy size={17} className="text-clay mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">Needs a human</p>
              <div className="mt-1.5 space-y-1">
                {attention.map((a) => (
                  <p key={a.id} className="text-[13px] text-ink/70">
                    <button className="font-semibold underline decoration-clay/40" onClick={() => onOpen(providers.find((p) => p.id === a.id)!)}>
                      {a.name}
                    </button>{' '}
                    — {a.status === 'paused' ? 'paused but still holding' : a.status === 'trial' ? 'trial ends soon' : 'balance to settle'}{' '}
                    {money(a.m_balance)}. {a.notes}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="p-4 flex flex-wrap items-center gap-2 border-b border-line">
          <div className="relative flex-1 min-w-[180px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              className="input pl-9"
              placeholder="Search provider, owner, city…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Segmented
            value={status}
            onChange={setStatus}
            options={[
              { value: 'all', label: 'All' },
              { value: 'active', label: 'Active' },
              { value: 'trial', label: 'Trial' },
              { value: 'paused', label: 'Paused' },
            ]}
          />
        </div>

        <div className="hidden lg:grid grid-cols-[minmax(0,2.2fr)_0.8fr_0.8fr_0.9fr_0.9fr_0.9fr_auto] gap-3 px-4 py-2.5 bg-sand/60 border-b border-line text-[10px] uppercase tracking-wider font-semibold text-muted">
          <span>Provider</span>
          <span>Plan</span>
          <span>Status</span>
          <span className="text-right">Collected · 30d</span>
          <span className="text-right">Fees · 30d</span>
          <span className="text-right">Balance owed</span>
          <span />
        </div>

        <div className="divide-y divide-line">
          {filtered.map((p) => (
            <div
              key={p.id}
              className="grid lg:grid-cols-[minmax(0,2.2fr)_0.8fr_0.8fr_0.9fr_0.9fr_0.9fr_auto] grid-cols-1 gap-2 lg:gap-3 px-4 py-3 hover:bg-sand/50 cursor-pointer transition-colors"
              onClick={() => onOpen(p)}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="h-9 w-9 rounded-xl grid place-items-center text-[13px] font-bold text-white shrink-0"
                  style={{ background: p.accent }}
                >
                  {p.name.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink truncate">{p.name}</p>
                  <p className="text-[11px] text-muted truncate">
                    {p.type} · {p.city} · {p.owner_name || 'no owner'}
                  </p>
                </div>
              </div>
              <div className="lg:text-left flex items-center gap-2">
                <span className="lg:hidden text-[10px] uppercase tracking-wide text-muted w-16">Plan</span>
                <span className="text-[13px]">{p.plan_label}</span>
                <span className="text-[11px] text-muted hidden xl:inline">KES {p.monthly_fee.toLocaleString('en-KE')}/mo</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="lg:hidden text-[10px] uppercase tracking-wide text-muted w-16">Status</span>
                <Badge className={STATUS_STYLE[p.status]}>{p.status}</Badge>
              </div>
              <div className="flex items-center justify-between lg:justify-end gap-2">
                <span className="lg:hidden text-[10px] uppercase tracking-wide text-muted">Collected</span>
                <span className="text-[13px] font-semibold">{money(p.m_gross)}</span>
              </div>
              <div className="flex items-center justify-between lg:justify-end gap-2">
                <span className="lg:hidden text-[10px] uppercase tracking-wide text-muted">Fees</span>
                <span className="text-[13px] text-muted">{money(p.m_fees)}</span>
              </div>
              <div className="flex items-center justify-between lg:justify-end gap-2">
                <span className="lg:hidden text-[10px] uppercase tracking-wide text-muted">Balance</span>
                <span className={`text-[13px] font-semibold ${p.m_balance < 0 ? 'text-clay' : 'text-brand-dark'}`}>
                  {money(p.m_balance)}
                </span>
              </div>
              <div className="flex items-center gap-1 lg:justify-end">
                <button
                  className="btn-ghost btn-sm"
                  onClick={(e) => {
                    e.stopPropagation()
                    onPayout(p)
                  }}
                  disabled={p.m_balance <= 0}
                >
                  Pay out
                </button>
                <span className="text-muted">›</span>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="px-4 py-10 text-center text-sm text-muted">No providers match that search.</div>
          )}
        </div>
      </Card>
    </div>
  )
}

function ProviderDrawer({
  provider,
  onClose,
  onSaved,
  onPayout,
}: {
  provider: Provider | null
  onClose: () => void
  onSaved: () => Promise<void>
  onPayout: (p: Provider) => void
}) {
  const { push } = useToast()
  const [detail, setDetail] = useState<ProviderDetail | null>(null)
  const [form, setForm] = useState<Partial<Provider> & { notes?: string }>({})
  const [saving, setSaving] = useState(false)
  const [refunding, setRefunding] = useState<string | null>(null)

  useEffect(() => {
    setDetail(null)
    setForm({})
    if (!provider) return
    api
      .get<ProviderDetail>(`/admin/providers/${provider.id}`)
      .then((d) => {
        setDetail(d)
        setForm(d)
      })
      .catch((err) => push({ title: 'Could not open provider', detail: String(err.message), tone: 'error' }))
  }, [provider, push])

  const set = (key: string, value: unknown) => setForm((f) => ({ ...f, [key]: value }))

  const save = async () => {
    if (!provider) return
    setSaving(true)
    try {
      await api.patch(`/admin/providers/${provider.id}`, {
        name: form.name,
        owner_name: form.owner_name,
        phone: form.phone,
        email: form.email,
        address: form.address,
        city: form.city,
        type: form.type,
        slug: form.slug,
        plan: form.plan,
        status: form.status,
        commission_pct: Number(form.commission_pct),
        notes: form.notes,
        deposit_pct: Number(form.deposit_pct),
        min_deposit: Number(form.min_deposit),
        cancel_window_hours: Number(form.cancel_window_hours),
        reschedule_limit: Number(form.reschedule_limit),
        no_show_fee_pct: Number(form.no_show_fee_pct),
      })
      await onSaved()
      push({ title: 'Provider updated', detail: `${form.name} saved.`, tone: 'ok' })
    } catch (err) {
      push({ title: 'Save failed', detail: err instanceof Error ? err.message : 'Try again', tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const refund = async (paymentId: string, amount: number) => {
    setRefunding(paymentId)
    try {
      await api.post('/admin/refund', { payment_id: paymentId, reason: 'Refunded from platform console' })
      const fresh = provider ? await api.get<ProviderDetail>(`/admin/providers/${provider.id}`) : null
      setDetail(fresh)
      await onSaved()
      push({ title: 'Refund issued', detail: `${money(amount)} returned to the customer.`, tone: 'ok' })
    } catch (err) {
      push({ title: 'Refund failed', detail: err instanceof Error ? err.message : 'Try again', tone: 'error' })
    } finally {
      setRefunding(null)
    }
  }

  return (
    <Drawer open={!!provider} onClose={onClose}>
      {provider && (
        <div className="pb-8">
          <div className="px-5 pt-5 pb-4 border-b border-line bg-sand/50">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="h-11 w-11 rounded-xl grid place-items-center text-[15px] font-bold text-white shrink-0"
                  style={{ background: provider.accent }}
                >
                  {provider.name.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <p className="font-display text-lg leading-tight truncate">{provider.name}</p>
                  <p className="text-[11px] text-muted capitalize">
                    {provider.type} · {provider.city} · joined {fmtDay(provider.created_at)}
                  </p>
                </div>
              </div>
              <button className="btn-ghost !p-2" onClick={onClose} aria-label="Close">
                ✕
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-3">
              <Badge className={STATUS_STYLE[provider.status]}>{provider.status}</Badge>
              <Badge className="bg-ink/5 text-ink/70">{provider.plan_label} plan</Badge>
              <Badge className="bg-ink/5 text-ink/70">{provider.commission_pct}% commission</Badge>
              <a
                className="chip bg-white border border-line text-ink/70 ml-auto"
                href={`/book/${provider.slug}`}
                target="_blank"
                rel="noreferrer"
              >
                Booking page <ExternalLink size={11} />
              </a>
            </div>
          </div>

          <div className="px-5 py-4 space-y-5">
            <div className="grid grid-cols-2 gap-2">
              {[
                ['Collected · 30d', money(provider.m_gross)],
                ['Fees · 30d', money(provider.m_fees)],
                ['Settled out', money(provider.m_paid_out)],
                ['Balance owed', money(provider.m_balance)],
                ['Deposits held', money(provider.s_held)],
                ['No-show rate', `${provider.s_no_show_rate}%`],
              ].map(([label, value]) => (
                <div key={label} className="card-tight px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-muted">{label}</p>
                  <p className="text-sm font-semibold mt-0.5">{value}</p>
                </div>
              ))}
            </div>

            {!detail ? (
              <div className="grid place-items-center py-10">
                <Spinner className="text-brand" />
              </div>
            ) : (
              <>
                <div>
                  <p className="label">Business details</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="col-span-2">
                      <Field label="Business name">
                        <input className="input" value={form.name ?? ''} onChange={(e) => set('name', e.target.value)} />
                      </Field>
                    </div>
                    <Field label="Owner">
                      <input className="input" value={form.owner_name ?? ''} onChange={(e) => set('owner_name', e.target.value)} />
                    </Field>
                    <Field label="Type">
                      <select className="input" value={form.type ?? ''} onChange={(e) => set('type', e.target.value)}>
                        {['clinic', 'salon', 'mechanic', 'contractor', 'spa', 'law firm', 'other'].map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Phone">
                      <input className="input" value={form.phone ?? ''} onChange={(e) => set('phone', e.target.value)} />
                    </Field>
                    <Field label="Email">
                      <input className="input" value={form.email ?? ''} onChange={(e) => set('email', e.target.value)} />
                    </Field>
                    <Field label="City">
                      <input className="input" value={form.city ?? ''} onChange={(e) => set('city', e.target.value)} />
                    </Field>
                    <Field label="Booking slug">
                      <input className="input" value={form.slug ?? ''} onChange={(e) => set('slug', e.target.value)} />
                    </Field>
                    <div className="col-span-2">
                      <Field label="Address">
                        <input className="input" value={form.address ?? ''} onChange={(e) => set('address', e.target.value)} />
                      </Field>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="label">Commercials</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Plan">
                      <select className="input" value={form.plan ?? 'growth'} onChange={(e) => set('plan', e.target.value)}>
                        {PLAN_ORDER.map((p) => (
                          <option key={p} value={p}>
                            {p[0].toUpperCase() + p.slice(1)}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Account status">
                      <select className="input" value={form.status ?? 'active'} onChange={(e) => set('status', e.target.value)}>
                        {['active', 'trial', 'paused'].map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Commission %" hint="Of every deposit collected">
                      <input
                        className="input"
                        type="number"
                        step="0.1"
                        value={form.commission_pct ?? 0}
                        onChange={(e) => set('commission_pct', e.target.value)}
                      />
                    </Field>
                    <Field label="Monthly fee (KES)">
                      <input className="input" value={provider.monthly_fee} disabled />
                    </Field>
                    <div className="col-span-2">
                      <Field label="Account notes">
                        <textarea
                          className="input min-h-[64px]"
                          value={form.notes ?? ''}
                          onChange={(e) => set('notes', e.target.value)}
                          placeholder="Renewal date, upsell, anything the team should know"
                        />
                      </Field>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="label">Booking & deposit rules</p>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Deposit %">
                      <input className="input" type="number" value={form.deposit_pct ?? 0} onChange={(e) => set('deposit_pct', e.target.value)} />
                    </Field>
                    <Field label="Minimum deposit">
                      <input className="input" type="number" value={form.min_deposit ?? 0} onChange={(e) => set('min_deposit', e.target.value)} />
                    </Field>
                    <Field label="Free cancel window (h)">
                      <input className="input" type="number" value={form.cancel_window_hours ?? 0} onChange={(e) => set('cancel_window_hours', e.target.value)} />
                    </Field>
                    <Field label="Reschedules allowed">
                      <input className="input" type="number" value={form.reschedule_limit ?? 0} onChange={(e) => set('reschedule_limit', e.target.value)} />
                    </Field>
                    <Field label="No-show fee %">
                      <input className="input" type="number" value={form.no_show_fee_pct ?? 0} onChange={(e) => set('no_show_fee_pct', e.target.value)} />
                    </Field>
                    <Field label="Services live">
                      <input className="input" value={provider.s_services} disabled />
                    </Field>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button className="btn-primary flex-1" onClick={save} disabled={saving}>
                    {saving ? <Spinner size={14} /> : <BadgeCheck size={15} />} Save changes
                  </button>
                  <button className="btn-outline" onClick={() => onPayout(provider)} disabled={provider.m_balance <= 0}>
                    <ArrowUpRight size={15} /> Pay out
                  </button>
                </div>

                <div>
                  <p className="label">Recent money</p>
                  <div className="card-tight divide-y divide-line overflow-hidden">
                    {detail.payments.map((p) => (
                      <div key={p.id} className="flex items-center gap-2 px-3 py-2">
                        <span className={`chip ${KIND_STYLE[p.status === 'refunded' ? 'refund' : 'payment']}`}>
                          {p.status === 'refunded' ? 'refund' : p.provider}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium truncate">{p.customer_name}</p>
                          <p className="text-[10px] text-muted">
                            {fmtDay(p.created_at)} · {p.receipt || p.checkout_id}
                          </p>
                        </div>
                        <span className="text-[13px] font-semibold">{money(p.amount)}</span>
                        {p.status === 'success' && (
                          <button
                            className="btn-ghost btn-sm text-clay"
                            onClick={() => refund(p.id, p.amount)}
                            disabled={refunding === p.id}
                          >
                            {refunding === p.id ? <Spinner size={12} /> : <Undo2 size={13} />}
                          </button>
                        )}
                      </div>
                    ))}
                    {detail.payments.length === 0 && (
                      <p className="px-3 py-4 text-[13px] text-muted">No payments yet.</p>
                    )}
                  </div>
                </div>

                {detail.payouts.length > 0 && (
                  <div>
                    <p className="label">Payout history</p>
                    <div className="card-tight divide-y divide-line overflow-hidden">
                      {detail.payouts.map((po) => (
                        <div key={po.id} className="flex items-center gap-2 px-3 py-2">
                          <ArrowDownLeft size={14} className="text-sky-700" />
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] truncate">{po.method}</p>
                            <p className="text-[10px] text-muted">
                              {fmtDay(po.created_at)} · {po.reference}
                            </p>
                          </div>
                          <span className="text-[13px] font-semibold">{money(po.amount)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </Drawer>
  )
}

function MoneyTab({
  days,
  providers,
  onChanged,
}: {
  days: string
  providers: Provider[]
  onChanged: () => Promise<void>
}) {
  const { push } = useToast()
  const [kind, setKind] = useState('all')
  const [slug, setSlug] = useState('all')
  const [data, setData] = useState<{ entries: LedgerEntry[]; totals: Record<string, number> } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    const qs = new URLSearchParams({ days, kind })
    if (slug !== 'all') qs.set('business', slug)
    setData(await api.get(`/admin/ledger?${qs.toString()}`))
  }, [days, kind, slug])

  useEffect(() => {
    load().catch((err) => push({ title: 'Ledger failed to load', detail: String(err.message), tone: 'error' }))
  }, [load, push])

  const refund = async (entry: LedgerEntry) => {
    setBusy(entry.id)
    try {
      await api.post('/admin/refund', { payment_id: entry.id, reason: 'Refunded from income ledger' })
      await load()
      await onChanged()
      push({ title: 'Refund issued', detail: `${money(entry.amount)} back to ${entry.customer}.`, tone: 'ok' })
    } catch (err) {
      push({ title: 'Refund failed', detail: err instanceof Error ? err.message : 'Try again', tone: 'error' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Deposits in"
          value={money(data?.totals.payments ?? 0)}
          sub={`${money(data?.totals.pending ?? 0)} awaiting PIN`}
          icon={<ArrowDownLeft size={15} />}
        />
        <StatCard label="Refunded" value={money(data?.totals.refunds ?? 0)} sub="returned, not retained" icon={<Undo2 size={15} />} tone="clay" />
        <StatCard label="Settled out" value={money(data?.totals.payouts ?? 0)} sub="provider payouts" icon={<ArrowUpRight size={15} />} tone="sky" />
        <StatCard label="Platform fees" value={money(data?.totals.fees ?? 0)} sub="commission on collected" icon={<Wallet size={15} />} tone="violet" />
      </div>

      <Card className="overflow-hidden">
        <div className="p-4 flex flex-wrap items-center gap-2 border-b border-line">
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: 'all', label: 'Everything' },
              { value: 'payment', label: 'Payments' },
              { value: 'refund', label: 'Refunds' },
              { value: 'payout', label: 'Payouts' },
            ]}
          />
          <select className="input max-w-[220px]" value={slug} onChange={(e) => setSlug(e.target.value)}>
            <option value="all">All providers</option>
            {providers.map((p) => (
              <option key={p.id} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
          <div className="ml-auto flex gap-2">
            <span className="hidden sm:inline text-[11px] text-muted self-center">
              Payouts are started from a provider row
            </span>
            <a className="btn-outline btn-sm" href={`/api/admin/ledger.csv?days=${days}&kind=${kind}${slug !== 'all' ? `&business=${slug}` : ''}`} target="_blank" rel="noreferrer">
              <Download size={14} /> CSV
            </a>
          </div>
        </div>

        {!data ? (
          <div className="grid place-items-center py-16">
            <Spinner className="text-brand" />
          </div>
        ) : (
          <div className="divide-y divide-line">
            <div className="hidden lg:grid grid-cols-[0.9fr_minmax(0,1.6fr)_0.7fr_minmax(0,1.2fr)_0.8fr_0.8fr_auto] gap-3 px-4 py-2.5 bg-sand/60 text-[10px] uppercase tracking-wider font-semibold text-muted">
              <span>When</span>
              <span>Provider</span>
              <span>Type</span>
              <span>Customer</span>
              <span className="text-right">Amount</span>
              <span className="text-right">Fee</span>
              <span />
            </div>
            {data.entries.map((e) => (
              <div
                key={e.id}
                className="grid lg:grid-cols-[0.9fr_minmax(0,1.6fr)_0.7fr_minmax(0,1.2fr)_0.8fr_0.8fr_auto] grid-cols-2 gap-2 lg:gap-3 px-4 py-2.5 items-center text-[13px] hover:bg-sand/40"
              >
                <div className="text-muted">
                  <p className="lg:hidden text-[10px] uppercase tracking-wide">When</p>
                  {fmtDay(e.at)} <span className="text-[11px]">{fmtTime(e.at)}</span>
                </div>
                <div className="min-w-0">
                  <p className="truncate">{e.provider}</p>
                  <p className="text-[10px] text-muted truncate">{e.reference}</p>
                </div>
                <div>
                  <span className={`chip ${KIND_STYLE[e.kind]}`}>{e.kind}</span>
                </div>
                <div className="min-w-0">
                  <p className="truncate">{e.customer}</p>
                  <p className="text-[10px] text-muted capitalize">{e.method} · {e.status}</p>
                </div>
                <div className="lg:text-right font-semibold">
                  <p className="lg:hidden text-[10px] uppercase tracking-wide text-muted">Amount</p>
                  <span className={e.kind === 'refund' ? 'text-clay' : e.kind === 'payout' ? 'text-sky-700' : ''}>
                    {e.kind === 'refund' ? '−' : e.kind === 'payout' ? '→' : e.status === 'pending' ? '' : '+'}
                    {money(e.amount)}
                  </span>
                </div>
                <div className="lg:text-right text-muted">
                  <p className="lg:hidden text-[10px] uppercase tracking-wide">Fee</p>
                  {e.fee ? money(e.fee) : '—'}
                </div>
                <div className="flex justify-end">
                  {e.kind === 'payment' && e.status === 'success' && (
                    <button className="btn-ghost btn-sm text-clay" onClick={() => refund(e)} disabled={busy === e.id}>
                      {busy === e.id ? <Spinner size={12} /> : <Undo2 size={13} />} Refund
                    </button>
                  )}
                </div>
              </div>
            ))}
            {data.entries.length === 0 && (
              <p className="px-4 py-10 text-center text-sm text-muted">Nothing in this window yet.</p>
            )}
          </div>
        )}
      </Card>
    </div>
  )
}

function NewProviderModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (name: string) => Promise<void>
}) {
  const { push } = useToast()
  const [form, setForm] = useState({
    name: '',
    type: 'clinic',
    owner_name: '',
    phone: '',
    email: '',
    city: 'Nairobi',
    address: '',
    plan: 'growth',
  })
  const [busy, setBusy] = useState(false)
  const set = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }))

  const submit = async () => {
    if (!form.name.trim()) {
      push({ title: 'Name is required', tone: 'error' })
      return
    }
    setBusy(true)
    try {
      await api.post('/admin/providers', form)
      await onCreated(form.name)
      setForm({ name: '', type: 'clinic', owner_name: '', phone: '', email: '', city: 'Nairobi', address: '', plan: 'growth' })
    } catch (err) {
      push({ title: 'Could not add provider', detail: err instanceof Error ? err.message : 'Try again', tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Onboard a provider"
      subtitle="They get an AI number, a booking page and a 14-day trial."
      footer={
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" onClick={submit} disabled={busy}>
            {busy ? <Spinner size={14} /> : <Plus size={15} />} Create provider
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Field label="Business name">
            <input className="input" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Riverside Physio" />
          </Field>
        </div>
        <Field label="Type">
          <select className="input" value={form.type} onChange={(e) => set('type', e.target.value)}>
            {['clinic', 'salon', 'mechanic', 'contractor', 'spa', 'law firm', 'other'].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Plan">
          <select className="input" value={form.plan} onChange={(e) => set('plan', e.target.value)}>
            {PLAN_ORDER.map((p) => (
              <option key={p} value={p}>
                {p[0].toUpperCase() + p.slice(1)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Owner">
          <input className="input" value={form.owner_name} onChange={(e) => set('owner_name', e.target.value)} />
        </Field>
        <Field label="Phone (their AI number)">
          <input className="input" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+254 7.." />
        </Field>
        <Field label="Email">
          <input className="input" value={form.email} onChange={(e) => set('email', e.target.value)} />
        </Field>
        <Field label="City">
          <input className="input" value={form.city} onChange={(e) => set('city', e.target.value)} />
        </Field>
        <div className="col-span-2">
          <Field label="Address">
            <input className="input" value={form.address} onChange={(e) => set('address', e.target.value)} />
          </Field>
        </div>
      </div>
      <p className="text-[11px] text-muted mt-3 flex items-center gap-1.5">
        <Users size={12} /> A consultation service and one staff member are created so the booking page works immediately.
      </p>
    </Modal>
  )
}

function PayoutModal({
  provider,
  onClose,
  onDone,
}: {
  provider: Provider | null
  onClose: () => void
  onDone: (amount: number) => Promise<void>
}) {
  const { push } = useToast()
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState('M-PESA B2B')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (provider) {
      setAmount(String(Math.max(0, Math.round(provider.m_balance))))
      setNote('')
      setMethod('M-PESA B2B')
    }
  }, [provider])

  const submit = async () => {
    if (!provider) return
    setBusy(true)
    try {
      await api.post('/admin/payouts', {
        business_id: provider.id,
        amount: Number(amount),
        method,
        note,
      })
      await onDone(Number(amount))
    } catch (err) {
      push({ title: 'Payout failed', detail: err instanceof Error ? err.message : 'Try again', tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={!!provider}
      onClose={onClose}
      title="Settle with provider"
      subtitle={provider ? `${provider.name} · ${money(provider.m_balance)} available` : ''}
      footer={
        <div className="flex justify-end gap-2">
          <button className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" onClick={submit} disabled={busy || !provider}>
            {busy ? <Spinner size={14} /> : <ArrowUpRight size={15} />} Send payout
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        <Field label="Amount (KES)">
          <input className="input" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field label="Method">
          <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
            {['M-PESA B2B', 'Bank transfer', 'Airtel Money', 'Manual'].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Note">
          <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional reference for the provider" />
        </Field>
        <p className="text-[11px] text-muted flex items-center gap-1.5">
          <PauseCircle size={12} /> Payouts reduce the provider's balance and appear in the income ledger.
        </p>
      </div>
    </Modal>
  )
}
