import type { ExportPart, ExportSession, StudyExport } from '@core/dataExport'
import { DESK_LABEL, type DeskState } from '@core/deskCheck'
import type { Db } from '../db/database'

interface Field { key: string | null; label: string; options: string; scale: string | null }
const parse = (text: string | null): unknown => { try { return text === null ? null : JSON.parse(text) } catch { return null } }

/** A stored answer as the words the person picked. */
function answer(field: Field, stored: string): string {
  const value = parse(stored), options = parse(field.options), scale = parse(field.scale) as { min: number; max: number; labels: string[] } | null
  const label = (id: unknown): string => (Array.isArray(options) ? (options as { id: string; label: string }[]).find(o => o.id === id)?.label : undefined) ?? String(id)
  if (value === null || value === '' || Array.isArray(value) && !value.length) return ''
  if (Array.isArray(value)) return value.map(label).join(', ')
  if (typeof value === 'number') {
    const word = scale && scale.labels.length === scale.max - scale.min + 1 ? scale.labels[value - scale.min] : undefined
    return scale?.labels.length ? `${value}/${scale.max}${word ? ` (${word})` : ''}` : String(value)
  }
  if (typeof value === 'object') {
    const p = value as { amount?: number | null; unit?: string; from?: number | null; to?: number | null }
    return p.amount == null ? '' : `${p.amount} ${p.unit ?? ''}${p.from != null && p.to != null ? ` (${p.from} to ${p.to})` : ''}`.trim()
  }
  return label(value)
}

const local = (iso: string): string => { const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 19) }
const minutes = (seconds: number | null): number | null => seconds === null ? null : Math.round(seconds / 6) / 10

/** Read-only. Window titles are never included: they can hold private text from other programs. */
export function collectExport(db: Db, days: number, parts: ExportPart[], now = new Date()): StudyExport {
  const from = days > 0 ? new Date(now.getTime() - days * 86_400_000).toISOString() : null, since = from ?? ''
  const has = (part: ExportPart): boolean => parts.includes(part)
  const out: StudyExport = {
    app: 'A14 Pomodoro', exportedAt: local(now.toISOString()), from: from && local(from), to: local(now.toISOString()),
    subjects: db.prepare(`SELECT i.name, c.name AS category, count(b.id) AS sessions, round(coalesce(sum(b.focus_seconds),0)/3600.0,2) AS hours
      FROM items i JOIN categories c ON c.id=i.category_id LEFT JOIN blocks b ON b.item_id=i.id AND b.focus_ended_at IS NOT NULL AND b.focus_started_at>=?
      GROUP BY i.id ORDER BY hours DESC, i.name`).all(since) as StudyExport['subjects']
  }
  if (has('sessions') || has('logs')) {
    const rows = db.prepare(`SELECT b.id, i.name AS subject, c.name AS category, b.focus_started_at AS start, b.focus_seconds, b.timer_mode, b.target_seconds,
        s.goal, s.goal_result, b.recall_text, b.recall_rating, b.to_review_text, b.rest_actual_seconds
      FROM blocks b JOIN items i ON i.id=b.item_id JOIN categories c ON c.id=i.category_id LEFT JOIN sessions s ON s.id=b.session_id
      WHERE b.focus_ended_at IS NOT NULL AND b.focus_started_at>=? ORDER BY b.focus_started_at`).all(since) as Record<string, never>[]
    out.sessions = rows.map((r): ExportSession => ({
      id: r.id, subject: r.subject, category: r.category, start: local(r.start), minutes: minutes(r.focus_seconds) ?? 0, timer: r.timer_mode, targetMinutes: minutes(r.target_seconds),
      goal: r.goal, goalResult: r.goal_result, recall: r.recall_text, recallRating: r.recall_rating, toReview: r.to_review_text, restMinutes: minutes(r.rest_actual_seconds)
    }))
  }
  if (has('logs')) {
    const fields = 'f.key, f.label, f.options, f.scale', byId = new Map(out.sessions!.map(s => [s.id, s]))
    for (const row of db.prepare(`SELECT v.block_id, v.value, ${fields} FROM block_log_values v JOIN log_fields f ON f.id=v.field_id JOIN blocks b ON b.id=v.block_id
      WHERE v.touched=1 AND b.focus_started_at>=? ORDER BY v.block_id, f.sort_order`).iterate(since) as Iterable<Field & { block_id: number; value: string }>) {
      const session = byId.get(row.block_id), text = answer(row, row.value)
      if (session && text) (session.log ??= {})[row.label] = text
    }
    const daily = new Map<string, Record<string, string>>()
    for (const row of db.prepare(`SELECT v.day, v.value, ${fields} FROM day_log_values v JOIN log_fields f ON f.id=v.field_id WHERE v.touched=1 AND v.day>=? ORDER BY v.day, f.sort_order`).iterate(since.slice(0, 10)) as Iterable<Field & { day: string; value: string }>) {
      const text = answer(row, row.value)
      if (text) daily.set(row.day, { ...daily.get(row.day), [row.label]: text })
    }
    out.days = [...daily].map(([day, answers]) => ({ day, answers }))
  }
  if (has('notes')) out.notes = (db.prepare(`SELECT i.name AS subject, n.kind, n.title, n.text, n.answer, n.updated_at AS updated FROM study_notes n JOIN items i ON i.id=n.item_id
    WHERE n.updated_at>=? ORDER BY n.updated_at`).all(since) as NonNullable<StudyExport['notes']>).map(n => ({ ...n, updated: local(n.updated) }))
  if (has('distractions')) out.distractions = (db.prepare(`SELECT d.started_at AS start, i.name AS subject, d.kind, d.app_name AS app, round(coalesce(d.duration_seconds,0)) AS seconds, d.source
    FROM distractions d JOIN blocks b ON b.id=d.block_id JOIN items i ON i.id=b.item_id WHERE d.confirmed=1 AND d.started_at>=? ORDER BY d.started_at`).all(since) as { start: string; subject: string; kind: string; app: string | null; seconds: number; source: string }[])
    .map(d => ({ start: local(d.start), subject: d.subject, what: d.app ? `${d.kind}: ${d.app}` : d.kind, seconds: d.seconds, source: d.source }))
  const perDay = (sql: string): { day: string; name: string; minutes: number }[] => db.prepare(sql).all(since) as never
  const spent = "round(sum((julianday(w.ended_at)-julianday(w.started_at))*1440),1)"
  if (has('apps')) out.apps = perDay(`SELECT date(w.started_at,'localtime') AS day, w.process_name AS name, ${spent} AS minutes FROM window_activity w WHERE w.ended_at IS NOT NULL AND w.started_at>=? GROUP BY 1,2 HAVING minutes>0 ORDER BY 1, 3 DESC`)
    .map(r => ({ day: r.day, app: r.name, minutes: r.minutes }))
  if (has('camera')) out.camera = perDay(`SELECT date(w.started_at,'localtime') AS day, w.state AS name, ${spent} AS minutes FROM presence_log w WHERE w.ended_at IS NOT NULL AND w.started_at>=? GROUP BY 1,2 HAVING minutes>0 ORDER BY 1, 3 DESC`)
    .map(r => ({ day: r.day, state: DESK_LABEL[r.name as DeskState] ?? r.name, minutes: r.minutes }))
  if (!has('sessions')) out.sessions = out.sessions?.filter(s => s.log).map(s => ({ ...s, recall: null, toReview: null }))
  return out
}
