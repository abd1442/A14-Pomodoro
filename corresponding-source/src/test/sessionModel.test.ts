import Database from 'better-sqlite3'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { assertNever } from '../core/invariants'
import type { AdaptiveSample } from '../core/modes'
import { distractedSince, runningFocusSeconds } from '../core/session'
import { DEFAULT_SETTINGS } from '../core/settings'
import { timerView, type TimerMode } from '../core/timer'
import { openDatabase } from '../main/db/database'
import { CaptureRepo } from '../main/repos/captures'
import { DistractionRepo } from '../main/repos/distractions'
import { LogRepo } from '../main/repos/logs'
import { SessionRepo } from '../main/repos/sessions'
import { SettingsRepo } from '../main/repos/settings'
import { SessionEngine } from '../main/session'

const subjectId = 100
const epoch = Date.parse('2026-11-01T04:00:00Z')
const restLength = 60
const targetSeconds = { fixed: 120, flow: 60, adaptive: 900 } satisfies Record<TimerMode, number>
const sampleHistory: AdaptiveSample[] = Array.from({ length: 5 }, (_, i) => ({
  itemId: subjectId,
  focusStartedAt: new Date(epoch - (i + 1) * 86_400_000).toISOString(),
  focusSeconds: targetSeconds.adaptive,
  focusRating: 4,
  origin: 'normal'
}))

let fixture: Buffer
beforeAll(() => {
  const db = openDatabase(':memory:')
  try {
    db.exec("INSERT INTO categories(id,name,color,sort_order,created_at) VALUES(100,'QA','#123456',0,'2026-11-01')")
    db.exec("INSERT INTO items(id,category_id,name,color,created_at) VALUES(100,100,'Math','#123456','2026-11-01')")
    const settings = new SettingsRepo(db)
    settings.set('fixedMinutes', 2)
    settings.set('focusTargetMinutes', 1)
    settings.set('sittingAutoEndHours', 0)
    settings.set('restRules', { ...DEFAULT_SETTINGS.restRules, minMinutes: 1, maxMinutes: 1, longEvery: 0 })
    fixture = db.serialize()
  } finally {
    db.close()
  }
})

type Phase = 'idle' | 'focus' | 'paused' | 'recall' | 'log' | 'plan' | 'rest' | 'over'
type Command = 'start' | 'pause' | 'resume' | 'finish' | 'recall' | 'save' | 'rest' | 'skip' | 'discard' | 'tick'
type Action = { command: Command; seconds: number }

interface RestRecord {
  seconds: number
  skipped: 0 | 1
}

interface Model {
  phase: Phase
  focus: number
  alerted: boolean
  rest: number
  saved: number[]
  lastRest: RestRecord | null
}

const initial: Model = { phase: 'idle', focus: 0, alerted: false, rest: 0, saved: [], lastRest: null }

// Legal phase changes for the tested commands. A repeated pause, resume or
// recall completion is idempotent. The Rest button is offered during planning.
const transitions: Record<Phase, Partial<Record<Command, Phase>>> = {
  idle: { start: 'focus' },
  focus: { pause: 'paused', resume: 'focus', finish: 'recall' },
  paused: { pause: 'paused', resume: 'focus', finish: 'recall' },
  recall: { recall: 'log', discard: 'idle', save: 'plan' },
  log: { recall: 'log', save: 'plan' },
  plan: { rest: 'rest', skip: 'idle', start: 'focus' },
  rest: { skip: 'idle', start: 'focus' },
  over: { skip: 'idle', start: 'focus' }
}

function nextModel(current: Model, action: Action, target: number): Model | null {
  const { command, seconds } = action
  if (command === 'tick') {
    if (current.phase === 'focus') {
      const focus = current.focus + seconds
      return { ...current, focus, alerted: current.alerted || focus > target }
    }
    if (current.phase === 'rest') {
      const rest = Math.min(restLength, current.rest + seconds)
      const phase = current.rest + seconds > restLength ? 'over' : 'rest'
      return { ...current, phase, rest }
    }
    return current
  }

  const phase = transitions[current.phase][command]
  if (!phase || (command === 'discard' && current.focus >= 60)) return null
  const next = { ...current, phase }
  if (command === 'skip' || (command === 'start' && ['plan', 'rest', 'over'].includes(current.phase))) {
    next.lastRest = {
      seconds: current.rest,
      skipped: command === 'skip' || current.rest === 0 ? 1 : 0
    }
  }
  if (command === 'start' || phase === 'idle') {
    return { ...next, focus: 0, alerted: false, rest: 0 }
  }
  if (command === 'save') return { ...next, focus: 0, alerted: false, saved: [...current.saved, current.focus] }
  return next
}

