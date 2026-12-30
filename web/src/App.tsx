import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  BadgeCheck,
  BellRing,
  CalendarDays,
  ChevronDown,
  CircleDollarSign,
  ExternalLink,
  Inbox,
  LayoutDashboard,
  PhoneCall,
  Play,
  Settings as SettingsIcon,
  Smartphone,
  Building2,
  Sparkles,
  Workflow,
  Zap,
} from 'lucide-react'
import { api, type Bootstrap, type Business } from './api'
import { Badge, Modal, ToastProvider, useToast } from './components/ui'
import Dashboard from './pages/Dashboard'
import InboxPage from './pages/Inbox'
import CallsPage from './pages/Calls'
import CalendarPage from './pages/Calendar'
import PaymentsPage from './pages/Payments'
import AutomationsPage from './pages/Automations'
import SettingsPage from './pages/Settings'
import AdminPage from './pages/Admin'
import PublicBooking from './pages/PublicBooking'
import { DemoStudio } from './components/DemoStudio'

type AppState = {
  business: Business
  businesses: Bootstrap['businesses']
  slug: string
  setSlug: (slug: string) => void
  reload: () => Promise<void>
  tick: number
  bump: () => void
}

const AppCtx = createContext<AppState | null>(null)
export const useApp = () => {
  const ctx = useContext(AppCtx)
  if (!ctx) throw new Error('useApp outside provider')
  return ctx
}

const NAV = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/inbox', label: 'Inbox', icon: Inbox },
  { to: '/calls', label: 'Calls & quotes', icon: PhoneCall },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/payments', label: 'Deposits', icon: CircleDollarSign },
  { to: '/automations', label: 'Automations', icon: Workflow },
  { to: '/settings', label: 'Settings', icon: SettingsIcon },
]

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-9 w-9 rounded-xl bg-mint/15 border border-white/10 grid place-items-center">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <path d="M4 12a8 8 0 1 1 8 8H8l-4 3v-5.2A7.9 7.9 0 0 1 4 12Z" stroke="#8FE3C8" strokeWidth="1.7" strokeLinejoin="round" />
          <circle cx="9.4" cy="12" r="1.15" fill="#8FE3C8" />
          <circle cx="12.6" cy="12" r="1.15" fill="#8FE3C8" />
          <circle cx="15.8" cy="12" r="1.15" fill="#8FE3C8" />
        </svg>
      </div>
      {!compact && (
        <div>
          <p className="font-display text-[19px] leading-none text-white">Sema</p>
          <p className="text-[10px] tracking-[0.14em] uppercase text-mint/50 mt-1">AI receptionist</p>
        </div>
      )}
    </div>
  )
}

