import { useCallback, useEffect, useRef, useState } from 'react'
import { EMPTY_DESTINATION, type NoteInput, type NoteKind, type StudyNote } from '@core/notes'
import type { NotebookEntry } from '@core/notebook'
import type { Id } from '@core/types'
import { formatDate, formatTime, t } from '../../i18n'
import { useBlocks } from '../../store/blocks'
import { useLibrary } from '../../store/library'
import { useNotebook } from '../../store/notebook'
import { useSession } from '../../store/session'
import { useUi } from '../../store/ui'
import { confirmAction } from '../appDialogs'
import { NotesEditor } from '../NotesEditor'
import { Button, inputBase } from '../ui'
import { KindIcon, KindPicker, SOURCE_LABEL, entryHeading } from './parts'

const message = (e: unknown): string => (e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e))

/** Save shortly after typing stops, and at once when the page is left. */
function useAutosave<T>(value: T, save: (v: T) => Promise<void>, clean: T): { state: '' | 'saving' | 'saved' | 'failed'; error: string } {
  const [status, setStatus] = useState<{ state: '' | 'saving' | 'saved' | 'failed'; error: string }>({ state: '', error: '' })
  const saved = useRef(JSON.stringify(clean))
  const latest = useRef({ value, save })
  latest.current = { value, save }
  const queue = useRef(Promise.resolve())
  const flush = useCallback((quiet = false): void => {
    const { value: v, save: run } = latest.current
    const text = JSON.stringify(v)
    if (text === saved.current) return
    const before = saved.current
    saved.current = text
    if (!quiet) setStatus({ state: 'saving', error: '' })
    queue.current = queue.current.then(() => run(v)).then(
      () => { if (!quiet) setStatus({ state: 'saved', error: '' }) },
      (e) => { if (saved.current === text) saved.current = before; if (!quiet) setStatus({ state: 'failed', error: message(e) }) }
    )
  }, [])
  const key = JSON.stringify(value)
  useEffect(() => {
    if (key === saved.current) return
    const timer = setTimeout(() => flush(), 600)
    return () => clearTimeout(timer)
  }, [key, flush])
  useEffect(() => {
    // Closing the window waits until the last words are written.
    const hold = (e: BeforeUnloadEvent): void => { if (JSON.stringify(latest.current.value) !== saved.current) { flush(); e.preventDefault() } }
    window.addEventListener('beforeunload', hold)
    return () => { window.removeEventListener('beforeunload', hold); flush(true) }
  }, [flush])
  return status
}

function Status({ status }: { status: { state: string; error: string } }): React.JSX.Element {
  return <span role="status" className={status.state === 'failed' ? 'text-status-error' : 'text-muted'}>{status.state === 'failed' ? status.error : status.state === 'saving' ? t('Saving…') : status.state === 'saved' ? t('Saved') : ''}</span>
}

