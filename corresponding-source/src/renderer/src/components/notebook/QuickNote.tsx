import { useRef, useState } from 'react'
import type { NoteKind } from '@core/notes'
import { t } from '../../i18n'
import { Button } from '../ui'
import { KindPicker } from './parts'

const PROMPT: Record<NoteKind, string> = { note: 'What did you just understand?', question: 'What should you be able to answer?', key: 'The one sentence worth keeping' }

/** Write a note into the running session. Ctrl+Enter saves; the text stays if saving fails. */
export function QuickNote({ autoFocus = false, onSaved }: { autoFocus?: boolean; onSaved?: () => void }): React.JSX.Element {
  const [kind, setKind] = useState<NoteKind>('note')
  const [text, setText] = useState('')
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLTextAreaElement>(null)
  const save = async (): Promise<void> => {
    if (busy || !text.trim()) return
    setBusy(true)
    setError('')
    try {
      await window.api.invoke('notes:quick', { kind, text, answer })
      setText('')
      setAnswer('')
      onSaved?.()
      input.current?.focus()
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e))
    } finally {
      setBusy(false)
    }
  }
  const keys = (e: React.KeyboardEvent): void => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void save()
    }
  }
  return (
    <div className="nb-quick" onKeyDown={keys}>
      <KindPicker value={kind} onChange={(k) => { setKind(k); input.current?.focus() }} />
      <textarea ref={input} autoFocus={autoFocus} dir="auto" className="nb-paper nb-quick-text" aria-label={t(PROMPT[kind])} placeholder={t(PROMPT[kind])} value={text} onChange={(e) => setText(e.target.value)} />
      {kind === 'question' && <textarea dir="auto" className="nb-paper nb-quick-answer" aria-label={t('Answer')} placeholder={t('The answer, or leave it for later')} value={answer} onChange={(e) => setAnswer(e.target.value)} />}
      {error && <p role="alert" className="text-sm text-status-error">{error}</p>}
      <div className="nb-quick-foot"><span>{t('Ctrl + Enter saves')}</span><Button variant="primary" size="sm" disabled={busy || !text.trim()} onClick={() => void save()}>{t('Save note')}</Button></div>
    </div>
  )
}
