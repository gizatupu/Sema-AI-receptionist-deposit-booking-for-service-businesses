import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  BellRing,
  CalendarClock,
  Clock,
  MessageSquare,
  ReceiptText,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Star,
  UserCheck,
  Wallet,
  Workflow,
  Zap,
} from 'lucide-react'
import { api, type Automation } from '../api'
import { useApp } from '../App'
import { Badge, Card, SectionTitle, Spinner, Toggle, useToast } from '../components/ui'
import { money } from '../lib'

const ICONS: Record<string, typeof Zap> = {
  missed_call: MessageSquare,
  qualify: Sparkles,
  deposit_hold: Wallet,
  reminder_24h: BellRing,
  reminder_2h: Clock,
  no_show: ShieldAlert,
  cancel_window: CalendarClock,
  reschedule_limit: CalendarClock,
  review: Star,
  waitlist: UserCheck,
}

const CHANNEL_LABEL: Record<string, string> = {
  sms: 'SMS',
  whatsapp: 'WhatsApp',
  mpesa: 'M-PESA',
  policy: 'Policy',
}

export default function AutomationsPage() {
  const { business, tick, bump } = useApp()
  const { push } = useToast()
  const [items, setItems] = useState<Automation[] | null>(null)

  useEffect(() => {
    api
      .get<Automation[]>(`/automations?business=${business.slug}`)
      .then(setItems)
      .catch(() => {})
  }, [business.slug, tick])

  const enabledCount = useMemo(() => (items || []).filter((i) => i.enabled).length, [items])

  const toggle = async (item: Automation, enabled: boolean) => {
    setItems((prev) => prev?.map((i) => (i.id === item.id ? { ...i, enabled: enabled ? 1 : 0 } : i)) || prev)
    try {
      await api.patch(`/automations/${item.id}`, { enabled })
      push({ title: `${item.name} ${enabled ? 'turned on' : 'paused'}` })
      bump()
    } catch (e) {
      push({ title: 'Could not update', detail: (e as Error).message, tone: 'error' })
    }
  }

  if (!items) {
    return (
      <div className="py-24 grid place-items-center">
        <Spinner className="text-brand" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-[26px] sm:text-3xl leading-tight">Automations</h1>
        <p className="text-sm text-muted mt-1">
          {enabledCount} of {items.length} workflows running. Everything below happens without anyone lifting a finger.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {items.map((item) => {
          const Icon = ICONS[item.key] || Workflow
          const config = item.config || {}
          const detail =
            item.key === 'reminder_24h'
              ? '24 hours before'
              : item.key === 'reminder_2h'
                ? '2 hours before'
                : item.key === 'cancel_window'
                  ? `Free cancellation up to ${config.hours ?? business.cancel_window_hours}h before`
                  : item.key === 'reschedule_limit'
                    ? `${config.limit ?? business.reschedule_limit} moves per booking`
                    : item.key === 'no_show'
                      ? `${config.fee_pct ?? business.no_show_fee_pct}% of deposit forfeited`
                      : item.key === 'deposit_hold'
                        ? `Slot held for ${config.hold_minutes ?? 15} minutes`
                        : item.key === 'missed_call'
                          ? `Text-back in ${config.delay_seconds ?? 15} seconds`
                          : item.key === 'review'
                            ? `${config.hours_after ?? 3} hours after the visit`
                            : 'Runs on every matching event'
          return (
            <Card key={item.id} className={`p-4 flex flex-col gap-3 ${item.enabled ? '' : 'opacity-70'}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className={`h-9 w-9 rounded-xl grid place-items-center ${item.enabled ? 'bg-mint text-brand-dark' : 'bg-sand text-muted'}`}>
                    <Icon size={16} />
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold leading-tight">{item.name}</p>
                    <p className="text-[10px] uppercase tracking-wider text-muted mt-0.5">
                      {CHANNEL_LABEL[item.channel] || item.channel}
                    </p>
                  </div>
                </div>
                <Toggle checked={!!item.enabled} onChange={(v) => void toggle(item, v)} />
              </div>
              <p className="text-[12px] text-muted leading-relaxed flex-1">{item.description}</p>
              <div className="pt-2 border-t border-line flex items-center justify-between">
                <Badge className={item.enabled ? 'bg-mint text-brand-dark' : 'bg-sand text-muted'}>
                  {item.enabled ? 'Running' : 'Paused'}
                </Badge>
                <span className="text-[11px] text-muted">{detail}</span>
              </div>
            </Card>
          )
        })}
      </div>

      <div className="grid lg:grid-cols-2 gap-3">
        <Card className="p-4">
          <SectionTitle title="Reminder preview" hint={`What ${business.ai_name} sends 24 hours before`} />
          <div className="rounded-2xl bg-sand p-3">
            <div className="mx-auto max-w-[320px] rounded-[22px] bg-[#0F2E27] p-2.5 shadow-lift">
              <div className="rounded-[16px] bg-[#F3F1EC] p-2.5">
                <div className="flex items-center gap-2 pb-2 border-b border-black/5">
                  <span className="h-6 w-6 rounded-full bg-brand text-white grid place-items-center text-[10px] font-bold">
                    {business.name.slice(0, 1)}
                  </span>
                  <p className="text-[11px] font-semibold">{business.name}</p>
                  <Smartphone size={12} className="ml-auto text-muted" />
                </div>
                <div className="pt-2.5 space-y-2">
                  <div className="rounded-xl rounded-tl-sm bg-white px-2.5 py-2 text-[11px] leading-relaxed shadow-sm">
                    Hi Wanjiku, reminder: Teeth whitening at {business.name} tomorrow 10:00am. Deposit{' '}
                    {money(3000, business.currency)} is held. Reply C to confirm or R to reschedule.
                  </div>
                  <div className="rounded-xl rounded-tr-sm bg-brand text-white px-2.5 py-2 text-[11px] ml-8">
                    C
                  </div>
                  <div className="rounded-xl rounded-tl-sm bg-white px-2.5 py-2 text-[11px] leading-relaxed shadow-sm">
                    Confirmed — see you at {business.address}. Reply R if you need to move it.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <SectionTitle title="Cancellation & no-show rules" hint="Applied automatically to every booking" />
          <div className="space-y-2.5">
            {[
              {
                icon: CalendarClock,
                title: 'Free cancellation',
                body: `Up to ${business.cancel_window_hours} hours before the appointment, the deposit is refunded in full.`,
              },
              {
                icon: ShieldAlert,
                title: 'Late cancellation',
                body: `Inside ${business.cancel_window_hours} hours the deposit is retained. Staff can override with one tap.`,
              },
              {
                icon: UserCheck,
                title: 'Reschedule limit',
                body: `${business.reschedule_limit} free moves per booking, then a new deposit is required.`,
              },
              {
                icon: ReceiptText,
                title: 'No-show fee',
                body: `${business.no_show_fee_pct}% of the held deposit is collected and a 20% rebooking offer is sent.`,
              },
            ].map((rule) => (
              <div key={rule.title} className="flex gap-2.5 rounded-xl border border-line p-2.5">
                <span className="h-7 w-7 rounded-lg bg-sand grid place-items-center shrink-0 text-brand">
                  <rule.icon size={13} />
                </span>
                <div>
                  <p className="text-[12.5px] font-semibold">{rule.title}</p>
                  <p className="text-[11.5px] text-muted leading-snug">{rule.body}</p>
                </div>
              </div>
            ))}
          </div>
          <Link to="/settings" className="btn-outline w-full mt-3 !text-xs">
            Edit policies in settings
          </Link>
        </Card>
      </div>
    </div>
  )
}
