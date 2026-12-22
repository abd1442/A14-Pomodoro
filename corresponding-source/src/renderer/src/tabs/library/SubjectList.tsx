import { useEffect, useMemo, useState } from 'react'
import { orderSubjects } from '@core/library'
import { dueCards } from '@core/notebook'
import { weeklyBySubject } from '@core/rhythm'
import type { Category, Id } from '@core/types'
import { Menu, relativeDay } from '../../components/ui'
import { t } from '../../i18n'
import { useBlocks } from '../../store/blocks'
import { useLibrary } from '../../store/library'
import { useNotebook } from '../../store/notebook'
import { useSettings } from '../../store/session'
import { useToday } from '../../store/studyDay'
import { useUi } from '../../store/ui'
import type { useLibraryActions } from './useLibraryActions'

const byOrder = (a: Category, b: Category): number => a.sortOrder - b.sortOrder || a.id - b.id

function MiniBars({ weeks, color }: { weeks: number[] | undefined; color: string }): React.JSX.Element {
  const max = Math.max(1, ...(weeks ?? []))
  return <span className="sj-mini" aria-hidden="true">{(weeks ?? [0, 0, 0, 0, 0, 0]).map((s, i) => <i key={i} style={s ? { height: `${Math.max(12, (s / max) * 100)}%`, background: color } : undefined} />)}</span>
}

/** Every subject under its category, with the chosen one marked. */
export function SubjectList({ subjectId, categoryId, width, actions }: { subjectId: Id | null; categoryId: Id | null; width: number; actions: ReturnType<typeof useLibraryActions> }): React.JSX.Element {
  const { categories, items, stats } = useLibrary()
  const blocks = useBlocks((s) => s.blocks)
  const entries = useNotebook((s) => s.entries)
  const open = useNotebook((s) => s.open)
  const { dayStart, weekStartsOn } = useSettings((s) => s.settings)
  const today = useToday()
  const { openLibrary, openSubject } = useUi()
  const [query, setQuery] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  useEffect(() => { open() }, [open])

  const weeks = useMemo(() => weeklyBySubject(blocks, today, weekStartsOn, dayStart), [blocks, today, weekStartsOn, dayStart])
  const due = useMemo(() => { const m = new Map<Id, number>(); for (const e of dueCards(entries, Date.now())) m.set(e.itemId, (m.get(e.itemId) ?? 0) + 1); return m }, [entries])
  const q = query.trim().toLocaleLowerCase()
  const hidden = categories.some((c) => c.archived) || items.some((i) => i.archived)
  const visible = categories.filter((c) => showArchived || !c.archived)
  const inside = (id: Id) => orderSubjects(items.filter((i) => i.categoryId === id && (showArchived || !i.archived) && (!q || i.name.toLocaleLowerCase().includes(q))).map((i) => ({ ...i, lastUsedAt: stats.get(i.id)?.lastStudiedAt ?? null })))
  const target = categoryId ?? items.find((i) => i.id === subjectId)?.categoryId ?? visible.filter((c) => c.parentId === null).sort(byOrder)[0]?.id
  const top = categories.find((c) => c.id === target)
  const parent = top?.parentId ?? top?.id

  const group = (c: Category): React.JSX.Element | null => {
    const rows = inside(c.id), subs = visible.filter((s) => s.parentId === c.id).sort(byOrder).map(group)
    if (q && !rows.length && !subs.some(Boolean)) return null
    return (
      <section key={c.id} data-sub={c.parentId !== null || undefined}>
        <h2><button type="button" dir="auto" aria-current={categoryId === c.id ? 'page' : undefined} data-archived={c.archived || undefined} onClick={() => openLibrary({ kind: 'category', id: c.id, view: 'subjects' })}>{c.name}</button></h2>
        {rows.map((i) => {
          const cards = due.get(i.id)
          return (
            <button key={i.id} type="button" className="sj-row" aria-current={subjectId === i.id ? 'page' : undefined} data-archived={i.archived || undefined} onClick={() => openSubject(i.id)}>
              <i style={{ background: i.color }} />
              <span><b dir="auto">{i.pinned && <em aria-label={t('Pinned')}>★</em>}{i.name}</b><small>{relativeDay(i.lastUsedAt)}{cards ? ` · ${t('{count} to recall', { count: cards })}` : ''}</small></span>
              <MiniBars weeks={weeks.get(i.id)} color={i.color} />
            </button>
          )
        })}
        {!q && !rows.length && !subs.length && <button type="button" className="sj-add" onClick={() => actions.newSubject(c.id)}>{t('Add subject')}</button>}
        {subs}
      </section>
    )
  }
  const groups = visible.filter((c) => c.parentId === null).sort(byOrder).map(group)

  return (
    <nav className="sj-nav" style={{ width }} aria-label={t('Subjects')}>
      <header>
        <h1>{t('Subjects')}</h1>
        <Menu label={t('New')} text={t('New')} items={[
          { label: 'New subject', disabled: target === undefined, onSelect: () => actions.newSubject(target!) },
          { label: 'New category', onSelect: () => actions.newCategory(null) },
          { label: 'Add sub-category', disabled: parent === undefined, onSelect: () => actions.newCategory(parent!) }
        ]} />
      </header>
      <input dir="auto" type="search" className="nb-search" aria-label={t('Find a subject…')} placeholder={t('Find a subject…')} value={query} onChange={(e) => setQuery(e.target.value)} />
      {groups}
      {q && !groups.some(Boolean) && <p className="px-3 py-6 text-muted">{t('No subject matches.')}</p>}
      {hidden && <label className="sj-archived"><input type="checkbox" className="size-4" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />{t('Show archived')}</label>}
    </nav>
  )
}
