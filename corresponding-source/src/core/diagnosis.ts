// What your own records say about how you study. Nine plain checks over the last
// four weeks, each with the numbers its chart draws. Descriptive only: counts and
// averages from one person's sessions, with a minimum before anything is said.
import { countsAsLost } from './distractions'
import type { NotebookEntry } from './notebook'
import type { StatSession } from './statsData'
import { addDays, parseDateKey } from './studyDay'
import type { Id } from './types'

const CHECK_IDS = ['norecall', 'fading', 'drift', 'illusion', 'bunched', 'target', 'tired', 'review', 'stuck'] as const
export type CheckId = (typeof CHECK_IDS)[number]
const CHECK_WINDOW_DAYS = 28
/** Half-width of the time slots the drift check counts breaks in, in minutes. */
export const DRIFT_SLOT = 5

export interface CheckBase {
  /** act: worth changing; steady: fine as it is; wait: too few records to say. */
  state: 'act' | 'steady' | 'wait'
  /** 0 to 1, to put the most useful one first. */
  weight: number
  /** Records still missing before this check says anything. */
  need: number
}
export type Check = CheckBase &
  (
    | { id: 'norecall'; sessions: { id: Id; itemId: Id; day: string; done: boolean }[]; done: number }
    | { id: 'fading'; rows: { itemId: Id; days: string[]; since: number; usual: number; late: boolean }[] }
    | { id: 'drift'; slots: { from: number; breaks: number; sessions: number }[]; fadeAt: number | null; perHour: number; lostShare: number; reason: string | null; worst: { id: Id; minutes: number; breaks: { at: number; minutes: number }[] } | null }
    | { id: 'illusion'; pairs: { id: Id; itemId: Id; felt: number; back: number }[]; gap: number }
    | { id: 'bunched'; itemId: Id | null; days: { day: string; seconds: number }[]; share: number; studyDays: number }
    | { id: 'target'; sessions: { id: Id; itemId: Id; planned: number; actual: number }[]; planned: number; typical: number; reached: number }
    | { id: 'tired'; places: { place: number; lost: number; sessions: number }[]; from: number | null }
    | { id: 'review'; boxes: number[]; due: number; plain: number }
    | { id: 'stuck'; rows: { itemId: Id; count: number; notes: string[] }[]; total: number }
  )
export type CheckOf<K extends CheckId> = Extract<Check, { id: K }>

export interface DiagnosisInput {
  sessions: StatSession[]
  notes: NotebookEntry[]
  /** Subjects still in use. */
  activeItems: Id[]
  today: string
  now: number
  /** Steps on the understanding scale; it can be edited in Settings. */
  feltSteps: number
}

const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length ? (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2 : 0
}
const clamp = (n: number): number => Math.max(0, Math.min(1, n))
const dayDiff = (a: string, b: string): number => Math.round((parseDateKey(b).getTime() - parseDateKey(a).getTime()) / 86_400_000)
const waiting = (need: number): CheckBase => ({ state: 'wait', weight: 0, need: Math.max(1, need) })
const judged = (act: boolean, weight: number): CheckBase => ({ state: act ? 'act' : 'steady', weight: clamp(weight), need: 0 })

/** A session counts as recalled when something was written from memory, or its recall was rated by hand. */
function recalled(s: StatSession, written: Set<Id>): boolean {
  return written.has(s.id) || s.answeredOutcomes?.recall !== undefined || (s.outcomes.recall !== undefined && !s.untouchedOutcomes.includes('recall'))
}
const lostBreaks = (s: StatSession): StatSession['distractions'] => s.distractions.filter((d) => countsAsLost(d))
const writtenRecall = (notes: NotebookEntry[]): Set<Id> => new Set(notes.filter((n) => n.source === 'recall' && n.sessionId !== null && (n.text.trim() || n.drawing)).map((n) => n.sessionId!))
const perHour = (ss: StatSession[]): number => {
  const hours = ss.reduce((n, s) => n + s.focusSeconds, 0) / 3600
  return hours ? ss.reduce((n, s) => n + lostBreaks(s).length, 0) / hours : 0
}
/** Both answers as a share of their own scale, so a four-step and a five-step answer can be compared. */
const feltAndBack = (s: StatSession, feltSteps: number): { felt: number; back: number } | null => {
  const back = s.answeredOutcomes?.recall ?? (s.untouchedOutcomes.includes('recall') ? undefined : s.outcomes.recall)
  const felt = s.untouchedOutcomes.includes('understanding') ? undefined : s.outcomes.understanding
  return felt === undefined || back === undefined ? null : { felt: clamp((felt - 1) / (feltSteps - 1)) * 100, back: clamp((back - 1) / 4) * 100 }
}

