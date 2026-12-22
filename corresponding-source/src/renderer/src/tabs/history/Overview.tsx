import { MiniBarChart, type ChartDatum } from '../../components/MiniCharts'
import { Card, HBars, Stats, timeOrDash } from '../../components/overview'
import { HeatMap } from '../../components/HeatMap'
import { compareRanges, summarize, type DayBlock, type DayRange } from '@core/history'
import { addDays } from '@core/studyDay'
import { count as formatCount, formatDate, formatDuration, t as uiText } from '../../i18n'
import { useBlocks } from '../../store/blocks'
import { useSettings } from '../../store/session'

const dayLabel = (key: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }): string => formatDate(key, opts)

/** The whole record at once: the year, totals, comparisons and time per subject. */
export function Overview({ blocks, unranged, range, today, onPick }: { blocks: DayBlock[]; unranged: DayBlock[]; range: DayRange; today: string; onPick: (day: string) => void }): React.JSX.Element {
  const summaries = useBlocks((s) => s.blocks)
  const ids = new Set(unranged.map((b) => b.id))
  const sum = summarize(blocks)
  const subjects = Object.values(blocks.reduce<Record<number, { key: number; label: string; color: string; seconds: number }>>((acc, b) => { const e = (acc[b.itemId] ??= { key: b.itemId, label: b.itemName, color: b.itemColor, seconds: 0 }); e.seconds += b.focusSeconds ?? 0; return acc }, {})).sort((a, b) => b.seconds - a.seconds)
  return (
    <div className="hs-overview">
      <HeatMap blocks={summaries.filter((b) => ids.has(b.id))} onPick={onPick} />
      <div className="grid gap-6 2xl:grid-cols-2">
        <Card title={uiText('Selected range')}><Stats items={[{ label: 'focused', value: timeOrDash(sum.focusSeconds) }, { label: sum.sessions === 1 ? 'session' : 'sessions', value: String(sum.sessions) }, { label: 'average session', value: sum.sessions ? formatDuration(sum.averageSessionSeconds) : '–' }, { label: sum.subjects === 1 ? 'subject' : 'subjects', value: String(sum.subjects) }]} /><HBars rows={subjects} /></Card>
        <CompareCard blocks={unranged} today={today} />
      </div>
      <Card title={uiText('Focused time per day')}><StackedDays blocks={blocks} range={range} today={today} /></Card>
    </div>
  )
}

function CompareCard({ blocks, today }: { blocks: DayBlock[]; today: string }): React.JSX.Element {
  const weekStartsOn = useSettings((s) => s.settings.weekStartsOn)
  const rows = compareRanges(blocks, today, weekStartsOn)
  const change = (cur: number, prev: number): React.ReactNode => {
    if (!prev) return cur ? <span className="text-muted">{uiText("new")}</span> : <span className="text-muted">–</span>
    const pct = Math.round(((cur - prev) / prev) * 100)
    return <span className={pct >= 0 ? 'text-rest' : 'text-overtime'}>{pct >= 0 ? `+${pct}%` : `${pct}%`}</span>
  }
  return (
    <Card title={uiText("Compared with before")}>
      <div className="grid gap-3">
        {rows.map((r) => (
          <div key={r.label} className="flex flex-col gap-2 rounded-xl bg-surface-2/60 px-5 py-4">
            <span className="text-base font-medium">
              {r.label} <span className="font-normal text-muted">{uiText("vs ")}{r.label === 'This week' ? uiText("last week") : uiText("last month")}</span>
            </span>
            <div className="flex flex-wrap gap-x-10 gap-y-1 text-base">
              <span className="whitespace-nowrap">
                <span className="text-xl font-semibold tabular-nums">{timeOrDash(r.current.focusSeconds)}</span>
                <span className="text-muted">{uiText(" vs ")}{timeOrDash(r.previous.focusSeconds)} </span>
                {change(r.current.focusSeconds, r.previous.focusSeconds)}
              </span>
              <span className="whitespace-nowrap">
                <span className="text-xl font-semibold tabular-nums">{r.current.sessions}</span>
                <span className="text-muted">{uiText(" vs ")}{formatCount(r.previous.sessions, 'session')} </span>
                {change(r.current.sessions, r.previous.sessions)}
              </span>
            </div>
          </div>
        ))}
        <p className="text-sm text-muted">{uiText("Same elapsed weekdays or day-of-month in both periods. Previous months stop at their last available date. Today is still in progress. Recorded effort, not learning improvement.")}</p>
      </div>
    </Card>
  )
}

/** Focused minutes per day, stacked by subject. */
function StackedDays({ blocks, range, today }: { blocks: DayBlock[]; range: DayRange; today: string }): React.JSX.Element {
  const from = range.from ?? (blocks.length ? blocks[blocks.length - 1].day : addDays(today, -29))
  const to = range.to && range.to < today ? range.to : today
  const days: string[] = []
  for (let d = from; d <= to && days.length < 120; d = addDays(d, 1)) days.push(d)
  const subjects = new Map<number, { name: string; color: string }>()
  const byDay = new Map<string, Record<string, number>>()
  for (const b of blocks) {
    subjects.set(b.itemId, { name: b.itemName, color: b.itemColor })
    let row = byDay.get(b.day)
    if (!row) byDay.set(b.day, (row = {}))
    const k = `s${b.itemId}`
    row[k] = (row[k] ?? 0) + Math.round((b.focusSeconds ?? 0) / 60)
  }
  const labelFmt: Intl.DateTimeFormatOptions = days.length > 14 ? { day: 'numeric', month: 'short' } : { weekday: 'short' }
  const data: ChartDatum[] = days.map((d) => ({
    label: dayLabel(d, labelFmt),
    tooltipLabel: dayLabel(d),
    values: byDay.get(d) ?? {}
  }))
  const series = [...subjects.entries()].map(([id, s]) => ({ key: `s${id}`, label: s.name, color: s.color }))
  if (!blocks.length) return <p className="text-base text-muted">{uiText("No sessions in this range.")}</p>
  return (
    <div className="h-64">
      <MiniBarChart
        data={data}
        series={series}
        stacked
        grid={false}
        radius={3}
        yUnit="m"
        formatTooltipValue={(v, s) => [`${v} min`, s.label]}
      />
    </div>
  )
}