function drive(engine: SessionEngine, mode: TimerMode, { command, seconds }: Action): void {
  switch (command) {
    case 'start': engine.start({ itemId: subjectId, timerMode: mode, targetSeconds: engine.targetFor(subjectId, mode) }); return
    case 'pause': engine.distracted(); return
    case 'resume': engine.back(true); return
    case 'finish': engine.finish(); return
    case 'recall': engine.completeRecall(); return
    case 'save': engine.submitLog(engine.get().finished.map((block) => ({ blockId: block.id, values: {}, notes: {} }))); return
    case 'rest': engine.startRest(restLength); return
    case 'skip': engine.skipRest(); return
    case 'discard': engine.discardFinished(); return
    case 'tick': vi.advanceTimersByTime(seconds * 1000); return
    default: return assertNever(command)
  }
}

function runTrace(mode: TimerMode, trace: Action[], start = epoch) {
  const db = new Database(fixture)
  db.pragma('foreign_keys = ON')
  vi.useFakeTimers({ now: start })
  let engine: SessionEngine | undefined
  try {
    const settings = new SettingsRepo(db)

    const session = new SessionEngine(
      new SessionRepo(db), new LogRepo(db), new DistractionRepo(db), new CaptureRepo(db), settings,
      () => sampleHistory, () => Date.now(), () => Date.now() - start
    )
    engine = session
    const target = targetSeconds[mode]
    expect(session.targetFor(subjectId, mode)).toBe(target)

    const snapshot = () => {
      const state = session.get()
      const { running, rest, finished } = state
      const now = Date.now() + (state.clockOffsetMs ?? 0)
      const display = running ? timerView(mode, running.targetSeconds, runningFocusSeconds(running, now)) : null
      const restElapsed = rest?.actualSeconds ?? (rest?.startedAt
        ? Math.min(rest.plannedSeconds, (now - Date.parse(rest.startedAt)) / 1000) : 0)
      const phase = state.stage === 'focus' && running
        ? distractedSince(running) === null ? 'focus' : 'paused'
        : state.stage === 'recall' ? state.step
          : state.stage === 'rest' ? rest?.phase === 'running' ? 'rest' : rest?.phase : state.stage

      return {
        phase,
        focus: running ? runningFocusSeconds(running, now) : finished[0]?.focusSeconds ?? 0,
        alerted: running?.targetAlerted ?? false,
        rest: restElapsed,
        restRemaining: rest ? rest.plannedSeconds - restElapsed : 0,
        target: running?.targetSeconds ?? null,
        display,
        recovery: state.recovery,
        saved: db.prepare("SELECT focus_seconds FROM blocks WHERE log_status = 'done' ORDER BY id")
          .pluck().all(),
        lastRest: db.prepare('SELECT rest_actual_seconds AS seconds, rest_skipped AS skipped FROM blocks WHERE rest_actual_seconds IS NOT NULL ORDER BY id DESC LIMIT 1')
          .get() ?? null
      }
    }

    let model = initial
    const history: ReturnType<typeof snapshot>[] = []
    for (const [index, action] of trace.entries()) {
      const label = mode + ' step ' + index + ' ' + JSON.stringify(action)
      const before = snapshot()
      // The UI offers startRest only during the plan.
      if (action.command === 'rest' && (model.phase === 'rest' || model.phase === 'over')) continue
      const next = nextModel(model, action, target)
      if (!next) {
        expect(() => drive(session, mode, action), label).toThrow()
        expect(snapshot(), label).toEqual(before)
        continue
      }
      drive(session, mode, action)
      const after = snapshot()
      const inFocus = next.phase === 'focus' || next.phase === 'paused'
      expect(after, label).toMatchObject({
        phase: next.phase,
        focus: next.focus,
        alerted: inFocus && next.alerted,
        target: inFocus ? target : null,
        rest: next.rest,
        saved: next.saved,
        lastRest: next.lastRest,
        recovery: null
      })
      expect(after.restRemaining, label).toBeGreaterThanOrEqual(0)
      expect(after.focus, label).toBeGreaterThanOrEqual(0)
      if (after.display) {
        const overtime = Math.max(0, next.focus - target)
        const countingDown = mode === 'fixed' && next.focus < target
        expect(after.display, label).toEqual({
          displaySeconds: mode === 'fixed' ? countingDown ? target - next.focus : overtime : next.focus,
          direction: countingDown ? 'down' : 'up',
          reached: next.focus >= target,
          overtimeSeconds: overtime
        })
      }
      if (action.command === 'tick') {
        expect(after.focus, label).toBeGreaterThanOrEqual(before.focus)
        expect(after.restRemaining, label).toBeLessThanOrEqual(before.restRemaining)
      }
      model = next
      history.push(after)
    }
    return history
  } finally {
    engine?.dispose()
    db.close()
    vi.useRealTimers()
  }
}

