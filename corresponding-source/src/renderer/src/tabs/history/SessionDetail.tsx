import { useMemo, useState } from 'react'
import { confirmAction } from '../../components/appDialogs'
import { KindIcon, entryHeading } from '../../components/notebook/parts'
import { DeskLog } from '../../components/DeskLog'
import { SessionReview } from '../../components/SessionReview'
import { needsLook } from '../../components/SessionTimeline'
import { Button } from '../../components/ui'
import { countsAsLost, QUALITY_LABEL, qualityOf, type Quality } from '@core/distractions'
import { blockWrittenText, type DaySession } from '@core/history'
import { formatDate, formatDuration, formatTime, t } from '../../i18n'
import { useLibrary } from '../../store/library'
import { useLogSchema } from '../../store/logSchema'
import { useNotebook } from '../../store/notebook'
import { useSession, useSettings } from '../../store/session'
import { useUi } from '../../store/ui'
import { useStartSession } from '../library/parts'
import { BlockCard } from './BlockCard'

export const clock = (iso: string | number | Date): string => formatTime(new Date(iso), { hour: '2-digit', minute: '2-digit' })

export function useQuality(): (s: DaySession) => Quality {
  const thresholds = useSettings((s) => s.settings.quality)
  return (s) => qualityOf(s.stats, thresholds)
}

export function QualityMark({ quality }: { quality: Quality }): React.JSX.Element {
  return <span className="hs-quality" data-quality={quality}><svg viewBox="0 0 24 10" width="24" height="10" aria-hidden="true">{quality === 'clean' ? <path d="M1 5H23" /> : quality === 'some' ? <path d="M1 5H13M18 5H23" /> : <path d="M1 5H5M9 5H12M18 5H20" />}</svg>{t(QUALITY_LABEL[quality])}</span>
}

/** The session as it ran: subjects in colour, breaks as gaps, notes as marks. */
function Strip({ session: s }: { session: DaySession }): React.JSX.Element {
  const notes = useNotebook((n) => n.entries)
  const start = Date.parse(s.startedAt), end = Math.max(start + 1000, Date.parse(s.endedAt ?? s.startedAt))
  const at = (ms: number): number => Math.min(100, Math.max(0, ((ms - start) / (end - start)) * 100))
  const written = notes.filter((n) => n.sessionId === s.id && n.noteId !== null && n.source !== 'recall')
  return (
    <div className="hs-strip">
      <div>
        {s.parts.map((p) => { const a = at(Date.parse(p.focusStartedAt)); return <i key={p.id} style={{ insetInlineStart: `${a}%`, width: `${at(Date.parse(p.focusEndedAt ?? p.focusStartedAt)) - a}%`, background: p.itemColor }} title={p.itemName} /> })}
        {s.parts.flatMap((p) => p.distractions).filter((d) => d.startedAt && countsAsLost(d)).map((d) => { const a = Date.parse(d.startedAt!); return <u key={d.id} style={{ insetInlineStart: `${at(a)}%`, width: `max(3px, ${at(a + d.durationSeconds * 1000) - at(a)}%)` }} title={`${t('Away')} · ${formatDuration(d.durationSeconds)}`} /> })}
        {written.map((n) => <em key={n.key} style={{ insetInlineStart: `${at(Date.parse(n.at))}%` }} title={entryHeading(n)} />)}
      </div>
      <p><span>{clock(s.startedAt)}</span><span>{s.endedAt ? clock(s.endedAt) : ''}</span></p>
    </div>
  )
}

