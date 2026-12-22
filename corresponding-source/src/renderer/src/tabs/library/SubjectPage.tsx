import { useMemo, useState } from 'react'
import { priorLabel } from '@core/learning'
import { categoryPath } from '@core/library'
import { dueCards } from '@core/notebook'
import { FOCUS_WORDS, wordFor } from '@core/scales'
import { newestFirst, openReviews, stoppedAtLabel, subjectOverview, type BlockSummary } from '@core/stats'
import type { Id, Item } from '@core/types'
import { NewNote, NoteReader } from '../../components/notebook/NoteReader'
import { KindIcon, entryWords } from '../../components/notebook/parts'
import { StageBar, useSubjectStage } from '../../components/Stage'
import { Card, Stats, timeOrDash } from '../../components/overview'
import { Button, Menu, relativeDay } from '../../components/ui'
import { formatDate, formatDuration, formatTime, t } from '../../i18n'
import { useBlocks } from '../../store/blocks'
import { useLibrary } from '../../store/library'
import { useNotebook } from '../../store/notebook'
import { useUi, type SubjectView } from '../../store/ui'
import { PinButton, ViewTabs, useStartSession } from './parts'
import { ResourceList } from './ResourceList'
import { RhythmGrid } from './RhythmGrid'
import type { useLibraryActions } from './useLibraryActions'
import { ReviewView, StatsView } from './views'

/** Link to the subject's notes page in Obsidian, if one is set. */
function notesLinkFor(item: Item): string | null {
  if (item.notesTargetType === 'obsidian' && item.notesTarget && item.notesVault) {
    return `obsidian://open?vault=${encodeURIComponent(item.notesVault)}&file=${encodeURIComponent(item.notesTarget)}`
  }
  return null
}

export function SubjectPage({ item, view, actions }: { item: Item; view: SubjectView; actions: ReturnType<typeof useLibraryActions> }): React.JSX.Element {
  const id = item.id
  const categories = useLibrary((s) => s.categories)
  const progress = useLibrary((s) => s.stats.get(id)?.progress ?? 0)
  const blocks = useBlocks((s) => s.blocks)
  const entries = useNotebook((s) => s.entries)
  const { openLibrary, openSubject, openNotes } = useUi()
  const startSession = useStartSession()
  const mine = useMemo(() => newestFirst(blocks.filter((b) => b.itemId === id)), [blocks, id])
  const o = useMemo(() => subjectOverview(mine, id), [mine, id])
  const notes = useMemo(() => entries.filter((e) => e.itemId === id), [entries, id])
  const due = useMemo(() => dueCards(notes, Date.now()).length, [notes])
  const [open, setOpen] = useState<string | null>(null)
  const [writing, setWriting] = useState(false)
  const notesLink = notesLinkFor(item)
  const note = notes.find((e) => e.key === open)
  const show = (v: SubjectView): void => { setOpen(null); setWriting(false); openSubject(id, v) }

  return (
    <div className="sj-page" style={{ '--sj': item.color } as React.CSSProperties}>
      <header className="sj-head">
        <div>
          <nav aria-label={t('Breadcrumb')}>{categoryPath(categories, item.categoryId).map((c) => <button key={c.id} type="button" onClick={() => openLibrary({ kind: 'category', id: c.id, view: 'subjects' })}><bdi>{c.name}</bdi></button>)}</nav>
          <h1><i /><span dir="auto">{item.name}</span></h1>
        </div>
        <PinButton item={item} />
        <Menu label={t('Options for {name}', { name: item.name })} items={actions.subjectMenu(item)} />
        {!item.archived && <Button variant="primary" onClick={() => startSession(item)}>{t('Start session')}</Button>}
      </header>

      <section className="sj-stop">
        <div>
          <span>{t('You stopped at')}</span>
          {o.stoppedAt ? <strong>{stoppedAtLabel(o.stoppedAt)}</strong> : <strong data-none>{t('No stopping point logged yet.')}</strong>}
        </div>
        {item.totalUnits
          ? <div className="sj-progress"><i><b style={{ width: `${Math.min(100, (progress / item.totalUnits) * 100)}%` }} /></i><span>{t('{done} of {total}', { done: Math.round(progress), total: item.totalUnits })} {t(item.defaultUnit)}</span></div>
          : <Button variant="ghost" onClick={() => actions.editSubject(item)}>{t('Set a total to track progress')}</Button>}
      </section>

      <div className="sj-body" data-wide={view === 'stats' || undefined}>
        <div className="sj-main">
          <ViewTabs<SubjectView> value={view} onChange={show} tabs={[
            { value: 'notes', label: 'Notes', count: notes.length },
            { value: 'sessions', label: 'Sessions', count: o.sessions },
            { value: 'review', label: 'To review', count: openReviews(mine).length },
            { value: 'stats', label: 'Stats' }
          ]} />
          {view === 'notes' && (writing || note ? (
            <>
              {note && !writing && <button type="button" className="nb-close" onClick={() => setOpen(null)}>{t('Back to notes')}</button>}
              <div className="sj-reader">
                {writing ? <NewNote itemId={id} onCancel={() => setWriting(false)} onSaved={(n) => { setWriting(false); setOpen(`note-${n}`) }} /> : <NoteReader key={note!.key} entry={note!} onSelect={setOpen} />}
              </div>
            </>
          ) : (
            <>
              <div className="sj-tools">
                <Button size="sm" onClick={() => setWriting(true)}>{t('New note')}</Button>
                {due > 0 && <Button size="sm" onClick={() => openNotes({ itemId: id, reviewing: true })}>{t('Review {count} cards', { count: due })}</Button>}
                {notes.length > 0 && <Button size="sm" variant="ghost" onClick={() => openNotes({ itemId: id })}>{t('Open in Notes')}</Button>}
              </div>
              {notes.length ? <Rows rows={notes} row={(e) => {
                const { heading, rest } = entryWords(e)
                return <button key={e.key} type="button" className="nb-row" onClick={() => setOpen(e.key)}>
                  <KindIcon kind={e.source} />
                  <span className="nb-row-main"><span dir="auto" className={`nb-row-title ${e.done ? 'line-through' : ''}`}>{heading}</span>{rest && <span dir="auto" className="nb-row-text">{rest}</span>}</span>
                  <time>{formatDate(new Date(e.at), { day: 'numeric', month: 'short' })}</time>
                </button>
              }} /> : <p className="sj-empty">{t('Nothing written yet. Start a session and write beside the timer.')}</p>}
            </>
          ))}
          {view === 'sessions' && <Sessions blocks={mine} />}
          {view === 'review' && <div className="pt-5"><ReviewView blocks={mine} showSubject={false} /></div>}
          {view === 'stats' && (
            <div className="flex flex-col gap-6 pt-5">
              <Stats items={[
                { label: t('studied'), value: timeOrDash(o.focusSeconds) },
                { label: t(o.sessions === 1 ? 'session' : 'sessions'), value: String(o.sessions) },
                { label: t('average focus'), value: t(wordFor(FOCUS_WORDS, o.averageFocus) ?? '–') },
                { label: t('last studied'), value: relativeDay(o.lastStudiedAt) }
              ]} />
              <LearningCard item={item} />
              <StatsView blocks={mine} items={[item]} />
            </div>
          )}
        </div>
        {view !== 'stats' && <aside className="sj-side">
          <RhythmGrid blocks={mine} color={item.color} />
          <LastRecall key={o.lastRecall?.id} block={o.lastRecall} />
          <section>
            <h2>{t('Links and files')}</h2>
            {notesLink && <Button variant="quiet" size="sm" className="self-start" onClick={() => window.api.invoke('shell:open', notesLink)}>{t('Open notes page (Obsidian)')}</Button>}
            <ResourceList key={id} itemId={id} />
          </section>
        </aside>}
      </div>
    </div>
  )
}