const commands: Command[] = ['start', 'pause', 'resume', 'finish', 'recall', 'save', 'rest', 'skip', 'discard', 'tick']

function seededTrace(seed: number, target: number): Action[] {
  let state = seed
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 2 ** 32
  }
  const lengths = [1, 7, 30, 59, 60, 61, target - 1, target, target + 1]
  const choices = [...commands, 'tick', 'tick', 'tick'] as const
  return Array.from({ length: 60 }, () => ({
    command: choices[Math.floor(random() * choices.length)],
    seconds: lengths[Math.floor(random() * lengths.length)]
  }))
}

describe.each(['fixed', 'flow', 'adaptive'] as const)('%s session state machine', (mode) => {
  it('matches a reference model after every command in seeded traces', () => {
    for (let seed = 1; seed <= 40; seed++) {
      try {
        runTrace(mode, seededTrace(seed, targetSeconds[mode]))
      } catch (cause) {
        throw new Error('Session command sequence failed with seed ' + seed, { cause })
      }
    }
  }, 20_000)

  it('checks all outgoing commands from bounded reachable states', () => {
    const target = targetSeconds[mode]
    const actions = [
      ...commands.filter((command) => command !== 'tick').map((command) => ({ command, seconds: 0 })),
      ...[1, 61, target + 1].map((seconds): Action => ({ command: 'tick', seconds }))
    ]
    const queue = [{ model: initial, trace: [] as Action[] }]
    const seen = new Set<string>()
    const phases = new Set<Phase>()
    for (const { model, trace } of queue) {
      const key = [model.phase, Math.min(2, Math.ceil(model.focus / 59)), model.alerted, model.rest > 0].join('/')
      if (seen.has(key) || trace.length >= 8) continue
      seen.add(key)
      phases.add(model.phase)
      let outgoing = 0
      for (const action of actions) {
        const path = [...trace, action]
        runTrace(mode, path)
        const next = nextModel(model, action, target)
        if (next && next.phase !== model.phase) outgoing++
        if (next) queue.push({ model: next, trace: path })
      }
      expect(outgoing, model.phase).toBeGreaterThan(0)
    }
    expect([...phases].sort()).toEqual(Object.keys(transitions).sort())
  }, 20_000)
})

it('replays the same elapsed and remaining time across a daylight-saving fold', () => {
  const trace: Action[] = [
    { command: 'start', seconds: 0 },
    { command: 'tick', seconds: 95 },
    { command: 'pause', seconds: 0 },
    { command: 'tick', seconds: 40 },
    { command: 'resume', seconds: 0 },
    { command: 'tick', seconds: 65 },
    { command: 'finish', seconds: 0 },
    { command: 'recall', seconds: 0 },
    { command: 'save', seconds: 0 },
    { command: 'rest', seconds: 0 },
    { command: 'tick', seconds: 61 },
    { command: 'skip', seconds: 0 }
  ]
  // 02:00 EDT falls back to 01:00 EST at 06:00 UTC in New York.
  const fold = Date.parse('2026-11-01T05:58:00Z')
  const replay = runTrace('fixed', trace, fold)
  expect(replay).toEqual(runTrace('fixed', trace, fold))
  expect(replay).toEqual(runTrace('fixed', trace, epoch))
})
