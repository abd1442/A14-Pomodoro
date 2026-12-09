import { t as uiText } from '../i18n'
import { useMemo, useState } from 'react'
import { StageBar, useFieldStage } from '../components/Stage'
import { categoryAndChildren, categoryPath, rollUpTotals } from '@core/library'
import { openReviews } from '@core/stats'

import type { Category, Id } from '@core/types'
import { PlusIcon } from '../components/Icons'
import { Stats, timeOrDash } from '../components/overview'
import { Button, Menu, relativeDay } from '../components/ui'
import { useBlocks } from '../store/blocks'
import { useLibrary } from '../store/library'
import { useUi, type CategoryView } from '../store/ui'
import { CategoryTile, PageHeader, SubjectTile, TileGrid, ViewTabs } from './library/parts'
import { SubjectPage } from './library/SubjectPage'
import { useLibraryActions } from './library/useLibraryActions'
import { NotesView, ReviewView, StatsView } from './library/views'

export function LibraryTab(): React.JSX.Element {
  const route = useUi((s) => s.library)
  const categories = useLibrary((s) => s.categories)
  const items = useLibrary((s) => s.items)

  if (route.kind === 'subject' && items.some((i) => i.id === route.id)) return <SubjectPage id={route.id} view={route.view} />
  if (route.kind === 'category' && categories.some((c) => c.id === route.id)) return <CategoryPage id={route.id} view={route.view} />
  return <LibraryRoot />
}

const byOrder = (a: Category, b: Category): number => a.sortOrder - b.sortOrder || a.id - b.id

function useTotals(): ReturnType<typeof rollUpTotals> {
  const { categories, items, stats } = useLibrary()
  return useMemo(() => rollUpTotals(categories, items, [...stats.values()]), [categories, items, stats])
}

// --- Top level ---------------------------------------------------------------

function LibraryRoot(): React.JSX.Element {
  const { categories, loaded } = useLibrary()
  const openLibrary = useUi((s) => s.openLibrary)
  const [showArchived, setShowArchived] = useState(false)
  const totals = useTotals()
  const actions = useLibraryActions()
  const top = categories.filter((c) => c.parentId === null && (showArchived || !c.archived)).sort(byOrder)

  return (
    <div className="h-full overflow-y-auto">
      <div className="flex flex-col gap-8 px-10 py-9">
        <PageHeader crumbs={[{ label: 'Library' }]}>
          <label className="flex items-center gap-2 text-base text-muted">
            <input type="checkbox" className="size-4" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />{uiText("Show archived")}</label>
          <Button variant="primary" onClick={() => actions.newCategory(null)}>
            <PlusIcon />{uiText(" Add category")}</Button>
        </PageHeader>
        {loaded && (
          <TileGrid>
            {top.map((c) => (
              <CategoryTile
                key={c.id}
                category={c}
                totals={totals.get(c.id)}
                subCount={categories.filter((s) => s.parentId === c.id && !s.archived).length}
                onOpen={() => openLibrary({ kind: 'category', id: c.id, view: 'subjects' })}
                menu={actions.categoryMenu(c, top)}
              />
            ))}
          </TileGrid>
        )}
      </div>
      {actions.dialogs}
    </div>
  )
}

// --- Category page -----------------------------------------------------------

