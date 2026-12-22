import { useMemo, useState } from 'react'
import { cloze, type NotebookEntry, type ReviewGrade } from '@core/notebook'
import { t } from '../../i18n'
import { useLibrary } from '../../store/library'
import { Button } from '../ui'
import { KindIcon, SOURCE_LABEL, entryHeading } from './parts'

/** One card from your own notes: answer a question, or rebuild a key point word by word. */
export function ReviewCard({ entry, onGrade }: { entry: NotebookEntry; onGrade: (g: ReviewGrade) => void }): React.JSX.Element {
  const item = useLibrary((s) => s.items.find((i) => i.id === entry.itemId))
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState<number[]>([])
  const parts = useMemo(() => (entry.source === 'key' ? cloze(entry.text || entry.title) : []), [entry])
  const gaps = parts.filter((p) => p.hidden).length
  const revealed = open || (entry.source === 'key' && shown.length >= gaps)
  return (
    <div className="rc">
      <p className="rc-origin"><KindIcon kind={entry.source} /><span>{t(SOURCE_LABEL[entry.source])}</span><i style={{ background: item?.color }} /><span dir="auto">{item?.name}</span></p>
      {entry.source === 'key'
        ? <p dir="auto" className="rc-text">{parts.map((p, i) => p.hidden
            ? <button key={i} type="button" className="rc-gap" data-open={revealed || shown.includes(i) || undefined} aria-label={revealed || shown.includes(i) ? p.text : t('Hidden word. Show it.')} onClick={() => setShown((s) => (s.includes(i) ? s : [...s, i]))}>{p.text}</button>
            : <span key={i}>{p.text}</span>)}</p>
        : <p dir="auto" className="rc-text">{entry.text || entryHeading(entry)}</p>}
      {entry.source === 'question' && revealed && <p dir="auto" className="rc-answer">{entry.answer || t('No answer saved yet. Check your material, then add it to the note.')}</p>}
      <div className="rc-actions">
        {!revealed
          ? <><p className="text-muted">{t(entry.source === 'key' ? 'Say each hidden word, then tap it.' : 'Answer in your head or out loud first.')}</p><Button variant="primary" onClick={() => setOpen(true)}>{t(entry.source === 'key' ? 'Show all' : 'Show answer')}</Button></>
          : <><p className="text-muted">{t('How did it go?')}</p><Button onClick={() => onGrade('again')}>{t('Missed it')}</Button><Button onClick={() => onGrade('partly')}>{t('Partly')}</Button><Button variant="primary" onClick={() => onGrade('got')}>{t('Got it')}</Button></>}
      </div>
    </div>
  )
}