function noRecall(recent: StatSession[], notes: NotebookEntry[]): Check {
  const written = writtenRecall(notes)
  const sessions = recent.map((s) => ({ id: s.id, itemId: s.itemId, day: s.day, done: recalled(s, written) }))
  const done = sessions.filter((s) => s.done).length
  const share = sessions.length ? done / sessions.length : 0
  return { id: 'norecall', sessions, done, ...(sessions.length < 5 ? waiting(5 - sessions.length) : judged(share < 0.6, 1 - share)) }
}

function fading(all: StatSession[], activeItems: Id[], today: string): Check {
  const from = addDays(today, -89)
  const rows = activeItems.flatMap((itemId) => {
    const days = [...new Set(all.filter((s) => s.day >= from && s.itemIds.includes(itemId)).map((s) => s.day))].sort()
    // After two months without a visit a subject reads as finished, not as slipping.
    if (days.length < 2 || dayDiff(days[days.length - 1], today) > 60) return []
    const usual = Math.max(1, Math.round(median(days.slice(1).map((d, i) => dayDiff(days[i], d)))))
    const since = dayDiff(days[days.length - 1], today)
    return [{ itemId, days, since, usual, late: since >= Math.max(6, usual * 2) }]
  }).sort((a, b) => Number(b.late) - Number(a.late) || b.since - a.since)
  const late = rows.filter((r) => r.late).length
  return { id: 'fading', rows, ...(rows.length ? judged(late > 0, 0.45 + 0.15 * late) : waiting(2)) }
}

function drift(recent: StatSession[]): Check {
  // Only sessions on one subject: a break's minute is counted from the start of its part.
  const single = recent.filter((s) => s.itemIds.length === 1)
  const slots = Array.from({ length: 12 }, (_, i) => {
    const from = i * DRIFT_SLOT
    const there = single.filter((s) => s.focusSeconds / 60 >= from + DRIFT_SLOT / 2)
    return { from, sessions: there.length, breaks: there.reduce((n, s) => n + lostBreaks(s).filter((d) => Math.min(59.9, d.offsetSeconds / 60) >= from && d.offsetSeconds / 60 < from + DRIFT_SLOT).length, 0) }
  }).filter((s) => s.sessions >= 3)
  const rate = (list: typeof slots): number => { const n = list.reduce((a, s) => a + s.sessions, 0); return n ? list.reduce((a, s) => a + s.breaks, 0) / n : 0 }
  let fadeAt: number | null = null
  for (let i = 2; i < slots.length - 1 && fadeAt === null; i++) {
    const after = rate(slots.slice(i))
    if (after >= 0.15 && after >= rate(slots.slice(0, i)) * 2 && slots[i].breaks / slots[i].sessions >= after * 0.75) fadeAt = slots[i].from
  }
  const reasons = new Map<string, number>()
  for (const s of recent) for (const d of lostBreaks(s)) { const k = d.label ?? d.kind; if (k) reasons.set(k, (reasons.get(k) ?? 0) + d.durationSeconds) }
  const reason = [...reasons].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  const lostShare = mean(recent.map((s) => s.outcomes.lostShare ?? 0))
  const w = [...single].filter((s) => lostBreaks(s).length).sort((a, b) => lostBreaks(b).length - lostBreaks(a).length || b.start - a.start)[0]
  const hour = perHour(recent)
  return {
    id: 'drift', slots, fadeAt, perHour: hour, lostShare, reason,
    worst: w ? { id: w.id, minutes: w.focusSeconds / 60, breaks: lostBreaks(w).map((d) => ({ at: d.offsetSeconds / 60, minutes: d.durationSeconds / 60 })).sort((a, b) => a.at - b.at) } : null,
    ...(recent.length < 5 ? waiting(5 - recent.length) : judged(hour >= 2.5 || lostShare >= 10, Math.max(hour / 7, lostShare / 30)))
  }
}