/** A saved note, edited in place. */
function SavedNote({ note, entry }: { note: StudyNote; entry: NotebookEntry }): React.JSX.Element {
  const [draft, setDraft] = useState({ title: note.title, text: note.text, answer: note.answer, kind: note.kind })
  const [drawing, setDrawing] = useState(false)
  const [error, setError] = useState('')
  const input = useCallback((d: typeof draft): NoteInput => ({ id: note.id, itemId: note.itemId, blockId: note.blockId, strokes: note.strokes, image: note.image, destination: note.destination, ...d }), [note])
  const status = useAutosave(draft, async (d) => { await window.api.invoke('notes:save', input(d), false) }, { title: note.title, text: note.text, answer: note.answer, kind: note.kind })
  const patch = (p: Partial<typeof draft>): void => setDraft((d) => ({ ...d, ...p }))
  const run = async (fn: () => Promise<unknown>): Promise<void> => { try { setError(''); await fn() } catch (e) { setError(message(e)) } }
  const remove = async (): Promise<void> => {
    if (!await confirmAction(t('Delete this note from A14 Pomodoro? Exported copies are kept.'), 'Delete note', 'Delete note?', true)) return
    await run(() => window.api.invoke('notes:delete', note.id))
  }
  return (
    <>
      <div className="nb-tools">
        <KindPicker value={draft.kind} onChange={(kind: NoteKind) => patch({ kind })} />
        <span className="flex-1" />
        <Status status={status} />
        <button type="button" className="nb-tool" aria-pressed={entry.pinned} title={t(entry.pinned ? 'Unpin' : 'Pin')} aria-label={t(entry.pinned ? 'Unpin' : 'Pin')} onClick={() => void run(() => window.api.invoke('notes:pin', note.id, !entry.pinned))}><KindIcon kind="pinned" /></button>
      </div>
      <input dir="auto" className="nb-title" aria-label={t('Note title')} placeholder={t('Title')} maxLength={200} value={draft.title} onChange={(e) => patch({ title: e.target.value })} />
      <textarea dir="auto" spellCheck className="nb-paper nb-body" aria-label={t('Study note text')} placeholder={t(draft.kind === 'question' ? 'What should you be able to answer?' : 'Write in your own words')} value={draft.text} onChange={(e) => patch({ text: e.target.value })} />
      {draft.kind === 'question' && <label className="nb-answer"><span>{t('Answer')}</span><textarea dir="auto" spellCheck className="nb-paper" placeholder={t('The answer, or leave it for later')} value={draft.answer} onChange={(e) => patch({ answer: e.target.value })} /></label>}
      {note.image && <img className="nb-drawing" src={note.image} alt={t('Drawing')} />}
      {error && <p role="alert" className="text-status-error">{error}</p>}
      <div className="nb-foot">
        <Button size="sm" onClick={() => setDrawing(true)}>{t(note.image ? 'Edit drawing' : 'Draw or send to Obsidian')}</Button>
        <Button size="sm" onClick={() => void run(() => window.api.invoke('notes:copy', input(draft), false))}>{t('Copy text')}</Button>
        {note.link && <Button size="sm" onClick={() => void run(() => window.api.invoke('shell:open', note.link!))}>{t('Open external note')}</Button>}
        <span className="flex-1" />
        <Button size="sm" variant="danger" onClick={() => void remove()}>{t('Delete note')}</Button>
      </div>
      {drawing && <NotesEditor itemId={note.itemId} note={{ ...note, ...draft }} onClose={() => setDrawing(false)} />}
    </>
  )
}

/** Recall kept on a session: it can be corrected here and changes there too. */
function RecallText({ entry, image, locked }: { entry: NotebookEntry; image: string | null; locked: boolean }): React.JSX.Element {
  const [text, setText] = useState(entry.text)
  const status = useAutosave(text, async (v) => { await window.api.invoke('history:updateBlock', entry.blockId!, { recallText: v }) }, entry.text)
  return (
    <>
      <div className="nb-tools"><span className="text-muted">{t('What you wrote from memory after the session')}</span><span className="flex-1" /><Status status={status} /></div>
      <textarea dir="auto" spellCheck readOnly={locked} className="nb-paper nb-body" aria-label={t('Recall')} value={text} onChange={(e) => setText(e.target.value)} />
      {image && <img className="nb-drawing" src={image} alt={t('Drawing')} />}
    </>
  )
}

function PlainText({ entry }: { entry: NotebookEntry }): React.JSX.Element {
  const setReviewDone = useBlocks((s) => s.setReviewDone)
  const refresh = useNotebook((s) => s.refresh)
  return (
    <>
      <p dir="auto" className={`nb-paper nb-plain ${entry.done ? 'text-muted line-through' : ''}`}>{entry.text || entryHeading(entry)}</p>
      {entry.source === 'review' && entry.blockId !== null && (
        <div className="nb-foot"><Button size="sm" variant={entry.done ? 'quiet' : 'primary'} onClick={() => void setReviewDone(entry.blockId!, !entry.done).then(refresh)}>{t(entry.done ? 'Mark as not done' : 'Mark as done')}</Button></div>
      )}
    </>
  )
}

