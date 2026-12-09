export type ThemeMode = 'light' | 'dark'

export interface ThemeSeed {
  id: string
  name: string
  mode: ThemeMode
  isDefault?: boolean
  pairsWith: string
  family: string
  canvas: string; sunken: string; base: string; raised: string; border: string
  text: string; text2: string
  accent: string; onAccent: string; mark: string
  focus: string; recall: string; rest: string; overtime: string
  illu: { line: string; wash: string; highlight: string }
  nav: { bg: string; active: string }
  chart: { shift: number; chroma: number; warmOnly?: boolean }
}
