import { expect, it, describe } from 'vitest'
import { diagnose, memoryCurve, trialResult, type CheckOf } from './diagnosis'
import { cloze, dueCards, nextReview, type NotebookEntry } from './notebook'
import type { StatSession } from './statsData'
import { addDays } from './studyDay'

const today = '2026-12-20', DAY = 86_400_000
const session = (id: number, ago: number, over: Partial<StatSession> = {}): StatSession => {
  const day = addDays(today, -ago), start = Date.parse(`${day}T10:00:00Z`)
  return { id, start, end: start + 1_800_000, day, itemId: 1, itemIds: [1], focusSeconds: 1800, targetSeconds: 1800, positionInDay: 1, outcomes: { lostShare: 0 }, untouchedOutcomes: [], distractions: [], stuck: 0, timerMode: 'flow', ...over } as StatSession
}
const entry = (over: Partial<NotebookEntry>): NotebookEntry => ({ key: 'k', source: 'note', noteId: 'n', itemId: 1, blockId: null, sessionId: null, at: '2026-12-10T10:00:00Z', title: '', text: 'words', answer: '', drawing: false, pinned: false, done: false, box: 0, dueAt: null, ...over })
const run = (sessions: StatSession[], notes: NotebookEntry[] = []): ReturnType<typeof diagnose> => diagnose({ sessions, notes, activeItems: [1, 2], today, now: Date.parse(`${today}T12:00:00Z`), feltSteps: 4 })
const of = <K extends ReturnType<typeof diagnose>[number]['id']>(list: ReturnType<typeof diagnose>, id: K): CheckOf<K> => list.find((c) => c.id === id) as CheckOf<K>
const broken = (at: number): StatSession['distractions'][number] => ({ offsetSeconds: at * 60, durationSeconds: 120, startedAt: 0, source: 'manual', kind: 'phone', app: null, title: null, confirmed: true, itemId: 1, label: null })

describe('checks on your own sessions', () => {
  it('says nothing before there is enough to say', () => {
    for (const c of run([session(1, 0)])) expect(c.state).toBe('wait')
  })
  it('counts a session as recalled only for written or rated recall, never an untouched default', () => {
    const list = Array.from({ length: 6 }, (_, i) => session(i + 1, i, { outcomes: { recall: 3 }, untouchedOutcomes: i ? ['recall'] : [] }))
    const c = of(run(list, [entry({ source: 'recall', sessionId: 2 }), entry({ source: 'recall', sessionId: 3, text: ' ' })]), 'norecall')
    expect(c).toMatchObject({ state: 'act', done: 2 })
  })
  it('finds a subject that waited well past its usual gap', () => {
    const c = of(run([session(1, 20), session(2, 18), session(3, 16), session(4, 1, { itemId: 2, itemIds: [2] }), session(5, 0, { itemId: 2, itemIds: [2] })]), 'fading')
    expect(c.rows[0]).toMatchObject({ itemId: 1, since: 16, usual: 2, late: true })
    expect(c.rows[1].late).toBe(false)
  })
  it('finds the minute where breaks begin and leaves steady sessions alone', () => {
    const late = Array.from({ length: 8 }, (_, i) => session(i + 1, i, { distractions: [broken(21), broken(26)] }))
    expect(of(run(late), 'drift')).toMatchObject({ state: 'act', fadeAt: 20, reason: 'phone' })
    expect(of(run(late.map((s) => ({ ...s, distractions: [] }))), 'drift')).toMatchObject({ state: 'steady', fadeAt: null })
  })
  it('compares understanding and recall on one scale', () => {
    const list = Array.from({ length: 6 }, (_, i) => session(i + 1, i, { outcomes: { understanding: 4, recall: 2 } }))
    expect(of(run(list), 'illusion')).toMatchObject({ state: 'act', gap: 75 })
    expect(of(run(list.map((s) => ({ ...s, outcomes: { understanding: 4, recall: 5 } }))), 'illusion')).toMatchObject({ state: 'steady', gap: 0 })
  })
  it('puts what is worth changing first', () => {
    const states = run(Array.from({ length: 8 }, (_, i) => session(i + 1, i))).map((c) => c.state)
    expect(states).toEqual([...states].sort((a, b) => ['act', 'steady', 'wait'].indexOf(a) - ['act', 'steady', 'wait'].indexOf(b)))
  })
  it('compares before and since a change only with sessions on both sides', () => {
    const list = [session(1, 9), session(2, 8), session(3, 7), session(4, 2, { outcomes: { recall: 4 } }), session(5, 1, { outcomes: { recall: 4 } })]
    const now = Date.parse(`${today}T12:00:00Z`)
    expect(trialResult('norecall', list, [], now - 5 * DAY, now, 4)).toMatchObject({ before: 0, after: 100, sessionsBefore: 3, sessionsAfter: 2, better: 'more' })
    expect(trialResult('norecall', list, [], now - DAY / 2, now, 4)).toBeNull()
  })
})
it('draws a curve that falls, rises at each return and then falls more slowly', () => {
  const at = (l: { day: number; level: number }[], d: number): number => l.filter((p) => p.day === d).at(-1)!.level
  expect(at(memoryCurve([0], 10), 5)).toBeLessThan(at(memoryCurve([0], 10), 1))
  expect(at(memoryCurve([0, 4], 10), 8)).toBeGreaterThan(at(memoryCurve([4], 10), 8))
  expect(memoryCurve([], 5)).toEqual([])
})
describe('note review', () => {
  it('moves a known card up, a missed one back, and lists due cards by longest wait', () => {
    expect(nextReview(2, 'got', 0)).toEqual({ box: 3, dueAt: new Date(7 * DAY).toISOString() })
    expect(nextReview(5, 'got', 0).box).toBe(5)
    expect(nextReview(4, 'again', 0).box).toBe(0)
    const now = Date.parse('2026-12-20T00:00:00Z')
    expect(dueCards([entry({ key: 'a', source: 'key' }), entry({ key: 'b', source: 'question', dueAt: '2026-12-01T00:00:00Z' }), entry({ key: 'c', source: 'key', dueAt: '2027-01-01T00:00:00Z' }), entry({ key: 'd' })], now).map((e) => e.key)).toEqual(['b', 'a'])
  })
  it('hides a few long words and keeps the text whole, in Latin and Arabic script', () => {
    for (const text of ['Condensation forms where the surface is below the dew point.', 'يتكاثف البخار عندما تنخفض حرارة السطح عن نقطة الندى.']) {
      const parts = cloze(text)
      expect(parts.map((p) => p.text).join('')).toBe(text)
      expect(parts.some((p) => p.hidden)).toBe(true)
    }
  })
})
