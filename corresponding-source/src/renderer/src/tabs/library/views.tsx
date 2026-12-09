import { useMemo, useState } from 'react'
import { perSubject, perWeek, searchNotes, type BlockSummary } from '@core/stats'
import type { Item } from '@core/types'
import { HeatMap } from '../../components/HeatMap'
import { Card, HBars, NoteCards, ReviewRows, VBars } from '../../components/overview'
import { inputClass } from '../../components/ui'
import { t as uiText, formatDate } from '../../i18n'
import { useBlocks } from '../../store/blocks'
import { useSettings } from '../../store/session'
import { useToday } from '../../store/studyDay'

export function NotesView({
  blocks,
  showSubject = true,
  onOpen
}: {
  blocks: BlockSummary[]
  showSubject?: boolean
  onOpen?: (b:BlockSummary) => void
}): React.JSX.Element {
  const [q, setQ] = useState('')
  const found = useMemo(() => searchNotes(blocks, q), [blocks, q])
  return (
    <div className="flex flex-col gap-5">
      <input dir="auto" className={`${inputClass} max-w-xl`} placeholder={uiText("Search notes…")} value={q} onChange={(e) => setQ(e.target.value)} />
      <NoteCards blocks={found} showSubject={showSubject} onOpen={onOpen} />
    </div>
  )
}

export function ReviewView({
  blocks,
  showSubject = true,
  onOpen
}: {
  blocks: BlockSummary[]
  showSubject?: boolean
  onOpen?: (b: BlockSummary) => void
}): React.JSX.Element {
  const [showDone, setShowDone] = useState(false)
  const setReviewDone = useBlocks((s) => s.setReviewDone)
  const list = useMemo(
    () =>
      blocks
        .filter((b) => b.reviewMarked && (showDone || !b.reviewDone))
        .sort((a, b) => Date.parse(b.focusStartedAt) - Date.parse(a.focusStartedAt)),
    [blocks, showDone]
  )
  return (
    <Card
      action={
        <label className="flex items-center gap-2 text-base text-muted">
          <input type="checkbox" className="size-4" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />{uiText("Show done")}</label>
      }
    >
      <ReviewRows blocks={list} showSubject={showSubject} onToggle={(b, done) => setReviewDone(b.id, done)} onOpen={onOpen} />
    </Card>
  )
}

/** Charts for a subject or a category. The heat map shows on subject pages only (not on category pages). */
export function StatsView({ blocks, items, heatMap = true }: { blocks: BlockSummary[]; items: Item[]; heatMap?: boolean }): React.JSX.Element {
  const { dayStart, weekStartsOn } = useSettings((s) => s.settings)
  const today = useToday()
  const byItem = new Map(items.map((i) => [i.id, i]))
  const subjects = perSubject(blocks).map((r) => ({
    key: r.itemId,
    label: byItem.get(r.itemId)?.name ?? 'Deleted subject',
    color: byItem.get(r.itemId)?.color,
    seconds: r.focusSeconds
  }))
  const weeks = perWeek(blocks, today, weekStartsOn, dayStart, 12)
  const thisWeek = weeks[weeks.length - 1]?.weekStart
  return (
    <div className={`grid gap-6 ${items.length > 1 ? '2xl:grid-cols-2' : ''}`}>
      {heatMap && (
        <div className={items.length > 1 ? '2xl:col-span-2' : ''}>
          <HeatMap blocks={blocks} />
        </div>
      )}
      {items.length > 1 && (
        <Card title={uiText("Time per subject")}>
          <HBars rows={subjects} />
        </Card>
      )}
      <Card title={uiText("Time per week")} action={<span className="text-base text-muted">{uiText("last 12 weeks")}</span>}>
        <VBars
          label={uiText("Focused time per week")}
          highlight={thisWeek}
          bars={weeks.map((w) => ({
            key: w.weekStart,
            label: formatDate(w.weekStart, { day: 'numeric', month: 'short' }),
            title: uiText('Week of {date}',{date:formatDate(w.weekStart, { day: 'numeric', month: 'long' })}),
            seconds: w.focusSeconds
          }))}
        />
      </Card>
    </div>
  )
}
