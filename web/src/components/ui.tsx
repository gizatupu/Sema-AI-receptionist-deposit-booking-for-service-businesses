import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, Check, Loader2, X } from 'lucide-react'
import { avatarTint, initials } from '../lib'

export function Card({ className = '', children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`card ${className}`} {...rest}>
      {children}
    </div>
  )
}

export function SectionTitle({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 mb-3">
      <div>
        <h2 className="font-display text-lg text-ink leading-tight">{title}</h2>
        {hint && <p className="text-xs text-muted mt-0.5">{hint}</p>}
      </div>
      {action}
    </div>
  )
}

export function Avatar({ name, size = 36, className = '' }: { name: string; size?: number; className?: string }) {
  return (
    <div
      className={`shrink-0 rounded-full grid place-items-center font-semibold text-white ${className}`}
      style={{ width: size, height: size, background: avatarTint(name), fontSize: size * 0.36 }}
    >
      {initials(name) || '?'}
    </div>
  )
}

export function Badge({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`chip ${className}`}>{children}</span>
}

export function Toggle({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 rounded-full transition-colors duration-200 ${
        checked ? 'bg-brand' : 'bg-line'
      } ${disabled ? 'opacity-50' : ''}`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all duration-200 ${
          checked ? 'left-[22px]' : 'left-0.5'
        }`}
      />
    </button>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-muted mt-1">{hint}</span>}
    </label>
  )
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide,
}: {
  open: boolean
  onClose: () => void
  title?: string
  subtitle?: string
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    if (open) document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-6">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={`relative w-full ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'} bg-card rounded-t-3xl sm:rounded-3xl shadow-lift
          max-h-[92vh] overflow-hidden flex flex-col animate-pop`}
      >
        {(title || subtitle) && (
          <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 border-b border-line">
            <div>
              {title && <h3 className="font-display text-xl leading-tight">{title}</h3>}
              {subtitle && <p className="text-sm text-muted mt-1">{subtitle}</p>}
            </div>
            <button onClick={onClose} className="btn-ghost !p-2 rounded-full" aria-label="Close">
              <X size={18} />
            </button>
          </div>
        )}
        <div className="px-5 py-4 overflow-y-auto">{children}</div>
        {footer && <div className="px-5 py-4 border-t border-line bg-sand/60">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

export function Drawer({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    if (open) document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative w-full sm:max-w-md h-full bg-card shadow-lift overflow-y-auto animate-in">
        {children}
      </div>
    </div>,
    document.body,
  )
}

type Toast = { id: number; title: string; detail?: string; tone?: 'ok' | 'error' | 'info' }
const ToastCtx = createContext<{ push: (t: Omit<Toast, 'id'>) => void }>({ push: () => {} })

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const push = useCallback((t: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random()
    setItems((prev) => [...prev, { ...t, id }])
    setTimeout(() => setItems((prev) => prev.filter((i) => i.id !== id)), 4200)
  }, [])
  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="fixed z-[60] bottom-20 sm:bottom-6 right-4 left-4 sm:left-auto sm:w-96 flex flex-col gap-2 pointer-events-none">
        {items.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto card px-4 py-3 flex items-start gap-3 animate-in shadow-lift"
          >
            <span
              className={`mt-0.5 h-6 w-6 rounded-full grid place-items-center shrink-0 ${
                t.tone === 'error' ? 'bg-rose-100 text-rose-600' : t.tone === 'info' ? 'bg-sky-100 text-sky-600' : 'bg-mint text-brand-dark'
              }`}
            >
              {t.tone === 'error' ? <AlertCircle size={14} /> : <Check size={14} />}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink leading-snug">{t.title}</p>
              {t.detail && <p className="text-xs text-muted mt-0.5 leading-snug">{t.detail}</p>}
            </div>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

export const useToast = () => useContext(ToastCtx)

export function Spinner({ size = 16, className = '' }: { size?: number; className?: string }) {
  return <Loader2 size={size} className={`animate-spin ${className}`} />
}

export function EmptyState({ icon, title, hint, action }: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="py-14 px-6 text-center flex flex-col items-center gap-2">
      {icon && <div className="h-11 w-11 rounded-2xl bg-sand grid place-items-center text-muted">{icon}</div>}
      <p className="font-medium text-ink">{title}</p>
      {hint && <p className="text-sm text-muted max-w-xs">{hint}</p>}
      {action}
    </div>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="inline-flex rounded-xl bg-sand border border-line p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`px-3 py-1.5 text-xs font-semibold rounded-[10px] transition ${
            value === o.value ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Sparkline({ data, color = '#0E7C66', height = 44 }: { data: number[]; color?: string; height?: number }) {
  const max = Math.max(...data, 1)
  const min = Math.min(...data, 0)
  const span = Math.max(1, max - min)
  const points = data
    .map((v, i) => {
      const x = (i / Math.max(1, data.length - 1)) * 100
      const y = height - ((v - min) / span) * (height - 6) - 3
      return `${x},${y}`
    })
    .join(' ')
  const area = `0,${height} ${points} 100,${height}`
  return (
    <svg viewBox={`0 0 100 ${height}`} preserveAspectRatio="none" className="w-full" style={{ height }}>
      <polygon points={area} fill={color} opacity={0.1} />
      <polyline points={points} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

export function StatCard({
  label,
  value,
  sub,
  trend,
  icon,
  spark,
  tone = 'brand',
}: {
  label: string
  value: string
  sub?: string
  trend?: string
  icon?: ReactNode
  spark?: number[]
  tone?: 'brand' | 'clay' | 'violet' | 'sky'
}) {
  const tones: Record<string, string> = {
    brand: 'bg-mint text-brand-dark',
    clay: 'bg-claysoft text-clay',
    violet: 'bg-violet-100 text-violet-700',
    sky: 'bg-sky-100 text-sky-700',
  }
  const line: Record<string, string> = { brand: '#0E7C66', clay: '#E1663B', violet: '#7C3AED', sky: '#0369A1' }
  return (
    <div className="card p-4 flex flex-col gap-3 overflow-hidden">
      <div className="flex items-center justify-between gap-2">
        <span className="stat-label">{label}</span>
        {icon && <span className={`h-7 w-7 rounded-lg grid place-items-center ${tones[tone]}`}>{icon}</span>}
      </div>
      <div className="flex items-end justify-between gap-2">
        <div>
          <p className="font-display text-[21px] sm:text-[26px] leading-none text-ink whitespace-nowrap">{value}</p>
          {sub && <p className="text-[11px] text-muted mt-1.5">{sub}</p>}
        </div>
        {trend && <span className="text-[11px] font-semibold text-brand-dark bg-mint rounded-full px-2 py-0.5">{trend}</span>}
      </div>
      {spark && <Sparkline data={spark} color={line[tone]} height={34} />}
    </div>
  )
}
