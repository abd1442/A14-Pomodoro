import type { Item } from '@core/types'
import { t as uiText } from '../../i18n'
import { useLibrary } from '../../store/library'
import { useSettings } from '../../store/session'
import { useUi } from '../../store/ui'

/** Underlined view tabs inside a page. */
export function ViewTabs<T extends string>({
  value,
  onChange,
  tabs
}: {
  value: T
  onChange: (v: T) => void
  tabs: { value: T; label: string; count?: number }[]
}): React.JSX.Element {
  return (
    <div role="tablist" className="flex gap-1 border-b border-line">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={`-mb-px min-h-12 border-b-2 px-4 text-base transition-colors ${
            value === t.value ? 'border-focus font-medium text-ink' : 'border-transparent text-muted hover:text-ink'
          }`}
        >
          {uiText(t.label)}
          {t.count ? <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 text-sm text-muted">{t.count}</span> : null}
        </button>
      ))}
    </div>
  )
}

export function PinButton({ item }: { item: Item }): React.JSX.Element {
  const toggle = async (e: React.MouseEvent): Promise<void> => {
    e.stopPropagation()
    await window.api.invoke('library:setItemPinned', item.id, !item.pinned)
    await useLibrary.getState().refresh()
  }
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={item.pinned}
      aria-label={item.pinned ? uiText("Unpin {value0}", {value0: (item.name)}) : uiText("Pin {value0} to Home", {value0: (item.name)})}
      title={item.pinned ? uiText("Pinned to Home") : uiText("Pin to Home")}
      className={`grid size-10 place-items-center rounded-lg text-xl hover:bg-surface-2 ${item.pinned ? 'text-overtime' : 'text-muted hover:text-ink'}`}
    >
      {item.pinned ? '★' : '☆'}
    </button>
  )
}

/** Set the subject for the next block and go where Start is. */
export function useStartSession(): (item: Item) => Promise<void> {
  const set = useSettings((s) => s.set)
  const setTab = useUi((s) => s.setTab)
  return async (item) => {
    await set('lastItemId', item.id)
    setTab('home')
  }
}
