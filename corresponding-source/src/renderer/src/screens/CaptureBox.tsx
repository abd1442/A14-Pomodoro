import { t as uiText, useLanguage } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import type { CaptureMode } from '@core/api'
import { QuickNote } from '../components/notebook/QuickNote'

/** A note for the running session, or an optional note for a stuck marker. Escape closes. */
export function CaptureBox(): React.JSX.Element {
  useLanguage()
  const [text, setText] = useState('')
  const [saving,setSaving] = useState(false)
  const [failed,setFailed] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const [mode, setMode] = useState<CaptureMode>('stuck')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    const off = window.api.on('capture:show', ({ mode }) => {
      setMode(mode)
      setSaved(false)
      setText('')
      setFailed(false)
      setTimeout(() => input.current?.focus(), 30)
    })
    void window.api.invoke('popup:ready', 'capture')
    return off
  }, [])

  const save = async (): Promise<void> => {
    if (saving) return
    setSaving(true)
    try {
      if (text.trim()) await window.api.invoke('capture:mark','stuck',text.trim())
      await window.api.invoke('capture:close')
      setText('')
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  // An unsaved note stays typed when the box loses focus and opens again.
  if (mode === 'note') return (
    <div className="flex h-viewport flex-col gap-2 overflow-y-auto rounded-2xl border border-line bg-surface px-4 py-3" onKeyDown={(e) => { if (e.key === 'Escape') void window.api.invoke('capture:close') }}>
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{uiText('Note for this session')}</span>
        <span role="status" className="text-rest">{saved ? uiText('Saved') : ''}</span>
        <button type="button" className="px-2 text-muted hover:text-ink" onClick={() => void window.api.invoke('capture:close')}>{uiText('Close')}</button>
      </div>
      <QuickNote autoFocus onSaved={() => { setSaved(true); setTimeout(() => void window.api.invoke('capture:close'), 500) }} />
    </div>
  )

  return (
    <div className="flex h-viewport flex-col gap-2 overflow-y-auto rounded-2xl border border-line bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
        <span className="font-medium">{uiText("Stuck: what on? (optional)")}</span>
        <button type="button" disabled={saving} className="px-2 text-muted hover:text-ink" onClick={()=>void window.api.invoke('capture:close')}>{uiText("Cancel")}</button>
      </div>
      <div className="flex items-center gap-2">
      <input
        readOnly={saving}
        aria-label={uiText("Stuck: what on? (optional)")}
        ref={input}
        dir="auto"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || saving || e.repeat) return
          if (e.key === 'Enter') void save()
          if (e.key === 'Escape') void window.api.invoke('capture:close')
        }}
        placeholder={uiText("The step from (3) to (4)")}
        className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-writing px-3 text-base text-writing-ink focus:border-focus focus:outline-none"
      />
      <button type="button" disabled={saving||!text.trim()} onClick={()=>void save()} className="min-h-11 rounded-lg bg-focus px-3 text-on-accent disabled:opacity-50">{uiText("Save")}</button>
      </div>
      {failed && <div role="alert" className="text-sm text-status-error">{uiText("Could not save. Try again.")}</div>}
    </div>
  )
}
