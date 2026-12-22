import { useMemo } from 'react'
import { groupSessionsBy, type DayBlock, type DaySession } from '@core/history'
import { addDays, parseDayStart, studyDayRange, weekStartKey } from '@core/studyDay'
import type { Id } from '@core/types'
import { Divider, usePane } from '../../components/Split'
import { HBars, timeOrDash } from '../../components/overview'
import { Button } from '../../components/ui'
import { formatDate, formatDuration, formatTime, count as formatCount, t } from '../../i18n'
import { useNotebook } from '../../store/notebook'
import { useSettings } from '../../store/session'
import { SessionDetail, clock } from './SessionDetail'
import { dayName, monthWeeks } from './Logbook'

interface CalendarProps { blocks: DayBlock[]; today: string; anchor: string; day: string | null; onDay: (d: string | null) => void; open: Id | null; onOpen: (id: Id | null) => void; reload: () => Promise<void> }
const total = (ss: DayBlock[]): number => ss.reduce((n, b) => n + (b.focusSeconds ?? 0), 0)
const bySubject = (blocks: DayBlock[]): { key: number; label: string; color: string; seconds: number }[] => {
  const m = new Map<Id, { key: number; label: string; color: string; seconds: number }>()
  for (const b of blocks) { const r = m.get(b.itemId) ?? { key: b.itemId, label: b.itemName, color: b.itemColor, seconds: 0 }; r.seconds += b.focusSeconds ?? 0; m.set(b.itemId, r) }
  return [...m.values()].sort((a, b) => b.seconds - a.seconds)
}
const useSessions = (blocks: DayBlock[]): DaySession[] => useMemo(() => groupSessionsBy(blocks, 'day', () => undefined).flatMap((g) => g.sessions), [blocks])

function Side({ children }: { children: React.ReactNode }): React.JSX.Element {
  const width = usePane('history-side', 460)
  return <><Divider id="history-side" initial={460} min={340} max={760} side="end" /><aside className="hc-side" style={{ width }}>{children}</aside></>
}

function Period({ title, blocks, before, hint }: { title: string; blocks: DayBlock[]; before?: { label: string; seconds: number }; hint: string }): React.JSX.Element {
  const now = total(blocks), top = Math.max(now, before?.seconds ?? 0, 1)
  return (
    <div className="hc-period">
      <h2>{title}</h2>
      <p className="hc-total"><b>{timeOrDash(now)}</b><span>{formatCount(new Set(blocks.map((b) => b.sessionId)).size, 'session')}</span></p>
      {before && before.seconds > 0 && <div className="hc-before"><i style={{ width: `${(now / top) * 100}%` }} /><i data-past style={{ width: `${(before.seconds / top) * 100}%` }} /><span>{before.label}: {timeOrDash(before.seconds)}</span></div>}
      {!!blocks.length && <HBars rows={bySubject(blocks)} />}
      <p className="text-muted">{hint}</p>
    </div>
  )
}

/** Seven days with each session at its hour. */
export function WeekView({ blocks, today, anchor, open, onOpen, onDay, reload }: CalendarProps): React.JSX.Element {
  const { weekStartsOn, dayStart } = useSettings((s) => s.settings)
  const entries = useNotebook((s) => s.entries)
  const from = weekStartKey(anchor, weekStartsOn), days = Array.from({ length: 7 }, (_, i) => addDays(from, i))
  const week = useMemo(() => blocks.filter((b) => b.day >= from && b.day <= addDays(from, 6)), [blocks, from])
  const sessions = useSessions(week), selected = sessions.find((s) => s.id === open)
  const boundary = parseDayStart(dayStart), firstHour = studyDayRange(from, boundary).start.getHours()
  const hour = (day: string, iso: string): number => (Date.parse(iso) - studyDayRange(day, boundary).start.getTime()) / 3_600_000 + firstHour
  const spans = week.filter((b) => b.focusEndedAt).map((b) => ({ b, start: hour(b.day, b.focusStartedAt), end: hour(b.day, b.focusEndedAt!) }))
  const h0 = Math.floor(Math.min(9, ...spans.map((s) => s.start))), h1 = Math.ceil(Math.max(18, ...spans.map((s) => s.end))), hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i)
  const past = blocks.filter((b) => b.day >= addDays(from, -7) && b.day < from)
  const now = hour(today, new Date().toISOString())
  return (
    <div className="hc">
      <div className="hw">
        <div className="hw-head"><span />{days.map((d) => { const v = total(week.filter((b) => b.day === d)); return <button key={d} type="button" data-now={d === today || undefined} title={t('Open this day in the month')} onClick={() => onDay(d)}><b>{formatDate(d, { weekday: 'short', day: 'numeric' })}</b><small>{v ? timeOrDash(v) : ''}</small></button> })}</div>
        <div className="hw-grid" style={{ '--hours': hours.length } as React.CSSProperties}>
          <div className="hw-hours">{hours.map((h) => <span key={h}>{formatTime(new Date(2026, 0, 1, h % 24), { hour: '2-digit', minute: '2-digit' })}</span>)}</div>
          {days.map((d) => (
            <div key={d} className="hw-day" data-now={d === today || undefined}>
              {spans.filter((s) => s.b.day === d).map(({ b, start, end }) => {
                const n = entries.filter((e) => e.sessionId === b.sessionId).length, long = end - start
                return <button key={b.id} type="button" aria-pressed={open === b.sessionId} style={{ '--c': b.itemColor, top: `${((start - h0) / hours.length) * 100}%`, height: `max(0.5rem, calc(${(long / hours.length) * 100}% - 2px))` } as React.CSSProperties} title={`${b.itemName} · ${clock(b.focusStartedAt)} · ${formatDuration(b.focusSeconds ?? 0)}`} onClick={() => onOpen(open === b.sessionId ? null : b.sessionId)}>{long * 60 / hours.length > 1.5 && <><b dir="auto">{b.itemName}</b>{long >= 0.7 && n > 0 && <small>{t('Notes')}: {n}</small>}</>}</button>
              })}
              {d === today && now > h0 && now < h1 && <i className="hw-line" style={{ top: `${((now - h0) / hours.length) * 100}%` }} />}
            </div>
          ))}
        </div>
      </div>
      <Side>{selected ? <><Button size="sm" variant="ghost" className="self-start" onClick={() => onOpen(null)}>{t('Back to the week')}</Button><SessionDetail key={selected.id} session={selected} reload={reload} /></> : <Period title={from === weekStartKey(today, weekStartsOn) ? t('This week') : t('Week of {day}', { day: formatDate(from, { day: 'numeric', month: 'long' }) })} blocks={week} before={{ label: t('Week before'), seconds: total(past) }} hint={t('Pick a session to see how it ran and what you wrote.')} />}</Side>
    </div>
  )
}

