import { APP_ICON_THEMES, type AppIconTheme } from '@core/brand'
import { useAppearance } from '../store/appearance'

const iconUrls: Record<AppIconTheme, string> = {
  'carbon-pro': new URL('../../../../resources/icons/pomodoro/carbon-pro/pomodoro-64.png', import.meta.url).href,
  'obsidian-cyan': new URL('../../../../resources/icons/pomodoro/obsidian-cyan/pomodoro-64.png', import.meta.url).href,
  'swiss-red': new URL('../../../../resources/icons/pomodoro/swiss-red/pomodoro-64.png', import.meta.url).href,
  'midnight-indigo': new URL('../../../../resources/icons/pomodoro/midnight-indigo/pomodoro-64.png', import.meta.url).href,
  'cobalt-electric': new URL('../../../../resources/icons/pomodoro/cobalt-electric/pomodoro-64.png', import.meta.url).href,
  'emerald-terminal': new URL('../../../../resources/icons/pomodoro/emerald-terminal/pomodoro-64.png', import.meta.url).href,
  'pure-obsidian': new URL('../../../../resources/icons/pomodoro/pure-obsidian/pomodoro-64.png', import.meta.url).href,
  'pure-white': new URL('../../../../resources/icons/pomodoro/pure-white/pomodoro-64.png', import.meta.url).href
}

export function appIconUrl(theme: AppIconTheme): string {
  return iconUrls[theme] ?? iconUrls[APP_ICON_THEMES[0].id]
}

export function AppBrandMark({ className = 'size-12', alt = '' }: { className?: string; alt?: string }): React.JSX.Element {
  const theme = useAppearance((state) => state.appearance.appIconTheme)
  return <img src={appIconUrl(theme)} alt={alt} className={className} width={64} height={64} />
}
