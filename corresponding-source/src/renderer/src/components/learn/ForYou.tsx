import { useEffect, useState } from 'react'
import { trialResult, type Check, type CheckId } from '@core/diagnosis'
import { reasonLabel } from '@core/distractions'
import { learnLesson } from '@core/learn'
import { EMPTY_DESTINATION } from '@core/notes'
import type { Id } from '@core/types'
import { formatDate, t, useLanguage } from '../../i18n'
import { useLearn } from '../../store/learn'
import { useLibrary } from '../../store/library'
import { useNotebook } from '../../store/notebook'
import { useSettings } from '../../store/session'
import { useToday } from '../../store/studyDay'
import { useUi } from '../../store/ui'
import { Button } from '../ui'
import { CheckChart, CheckMark } from './CheckChart'
import { CheckDrawing } from './CheckDrawing'
import { LABS } from './Lab'
import { RecallNow } from './RecallNow'
import { CHECK_COPY, checkForLesson, checkSentence, checkTitle } from './checkCopy'
import { lessonTitle } from './lessonCopy'
import { useDiagnosis, type Diagnosis } from './useDiagnosis'
import './forYou.css'

const GROUPS: [Check['state'], string][] = [['act', 'Worth changing'], ['steady', 'Going well'], ['wait', 'Not enough records yet']]

/** The first step, done right here. */
function DoNow({ check: c, picked }: { check: Check; picked: Id | null }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [asked, setAsked] = useState<string[]>([])
  const refresh = useNotebook((s) => s.refresh)
  const recallOn: Id | null | undefined = c.id === 'norecall' || c.id === 'illusion' ? null : c.id === 'bunched' ? c.itemId : c.id === 'fading' ? picked ?? c.rows[0]?.itemId : undefined
  if (open && recallOn !== undefined) return <RecallNow key={recallOn} itemId={recallOn} guess={c.id === 'illusion'} />
  if (c.id === 'stuck') {
    const notes = c.rows.flatMap((r) => r.notes.map((text) => ({ itemId: r.itemId, text }))).slice(0, 3)
    const ask = async (n: { itemId: Id; text: string }): Promise<void> => {
      await window.api.invoke('notes:save', { id: crypto.randomUUID(), itemId: n.itemId, blockId: null, title: '', text: n.text, strokes: [], image: null, destination: EMPTY_DESTINATION, kind: 'question', answer: '' }, false)
      setAsked((a) => [...a, n.text])
      await refresh()
    }
    return notes.length ? <ul className="fy-stuck">{notes.map((n) => <li key={n.text}><span dir="auto">{n.text}</span><Button size="sm" disabled={asked.includes(n.text)} onClick={() => void ask(n)}>{t(asked.includes(n.text) ? 'Saved' : 'Make it a question')}</Button></li>)}</ul> : <Button variant="primary" onClick={() => useUi.getState().openNotes()}>{t('Write a question')}</Button>
  }
  if (recallOn !== undefined) return <Button variant="primary" onClick={() => setOpen(true)}>{t('Recall now')}</Button>
  if (c.id === 'review') return <Button variant="primary" onClick={() => useUi.getState().openNotes({ reviewing: c.due > 0 })}>{t(c.due ? 'Review now' : 'Open notes')}</Button>
  if (c.id === 'drift') return <Button variant="primary" onClick={() => useLearn.getState().openLab('switch')}>{t('Try the experiment')}</Button>
  if (c.id === 'tired') return <Button variant="primary" onClick={() => useUi.getState().setTab('history')}>{t('Open History')}</Button>
  return <p className="fy-hint">{t('Use the slider in the drawing above.')}</p>
}

const UNIT: Record<'percent' | 'perHour' | 'days', (n: number) => string> = {
  percent: (n) => `${Math.round(n)}%`,
  perHour: (n) => t('{value} an hour', { value: n.toFixed(1) }),
  days: (n) => t('{value} days a week', { value: n.toFixed(1) })
}
/** What you agreed to try, and whether its number has moved since. */
function Trial({ id, d }: { id: CheckId; d: Diagnosis }): React.JSX.Element {
  const trying = useLearn((s) => s.data?.trying), notes = useNotebook((s) => s.entries)
  const busy = useLearn((s) => s.busy)
  const act = useLearn((s) => s.act)
  const lesson = CHECK_COPY[id].lesson
  if (trying?.id !== lesson) return <Button disabled={busy} onClick={() => void act({ type: 'try', id: lesson })}>{t('Try it next session')}</Button>
  const r = trialResult(id, d.sessions, notes, trying.since, Date.now(), d.feltSteps)
  const top = r ? Math.max(r.before, r.after, 0.001) : 1
  return (
    <div className="fy-trial">
      <p>{t('Trying since {day}', { day: formatDate(new Date(trying.since), { day: 'numeric', month: 'short' }) })}</p>
      {r ? <div className="fy-ba" data-good={(r.better === 'more' ? r.after > r.before : r.after < r.before) || undefined}>
          <span>{t('Before')}</span><i><u style={{ width: `${Math.max(2, (r.before / top) * 100)}%` }} /></i><b>{UNIT[r.unit](r.before)}</b>
          <span>{t('Since')}</span><i><u style={{ width: `${Math.max(2, (r.after / top) * 100)}%` }} /></i><b>{UNIT[r.unit](r.after)}</b>
        </div> : <p className="text-muted">{t('It shows beside the timer. Before and after appear here once there are enough sessions.')}</p>}
      <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act({ type: 'try', id: null })}>{t('Stop trying')}</Button>
    </div>
  )
}

