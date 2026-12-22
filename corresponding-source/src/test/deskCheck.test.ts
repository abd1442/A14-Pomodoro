import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openDatabase, type Db } from '../main/db/database'
import { DeskCheck, type OpenCamera } from '../main/deskCheck'
import { DistractionRepo } from '../main/repos/distractions'
import { PresenceRepo } from '../main/repos/presence'
import { roleCanInvoke } from '../core/desktopSecurity'
import { IDLE_STATE, type SessionState } from '../core/session'
import type { DeskLook, DeskStatus } from '../core/deskCheck'

vi.mock('electron', () => ({ app: { isPackaged: false }, BrowserWindow: class {}, powerMonitor: { getSystemIdleTime: () => 0 }, session: {} }))
vi.mock('@electron-toolkit/utils', () => ({ is: { dev: false } }))

const START = Date.parse('2026-12-22T10:00:00Z')
let db: Db, distractions: DistractionRepo, repo: PresenceRepo

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(START)
  db = openDatabase(':memory:')
  db.exec(`INSERT INTO categories(id,name,color,sort_order,created_at) VALUES(900,'QA','#123456',0,'2026-12-01');
    INSERT INTO items(id,category_id,name,color,created_at) VALUES(900,900,'QA','#123456','2026-12-01');
    INSERT INTO sittings(id,started_at) VALUES(1,'2026-12-22T10:00:00.000Z');
    INSERT INTO sessions(id,sitting_id,started_at) VALUES(1,1,'2026-12-22T10:00:00.000Z');
    INSERT INTO blocks(id,sitting_id,session_id,item_id,target_seconds,focus_started_at) VALUES(1,1,1,900,1500,'2026-12-22T10:00:00.000Z');`)
  distractions = new DistractionRepo(db)
  repo = new PresenceRepo(db, distractions)
})
afterEach(() => { db.close(); vi.useRealTimers() })

const focus = (pausedAt: string | null = null): SessionState => ({
  ...IDLE_STATE, stage: 'focus',
  running: { id: 1, sessionId: 1, sittingId: 1, itemId: 900, itemName: 'QA', itemColor: '#fff', timerMode: 'flow', targetSeconds: 1500, focusStartedAt: new Date(START).toISOString(), pauses: pausedAt ? [{ startedAt: pausedAt, endedAt: null }] : [], parts: [], targetAlerted: false } as unknown as NonNullable<SessionState['running']>
})
const pose = [[0.5, 0.37], [0.45, 0.35], [0.55, 0.35], [0.35, 0.6], [0.65, 0.6], [0.3, 0.8], [0.7, 0.8], [0.4, 0.9], [0.6, 0.9], [0.41, 0.92], [0.59, 0.92], [0.4, 1], [0.6, 1]].map(([x, y]) => [x, y, 0.9])
const here: DeskLook = { dark: false, aspect: 4 / 3, person: 0.9, box: [0.25, 0.2, 0.5, 0.8], phone: 0, zoom: 0, phoneBox: null, gaze: null, pose }
const phone: DeskLook = { ...here, phone: 0.7, phoneBox: [0.38, 0.82, 0.06, 0.12] }
const nobody: DeskLook = { ...here, person: 0, box: null, pose: null }

function rig(): { desk: DeskCheck; open: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn>; status: () => DeskStatus; gone: () => void; watch: (look: DeskLook, seconds: number) => void } {
  const close = vi.fn()
  let gone = (): void => undefined
  const open = vi.fn((onGone: () => void) => { gone = onGone; return { close } })
  const desk = new DeskCheck(repo, vi.fn(), vi.fn(), vi.fn(), open as unknown as OpenCamera, () => 0)
  return {
    desk, open, close, status: () => desk.status(), gone: () => gone(),
    watch: (look, seconds) => { for (let i = 0; i < seconds; i += 2) { vi.advanceTimersByTime(2_000); desk.look(look) } }
  }
}
const end = (): void => { db.prepare('UPDATE blocks SET focus_ended_at=?, focus_seconds=? WHERE id=1').run(new Date().toISOString(), (Date.now() - START) / 1000) }

