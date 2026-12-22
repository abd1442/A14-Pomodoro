import { useEffect, useMemo, useState } from 'react'
import { learnLesson } from '@core/learn'
import { formatTime, t, useLanguage } from '../../i18n'
import { useNotebook } from '../../store/notebook'
import { useLearn } from '../../store/learn'
import { Button } from '../ui'
import { lessonAction, lessonTitle } from '../learn/lessonCopy'
import { CHECK_COPY, checkForLesson } from '../learn/checkCopy'
import { useSession } from '../../store/session'
import { KindIcon, entryHeading } from './parts'
import { QuickNote } from './QuickNote'

/** The column beside the timer: write, see what this session has so far, and warm up with last time's recall. */
export function SessionNotes({ sessionId, itemId }: { sessionId: number; itemId: number }): React.JSX.Element {
  const { entries, error, open } = useNotebook()
  const learn = useLearn((s) => s.data)
  const language = useLanguage()
  const [shown, setShown] = useState(false)
  useEffect(() => { open(); void useLearn.getState().load() }, [open])
  useEffect(() => setShown(false), [itemId])
  const mine = useMemo(() => entries.filter((e) => e.sessionId === sessionId && e.noteId !== null), [entries, sessionId])
  const last = useMemo(() => entries.find((e) => e.itemId === itemId && e.source === 'recall' && e.sessionId !== sessionId && e.text.trim()), [entries, itemId, sessionId])
  const started = useSession((s) => (s.state.running ? Date.parse(s.state.running.focusStartedAt) : 0))
  const trying = learn?.trying ? learnLesson(learn.trying.id) : undefined
  const check = trying && checkForLesson(trying.id)
  const did = (learn?.trying?.last ?? 0) >= started && started > 0
  return (
    <aside className="sn" aria-label={t('Session notes')}>
      <QuickNote />
      {error && <p role="alert" className="text-sm text-status-error">{error}</p>}
      <div className="sn-scroll">
        {trying && (
          <section className="sn-try">
            <h2>{t('Trying this session')}</h2>
            {!check && <p className="sn-try-title">{lessonTitle(trying.id, language)}</p>}
            <p>{check ? t(CHECK_COPY[check].next) : lessonAction(trying.id, language)}</p>
            <Button size="sm" disabled={did} onClick={() => void useLearn.getState().act({ type: 'tried' })}>{t(did ? 'Done this session' : 'I did it')}</Button>
          </section>
        )}
        {last && (
          <section className="sn-last">
            <h2>{t('Last time')}</h2>
            {shown
              ? <p dir="auto" className="font-writing whitespace-pre-wrap">{last.text}</p>
              : <><p>{t('Say what you remember from last time, then check.')}</p><Button size="sm" onClick={() => setShown(true)}>{t('Show it')}</Button></>}
          </section>
        )}
        <section>
          <h2>{t('This session')} <span className="tabular-nums">{mine.length || ''}</span></h2>
          {!mine.length && <p className="text-muted">{t('Notes you write here also appear in Notes and on the subject page.')}</p>}
          <ul className="sn-list">
            {mine.map((e) => (
              <li key={e.key}>
                <KindIcon kind={e.source} />
                <div dir="auto"><p className="whitespace-pre-wrap">{e.text || entryHeading(e)}</p>{e.answer && <p className="text-muted whitespace-pre-wrap">{e.answer}</p>}</div>
                <time>{formatTime(new Date(e.at), { hour: '2-digit', minute: '2-digit' })}</time>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </aside>
  )
}
