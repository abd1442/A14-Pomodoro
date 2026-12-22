import { useMemo, useState } from 'react'
import { memoryCurve, type Check, type CheckOf } from '@core/diagnosis'
import { addDays } from '@core/studyDay'
import type { Id } from '@core/types'
import { formatDate, t } from '../../i18n'
import { useLibrary } from '../../store/library'
import { useNotebook } from '../../store/notebook'
import { useSettings } from '../../store/session'
import { Button } from '../ui'

const W = 640, H = 330
/** A drawing of remembering and forgetting along real study days. Tap a coming day to add a return. */
function Curve({ days, compare, today, color }: { days: string[]; compare?: { days: string[]; label: string; other: string }; today: string; color: string }): React.JSX.Element {
  const [added, setAdded] = useState<number[]>([])
  const [spread, setSpread] = useState(false)
  const base = spread && compare ? compare.days : days
  const from = [days[0], compare?.days[0] ?? days[0]].sort()[0]
  const off = (d: string): number => Math.round((Date.parse(d) - Date.parse(from)) / 86_400_000)
  const now = off(today), until = now + 14
  const x = (d: number): number => 12 + (d / until) * (W - 24), y = (l: number): number => H - 40 - l * (H - 68)
  const past = base.map(off), returns = [...past, ...added.map((a) => now + a)]
  const line = memoryCurve(returns, until), plain = memoryCurve(past, until)
  const path = (l: { day: number; level: number }[]): string => l.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)} ${y(p.level).toFixed(1)}`).join('')
  const soon = line.filter((p) => p.day <= now), later = line.filter((p) => p.day >= now)
  return (
    <div className="cd" style={{ '--c': color } as React.CSSProperties}>
      <svg className="cd-curve" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t('Memory falls after each study day and falls more slowly after each return')}>
        <path className="cd-area" d={`${path(line)}L${x(until)} ${y(0)}L${x(line[0].day)} ${y(0)}Z`} />
        <path className="cd-base" d={`M12 ${y(0)}H${W - 12}`} />
        {!!added.length && <path className="cd-ghost" d={path(plain.filter((p) => p.day >= now))} />}
        <path className="cd-line" d={path(soon)} /><path className="cd-line cd-next" d={path(later)} />
        <path className="cd-now" d={`M${x(now)} 14V${y(0)}`} /><text x={x(now)} y={H - 10} textAnchor="middle">{t('Today')}</text>
        {returns.map((d) => <circle key={d} className={d > now ? 'cd-new' : ''} cx={x(d)} cy={y(1)} r="5" />)}
        <text x={x(0)} y={H - 10}>{formatDate(from, { day: 'numeric', month: 'short' })}</text>
      </svg>
      <div className="cd-days" style={{ insetInlineStart: `${(x(now) / W) * 100}%`, insetInlineEnd: `${(12 / W) * 100}%` }}>{Array.from({ length: 14 }, (_, i) => i + 1).map((d) => {
        const label = t('Return on {day}', { day: formatDate(addDays(today, d), { weekday: 'short', day: 'numeric', month: 'short' }) })
        return <button key={d} type="button" aria-pressed={added.includes(d)} title={label} aria-label={label} onClick={() => setAdded((a) => (a.includes(d) ? a.filter((v) => v !== d) : [...a, d]))} />
      })}</div>
      <div className="cd-foot">
        {compare ? <><Button size="sm" aria-pressed={!spread} onClick={() => setSpread(false)}>{compare.other}</Button><Button size="sm" aria-pressed={spread} onClick={() => setSpread(true)}>{compare.label}</Button></>
          : <><Button size="sm" onClick={() => setAdded(added.length ? [] : [1, 4, 10])}>{t(added.length ? 'Clear returns' : 'Add three returns')}</Button><span>{t('Or tap a day after today.')}</span></>}
        <small>{t('A drawing of the idea, not a measurement.')}</small>
      </div>
    </div>
  )
}

const SAMPLE = ['Rain screen, then an air gap', 'Insulation outside the wall', 'The wall carries the load', 'Vapour moves from warm to cold']
/** The last note, covered line by line. */
function CoverPage(): React.JSX.Element {
  const entries = useNotebook((s) => s.entries)
  const lines = useMemo(() => {
    const own = entries.find((e) => e.source !== 'review' && e.text.trim().split(/\r?\n|(?<=[.!?])\s+/).filter((l) => l.trim().length > 12).length >= 2)
    const text = own ? own.text.split(/\r?\n|(?<=[.!?])\s+/).map((l) => l.trim()).filter((l) => l.length > 12).slice(0, 4) : SAMPLE.map((l) => t(l))
    return text.map((l) => (l.length > 90 ? `${l.slice(0, 88)}…` : l))
  }, [entries])
  const [covered, setCovered] = useState(false)
  const [open, setOpen] = useState<number[]>([])
  return (
    <div className="cd">
      <ol className="cd-page" data-covered={covered || undefined}>{lines.map((l, i) => <li key={i}><button type="button" data-open={!covered || open.includes(i) || undefined} disabled={!covered} onClick={() => setOpen((o) => [...o, i])}><span dir="auto">{l}</span></button></li>)}</ol>
      <div className="cd-foot"><Button size="sm" onClick={() => { setCovered(!covered); setOpen([]) }}>{t(covered ? 'Show the page' : 'Cover the page')}</Button><span>{t(covered ? 'Say each line, then tap it to check.' : 'Read these lines once. Then cover them.')}</span></div>
    </div>
  )
}

function Familiar(): React.JSX.Element {
  const [read, setRead] = useState(1)
  const [tests, setTests] = useState(0)
  const feel = Math.min(96, 38 + read * 16 + tests * 3), back = Math.min(92, 20 + read * 3 + tests * 20)
  return (
    <div className="cd">
      <div className="cd-two">
        <div><span>{t('How known it feels')}</span><i><b data-kind="felt" style={{ width: `${feel}%` }} /></i></div>
        <div><span>{t('What comes back later')}</span><i><b data-kind="back" style={{ width: `${back}%` }} /></i></div>
      </div>
      <div className="cd-foot"><Button size="sm" onClick={() => setRead((n) => Math.min(4, n + 1))}>{t('Read it again')}</Button><Button size="sm" onClick={() => setTests((n) => Math.min(4, n + 1))}>{t('Test yourself')}</Button>{(read > 1 || tests > 0) && <Button size="sm" variant="ghost" onClick={() => { setRead(1); setTests(0) }}>{t('Start over')}</Button>}<small>{t('A drawing of the idea, not a measurement.')}</small></div>
    </div>
  )
}

const SETTLE = 4
function BreakCost({ c }: { c: CheckOf<'drift'> }): React.JSX.Element {
  const [calm, setCalm] = useState(false)
  const w = c.worst ?? { minutes: 40, breaks: [{ at: 9, minutes: 3 }, { at: 18, minutes: 5 }, { at: 27, minutes: 2 }] }
  const total = w.minutes + w.breaks.reduce((n, b) => n + b.minutes, 0)
  const cut: { kind: 'focus' | 'away' | 'back'; from: number; len: number }[] = []
  let pos = 0, done = 0
  for (const b of calm ? [] : w.breaks) {
    const run = Math.max(0, b.at - done)
    if (run) cut.push({ kind: 'focus', from: pos, len: run })
    pos += run; done = Math.max(done, b.at)
    cut.push({ kind: 'away', from: pos, len: b.minutes }); pos += b.minutes
    const next = w.breaks.find((o) => o.at > b.at)?.at ?? w.minutes, settle = Math.max(0, Math.min(SETTLE, next - done))
    if (settle) { cut.push({ kind: 'back', from: pos, len: settle }); pos += settle; done += settle }
  }
  if (done < w.minutes) cut.push({ kind: 'focus', from: pos, len: w.minutes - done })
  const away = w.breaks.reduce((n, b) => n + b.minutes, 0), back = cut.filter((k) => k.kind === 'back').reduce((n, k) => n + k.len, 0)
  return (
    <div className="cd">
      <div className="cd-session" role="img" aria-label={t('One session with its breaks and the time to settle again')}>{cut.map((k, i) => <i key={i} data-kind={k.kind} style={{ insetInlineStart: `${(k.from / total) * 100}%`, width: `${(k.len / total) * 100}%` }} />)}</div>
      <ul className="cc-legend"><li><i data-mark="deep" />{t('In the work')}</li><li><i data-mark="away" />{t('Away')}</li><li><i data-mark="settle" />{t('Finding your place again')}</li></ul>
      <p className="cd-say">{calm ? t('The same work, finished {minutes} minutes earlier.', { minutes: Math.max(1, Math.round(away)) }) : t('{away} minutes away, and about {back} more to settle again.', { away: Math.max(1, Math.round(away)), back: Math.max(1, Math.round(back)) })}</p>
      <div className="cd-foot"><Button size="sm" onClick={() => setCalm(!calm)}>{t(calm ? 'Put the breaks back' : 'Take out the breaks')}</Button><small>{t(c.worst ? 'Your most broken session. Settling time is an estimate.' : 'A drawing of the idea, not a measurement.')}</small></div>
    </div>
  )
}

function LengthLine({ c }: { c: CheckOf<'target'> }): React.JSX.Element {
  const [min, setMin] = useState(Math.max(10, Math.min(60, Math.round((c.typical || 25) / 5) * 5)))
  const [set, setSet] = useState(0)
  const reach = c.sessions.filter((s) => s.actual >= min * 0.98).length
  const top = Math.max(65, ...c.sessions.map((s) => Math.min(100, s.actual)))
  const save = async (): Promise<void> => { const s = useSettings.getState(); await s.set('focusTargetMinutes', min); await s.set('fixedMinutes', min); setSet(min) }
  return (
    <div className="cd">
      <div className="cd-line-plot"><div>{c.sessions.map((s, i) => <i key={s.id} data-in={s.actual >= min * 0.98 || undefined} style={{ insetInlineStart: `${(Math.min(100, s.actual) / top) * 100}%`, bottom: `${8 + ((i * 37) % 80)}%` }} title={`${Math.round(s.actual)} min`} />)}<u style={{ insetInlineStart: `${(min / top) * 100}%` }}><b>{min}</b></u></div>
        <input type="range" min={10} max={60} step={5} value={min} aria-label={t('Session length in minutes')} style={{ width: `${(50 / top) * 100}%`, marginInlineStart: `${(10 / top) * 100}%` }} onChange={(e) => setMin(Number(e.target.value))} /></div>
      <p className="cd-say">{t('{reach} of your last {count} sessions reach {min} minutes.', { reach, count: c.sessions.length, min })}</p>
      <div className="cd-foot"><Button size="sm" variant="primary" onClick={() => void save()}>{t('Use {min} minutes', { min })}</Button><span role="status">{set === min ? t('Saved as your session length.') : ''}</span></div>
    </div>
  )
}

function RestDay(): React.JSX.Element {
  const [rests, setRests] = useState<number[]>([])
  let level = 1
  const parts = Array.from({ length: 5 }, (_, i) => { if (i) level = rests.includes(i) ? Math.min(0.97, level + 0.26) : level; const start = level; level = Math.max(0.12, level - 0.21); return { start, end: level } })
  const x = (i: number): number => i * 128 + 10
  return (
    <div className="cd">
      <div className="cd-rest">
        <svg viewBox="0 0 640 300" role="img" aria-label={t('Attention over five sessions, with the rests you add')}>{parts.map((p, i) => <path key={i} d={`M${x(i)} ${275 - p.start * 250}L${x(i) + 108} ${275 - p.end * 250}V275H${x(i)}Z`} />)}<path className="cd-base" d="M10 275H630" /></svg>
        {[1, 2, 3, 4].map((i) => <button key={i} type="button" aria-pressed={rests.includes(i)} aria-label={t('Rest before session {count}', { count: i + 1 })} style={{ insetInlineStart: `${((x(i) - 10) / 640) * 100}%` }} onClick={() => setRests((r) => (r.includes(i) ? r.filter((v) => v !== i) : [...r, i]))}>{rests.includes(i) ? t('Rest') : '+'}</button>)}
      </div>
      <div className="cd-foot"><span>{t('Tap a gap to add a rest.')}</span><small>{t('A drawing of the idea, not a measurement.')}</small></div>
    </div>
  )
}

const WAITS = ['Now', '1 day', '3 days', '7 days', '16 days', '35 days']
function CardWalk(): React.JSX.Element {
  const [box, setBox] = useState(0)
  return (
    <div className="cd">
      <div className="cd-walk">{WAITS.map((w, i) => <div key={w} data-on={i === box || undefined}><span /><small>{t(w)}</small></div>)}<b style={{ '--box': box } as React.CSSProperties} /></div>
      <p className="cd-say" role="status">{t(box === 0 ? 'The card is new, so you see it now.' : box === 5 ? 'You know this one. It leaves you alone for five weeks.' : 'You knew it, so it waits longer.')}</p>
      <div className="cd-foot"><Button size="sm" disabled={box === 5} onClick={() => setBox((b) => b + 1)}>{t('Got it')}</Button><Button size="sm" disabled={!box} onClick={() => setBox(0)}>{t('Missed it')}</Button></div>
    </div>
  )
}

const HELP = ['Full solution', 'Half solved', 'Only the start', 'Alone']
function Ladder(): React.JSX.Element {
  const [step, setStep] = useState(0)
  return (
    <div className="cd">
      <div className="cd-ladder">{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} data-given={i < [6, 3, 1, 0][step] || undefined} style={{ '--w': `${[92, 70, 84, 58, 78, 66][i]}%` } as React.CSSProperties}><span>{i < [6, 3, 1, 0][step] ? '' : t('You')}</span></i>)}</div>
      <div className="cd-foot">{HELP.map((h, i) => <Button key={h} size="sm" aria-pressed={i === step} onClick={() => setStep(i)}>{t(h)}</Button>)}</div>
    </div>
  )
}

/** A drawing to touch that explains why the finding matters. */
export function CheckDrawing({ check: c, picked, today }: { check: Check; picked: Id | null; today: string }): React.JSX.Element {
  const items = useLibrary((s) => s.items)
  const color = (id: Id | null): string => items.find((i) => i.id === id)?.color ?? 'var(--tf-recall)'
  switch (c.id) {
    case 'norecall': return <CoverPage />
    case 'fading': {
      const row = c.rows.find((r) => r.itemId === picked) ?? c.rows[0]
      return row ? <Curve key={row.itemId} days={row.days.slice(-6)} today={today} color={color(row.itemId)} /> : <Curve days={[addDays(today, -12), addDays(today, -9)]} today={today} color={color(null)} />
    }
    case 'bunched': {
      const studied = c.days.filter((d) => d.seconds > 0).map((d) => d.day), days = studied.length ? studied : [addDays(today, -10)]
      const start = days[0], top = c.days.reduce((a, b) => (b.seconds > a.seconds ? b : a), c.days[0]).day
      const even = [...new Set([...days, ...[-6, -3, 3].map((d) => addDays(top, d)).filter((d) => d <= today)])].sort()
      return <Curve key={start} days={days} compare={{ days: even, label: t('Spread out'), other: t('As you did it') }} today={today} color={color(c.itemId)} />
    }
    case 'drift': return <BreakCost c={c} />
    case 'illusion': return <Familiar />
    case 'target': return <LengthLine c={c} />
    case 'tired': return <RestDay />
    case 'review': return <CardWalk />
    case 'stuck': return <Ladder />
  }
}
