import { useEffect, useMemo, useRef, useState } from 'react'
import { EMPTY_DESTINATION } from '@core/notes'
import type { Id } from '@core/types'
import { formatDate, t } from '../../i18n'
import { useLibrary } from '../../store/library'
import { useNotebook } from '../../store/notebook'
import { KindIcon, entryHeading } from '../notebook/parts'
import { Button } from '../ui'

/** Write what you remember from one session, then see what you wrote at the time beside it. */
export function RecallNow({ itemId, guess = false }: { itemId: Id | null; guess?: boolean }): React.JSX.Element {
  const entries = useNotebook((s) => s.entries)
  const refresh = useNotebook((s) => s.refresh)
  const items = useLibrary((s) => s.items)
  const source = useMemo(() => {
    const mine = entries.filter((e) => e.source !== 'review' && e.text.trim() && (itemId === null || e.itemId === itemId))
    const first = mine.find((e) => e.sessionId !== null) ?? mine[0]
    return first ? { at: first.at, itemId: first.itemId, notes: first.sessionId === null ? [first] : mine.filter((e) => e.sessionId === first.sessionId) } : null
  }, [entries, itemId])
  const [text, setText] = useState('')
  const [expected, setExpected] = useState(50)
  const [open, setOpen] = useState(false)
  const [kept, setKept] = useState(false)
  const [error, setError] = useState('')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.scrollIntoView({ block: 'nearest' }) }, [open])
  const subject = items.find((i) => i.id === (source?.itemId ?? itemId))
  if (!subject) return <p className="fy-empty">{t('Your notes appear here after your next session.')}</p>
  const keep = async (): Promise<void> => {
    try {
      await window.api.invoke('notes:save', { id: crypto.randomUUID(), itemId: subject.id, blockId: null, title: t('Recalled again'), text, strokes: [], image: null, destination: EMPTY_DESTINATION, kind: 'note', answer: '' }, false)
      setKept(true)
      await refresh()
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  return (
    <div className="rn" ref={box}>
      <p className="rn-from"><i style={{ background: subject.color }} /><b dir="auto">{subject.name}</b>{source && <span>{formatDate(new Date(source.at), { weekday: 'long', day: 'numeric', month: 'long' })}</span>}</p>
      {guess && !open && <label className="rn-guess"><span>{t('I will get back about {value}%', { value: expected })}</span><input type="range" min={0} max={100} step={10} value={expected} onChange={(e) => setExpected(Number(e.target.value))} /></label>}
      <div className="rn-pages" data-open={open || undefined}>
        <textarea dir="auto" className="nb-paper" aria-label={t('What do you remember?')} placeholder={t('What do you remember?')} value={text} onChange={(e) => { setText(e.target.value); setKept(false) }} />
        {open && <div className="rn-then">{source ? source.notes.map((n) => <p key={n.key} dir="auto"><KindIcon kind={n.source} size={16} /><span>{n.text || entryHeading(n)}</span></p>) : <p>{t('No notes from this subject yet. Check against your material.')}</p>}</div>}
      </div>
      {error && <p role="alert" className="text-status-error">{error}</p>}
      <div className="rn-foot">
        {!open ? <Button variant="primary" disabled={!text.trim()} onClick={() => setOpen(true)}>{t('Compare with my notes')}</Button>
          : <><Button variant="primary" disabled={kept || !text.trim()} onClick={() => void keep()}>{t(kept ? 'Saved' : 'Keep this as a note')}</Button><Button onClick={() => { setText(''); setOpen(false); setKept(false) }}>{t('Again')}</Button>{guess && <span>{t('You guessed {value}%. How much is really there?', { value: expected })}</span>}</>}
      </div>
    </div>
  )
}
