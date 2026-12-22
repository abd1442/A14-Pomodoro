import { useMemo } from 'react'
import { rhythm, usualWeek } from '@core/rhythm'
import type { BlockSummary } from '@core/stats'
import { formatDate, formatDuration, t } from '../../i18n'
import { useSettings } from '../../store/session'
import { useToday } from '../../store/studyDay'
import { useUi } from '../../store/ui'

/** Six weeks as rows of days. A bigger dot is a longer day; a filled one ended with something recalled. */
export function RhythmGrid({ blocks, color }: { blocks: BlockSummary[]; color: string }): React.JSX.Element {
  const { dayStart, weekStartsOn } = useSettings((s) => s.settings)
  const today = useToday()
  const weeks = useMemo(() => rhythm(blocks, today, weekStartsOn, dayStart), [blocks, today, weekStartsOn, dayStart])
  const usual = usualWeek(weeks)
  const now = weeks[weeks.length - 1].focusSeconds
  const longest = Math.max(1, ...weeks.flatMap((w) => w.days.map((d) => d.focusSeconds)))
  const studied = weeks.some((w) => w.focusSeconds > 0)
  // Area follows time, so twice the time looks twice as big.
  const size = (seconds: number): number => Math.round(9 + 17 * Math.sqrt(seconds / longest))
  return (
    <section className="sj-rhythm" style={{ '--sj': color } as React.CSSProperties}>
      <header>
        <h2>{t('This week')}</h2>
        <p><strong>{now ? formatDuration(now) : t('Not yet')}</strong>{!!usual && <span>{t('A usual week is {time}', { time: formatDuration(usual) })}</span>}</p>
      </header>
      {!studied ? <p className="text-muted">{t('Nothing studied in the last six weeks.')}</p> : <>
        <div className="sj-grid" role="table" aria-label={t('Study days in the last six weeks')}>
          <div role="row"><span role="columnheader" />{weeks[0].days.map((d) => <span key={d.day} role="columnheader" title={formatDate(d.day, { weekday: 'long' })}>{formatDate(d.day, { weekday: 'narrow' })}</span>)}<span role="columnheader" /></div>
          {weeks.map((w, i) => (
            <div key={w.weekStart} role="row" data-now={i === weeks.length - 1 || undefined}>
              <span role="rowheader">{formatDate(w.weekStart, { day: 'numeric', month: 'short' })}</span>
              {w.days.map((d) => {
                if (d.future) return <span key={d.day} role="cell" />
                if (!d.focusSeconds) return <span key={d.day} role="cell" className="sj-none"><i /></span>
                const words = `${formatDate(d.day, { weekday: 'long', day: 'numeric', month: 'long' })}, ${formatDuration(d.focusSeconds)}, ${t(d.recalled ? 'Recalled from memory' : 'Not recalled')}`
                return <span key={d.day} role="cell"><button type="button" title={words} aria-label={words} onClick={() => useUi.getState().openHistoryDay(d.day)}><i data-recalled={d.recalled || undefined} style={{ width: size(d.focusSeconds), height: size(d.focusSeconds) }} /></button></span>
              })}
              <b role="cell">{w.focusSeconds ? formatDuration(w.focusSeconds) : '–'}</b>
            </div>
          ))}
        </div>
        <p className="sj-key"><i data-recalled />{t('Recalled from memory')}<i />{t('Not recalled')}</p>
      </>}
    </section>
  )
}