function illusion(recent: StatSession[], feltSteps: number): Check {
  const pairs = recent.flatMap((s) => { const p = feltAndBack(s, feltSteps); return p ? [{ id: s.id, itemId: s.itemId, ...p }] : [] })
  const gap = mean(pairs.map((p) => p.felt - p.back))
  return { id: 'illusion', pairs, gap, ...(pairs.length < 5 ? waiting(5 - pairs.length) : judged(gap >= 15, 0.3 + gap / 90)) }
}

function bunched(recent: StatSession[], today: string): Check {
  const time = new Map<Id, Map<string, number>>()
  for (const s of recent) for (const p of s.subjectParts ?? [{ itemId: s.itemId, focusSeconds: s.focusSeconds }]) {
    const days = time.get(p.itemId) ?? new Map<string, number>()
    days.set(s.day, (days.get(s.day) ?? 0) + p.focusSeconds)
    time.set(p.itemId, days)
  }
  // The subject whose time sits most on a single day, among those with real time in them.
  const found = [...time].map(([itemId, days]) => {
    const total = [...days.values()].reduce((a, b) => a + b, 0)
    return { itemId, days, total, share: Math.max(...days.values()) / total }
  }).filter((r) => r.total >= 5400).sort((a, b) => b.share - a.share || b.total - a.total)[0]
  const days = Array.from({ length: CHECK_WINDOW_DAYS }, (_, i) => { const day = addDays(today, i - CHECK_WINDOW_DAYS + 1); return { day, seconds: found?.days.get(day) ?? 0 } })
  return { id: 'bunched', itemId: found?.itemId ?? null, days, share: found?.share ?? 0, studyDays: found?.days.size ?? 0, ...(found ? judged(found.share >= 0.45, found.share - 0.15) : waiting(3)) }
}

function target(recent: StatSession[]): Check {
  const sessions = recent.filter((s) => s.targetSeconds >= 300).map((s) => ({ id: s.id, itemId: s.itemId, planned: s.targetSeconds / 60, actual: s.focusSeconds / 60 }))
  const reached = sessions.filter((s) => s.actual >= s.planned * 0.9).length
  const share = sessions.length ? reached / sessions.length : 0
  return { id: 'target', sessions, planned: median(sessions.map((s) => s.planned)), typical: median(sessions.map((s) => s.actual)), reached, ...(sessions.length < 6 ? waiting(6 - sessions.length) : judged(share < 0.5, 0.75 - share)) }
}

function tired(recent: StatSession[]): Check {
  const places = [1, 2, 3, 4].map((place) => {
    const list = recent.filter((s) => (place === 4 ? s.positionInDay >= 4 : s.positionInDay === place))
    return { place, lost: mean(list.map((s) => s.outcomes.lostShare ?? 0)), sessions: list.length }
  }).filter((p) => p.sessions >= 2)
  const first = places[0]
  const from = first ? places.slice(1).find((p) => p.sessions >= 3 && p.lost >= first.lost * 1.6 && p.lost - first.lost >= 6) : undefined
  const later = recent.filter((s) => s.positionInDay >= 2).length
  return { id: 'tired', places, from: from?.place ?? null, ...(later < 4 || places.length < 2 ? waiting(4 - later) : judged(!!from, from ? 0.3 + (from.lost - first.lost) / 30 : 0)) }
}

function review(notes: NotebookEntry[], now: number): Check {
  const cards = notes.filter((n) => n.noteId !== null && (n.source === 'question' || n.source === 'key'))
  const plain = notes.filter((n) => n.source === 'note').length
  const boxes = [0, 0, 0, 0, 0, 0]
  for (const c of cards) boxes[Math.max(0, Math.min(5, c.box))]++
  const due = cards.filter((c) => c.dueAt === null || Date.parse(c.dueAt) <= now).length
  return { id: 'review', boxes, due, plain, ...(cards.length + plain < 4 ? waiting(4 - cards.length - plain) : judged(due >= 4 || (plain >= 6 && cards.length < 3), 0.35 + due / 40)) }
}

function stuck(recent: StatSession[], notes: NotebookEntry[], since: string): Check {
  const count = new Map<Id, number>()
  for (const s of recent) if (s.stuck) count.set(s.itemId, (count.get(s.itemId) ?? 0) + s.stuck)
  const start = parseDateKey(since).getTime()
  const rows = [...count].map(([itemId, n]) => ({ itemId, count: n, notes: notes.filter((e) => e.source === 'stuck' && e.itemId === itemId && Date.parse(e.at) >= start).map((e) => e.text) })).sort((a, b) => b.count - a.count)
  const total = rows.reduce((n, r) => n + r.count, 0)
  return { id: 'stuck', rows, total, ...(recent.length < 5 ? waiting(5 - recent.length) : judged((rows[0]?.count ?? 0) >= 3, 0.3 + (rows[0]?.count ?? 0) / 20)) }
}

