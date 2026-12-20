import { join } from 'node:path'
import { appIconThemeById, type AppIconTheme } from '@core/brand'

/** Resolve a bundled ICO for native Windows windows and shell surfaces. */
export function appIconPath(theme: AppIconTheme): string {
  return join(__dirname, '../../resources/icons/pomodoro', appIconThemeById(theme).id, 'pomodoro.ico')
}
