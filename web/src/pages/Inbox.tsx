import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Bot,
  Check,
  ChevronRight,
  MessageSquare,
  Play,
  Plus,
  Search,
  Send,
  Sparkles,
  User,
  Wallet,
} from 'lucide-react'
import { api, type Appointment, type Conversation, type Message, type Payment } from '../api'
import { useApp } from '../App'
import { Avatar, Badge, Card, EmptyState, Segmented, Spinner, useToast } from '../components/ui'
import { StkModal } from '../components/StkModal'
import { channelMeta, fmtDay, fmtTime, money, relTime, statusMeta } from '../lib'

type Thread = {
  conversation: Conversation & { state: Record<string, unknown> }
  customer: { id: string; name: string; phone: string; tags: string[]; notes: string; visits: number; spend: number }
  messages: Message[]
  appointments: Appointment[]
}

const QUICK = [
  'Your slot is held — I have sent an M-PESA prompt for the deposit.',
  'Free cancellation up to 24 hours before. Want me to move you?',
  'We are on the 3rd floor of Lakeview Plaza, with free parking.',
  'A human will call you back within 15 minutes.',
]

export default function InboxPage() {
  const { business, tick, bump } = useApp()
  const { push } = useToast()
  const [params, setParams] = useSearchParams()
  const [list, setList] = useState<Conversation[]>([])
  const [thread, setThread] = useState<Thread | null>(null)
  const [filter, setFilter] = useState<'all' | 'unread' | 'sms' | 'whatsapp'>('all')
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState('')
  const [asCustomer, setAsCustomer] = useState(false)
  const [sending, setSending] = useState(false)
  const [typing, setTyping] = useState(false)
  const [payment, setPayment] = useState<Payment | null>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const activeId = params.get('c')

  useEffect(() => {
    let cancelled = false
    api
      .get<Conversation[]>(`/conversations?business=${business.slug}`)
      .then((res) => !cancelled && setList(res))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [business.slug, tick])

  const loadThread = async (id: string) => {
    const res = await api.get<Thread>(`/conversations/${id}`)
    setThread(res)
  }

  useEffect(() => {
    if (activeId) void loadThread(activeId)
  }, [activeId, business.slug])

  useEffect(() => {
    if (!activeId) return
    const t = setInterval(() => void loadThread(activeId), 6000)
    return () => clearInterval(t)
  }, [activeId])

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth' })
  }, [thread?.messages.length, typing])

  const filtered = useMemo(
    () =>
      list.filter((c) => {
        if (filter === 'unread' && !c.unread) return false
        if (filter !== 'all' && filter !== 'unread' && c.channel !== filter) return false
        if (query && !`${c.customer_name} ${c.preview}`.toLowerCase().includes(query.toLowerCase())) return false
        return true
      }),
    [list, filter, query],
  )

  const send = async () => {
    if (!draft.trim() || !activeId) return
    setSending(true)
    const body = draft
    setDraft('')
    try {
      if (asCustomer) {
        setTyping(true)
        const res = await api.post<{ reply: string; payment?: Payment }>(`/conversations/${activeId}/simulate`, { text: body })
        setTyping(false)
        if (res.payment) setPayment(res.payment)
      } else {
        await api.post(`/conversations/${activeId}/messages`, { body })
      }
      await loadThread(activeId)
      bump()
    } catch (e) {
      push({ title: 'Message failed', detail: (e as Error).message, tone: 'error' })
    } finally {
      setSending(false)
      setTyping(false)
    }
  }

  const suggest = async () => {
    if (!activeId) return
    const res = await api.post<{ draft: string }>(`/conversations/${activeId}/suggest`)
    setDraft(res.draft)
    setAsCustomer(false)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] sm:text-3xl leading-tight">Inbox</h1>
          <p className="text-sm text-muted mt-1">
            SMS, WhatsApp and web chats. {business.ai_name} answers first, you step in when it matters.
          </p>
        </div>
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All' },
            { value: 'unread', label: `Unread ${list.filter((c) => c.unread).length || ''}`.trim() },
            { value: 'sms', label: 'SMS' },
            { value: 'whatsapp', label: 'WhatsApp' },
          ]}
        />
      </div>

      <div className="grid lg:grid-cols-12 gap-3 items-start">
        <Card className={`lg:col-span-4 overflow-hidden ${activeId ? 'hidden lg:block' : ''}`}>
          <div className="p-2.5 border-b border-line">
            <div className="relative">
              <Search size={14} className="absolute left-3 top-2.5 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search conversations"
                className="input pl-9 !py-1.5 !text-xs"
              />
            </div>
          </div>
          <div className="divide-y divide-line max-h-[calc(100vh-260px)] overflow-y-auto">
            {filtered.map((c) => (
              <button
                key={c.id}
                onClick={() => setParams({ c: c.id })}
                className={`w-full flex items-start gap-2.5 px-3 py-3 text-left transition ${
                  activeId === c.id ? 'bg-mint/40' : 'hover:bg-sand/70'
                }`}
              >
                <div className="relative">
                  <Avatar name={c.customer_name} size={36} />
                  {c.channel === 'whatsapp' && (
                    <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-500 border-2 border-white" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="text-[13px] font-semibold text-ink truncate">{c.customer_name}</p>
                    <span className="ml-auto text-[10px] text-muted shrink-0">{relTime(c.last_message_at)}</span>
                  </div>
                  <p className="text-[11.5px] text-muted truncate mt-0.5">{c.preview}</p>
                  <div className="flex items-center gap-1 mt-1">
                    <Badge className={channelMeta[c.channel]?.cls}>{channelMeta[c.channel]?.label}</Badge>
                    {c.ai_handled ? (
                      <Badge className="bg-sand text-brand-dark">
                        <Bot size={10} /> AI
                      </Badge>
                    ) : (
                      <Badge className="bg-claysoft text-clay">
                        <User size={10} /> You
                      </Badge>
                    )}
                    {c.unread ? <span className="ml-auto h-2 w-2 rounded-full bg-clay" /> : null}
                  </div>
                </div>
              </button>
            ))}
            {filtered.length === 0 && <EmptyState icon={<MessageSquare size={18} />} title="No conversations" hint="Try another filter." />}
          </div>
        </Card>

        <Card className={`lg:col-span-8 overflow-hidden flex flex-col ${!activeId ? 'hidden lg:flex' : ''}`} style={{ height: 'calc(100vh - 210px)', minHeight: 520 }}>
          {!activeId ? (
            <div className="flex-1 grid place-items-center">
              <EmptyState
                icon={<MessageSquare size={18} />}
                title="Pick a conversation"
                hint="SMS, WhatsApp and web chats land here. The assistant replies first."
              />
            </div>
          ) : !thread ? (
            <div className="flex-1 grid place-items-center text-muted text-sm">
              <Spinner />
            </div>
          ) : (
            <>
              <div className="px-3 py-2.5 border-b border-line flex items-center gap-2.5 bg-white">
                <button className="lg:hidden btn-ghost !p-1.5" onClick={() => setParams({})}>
                  <ArrowLeft size={17} />
                </button>
                <Avatar name={thread.customer.name} size={34} />
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{thread.customer.name}</p>
                  <p className="text-[11px] text-muted truncate">
                    {thread.customer.phone} · {thread.customer.visits || 0} visits ·{' '}
                    {money(thread.customer.spend || 0, business.currency)} lifetime
                  </p>
                </div>
                <div className="ml-auto flex items-center gap-1.5">
                  <Badge className={channelMeta[thread.conversation.channel]?.cls}>
                    {channelMeta[thread.conversation.channel]?.label}
                  </Badge>
                  <Badge className={thread.conversation.ai_handled ? 'bg-mint text-brand-dark' : 'bg-claysoft text-clay'}>
                    {thread.conversation.ai_handled ? <><Bot size={10} /> AI handling</> : <><User size={10} /> Human</>}
                  </Badge>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-2.5 bg-sand/40">
                {thread.messages.map((m) => {
                  const inbound = m.direction === 'inbound'
                  const isPayment = m.meta?.action === 'stk_push' && m.meta?.payment_id
                  return (
                    <div key={m.id} className={`flex ${inbound ? 'justify-start' : 'justify-end'}`}>
                      <div className={`max-w-[85%] sm:max-w-[75%] space-y-1 ${inbound ? '' : 'items-end'}`}>
                        <div
                          className={`rounded-2xl px-3 py-2 text-[13px] leading-relaxed whitespace-pre-line shadow-sm ${
                            inbound
                              ? 'bg-white border border-line text-ink rounded-tl-md'
                              : 'bg-forest text-white rounded-tr-md'
                          }`}
                        >
                          {m.body}
                        </div>
                        {isPayment && (
                          <button
                            onClick={async () => {
                              const p = await api.get<Payment>(`/payments/${m.meta.payment_id}`)
                              setPayment(p)
                            }}
                            className="w-full rounded-xl border border-brand/30 bg-mint/40 px-3 py-2 flex items-center gap-2 text-left hover:bg-mint/60 transition"
                          >
                            <span className="h-7 w-7 rounded-lg bg-brand text-white grid place-items-center">
                              <Wallet size={13} />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-[11px] font-semibold text-brand-dark">M-PESA deposit request</span>
                              <span className="block text-[10px] text-muted">Tap to view the STK push</span>
                            </span>
                            <ChevronRight size={14} className="ml-auto text-brand" />
                          </button>
                        )}
                        <p className={`text-[10px] text-muted ${inbound ? '' : 'text-right'}`}>
                          {fmtTime(m.at)}
                          {!inbound && m.meta?.ai ? ' · sent by ' + business.ai_name : ''}
                          {!inbound && m.meta?.staff ? ' · you' : ''}
                        </p>
                      </div>
                    </div>
                  )
                })}
                {typing && (
                  <div className="flex justify-end">
                    <div className="bg-forest/90 text-white rounded-2xl rounded-tr-md px-3 py-2 text-[13px] typing">
                      <span>•</span> <span>•</span> <span>•</span>
                    </div>
                  </div>
                )}
                <div ref={bottom} />
              </div>

              {thread.appointments.length > 0 && (
                <div className="px-3 py-2 border-t border-line bg-white flex items-center gap-2 text-[11px] overflow-x-auto">
                  <span className="h-1.5 w-1.5 rounded-full bg-brand shrink-0" />
                  <span className="font-medium text-ink whitespace-nowrap">{thread.appointments[0].service_name}</span>
                  <span className="text-muted whitespace-nowrap">
                    {fmtDay(thread.appointments[0].start_at)} {fmtTime(thread.appointments[0].start_at)}
                  </span>
                  <Badge className={`ml-auto ${statusMeta[thread.appointments[0].status]?.cls}`}>
                    {statusMeta[thread.appointments[0].status]?.label}
                  </Badge>
                  <span className="font-semibold whitespace-nowrap">
                    {money(thread.appointments[0].deposit_amount, business.currency)}
                  </span>
                </div>
              )}

              <div className="border-t border-line bg-white p-2.5">
                <div className="flex gap-1.5 overflow-x-auto pb-1.5 no-scrollbar">
                  {QUICK.map((q) => (
                    <button
                      key={q}
                      onClick={() => {
                        setAsCustomer(false)
                        setDraft(q)
                      }}
                      className="shrink-0 rounded-full border border-line bg-sand/60 px-2.5 py-1 text-[11px] text-muted hover:border-brand/40 hover:text-ink transition max-w-[240px] truncate"
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-1 mb-1">
                      <button
                        onClick={() => setAsCustomer(false)}
                        className={`chip ${!asCustomer ? 'bg-brand text-white' : 'bg-sand text-muted'}`}
                      >
                        Reply as business
                      </button>
                      <button
                        onClick={() => setAsCustomer(true)}
                        className={`chip ${asCustomer ? 'bg-clay text-white' : 'bg-sand text-muted'}`}
                      >
                        <Play size={9} /> Simulate customer
                      </button>
                      <button onClick={() => void suggest()} className="chip bg-sand text-brand-dark ml-auto">
                        <Sparkles size={10} /> Draft with AI
                      </button>
                    </div>
                    <textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          void send()
                        }
                      }}
                      rows={1}
                      placeholder={asCustomer ? 'Type what the customer says…' : 'Type a reply…'}
                      className="input resize-none !py-2.5 min-h-[42px]"
                    />
                  </div>
                  <button className="btn-primary !h-[42px] !px-3.5" onClick={() => void send()} disabled={sending || !draft.trim()}>
                    {sending ? <Spinner size={15} /> : <Send size={15} />}
                  </button>
                </div>
              </div>
            </>
          )}
        </Card>
      </div>

      {payment && <StkModal payment={payment} onClose={() => setPayment(null)} onSettled={() => activeId && void loadThread(activeId)} />}
    </div>
  )
}
