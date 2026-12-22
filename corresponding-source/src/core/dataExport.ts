/** What a person can take out of the app for another program or an AI. Only main reads the data; this is the shape. */
export const EXPORT_PARTS = ['sessions', 'logs', 'notes', 'distractions', 'apps', 'camera'] as const
export type ExportPart = typeof EXPORT_PARTS[number]
export type ExportFormat = 'text' | 'json' | 'copy'
export interface ExportRequest { format: ExportFormat; days: number; parts: ExportPart[] }
export interface ExportPreview { sessions: number; notes: number; characters: number; start: string }
export const EXPORT_DEFAULT: ExportRequest = { format: 'text', days: 90, parts: ['sessions', 'logs', 'notes', 'distractions'] }

export interface ExportSession {
  id: number; subject: string; category: string; start: string; minutes: number; timer: string; targetMinutes: number | null
  goal: string | null; goalResult: string | null; recall: string | null; recallRating: number | null; toReview: string | null; restMinutes: number | null
  log?: Record<string, string>
}
export interface ExportNote { subject: string; kind: string; title: string; text: string; answer: string; updated: string }
export interface ExportDistraction { start: string; subject: string; what: string; seconds: number; source: string }
export interface ExportApp { day: string; app: string; minutes: number }
export interface ExportCamera { day: string; state: string; minutes: number }
export interface StudyExport {
  app: 'A14 Pomodoro'; exportedAt: string; from: string | null; to: string
  subjects: { name: string; category: string; sessions: number; hours: number }[]
  sessions?: ExportSession[]; days?: { day: string; answers: Record<string, string> }[]
  notes?: ExportNote[]; distractions?: ExportDistraction[]; apps?: ExportApp[]; camera?: ExportCamera[]
}

const cell = (value: unknown): string => value === null || value === undefined || value === '' ? '' : String(value).replace(/\r?\n/g, ' ').replaceAll('|', '\\|')
const table = (head: string[], rows: unknown[][]): string =>
  rows.length ? [`| ${head.join(' | ')} |`, `|${head.map(() => ' --- |').join('')}`, ...rows.map(row => `| ${row.map(cell).join(' | ')} |`)].join('\n') : 'Nothing in this period.'
const when = (iso: string): string => iso.slice(0, 16).replace('T', ' ')
const answers = (log: Record<string, string>): string => Object.entries(log).map(([question, answer]) => `${question}: ${answer}`).join('; ')

/** One readable document. English headings on purpose: the reader is usually a program; the person's own words stay as written. */
export function exportText(data: StudyExport): string {
  const out = [
    '# My study data from A14 Pomodoro',
    `Exported ${when(data.exportedAt)}. Period: ${data.from ? data.from.slice(0, 10) : 'everything'} to ${data.to.slice(0, 10)}. Times are local. Minutes are focused study time, without pauses.`,
    '## Subjects', table(['Subject', 'Group', 'Sessions', 'Focused hours'], data.subjects.map(s => [s.name, s.category, s.sessions, s.hours]))
  ]
  if (data.sessions) {
    out.push('## Sessions', table(['Start', 'Subject', 'Minutes', 'Timer', 'Goal', 'Goal result', 'Recall rating (1 to 5)', 'Rest minutes'],
      data.sessions.map(s => [when(s.start), s.subject, s.minutes, s.timer, s.goal, s.goalResult, s.recallRating, s.restMinutes])))
    const written = data.sessions.filter(s => s.recall || s.toReview)
    if (written.length) out.push('## What I recalled after sessions', written.map(s => `### ${when(s.start)}, ${s.subject}\n${[s.recall, s.toReview && `To review: ${s.toReview}`].filter(Boolean).join('\n\n')}`).join('\n\n'))
    const logged = data.sessions.filter(s => s.log && Object.keys(s.log).length)
    if (logged.length) out.push('## Session logs', logged.map(s => `- ${when(s.start)}, ${s.subject}: ${answers(s.log!)}`).join('\n'))
  }
  if (data.days?.length) out.push('## Daily check-ins', data.days.map(d => `- ${d.day}: ${answers(d.answers)}`).join('\n'))
  if (data.distractions) out.push('## Distractions', table(['Start', 'Subject', 'What', 'Seconds', 'Noticed by'], data.distractions.map(d => [when(d.start), d.subject, d.what, d.seconds, d.source])))
  if (data.apps) out.push('## Apps used while studying', table(['Day', 'App', 'Minutes'], data.apps.map(a => [a.day, a.app, a.minutes])))
  if (data.camera) out.push('## Desk Check', table(['Day', 'State', 'Minutes'], data.camera.map(c => [c.day, c.state, c.minutes])))
  if (data.notes) out.push('## Notes', data.notes.length ? data.notes.map(n => `### ${n.title || 'Untitled'} (${n.subject}, ${n.kind}, ${n.updated.slice(0, 10)})\n${[n.text, n.answer && `Answer: ${n.answer}`].filter(Boolean).join('\n\n')}`).join('\n\n') : 'Nothing in this period.')
  return out.join('\n\n') + '\n'
}
