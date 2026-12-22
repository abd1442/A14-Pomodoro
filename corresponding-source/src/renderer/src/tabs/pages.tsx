import { Activity, Suspense, useState, type ComponentType } from 'react'
import { t } from '../i18n'
import { ahead } from '../preload'
import { useSettings } from '../store/session'
import { useUi, type Tab } from '../store/ui'
import { HomeTab } from './Home'

const PAGES: Record<Tab, ComponentType> = {
  home: HomeTab,
  notes: ahead(() => import('./Notes').then((m) => m.NotesTab)),
  history: ahead(() => import('./History').then((m) => m.HistoryTab)),
  library: ahead(() => import('./Library').then((m) => m.LibraryTab)),
  stats: ahead(() => import('./Stats').then((m) => m.StatsTab)),
  learn: ahead(() => import('./Learn').then((m) => m.default)),
  settings: ahead(() => import('./Settings').then((m) => m.SettingsTab))
}

/**
 * The main pages. A page stays in place once opened, hidden and at rest, so
 * coming back shows it at once with its scroll and choices as they were.
 */
export function Pages({ tab }: { tab: Tab | null }): React.JSX.Element {
  const [opened, setOpened] = useState<Tab[]>([])
  const jumps = useUi((s) => s.jumps)
  // The starter guide points at what is on screen, so nothing else may be in the page yet.
  const keep = useSettings((s) => s.settings.starterGuideCompleted)
  if (tab && !opened.includes(tab)) setOpened([...opened, tab])
  return <>
    {opened.filter((id) => id === tab || keep).map((id) => {
      const Show = PAGES[id]
      return (
        <Activity key={`${id}-${jumps[id] ?? 0}`} mode={id === tab ? 'visible' : 'hidden'}>
          <div className="h-full" data-active-page={id === tab ? 'true' : undefined}><Suspense fallback={<div role="status" className="p-8">{t('Loading…')}</div>}><Show /></Suspense></div>
        </Activity>
      )
    })}
  </>
}
