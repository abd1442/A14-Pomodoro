import { useEffect, useRef, useState } from 'react'
import type { LabId } from '@core/learn'
import { formatDate, t } from '../../i18n'
import { useLearn } from '../../store/learn'
import { Button } from '../ui'
import './lab.css'

const shuffle = <T,>(list: readonly T[]): T[] => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const NUMS = ['1', '2', '3', '4', '5', '6', '7', '8'], LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']

function Result({ rows, max, children, onAgain }: { rows: [string, number, string][]; max: number; children: React.ReactNode; onAgain: () => void }): React.JSX.Element {
  return (
    <div className="lab-result">
      {rows.map(([label, value, text], i) => <div key={label}><span>{t(label)}</span><i><u data-i={i} style={{ width: `${Math.max(1, (value / max) * 100)}%` }} /></i><b>{text}</b></div>)}
      <p>{children}</p>
      <Button onClick={onAgain}>{t('Again')}</Button>
    </div>
  )
}
const save = (id: LabId, first: number, second: number): void => void useLearn.getState().act({ type: 'lab', id, first: Math.round(first), second: Math.round(second) })

/** The same sixteen taps, first in two runs, then taking turns. */
function Switching(): React.JSX.Element {
  const [round, setRound] = useState(0), [at, setAt] = useState(0), [tiles, setTiles] = useState<string[]>([]), [times, setTimes] = useState<number[]>([]), [wrong, setWrong] = useState('')
  const start = useRef(0)
  const order = round === 2 ? NUMS.flatMap((n, i) => [n, LETTERS[i]]) : [...NUMS, ...LETTERS]
  const begin = (r: number): void => { setRound(r); setAt(0); setTiles(shuffle([...NUMS, ...LETTERS])); start.current = performance.now() }
  const tap = (x: string): void => {
    if (x !== order[at]) { setWrong(x); return }
    setWrong('')
    if (at < 15) { setAt(at + 1); return }
    const all = [...times, performance.now() - start.current]
    setTimes(all)
    if (round === 1) { setRound(1.5) } else { setRound(3); save('switch', all[0] / 100, all[1] / 100) }
  }
  if (round === 0) return <div className="lab-intro"><p>{t('Tap 1 to 8, then A to H. After that, take turns: 1, A, 2, B. It is the same sixteen taps.')}</p><Button variant="primary" onClick={() => { setTimes([]); begin(1) }}>{t('Start')}</Button></div>
  if (round === 1.5) return <div className="lab-intro"><p>{t('Now take turns: 1, A, 2, B, 3, C and so on.')}</p><Button variant="primary" onClick={() => begin(2)}>{t('Second round')}</Button></div>
  if (round === 3) {
    const cost = (times[1] - times[0]) / 1000
    return <Result max={Math.max(...times)} rows={[['One after the other', times[0], `${(times[0] / 1000).toFixed(1)} s`], ['Taking turns', times[1], `${(times[1] / 1000).toFixed(1)} s`]]} onAgain={() => { setTimes([]); begin(1) }}>{cost > 0.3 ? t('Switching cost you {seconds} seconds on sixteen taps.', { seconds: cost.toFixed(1) }) : t('No cost this time. Practice in the first round can hide it.')}</Result>
  }
  return <div className="lab-tap"><p>{t('Next')}: <b>{order[at]}</b></p><div className="lab-tiles">{tiles.map((x) => <button key={x} type="button" data-gone={order.indexOf(x) < at || undefined} data-wrong={wrong === x || undefined} onClick={() => tap(x)}>{x}</button>)}</div></div>
}

const CLAIMS: [string, boolean][] = [
  ['Rereading a chapter right away is one of the best ways to remember it.', false],
  ['Testing yourself can help later memory more than studying the same text again.', true],
  ['People learn better when teaching matches their learning style.', false],
  ['Spreading study over days usually beats the same time in one sitting.', true],
  ['If a text feels easy to read, you will remember it.', false],
  ['Sleep after studying helps memory.', true]
]
const SURE: [number, string][] = [[50, 'Guessing'], [70, 'Fairly sure'], [90, 'Very sure'], [100, 'Certain']]
/** How sure you feel against how often you are right. */
function Sure(): React.JSX.Element {
  const [at, setAt] = useState(0), [pick, setPick] = useState<boolean | null>(null), [answers, setAnswers] = useState<{ ok: boolean; sure: number }[]>([])
  const answer = (sure: number): void => {
    const all = [...answers, { ok: pick === CLAIMS[at][1], sure }]
    setAnswers(all); setPick(null); setAt(at + 1)
    if (all.length === CLAIMS.length) save('sure', all.reduce((n, a) => n + a.sure, 0) / all.length, (all.filter((a) => a.ok).length / all.length) * 100)
  }
  if (at === CLAIMS.length) {
    const sure = Math.round(answers.reduce((n, a) => n + a.sure, 0) / answers.length), right = Math.round((answers.filter((a) => a.ok).length / answers.length) * 100)
    return <Result max={100} rows={[['How sure you felt', sure, `${sure}%`], ['How often you were right', right, `${right}%`]]} onAgain={() => { setAt(0); setAnswers([]) }}>{t(sure > right + 8 ? 'You felt surer than your answers. A short test before you stop shows the same gap in your notes.' : sure < right - 8 ? 'You know more than you feel. Trust the attempt, not the feeling.' : 'Your feeling matched your answers.')}</Result>
  }
  return (
    <div className="lab-intro">
      <div className="lab-steps">{CLAIMS.map((_, i) => <i key={i} data-on={i <= at || undefined} />)}</div>
      <p>{t(CLAIMS[at][0])}</p>
      <div className="lab-row"><Button aria-pressed={pick === true} onClick={() => setPick(true)}>{t('True')}</Button><Button aria-pressed={pick === false} onClick={() => setPick(false)}>{t('False')}</Button></div>
      <div className="lab-row" data-off={pick === null || undefined}>{SURE.map(([v, l]) => <Button key={v} size="sm" disabled={pick === null} onClick={() => answer(v)}>{t(l)}</Button>)}</div>
    </div>
  )
}

