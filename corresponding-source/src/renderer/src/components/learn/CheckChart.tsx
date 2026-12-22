import type { Check, CheckOf } from '@core/diagnosis'
import { DRIFT_SLOT } from '@core/diagnosis'
import { addDays } from '@core/studyDay'
import type { Id } from '@core/types'
import { formatDate, formatDuration, t } from '../../i18n'
import { useLibrary } from '../../store/library'
import { useUi } from '../../store/ui'

const useItem = (): ((id: Id) => { name: string; color: string }) => {
  const items = useLibrary((s) => s.items)
  return (id) => { const i = items.find((x) => x.id === id); return { name: i?.name ?? t('Deleted subject'), color: i?.color ?? 'var(--tf-muted)' } }
}
const openSession = (id: Id): void => useUi.getState().openHistorySession(id)
const shortDay = (d: string): string => formatDate(d, { day: 'numeric', month: 'short' })

function Legend({ items }: { items: [string, string][] }): React.JSX.Element {
  return <ul className="cc-legend">{items.map(([mark, label]) => <li key={label}><i data-mark={mark} />{t(label)}</li>)}</ul>
}

function RecallCells({ c }: { c: CheckOf<'norecall'> }): React.JSX.Element {
  const item = useItem()
  const days = [...new Set(c.sessions.map((s) => s.day))]
  return (
    <>
      <div className="cc-cells">{days.map((d) => <div key={d}><span>{c.sessions.filter((s) => s.day === d).map((s) => {
        const label = `${item(s.itemId).name}, ${shortDay(d)}. ${t(s.done ? 'Recalled' : 'No recall')}`
        return <button key={s.id} type="button" data-done={s.done || undefined} style={{ '--c': item(s.itemId).color } as React.CSSProperties} title={label} aria-label={label} onClick={() => openSession(s.id)} />
      })}</span><small>{formatDate(d, { day: 'numeric' })}</small></div>)}</div>
      <Legend items={[['full', 'Recalled'], ['open', 'No recall']]} />
    </>
  )
}

const SPAN = 42
function FadingRows({ c, today, picked, onPick }: { c: CheckOf<'fading'>; today: string; picked: Id | null; onPick: (id: Id) => void }): React.JSX.Element {
  const item = useItem()
  const from = addDays(today, 1 - SPAN)
  const at = (day: string): number => ((Date.parse(day) - Date.parse(from)) / 86_400_000 / (SPAN - 1)) * 100
  return (
    <div className="cc-rows">
      {c.rows.slice(0, 7).map((r) => {
        const last = Math.max(0, at(r.days[r.days.length - 1]))
        return (
          <button key={r.itemId} type="button" aria-pressed={picked === r.itemId} data-late={r.late || undefined} style={{ '--c': item(r.itemId).color } as React.CSSProperties} onClick={() => onPick(r.itemId)}>
            <span dir="auto">{item(r.itemId).name}</span>
            <span className="cc-track"><u style={{ insetInlineStart: `${last}%`, width: `${100 - last}%` }} />{r.days.filter((d) => d >= from).map((d) => <i key={d} style={{ insetInlineStart: `${at(d)}%` }} title={shortDay(d)} />)}</span>
            <b>{r.since === 0 ? t('Today') : t('{days} d', { days: r.since })}</b>
          </button>
        )
      })}
      <div className="cc-axis"><span /><span><em>{shortDay(from)}</em><em>{shortDay(addDays(from, 21))}</em><em>{t('Today')}</em></span><span /></div>
    </div>
  )
}

function Bars({ bars, mark, unit }: { bars: { key: string; label: string; value: number; text: string; hot?: boolean; color?: string }[]; mark?: number; unit?: string }): React.JSX.Element {
  const max = Math.max(...bars.map((b) => b.value), 0.0001)
  return (
    <div className="cc-bars" role="img" aria-label={bars.map((b) => `${b.label}: ${b.text}`).join('; ')}>
      {unit && <p className="cc-unit">{unit}</p>}
      <div>{bars.map((b, i) => (
        <span key={b.key} data-hot={b.hot || undefined} title={`${b.label}: ${b.text}`}>
          {mark === i && <s />}
          <span><i style={{ height: `${(b.value / max) * 100}%`, background: b.color }}>{bars.length <= 14 && b.value > 0 && <b>{b.text}</b>}</i></span>
          <small>{b.label}</small>
        </span>
      ))}</div>
    </div>
  )
}

