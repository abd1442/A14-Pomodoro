/** Canonical A14 Pomodoro F04b icon themes bundled with the app. */
export const APP_ICON_THEMES = [
  { id: 'carbon-pro', name: 'Carbon Pro', description: 'Carbon Dark with Rose Crimson', accent: '#F43F5E' },
  { id: 'obsidian-cyan', name: 'Obsidian Cyan', description: 'Obsidian with electric cyan', accent: '#22D3EE' },
  { id: 'swiss-red', name: 'Swiss Red', description: 'Matte black with signal red', accent: '#FF3B30' },
  { id: 'midnight-indigo', name: 'Midnight Indigo', description: 'Midnight indigo with periwinkle', accent: '#818CF8' },
  { id: 'cobalt-electric', name: 'Electric Cobalt', description: 'Royal cobalt with ice cyan', accent: '#67E8F9' },
  { id: 'emerald-terminal', name: 'Emerald Terminal', description: 'Obsidian with signal emerald', accent: '#10B981' },
  { id: 'pure-obsidian', name: 'Pure Obsidian', description: 'Monochrome jet black with titanium', accent: '#A3ACB9' },
  { id: 'pure-white', name: 'Pure White', description: 'Crisp white with cool slate', accent: '#3B4454' }
] as const

export type AppIconTheme = typeof APP_ICON_THEMES[number]['id']
export const DEFAULT_APP_ICON_THEME: AppIconTheme = 'carbon-pro'
export const isAppIconTheme = (value: unknown): value is AppIconTheme => APP_ICON_THEMES.some((theme) => theme.id === value)
export const appIconThemeById = (id: string) => APP_ICON_THEMES.find((theme) => theme.id === id) ?? APP_ICON_THEMES[0]
