import { join } from 'node:path'
import { constants, setPriority } from 'node:os'
import { BrowserWindow, powerMonitor, session as electronSession } from 'electron'
import { is } from '@electron-toolkit/utils'
import { distractedSince, type SessionState } from '@core/session'
import { NEW_DESK_MEMORY, deskVerdict, endDesk, stepDesk, type DeskConfig, type DeskLook, type DeskMemory, type DeskPlace, type DeskRun, type DeskStatus, type DeskWatch } from '@core/deskCheck'
import type { Id } from '@core/types'
import type { PresenceRepo } from './repos/presence'
import { protectRenderer, rendererDevToolsAllowed } from './security'

/** The camera's own hidden window. It exists only while the camera is on. */
export interface CameraWindow { close(): void }
export type OpenCamera = (onGone: () => void) => CameraWindow

const RETRY_MS = 30_000
const START_LIMIT_MS = 40_000

/** A sealed page: it may use the camera and read the app's own files, and nothing else. */
function openCameraWindow(onGone: () => void): CameraWindow {
  // In memory only, so the camera page keeps nothing on disk.
  const ses = electronSession.fromPartition('desk-check')
  const dev = !!(is.dev && process.env['ELECTRON_RENDERER_URL'])
  ses.setPermissionRequestHandler((_contents, permission, allow, details) => {
    const types = (details as { mediaTypes?: string[] }).mediaTypes ?? []
    allow(permission === 'media' && !types.includes('audio'))
  })
  ses.setPermissionCheckHandler((_contents, permission, _origin, details) => permission === 'media' && details.mediaType !== 'audio')
  ses.webRequest.onBeforeRequest((details, done) => done({ cancel: !/^(file|blob|data|devtools):/i.test(details.url) && !(dev && details.url.startsWith(process.env['ELECTRON_RENDERER_URL']!.replace(/^http/, details.url.startsWith('ws') ? 'ws' : 'http'))) }))
  const win = new BrowserWindow({
    show: false, width: 320, height: 240, skipTaskbar: true, focusable: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'), partition: 'desk-check', devTools: rendererDevToolsAllowed(),
      sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false, backgroundThrottling: false
    }
  })
  protectRenderer(win, 'camera')
  let closed = false
  win.webContents.on('render-process-gone', () => { if (!closed) onGone() })
  win.webContents.on('did-finish-load', () => {
    // Studying and other apps always come first.
    try { setPriority(win.webContents.getOSProcessId(), constants.priority.PRIORITY_BELOW_NORMAL) } catch { /* Normal priority also works. */ }
  })
  if (dev) void win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/camera.html`)
  else void win.loadFile(join(__dirname, '../renderer/camera.html'))
  return { close: () => { closed = true; if (!win.isDestroyed()) win.destroy() } }
}

const idleSeconds = (): number => { try { return powerMonitor.getSystemIdleTime() } catch { return 0 } }

/**
 * Desk Check. During active focus it opens the camera page, turns its looks
 * into a log of states, and after each part turns phone use and absences into
 * distractions. It can fail or be switched off without touching the session.
 */
export class DeskCheck {
  private enabled = false
  private paused = false
  private testing = false
  private camera: CameraWindow | null = null
  private cameraName = ''
  private places: readonly DeskPlace[] = []
  private memory: DeskMemory = NEW_DESK_MEMORY
  private state: SessionState | null = null
  private block: Id | null = null
  /** Recent runs, for questions about time without input. */
  private runs: DeskRun[] = []
  private watch: DeskWatch = 'off'
  private reason: string | null = null
  private cameras: string[] = []
  private retry: NodeJS.Timeout | null = null
  private limit: NodeJS.Timeout | null = null
  private last = ''

  constructor(
    private repo: PresenceRepo,
    private changed: (s: DeskStatus) => void,
    private shown: (l: DeskLook) => void,
    private configure: (c: DeskConfig) => void,
    private open: OpenCamera = openCameraWindow,
    private inputIdle: () => number = idleSeconds
  ) {}

  status(): DeskStatus {
    return { watch: this.watch, reason: this.reason, now: this.memory.state, since: this.memory.state ? new Date(this.memory.since).toISOString() : null, cameras: this.cameras, testing: this.testing }
  }
  config(): DeskConfig { return { camera: this.cameraName, testing: this.testing } }

  setEnabled(enabled: boolean, camera: string, places: readonly DeskPlace[] = []): void {
    this.places = places
    const moved = camera !== this.cameraName
    this.enabled = enabled
    this.cameraName = camera
    if (!enabled) { this.paused = false; this.testing = false }
    if (moved && this.camera) this.close()
    this.apply()
  }
  /** Camera off for the rest of this session. */
  setPaused(paused: boolean): void { this.paused = paused; this.apply() }
  /** The live test in Settings. It never writes to the log by itself. */
  setTesting(testing: boolean): void {
    this.testing = testing && this.enabled
    if (this.camera) this.configure(this.config())
    this.apply()
  }

  sync(state: SessionState): void {
    this.state = state
    if (!state.running && !state.rest && state.stage === 'idle') this.paused = false
    this.apply()
  }

  look(l: DeskLook): void {
    if (!this.camera) return
    this.clearLimit()
    if (this.testing) this.shown(l)
    this.watch = l.dark ? 'dark' : 'watching'
    this.reason = null
    if (this.block !== null) {
      const { memory, closed } = stepDesk(this.memory, l, this.now(), this.inputIdle(), this.places)
      this.memory = memory
      this.save(closed)
    }
    this.tell()
  }
  found(cameras: string[]): void { this.cameras = cameras.slice(0, 12); this.tell() }
  failed(reason: string): void {
    this.close()
    this.watch = 'failed'
    this.reason = reason
    this.tell()
    if (!this.retry) this.retry = setTimeout(() => { this.retry = null; if (this.watch === 'failed') this.apply(true) }, RETRY_MS)
  }

  /** Called before the window tracker closes the part, so it can ask about time without input. */
  partEnded(blockId: Id, endedAt: number): void {
    if (this.block === blockId) this.finish(endedAt)
    try { this.repo.derive(blockId) } catch { /* The log is optional; ending a session is not. */ }
  }
  interrupt(at: number): void { this.finish(at); this.close(); this.apply() }
  verdict(start: number, end: number): 'there' | 'away' | null {
    const open = this.memory.state ? [{ state: this.memory.state, startedAt: this.memory.since, endedAt: Math.max(this.memory.since, this.memory.lastAt) }] : []
    return deskVerdict([...this.runs, ...open], start, end)
  }
  dispose(): void { this.finish(this.now()); this.enabled = false; this.testing = false; this.apply() }

  private now(): number { return Date.now() + (this.state?.clockOffsetMs ?? 0) }

  private apply(again = false): void {
    const running = this.state && !this.state.recovery ? this.state.running : null
    const focus = this.enabled && !this.paused && running && distractedSince(running) === null ? running.id : null
    if (focus !== this.block) {
      if (this.block !== null) this.finish(this.now())
      this.block = focus
    }
    if (focus !== null || (this.testing && this.enabled)) {
      if (!this.camera && (this.watch !== 'failed' || again)) {
        this.watch = 'starting'
        this.reason = null
        this.camera = this.open(() => this.failed('The camera check stopped. It tries again by itself.'))
        this.limit = setTimeout(() => this.failed('The camera did not start.'), START_LIMIT_MS)
      }
    } else {
      this.close()
      if (this.retry) { clearTimeout(this.retry); this.retry = null }
      this.reason = null
      this.watch = !this.enabled ? 'off' : this.paused ? 'paused' : 'ready'
    }
    this.tell()
  }

  private finish(at: number): void {
    const { memory, closed } = endDesk(this.memory, at)
    this.memory = memory
    this.save(closed)
  }
  private save(run: DeskRun | null): void {
    if (!run || this.block === null) return
    this.runs = [...this.runs, run].slice(-500)
    try { this.repo.add(this.block, run) } catch { /* A lost line must never stop the session. */ }
  }
  private close(): void {
    this.clearLimit()
    this.camera?.close()
    this.camera = null
  }
  private clearLimit(): void { if (this.limit) clearTimeout(this.limit); this.limit = null }
  private tell(): void {
    const s = this.status(), key = JSON.stringify(s)
    if (key === this.last) return
    this.last = key
    this.changed(s)
  }
}
