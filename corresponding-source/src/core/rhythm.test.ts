import { describe, expect, it } from 'vitest'
import { rhythm, usualWeek, weeklyBySubject } from './rhythm'
import type { BlockSummary } from './stats'

let id = 0
const block = (day: string, minutes: number, more: Partial<BlockSummary> = {}): BlockSummary => ({
  id: ++id, sittingId: id, sessionId: id, itemId: 1, focusStartedAt: new Date(`${day}T10:00:00`).toISOString(), focusSeconds: minutes * 60,
  recallText: null, reviewMarked: false, reviewNote: null, reviewDone: false, focusRating: null, progressTo: null, progressUnit: null,
  notesLink: null, logged: true, origin: 'normal', timerMode: 'flow', activityId: null, ...more
})
// 2026-12-22 is a Tuesday; weeks start on Monday.
const today = '2026-12-22'

describe('subject rhythm', () => {
  it('lays days out by week and ends with this week', () => {
    const w = rhythm([block('2026-12-21', 30), block('2026-12-21', 20, { recallText: 'Words' }), block('2026-12-16', 40)], today, 1, '00:00')
    expect(w).toHaveLength(6)
    expect(w[5].weekStart).toBe('2026-12-21')
    expect(w[5].days[0]).toEqual({ day: '2026-12-21', focusSeconds: 3000, recalled: true, future: false })
    expect(w[5].days.map((d) => d.future)).toEqual([false, false, true, true, true, true, true])
    expect(w[4].days[2]).toMatchObject({ focusSeconds: 2400, recalled: false })
  })
  it('ignores older sessions and blank recall', () => {
    const w = rhythm([block('2026-10-01', 30), block('2026-12-22', 10, { recallText: '  ' })], today, 1, '00:00')
    expect(w.reduce((s, x) => s + x.focusSeconds, 0)).toBe(600)
    expect(w[5].days[1].recalled).toBe(false)
  })
  it('keeps a session after midnight on the study day before', () => {
    const late = block('2026-12-21', 30, { focusStartedAt: new Date('2026-12-21T01:00:00').toISOString() })
    expect(rhythm([late], today, 1, '04:00')[4].days[6].focusSeconds).toBe(1800)
  })
  it('names a usual week only after two finished weeks', () => {
    expect(usualWeek(rhythm([], today, 1, '00:00'))).toBeNull()
    expect(usualWeek(rhythm([block('2026-12-16', 60)], today, 1, '00:00'))).toBeNull()
    // Weeks before the first session do not pull it down; an empty week after it does.
    expect(usualWeek(rhythm([block('2026-12-01', 60), block('2026-12-15', 90), block('2026-12-22', 999)], today, 1, '00:00'))).toBe(3600)
  })
  it('sums weeks for every subject', () => {
    const m = weeklyBySubject([block('2026-12-22', 10), block('2026-12-08', 20, { itemId: 2 }), block('2025-01-01', 5, { itemId: 3 })], today, 1, '00:00')
    expect(m.get(1)).toEqual([0, 0, 0, 0, 0, 600])
    expect(m.get(2)).toEqual([0, 0, 0, 1200, 0, 0])
    expect(m.has(3)).toBe(false)
  })
})
