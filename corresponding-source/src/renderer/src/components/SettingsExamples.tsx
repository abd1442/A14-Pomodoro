import { t as uiText } from '../i18n'
import { useState } from 'react'
import { planRest } from '@core/rest'
import { useSettings } from '../store/session'

export function RestExample(): React.JSX.Element {
  const rules = useSettings((s) => s.settings.restRules)
  const [minutes, setMinutes] = useState(25)
  const [number, setNumber] = useState(1)
  const plan = planRest(minutes*60,number-1,rules)
  return <div className="explanation-card m-6 rounded-xl border border-rest/20 bg-rest/5 p-5">
    <div className="flex flex-wrap justify-between gap-3"><h3 className="font-semibold">{uiText("Try your rest rules")}</h3><span className="text-sm text-muted">{uiText("Example · uses your current rules")}</span></div>
    <div className="mt-4 grid items-center gap-5 md:grid-cols-2"><div><label className="block text-sm">{uiText("Example focus time: ")}<strong>{minutes}{uiText(" min")}</strong><input aria-label={uiText("Example focus minutes")} type="range" min={5} max={90} step={5} value={minutes} onChange={(e)=>setMinutes(Number(e.target.value))} className="mt-3 w-full accent-[var(--tf-focus)]"/></label><label className="mt-3 flex items-center gap-3 text-sm">{uiText("Rest number in this sitting")}<select aria-label={uiText("Example rest number")} value={number} onChange={(e)=>setNumber(Number(e.target.value))} className="rounded-lg border border-line bg-surface px-3 py-2">{Array.from({length:12},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select></label></div>
    <div className="rounded-xl border border-line bg-surface p-4"><div aria-hidden="true" className="flex h-8 overflow-hidden rounded-lg"><span className="bg-focus" style={{flex:minutes}}/><span className="bg-rest" style={{flex:plan.seconds/60}}/></div><div className="mt-3 flex flex-wrap justify-between gap-2 text-sm"><span className="text-focus">{minutes}{uiText(" min focus")}</span><strong className="text-rest">{plan.seconds/60}{uiText(" min ")}{plan.long?uiText("long rest"):uiText("rest")}</strong></div><p className="mt-2 text-sm text-muted">{plan.long?uiText("This rest uses your long-rest length."):uiText("Scales with focus time, then stays within your shortest and longest rest.")}</p></div></div>
  </div>
}
