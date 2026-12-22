import { app, BrowserWindow, ipcMain, nativeTheme } from 'electron'
import { is } from '@electron-toolkit/utils'
import { join } from 'node:path'
import { LANGUAGES, translate, type AppLanguage } from '@core/localization'
import { LOCK_TEXT, type LockInfo, type LockReason, type LockText } from '@core/dataProtection'
import { appIconPath } from './brand'
import { assertCaller, protectRenderer, rendererDevToolsAllowed } from './security'
import { lockPageZoom } from './windows'
import type { Vault } from './vault'

let current: BrowserWindow | null = null
/** True when the unlock window is up and was brought to the front. */
export function showLock(): boolean {
  if (!current || current.isDestroyed()) return false
  if (current.isMinimized()) current.restore()
  current.show(); current.focus()
  return true
}

const languageOf = (vault: Vault): AppLanguage => {
  if (vault.hint) return vault.hint.language
  const system = app.getLocale().toLowerCase()
  return LANGUAGES.find(l => system === l.id.toLowerCase() || system.split('-')[0] === l.id.toLowerCase().split('-')[0])?.id ?? 'en'
}

/** Ask for the password or the recovery code before anything reads the database.
 * Resolves with the key and a function that closes the window once the app's own window is up. */
export function askForKey(vault: Vault, reason: LockReason, opens: (key: string) => boolean): Promise<{ key: string; close: () => void }> {
  const language = languageOf(vault), dark = vault.hint?.dark ?? nativeTheme.shouldUseDarkColors
  const info: LockInfo = {
    reason, password: vault.passwordOn, language, rtl: LANGUAGES.find(l => l.id === language)?.direction === 'rtl', dark, colors: vault.hint?.colors ?? null,
    text: Object.fromEntries(Object.entries(LOCK_TEXT).map(([key, english]) => [key, translate(language, english)])) as Record<LockText, string>
  }
  const win = current = new BrowserWindow({
    width: 460, height: 470, resizable: false, maximizable: false, fullscreenable: false, show: false, autoHideMenuBar: true, title: 'A14 Pomodoro',
    ...(process.platform === 'win32' ? { titleBarStyle: 'hidden' as const, titleBarOverlay: { color: info.colors?.bg ?? (dark ? '#101113' : '#F7F7F4'), symbolColor: info.colors?.text ?? (dark ? '#F2F2F2' : '#1B1C1E'), height: 36 } } : {}),
    backgroundColor: info.colors?.bg ?? (dark ? '#101113' : '#F7F7F4'), icon: appIconPath('carbon-pro'),
    webPreferences: { devTools: rendererDevToolsAllowed(), preload: join(__dirname, '../preload/index.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false }
  })
  lockPageZoom(win)
  protectRenderer(win, 'lock')
  win.once('ready-to-show', () => win.show())
  return new Promise(resolve => {
    ipcMain.handle('lock:info', (event, ...args) => { assertCaller(event, 'lock:info', args); return info })
    ipcMain.handle('lock:open', (event, ...args) => {
      assertCaller(event, 'lock:open', args)
      const [kind, text] = args as ['password' | 'code', string]
      const key = kind === 'password' ? vault.openWithPassword(text) : vault.openWithRecovery(text, opens)
      if (!key || !opens(key)) return false
      ipcMain.removeHandler('lock:info')
      ipcMain.removeHandler('lock:open')
      // Answer the page first; the app then starts behind this window.
      setTimeout(() => resolve({ key, close: () => { current = null; if (!win.isDestroyed()) win.destroy() } }), 20)
      return true
    })
    if (is.dev && process.env['ELECTRON_RENDERER_URL']) void win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/lock.html`)
    else void win.loadFile(join(__dirname, '../renderer/lock.html'))
  })
}