function BusinessSwitcher() {
  const { business, businesses, slug, setSlug } = useApp()
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-2.5 rounded-xl bg-white/[0.08] hover:bg-white/10 border border-white/10 px-2.5 py-2 text-left transition"
      >
        <span
          className="h-7 w-7 rounded-lg grid place-items-center text-[11px] font-bold text-white"
          style={{ background: business.accent }}
        >
          {business.name.slice(0, 1)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold text-white truncate">{business.name}</span>
          <span className="block text-[10px] uppercase tracking-wider text-mint/50">{business.type}</span>
        </span>
        <ChevronDown size={14} className="text-mint/50" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className="absolute z-30 mt-2 w-full rounded-xl bg-white shadow-lift border border-line overflow-hidden animate-pop">
            <p className="px-3 pt-2.5 pb-1 text-[10px] uppercase tracking-wider text-muted font-semibold">Demo workspaces</p>
            {businesses.map((b) => (
              <button
                key={b.slug}
                onClick={() => {
                  setSlug(b.slug)
                  setOpen(false)
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-sand ${
                  b.slug === slug ? 'bg-sand' : ''
                }`}
              >
                <span
                  className="h-6 w-6 rounded-md grid place-items-center text-[10px] font-bold text-white shrink-0"
                  style={{ background: b.accent }}
                >
                  {b.name.slice(0, 1)}
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium text-ink truncate">{b.name}</span>
                  <span className="block text-[10px] uppercase tracking-wide text-muted">{b.type}</span>
                </span>
                {b.slug === slug && <BadgeCheck size={14} className="ml-auto text-brand" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function Sidebar({ onDemo }: { onDemo: () => void }) {
  const { business } = useApp()
  return (
    <aside className="hidden lg:flex w-[248px] shrink-0 flex-col bg-forest text-white h-screen sticky top-0">
      <div className="px-4 pt-5 pb-4">
        <Logo />
      </div>
      <div className="px-3">
        <BusinessSwitcher />
      </div>
      <nav className="px-3 mt-5 flex-1 space-y-1 overflow-y-auto">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
          >
            <item.icon size={17} strokeWidth={1.9} />
            <span className="flex-1">{item.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="px-3 pb-3 space-y-1">
        <button onClick={onDemo} className="w-full sidebar-link !text-mint/80 hover:!text-white">
          <Sparkles size={17} strokeWidth={1.9} />
          <span className="flex-1 text-left">Demo studio</span>
          <span className="chip bg-clay/20 text-clay-100 !text-[10px] text-orange-200">live</span>
        </button>
        <NavLink to="/admin" className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
          <Building2 size={17} strokeWidth={1.9} />
          <span className="flex-1 text-left">Platform console</span>
        </NavLink>
        <a href={`/book/${business.slug}`} target="_blank" rel="noreferrer" className="sidebar-link !text-mint/70">
          <ExternalLink size={17} strokeWidth={1.9} />
          <span className="flex-1 text-left">Booking page</span>
        </a>
        <a href="/download/sema.apk" className="sidebar-link !text-mint/70">
          <Smartphone size={17} strokeWidth={1.9} />
          <span className="flex-1 text-left">Get the app</span>
        </a>
      </div>
      <div className="mx-3 mb-4 rounded-xl bg-white/[0.08] border border-white/10 p-3">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-400 live-dot" />
          <p className="text-[11px] font-semibold text-white">{business.ai_name} is answering</p>
        </div>
        <p className="text-[11px] text-mint/60 mt-1 leading-snug">
          {business.voice_number} · 24/7 SMS, WhatsApp & missed calls
        </p>
      </div>
    </aside>
  )
}

function MobileNav({ onDemo }: { onDemo: () => void }) {
  const items = [
    { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
    { to: '/inbox', label: 'Inbox', icon: Inbox },
    { to: '/calendar', label: 'Calendar', icon: CalendarDays },
    { to: '/payments', label: 'Deposits', icon: CircleDollarSign },
    { to: '/settings', label: 'Settings', icon: SettingsIcon },
  ]
  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-line pb-[env(safe-area-inset-bottom)]">
      <div className="grid grid-cols-5">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium ${
                isActive ? 'text-brand' : 'text-muted'
              }`
            }
          >
            <item.icon size={19} strokeWidth={1.9} />
            {item.label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

function TopBar({ onDemo }: { onDemo: () => void }) {
  const { business, businesses, slug, setSlug } = useApp()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [showInstall, setShowInstall] = useState(false)
  return (
    <header className="lg:hidden sticky top-0 z-30 bg-forest text-white px-4 py-3">
      <div className="flex items-center gap-3">
        <Logo compact />
        <div className="relative min-w-0 flex-1">
          <button onClick={() => setOpen((v) => !v)} className="flex items-center gap-1.5 min-w-0">
            <span
              className="h-5 w-5 rounded-md grid place-items-center text-[9px] font-bold text-white shrink-0"
              style={{ background: business.accent }}
            >
              {business.name.slice(0, 1)}
            </span>
            <span className="text-sm font-semibold truncate">{business.name}</span>
            <ChevronDown size={13} className="text-mint/60 shrink-0" />
          </button>
          {open && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
              <div className="absolute z-30 mt-2 w-64 rounded-xl bg-white text-ink shadow-lift border border-line overflow-hidden">
                {businesses.map((b) => (
                  <button
                    key={b.slug}
                    onClick={() => {
                      setSlug(b.slug)
                      setOpen(false)
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-sand"
                  >
                    <span
                      className="h-6 w-6 rounded-md grid place-items-center text-[10px] font-bold text-white shrink-0"
                      style={{ background: b.accent }}
                    >
                      {b.name.slice(0, 1)}
                    </span>
                    <span className="text-sm">{b.name}</span>
                    {b.slug === slug && <BadgeCheck size={14} className="ml-auto text-brand" />}
                  </button>
                ))}
                <button
                  onClick={() => {
                    setOpen(false)
                    setShowInstall(true)
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-left border-t border-line text-sm"
                >
                  <Smartphone size={15} /> Get the Android app
                </button>
                <button
                  onClick={() => {
                    setOpen(false)
                    navigate('/admin')
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2.5 text-left border-t border-line text-sm"
                >
                  <Building2 size={15} /> Platform console
                </button>
              </div>
            </>
          )}
        </div>
        <button onClick={onDemo} className="rounded-lg bg-white/10 p-2" aria-label="Demo studio">
          <Sparkles size={17} />
        </button>
      </div>
      <Modal open={showInstall} onClose={() => setShowInstall(false)} title="Install Sema" subtitle="Works offline, feels native.">
        <div className="space-y-3 text-sm text-ink/80">
          <p>
            <strong>Android:</strong>{' '}
            <a className="text-brand underline" href="/download/sema.apk">
              download the APK
            </a>{' '}
            (or add to home screen from your browser menu).
          </p>
          <p>
            <strong>iPhone:</strong> open in Safari → Share → “Add to Home Screen”.
          </p>
        </div>
      </Modal>
    </header>
  )
}

function Shell() {
  const [demoOpen, setDemoOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  return (
    <div className="min-h-screen flex bg-sand">
      <Sidebar onDemo={() => setDemoOpen(true)} />
      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar onDemo={() => setDemoOpen(true)} />
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-8 max-w-[1400px] w-full mx-auto">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/inbox" element={<InboxPage />} />
            <Route path="/calls" element={<CallsPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/payments" element={<PaymentsPage />} />
            <Route path="/automations" element={<AutomationsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<NotFound onHome={() => navigate('/')} />} />
          </Routes>
        </main>
      </div>
      <MobileNav onDemo={() => setDemoOpen(true)} />
      <DemoStudio open={demoOpen} onClose={() => setDemoOpen(false)} />
    </div>
  )
}

function NotFound({ onHome }: { onHome: () => void }) {
  return (
    <div className="py-24 text-center">
      <p className="font-display text-2xl">Page not found</p>
      <button onClick={onHome} className="btn-primary mt-4">
        Back to overview
      </button>
    </div>
  )
}

export default function App() {
  const [data, setData] = useState<Bootstrap | null>(null)
  const [slug, setSlugState] = useState(() => localStorage.getItem('sema.business') || 'lakeview-dental')
  const [tick, setTick] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const res = await api.get<Bootstrap>(`/bootstrap?business=${slug}`)
      setData(res)
      setError(null)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [slug])

  useEffect(() => {
    void load()
  }, [load])

  const setSlug = (next: string) => {
    localStorage.setItem('sema.business', next)
    setSlugState(next)
  }

  const bump = useCallback(() => setTick((t) => t + 1), [])

  const ctx = useMemo<AppState | null>(
    () =>
      data
        ? { business: data.business, businesses: data.businesses, slug, setSlug, reload: load, tick, bump }
        : null,
    [data, slug, tick, load, bump],
  )

  if (error) {
    return (
      <div className="min-h-screen grid place-items-center p-6">
        <div className="card p-6 max-w-sm text-center">
          <p className="font-display text-xl">Can't reach the server</p>
          <p className="text-sm text-muted mt-2">{error}</p>
          <button className="btn-primary mt-4" onClick={() => void load()}>
            Try again
          </button>
        </div>
      </div>
    )
  }

  if (!ctx) {
    return (
      <div className="min-h-screen grid place-items-center">
        <div className="flex items-center gap-2 text-muted text-sm">
          <BellRing size={16} className="animate-pulse" /> Waking up the front desk…
        </div>
      </div>
    )
  }

  return (
    <ToastProvider>
      <AppCtx.Provider value={ctx}>
        <BrowserRouter>
          <Routes>
            <Route path="/book/:slug" element={<PublicBooking />} />
            <Route path="*" element={<Shell />} />
          </Routes>
        </BrowserRouter>
      </AppCtx.Provider>
    </ToastProvider>
  )
}
