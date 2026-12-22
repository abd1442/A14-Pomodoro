import type { NoteKind } from '@core/notes'
import type { NotebookEntry, NotebookGroup, NotebookSource } from '@core/notebook'
import { t } from '../../i18n'
import './notebook.css'

/** One mark per kind of writing, the same everywhere it appears. */
const ICONS: Record<NotebookGroup, React.ReactNode> = {
  all: <path d="M4 5h12M4 10h12M4 15h8" />,
  pinned: <path d="M7 3h6l-1 5 3 3H5l3-3zM10 11v6" />,
  note: <path d="M5 3h7.5L15 5.5V17H5zM8 9h4M8 12h4" />,
  question: <><circle cx="10" cy="10" r="7" /><path d="M7.9 8.1a2.1 2.1 0 1 1 3.1 1.8c-.7.4-1 .8-1 1.6M10 14v.1" /></>,
  key: <path d="m10 3 2.1 4.4 4.9.6-3.6 3.4.9 4.8-4.3-2.4-4.3 2.4.9-4.8L3 8l4.9-.6z" />,
  recall: <path d="M4 10a6 6 0 1 1 2 4.5M4 16v-3.5h3.5M10 7v3.5l2.5 1.5" />,
  session: <><circle cx="10" cy="11" r="6" /><path d="M10 8v3l2 1M8 2.5h4" /></>,
  review: <path d="M5 3h10v14l-5-3.5L5 17z" />,
  stuck: <path d="M10 3 2.5 16.5h15zM10 8.5v3.5M10 14.4v.1" />
}
export const SOURCE_LABEL: Record<NotebookSource, string> = { note: 'Note', question: 'Question', key: 'Key point', recall: 'Recall', session: 'Session note', review: 'Review later', stuck: 'Stuck on' }

export function KindIcon({ kind, size = 18 }: { kind: NotebookGroup; size?: number }): React.JSX.Element {
  return <svg className="nb-kind" data-kind={kind} viewBox="0 0 20 20" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[kind]}</svg>
}

const KINDS: NoteKind[] = ['note', 'question', 'key']
export function KindPicker({ value, onChange }: { value: NoteKind; onChange: (k: NoteKind) => void }): React.JSX.Element {
  return (
    <div className="nb-kinds" role="group" aria-label={t('Kind of note')}>
      {KINDS.map((k) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>
          <KindIcon kind={k} size={16} />
          {t(SOURCE_LABEL[k])}
        </button>
      ))}
    </div>
  )
}

/** Heading and remaining words of an entry, without saying the first line twice. */
export function entryWords(e: NotebookEntry): { heading: string; rest: string } {
  const heading = entryHeading(e), text = e.text.trim(), first = text.split(/\r?\n/)[0].trim()
  // A title made from a long first line ends in an ellipsis: show the whole line instead.
  const made = heading.replace(/…$/, '')
  if (first === heading || (made.length > 20 && first.startsWith(made))) return { heading: first, rest: text.slice(first.length).trim() }
  return { heading, rest: text }
}

/** The words a card shows first: the title, unless it only repeats the text. */
export function entryHeading(e: NotebookEntry): string {
  const first = e.text.split(/\r?\n/).find((l) => l.trim())?.trim() ?? ''
  if (e.source === 'note' || e.source === 'question' || e.source === 'key') return e.title.trim() || first || t('Drawing')
  return first || t(e.source === 'review' ? 'Marked for review' : SOURCE_LABEL[e.source])
}
