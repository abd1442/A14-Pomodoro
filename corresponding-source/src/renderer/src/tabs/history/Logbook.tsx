import { useEffect, useMemo, useRef, useState } from 'react'
import { blockWrittenText, groupSessionsBy, type DayBlock, type DaySession, type GroupBy } from '@core/history'
import { stageCrossings, type StageCrossing } from '@core/learning'
import { categoryPathLabel } from '@core/library'
import { addDays, parseDayStart, studyDayKey, weekStartKey } from '@core/studyDay'
import type { Id } from '@core/types'
import { Button } from '../../components/ui'
import { timeOrDash } from '../../components/overview'
import { formatDate, formatDuration, t } from '../../i18n'
import { useBlocks } from '../../store/blocks'
import { useLibrary } from '../../store/library'
import { useLogSchema } from '../../store/logSchema'
import type { NotebookEntry } from '@core/notebook'
import { useNotebook } from '../../store/notebook'
import { useSettings } from '../../store/session'
import { QualityMark, SessionDetail, clock, useQuality } from './SessionDetail'

export const dayName = (day: string, today: string): string => (day === today ? t('Today') : day === addDays(today, -1) ? t('Yesterday') : formatDate(day, { weekday: 'long', day: 'numeric', month: 'long', ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) }))
export const nextMonth = (month: string, by: number): string => { const [y, m] = month.split('-').map(Number); const n = y * 12 + m - 1 + by; return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}` }
/** Whole weeks covering a month, as study-day keys. */
export function monthWeeks(month: string, weekStartsOn: Parameters<typeof weekStartKey>[1]): string[] {
  const start = weekStartKey(`${month}-01`, weekStartsOn), last = addDays(`${nextMonth(month, 1)}-01`, -1)
  const days: string[] = []
  for (let d = start; d <= last || days.length % 7; d = addDays(d, 1)) days.push(d)
  return days
}

function MiniMonth({ days, today, onPick }: { days: Map<string, number>; today: string; onPick: (day: string) => void }): React.JSX.Element {
  const [month, setMonth] = useState(today.slice(0, 7))
  const weekStartsOn = useSettings((s) => s.settings.weekStartsOn)
  const cells = monthWeeks(month, weekStartsOn), max = Math.max(1, ...cells.map((d) => days.get(d) ?? 0))
  return (
    <div className="hl-mini">
      <header><button type="button" aria-label={t('Earlier')} onClick={() => setMonth(nextMonth(month, -1))}>‹</button><b>{formatDate(`${month}-01`, { month: 'long', year: 'numeric' })}</b><button type="button" aria-label={t('Later')} disabled={month >= today.slice(0, 7)} onClick={() => setMonth(nextMonth(month, 1))}>›</button></header>
      <div>{cells.slice(0, 7).map((d) => <small key={d}>{formatDate(d, { weekday: 'narrow' })}</small>)}{cells.map((d) => { const v = days.get(d) ?? 0; return <button key={d} type="button" disabled={!v} data-out={!d.startsWith(month) || undefined} data-now={d === today || undefined} style={v ? { '--h': 0.18 + (v / max) * 0.6 } as React.CSSProperties : undefined} title={`${formatDate(d, { day: 'numeric', month: 'long' })} · ${timeOrDash(v)}`} onClick={() => onPick(d)}>{Number(d.slice(8))}</button> })}</div>
    </div>
  )
}

/** One line per session, opened in place, with a month to jump by and subjects to narrow by. */
export function Logbook({ blocks, unranged, today, by, itemId, onItem, open, onOpen, reload, query }: {
  blocks: DayBlock[]; unranged: DayBlock[]; today: string; by: GroupBy; itemId: Id | null; onItem: (id: Id | null) => void; open: Id | null; onOpen: (id: Id | null) => void; reload: () => Promise<void>; query: string
}): React.JSX.Element {
  const { items, categories } = useLibrary()
  const schema = useLogSchema((s) => s.schema)
  const entries = useNotebook((s) => s.entries)
  const quality = useQuality()
  const milestones = useStageMilestones()
  const list = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(60)
  const [goal, setGoal] = useState<string | null>(open === null ? null : `history-session-${open}`)
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const groups = useMemo(() => groupSessionsBy(blocks, by, (id) => itemById.get(id)?.categoryId), [blocks, by, itemById])
  const ordered = useMemo(() => groups.flatMap((g) => g.sessions.map((s) => ({ g: g.key, id: s.id }))), [groups])
  // A session or day asked for from elsewhere is always inside what is drawn.
  const wanted = goal?.startsWith('history-day-') ? ordered.findIndex((o) => `history-day-${o.g}` === goal) : goal ? ordered.findIndex((o) => `history-session-${o.id}` === goal) : -1
  const count = Math.max(shown, wanted + 25)
  useEffect(() => {
    if (!goal || !ordered.length) return
    const timer = setTimeout(() => { const el = document.getElementById(goal); if (el) list.current?.scrollTo({ top: el.offsetTop - (goal.startsWith('history-day-') ? 0 : 56), behavior: 'smooth' }); setShown((n) => Math.max(n, count)); setGoal(null) }, 60)
    return () => clearTimeout(timer)
  }, [goal, ordered, count])
  const perDay = useMemo(() => { const m = new Map<string, number>(); for (const b of blocks) m.set(b.day, (m.get(b.day) ?? 0) + (b.focusSeconds ?? 0)); return m }, [blocks])
  const perItem = useMemo(() => { const m = new Map<Id, number>(); for (const b of unranged) m.set(b.itemId, (m.get(b.itemId) ?? 0) + (b.focusSeconds ?? 0)); return [...m].sort((a, b) => b[1] - a[1]) }, [unranged])
  const notes = useMemo(() => { const m = new Map<Id, NotebookEntry[]>(); for (const e of entries) if (e.sessionId !== null) { const own = m.get(e.sessionId); if (own) own.push(e); else m.set(e.sessionId, [e]) } return m }, [entries])
  const longest = Math.max(60, ...blocks.map((b) => b.focusSeconds ?? 0))
  const title = (key: string): string => (by === 'day' ? dayName(key, today) : by === 'subject' ? itemById.get(Number(key))?.name ?? t('Deleted subject') : key ? categoryPathLabel(categories, Number(key)) : t('No category'))
  const words = (s: DaySession): string => {
    const own = notes.get(s.id) ?? []
    const texts = [...own.filter((e) => e.source === 'recall').map((e) => e.text), ...s.parts.map((p) => blockWrittenText(p, schema)), ...own.map((e) => e.text)].filter((x) => x.trim())
    const q = query.trim().toLocaleLowerCase(), text = (q && texts.find((x) => x.toLocaleLowerCase().includes(q))) || texts[0] || ''
    const from = q ? Math.max(0, text.toLocaleLowerCase().indexOf(q) - 30) : 0
    return (from ? '…' : '') + text.slice(from, from + 240)
  }
  let left = count
  return (
    <div className="hl">
      <nav className="hl-side" aria-label={t('Find a day or subject')}>
        <MiniMonth days={perDay} today={today} onPick={(d) => { if (by === 'day') setGoal(`history-day-${d}`); else { const s = blocks.find((b) => b.day === d); if (s) setGoal(`history-session-${s.sessionId}`) } }} />
        <h2>{t('Subjects')}</h2>
        <ul><li><button type="button" aria-pressed={itemId === null} onClick={() => onItem(null)}><i className="nb-dot nb-dot-all" /><span>{t('All subjects')}</span></button></li>
          {perItem.map(([id, seconds]) => { const i = itemById.get(id); return <li key={id}><button type="button" aria-pressed={itemId === id} onClick={() => onItem(itemId === id ? null : id)}><i className="nb-dot" style={{ background: i?.color }} /><span dir="auto">{i?.name ?? t('Deleted subject')}</span><b>{timeOrDash(seconds)}</b></button></li> })}</ul>
      </nav>
      <div className="hl-list" ref={list}>
        {!groups.length && <div className="hs-none"><p>{t('No sessions match.')}</p></div>}
        {groups.map((g) => {
          if (left <= 0) return null
          const sessions = g.sessions.slice(0, left)
          left -= sessions.length
          return (
            <section key={g.key} id={`history-day-${g.key}`}>
              <h3><span dir="auto">{title(g.key)}</span><span>{timeOrDash(g.focusSeconds)}</span></h3>
              {by === 'day' && (milestones.get(g.key) ?? []).filter((m) => g.sessions.some((s) => s.parts.some((p) => p.itemId === m.itemId))).map((m) => <p key={`${m.itemId}-${m.hours}`} className="hl-mile"><i style={{ background: itemById.get(m.itemId)?.color }} /><span dir="auto">{t('{subject} reached {hours} hours: {stage}', { subject: itemById.get(m.itemId)?.name ?? '', hours: m.hours, stage: t(m.stage) })}</span></p>)}
              {sessions.map((s) => {
                const on = open === s.id, n = notes.get(s.id)?.length ?? 0
                return (
                  <article key={s.id} id={`history-session-${s.id}`} data-open={on || undefined}>
                    <button type="button" className="hl-row" aria-expanded={on} aria-controls={on ? `history-details-${s.id}` : undefined} onClick={() => onOpen(on ? null : s.id)}>
                      <time>{by === 'day' ? clock(s.startedAt) : formatDate(s.day, { day: 'numeric', month: 'short' })}</time>
                      <span className="hl-name" dir="auto">{[...new Map(s.parts.map((p) => [p.itemId, p])).values()].map((p) => <span key={p.itemId}><i style={{ background: p.itemColor }} />{p.itemName}</span>)}</span>
                      <span className="hl-len" aria-hidden="true">{s.parts.map((p) => <i key={p.id} style={{ width: `${((p.focusSeconds ?? 0) / longest) * 100}%`, background: p.itemColor }} />)}</span>
                      <b>{formatDuration(s.focusSeconds)}</b>
                      <QualityMark quality={quality(s)} />
                      <span className="hl-words" dir="auto">{on ? '' : words(s)}</span>
                      <small title={t('Notes')}>{n || ''}</small>
                    </button>
                    {on && <SessionDetail session={s} reload={reload} named={false} />}
                  </article>
                )
              })}
            </section>
          )
        })}
        {ordered.length > count && <Button className="m-5" onClick={() => setShown(count + 60)}>{t('Show more')}</Button>}
      </div>
    </div>
  )
}

/** When subjects crossed a learning-stage threshold, by study day (from all sessions, not only the filtered ones). */
function useStageMilestones(): Map<string, StageCrossing[]> {
  const blocks = useBlocks((s) => s.blocks)
  const items = useLibrary((s) => s.items)
  const settings = useSettings((s) => s.settings)
  return useMemo(() => {
    const parts = blocks.map((b) => ({ itemId: b.itemId, start: Date.parse(b.focusStartedAt), end: Date.parse(b.focusStartedAt) + b.focusSeconds * 1000, focusSeconds: b.focusSeconds }))
    const crossings = stageCrossings(parts, new Map(items.map((i) => [i.id, i.hoursBefore])), settings.learningStages)
    const out = new Map<string, StageCrossing[]>()
    const boundary = parseDayStart(settings.dayStart)
    for (const c of crossings) {
      const day = studyDayKey(new Date(c.at), boundary)
      let list = out.get(day)
      if (!list) out.set(day, (list = []))
      list.push(c)
    }
    return out
  }, [blocks, items, settings.learningStages, settings.dayStart])
}