/** The month at a glance, with one day open beside it. */
export function MonthView({ blocks, today, anchor, day, onDay, open, onOpen, reload }: CalendarProps): React.JSX.Element {
  const weekStartsOn = useSettings((s) => s.settings.weekStartsOn)
  const entries = useNotebook((s) => s.entries)
  const month = anchor.slice(0, 7), cells = monthWeeks(month, weekStartsOn)
  const inView = useMemo(() => blocks.filter((b) => b.day >= cells[0] && b.day <= cells[cells.length - 1]), [blocks, month, weekStartsOn]) // eslint-disable-line react-hooks/exhaustive-deps
  const perDay = useMemo(() => { const m = new Map<string, DayBlock[]>(); for (const b of inView) m.set(b.day, [...(m.get(b.day) ?? []), b]); return m }, [inView])
  const notes = useMemo(() => { const dayOf = new Map(inView.map((b) => [b.sessionId, b.day])), m = new Map<string, number>(); for (const e of entries) { const d = e.sessionId === null ? undefined : dayOf.get(e.sessionId); if (d) m.set(d, (m.get(d) ?? 0) + 1) } return m }, [inView, entries])
  const max = Math.max(1, ...[...perDay.values()].map(total)), monthBlocks = inView.filter((b) => b.day.startsWith(month))
  const chosen = day && day >= cells[0] && day <= cells[cells.length - 1] ? day : null
  const sessions = useSessions(inView).filter((s) => s.day === chosen).reverse()
  return (
    <div className="hc">
      <div className="hm">
        <div className="hm-head">{cells.slice(0, 7).map((d) => <span key={d}>{formatDate(d, { weekday: 'short' })}</span>)}</div>
        <div className="hm-grid" style={{ gridTemplateRows: `repeat(${cells.length / 7}, minmax(5.5rem, 1fr))` }}>
          {cells.map((d) => { const list = perDay.get(d) ?? [], sum = total(list), n = notes.get(d) ?? 0; return (
            <button key={d} type="button" data-out={!d.startsWith(month) || undefined} data-now={d === today || undefined} aria-pressed={chosen === d} aria-label={`${formatDate(d, { day: 'numeric', month: 'long' })}, ${timeOrDash(sum)}`} onClick={() => { onDay(chosen === d ? null : d); onOpen(null) }}>
              <span><b>{Number(d.slice(8))}</b>{sum > 0 && <small>{timeOrDash(sum)}</small>}</span>
              {n > 0 && <em>{t('Notes')}: {n}</em>}
              {sum > 0 && <u style={{ width: `${(sum / max) * 100}%` }}>{bySubject(list).map((s) => <i key={s.key} style={{ flex: s.seconds, background: s.color }} />)}</u>}
            </button>
          ) })}
        </div>
      </div>
      <Side>{chosen ? (
        <div className="hc-day">
          <header><h2>{dayName(chosen, today)}</h2><p>{sessions.length ? `${timeOrDash(total(perDay.get(chosen) ?? []))} · ${formatCount(sessions.length, 'session')}` : t('Nothing studied on this day.')}</p></header>
          {sessions.map((s) => { const on = open === s.id || sessions.length === 1; return (
            <article key={s.id} data-open={on || undefined}>
              <button type="button" aria-expanded={on} onClick={() => onOpen(on ? null : s.id)}><time>{clock(s.startedAt)}</time><span dir="auto">{[...new Map(s.parts.map((p) => [p.itemId, p])).values()].map((p) => <span key={p.itemId}><i style={{ background: p.itemColor }} />{p.itemName}</span>)}</span><b>{formatDuration(s.focusSeconds)}</b></button>
              {on && <SessionDetail session={s} reload={reload} named={false} />}
            </article>
          ) })}
        </div>
      ) : <Period title={formatDate(`${month}-01`, { month: 'long', year: 'numeric' })} blocks={monthBlocks} hint={t('Pick a day to read it.')} />}</Side>
    </div>
  )
}
