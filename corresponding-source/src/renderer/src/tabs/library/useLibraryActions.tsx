import { useState } from 'react'
import type { Category, Id, Item } from '@core/types'
import { confirmAction, showMessage } from '../../components/appDialogs'
import { ItemForm } from '../../components/ItemForm'
import type { Menu } from '../../components/ui'
import { t as uiText } from '../../i18n'
import { useLibrary } from '../../store/library'
import { CategoryEditor, MoveEditor, blankItem, toInput, type CategoryDialogState, type MoveDialogState } from './editors'

type ItemDialog = { mode: 'new'; categoryId: Id } | { mode: 'edit'; item: Item } | null

/** Shared dialogs and the option menus for tiles. */
export function useLibraryActions(): {
  dialogs: React.ReactNode
  categoryMenu: (c: Category, siblings: Category[]) => React.ComponentProps<typeof Menu>['items']
  editSubject: (i: Item) => void
  subjectMenu: (i: Item) => React.ComponentProps<typeof Menu>['items']
  newCategory: (parentId: Id | null) => void
  newSubject: (categoryId: Id) => void
} {
  const items = useLibrary((s) => s.items)
  const lib = useLibrary.getState()
  const [itemDialog, setItemDialog] = useState<ItemDialog>(null)
  const [catDialog, setCatDialog] = useState<CategoryDialogState | null>(null)
  const [moveDialog, setMoveDialog] = useState<MoveDialogState | null>(null)

  const dialogs = (
    <>
      {itemDialog && (
        <ItemForm
          editing={itemDialog.mode === 'edit' ? itemDialog.item : undefined}
          initial={itemDialog.mode === 'edit' ? toInput(itemDialog.item) : blankItem(itemDialog.categoryId, items)}
          onCancel={() => setItemDialog(null)}
          onSave={async (input) => {
            if (itemDialog.mode === 'edit') await lib.updateItem(itemDialog.item.id, input)
            else await lib.createItem(input)
            setItemDialog(null)
          }}
        />
      )}
      {catDialog && <CategoryEditor dialog={catDialog} onClose={() => setCatDialog(null)} />}
      {moveDialog && <MoveEditor dialog={moveDialog} onClose={() => setMoveDialog(null)} />}
    </>
  )

  return {
    dialogs,
    newCategory: (parentId) => setCatDialog({ mode: 'new', parentId }),
    newSubject: (categoryId) => setItemDialog({ mode: 'new', categoryId }),
    editSubject: (item) => setItemDialog({ mode: 'edit', item }),
    categoryMenu: (c, siblings) => {
      const ids = siblings.map((s) => s.id)
      const i = ids.indexOf(c.id)
      return [
        { label: 'Rename and colour…', onSelect: () => setCatDialog({ mode: 'edit', category: c }) },
        { label: 'Move earlier', disabled: i <= 0, onSelect: () => lib.moveCategoryInOrder(c.id, -1, ids) },
        { label: 'Move later', disabled: i < 0 || i >= ids.length - 1, onSelect: () => lib.moveCategoryInOrder(c.id, 1, ids) },
        { label: 'Move to…', onSelect: () => setMoveDialog({ kind: 'category', category: c }) },
        'separator',
        c.archived
          ? { label: 'Restore', onSelect: () => lib.setCategoryArchived(c.id, false) }
          : { label: 'Archive', danger: true, onSelect: () => lib.setCategoryArchived(c.id, true) },
        { label: 'Delete category', danger: true, onSelect: async () => {
          const destination = uiText(c.parentId === null ? 'Uncategorised' : 'the parent category')
          if (!await confirmAction(uiText('Delete “{name}”? This category cannot be restored.\n\nSubjects move to {destination}; sub-categories move up one level. All subjects, notes and study history are kept.',{name:c.name,destination}), 'Delete category', 'Delete category?', true)) return
          try { await lib.deleteCategory(c.id) } catch (error) { void showMessage(error instanceof Error ? error.message : 'Could not delete this category.') }
        } }
      ]
    },
    subjectMenu: (item) => [
      { label: 'Edit…', onSelect: () => setItemDialog({ mode: 'edit', item }) },
      { label: 'Move to…', onSelect: () => setMoveDialog({ kind: 'item', item }) },
      'separator',
      item.archived
        ? { label: 'Restore', onSelect: () => lib.setItemArchived(item.id, false) }
        : { label: 'Archive', danger: true, onSelect: () => lib.setItemArchived(item.id, true) }
    ]
  }
}