/** Every check, the ones worth acting on first, then what is going well, then what needs more records. */
export function diagnose({ sessions, notes, activeItems, today, now, feltSteps }: DiagnosisInput): Check[] {
  const since = addDays(today, 1 - CHECK_WINDOW_DAYS)
  const recent = sessions.filter((s) => s.day >= since && s.day <= today).sort((a, b) => a.start - b.start)
  const list = [noRecall(recent, notes), fading(sessions, activeItems, today), drift(recent), illusion(recent, feltSteps), bunched(recent, today), target(recent), tired(recent), review(notes, now), stuck(recent, notes, since)]
  const rank = { act: 0, steady: 1, wait: 2 }
  return list.sort((a, b) => rank[a.state] - rank[b.state] || b.weight - a.weight)
}

export interface TrialResult { before: number; after: number; sessionsBefore: number; sessionsAfter: number; unit: 'percent' | 'perHour' | 'days'; better: 'more' | 'less' }

/** The one number a change is meant to move, before and since it was started. */
export function trialResult(id: CheckId, sessions: StatSession[], notes: NotebookEntry[], since: number, now: number, feltSteps: number): TrialResult | null {
  const from = since - CHECK_WINDOW_DAYS * 86_400_000
  const before = sessions.filter((s) => s.start >= from && s.start < since), after = sessions.filter((s) => s.start >= since && s.start <= now)
  if (before.length < 3 || after.length < 2) return null
  const written = writtenRecall(notes)
  const share = (ss: StatSession[], ok: (s: StatSession) => boolean): number => (ss.length ? (ss.filter(ok).length / ss.length) * 100 : 0)
  const perWeek = (ss: StatSession[], days: number): number => (new Set(ss.map((s) => s.day)).size / Math.max(1, days / 7))
  const make = (f: (ss: StatSession[], days: number) => number, unit: TrialResult['unit'], better: TrialResult['better']): TrialResult =>
    ({ before: f(before, CHECK_WINDOW_DAYS), after: f(after, (now - since) / 86_400_000), sessionsBefore: before.length, sessionsAfter: after.length, unit, better })
  switch (id) {
    case 'norecall': return make((ss) => share(ss, (s) => recalled(s, written)), 'percent', 'more')
    case 'drift': return make(perHour, 'perHour', 'less')
    case 'tired': return make((ss) => mean(ss.map((s) => s.outcomes.lostShare ?? 0)), 'percent', 'less')
    case 'target': return make((ss) => share(ss, (s) => s.focusSeconds >= s.targetSeconds * 0.9), 'percent', 'more')
    case 'illusion': {
      const gaps = (ss: StatSession[]): number[] => ss.flatMap((s) => { const p = feltAndBack(s, feltSteps); return p ? [p.felt - p.back] : [] })
      return gaps(before).length >= 3 && gaps(after).length >= 2 ? make((ss) => mean(gaps(ss)), 'percent', 'less') : null
    }
    case 'fading':
    case 'bunched': return now - since >= 6 * 86_400_000 ? make(perWeek, 'days', 'more') : null
    default: return null
  }
}

/** Memory after a set of study days, as a drawing of the idea: each return lifts it and slows the next fall. */
export function memoryCurve(returns: number[], until: number, step = 0.25): { day: number; level: number }[] {
  const days = [...new Set(returns)].sort((a, b) => a - b)
  const out: { day: number; level: number }[] = []
  if (!days.length) return out
  let last = days[0], hold = 2.2, next = 1
  for (let d = days[0]; d <= until + 1e-9; d += step) {
    if (next < days.length && d >= days[next]) {
      // A return after a longer wait strengthens more than one the same evening.
      hold *= 1.25 + Math.min(1, (days[next] - last) / hold) * 0.9
      out.push({ day: days[next], level: Math.exp(-(days[next] - last) / hold) })
      last = days[next++]
    }
    out.push({ day: d, level: Math.exp(-Math.max(0, d - last) / hold) })
  }
  return out
}
