import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MessageSquare, PhoneMissed, RefreshCw, TimerReset, ArrowRight, Sparkles } from 'lucide-react'
import { api } from '../api'
import { Modal, Spinner, useToast } from './ui'
import { useApp } from '../App'

const PRESETS = [
  'Hi, how much is a first visit?',
  'Do you have anything this Saturday morning?',
  'I need to move my appointment to next week',
  'Can I come in today? It is urgent',
]

export function DemoStudio({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { slug, bump } = useApp()
  const { push } = useToast()
  const navigate = useNavigate()
  const [busy, setBusy] = useState<string | null>(null)
  const [channel, setChannel] = useState<'sms' | 'whatsapp'>('sms')
  const [text, setText] = useState(PRESETS[0])

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key)
    try {
      await fn()
      bump()
    } catch (e) {
      push({ title: 'Demo action failed', detail: (e as Error).message, tone: 'error' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Demo studio"
      subtitle="Trigger the flows a real front desk sees, without waiting for a customer."
      wide
    >
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="card p-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-clay">
            <PhoneMissed size={16} />
            <p className="text-sm font-semibold text-ink">Missed call at 8:42pm</p>
          </div>
          <p className="text-xs text-muted leading-relaxed">
            A call goes unanswered. Sema texts the caller back in 15 seconds, qualifies them and books a slot.
          </p>
          <button
            className="btn-dark mt-auto !text-xs"
            disabled={busy === 'missed'}
            onClick={() =>
              run('missed', async () => {
                const res = await api.post<{ conversation_id: string }>('/demo/missed-call', { business: slug })
                push({ title: 'Missed call recovered', detail: 'Text-back sent, lead qualified.' })
                onClose()
                navigate(`/inbox?c=${res.conversation_id}`)
              })
            }
          >
            {busy === 'missed' ? <Spinner /> : <ArrowRight size={14} />} Recover a missed call
          </button>
        </div>

        <div className="card p-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-brand">
            <MessageSquare size={16} />
            <p className="text-sm font-semibold text-ink">Inbound message</p>
          </div>
          <div className="flex gap-1.5">
            {(['sms', 'whatsapp'] as const).map((c) => (
              <button
                key={c}
                onClick={() => setChannel(c)}
                className={`chip ${channel === c ? 'bg-brand text-white' : 'bg-sand text-muted'}`}
              >
                {c === 'sms' ? 'SMS' : 'WhatsApp'}
              </button>
            ))}
          </div>
          <select className="input !py-1.5 !text-xs" value={text} onChange={(e) => setText(e.target.value)}>
            {PRESETS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <button
            className="btn-primary mt-auto !text-xs"
            disabled={busy === 'inbound'}
            onClick={() =>
              run('inbound', async () => {
                const res = await api.post<{ conversation_id: string }>('/demo/inbound', {
                  business: slug,
                  text,
                  channel,
                })
                push({ title: 'Customer messaged', detail: 'Sema replied instantly.' })
                onClose()
                navigate(`/inbox?c=${res.conversation_id}`)
              })
            }
          >
            {busy === 'inbound' ? <Spinner /> : <ArrowRight size={14} />} Send inbound message
          </button>
        </div>

        <div className="card p-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-violet-600">
            <TimerReset size={16} />
            <p className="text-sm font-semibold text-ink">Run due reminders</p>
          </div>
          <p className="text-xs text-muted leading-relaxed">
            Fires every reminder that is due right now — 24h confirmations, 2h travel nudges and review requests.
          </p>
          <button
            className="btn-outline mt-auto !text-xs"
            disabled={busy === 'rem'}
            onClick={() =>
              run('rem', async () => {
                const res = await api.post<{ sent: number }>('/demo/reminders/run', { business: slug })
                push({
                  title: res.sent ? `${res.sent} reminders sent` : 'Nothing due yet',
                  detail: res.sent ? 'Check the inbox to see them.' : 'Reminders fire on their own schedule.',
                  tone: 'info',
                })
              })
            }
          >
            {busy === 'rem' ? <Spinner /> : <Sparkles size={14} />} Send due reminders
          </button>
        </div>

        <div className="card p-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-muted">
            <RefreshCw size={16} />
            <p className="text-sm font-semibold text-ink">Reset demo data</p>
          </div>
          <p className="text-xs text-muted leading-relaxed">
            Restores the seeded clinic, salon, workshop and contractor workspaces to their starting state.
          </p>
          <button
            className="btn-ghost mt-auto !text-xs"
            disabled={busy === 'reset'}
            onClick={() =>
              run('reset', async () => {
                await api.post('/demo/reset')
                push({ title: 'Demo data restored' })
                onClose()
                window.location.reload()
              })
            }
          >
            {busy === 'reset' ? <Spinner /> : <RefreshCw size={14} />} Reset everything
          </button>
        </div>
      </div>
    </Modal>
  )
}
