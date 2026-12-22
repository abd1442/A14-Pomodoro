import { useCallback, useEffect, useState } from 'react'
import { DESK_LABEL, DESK_STATES, deskTotals, type DeskEntry, type DeskState } from '@core/deskCheck'
import type { Id } from '@core/types'
import { formatDuration, formatTime, t } from '../i18n'
import { DeskIcon } from './DeskBadge'
import { Button } from './ui'

// The same colours in every theme, like subjects: themes draw their line colours too close together for this.
const DESK_COLOR: Record<DeskState, string> = {
  desk: '#5B8FD0',
  paper: '#8F7CE0',
  phone: '#E0674C',
  aside: '#C79A2E',
  ceiling: '#C77DB5',
  up: '#379A70',
  away: '#8A909C'
}
const clock = (ms: number): string => formatTime(new Date(ms), { hour: '2-digit', minute: '2-digit' })
const FEW = 5

/** What Desk Check saw during a session: a line on the session's own time, the totals, and each change, which can be put right. */
export function DeskLog({ parts, onChanged, readOnly = false }: { parts: { id: Id; start: number; end: number }[]; onChanged?: () => void; readOnly?: boolean }): React.JSX.Element | null {
  const [entries, setEntries] = useState<DeskEntry[]>([])
  const [open, setOpen] = useState<number | null>(null)
  const [all, setAll] = useState(false)
  const ids = parts.map((p) => p.id)
  const key = ids.join(',')
  const reload = useCallback(async () => setEntries(ids.length ? await window.api.invoke('desk:log', ids) : []), [key]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    void reload()
    return window.api.on('distractions:changed', () => void reload())
  }, [reload])
  if (!entries.length) return null

  const runs = entries.map((e) => ({ id: e.id, state: e.state, startedAt: Date.parse(e.startedAt), endedAt: Date.parse(e.endedAt) }))
  const from = Math.min(...parts.map((p) => p.start)), to = Math.max(from + 1000, ...parts.map((p) => p.end))
  const at = (ms: number): number => Math.min(100, Math.max(0, ((ms - from) / (to - from)) * 100))
  const totals = deskTotals(runs)
  // Sitting at the desk is the ordinary case; the list is about the changes.
  const events = runs.filter((r) => r.state !== 'desk')
  const listed = all ? runs : events.slice(0, FEW)
  const correct = async (id: number, state: DeskState): Promise<void> => {
    setOpen(null)
    await window.api.invoke('desk:correct', id, state)
    await reload()
    onChanged?.()
  }
  return (
    <section className="flex flex-col gap-2.5" aria-label={t('Desk Check')}>
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
        <span role="heading" aria-level={3} className="text-base font-semibold">{t('Desk Check')}</span>
        {DESK_STATES.filter((s) => totals[s] >= 1).map((s) => (
          <span key={s} className="flex items-center gap-1.5 text-sm text-muted">
            <span className="size-2.5 rounded-full" style={{ background: DESK_COLOR[s] }} />
            {t(DESK_LABEL[s])}
            <span className="text-ink tabular-nums">{formatDuration(totals[s])}</span>
          </span>
        ))}
      </div>
      <div className="relative h-3 overflow-hidden rounded-full bg-surface-2">
        {runs.map((r) => (
          <button key={r.id} type="button" tabIndex={-1} disabled={readOnly} aria-hidden="true" title={`${t(DESK_LABEL[r.state])} · ${clock(r.startedAt)} · ${formatDuration((r.endedAt - r.startedAt) / 1000)}`}
            className="absolute inset-y-0" style={{ insetInlineStart: `${at(r.startedAt)}%`, width: `max(2px, ${at(r.endedAt) - at(r.startedAt)}%)`, background: DESK_COLOR[r.state] }}
            onClick={() => { setAll(true); setOpen(r.id) }} />
        ))}
      </div>
      {listed.length > 0 && (
        <ul className="flex flex-col">
          {listed.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 border-b border-line/60 py-1.5 last:border-0">
              <div className="flex items-center gap-3 text-sm">
                <span className="w-16 shrink-0 text-muted tabular-nums">{clock(r.startedAt)}</span>
                <span className="text-muted"><DeskIcon state={r.state} /></span>
                <span className="min-w-0 flex-1">{t(DESK_LABEL[r.state])}</span>
                <span className="text-muted tabular-nums">{formatDuration((r.endedAt - r.startedAt) / 1000)}</span>
                {!readOnly && <Button variant="ghost" size="sm" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>{t('Not right?')}</Button>}
              </div>
              {open === r.id && !readOnly && (
                <div className="flex flex-wrap items-center gap-2 pb-1.5 ps-[4.75rem]">
                  <span className="text-sm text-muted">{t('It was:')}</span>
                  {DESK_STATES.filter((s) => s !== r.state).map((s) => <Button key={s} variant="quiet" size="sm" onClick={() => void correct(r.id, s)}>{t(DESK_LABEL[s])}</Button>)}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {(all || events.length > FEW || runs.length > events.length) && <div className="-ms-3.5"><Button variant="ghost" size="sm" onClick={() => setAll(!all)}>{t(all ? 'Show fewer' : 'Show the whole log')}</Button></div>}
    </section>
  )
}