/** One entry, with where it came from and what else was written in the same session. */
export function NoteReader({ entry, onSelect }: { entry: NotebookEntry; onSelect: (key: string) => void }): React.JSX.Element {
  const item = useLibrary((s) => s.items.find((i) => i.id === entry.itemId))
  const siblings = useNotebook((s) => s.entries).filter((e) => entry.sessionId !== null && e.sessionId === entry.sessionId && e.key !== entry.key)
  const finished = useBlocks((s) => s.blocks).some((b) => b.sessionId === entry.sessionId)
  const workflow = useSession((s) => s.state)
  const locked = workflow.running?.sessionId === entry.sessionId || workflow.finished.some((f) => f.sessionId === entry.sessionId)
  const [note, setNote] = useState<StudyNote | null>(null)
  const [error, setError] = useState('')
  // Read once per opened note, and again only when its drawing changed elsewhere.
  useEffect(() => {
    if (!entry.noteId) return
    let live = true
    void window.api.invoke('notes:get', entry.noteId).then((n) => { if (live) setNote(n) }).catch((e) => { if (live) setError(message(e)) })
    return () => { live = false }
  }, [entry.noteId, entry.drawing])
  const at = new Date(entry.at)
  return (
    <article className="nb-reader">
      <header className="nb-origin">
        <KindIcon kind={entry.source} size={20} />
        <span className="font-semibold">{t(SOURCE_LABEL[entry.source])}</span>
        <button type="button" className="nb-subject" onClick={() => useUi.getState().openSubject(entry.itemId, 'notes')}><i style={{ background: item?.color }} /><span dir="auto">{item?.name ?? t('Deleted subject')}</span></button>
        <span className="text-muted">{formatDate(at, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · {formatTime(at, { hour: '2-digit', minute: '2-digit' })}</span>
        <span className="flex-1" />
        {finished && entry.sessionId !== null && <Button size="sm" onClick={() => useUi.getState().openHistorySession(entry.sessionId!)}>{t('Open session')}</Button>}
      </header>
      {error && <p role="alert" className="text-status-error">{error}</p>}
      {entry.source === 'recall' && entry.blockId !== null
        ? <RecallText key={entry.key} entry={entry} image={note?.image ?? null} locked={locked} />
        : entry.noteId ? note && <SavedNote key={note.id} note={note} entry={entry} /> : <PlainText entry={entry} />}
      {!!siblings.length && (
        <section className="nb-siblings">
          <h3>{t('From the same session')}</h3>
          <ul>{siblings.map((e) => <li key={e.key}><button type="button" onClick={() => onSelect(e.key)}><KindIcon kind={e.source} size={16} /><span dir="auto">{entryHeading(e)}</span></button></li>)}</ul>
        </section>
      )}
    </article>
  )
}

/** A new note written outside a session. */
export function NewNote({ itemId, onSaved, onCancel }: { itemId: Id | null; onSaved: (id: string) => void; onCancel: () => void }): React.JSX.Element {
  const items = useLibrary((s) => s.items).filter((i) => !i.archived)
  const [subject, setSubject] = useState<Id | null>(itemId ?? items[0]?.id ?? null)
  const [kind, setKind] = useState<NoteKind>('note')
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (): Promise<void> => {
    if (subject === null || busy || (!title.trim() && !text.trim())) return
    setBusy(true)
    try {
      const saved = await window.api.invoke('notes:save', { id: crypto.randomUUID(), itemId: subject, blockId: null, title: title.trim(), text, strokes: [], image: null, destination: EMPTY_DESTINATION, kind, answer: kind === 'question' ? answer : '' }, false)
      await useNotebook.getState().refresh()
      onSaved(saved.id)
    } catch (e) { setError(message(e)); setBusy(false) }
  }
  return (
    <article className="nb-reader" onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); void save() } }}>
      <header className="nb-origin">
        <span className="font-semibold">{t('New note')}</span>
        <select aria-label={t('Subject')} className={`${inputBase} max-w-72`} value={subject ?? ''} onChange={(e) => setSubject(Number(e.target.value))}>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
      </header>
      <div className="nb-tools"><KindPicker value={kind} onChange={setKind} /></div>
      <input autoFocus dir="auto" className="nb-title" aria-label={t('Note title')} placeholder={t('Title')} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea dir="auto" spellCheck className="nb-paper nb-body" aria-label={t('Study note text')} placeholder={t(kind === 'question' ? 'What should you be able to answer?' : 'Write in your own words')} value={text} onChange={(e) => setText(e.target.value)} />
      {kind === 'question' && <label className="nb-answer"><span>{t('Answer')}</span><textarea dir="auto" className="nb-paper" placeholder={t('The answer, or leave it for later')} value={answer} onChange={(e) => setAnswer(e.target.value)} /></label>}
      {error && <p role="alert" className="text-status-error">{error}</p>}
      <div className="nb-foot"><span className="flex-1" /><Button onClick={onCancel}>{t('Cancel')}</Button><Button variant="primary" disabled={busy || subject === null || (!title.trim() && !text.trim())} onClick={() => void save()}>{t('Save note')}</Button></div>
    </article>
  )
}
