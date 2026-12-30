import { useEffect, useMemo, useState } from 'react'
import {
  CalendarPlus,
  Clock,
  FileText,
  Mic,
  PhoneCall,
  Quote,
  Send,
  Sparkles,
  TrendingUp,
  Volume2,
} from 'lucide-react'
import { api, type Call } from '../api'
import { useApp } from '../App'
import { BookingModal } from '../components/BookingModal'
import { Avatar, Badge, Card, EmptyState, SectionTitle, Spinner, StatCard, useToast } from '../components/ui'
import { fmtDay, fmtTime, money, outcomeMeta, relTime } from '../lib'

export default function CallsPage() {
  const { business, tick } = useApp()
  const { push } = useToast()
  const [calls, setCalls] = useState<Call[] | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const [booking, setBooking] = useState(false)

  useEffect(() => {
    let cancelled = false
    api
      .get<Call[]>(`/calls?business=${business.slug}`)
      .then((res) => {
        if (cancelled) return
        setCalls(res)
        setActiveId((prev) => prev || res[0]?.id || null)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [business.slug, tick])

  const active = useMemo(() => calls?.find((c) => c.id === activeId) || null, [calls, activeId])

  const stats = useMemo(() => {
    const list = calls || []
    const booked = list.filter((c) => c.outcome === 'booked').length
    const quoted = list.filter((c) => c.outcome === 'quote_sent' || c.quote).length
    const talk = list.reduce((sum, c) => sum + (c.duration_s || 0), 0)
    return { total: list.length, booked, quoted, minutes: Math.round(talk / 60) }
  }, [calls])

  if (!calls) {
    return (
      <div className="py-24 grid place-items-center text-muted text-sm gap-2">
        <Spinner className="text-brand" size={20} />
        Loading call log…
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] sm:text-3xl leading-tight">Calls & quotes</h1>
          <p className="text-sm text-muted mt-1">
            Every answered call is transcribed, summarised and priced — nothing gets lost.
          </p>
        </div>
        <button className="btn-primary" onClick={() => setBooking(true)}>
          <CalendarPlus size={15} /> Book from a call
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard label="Calls handled" value={`${stats.total}`} sub="last 30 days" icon={<PhoneCall size={14} />} />
        <StatCard label="Booked on the call" value={`${stats.booked}`} sub="no callback needed" icon={<TrendingUp size={14} />} tone="sky" />
        <StatCard label="Quotes generated" value={`${stats.quoted}`} sub="itemised, sent instantly" icon={<FileText size={14} />} tone="violet" />
        <StatCard
          label="Talk time"
          value={`${stats.minutes}m`}
          sub={`avg ${Math.round((stats.minutes * 60) / Math.max(1, stats.total))}s per call`}
          icon={<Clock size={14} />}
          tone="clay"
        />
      </div>

      <div className="grid lg:grid-cols-12 gap-3 items-start">
        <Card className="lg:col-span-5 overflow-hidden">
          <div className="px-3.5 py-3 border-b border-line flex items-center justify-between">
            <p className="text-sm font-semibold">Call log</p>
            <Badge className="bg-sand text-muted">{calls.length} calls</Badge>
          </div>
          <div className="divide-y divide-line max-h-[calc(100vh-330px)] overflow-y-auto">
            {calls.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setActiveId(c.id)
                  if (window.innerWidth < 1024) {
                    setTimeout(() => document.getElementById('call-detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
                  }
                }}
                className={`w-full px-3.5 py-3 text-left transition ${activeId === c.id ? 'bg-mint/40' : 'hover:bg-sand/70'}`}
              >
                <div className="flex items-center gap-2.5">
                  <Avatar name={c.caller_name} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="text-[13px] font-semibold truncate">{c.caller_name}</p>
                      <span className="ml-auto text-[10px] text-muted shrink-0">{relTime(c.started_at)}</span>
                    </div>
                    <p className="text-[11px] text-muted truncate">{c.phone}</p>
                  </div>
                </div>
                <p className="text-[11.5px] text-ink/70 mt-1.5 line-clamp-2 leading-snug">{c.summary}</p>
                <div className="flex items-center gap-1.5 mt-1.5">
                  <Badge className={outcomeMeta[c.outcome]?.cls}>{outcomeMeta[c.outcome]?.label}</Badge>
                  <span className="text-[10px] text-muted">
                    {c.duration_s ? `${Math.floor(c.duration_s / 60)}m ${c.duration_s % 60}s` : 'missed'}
                  </span>
                  {c.quote && (
                    <span className="text-[10px] font-semibold text-brand ml-auto">{money(c.quote.total, business.currency)}</span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </Card>

        <div className="lg:col-span-7 space-y-3" id="call-detail">
          {!active ? (
            <Card>
              <EmptyState icon={<PhoneCall size={18} />} title="Select a call" hint="Transcripts and quotes appear here." />
            </Card>
          ) : (
            <>
              <Card className="p-4">
                <div className="flex items-start gap-3">
                  <Avatar name={active.caller_name} size={42} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-display text-lg leading-tight">{active.caller_name}</h2>
                      <Badge className={outcomeMeta[active.outcome]?.cls}>{outcomeMeta[active.outcome]?.label}</Badge>
                    </div>
                    <p className="text-xs text-muted mt-0.5">
                      {active.phone} · {fmtDay(active.started_at)} at {fmtTime(active.started_at)}
                      {active.duration_s
                        ? ` · ${Math.floor(active.duration_s / 60)}m ${active.duration_s % 60}s`
                        : ' · missed call'}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      className="btn-outline btn-sm"
                      onClick={() => push({ title: 'Playing recording', detail: 'Demo audio is not bundled in this build.', tone: 'info' })}
                    >
                      <Volume2 size={13} /> Play
                    </button>
                    <button className="btn-primary btn-sm" onClick={() => setBooking(true)}>
                      <CalendarPlus size={13} /> Book
                    </button>
                  </div>
                </div>

                <div className="mt-3 rounded-xl bg-sand border border-line p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted font-semibold flex items-center gap-1.5">
                    <Sparkles size={11} /> AI summary
                  </p>
                  <p className="text-[13px] text-ink/85 mt-1 leading-relaxed">{active.summary}</p>
                </div>
              </Card>

              <Card className="p-4">
                <SectionTitle title="Transcript" hint="Call-to-quote, captured automatically" />
                <div className="space-y-2.5 max-h-[320px] overflow-y-auto pr-1">
                  {active.transcript.map((line, i) => {
                    const isAI = line.speaker === 'AI'
                    const isSystem = line.speaker === 'System'
                    return (
                      <div key={i} className="flex gap-2">
                        <span
                          className={`mt-0.5 h-6 w-6 rounded-lg grid place-items-center text-[10px] font-bold shrink-0 ${
                            isAI ? 'bg-mint text-brand-dark' : isSystem ? 'bg-slate-100 text-slate-500' : 'bg-sand text-muted'
                          }`}
                        >
                          {isAI ? 'AI' : isSystem ? '!' : 'C'}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[10px] uppercase tracking-wider text-muted font-semibold">{line.speaker}</p>
                          <p className="text-[13px] text-ink/85 leading-relaxed">{line.text}</p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Card>

              {active.quote ? (
                <Card className="p-4">
                  <SectionTitle
                    title="Quote"
                    hint="Built from what the caller asked for"
                    action={
                      <Badge className="bg-mint text-brand-dark">
                        <Quote size={10} /> Auto-priced
                      </Badge>
                    }
                  />
                  <div className="divide-y divide-line">
                    {active.quote.items.map((item, i) => (
                      <div key={i} className="flex items-center justify-between py-2 text-sm">
                        <span className="text-ink/80">{item.name}</span>
                        <span className="font-medium">{money(item.amount, active.quote?.currency || business.currency)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-between pt-2.5 mt-1 border-t border-line">
                    <span className="text-xs text-muted">Total (incl. deposit)</span>
                    <span className="font-display text-xl">{money(active.quote.total, active.quote.currency)}</span>
                  </div>
                  <div className="flex gap-2 mt-3">
                    <button
                      className="btn-outline flex-1"
                      onClick={() =>
                        push({
                          title: 'Quote sent on WhatsApp',
                          detail: `${active.caller_name} · ${money(active.quote!.total, business.currency)}`,
                        })
                      }
                    >
                      <Send size={14} /> Send quote
                    </button>
                    <button className="btn-primary flex-1" onClick={() => setBooking(true)}>
                      <CalendarPlus size={14} /> Convert to booking
                    </button>
                  </div>
                </Card>
              ) : (
                <Card className="p-4 flex items-center gap-3">
                  <span className="h-9 w-9 rounded-xl bg-sand grid place-items-center text-muted">
                    <Mic size={16} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">No quote on this call</p>
                    <p className="text-[11px] text-muted">Information only — the caller wasn't ready to price anything.</p>
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      </div>

      <BookingModal
        open={booking}
        onClose={() => setBooking(false)}
        prefill={active ? { name: active.caller_name, phone: active.phone } : undefined}
      />
    </div>
  )
}