function Finding({ check: c, d }: { check: Check; d: Diagnosis }): React.JSX.Element {
  const copy = CHECK_COPY[c.id], language = useLanguage(), today = useToday()
  const items = useLibrary((s) => s.items)
  const reasons = useSettings((s) => s.settings.distractionReasons)
  const [picked, setPicked] = useState<Id | null>(null)
  const name = (id: Id): string => items.find((i) => i.id === id)?.name ?? t('Deleted subject')
  return (
    <article className="fy-main">
      <header><h2 tabIndex={-1}>{checkTitle(c)}</h2><p dir="auto">{checkSentence(c, name)}{c.id === 'drift' && c.state !== 'wait' && c.reason && <> {t('Most of the lost time: {reason}.', { reason: t(reasonLabel(c.reason, reasons)) })}</>}</p></header>
      <div className="fy-pair">
        <section><h3>{t(copy.chart)}</h3>{c.state === 'wait' && !('sessions' in c && c.sessions.length) && !('rows' in c && c.rows.length) ? <p className="cc-empty">{checkSentence(c, name)}</p> : <CheckChart check={c} today={today} picked={picked} onPick={setPicked} />}</section>
        <section><h3>{t('Why it matters')}</h3><p>{t(copy.why)}</p><CheckDrawing check={c} picked={picked} today={today} /></section>
      </div>
      <ol className="fy-steps">
        <li><h3>{t('Now')}</h3><p>{t(copy.now)}</p><DoNow check={c} picked={picked} /></li>
        <li><h3>{t('Next session')}</h3><p>{t(copy.next)}</p><Trial id={c.id} d={d} /></li>
        <li><h3>{t('This week')}</h3><p>{t(copy.week)}</p><div className="fy-more">
          {copy.lab && c.id !== 'drift' && <Button onClick={() => useLearn.getState().openLab(copy.lab!)}>{t(LABS[copy.lab].title)}</Button>}
          <Button variant="ghost" onClick={() => useLearn.getState().open(copy.lesson)}>{lessonTitle(learnLesson(copy.lesson)!.id, language)}</Button></div></li>
      </ol>
    </article>
  )
}

/** Learn, read from your own sessions: what to change first, why, and the next small step. */
export function ForYou(): React.JSX.Element {
  const d = useDiagnosis()
  const { check, data } = useLearn()
  const items = useLibrary((s) => s.items)
  const name = (id: Id): string => items.find((i) => i.id === id)?.name ?? t('Deleted subject')
  const trying = data?.trying ? checkForLesson(data.trying.id) : undefined
  const current = d.checks.find((c) => c.id === check) ?? d.checks[0]
  useEffect(() => { if (check === null && d.ready && current) useLearn.setState({ check: current.id }) }, [check, d.ready, current])
  if (d.error) return <div role="alert" className="fy-wait"><p className="text-status-error">{d.error}</p><Button onClick={d.reload}>{t('Retry')}</Button></div>
  if (!d.ready || !current) return <p role="status" className="fy-wait">{t('Reading your sessions…')}</p>
  return (
    <div className="fy">
      <nav className="fy-list" aria-label={t('What your sessions show')}>
        {GROUPS.map(([state, label]) => {
          const list = d.checks.filter((c) => c.state === state)
          return !!list.length && <section key={state}><h2>{t(label)}</h2>{list.map((c) => (
            <button key={c.id} type="button" aria-current={c.id === current.id ? 'true' : undefined} onClick={() => useLearn.setState({ check: c.id })}>
              <CheckMark check={c} /><span><b>{checkTitle(c)}</b><small dir="auto">{trying === c.id ? t('You are trying this now') : checkSentence(c, name)}</small></span>
            </button>
          ))}</section>
        })}
      </nav>
      <Finding key={current.id} check={current} d={d} />
    </div>
  )
}
