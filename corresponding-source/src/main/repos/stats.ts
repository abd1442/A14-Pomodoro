import { isOwnAppProcess } from '@core/identity'
import type { DistractionSource } from '@core/distractions'
import type { RawBlock, RawDistraction, RawValue, StatsRaw } from '@core/statsData'
import { siteOf } from '@core/tracking'
import type { Db } from '../db/database'
import type { LogRepo } from './logs'

const ms = (iso: string): number => Date.parse(iso)
const parse = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

/** Everything the Stats page analyses, read in one go (a few thousand rows at most). */
export class StatsRepo {
  constructor(
    private db: Db,
    private logs: LogRepo
  ) {}

  raw(): StatsRaw {
    const blockRows = this.db
      .prepare(
        `SELECT b.* FROM blocks b
         WHERE b.focus_ended_at IS NOT NULL AND b.session_id IS NOT NULL
         ORDER BY b.focus_started_at`
      )
      .all() as Record<string, unknown>[]

    const values = new Map<number, RawValue[]>()
    for (const r of this.db.prepare('SELECT block_id, field_id, value, touched FROM block_log_values').raw(true).all() as [number, number, string, number][]) {
      let list = values.get(r[0])
      if (!list) values.set(r[0], (list = []))
      list.push({ fieldId: r[1], value: parse(r[2]), touched: r[3] !== 0 })
    }

    const distractions = new Map<number, RawDistraction[]>()
    for (const r of this.db
      .prepare('SELECT block_id, at_offset_seconds, duration_seconds, started_at, source, kind, app_name, window_title, confirmed FROM distractions ORDER BY id')
      .raw(true)
      .all() as [number, number, number, string | null, DistractionSource, string, string | null, string | null, number][]) {
      let list = distractions.get(r[0])
      if (!list) distractions.set(r[0], (list = []))
      list.push({
        offsetSeconds: r[1],
        durationSeconds: r[2],
        startedAt: r[3] ? ms(r[3]) : 0,
        source: r[4],
        kind: r[5],
        app: r[6] ?? null,
        title: r[7] ?? null,
        confirmed: r[8] === 1
      })
    }

    const marks = new Map<number, { stuck: number; resisted: number }>()
    for (const r of this.db.prepare('SELECT block_id, kind, COUNT(*) AS n FROM session_marks GROUP BY block_id, kind').raw(true).all() as [number, 'stuck' | 'resisted', number][]) {
      let m = marks.get(r[0])
      if (!m) marks.set(r[0], (m = { stuck: 0, resisted: 0 }))
      m[r[1]] = r[2]
    }

    // Time per program or site in front during focus, and whether screens were used during the rest.
    const appSeconds = new Map<number, Record<string, number>>()
    const restScreen = new Set<number>()
    const owners = new Map<number, number>()
    for (const b of this.db.prepare('SELECT id, session_id FROM blocks WHERE session_id IS NOT NULL').raw(true).all() as [number, number][]) {
      owners.set(b[0], b[1])
    }
    const blockStarts = new Map<number, number>()
    const blockEnds = new Map<number, number>()
    const partsBySession = new Map<number, { id: number; startSec: number; endSec: number }[]>()
    for (const b of blockRows) {
      const id = b.id as number
      const start = ms(b.focus_started_at as string)
      const end = ms(b.focus_ended_at as string)
      blockStarts.set(id, start)
      blockEnds.set(id, end)
      const sid = b.session_id as number
      let list = partsBySession.get(sid)
      if (!list) partsBySession.set(sid, (list = []))
      list.push({ id, startSec: start / 1000, endSec: end / 1000 })
    }
    // The same few windows come back thousands of times; name each one once.
    const labels = new Map<string, string | null>()
    const labelOf = (process: string, title: string): string | null => {
      const key = `${process}\n${title}`, known = labels.get(key)
      if (known !== undefined) return known
      const label = isOwnAppProcess(process) || /^(electron|lockapp)$/i.test(process) ? null : siteOf(process, title).label
      labels.set(key, label)
      return label
    }
    for (const r of this.db
      .prepare("SELECT block_id, stage, unixepoch(started_at, 'subsec'), unixepoch(ended_at, 'subsec'), process_name, window_title FROM window_activity")
      .raw(true)
      .all() as [number, 'focus' | 'rest', number | null, number | null, string | null, string | null][]) {
      if (r[1] === 'rest') {
        restScreen.add(r[0])
        continue
      }
      const processName = r[4]
      const label = processName ? labelOf(processName, r[5] ?? '') : null
      if (label === null) continue
      const sid = owners.get(r[0])
      const parts = sid !== undefined ? partsBySession.get(sid) : undefined
      if (!parts) continue
      const rStart = r[2]
      const rEnd = r[3]
      if (rStart === null || rEnd === null) continue
      for (const b of parts) {
        const seconds = Math.max(0, Math.round((Math.min(rEnd, b.endSec) - Math.max(rStart, b.startSec)) * 1000) / 1000)
        if (!seconds) continue
        let m = appSeconds.get(b.id)
        if (!m) appSeconds.set(b.id, (m = {}))
        m[label] = (m[label] ?? 0) + seconds
      }
    }

    const blocks: RawBlock[] = blockRows.map((b) => {
      const id = b.id as number
      return {
        id,
        sessionId: b.session_id as number,
        sittingId: b.sitting_id as number,
        itemId: b.item_id as number,
        start: blockStarts.get(id)!,
        end: blockEnds.get(id)!,
        focusSeconds: (b.focus_seconds as number | null) ?? 0,
        targetSeconds: b.target_seconds as number,
        timerMode: b.timer_mode as RawBlock['timerMode'],
        recallRating: (b.recall_rating as number | null) ?? null,
        recallTouched: b.recall_rating_touched !== 0,
        values: values.get(id) ?? [],
        restPlannedSeconds: (b.rest_planned_seconds as number | null) ?? null,
        restActualSeconds: (b.rest_actual_seconds as number | null) ?? null,
        restActivity: (b.rest_activity as string | null) ?? null,
        restSkipped: b.rest_skipped === 1,
        restScreen: restScreen.has(id) || ((b.rest_screen_flags as number) ?? 0) > 0,
        distractions: distractions.get(id) ?? [],
        appSeconds: appSeconds.get(id) ?? {},
        stuck: marks.get(id)?.stuck ?? 0,
        resisted: marks.get(id)?.resisted ?? 0
      }
    })

    const sessions = (this.db.prepare('SELECT * FROM sessions').all() as Record<string, unknown>[]).map((s) => ({
      id: s.id as number,
      sittingId: s.sitting_id as number,
      lostShare: s.lost_share as number,
      distractionCount: s.distraction_count as number,
      distractedSeconds: s.distracted_seconds as number,
      longestStretchSeconds: s.longest_stretch_seconds as number,
      goal: (s.goal as string | null) ?? null,
      goalResult: (s.goal_result as StatsRaw['sessions'][number]['goalResult']) ?? null,
      windowSwitches: (s.window_switches as number) ?? 0
    }))

    const buildsOn = new Map<number, number[]>()
    for (const r of this.db.prepare('SELECT item_id, builds_on FROM item_builds_on').all() as { item_id: number; builds_on: number }[]) {
      const list = buildsOn.get(r.item_id) ?? []
      list.push(r.builds_on)
      buildsOn.set(r.item_id, list)
    }
    const items = (this.db.prepare('SELECT * FROM items').all() as Record<string, unknown>[]).map((i) => ({
      id: i.id as number,
      categoryId: i.category_id as number,
      name: i.name as string,
      color: i.color as string,
      priorKnowledge: (i.prior_knowledge as StatsRaw['items'][number]['priorKnowledge']) ?? null,
      hoursBefore: (i.hours_before as number) ?? 0,
      newField: i.new_field === null || i.new_field === undefined ? null : i.new_field === 1,
      buildsOn: buildsOn.get(i.id as number) ?? []
    }))
    const categories = (this.db.prepare('SELECT id, parent_id, name, color FROM categories').all() as { id: number; parent_id: number | null; name: string; color: string }[]).map(
      (c) => ({ id: c.id, parentId: c.parent_id, name: c.name, color: c.color })
    )

    const dayMap = new Map<string, RawValue[]>()
    for (const r of this.db.prepare('SELECT day, field_id, value, touched FROM day_log_values').all() as { day: string; field_id: number; value: string; touched: number }[]) {
      const list = dayMap.get(r.day) ?? []
      list.push({ fieldId: r.field_id, value: parse(r.value), touched: r.touched !== 0 })
      dayMap.set(r.day, list)
    }

    return {
      blocks,
      sessions,
      items,
      categories,
      schema: this.logs.schema(),
      dayValues: [...dayMap].map(([day, v]) => ({ day, values: v }))
    }
  }
}
