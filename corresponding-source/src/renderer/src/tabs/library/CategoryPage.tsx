import { useMemo, useState } from 'react'
import { categoryAndChildren, categoryPath, orderSubjects, rollUpTotals } from '@core/library'
import { openReviews } from '@core/stats'
import type { Category, Item } from '@core/types'
import { StageBar, useFieldStage } from '../../components/Stage'
import { Card, Stats, timeOrDash } from '../../components/overview'
import { Button, Menu, relativeDay } from '../../components/ui'
import { t } from '../../i18n'
import { useBlocks } from '../../store/blocks'
import { useLibrary } from '../../store/library'
import { useUi, type CategoryView } from '../../store/ui'
import { ViewTabs, useStartSession } from './parts'
import type { useLibraryActions } from './useLibraryActions'
import { NotesView, ReviewView, StatsView } from './views'

const byOrder = (a: Category, b: Category): number => a.sortOrder - b.sortOrder || a.id - b.id

/** A category with everything inside it, its sub-categories included. */
export function CategoryPage({ category, view, actions }: { category: Category; view: CategoryView; actions: ReturnType<typeof useLibraryActions> }): React.JSX.Element {
  const id = category.id
  const { categories, items, stats } = useLibrary()
  const blocks = useBlocks((s) => s.blocks)
  const { openLibrary, openSubject } = useUi()
  const [showArchived, setShowArchived] = useState(false)
  const total = useMemo(() => rollUpTotals(categories, items, [...stats.values()]).get(id)!, [categories, items, stats, id])
  const field = useFieldStage(id)
  const inside = useMemo(() => { const ids = new Set(categoryAndChildren(categories, id)); return items.filter((i) => ids.has(i.categoryId)) }, [categories, items, id])
  const mine = useMemo(() => { const ids = new Set(inside.map((i) => i.id)); return blocks.filter((b) => ids.has(b.itemId)) }, [blocks, inside])
  const parent = categoryPath(categories, id).find((c) => c.id !== id)
  const siblings = categories.filter((c) => c.parentId === category.parentId).sort(byOrder)
  const groups = [category, ...categories.filter((c) => c.parentId === id && (showArchived || !c.archived)).sort(byOrder)]
  const rows = (c: Category): Item[] => orderSubjects(inside.filter((i) => i.categoryId === c.id && (showArchived || !i.archived)).map((i) => ({ ...i, lastUsedAt: stats.get(i.id)?.lastStudiedAt ?? null })))
  const hidden = inside.some((i) => i.archived) || categories.some((c) => c.parentId === id && c.archived)

  return (
    <div className="sj-page" style={{ '--sj': category.color } as React.CSSProperties}>
      <header className="sj-head">
        <div>
          <nav aria-label={t('Breadcrumb')}>{parent ? <button type="button" dir="auto" onClick={() => openLibrary({ kind: 'category', id: parent.id, view: 'subjects' })}>{parent.name}</button> : <span>{t('Category')}</span>}</nav>
          <h1><i /><span dir="auto">{category.name}</span></h1>
        </div>
        <Menu label={t('Options for {name}', { name: category.name })} items={actions.categoryMenu(category, siblings)} />
        {category.parentId === null && <Button onClick={() => actions.newCategory(id)}>{t('Add sub-category')}</Button>}
        <Button variant="primary" onClick={() => actions.newSubject(id)}>{t('Add subject')}</Button>
      </header>
      <Stats items={[
        { label: t('studied'), value: timeOrDash(total.focusSeconds) },
        { label: t(total.blocks === 1 ? 'session' : 'sessions'), value: String(total.blocks) },
        { label: t(total.subjects === 1 ? 'subject' : 'subjects'), value: String(total.subjects) },
        { label: t('last studied'), value: relativeDay(total.lastStudiedAt) }
      ]} />
      <div className="sj-main">
        <ViewTabs<CategoryView> value={view} onChange={(v) => openLibrary({ kind: 'category', id, view: v })} tabs={[
          { value: 'subjects', label: 'Subjects' },
          { value: 'notes', label: 'Notes' },
          { value: 'review', label: 'To review', count: openReviews(mine).length },
          { value: 'stats', label: 'Stats' }
        ]} />
        {view === 'subjects' && <>
          {groups.map((c) => {
            const list = rows(c)
            if (c.id === id && !list.length && groups.length > 1) return null
            return (
              <section key={c.id} className="sj-group">
                {c.id !== id && <header><h2><button type="button" dir="auto" onClick={() => openLibrary({ kind: 'category', id: c.id, view: 'subjects' })}>{c.name}</button></h2><Menu label={t('Options for {name}', { name: c.name })} items={actions.categoryMenu(c, groups.slice(1))} /></header>}
                {list.map((i) => <SubjectRow key={i.id} item={i} actions={actions} onOpen={() => openSubject(i.id)} />)}
                {!list.length && <button type="button" className="sj-add" onClick={() => actions.newSubject(c.id)}>{t('Add subject')}</button>}
              </section>
            )
          })}
          {hidden && <label className="sj-archived"><input type="checkbox" className="size-4" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />{t('Show archived')}</label>}
        </>}
        {view === 'notes' && <div className="pt-5"><NotesView blocks={mine} onOpen={(b) => useUi.getState().openHistorySession(b.sessionId)} /></div>}
        {view === 'review' && <div className="pt-5"><ReviewView blocks={mine} onOpen={(b) => openSubject(b.itemId, 'review')} /></div>}
        {view === 'stats' && <div className="flex flex-col gap-6 pt-5">
          {field && field.hours > 0 && <Card title={t('Hours in this field')}><StageBar hours={field.hours} stage={field.stage} color={category.color} /></Card>}
          <StatsView blocks={mine} items={inside} heatMap={false} />
        </div>}
      </div>
    </div>
  )
}

function SubjectRow({ item, actions, onOpen }: { item: Item; actions: ReturnType<typeof useLibraryActions>; onOpen: () => void }): React.JSX.Element {
  const stats = useLibrary((s) => s.stats.get(item.id))
  const startSession = useStartSession()
  const done = Math.round(stats?.progress ?? 0)
  return (
    <div className="sj-line" data-archived={item.archived || undefined} style={{ '--sj': item.color } as React.CSSProperties}>
      <button type="button" onClick={onOpen}>
        <i />
        <span className="sj-line-name"><b dir="auto">{item.name}</b><small>{relativeDay(stats?.lastStudiedAt ?? null)}</small></span>
        {item.totalUnits ? <span className="sj-progress"><i><b style={{ width: `${Math.min(100, (done / item.totalUnits) * 100)}%` }} /></i><span>{t('{done} of {total}', { done, total: item.totalUnits })} {t(item.defaultUnit)}</span></span> : <span />}
        <strong>{timeOrDash(stats?.focusSeconds ?? 0)}</strong>
      </button>
      <Menu label={t('Options for {name}', { name: item.name })} items={actions.subjectMenu(item)} />
      {item.archived ? <span /> : <Button size="sm" onClick={() => startSession(item)}>{t('Start session')}</Button>}
    </div>
  )
}
