import { t as uiText, displayField } from '../i18n'
import { useEffect, useMemo, useState } from 'react'
import { FirstHoursBadge, useSubjectStage } from './Stage'
import { stageLine } from '@core/learning'

import { fieldByKey, fieldsIn, setupDefault, setupSummary, type FieldValue, type LogValues } from '@core/logfields'
import { useBlocks } from '../store/blocks'
import { useLogSchema } from '../store/logSchema'
import { MODES, type NextBlockPlan } from '../store/plan'
import { GoalField, LengthForMode, ModeControl } from './TimerControls'
import { useSettings } from '../store/session'
import { FieldInput } from './log/FieldInput'
import { Button, Dialog, inputBase } from './ui'
import { SettingSwitch } from './SettingSwitch'

/**
 * Home's session setup: subject, timer mode and length, the session goal, and
 * the rest under "More options", then Start (always visible). Every choice is
 * kept as the default for next time.
 */
export function SetupCard({
  plan,
  goal,
  setGoal,
  onStart,
  startLabel,
  subjects
}: {
  plan: NextBlockPlan
  goal: string
  setGoal: (v: string) => void
  onStart: () => void
  startLabel: string
  subjects: {id:number; name:string}[]
}): React.JSX.Element {
  const { settings, set } = useSettings()
  const firstSession=useBlocks(s=>s.blocks.length===0)
  const schema = useLogSchema((s) => s.schema)
  const activityField = fieldByKey(schema, 'activity')
  const activities = activityField ? displayField(activityField).options.filter(option => !option.archived) : []
  const [editingSetup, setEditingSetup] = useState(false)
  const [more, setMore] = useState(false)
  const setup = useStudySetup(more || editingSetup)
  const s = plan.subject
  const planned = activities.find((a) => a.id === settings.plannedActivity)

  const mode = MODES.find(m => m.value === plan.mode)!
  return (
    <section data-session-launch-panel className="study-plan" aria-label={uiText("Quick start")}>
      <h1>{uiText("Quick start")}</h1>
      <div className="home-launcher">
        {subjects.length > 0 && <label className="home-choice">
          <span aria-hidden="true" style={{background:s?.color ?? 'var(--tf-muted)'}}/>
          <select aria-label={uiText("Quick start subject")} value={s?.id??''}
            title={s?.name} onChange={e=>plan.setSubject(Number(e.target.value))}>
            <option value="" disabled>{uiText("Choose a subject")}</option>
            {subjects.map(i=><option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
        </label>}
        <div className="home-duration">
          <div className="flex items-baseline gap-2 tabular-nums">
            <strong>{Math.round(plan.targetSeconds/60)}</strong>
            <span className="text-lg text-muted">{uiText("min")}</span>
          </div>
          {subjects.length > 0 && <Button variant="primary" size="lg" disabled={!s} onClick={onStart}>
            <svg width="15" height="16" viewBox="0 0 15 16" aria-hidden="true"><path fill="currentColor" d="M2 1L14 8L2 15Z"/></svg>
            {uiText(startLabel)}
          </Button>}
        </div>
        <div className="home-mode">
          <ModeControl value={plan.mode} onChange={plan.setMode} itemId={s?.id ?? null} targetSeconds={plan.targetSeconds} />
          <p className="text-sm text-muted"> {plan.mode==='adaptive' && !plan.suggestion?.basedOn ? uiText("Needs 5 sessions for an estimate") : uiText(mode.hint)}</p>
          <LengthForMode plan={plan}/>
        </div>
        {firstSession&&settings.panelAutoShow&&<div className="rounded-xl bg-focus/10 p-3 text-sm"><p>{uiText("Start opens your floating timer. You can return to A14 Pomodoro at any time.")}</p><label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={!settings.minimizeOnStart} onChange={e=>void set('minimizeOnStart',!e.target.checked)}/>{uiText("Keep this window open")}</label></div>}


        <div className="home-advanced border-t border-line pt-3">
          <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="flex w-full items-center gap-2 py-1 text-start text-base font-medium">
            <span className="text-muted">{more ? '▾' : '▸'}</span>{uiText("More options")}{!more && (
              <span className="min-w-0 flex-1 truncate text-end text-sm font-normal text-muted">
                {[planned?.label, settings.restMusic ? uiText('rest music') : null, settings.panelAutoShow ? uiText('panel') : null].filter(Boolean).join(' · ')}
              </span>
            )}
          </button>
          {more && (
            <div className="mt-2 flex flex-col divide-y divide-line">
              <div className="py-3"><GoalField value={goal} onChange={setGoal}/>{s && <SubjectStageLine itemId={s.id}/>}</div>
              <OptionRow label={uiText("Planned activity")} hint={uiText("Pre-selects the activity in the log.")}>
                <select className={`${inputBase} w-44 max-w-full`} value={settings.plannedActivity ?? ''} onChange={(e) => set('plannedActivity', e.target.value || null)}>
                  <option value="">{uiText("Not planned")}</option>
                  {activities.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
              </OptionRow>
              <OptionRow label={uiText("Study setup")} hint={setup.summary || 'Not set yet'}>
                <Button variant="quiet" size="sm" onClick={() => setEditingSetup(true)}>{uiText("Change")}</Button>
              </OptionRow>
              <OptionRow label={uiText("Rest music")} hint={uiText("1 min of rest per 5 min of focus (5 to 15); every fourth rest is long.")}>
                <Toggle checked={settings.restMusic} onChange={(v) => set('restMusic', v)} label={uiText("Play rest music")} />
              </OptionRow>
              <OptionRow label={uiText("Show the floating panel")}>
                <Toggle checked={settings.panelAutoShow} onChange={(v) => set('panelAutoShow', v)} label={uiText("Show the floating panel")} />
              </OptionRow>
              <OptionRow label={uiText("Minimise A14 Pomodoro")}>
                <Toggle checked={settings.minimizeOnStart} onChange={(v) => set('minimizeOnStart', v)} label={uiText("Minimise A14 Pomodoro")} />
              </OptionRow>
            </div>
          )}
        </div>
      </div>
      {editingSetup && <SetupDialog initial={setup.values} onClose={() => setEditingSetup(false)} />}
    </section>
  )
}

function OptionRow({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex min-h-14 flex-wrap items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="text-base">{label}</div>
        {hint && <div className="truncate text-sm text-muted">{hint}</div>}
      </div>
      {children}
    </div>
  )
}

/** An on/off switch, the same as in Settings. */
export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }): React.JSX.Element {
  return <SettingSwitch checked={checked} onChange={onChange} label={label} />
}

/** The study setup the next log starts from: a setup chosen here, or the default. */
function useStudySetup(needed: boolean): { values: LogValues; summary: string } {
  const schema = useLogSchema((s) => s.schema)
  const { setupOverride, setupDefaultMode } = useSettings((s) => s.settings)
  const [history, setHistory] = useState<LogValues[] | null>(null)
  useEffect(() => {
    if (!needed || history !== null) return
    void window.api.invoke('log:setupHistory').then(setHistory)
  }, [needed, history])
  return useMemo(() => {
    const values = setupOverride ?? setupDefault(schema, history ?? [], setupDefaultMode)
    return { values, summary: setupSummary(schema, values) }
  }, [schema, history, setupOverride, setupDefaultMode])
}

/** Edit the study setup for the next blocks. Saved as the setup to use until a log changes it. */
function SetupDialog({ initial, onClose }: { initial: LogValues; onClose: () => void }): React.JSX.Element {
  const schema = useLogSchema((s) => s.schema)
  const set = useSettings((s) => s.set)
  const [values, setValues] = useState<LogValues>(initial)
  const fields = fieldsIn(schema, 'setup')
  return (
    <Dialog title={uiText("Study setup")} onClose={onClose}>
      <div className="grid gap-6 lg:grid-cols-2">
        {fields.map((f) => (
          <FieldInput key={f.id} field={f} value={values[f.id]} onChange={(v: FieldValue) => setValues((p) => ({ ...p, [f.id]: v }))} />
        ))}
      </div>
      <div className="mt-8 flex justify-end gap-3">
        <Button variant="ghost" onClick={onClose}>{uiText("Cancel")}</Button>
        <Button
          variant="primary"
          onClick={async () => {
            await set('setupOverride', values)
            onClose()
          }}
        >{uiText("Use this setup")}</Button>
      </div>
    </Dialog>
  )
}

/** "7 h 40 of your first 20 hours" with the badge, under the chosen subject. */
function SubjectStageLine({ itemId }: { itemId: number }): React.JSX.Element | null {
  const st = useSubjectStage(itemId)
  if (!st || st.hours <= 0) return null
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
      <FirstHoursBadge stage={st.stage} />
      <span>{st.stage.first ? stageLine(st.hours, st.stage) : `${st.stage.name} · ${stageLine(st.hours, st.stage)}`}</span>
    </div>
  )
}
