import { useState } from 'react'
import type { NoteKind } from '@core/notes'
import type { NotebookEntry, NotebookGroup } from '@core/notebook'
import type { Id } from '@core/types'
import { formatDate, t } from '../../i18n'
import { useLibrary } from '../../store/library'
import { useNotebook } from '../../store/notebook'
import { KindIcon, entryWords } from './parts'

interface Column { id: NoteKind | 'log'; label: string; has: (e: NotebookEntry) => boolean }
const COLUMNS: Column[] = [
  { id: 'note', label: 'Notes', has: (e) => e.source === 'note' },
  { id: 'question', label: 'Questions', has: (e) => e.source === 'question' },
  { id: 'key', label: 'Key points', has: (e) => e.source === 'key' },
  { id: 'log', label: 'From sessions', has: (e) => e.source !== 'note' && e.source !== 'question' && e.source !== 'key' }
]
const STEP = 40

/** The same notes pinned up on a wall. Everything stands in four columns; one kind spreads over the whole wall. */
export function Board({ entries, group, selected, showSubject, onSelect }: { entries: NotebookEntry[]; group: NotebookGroup; selected: string | null; showSubject: boolean; onSelect: (key: string) => void }): React.JSX.Element {
  const items = useLibrary((s) => s.items)
  const refresh = useNotebook((s) => s.refresh)
  const [drag, setDrag] = useState<NotebookEntry | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [shown, setShown] = useState<Record<string, number>>({})
  const item = (id: Id): { name: string; color: string } | undefined => items.find((i) => i.id === id)
  const run = async (fn: () => Promise<unknown>): Promise<void> => { try { setError(''); await fn(); await refresh() } catch (e) { setError(e instanceof Error ? e.message : String(e)) } }
  const move = (e: NotebookEntry, kind: NoteKind): Promise<void> => run(async () => {
    const note = e.noteId === null ? null : await window.api.invoke('notes:get', e.noteId)
    if (!note || note.kind === kind) return
    const { id, itemId, blockId, title, text, strokes, image, destination, answer } = note
    await window.api.invoke('notes:save', { id, itemId, blockId, title, text, strokes, image, destination, answer, kind }, false)
  })
  const card = (e: NotebookEntry): React.JSX.Element => {
    const { heading, rest } = entryWords(e)
    const movable = e.source === 'note' || e.source === 'question' || e.source === 'key'
    return (
      <article key={e.key} className="bd-card" data-kind={e.source} data-on={selected === e.key || undefined} data-drag={drag?.key === e.key || undefined} draggable={movable} style={{ '--c': item(e.itemId)?.color } as React.CSSProperties}
        onDragStart={(ev) => { setDrag(e); ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', e.key) }} onDragEnd={() => { setDrag(null); setOver(null) }}>
        <button type="button" className="bd-open" onClick={() => onSelect(e.key)}>
          <span dir="auto" className={`bd-title ${e.done ? 'line-through' : ''}`}>{heading}</span>
          {rest && <span dir="auto" className="bd-text">{rest}</span>}
          {e.answer && <span dir="auto" className="bd-answer">{e.answer}</span>}
          <span className="bd-meta">{showSubject && <span dir="auto">{item(e.itemId)?.name}</span>}{!movable && <KindIcon kind={e.source} size={16} />}<time>{formatDate(new Date(e.at), { day: 'numeric', month: 'short' })}</time></span>
        </button>
        {e.noteId !== null && movable && <button type="button" className="bd-pin" aria-pressed={e.pinned} title={t(e.pinned ? 'Unpin' : 'Pin')} aria-label={t(e.pinned ? 'Unpin' : 'Pin')} onClick={() => void run(() => window.api.invoke('notes:pin', e.noteId!, !e.pinned))}><KindIcon kind="pinned" size={16} /></button>}
      </article>
    )
  }
  const sorted = [...entries].sort((a, b) => Number(b.pinned) - Number(a.pinned))
  const more = (id: string, count: number): React.JSX.Element | false => count > (shown[id] ?? STEP) && <button type="button" className="bd-more" onClick={() => setShown((s) => ({ ...s, [id]: (s[id] ?? STEP) + STEP }))}>{t('Show more')}</button>
  return (
    <div className="bd">
      {error && <p role="alert" className="bd-error text-status-error">{error}</p>}
      {group === 'all' ? <div className="bd-cols">{COLUMNS.map((c) => {
        const list = sorted.filter(c.has), kind = c.id === 'log' ? null : c.id
        return (
          <section key={c.id} aria-label={t(c.label)} data-over={(over === c.id && kind !== null && drag?.source !== kind) || undefined}
            onDragOver={(ev) => { if (drag && kind) { ev.preventDefault(); if (over !== c.id) setOver(c.id) } }} onDragLeave={(ev) => { if (!ev.currentTarget.contains(ev.relatedTarget as Node)) setOver(null) }}
            onDrop={(ev) => { ev.preventDefault(); if (drag && kind) void move(drag, kind); setDrag(null); setOver(null) }}>
            <h2><KindIcon kind={kind ?? 'session'} /><span>{t(c.label)}</span><b>{list.length}</b></h2>
            <div>{list.slice(0, shown[c.id] ?? STEP).map(card)}{more(c.id, list.length)}{!list.length && <p className="bd-empty">{t(kind ? 'Drop a note here to change its kind.' : 'Recall and session notes land here.')}</p>}</div>
          </section>
        )
      })}</div> : <div className="bd-wall"><div>{sorted.slice(0, shown.wall ?? STEP).map(card)}</div>{more('wall', sorted.length)}</div>}
    </div>
  )
}