function Drift({ c }: { c: CheckOf<'drift'> }): React.JSX.Element {
  const mark = c.fadeAt === null ? undefined : c.slots.findIndex((s) => s.from === c.fadeAt)
  return <Bars unit={t('Breaks in every 10 sessions, by minute')} mark={mark} bars={c.slots.map((s) => ({ key: String(s.from), label: `\u2066${s.from}–${s.from + DRIFT_SLOT}\u2069`, value: (s.breaks / s.sessions) * 10, text: ((s.breaks / s.sessions) * 10).toFixed(1), hot: c.fadeAt !== null && s.from >= c.fadeAt }))} />
}

function Pairs({ c }: { c: CheckOf<'illusion'> }): React.JSX.Element {
  const item = useItem()
  const list = c.pairs.slice(-16)
  return (
    <>
      <div className="cc-pairs">{list.map((p) => (
        <button key={p.id} type="button" data-over={p.felt > p.back || undefined} aria-label={t('{subject}: felt {felt}%, came back {back}%', { subject: item(p.itemId).name, felt: Math.round(p.felt), back: Math.round(p.back) })} title={item(p.itemId).name} onClick={() => openSession(p.id)}>
          <span><u style={{ bottom: `${Math.min(p.felt, p.back)}%`, height: `${Math.abs(p.felt - p.back)}%` }} /><i data-mark="felt" style={{ bottom: `${p.felt}%` }} /><i data-mark="back" style={{ bottom: `${p.back}%` }} /></span>
        </button>
      ))}</div>
      <Legend items={[['felt', 'Felt clear'], ['back', 'Came back']]} />
    </>
  )
}

function Planned({ c }: { c: CheckOf<'target'> }): React.JSX.Element {
  const item = useItem()
  const list = c.sessions.slice(-18), max = Math.max(...list.map((s) => Math.max(s.planned, s.actual)))
  return (
    <>
      <div className="cc-plan">{list.map((s) => (
        <button key={s.id} type="button" title={`${item(s.itemId).name}: ${Math.round(s.actual)} / ${Math.round(s.planned)} min`} aria-label={t('{subject}: {actual} of {planned} minutes', { subject: item(s.itemId).name, actual: Math.round(s.actual), planned: Math.round(s.planned) })} onClick={() => openSession(s.id)}>
          <u style={{ height: `${(s.planned / max) * 100}%` }} /><i style={{ height: `${(s.actual / max) * 100}%`, background: item(s.itemId).color }} />
        </button>
      ))}</div>
      <Legend items={[['plan', 'Planned'], ['full', 'Studied']]} />
    </>
  )
}

const BOX_WAIT = ['New', '1 day', '3 days', '7 days', '16 days', '35 days']
function Boxes({ c }: { c: CheckOf<'review'> }): React.JSX.Element {
  return (
    <div className="cc-boxes" role="img" aria-label={c.boxes.map((n, i) => `${t(BOX_WAIT[i])}: ${n}`).join('; ')}>
      {c.boxes.map((n, i) => <div key={i}><span>{Array.from({ length: Math.min(n, 9) }, (_, k) => <i key={k} style={{ '--i': k } as React.CSSProperties} />)}</span><b>{n}</b><small>{t(BOX_WAIT[i])}</small></div>)}
    </div>
  )
}

function Stuck({ c }: { c: CheckOf<'stuck'> }): React.JSX.Element {
  const item = useItem()
  const max = Math.max(...c.rows.map((r) => r.count), 1)
  if (!c.rows.length) return <p className="cc-empty">{t('Mark “stuck” during a session and it shows up here.')}</p>
  return <div className="cc-stuck">{c.rows.slice(0, 5).map((r) => <div key={r.itemId}><span dir="auto">{item(r.itemId).name}</span><span><i style={{ width: `${(r.count / max) * 100}%`, background: item(r.itemId).color }} /></span><b>{r.count}</b>{r.notes.slice(0, 2).map((n, i) => <p key={i} dir="auto">{n}</p>)}</div>)}</div>
}