/** A long list, forty at a time. */
function Rows<T>({ rows, row }: { rows: T[]; row: (r: T) => React.ReactNode }): React.JSX.Element {
  const [count, setCount] = useState(40)
  return <div className="sj-rows">{rows.slice(0, count).map(row)}{rows.length > count && <Button className="mt-4 self-start" onClick={() => setCount((n) => n + 40)}>{t('Show more')}</Button>}</div>
}

function Sessions({ blocks }: { blocks: BlockSummary[] }): React.JSX.Element {
  const longest = Math.max(1, ...blocks.map((b) => b.focusSeconds))
  if (!blocks.length) return <p className="sj-empty">{t('No sessions yet.')}</p>
  return <Rows rows={blocks} row={(b) => {
    const at = new Date(b.focusStartedAt), focus = wordFor(FOCUS_WORDS, b.focusRating)
    return <button key={b.id} type="button" className="sj-session" onClick={() => useUi.getState().openHistorySession(b.sessionId)}>
      <time>{formatDate(at, { weekday: 'short', day: 'numeric', month: 'short' })}<small>{formatTime(at, { hour: '2-digit', minute: '2-digit' })}</small></time>
      <i><b style={{ width: `${(b.focusSeconds / longest) * 100}%` }} /></i>
      <strong>{formatDuration(b.focusSeconds)}</strong>
      <span>{focus ? t(focus) : b.logged ? '' : t('not logged')}</span>
    </button>
  }} />
}

/** What was recalled last stays covered until it is asked for, so it can be tried again first. */
function LastRecall({ block }: { block: BlockSummary | null }): React.JSX.Element {
  const [shown, setShown] = useState(false)
  return (
    <section>
      <h2>{t('What do you still remember?')}</h2>
      {!block ? <p className="text-muted">{t('Nothing recalled yet.')}</p> : <>
        {shown
          ? <p dir="auto" className="sj-recall">{block.recallText}</p>
          : <div className="sj-cover" aria-hidden="true"><i /><i /><i /></div>}
        <div className="flex items-center gap-3"><Button size="sm" onClick={() => setShown(!shown)}>{t(shown ? 'Cover it' : 'Check what I wrote')}</Button><span className="text-sm text-muted">{relativeDay(block.focusStartedAt)}</span></div>
      </>}
    </section>
  )
}

/** The subject's learning stage, what was known before, and what it builds on. */
function LearningCard({ item }: { item: Item }): React.JSX.Element | null {
  const stage = useSubjectStage(item.id)
  const items = useLibrary((s) => s.items)
  if (!stage) return null
  const builds = item.buildsOn.map((id: Id) => items.find((i) => i.id === id)?.name).filter(Boolean)
  return (
    <Card title={t('Learning stage')}>
      <StageBar hours={stage.hours} stage={stage.stage} color={item.color} />
      <div className="flex flex-wrap gap-x-6 gap-y-1 text-base text-muted">
        {item.hoursBefore > 0 && <span>{t('Includes ')}{item.hoursBefore}{t(' h before A14 Pomodoro')}</span>}
        {priorLabel(item.priorKnowledge) && <span>{t('Before starting: ')}{t(priorLabel(item.priorKnowledge)!)}</span>}
        {item.newField && <span>{t('A new field for you')}</span>}
        {builds.length > 0 && <span dir="auto">{t('Builds on ')}{builds.join(', ')}</span>}
      </div>
    </Card>
  )
}
