import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Users } from 'lucide-react'
import { api, type Appointment } from '../api'
import { useApp } from '../App'
import { AppointmentDrawer } from '../components/AppointmentDrawer'
import { BookingModal } from '../components/BookingModal'
import { Avatar, Badge, Card, Segmented, Spinner } from '../components/ui'
import { addDays, dayKey, fmtLongDay, fmtTime, hourOf, minuteOf, money, startOfWeek, statusMeta, weekdayShort, dayNum } from '../lib'

const HOUR_PX = 62

export default function CalendarPage() {
  const { business, tick, bump } = useApp()
  const [view, setView] = useState<'week' | 'day'>('week')
  const [anchor, setAnchor] = useState(() => new Date())
  const [appointments, setAppointments] = useState<Appointment[] | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [booking, setBooking] = useState(false)
  const [staffFilter, setStaffFilter] = useState('')

  const weekStart = useMemo(() => startOfWeek(anchor), [anchor])
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart])
  const rangeStart = view === 'week' ? weekStart : anchor
  const rangeEnd = view === 'week' ? addDays(weekStart, 7) : addDays(anchor, 1)

  useEffect(() => {
    let cancelled = false
    api
      .get<Appointment[]>(
        `/appointments?business=${business.slug}&start=${dayKey(rangeStart)}T00:00&end=${dayKey(rangeEnd)}T00:00`,
      )
      .then((res) => !cancelled && setAppointments(res))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [business.slug, tick, dayKey(rangeStart), dayKey(rangeEnd)])

  const visible = useMemo(
    () => (appointments || []).filter((a) => !staffFilter || a.staff_id === staffFilter),
    [appointments, staffFilter],
  )

  const open = business.open_hours?.start ?? 8
  const close = business.open_hours?.end ?? 18
  const hours = Array.from({ length: Math.max(1, close - open) }, (_, i) => open + i)

  const blocksFor = (day: Date) =>
    visible
      .filter((a) => a.start_at.slice(0, 10) === dayKey(day))
      .sort((a, b) => a.start_at.localeCompare(b.start_at))

  const layout = (list: Appointment[]) => {
    const lanes: Appointment[][] = []
    const placed = list.map((a) => {
      const start = hourOf(a.start_at) * 60 + minuteOf(a.start_at)
      const end = start + a.duration_min
      let lane = lanes.findIndex((l) =>
        l.every((b) => {
          const bs = hourOf(b.start_at) * 60 + minuteOf(b.start_at)
          return end <= bs || start >= bs + b.duration_min
        }),
      )
      if (lane === -1) {
        lanes.push([a])
        lane = lanes.length - 1
      } else {
        lanes[lane].push(a)
      }
      return { appt: a, lane, top: start, height: a.duration_min }
    })
    return { placed, lanes: Math.max(1, lanes.length) }
  }

  const shift = (dir: number) => setAnchor((d) => addDays(d, view === 'week' ? dir * 7 : dir))

  const title =
    view === 'week'
      ? `${weekStart.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – ${addDays(weekStart, 6).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
      : fmtLongDay(anchor)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] sm:text-3xl leading-tight">Calendar</h1>
          <p className="text-sm text-muted mt-1">
            Synced two-way with Google Calendar and Outlook · deposits attached to every slot.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={view}
            onChange={(v) => setView(v)}
            options={[
              { value: 'week', label: 'Week' },
              { value: 'day', label: 'Day' },
            ]}
          />
          <button className="btn-primary" onClick={() => setBooking(true)}>
            <Plus size={15} /> New booking
          </button>
        </div>
      </div>

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="flex items-center gap-1.5">
            <button className="btn-outline !p-2" onClick={() => shift(-1)}>
              <ChevronLeft size={16} />
            </button>
            <button className="btn-outline !p-2" onClick={() => shift(1)}>
              <ChevronRight size={16} />
            </button>
            <button className="btn-ghost !text-xs" onClick={() => setAnchor(new Date())}>
              Today
            </button>
            <p className="font-display text-base ml-1">{title}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Users size={13} className="absolute left-2.5 top-2.5 text-muted" />
              <select
                value={staffFilter}
                onChange={(e) => setStaffFilter(e.target.value)}
                className="input !py-1.5 !pl-8 !text-xs !w-auto"
              >
                <option value="">Everyone</option>
                {business.staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <a className="btn-outline btn-sm" href={`/api/calendar.ics?business=${business.slug}`}>
              <CalendarDays size={13} /> Sync
            </a>
          </div>
        </div>
      </Card>

      {!appointments ? (
        <Card className="py-24 grid place-items-center">
          <Spinner className="text-brand" size={20} />
        </Card>
      ) : (
        <>
          {/* Week grid (desktop) */}
          <Card className={`p-0 overflow-hidden hidden md:block ${view === 'day' ? 'md:block' : ''}`}>
            <div className="grid" style={{ gridTemplateColumns: `56px repeat(${view === 'week' ? 7 : 1}, minmax(0,1fr))` }}>
              <div className="border-b border-r border-line bg-sand/40" />
              {(view === 'week' ? days : [anchor]).map((d) => {
                const isToday = dayKey(d) === dayKey(new Date())
                const count = blocksFor(d).length
                return (
                  <div key={dayKey(d)} className={`border-b border-r border-line px-2 py-2 text-center ${isToday ? 'bg-mint/30' : 'bg-sand/20'}`}>
                    <p className="text-[10px] uppercase tracking-wider text-muted">{weekdayShort(d.toISOString())}</p>
                    <p className={`text-sm font-semibold ${isToday ? 'text-brand-dark' : 'text-ink'}`}>{dayNum(d.toISOString())}</p>
                    <p className="text-[9px] text-muted">{count} booked</p>
                  </div>
                )
              })}
            </div>

            <div className="relative flex">
              <div className="w-14 shrink-0 border-r border-line bg-sand/20">
                {hours.map((h) => (
                  <div key={h} style={{ height: HOUR_PX }} className="relative">
                    <span className="absolute -top-1.5 right-1.5 text-[10px] text-muted">
                      {((h + 11) % 12) + 1}
                      {h >= 12 ? 'pm' : 'am'}
                    </span>
                  </div>
                ))}
              </div>
              <div className={`flex-1 grid`} style={{ gridTemplateColumns: `repeat(${view === 'week' ? 7 : 1}, minmax(0,1fr))` }}>
                {(view === 'week' ? days : [anchor]).map((d) => {
                  const list = blocksFor(d)
                  const { placed, lanes } = layout(list)
                  return (
                    <div key={dayKey(d)} className="relative border-r border-line last:border-r-0">
                      {hours.map((h) => (
                        <div key={h} style={{ height: HOUR_PX }} className="border-b border-line/60" />
                      ))}
                      {placed.map(({ appt, lane, top, height }) => {
                        const y = ((top - open * 60) / 60) * HOUR_PX
                        const h = Math.max(26, (height / 60) * HOUR_PX - 3)
                        const width = 100 / lanes
                        return (
                          <button
                            key={appt.id}
                            onClick={() => setSelected(appt.id)}
                            className="absolute rounded-lg px-1.5 py-1 text-left overflow-hidden border shadow-sm hover:shadow-md transition group"
                            style={{
                              top: y + 1,
                              height: h,
                              left: `calc(${lane * width}% + 2px)`,
                              width: `calc(${width}% - 4px)`,
                              background: `${appt.color}14`,
                              borderColor: `${appt.color}55`,
                            }}
                          >
                            <p className="text-[10px] font-semibold leading-tight truncate" style={{ color: appt.color }}>
                              {fmtTime(appt.start_at)}
                            </p>
                            <p className="text-[11px] font-medium leading-tight truncate text-ink">{appt.customer_name}</p>
                            {h > 46 && (
                              <p className="text-[10px] text-muted leading-tight truncate">{appt.service_name}</p>
                            )}
                            {h > 64 && (
                              <span className={`chip mt-1 !text-[9px] ${statusMeta[appt.status]?.cls}`}>
                                {statusMeta[appt.status]?.label}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            </div>
          </Card>

          {/* Agenda (mobile) */}
          <div className="md:hidden space-y-3">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {days.map((d) => {
                const isActive = dayKey(d) === dayKey(anchor)
                return (
                  <button
                    key={dayKey(d)}
                    onClick={() => {
                      setAnchor(d)
                      setView('day')
                    }}
                    className={`shrink-0 rounded-xl border px-3 py-2 text-center ${
                      isActive ? 'border-brand bg-mint/40' : 'border-line bg-white'
                    }`}
                  >
                    <span className="block text-[10px] uppercase text-muted">{weekdayShort(d.toISOString())}</span>
                    <span className="block text-sm font-semibold">{dayNum(d.toISOString())}</span>
                  </button>
                )
              })}
            </div>
            <Card className="p-3">
              <p className="text-sm font-semibold mb-2">{fmtLongDay(anchor)}</p>
              <div className="divide-y divide-line">
                {blocksFor(anchor).map((a) => (
                  <button key={a.id} onClick={() => setSelected(a.id)} className="w-full flex items-center gap-2.5 py-2.5 text-left">
                    <div className="w-12 shrink-0">
                      <p className="text-xs font-semibold">{fmtTime(a.start_at)}</p>
                      <p className="text-[10px] text-muted">{a.duration_min}m</p>
                    </div>
                    <span className="h-8 w-1 rounded-full" style={{ background: a.color }} />
                    <Avatar name={a.customer_name} size={30} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium truncate">{a.customer_name}</p>
                      <p className="text-[11px] text-muted truncate">
                        {a.service_name} · {a.staff_name}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-semibold">{money(a.deposit_amount, business.currency)}</p>
                      <Badge className={statusMeta[a.status]?.cls}>{statusMeta[a.status]?.label}</Badge>
                    </div>
                  </button>
                ))}
                {blocksFor(anchor).length === 0 && (
                  <p className="text-xs text-muted py-6 text-center">No appointments — the assistant is still filling slots.</p>
                )}
              </div>
            </Card>
          </div>
        </>
      )}

      <AppointmentDrawer appointmentId={selected} onClose={() => setSelected(null)} onChanged={bump} />
      <BookingModal open={booking} onClose={() => setBooking(false)} onBooked={bump} />
    </div>
  )
}
