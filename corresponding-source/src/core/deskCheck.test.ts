import { describe, expect, it } from 'vitest'
import { NEW_DESK_MEMORY, deskConsented, deskTotals, deskVerdict, endDesk, readLook, stepDesk, type DeskLook, type DeskMemory, type DeskRun } from './deskCheck'

/** Someone sitting: shoulders 0.3 wide at y 0.6, hands on the desk. */
function sitting(change: Partial<DeskLook> = {}, lift = 0, nose = 0.02): DeskLook {
  const p = (x: number, y: number, v = 0.9): number[] => [x, y - lift, v]
  return {
    dark: false, aspect: 4 / 3, person: 0.9, box: [0.25, 0.2 - lift, 0.5, 0.8], phone: 0, zoom: 0, phoneBox: null, gaze: null,
    pose: [p(0.5, 0.35 + nose), p(0.45, 0.35), p(0.55, 0.35), p(0.35, 0.6), p(0.65, 0.6), p(0.3, 0.8), p(0.7, 0.8), p(0.4, 0.9), p(0.6, 0.9), p(0.41, 0.92), p(0.59, 0.92), p(0.4, 1.1, 0.1), p(0.6, 1.1, 0.1)],
    ...change
  }
}
const desk = sitting()
const phone = sitting({ phone: 0.6, phoneBox: [0.38, 0.82, 0.06, 0.12] })
const empty = sitting({ person: 0.05, box: null, pose: null })
const dark = sitting({ dark: true })
const down = sitting({}, 0, 0.14)
const standing = sitting({}, 0.35)

function play(looks: [DeskLook, number][], every = 2_000, idle = 0): { memory: DeskMemory; runs: DeskRun[] } {
  let memory = NEW_DESK_MEMORY, at = 1_000_000
  const runs: DeskRun[] = []
  for (const [look, count] of looks) for (let i = 0; i < count; i++) {
    const r = stepDesk(memory, look, at, idle)
    memory = r.memory
    if (r.closed) runs.push(r.closed)
    at += every
  }
  const last = endDesk(memory, at)
  if (last.closed) runs.push(last.closed)
  return { memory, runs }
}
const states = (r: { runs: DeskRun[] }): string[] => r.runs.map((x) => x.state)

describe('one look', () => {
  it('reads each state', () => {
    const seat = { y: 0.6, width: 0.4, looks: 5 }
    expect(readLook(desk, seat, 0)).toBe('desk')
    expect(readLook(phone, seat, 0)).toBe('phone')
    expect(readLook(empty, seat, 0)).toBe('away')
    expect(readLook(standing, seat, 0)).toBe('up')
    expect(readLook(dark, seat, 0)).toBeNull()
  })
  it('calls it paper only with the head down and the hands off the PC', () => {
    expect(readLook(down, null, 60)).toBe('paper')
    expect(readLook(down, null, 2)).toBe('desk')
    expect(readLook(desk, null, 60)).toBe('desk')
  })
  it('ignores a phone lying away from the hands, and a mere hint of one', () => {
    expect(readLook(sitting({ phone: 0.8, phoneBox: [0.9, 0.2, 0.05, 0.1] }), null, 0)).toBe('desk')
    expect(readLook({ ...phone, phone: 0.2, zoom: 0 }, null, 0)).toBe('desk')
    expect(readLook({ ...phone, phone: 0.2, zoom: 0.5 }, null, 0)).toBe('phone')
  })
})

describe('the log', () => {
  it('does not change for one odd look', () => {
    expect(states(play([[desk, 10], [phone, 1], [desk, 10], [empty, 2], [desk, 10], [standing, 1], [desk, 10]]))).toEqual(['desk'])
  })
  it('logs phone, standing and leaving from the moment each began', () => {
    const r = play([[desk, 10], [phone, 10], [desk, 10], [standing, 5], [desk, 10], [empty, 40], [desk, 5]])
    expect(states(r)).toEqual(['desk', 'phone', 'desk', 'up', 'desk', 'away', 'desk'])
    expect(r.runs[1]).toMatchObject({ startedAt: 1_020_000, endedAt: 1_040_000 })
    expect(r.runs[5].endedAt - r.runs[5].startedAt).toBe(80_000)
    for (let i = 1; i < r.runs.length; i++) expect(r.runs[i].startedAt).toBe(r.runs[i - 1].endedAt)
  })
  it('keeps one phone run when the phone is missed for a look or two', () => {
    expect(states(play([[desk, 10], [phone, 4], [desk, 2], [phone, 3], [desk, 2], [phone, 4], [desk, 10]]))).toEqual(['desk', 'phone', 'desk'])
  })
  it('works at the slow pace of a weak PC', () => {
    expect(states(play([[desk, 6], [phone, 4], [desk, 6], [empty, 8]], 10_000))).toEqual(['desk', 'phone', 'desk', 'away'])
  })
  it('logs reading on paper after a while without input', () => {
    expect(states(play([[desk, 5], [down, 20]], 2_000, 60))).toEqual(['desk', 'paper'])
  })
  it('knows nothing about covered or missing time instead of calling it away', () => {
    expect(states(play([[desk, 10], [dark, 60], [desk, 10]]))).toEqual(['desk', 'desk'])
    const a = stepDesk(play([[desk, 5]]).memory, desk, 5_000_000, 0)
    const a2 = stepDesk(a.memory, desk, 5_002_000, 0)
    const b = stepDesk(a2.memory, desk, 5_600_000, 0)
    expect(b.closed).toEqual({ state: 'desk', startedAt: 5_000_000, endedAt: 5_002_000 })
    expect(b.memory.since).toBe(5_600_000)
  })
  it('accepts a standing desk after some minutes', () => {
    const r = play([[desk, 5], [standing, 300]])
    expect(states(r)).toEqual(['desk', 'up', 'desk'])
  })
  it('never writes runs that overlap or go backwards, whatever the looks', () => {
    const all = [desk, phone, empty, dark, down, standing]
    let seed = 7
    const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647
    for (let round = 0; round < 200; round++) {
      const { runs } = play(Array.from({ length: 30 }, () => [all[Math.floor(random() * all.length)], 1 + Math.floor(random() * 6)] as [DeskLook, number]), 2_000, random() < 0.5 ? 60 : 0)
      runs.forEach((r, i) => {
        expect(r.endedAt).toBeGreaterThan(r.startedAt)
        if (i) expect(r.startedAt).toBeGreaterThanOrEqual(runs[i - 1].endedAt)
      })
    }
  })
})

