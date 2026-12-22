// How a subject was studied over the last weeks, day by day, for the Subjects page.
import { dayOf, type BlockSummary } from './stats'
import { addDays, weekStartKey, type Weekday } from './studyDay'
import type { Id } from './types'

export interface RhythmDay {
  day: string
  focusSeconds: number
  /** Something was written from memory after at least one session that day. */
  recalled: boolean
  future: boolean
}
export interface RhythmWeek {
  weekStart: string
  focusSeconds: number
  days: RhythmDay[]
}

const weekStarts = (today: string, weekStartsOn: Weekday, weeks: number): string[] => {
  const current = weekStartKey(today, weekStartsOn)
  return Array.from({ length: weeks }, (_, i) => addDays(current, -7 * (weeks - 1 - i)))
}
/** Blocks that can fall in the window. Two spare days cover any time zone or day start. */
const recent = (blocks: BlockSummary[], from: string): BlockSummary[] => {
  const cut = Date.parse(addDays(from, -2))
  return blocks.filter((b) => Date.parse(b.focusStartedAt) >= cut)
}

/** The last weeks as rows of seven days, oldest week first, ending with the week of `today`. */
export function rhythm(blocks: BlockSummary[], today: string, weekStartsOn: Weekday, dayStart: string, weeks = 6): RhythmWeek[] {
  const starts = weekStarts(today, weekStartsOn, weeks)
  const days = new Map<string, { focusSeconds: number; recalled: boolean }>()
  for (const b of recent(blocks, starts[0])) {
    const key = dayOf(b, dayStart), d = days.get(key) ?? { focusSeconds: 0, recalled: false }
    days.set(key, { focusSeconds: d.focusSeconds + b.focusSeconds, recalled: d.recalled || !!b.recallText?.trim() })
  }
  return starts.map((weekStart) => {
    const row = Array.from({ length: 7 }, (_, i): RhythmDay => {
      const day = addDays(weekStart, i)
      return { day, focusSeconds: 0, recalled: false, ...days.get(day), future: day > today }
    })
    return { weekStart, days: row, focusSeconds: row.reduce((s, d) => s + d.focusSeconds, 0) }
  })
}

/** The middle week among the finished ones, counted from the first week studied. Null until two weeks are finished. */
export function usualWeek(weeks: RhythmWeek[]): number | null {
  const first = weeks.findIndex((w) => w.focusSeconds > 0)
  if (first < 0) return null
  const past = weeks.slice(first, -1).map((w) => w.focusSeconds).sort((a, b) => a - b)
  if (past.length < 2) return null
  const mid = past.length >> 1
  return past.length % 2 ? past[mid] : (past[mid - 1] + past[mid]) / 2
}

/** Focus seconds per week for every subject at once, for the small bars in the list. */
export function weeklyBySubject(blocks: BlockSummary[], today: string, weekStartsOn: Weekday, dayStart: string, weeks = 6): Map<Id, number[]> {
  const starts = weekStarts(today, weekStartsOn, weeks), at = new Map(starts.map((w, i) => [w, i]))
  const out = new Map<Id, number[]>()
  for (const b of recent(blocks, starts[0])) {
    const i = at.get(weekStartKey(dayOf(b, dayStart), weekStartsOn))
    if (i === undefined) continue
    const row = out.get(b.itemId) ?? starts.map(() => 0)
    row[i] += b.focusSeconds
    out.set(b.itemId, row)
  }
  return out
}
