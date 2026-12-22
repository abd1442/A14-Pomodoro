import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { dueCards, type NotebookEntry, type NotebookGroup, type ReviewGrade } from '@core/notebook'
import { addDays, parseDayStart, studyDayKey } from '@core/studyDay'
import type { Id } from '@core/types'
import { formatDate, formatTime, t } from '../../i18n'
import { useLibrary } from '../../store/library'
import { useNotebook } from '../../store/notebook'
import { useSettings } from '../../store/session'
import { useToday } from '../../store/studyDay'
import { useUi } from '../../store/ui'
import { Divider, usePane } from '../Split'
import { Button } from '../ui'
import { Board } from './Board'
import { NewNote, NoteReader } from './NoteReader'
import { ReviewCard } from './ReviewCard'
import { KindIcon, SOURCE_LABEL, entryWords } from './parts'

const GROUPS: NotebookGroup[] = ['all', 'pinned', 'note', 'question', 'key', 'recall', 'session', 'review', 'stuck']
const groupLabel = (g: NotebookGroup): string => (g === 'all' ? 'Everything' : g === 'pinned' ? 'Pinned' : SOURCE_LABEL[g])

/** The deck of due questions and key points. Each card leaves once graded. */
function Review({ cards, onClose }: { cards: NotebookEntry[]; onClose: () => void }): React.JSX.Element {
  // The deck is fixed when it opens, so grading cannot reshuffle what is on screen.
  const [deck] = useState(cards)
  const [at, setAt] = useState(0)
  const [tally, setTally] = useState({ got: 0, partly: 0, again: 0 })
  const [error, setError] = useState('')
  const card = deck[at]
  const grade = async (g: ReviewGrade): Promise<void> => {
    try {
      await window.api.invoke('notes:review', card.noteId!, g)
      setTally((s) => ({ ...s, [g]: s[g] + 1 }))
      setAt((n) => n + 1)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  return (
    <section className="nb-review" aria-label={t('Review')}>
      <div className="nb-review-bar" role="progressbar" aria-valuemin={0} aria-valuemax={deck.length} aria-valuenow={at}>{deck.map((c, i) => <i key={c.key} data-state={i < at ? 'done' : i === at ? 'now' : undefined} />)}</div>
      {error && <p role="alert" className="text-status-error">{error}</p>}
      {card
        ? <ReviewCard key={card.key} entry={card} onGrade={(g) => void grade(g)} />
        : <div className="rc rc-done"><h2>{t('That is all for now')}</h2>
            <div className="rc-tally"><p data-grade="got"><b>{tally.got}</b>{t('Got it')}</p><p data-grade="partly"><b>{tally.partly}</b>{t('Partly')}</p><p data-grade="again"><b>{tally.again}</b>{t('Missed it')}</p></div>
            <p className="text-muted">{t('Cards you knew wait longer before they return. Missed cards return soon.')}</p>
            <Button variant="primary" onClick={onClose}>{t('Back to notes')}</Button></div>}
      {card && <Button variant="ghost" className="self-center" onClick={onClose}>{t('Stop here')}</Button>}
    </section>
  )
}

/** Every note in a list with a reader beside it. */
export function Notebook(): React.JSX.Element {
  const { entries, loaded, error, open } = useNotebook()
  const items = useLibrary((s) => s.items)
  const view = useUi((s) => s.notesView)
  const set = useUi((s) => s.setNotesView)
  const [writing, setWriting] = useState(false)
  const [count, setCount] = useState(80)
  const listWidth = usePane('notes-list', 400)
  const railWidth = usePane('notes-rail', 232)
  const dayStart = useSettings((s) => s.settings.dayStart)
  const today = useToday()
  const layout = useSettings((s) => s.settings.notesLayout)
  const setSetting = useSettings((s) => s.set)
  const readerWidth = usePane('notes-reader', 520)
  useEffect(() => { open() }, [open])
  useEffect(() => setCount(80), [view.group, view.itemId, view.query])

  const deferredQuery = useDeferredValue(view.query)
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items])
  const searchText = useMemo(() => new Map(entries.map((e) => [e.key, `${e.title}\n${e.text}\n${e.answer}`.toLocaleLowerCase()])), [entries])
  const scoped = useMemo(() => (view.itemId === null ? entries : entries.filter((e) => e.itemId === view.itemId)), [entries, view.itemId])
  const found = useMemo(() => {
    const words = deferredQuery.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
    return scoped.filter((e) => {
      if (view.group === 'pinned' ? !e.pinned : view.group !== 'all' && e.source !== view.group) return false
      if (!words.length) return true
      const text = searchText.get(e.key) ?? ''
      return words.every((w) => text.includes(w))
    })
  }, [scoped, view.group, deferredQuery, searchText])
  const due = useMemo(() => dueCards(scoped, Date.now()), [scoped])
  const counts = useMemo(() => {
    const m = new Map<NotebookGroup, number>(GROUPS.map((g) => [g, 0]))
    m.set('all', scoped.length)
    for (const e of scoped) {
      if (e.pinned) m.set('pinned', (m.get('pinned') ?? 0) + 1)
      m.set(e.source, (m.get(e.source) ?? 0) + 1)
    }
    return m
  }, [scoped])
  const perItem = useMemo(() => { const m = new Map<Id, number>(); for (const e of entries) m.set(e.itemId, (m.get(e.itemId) ?? 0) + 1); return m }, [entries])
  const board = layout === 'board'
  // The list always has a note open; the board stays clear until one is picked.
  const selected = entries.find((e) => e.key === view.selected) ?? (board ? undefined : found[0])
  const boundary = parseDayStart(dayStart)
  const days = useMemo(() => {
    const m = new Map<string, NotebookEntry[]>()
    for (const e of found.slice(0, count)) { const d = studyDayKey(new Date(e.at), boundary); const own = m.get(d); if (own) own.push(e); else m.set(d, [e]) }
    return [...m]
  }, [found, count, dayStart]) // eslint-disable-line react-hooks/exhaustive-deps
  const dayName = (d: string): string => (d === today ? t('Today') : d === addDays(today, -1) ? t('Yesterday') : formatDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))
  const color = (id: Id): string | undefined => itemById.get(id)?.color
  const select = (key: string): void => { setWriting(false); set({ selected: key }) }

  const head = (
    <header className="nb-head">
      <h1>{t('Notes')}</h1>
      <input dir="auto" type="search" className="nb-search" aria-label={t('Search notes…')} placeholder={t('Search notes…')} value={view.query} onChange={(e) => set({ query: e.target.value })} />
      <div className="nb-layout" role="group" aria-label={t('Browse notes as')}>
        {(['list', 'board'] as const).map((l) => <button key={l} type="button" aria-pressed={layout === l && !view.reviewing} onClick={() => { void setSetting('notesLayout', l); set({ reviewing: false, ...(l === 'board' ? { selected: null } : {}) }) }}>
          <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">{l === 'list' ? <path d="M3 4h14v12H3zM8 4v12M8 8h9M8 12h9" /> : <path d="M3 3h6v8H3zM11 3h6v5h-6zM3 13h6v4H3zM11 10h6v7h-6z" />}</svg>{t(l === 'list' ? 'List' : 'Board')}
        </button>)}
      </div>
      <span className="flex-1" />
      {!view.reviewing && <Button disabled={!due.length} title={due.length ? undefined : t('Questions and key points return here when it is time to recall them.')} onClick={() => set({ reviewing: true })}>{due.length ? t('Review {count} cards', { count: due.length }) : t('Nothing to review')}</Button>}
      <Button variant="primary" onClick={() => { set({ reviewing: false }); setWriting(true) }}>{t('New note')}</Button>
    </header>
  )
  if (view.reviewing && loaded) return <div className="nb">{head}<Review cards={due} onClose={() => set({ reviewing: false })} /></div>
  return (
    <div className="nb">
      {head}
      {error && <p role="alert" className="px-6 text-status-error">{error}</p>}
      <div className="nb-panes">
        <nav className="nb-rail" style={{ width: railWidth }} aria-label={t('Notes filters')}>
          <ul>{GROUPS.filter((g) => g === 'all' || counts.get(g)! > 0 || g === view.group).map((g) => <li key={g}><button type="button" aria-pressed={view.group === g} onClick={() => set({ group: g, selected: null })}><KindIcon kind={g} /><span>{t(groupLabel(g))}</span><b>{counts.get(g)}</b></button></li>)}</ul>
          <h2>{t('Subjects')}</h2><ul>
            <li><button type="button" aria-pressed={view.itemId === null} onClick={() => set({ itemId: null, selected: null })}><i className="nb-dot nb-dot-all" /><span>{t('All subjects')}</span><b>{entries.length}</b></button></li>
            {items.filter((i) => perItem.has(i.id)).sort((a, b) => perItem.get(b.id)! - perItem.get(a.id)!).map((i) => <li key={i.id}><button type="button" aria-pressed={view.itemId === i.id} onClick={() => set({ itemId: i.id, selected: null })}><i className="nb-dot" style={{ background: i.color }} /><span dir="auto">{i.name}</span><b>{perItem.get(i.id)}</b></button></li>)}
          </ul>
        </nav>
        <Divider id="notes-rail" initial={232} min={180} max={340} side="start" />
        {board && loaded && found.length > 0
          ? <Board entries={found} group={view.group} selected={writing ? null : selected?.key ?? null} showSubject={view.itemId === null} onSelect={(key) => { setWriting(false); set({ selected: key === view.selected && !writing ? null : key }) }} />
          : <><div className="nb-list" style={{ width: listWidth }}>
          {!loaded ? <p role="status" className="p-5 text-muted">{t('Loading notes…')}</p> : !found.length
            ? <div className="nb-none"><KindIcon kind={view.group} size={40} /><p>{t(entries.length ? 'No saved notes match.' : 'Nothing written yet. Start a session and write beside the timer.')}</p></div>
            : days.map(([day, list]) => <section key={day}><h2>{dayName(day)}</h2>{list.map((e) => {
                const { heading, rest } = entryWords(e)
                return <button key={e.key} type="button" className="nb-row" aria-current={!writing && selected?.key === e.key ? 'true' : undefined} style={{ '--nb-tint': color(e.itemId) } as React.CSSProperties} onClick={() => select(e.key)}>
                  <KindIcon kind={e.source} />
                  <span className="nb-row-main"><span dir="auto" className={`nb-row-title ${e.done ? 'line-through' : ''}`}>{heading}</span>{rest && <span dir="auto" className="nb-row-text">{rest}</span>}<span className="nb-row-meta"><i className="nb-dot" /><span dir="auto">{itemById.get(e.itemId)?.name}</span><time>{formatTime(new Date(e.at), { hour: '2-digit', minute: '2-digit' })}</time></span></span>
                </button>
              })}</section>)}
          {found.length > count && <Button className="m-4" onClick={() => setCount((n) => n + 80)}>{t('Show more')}</Button>}
        </div>
        <Divider id="notes-list" initial={400} min={280} max={620} side="start" /></>}
        {(!board || !found.length || writing || selected) && <>
        {board && found.length > 0 && <Divider id="notes-reader" initial={520} min={360} max={860} side="end" />}
        <div className="nb-main" style={board && found.length ? { flex: 'none', width: readerWidth } : undefined}>
          {board && selected && !writing && <button type="button" className="nb-close" onClick={() => set({ selected: null })}>{t('Close note')}</button>}
          {writing ? <NewNote key={view.itemId} itemId={view.itemId} onCancel={() => setWriting(false)} onSaved={(id) => { setWriting(false); set({ group: 'all', query: '', selected: `note-${id}` }) }} />
            : selected ? <NoteReader key={selected.key} entry={selected} onSelect={select} />
            : loaded && <div className="nb-none"><p>{t('Notes, questions, key points and what you recalled all land here.')}</p></div>}
        </div></>}
      </div>
    </div>
  )
}