const YEARS = ['1066', '1453', '1789', '1914', '1945', '1969', '1989', '2001', '2010']
/** Twelve loose digits, then twelve digits that make three years. */
function Digits(): React.JSX.Element {
  const [round, setRound] = useState(0), [value, setValue] = useState(''), [shown, setShown] = useState(false), [typed, setTyped] = useState(''), [scores, setScores] = useState<number[]>([])
  useEffect(() => { if (!shown) return; const timer = setTimeout(() => setShown(false), 6000); return () => clearTimeout(timer) }, [shown])
  const begin = (r: number): void => { setRound(r); setTyped(''); setValue(r === 1 ? Array.from({ length: 12 }, () => Math.floor(Math.random() * 10)).join('') : shuffle(YEARS).slice(0, 3).join('')); setShown(true) }
  const check = (): void => {
    const all = [...scores, [...value].filter((c, i) => typed.replace(/\D/g, '')[i] === c).length]
    setScores(all)
    if (round === 1) begin(2); else { setRound(3); save('chunk', all[0], all[1]) }
  }
  if (round === 0) return <div className="lab-intro"><p>{t('You see twelve digits for six seconds. Then type what you remember. The second set hides a pattern.')}</p><Button variant="primary" onClick={() => { setScores([]); begin(1) }}>{t('Start')}</Button></div>
  if (round === 3) return <Result max={12} rows={[['Loose digits', scores[0], `${scores[0]} / 12`], ['Grouped as years', scores[1], `${scores[1]} / 12`]]} onAgain={() => { setScores([]); begin(1) }}>{t('Three years are only three things to hold. Look for groups like this in your subject.')}</Result>
  return shown
    ? <div className="lab-intro"><p className="lab-digits" dir="ltr">{(round === 1 ? [value] : value.match(/.{4}/g)!).map((g, i) => <span key={i}>{g}</span>)}</p><i key={round} className="lab-clock" /></div>
    : <form className="lab-intro" onSubmit={(e) => { e.preventDefault(); check() }}><input autoFocus dir="ltr" className="lab-digits" inputMode="numeric" maxLength={14} aria-label={t('Type the digits in order')} value={typed} onChange={(e) => setTyped(e.target.value)} /><Button type="submit" variant="primary">{t('Check')}</Button></form>
}

export const LABS: Record<LabId, { title: string; about: string; show: (first: number, second: number) => string; body: () => React.JSX.Element }> = {
  switch: { title: 'The cost of switching', about: 'See what a jump between two tasks does to your speed.', show: (a, b) => `${(a / 10).toFixed(1)} s → ${(b / 10).toFixed(1)} s`, body: Switching },
  sure: { title: 'How sure are you?', about: 'Compare how sure you feel with how often you are right.', show: (a, b) => `${a}% → ${b}%`, body: Sure },
  chunk: { title: 'Twelve digits', about: 'Remember the same amount twice, once with a pattern.', show: (a, b) => `${a} → ${b} / 12`, body: Digits }
}

/** Small experiments on yourself. */
export function Lab(): React.JSX.Element {
  const picked = useLearn((s) => s.lab), results = useLearn((s) => s.data?.lab)
  const Body = LABS[picked].body
  return (
    <div className="lab">
      <nav aria-label={t('Experiments')}>{(Object.keys(LABS) as LabId[]).map((id) => {
        const r = results?.[id]
        return <button key={id} type="button" aria-pressed={picked === id} onClick={() => useLearn.setState({ lab: id })}><b>{t(LABS[id].title)}</b><span>{t(LABS[id].about)}</span>{r && <small>{t('Last time')}: <bdi dir="ltr">{LABS[id].show(r.first, r.second)}</bdi>, {formatDate(new Date(r.at), { day: 'numeric', month: 'short' })}</small>}</button>
      })}</nav>
      <section aria-label={t(LABS[picked].title)}><h2>{t(LABS[picked].title)}</h2><div className="lab-stage" key={picked}><Body /></div><p className="lab-note">{t('A demonstration for you, not a measure of ability.')}</p></section>
    </div>
  )
}
