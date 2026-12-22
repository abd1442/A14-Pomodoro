import { orderSubjects } from '@core/library'
import { Divider, usePane } from '../components/Split'
import { Button } from '../components/ui'
import { t } from '../i18n'
import { useLibrary } from '../store/library'
import { useUi } from '../store/ui'
import { CategoryPage } from './library/CategoryPage'
import { SubjectList } from './library/SubjectList'
import { SubjectPage } from './library/SubjectPage'
import { useLibraryActions } from './library/useLibraryActions'
import './library.css'

/** Subjects stay on the left; the chosen subject or category opens beside them. */
export function LibraryTab(): React.JSX.Element | null {
  const route = useUi((s) => s.library)
  const { categories, items, stats, loaded } = useLibrary()
  const width = usePane('subjects', 372)
  const actions = useLibraryActions()
  if (!loaded) return null

  const category = route.kind === 'category' ? categories.find((c) => c.id === route.id) : undefined
  // Until one is picked, the subject studied last is open.
  const latest = (): typeof items[number] | undefined => orderSubjects(items.filter((i) => !i.archived).map((i) => ({ ...i, pinned: false, lastUsedAt: stats.get(i.id)?.lastStudiedAt ?? null })))[0]
  const chosen = category ? undefined : (route.kind === 'subject' ? items.find((i) => i.id === route.id) : undefined) ?? latest()
  const item = chosen && items.find((i) => i.id === chosen.id)

  return (
    <div className="sj">
      <SubjectList subjectId={item?.id ?? null} categoryId={category?.id ?? null} width={width} actions={actions} />
      <Divider id="subjects" initial={372} min={270} max={560} side="start" />
      <main key={category ? `c${category.id}` : `s${item?.id}`}>
        {category ? <CategoryPage category={category} view={route.kind === 'category' ? route.view : 'subjects'} actions={actions} />
          : item ? <SubjectPage item={item} view={route.kind === 'subject' ? route.view : 'notes'} actions={actions} />
          : <div className="nb-none"><p>{t('Add a subject to see your notes, sessions and progress here.')}</p>{categories.length ? <Button variant="primary" onClick={() => actions.newSubject(categories[0].id)}>{t('Add subject')}</Button> : <Button variant="primary" onClick={() => actions.newCategory(null)}>{t('Add category')}</Button>}</div>}
      </main>
      {actions.dialogs}
    </div>
  )
}
