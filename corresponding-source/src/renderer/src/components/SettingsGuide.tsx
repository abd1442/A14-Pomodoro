import { t as uiText } from '../i18n'
type Page = 'general' | 'log' | 'appearance' | 'about'

export function SettingIcon({ title }: { title: string }): React.JSX.Element {
  const path = /colour|appearance|size|panel/i.test(title) ? 'M5 5h14v14H5z M5 12h14 M12 5v14' : /notes|question|log/i.test(title) ? 'M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h3' : /focus|sitting|day/i.test(title) ? 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16 M12 7v5l3 2' : 'M4 7h16 M4 12h16 M4 17h16 M8 5v4 M16 10v4 M10 15v4'
  return <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-focus/10 text-focus"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg></span>
}

export function SettingsGuide({ page, onChange }: { page: Page; onChange: (page: Page) => void }): React.JSX.Element {
  const cards = [{ id:'general', title:'General', hint:'Timers, notes, music & shortcuts' }, { id:'log', title:'Log questions', hint:'Choose what you record after study' }, { id:'appearance', title:'Appearance', hint:'Theme, sidebar, size' }, { id:'about', title:'About', hint:'The story, privacy & support' }] as const
  return <div className="flex flex-col gap-4">
    <nav aria-label={uiText("Settings pages")} className="flex flex-wrap gap-1 border-b border-line">{cards.map((c) => <button key={c.id} id={`settings-page-${c.id}`} aria-label={uiText(c.title)} aria-describedby={`settings-hint-${c.id}`} aria-controls="settings-page-content" aria-current={page===c.id?'page':undefined} aria-pressed={page===c.id} type="button" onClick={() => onChange(c.id)} className={`settings-guide group flex min-w-0 items-center gap-3 border-b-2 px-4 py-3 text-start transition-colors ${page===c.id?'border-focus text-ink':'border-transparent text-muted hover:text-ink'}`}>
      <span className="min-w-0"><span className="block font-semibold">{uiText(c.title)}</span><span id={`settings-hint-${c.id}`} className="sr-only">{uiText(c.hint)}</span></span>
    </button>)}</nav>
  </div>
}