/** One session, read first: how it ran, what was recalled and written. Editing opens underneath. */
export function SessionDetail({ session: s, reload, named = true }: { session: DaySession; reload: () => Promise<void>; named?: boolean }): React.JSX.Element {
  const [editing, setEditing] = useState(false)
  const entries = useNotebook((n) => n.entries)
  const schema = useLogSchema((l) => l.schema)
  const items = useLibrary((l) => l.items)
  const startSession = useStartSession()
  const quality = useQuality()
  const workflow = useSession((st) => st.state)
  const readOnly = workflow.running?.sessionId === s.id || Boolean(workflow.recovery && s.parts.some((p) => p.id === workflow.recovery!.blockId)) ||
    workflow.finished.some((p) => p.sessionId === s.id) || Boolean(workflow.rest && s.parts.some((p) => p.id === workflow.rest!.blockId))
  const notes = useMemo(() => entries.filter((e) => e.sessionId === s.id).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)), [entries, s.id])
  const looks = s.parts.flatMap((p) => p.distractions).filter(needsLook).length
  const subjects = [...new Map(s.parts.map((p) => [p.itemId, p])).values()]
  // Older sessions may only have words in their log fields.
  const other = notes.length ? [] : s.parts.map((p) => blockWrittenText(p, schema)).filter(Boolean)
  const item = items.find((i) => i.id === subjects[0]?.itemId)
  const remove = async (): Promise<void> => {
    const message = s.parts.length > 1 ? t('Delete this session and its {count} parts? This cannot be undone.', { count: s.parts.length }) : t('Delete this session? This cannot be undone.')
    if (!await confirmAction(message, 'Delete session', 'Delete session?', true)) return
    await window.api.invoke('history:deleteSession', s.id)
    await reload()
  }
  return (
    <div className="hs-detail" id={`history-details-${s.id}`}>
      {named && <header><h2>{subjects.map((p) => <button key={p.itemId} type="button" onClick={() => useUi.getState().openSubject(p.itemId)}><i style={{ background: p.itemColor }} /><span dir="auto">{p.itemName}</span></button>)}</h2><p>{formatDate(s.day, { weekday: 'long', day: 'numeric', month: 'long' })}, {t('{time} of focus', { time: formatDuration(s.focusSeconds) })}</p></header>}
      <Strip session={s} />
      <p className="hs-line"><QualityMark quality={quality(s)} /><span>{t('Longest stretch')}: {formatDuration(s.stats.longestStretchSeconds)}</span>{looks > 0 && <button type="button" onClick={() => setEditing(true)}>{t('Breaks to check: {count}', { count: looks })}</button>}</p>
      {!editing && <DeskLog parts={s.parts.map((p) => ({ id: p.id, start: Date.parse(p.focusStartedAt), end: Date.parse(p.focusEndedAt ?? p.focusStartedAt) }))} onChanged={() => void reload()} readOnly={readOnly} />}
      {!!notes.length && <ul className="hs-notes">{notes.map((n) => <li key={n.key}><button type="button" title={t('Open note')} onClick={() => useUi.getState().openNotes({ selected: n.key })}><KindIcon kind={n.source} /><span dir="auto">{n.text || entryHeading(n)}{n.answer && <small>{n.answer}</small>}</span><time>{clock(n.at)}</time></button></li>)}</ul>}
      {other.map((text, i) => <p key={i} dir="auto" className="hs-text">{text}</p>)}
      {!notes.length && !other.length && <p className="text-muted">{t('Nothing was written in this session.')}</p>}
      <div className="hs-actions">
        <Button size="sm" aria-expanded={editing} onClick={() => setEditing(!editing)}>{t(editing ? 'Close editing' : 'Edit session')}</Button>
        {item && !item.archived && <Button size="sm" onClick={() => void startSession(item)}>{t('Study this again')}</Button>}
        <span className="flex-1" />
        {editing && <Button size="sm" variant="danger" disabled={readOnly} onClick={() => void remove()}>{t('Delete session')}</Button>}
      </div>
      {editing && <div className="hs-edit">
        {readOnly && <p className="text-muted" role="status">{t('Finish or save the current study step for later before editing or deleting this session in History.')}</p>}
        <SessionReview sessionId={s.id} parts={s.parts.map((p) => ({ id: p.id, itemId: p.itemId, itemName: p.itemName, itemColor: p.itemColor, start: Date.parse(p.focusStartedAt), end: Date.parse(p.focusEndedAt ?? p.focusStartedAt) }))} onChanged={() => void reload()} />
        {s.parts.map((p) => <div key={p.id} className="rounded-xl border border-line"><BlockCard block={p} reload={reload} readOnly={readOnly} /></div>)}
      </div>}
    </div>
  )
}