/** The person's own records behind one finding. */
export function CheckChart({ check: c, today, picked, onPick }: { check: Check; today: string; picked: Id | null; onPick: (id: Id) => void }): React.JSX.Element {
  const item = useItem()
  switch (c.id) {
    case 'norecall': return <RecallCells c={c} />
    case 'fading': return <FadingRows c={c} today={today} picked={picked} onPick={onPick} />
    case 'drift': return <Drift c={c} />
    case 'illusion': return <Pairs c={c} />
    case 'bunched': return <Bars unit={c.itemId === null ? undefined : item(c.itemId).name} bars={c.days.map((d, i) => ({ key: d.day, label: i % 7 === 6 ? shortDay(d.day) : '', value: d.seconds, text: formatDuration(d.seconds), color: c.itemId === null ? undefined : item(c.itemId).color }))} />
    case 'target': return <Planned c={c} />
    case 'tired': return <Bars unit={t('Share of the session lost')} bars={c.places.map((p) => ({ key: String(p.place), label: p.place === 4 ? t('4th or later') : t(['1st', '2nd', '3rd'][p.place - 1]), value: p.lost, text: `${Math.round(p.lost)}%`, hot: c.from !== null && p.place >= c.from }))} />
    case 'review': return <Boxes c={c} />
    case 'stuck': return <Stuck c={c} />
  }
}

/** The same finding as a small mark for the list of checks. */
export function CheckMark({ check: c }: { check: Check }): React.JSX.Element {
  const bars = (values: number[], hot: (i: number) => boolean): React.ReactNode => {
    const max = Math.max(...values, 0.0001), w = 44 / values.length
    return values.map((v, i) => <rect key={i} x={i * w} y={24 - (v / max) * 22} width={Math.max(1, w - 1.5)} height={Math.max(1, (v / max) * 22)} rx="1" data-hot={hot(i) || undefined} />)
  }
  let mark: React.ReactNode = null
  if (c.state === 'wait') mark = <path d="M2 22H42" strokeDasharray="2 4" />
  else if (c.id === 'norecall') mark = c.sessions.slice(-12).map((s, i) => <circle key={s.id} cx={4 + (i % 6) * 7.2} cy={7 + Math.floor(i / 6) * 11} r="2.6" data-hot={s.done || undefined} data-open={!s.done || undefined} />)
  else if (c.id === 'fading') mark = c.rows.slice(0, 3).map((r, i) => <g key={r.itemId}><path d={`M2 ${5 + i * 8}H${Math.max(4, 42 - Math.min(38, r.since * 2.2))}`} /><circle cx={Math.max(4, 42 - Math.min(38, r.since * 2.2))} cy={5 + i * 8} r="2.4" data-hot={r.late || undefined} /></g>)
  else if (c.id === 'drift') mark = bars(c.slots.map((s) => s.breaks / s.sessions), (i) => c.fadeAt !== null && c.slots[i].from >= c.fadeAt)
  else if (c.id === 'illusion') { const n = c.pairs.length || 1, f = c.pairs.reduce((a, p) => a + p.felt, 0) / n, b = c.pairs.reduce((a, p) => a + p.back, 0) / n; mark = bars([f, b], (i) => i === 0 && f > b) }
  else if (c.id === 'bunched') { const max = Math.max(...c.days.map((d) => d.seconds)); mark = bars(c.days.slice(-21).map((d) => d.seconds), (i) => c.days.slice(-21)[i].seconds === max) }
  else if (c.id === 'target') mark = bars([c.planned, c.typical], (i) => i === 1)
  else if (c.id === 'tired') mark = bars(c.places.map((p) => p.lost), (i) => c.from !== null && c.places[i].place >= c.from)
  else if (c.id === 'review') mark = bars(c.boxes, (i) => i === 0)
  else mark = bars(c.rows.length ? c.rows.slice(0, 4).map((r) => r.count) : [0, 0, 0], (i) => i === 0)
  return <svg className="cc-mark" data-state={c.state} viewBox="0 0 44 26" width="44" height="26" aria-hidden="true">{mark}</svg>
}
