import { useEffect, useState } from 'react'
import { EXPORT_DEFAULT, type ExportFormat, type ExportPart, type ExportPreview, type ExportRequest } from '@core/dataExport'
import { t, useLanguage } from '../i18n'
import { plainError } from '../store/protection'
import { Button, inputBase, Segmented } from './ui'

const PARTS: [ExportPart, string, string][] = [
  ['sessions', 'Sessions and recall', 'Times, subjects, goals and what you recalled.'],
  ['logs', 'Log answers', 'Focus, mood, place, methods and daily check-ins.'],
  ['notes', 'Notes', 'The text of your notes and questions.'],
  ['distractions', 'Distractions', 'What interrupted you and for how long.'],
  ['apps', 'Apps used', 'App names and minutes per day, without window titles.'],
  ['camera', 'Desk Check', 'Minutes per day at the desk, on paper, on the phone or away.']
]
const PERIODS: [number, string][] = [[7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days'], [365, 'Last year'], [0, 'Everything']]

/** The one door out: the person chooses what leaves, sees it, and hands it over. */
export function ExportCard(): React.JSX.Element {
  const language = useLanguage()
  const [request, setRequest] = useState<ExportRequest>(EXPORT_DEFAULT)
  const [preview, setPreview] = useState<ExportPreview | null>(null), [message, setMessage] = useState(''), [failed, setFailed] = useState(false), [saved, setSaved] = useState(false)
  const whole = request.format === 'copy'
  useEffect(() => {
    if (request.format === 'copy') return setPreview(null)
    let live = true
    void window.api.invoke('export:preview', request).then((p) => { if (live) setPreview(p) }).catch(() => { if (live) setPreview(null) })
    return () => { live = false }
  }, [request])
  const change = (part: Partial<ExportRequest>): void => { setRequest({ ...request, ...part }); setMessage(''); setSaved(false) }
  const run = async (work: () => Promise<void>): Promise<void> => {
    setMessage(''); setFailed(false)
    try { await work() } catch (error) { setFailed(true); setMessage(plainError(error)) }
  }
  const empty = !whole && !request.parts.length
  return (
    <div className="flex flex-col gap-5 p-6">
      <div>
        <h3 className="text-lg font-semibold">{t('Export my data')}</h3>
        <p className="mt-1 max-w-3xl text-muted">{t('This is how your data reaches Claude, another AI or another app: you choose what goes, and you hand it over yourself. The app never sends it.')}</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-5">
          <div><Segmented<ExportFormat> value={request.format} onChange={(format) => change({ format })} options={[
            { value: 'text', label: t('Text for an AI') }, { value: 'json', label: t('Data file') }, { value: 'copy', label: t('Full copy') }
          ]} /></div>
          {whole ? (
            <p className="text-muted">{t('The whole database without its lock, for A14 LifeOS or another app that reads it. It holds everything, including window titles.')}</p>
          ) : (
            <>
              <label className="flex max-w-xs flex-col gap-1.5 text-sm text-muted">{t('Period')}
                <select className={`${inputBase} w-full text-ink`} value={request.days} onChange={(e) => change({ days: Number(e.target.value) })}>
                  {PERIODS.map(([days, label]) => <option key={days} value={days}>{t(label)}</option>)}
                </select>
              </label>
              <fieldset className="flex flex-col gap-1">
                <legend className="mb-1 text-sm text-muted">{t('What to include')}</legend>
                {PARTS.map(([part, label, hint]) => (
                  <label key={part} className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-1.5 hover:bg-surface-2">
                    <input type="checkbox" className="mt-1 size-4 shrink-0 accent-[var(--color-focus)]" checked={request.parts.includes(part)} onChange={(e) => change({ parts: e.target.checked ? [...request.parts, part] : request.parts.filter((p) => p !== part) })} />
                    <span><span className="font-medium">{t(label)}</span><span className="block text-sm text-muted">{t(hint)}</span></span>
                  </label>
                ))}
              </fieldset>
            </>
          )}
        </div>
        {!whole && (
          <div className="flex min-h-64 min-w-0 flex-col gap-2">
            <p className="text-sm text-muted">{preview && !empty ? t('{sessions} sessions, {notes} notes, about {pages} pages. This is how it starts:', { sessions: preview.sessions.toLocaleString(language), notes: preview.notes.toLocaleString(language), pages: Math.max(1, Math.round(preview.characters / 3000)).toLocaleString(language) }) : t('Choose what to include.')}</p>
            <pre dir="ltr" tabIndex={0} aria-label={t('Preview')} className="h-0 min-h-60 flex-1 overflow-auto rounded-lg border border-line bg-surface-2 p-3 text-xs leading-relaxed">{empty ? '' : preview?.start}</pre>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={empty} onClick={() => void run(async () => { if (await window.api.invoke('export:save', request)) { setSaved(true); setMessage(t('Saved. This file is not locked: anyone who gets it can read it. Delete it when you are done.')) } })}>{t('Save as a file')}</Button>
        {!whole && <Button disabled={empty} onClick={() => void run(async () => { await window.api.invoke('export:copy', request); setMessage(t('Copied. Paste it into Claude or any other chat.')) })}>{t('Copy to paste')}</Button>}
        {saved && <Button variant="ghost" onClick={() => void run(() => window.api.invoke('export:reveal'))}>{t('Show the file')}</Button>}
      </div>
      {message && <p role={failed ? 'alert' : 'status'} className={`text-sm ${failed ? 'text-status-error' : 'text-muted'}`}>{message}</p>}
    </div>
  )
}
