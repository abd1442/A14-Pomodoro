// The notebook: everything written while studying, in one list. Saved notes,
// recall pages, session notes, review marks and stuck notes keep their own
// storage; this is the shared view of them. Pure functions only.
import type { Id, IsoUtc } from './types'
import type { NoteKind } from './notes'

export type NotebookSource = NoteKind | 'recall' | 'session' | 'review' | 'stuck'

export interface NotebookEntry {
  key: string
  source: NotebookSource
  /** The saved note behind this entry; null for text kept on the session itself. */
  noteId: string | null
  itemId: Id
  blockId: Id | null
  sessionId: Id | null
  at: IsoUtc
  title: string
  text: string
  answer: string
  drawing: boolean
  pinned: boolean
  /** A review mark that was ticked off. */
  done: boolean
  /** Review box, 0 (new) to 5, and when the card is due again. */
  box: number
  dueAt: IsoUtc | null
}

export type NotebookGroup = 'all' | 'pinned' | NotebookSource

export function filterNotebook(entries: NotebookEntry[], f: { group: NotebookGroup; itemId: Id | null; query: string }): NotebookEntry[] {
  const words = f.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  return entries.filter((e) => {
    if (f.itemId !== null && e.itemId !== f.itemId) return false
    if (f.group === 'pinned' ? !e.pinned : f.group !== 'all' && e.source !== f.group) return false
    if (!words.length) return true
    const text = `${e.title}\n${e.text}\n${e.answer}`.toLocaleLowerCase()
    return words.every((w) => text.includes(w))
  })
}

/** Leitner boxes: a card that is recalled moves up a box and waits longer; a miss returns to the first. */
const BOX_DAYS = [0, 1, 3, 7, 16, 35] as const
export type ReviewGrade = 'again' | 'partly' | 'got'

export function nextReview(box: number, grade: ReviewGrade, now: number): { box: number; dueAt: IsoUtc } {
  const next = grade === 'got' ? Math.min(BOX_DAYS.length - 1, box + 1) : grade === 'partly' ? Math.max(1, box) : 0
  // A missed card comes back in ten minutes, so the same sitting can repair it.
  const wait = next === 0 ? 10 * 60_000 : BOX_DAYS[next] * 86_400_000
  return { box: next, dueAt: new Date(now + wait).toISOString() }
}

/** Questions and key points whose turn has come, longest waiting first. */
export function dueCards(entries: NotebookEntry[], now: number): NotebookEntry[] {
  return entries
    .filter((e) => (e.source === 'question' || e.source === 'key') && e.noteId !== null && (e.dueAt === null || Date.parse(e.dueAt) <= now))
    .sort((a, b) => Date.parse(a.dueAt ?? a.at) - Date.parse(b.dueAt ?? b.at))
}

export interface ClozePart {
  text: string
  hidden: boolean
}

/** Hide a few of the longest words of a key point, so it can be rebuilt from memory. */
export function cloze(text: string, limit = 4): ClozePart[] {
  const parts = text.split(/([\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*)/u)
  const words = parts.map((p, i) => ({ p, i })).filter(({ p, i }) => i % 2 === 1 && (p.length >= 5 || /^\p{N}/u.test(p)))
  const count = Math.min(limit, Math.max(1, Math.ceil(words.length / 4)))
  const seen = new Set<string>()
  const picked = new Set<number>()
  for (const { p, i } of [...words].sort((a, b) => b.p.length - a.p.length || a.i - b.i)) {
    if (picked.size >= count) break
    const k = p.toLocaleLowerCase()
    if (seen.has(k)) continue
    seen.add(k)
    picked.add(i)
  }
  return parts.map((p, i) => ({ text: p, hidden: picked.has(i) })).filter((p) => p.text !== '')
}

/** A title for a quick note: its first line, kept short. */
export function noteTitle(text: string): string {
  const line = text.split(/\r?\n/).find((l) => l.trim())?.trim() ?? ''
  return line.length > 80 ? `${line.slice(0, 79).trimEnd()}…` : line
}
