import { useCallback, useEffect, useState } from 'react'
import type { Id, ItemResource } from '@core/types'
import { LinkStatus } from '../../components/LinkStatus'
import { Button, Menu, inputBase } from '../../components/ui'
import { t as uiText } from '../../i18n'

/** Bookmarks for a subject: a title plus a link or a file path. */
export function ResourceList({ itemId }: { itemId: Id }): React.JSX.Element {
  const [list, setList] = useState<ItemResource[]>([])
  const [editing, setEditing] = useState<{ id?: Id; title: string; target: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => setList(await window.api.invoke('resources:list', itemId)), [itemId])
  useEffect(() => {
    void load()
  }, [load])

  const open = async (target: string): Promise<void> => {
    try {
      setError(null)
      await window.api.invoke('shell:open', target)
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e))
    }
  }
  const save = async (): Promise<void> => {
    if (!editing) return
    try {
      await window.api.invoke('resources:save', { ...editing, itemId })
      setEditing(null)
      setError(null)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(e))
    }
  }
  const move = async (i: number, d: -1 | 1): Promise<void> => {
    const ids = list.map((r) => r.id)
    const j = i + d
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    await window.api.invoke('resources:reorder', ids)
    await load()
  }

  return (
    <div className="flex flex-col gap-2">
      {!list.length && !editing && <p className="text-base text-muted">{uiText("Add a link or file for this subject.")}</p>}
      <ul className="flex flex-col gap-1">
        {list.map((r, i) => (
          <li key={r.id} className="group flex min-h-11 items-center gap-2 rounded-lg ps-3 -ms-3 hover:bg-surface-2/70">
            <button type="button" title={r.target} onClick={() => open(r.target)} className="min-w-0 flex-1 text-start">
              <span dir="auto" className="block truncate">
                {r.title}
              </span>
            </button>
            <Menu
                label={uiText('Options for {name}', { name: r.title })}
                items={[
                  { label: 'Edit…', onSelect: () => setEditing({ id: r.id, title: r.title, target: r.target }) },
                  { label: 'Move up', disabled: i === 0, onSelect: () => move(i, -1) },
                  { label: 'Move down', disabled: i === list.length - 1, onSelect: () => move(i, 1) },
                  'separator',
                  {
                    label: 'Remove',
                    danger: true,
                    onSelect: async () => {
                      await window.api.invoke('resources:delete', r.id)
                      await load()
                    }
                  }
                ]}
              />
          </li>
        ))}
      </ul>

      {editing ? (
          <form
            className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3"
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            <input autoFocus dir="auto" className={`${inputBase} w-full`} placeholder={uiText("Title")} value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
            <input
              className={`${inputBase} w-full`}
              placeholder={uiText("https://… or a file path")}
              value={editing.target}
              onChange={(e) => setEditing({ ...editing, target: e.target.value })}
            />
            <LinkStatus value={editing.target} kind="resource" />
            <Button
              variant="quiet"
              onClick={async () => {
                const path = await window.api.invoke('shell:pickFile')
                if (path) setEditing({ ...editing, target: path, title: editing.title || path.split(/[\\/]/).pop() || '' })
              }}
            >{uiText("Choose file…")}</Button>
            <Button variant="primary" type="submit">{uiText("Save")}</Button>
            <Button variant="ghost" onClick={() => setEditing(null)}>{uiText("Cancel")}</Button>
          </form>
        ) : (
          <Button variant="quiet" className="self-start" onClick={() => setEditing({ title: '', target: '' })}>{uiText("Add a link or file")}</Button>
        )}
      {error && <p role="alert" className="text-base text-status-error">{error}</p>}
    </div>
  )
}
