import { t as uiText } from '../i18n'
import { useEffect, useState } from 'react'
import { clockDisplay } from '@core/modes'
import { distractedSince, sessionFocusSeconds, type RunningBlock } from '@core/session'
import { formatClock } from '@core/timer'
import { SessionBar } from '../components/SessionBar'
import { SwitchDialog } from '../components/SwitchDialog'
import { Button } from '../components/ui'
import { useKey, useNow } from '../hooks'
import { sessionCommand, useSettings } from '../store/session'
import { SessionNotes } from '../components/notebook/SessionNotes'
import { DeskBadge } from '../components/DeskBadge'
import { Divider, usePane } from '../components/Split'

const MODE_NAMES = { flow: 'Flow', fixed: 'Fixed', adaptive: 'Adaptive' } as const

/** A button hint with its hotkey, if one is set. */
const hint = (text: string, key: string): string => (key ? `${uiText(text)} (${key})` : uiText(text))

/** The 1-second ticking readout, kept separate so the rest of Focus and notes stay still. */
function FocusClock({ block, distracted, since, onOvertime }: { block: RunningBlock; distracted: boolean; since: string | null; onOvertime: (over: boolean) => void }): React.JSX.Element {
  const now = useNow(true, 1000)
  const c = clockDisplay(block.timerMode, block.targetSeconds, sessionFocusSeconds(block, now))
  const stage = c.overtime ? 'overtime' : 'focus'
  const color = `var(--fr-stage-${stage})`
  useEffect(() => { onOvertime(c.overtime) }, [c.overtime, onOvertime])
  return (
    <>
      <div role="timer" aria-label={uiText('Focus')} className={`flex flex-col items-center gap-2 transition-opacity duration-700 ${distracted ? 'opacity-70' : ''}`} aria-live="off">
        <span className="focus-digits font-timer leading-none font-normal tabular-nums transition-colors duration-700" style={{ color: `var(--fr-stage-${stage}-text)` }}>
          {c.main}
        </span>
        <span className="font-timer text-lg font-normal text-muted tabular-nums">{c.overtime ? uiText("Target reached") : uiText("Target: ")} <bdi>{formatClock(block.targetSeconds)}</bdi></span>
      </div>
      <SessionBar block={block} now={now} accent={color} className="h-1.5 max-w-xl" />
      <div className="min-h-7 text-base" role="status">
        {distracted ? (
          <span className="text-overtime">{uiText("Distracted · away ")}<span aria-live="off" className="font-timer tabular-nums">{formatClock((now - Date.parse(since!)) / 1000)}</span>
          </span>
        ) : (
          <span className="text-muted">{uiText(MODE_NAMES[block.timerMode])}</span>
        )}
      </div>
    </>
  )
}

/** The focus stage: the subject, the session clock with its target, and the controls. */
export function FocusScreen({ block }: { block: RunningBlock }): React.JSX.Element {
  const [switching, setSwitching] = useState(false)
  const [overtime, setOvertime] = useState(() => clockDisplay(block.timerMode, block.targetSeconds, sessionFocusSeconds(block, Date.now())).overtime)
  const keys = useSettings((s) => s.settings)
  const since = distractedSince(block)
  const distracted = since !== null
  const notesOpen = keys.focusNotesOpen
  const notesWidth = usePane('focus-notes', 440)
  const stage = overtime ? 'overtime' : 'focus'
  const color = `var(--fr-stage-${stage})`
  const subjects = new Set([...block.parts.map((p) => p.itemId), block.itemId]).size

  const toggle = (): Promise<unknown> => sessionCommand(() => window.api.invoke('session:toggleDistracted'))
  const finish = (): Promise<unknown> => sessionCommand(() => window.api.invoke('session:finish'))

  // The Switch hotkey and the panel's Switch button open the picker here.
  useEffect(() => window.api.on('ui:openSwitch', () => setSwitching(true)), [])

  useKey(
    (e) => {
      if (switching || (e.target instanceof Element && e.target.closest('button, input, textarea, select, a, [contenteditable=true], [role=button]'))) return
      if (e.key === ' ') {
        e.preventDefault()
        void toggle()
      }
    },
    [switching]
  )

  return (
    <div className="relative flex h-full">
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: block.itemColor }} />
    <div className="focus-stage relative flex h-full min-w-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6">
      <Button variant="ghost" size="sm" className="absolute end-4 top-4" aria-expanded={notesOpen} onClick={() => void useSettings.getState().set('focusNotesOpen', !notesOpen)}>{uiText(notesOpen ? "Hide notes" : "Show notes")}</Button>

      <div className="flex flex-col items-center gap-2">
        <div className="flex max-w-full items-center gap-3 text-xl font-medium">
          <span className="size-3 rounded-full" style={{ background: block.itemColor }} />
          <h1 dir="auto" className="line-clamp-2 break-words text-center">{block.itemName}</h1>
        </div>
        {subjects > 1 && <div className="text-base text-muted">{subjects}{uiText(" subjects in this session")}</div>}
      </div>

      <div className="flex w-full max-w-3xl flex-col items-center gap-5">
        <FocusClock block={block} distracted={distracted} since={since} onOvertime={setOvertime} />
        <DeskBadge />
      </div>

      <div className="flex flex-col items-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-4">
        <Button
          variant="quiet"
          onClick={toggle}
          className={`min-h-14 min-w-36 border border-line text-lg ${distracted ? 'ring-2 ring-overtime' : ''}`}
          title={hint(distracted ? 'Back to studying' : 'Pause logs time as distracted.', keys.hotkeyDistracted)}
        >
          {distracted ? uiText("Resume") : uiText("Pause")}
        </Button>
        <Button variant="quiet" onClick={() => setSwitching(true)} className="min-h-14 min-w-32 border border-line text-lg" title={hint('Change subject; the session goes on', keys.hotkeySwitch)}>{uiText("Switch")}</Button>
        <Button variant="primary" onClick={finish} className="min-h-14 px-8 text-lg" style={{ background: color, color: `var(--fr-stage-${stage}-on)` }}>{uiText("Finish session")}</Button>
      </div>

        <p className="text-sm text-muted">{uiText("Pause logs time as distracted.")}</p>
      </div>

      {switching && <SwitchDialog currentId={block.itemId} onClose={() => setSwitching(false)} />}
    </div>
      {notesOpen && <><Divider id="focus-notes" initial={440} min={320} max={720} side="end" /><div className="shrink-0" style={{ width: notesWidth }}><SessionNotes sessionId={block.sessionId} itemId={block.itemId} /></div></>}
    </div>
  )
}