function CategoryPage({ id, view }: { id: Id; view: CategoryView }): React.JSX.Element {
  const { categories, items, stats } = useLibrary()
  const blocks = useBlocks((s) => s.blocks)
  const openLibrary = useUi((s) => s.openLibrary)
  const openSubject = useUi((s) => s.openSubject)
  const [showArchived, setShowArchived] = useState(false)
  const totals = useTotals()
  const actions = useLibraryActions()

  const category = categories.find((c) => c.id === id)!
  const path = categoryPath(categories, id)
  const t = totals.get(id) ?? { focusSeconds: 0, blocks: 0, subjects: 0, lastStudiedAt: null }
  const inside = useMemo(() => new Set(categoryAndChildren(categories, id)), [categories, id])
  const insideItems = useMemo(() => new Set(items.filter((i) => inside.has(i.categoryId)).map((i) => i.id)), [items, inside])
  const myBlocks = useMemo(() => blocks.filter((b) => insideItems.has(b.itemId)), [blocks, insideItems])
  const reviewCount = openReviews(myBlocks).length
  const setView = (v: CategoryView): void => openLibrary({ kind: 'category', id, view: v })

  const subs = categories.filter((c) => c.parentId === id && (showArchived || !c.archived)).sort(byOrder)
  const direct = items.filter((i) => i.categoryId === id && (showArchived || !i.archived)).sort((a, b) => a.name.localeCompare(b.name))
  const siblings = categories.filter((c) => c.parentId === category.parentId).sort(byOrder)

  return (
    <div className="h-full overflow-y-auto">
      <div className="flex flex-col gap-7 px-10 py-9">
        <PageHeader
          crumbs={[
            { label: 'Library', onClick: () => openLibrary({ kind: 'root' }) },
            ...path.map((c) =>
              c.id === id ? { label: c.name } : { label: c.name, onClick: () => openLibrary({ kind: 'category', id: c.id, view: 'subjects' }) }
            )
          ]}
        >
          <Menu label={`Options for ${category.name}`} items={actions.categoryMenu(category, siblings)} />
          <Button variant="primary" onClick={() => actions.newSubject(id)}>
            <PlusIcon />{uiText(" Add subject")}</Button>
        </PageHeader>

        <Stats
          items={[
            { label: 'studied', value: timeOrDash(t.focusSeconds) },
            { label: t.blocks === 1 ? 'session' : 'sessions', value: String(t.blocks) },
            { label: t.subjects === 1 ? 'subject' : 'subjects', value: String(t.subjects) },
            { label: 'last studied', value: relativeDay(t.lastStudiedAt) }
          ]}
        />
        <FieldStage categoryId={id} color={category.color} />

        <ViewTabs<CategoryView>
          value={view}
          onChange={setView}
          tabs={[
            { value: 'subjects', label: 'Subjects' },
            { value: 'notes', label: 'Notes' },
            { value: 'review', label: 'To review', count: reviewCount },
            { value: 'stats', label: 'Stats' }
          ]}
        />

        {view === 'subjects' && (
          <>
            {category.parentId === null && (
              <section className="flex flex-col gap-4">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-xl font-semibold">{uiText("Sub-categories")}</h2>
                  <Button variant="quiet" size="sm" onClick={() => actions.newCategory(id)}>
                    <PlusIcon />{uiText(" Add sub-category")}</Button>
                </div>
                {subs.length ? (
                  <TileGrid>
                    {subs.map((c) => (
                      <CategoryTile
                        key={c.id}
                        category={c}
                        totals={totals.get(c.id)}
                        subCount={0}
                        onOpen={() => openLibrary({ kind: 'category', id: c.id, view: 'subjects' })}
                        menu={actions.categoryMenu(c, subs)}
                      />
                    ))}
                  </TileGrid>
                ) : (
                  <p className="text-base text-muted">{uiText("No groups yet.")}</p>
                )}
              </section>
            )}
            <section className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-xl font-semibold">{uiText("Subjects")}</h2>
                <label className="flex items-center gap-2 text-base text-muted">
                  <input type="checkbox" className="size-4" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />{uiText("Show archived")}</label>
              </div>
              {direct.length ? (
                <TileGrid>
                  {direct.map((item) => (
                    <SubjectTile key={item.id} item={item} stats={stats.get(item.id)} onOpen={() => openSubject(item.id)} menu={actions.subjectMenu(item)} />
                  ))}
                </TileGrid>
              ) : (
                <button
                  type="button"
                  onClick={() => actions.newSubject(id)}
                  className={`rounded-2xl border-2 border-dashed border-line text-muted hover:border-muted hover:text-ink ${
                    subs.length ? 'px-6 py-5 text-base' : 'px-8 py-12 text-lg'
                  }`}
                >
                  {subs.length ? uiText("Subjects can also sit directly in {value0}, outside the sub-categories.", {value0: (category.name)}) : uiText("Add the first subject here")}
                </button>
              )}
            </section>
          </>
        )}

        {view === 'notes' && <NotesView blocks={myBlocks} onOpen={(b) => useUi.getState().openHistorySession(b.sessionId)} />}
        {view === 'review' && <ReviewView blocks={myBlocks} onOpen={(b) => openSubject(b.itemId, 'review')} />}
        {view === 'stats' && <StatsView blocks={myBlocks} items={items.filter((i) => insideItems.has(i.id))} heatMap={false} />}
      </div>
      {actions.dialogs}
    </div>
  )
}

/** Hours in the whole field (the category and its sub-categories) and its stage. */
function FieldStage({ categoryId, color }: { categoryId: Id; color: string }): React.JSX.Element | null {
  const f = useFieldStage(categoryId)
  if (!f || f.hours <= 0) return null
  return (
    <div className="max-w-xl rounded-2xl border border-line bg-surface px-6 py-4">
      <div className="mb-2 text-sm text-muted">{uiText("Hours in this field")}</div>
      <StageBar hours={f.hours} stage={f.stage} color={color} />
    </div>
  )
}
