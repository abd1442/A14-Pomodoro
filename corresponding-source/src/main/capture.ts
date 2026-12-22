import { protectRenderer, rendererDevToolsAllowed } from './security'
import { join } from 'node:path'
import { BrowserWindow, screen } from 'electron'
import { is } from '@electron-toolkit/utils'
import { PANEL_SIZES, type PanelSize } from '@core/appearance'
import { lockPageZoom } from './windows'
import { appIconPath } from './brand'
import type { CaptureMode } from '@core/api'
import type { AppIconTheme } from '@core/brand'

// Design sizes; the window is this times the panel size factor, like the panel.
const SIZES: Record<CaptureMode, { width: number; height: number }> = { stuck: { width: 420, height: 132 }, note: { width: 420, height: 292 } }

/** A note for the running session, or an optional stuck-marker note. Takes keyboard focus temporarily. */
export class CaptureBox {
  private win: BrowserWindow | null = null
  private listening = false
  private waiters: (() => void)[] = []

  setIconTheme(theme: AppIconTheme): void { if (this.win && !this.win.isDestroyed() && typeof this.win.setIcon === 'function') this.win.setIcon(appIconPath(theme)) }

  /** The page has loaded and listens (it calls 'popup:ready'). */
  markReady(): void {
    this.listening = true
    for (const w of this.waiters.splice(0)) w()
  }

  /** Resolves once the page listens, so a message sent then is never lost. */
  private whenListening(): Promise<void> {
    return this.listening ? Promise.resolve() : new Promise((resolve) => this.waiters.push(resolve))
  }

  async show(mode: CaptureMode, opts: { panelBounds: Electron.Rectangle | null; panelSize: PanelSize }): Promise<void> {
    const k = PANEL_SIZES[opts.panelSize]
    const width = Math.round(SIZES[mode].width * k)
    const height = Math.round(SIZES[mode].height * k)
    const win = this.ensure(width, height)
    const display = opts.panelBounds ? screen.getDisplayMatching(opts.panelBounds) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    const work = display.workArea
    let x = Math.round(work.x + (work.width - width) / 2)
    let y = Math.round(work.y + work.height * 0.28)
    if (opts.panelBounds) {
      x = Math.min(work.x + work.width - width, Math.max(work.x, opts.panelBounds.x + opts.panelBounds.width - width))
      const below = opts.panelBounds.y + opts.panelBounds.height + 8
      y = below + height <= work.y + work.height ? below : Math.max(work.y, opts.panelBounds.y - height - 8)
    }
    win.setResizable(true)
    win.setBounds({ x, y, width, height })
    win.setResizable(false)
    await this.whenListening()
    if (win.isDestroyed()) return
    win.webContents.send('capture:show', { mode })
    win.show()
    win.setAlwaysOnTop(true, 'screen-saver')
    win.focus()
  }

  hide(): void {
    if (this.win && !this.win.isDestroyed() && this.win.isVisible()) this.win.hide()
  }

  destroy(): void {
    if (this.win && !this.win.isDestroyed()) this.win.destroy()
    this.win = null
  }

  private ensure(width: number, height: number): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) return this.win
    const win = new BrowserWindow({
      icon: appIconPath('carbon-pro'),
      width,
      height,
      type: 'toolbar',
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      maximizable: false,
      minimizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      webPreferences: {
        devTools: rendererDevToolsAllowed(),
        preload: join(__dirname, '../preload/index.js'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false,
        spellcheck: true
      }
    })
    protectRenderer(win,'capture')
    lockPageZoom(win)
    // Clicking elsewhere puts the box away; what was typed is kept for next time.
    win.on('blur', () => this.hide())
    win.on('closed', () => {
      if (this.win === win) this.win = null
    })
    // Ready only once the page says it listens: the first message must not get lost.
    this.listening = false
    win.webContents.on('did-start-loading', () => (this.listening = false))
    if (is.dev && process.env['ELECTRON_RENDERER_URL']) void win.loadURL(process.env['ELECTRON_RENDERER_URL'] + '#capture')
    else void win.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'capture' })
    this.win = win
    return win
  }
}
