import type { Id } from '@core/types'
import { AWAY_MIN_MS, ELSEWHERE_MIN_MS, PHONE_MIN_MS, type DeskEntry, type DeskRun, type DeskState } from '@core/deskCheck'
import type { Db } from '../db/database'
import type { DistractionRepo } from './distractions'

interface Row { id: number; block_id: number; state: DeskState; started_at: string; ended_at: string }
const iso = (ms: number): string => new Date(ms).toISOString()

/** The Desk Check log: what the camera saw, as times and words, never pictures. */
export class PresenceRepo {
  constructor(private db: Db, private distractions: DistractionRepo) {}

  add(blockId: Id, run: DeskRun): Id {
    return Number(this.db.prepare('INSERT INTO presence_log (block_id, state, started_at, ended_at) VALUES (?, ?, ?, ?)')
      .run(blockId, run.state, iso(run.startedAt), iso(run.endedAt)).lastInsertRowid)
  }

  /** The log over these parts. A run can cross a divider, so it is looked up by session and cut to the parts' time. */
  forBlocks(blockIds: Id[]): DeskEntry[] {
    if (!blockIds.length) return []
    const marks = blockIds.map(() => '?').join(',')
    const span = this.db.prepare(`SELECT MIN(focus_started_at) a, MAX(COALESCE(focus_ended_at, '9999')) z FROM blocks WHERE id IN (${marks})`).get(...blockIds) as { a: string | null; z: string }
    if (!span.a) return []
    const rows = this.db.prepare(`SELECT * FROM presence_log WHERE started_at < ? AND ended_at > ? AND block_id IN (
        SELECT id FROM blocks WHERE id IN (${marks}) OR session_id IN (SELECT session_id FROM blocks WHERE id IN (${marks})))
      ORDER BY started_at, id`).all(span.z, span.a, ...blockIds, ...blockIds) as Row[]
    return rows.map((r) => ({ id: r.id, state: r.state, startedAt: r.started_at < span.a! ? span.a! : r.started_at, endedAt: r.ended_at > span.z ? span.z : r.ended_at }))
  }

  /** A part ended: turn phone use and absences into distractions, once. */
  derive(blockId: Id): void {
    this.db.transaction(() => {
      if (this.distractions.hasSeen(blockId)) return
      for (const r of this.db.prepare('SELECT * FROM presence_log WHERE block_id = ? ORDER BY started_at').all(blockId) as Row[]) this.count(r)
    })()
  }

  /** "That was not a phone": change what one line says; the distraction made from it follows. Returns its part. */
  correct(id: Id, state: DeskState): Id | null {
    const r = this.db.prepare('SELECT * FROM presence_log WHERE id = ?').get(id) as Row | undefined
    if (!r) return null
    if (r.state === state) return r.block_id
    this.db.transaction(() => {
      this.distractions.deleteSeen(r.block_id, r.started_at)
      this.db.prepare('UPDATE presence_log SET state = ? WHERE id = ?').run(state, id)
      this.count({ ...r, state })
    })()
    return r.block_id
  }

  deleteAll(): number {
    return this.db.prepare('DELETE FROM presence_log').run().changes
  }

  private count(r: Row): void {
    const start = Date.parse(r.started_at), ms = Date.parse(r.ended_at) - start
    if (r.state === 'phone' && ms >= PHONE_MIN_MS) this.distractions.insertSeen(r.block_id, start, ms / 1000, 'phone')
    if (r.state === 'away' && ms >= AWAY_MIN_MS) this.distractions.insertSeen(r.block_id, start, ms / 1000, 'away')
    if ((r.state === 'aside' || r.state === 'ceiling') && ms >= ELSEWHERE_MIN_MS) this.distractions.insertSeen(r.block_id, start, ms / 1000, r.state)
  }
}