describe('when the camera is on', () => {
  it('never opens it without agreement, and only for active focus', () => {
    const r = rig()
    r.desk.sync(focus())
    expect(r.open).not.toHaveBeenCalled()
    expect(r.status().watch).toBe('off')
    r.desk.setEnabled(true, '')
    expect(r.open).toHaveBeenCalledTimes(1)
    r.desk.sync(focus(new Date().toISOString()))
    expect(r.close).toHaveBeenCalledTimes(1)
    r.desk.sync(focus())
    expect(r.open).toHaveBeenCalledTimes(2)
    r.desk.sync({ ...IDLE_STATE, stage: 'recall' })
    expect(r.close).toHaveBeenCalledTimes(2)
    expect(r.status().watch).toBe('ready')
  })
  it('goes off at once when switched off or paused, and stays off for that session', () => {
    const r = rig()
    r.desk.setEnabled(true, ''); r.desk.sync(focus())
    r.desk.setPaused(true)
    expect(r.close).toHaveBeenCalledTimes(1)
    r.desk.sync(focus())
    expect(r.open).toHaveBeenCalledTimes(1)
    r.desk.sync(IDLE_STATE); r.desk.sync(focus())
    expect(r.open).toHaveBeenCalledTimes(2)
    r.desk.setEnabled(false, '')
    expect(r.close).toHaveBeenCalledTimes(2)
  })
  it('a test in Settings shows looks but writes nothing', () => {
    const r = rig()
    r.desk.setEnabled(true, ''); r.desk.setTesting(true)
    r.watch(here, 20); r.watch(phone, 20); r.desk.setTesting(false)
    expect(r.close).toHaveBeenCalledTimes(1)
    expect(db.prepare('SELECT COUNT(*) n FROM presence_log').get()).toEqual({ n: 0 })
  })
  it('explains a failure, tries again, and leaves no timers behind', () => {
    const r = rig()
    r.desk.setEnabled(true, ''); r.desk.sync(focus())
    r.desk.failed('Another app is using the camera.')
    r.desk.sync(focus())
    expect(r.open).toHaveBeenCalledTimes(1)
    expect(r.status()).toMatchObject({ watch: 'failed', reason: 'Another app is using the camera.' })
    vi.advanceTimersByTime(30_000)
    expect(r.open).toHaveBeenCalledTimes(2)
    r.watch(here, 4)
    expect(r.status().watch).toBe('watching')
    r.gone()
    expect(r.status().watch).toBe('failed')
    r.desk.dispose()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('what a session keeps', () => {
  function study(): ReturnType<typeof rig> {
    const r = rig()
    r.desk.setEnabled(true, ''); r.desk.sync(focus())
    r.watch(here, 60); r.watch(phone, 40); r.watch(here, 60); r.watch(nobody, 120); r.watch(here, 60); r.watch(phone, 6); r.watch(here, 30)
    end(); r.desk.partEnded(1, Date.now())
    return r
  }
  it('logs the changes; a phone counts, an absence is asked about, a glance does neither', () => {
    study()
    expect(repo.forBlocks([1]).map((e) => e.state)).toEqual(['desk', 'phone', 'desk', 'away', 'desk', 'phone', 'desk'])
    expect(distractions.forBlocks([1]).map((d) => [d.source, d.kind, d.confirmed, Math.round(d.durationSeconds)])).toEqual([['auto', 'phone', false, 40], ['idle', 'away', false, 120]])
  })
  it('survives the window tracker working out its own detections, and is not counted twice', () => {
    const r = study()
    distractions.deriveAuto([1]); r.desk.partEnded(1, Date.now()); distractions.alwaysIgnore(distractions.forBlocks([1])[0].id)
    expect(distractions.forBlocks([1])).toHaveLength(2)
  })
  it('puts a wrong line right, with the time and the distraction that came from it', () => {
    study()
    const away = distractions.forBlocks([1])[1]
    const before = (db.prepare('SELECT focus_seconds s FROM blocks').get() as { s: number }).s
    distractions.confirm(away.id)
    const after = (): number => (db.prepare('SELECT focus_seconds s FROM blocks').get() as { s: number }).s
    expect(after()).toBeCloseTo(before - 120)
    const line = repo.forBlocks([1]).find((e) => e.state === 'away')!
    expect(repo.correct(line.id, 'paper')).toBe(1)
    expect(after()).toBeCloseTo(before)
    expect(distractions.forBlocks([1]).map((d) => d.kind)).toEqual(['phone'])
    repo.correct(line.id, 'phone')
    expect(distractions.forBlocks([1])).toHaveLength(2)
  })
  it('dismissing a distraction also corrects the log', () => {
    study()
    distractions.delete(distractions.forBlocks([1])[0].id)
    expect(repo.forBlocks([1]).filter((e) => e.state === 'phone')).toHaveLength(1)
  })
  it('knows about time without input, across the end of the part too', () => {
    const r = rig()
    r.desk.setEnabled(true, ''); r.desk.sync(focus())
    r.watch(here, 400)
    expect(r.desk.verdict(START + 10_000, START + 390_000)).toBe('there')
    end(); r.desk.partEnded(1, Date.now())
    expect(r.desk.verdict(START + 10_000, START + 390_000)).toBe('there')
    expect(r.desk.verdict(START - 900_000, START)).toBeNull()
  })
  it('deletes the log and goes with a deleted session', () => {
    study()
    db.prepare('DELETE FROM blocks WHERE id=1').run()
    expect(repo.deleteAll()).toBe(0)
  })
})

it('lets only the camera page report looks, and lets it do nothing else', () => {
  for (const channel of ['desk:config', 'desk:cameras', 'desk:look', 'desk:failed']) {
    expect(roleCanInvoke('camera', channel, [])).toBe(true)
    expect(roleCanInvoke('main', channel, [])).toBe(false)
    expect(roleCanInvoke('panel', channel, [])).toBe(false)
  }
  for (const channel of ['session:get', 'settings:getAll', 'settings:set', 'desk:log', 'desk:test', 'notes:feed', 'shell:open']) expect(roleCanInvoke('camera', channel, [])).toBe(false)
})