describe('time without input', () => {
  const run = (state: DeskRun['state'], a: number, b: number): DeskRun => ({ state, startedAt: a * 60_000, endedAt: b * 60_000 })
  it('is answered only when the camera watched it', () => {
    expect(deskVerdict([run('paper', 0, 10)], 0, 10 * 60_000)).toBe('there')
    expect(deskVerdict([run('desk', 0, 5), run('away', 5, 10)], 0, 10 * 60_000)).toBe('away')
    expect(deskVerdict([run('desk', 0, 3)], 0, 10 * 60_000)).toBeNull()
    expect(deskVerdict([], 0, 10 * 60_000)).toBeNull()
  })
  it('adds up each state', () => expect(deskTotals([run('desk', 0, 2), run('phone', 2, 3), run('desk', 3, 4)])).toMatchObject({ desk: 180, phone: 60, away: 0 }))
})

it('needs the current agreement, not only the switch', () => {
  expect(deskConsented({ deskCheckEnabled: true, deskCheckConsentVersion: 0 })).toBe(false)
  expect(deskConsented({ deskCheckEnabled: true, deskCheckConsentVersion: 1 })).toBe(true)
})

describe('where they look', () => {
  const at = (yaw: number, pitch: number): DeskLook => sitting({ gaze: [yaw, pitch] })
  const home = { yaw: 10, pitch: -8, looks: 20 }
  it('tells screen, book, ceiling and elsewhere apart', () => {
    expect(readLook(at(12, -6), null, 60, home)).toBe('desk')
    expect(readLook(at(5, -35), null, 60, home)).toBe('paper')
    expect(readLook(at(10, 25), null, 60, home)).toBe('ceiling')
    expect(readLook(at(60, -5), null, 60, home)).toBe('aside')
    expect(readLook(at(-30, -5), null, 60, home)).toBe('aside')
  })
  it('believes hands at work on the PC', () => {
    expect(readLook(at(5, -35), null, 1, home)).toBe('desk')
    expect(readLook(at(60, -5), null, 1, home)).toBe('desk')
  })
  it('knows the places it was shown, such as a second screen and a book beside it', () => {
    const places = [{ kind: 'screen', yaw: 0, pitch: -5 }, { kind: 'screen', yaw: 45, pitch: -5 }, { kind: 'book', yaw: -50, pitch: -20 }] as const
    expect(readLook(at(42, -3), null, 60, null, places)).toBe('desk')
    expect(readLook(at(-48, -22), null, 60, null, places)).toBe('paper')
    expect(readLook(at(80, 0), null, 60, null, places)).toBe('aside')
  })
  it('learns the screen while they type, and not from a look at the keys', () => {
    let m = NEW_DESK_MEMORY
    for (let i = 0; i < 6; i++) m = stepDesk(m, at(20, -10), 1_000 + i * 2_000, 0).memory
    for (let i = 6; i < 10; i++) m = stepDesk(m, at(20, -40), 1_000 + i * 2_000, 0).memory
    expect(m.home?.yaw).toBeCloseTo(20)
    expect(m.home?.pitch).toBeCloseTo(-10)
  })
  it('logs a long look elsewhere but not a glance', () => {
    expect(states(play([[at(0, -4), 5], [at(70, 0), 2], [at(0, -4), 5]], 2_000, 60))).toEqual(['desk'])
    expect(states(play([[at(0, -4), 5], [at(70, 0), 6], [at(0, -4), 5]], 2_000, 60))).toEqual(['desk', 'aside', 'desk'])
  })
  it('uses the turned head when the face is hidden', () => {
    const p = sitting().pose!.map((x) => [...x]); p[0] = [0.62, 0.36, 0.9]
    expect(readLook(sitting({ pose: p }), null, 60)).toBe('aside')
  })
})
