import { unsafeRuntimeSwitches } from '@core/runtimeSecurity'
declare const __FOCUSRECALL_QA__: boolean
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs'
import {StudyPublisher} from './coachSync'
import {LifeosShare} from './lifeosShare'
import { dirname, join } from 'node:path'
import { app, BrowserWindow, dialog, globalShortcut, Menu, nativeTheme, Notification, powerMonitor, safeStorage, screen, shell, session as electronSession } from 'electron'
import { electronApp, optimizer } from '@electron-toolkit/utils'
import { paletteFor, type Appearance } from '@core/appearance'
import type { Stage } from '@core/session'
import type { AppSettings, SettingKey } from '@core/settings'
import { RestMusic } from './restMusic'
import { formatDuration } from '@core/timer'
import { openDatabase, type Db } from './db/database'
import { backupFolder, installPendingRestore } from './db/backups'
import { encryptBackups, encryptFile, isPlainDatabase, keyOpens, setDatabaseKey } from './db/cipher'
import { askForKey, showLock } from './lock'
import { Protection } from './protection'
import { Vault } from './vault'
import { BlocksRepo } from './repos/blocks'
import { DistractionRepo } from './repos/distractions'
import { LogRepo } from './repos/logs'
import { LibraryRepo } from './repos/library'
import { SessionRepo } from './repos/sessions'
import { SettingsRepo } from './repos/settings'
import { SessionEngine } from './session'
import { broadcast, registerIpc } from './ipc'
import { windowsMusic } from './music'
import { windowsNotifier,sendStudyReminder } from './notify'
import { setCatalogLoader, translate } from '@core/localization'
import { loadMainCatalog } from './lazyCatalogs'
import { StudyReminderService } from './studyReminders'
import { PanelController } from './panel'
import { NativeForegroundWatcher } from './foreground'
import { trackingConsented,persistTrackingPreference } from '@core/trackingConsent'
import { Hotkeys, type HotkeyName } from './hotkeys'
import type { CaptureMode } from '@core/api'
import { ReasonPopup } from './reasons'
import { CaptureBox } from './capture'
import { CaptureRepo } from './repos/captures'
import { Tracker } from './tracking'
import { DeskCheck } from './deskCheck'
import { PresenceRepo } from './repos/presence'
import { deskConsented } from '@core/deskCheck'
import { TrayController } from './tray'
import { StatsRepo } from './repos/stats'
import { databaseFile, readConfig, seedDemo, writeConfig } from './demo'
import { attachTextContextMenu, createMainWindow, type SavedBounds } from './windows'
import { profileDirectory,isolatedDataDirectory,packagedDataDirectory } from './identity'
import { runtimeAppId, PRODUCT_NAME } from '@core/identity'
import { appIconPath } from './brand'

// This constant is compiled separately; no runtime environment variable unlocks production.
if(app.isPackaged && !__FOCUSRECALL_QA__ && unsafeRuntimeSwitches(app.commandLine)){app.exit(1);process.exit(1)}

let db: Db | null = null
let engine: SessionEngine | null = null
let tray: TrayController | null = null
let panel: PanelController | null = null
let tracker: Tracker | null = null
let desk: DeskCheck | null = null
let reasons: ReasonPopup | null = null
let captureBox: CaptureBox | null = null
let mainWin: BrowserWindow | null = null
let settingsRepo: SettingsRepo | null = null
let quitting = false
let coachLink:StudyPublisher|null=null
let lifeosShare:LifeosShare|null=null
let reminders:StudyReminderService|null=null

// A test run with its own data folder also gets its own Chromium profile, so it
// can run beside the real app (the one-instance lock belongs to the profile).
let startupDataDirectory=isolatedDataDirectory()
try{
  if(app.isPackaged)startupDataDirectory=packagedDataDirectory(__FOCUSRECALL_QA__,app.getPath('appData'))
}catch{
  // No fallback, recovery dialog, profile creation or database access on refusal.
  console.error('A14 Pomodoro startup refused: invalid or overlapping data directory.')
  app.exit(1)
  process.exit(1)
}
app.setPath('userData',profileDirectory(app.getPath('appData'),startupDataDirectory))
app.setName(PRODUCT_NAME)

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => { if (settingsRepo) showMain(); else showLock() })
  app.whenReady().then(start).catch(async (error) => {
    const dataDir=startupDataDirectory || app.getPath('userData')
    const result=await dialog.showMessageBox({type:'error',title:'A14 Pomodoro data recovery',message:'A14 Pomodoro could not safely open your study data.',detail:`${error instanceof Error?error.message:String(error)}\n\nNo data reset was performed. Keep your data folder and backups. If restoration was rolled back, restart to use your previous data.`,buttons:['Open backup folder','Quit'],defaultId:1,cancelId:1})
    if(result.response===0){const folder=join(dataDir,'backups');mkdirSync(folder,{recursive:true});await shell.openPath(folder)}
    quitting=true;app.quit()
  })
}

function showMain(): void {
  if (!mainWin || mainWin.isDestroyed()) {
    openMainWindow()
    return
  }
  if (mainWin.isMinimized()) mainWin.restore()
  mainWin.show()
  mainWin.focus()
}

/** Keep the custom header and native control overlay on the same palette,
 * including when another app has focus or Windows changes its color mode. */
function syncMainWindowChrome(appearance: Appearance): void {
  if (!mainWin || mainWin.isDestroyed()) return
  const colors = paletteFor(appearance, nativeTheme.shouldUseDarkColors)
  mainWin.setBackgroundColor(colors.bg)
  if (process.platform === 'win32') mainWin.setTitleBarOverlay({ color: colors.bg, symbolColor: colors.text, height: 36 })
}

function openMainWindow(): void {
  const s = settingsRepo!
  const appearance = s.getAppearance()
  mainWin = createMainWindow({
    saved: s.readRaw('mainWindowBounds') as SavedBounds | null,
    background: paletteFor(appearance, nativeTheme.shouldUseDarkColors).bg,
    foreground: paletteFor(appearance, nativeTheme.shouldUseDarkColors).text,
    iconTheme: appearance.appIconTheme,
    onBoundsChanged: (b) => s.writeRaw('mainWindowBounds', b)
  })

  // The notes editor vetoes unloading while an explicit save is pending or
  // changes remain. Canceling a quit must also restore ordinary close-to-tray
  // behavior, which depends on the global quitting flag.
  let discardNoteChanges = false, askingAboutNote = false
  mainWin.webContents.on('will-prevent-unload', event => {
    if(discardNoteChanges){discardNoteChanges=false;event.preventDefault();return}
    quitting=false
    if(askingAboutNote)return
    askingAboutNote=true
    showMain()
    const language=s.getAll().language
    void dialog.showMessageBox(mainWin!,{
      type:'warning',title:translate(language,'Unsaved note'),
      message:translate(language,'Quit without saving note changes?'),
      buttons:[translate(language,'Keep editing'),translate(language,'Quit and discard')],
      defaultId:0,cancelId:0,noLink:true
    }).then(result=>{if(result.response===1){discardNoteChanges=true;app.quit()}})
      .catch(()=>{quitting=false})
      .finally(()=>{askingAboutNote=false})
  })

  // Pause 1-second UI ticks in the main window while it is minimised or hidden
  // (backgroundThrottling stays off so chimes still play on time).
  const sendVisible = (visible: boolean): void => {
    if (mainWin && !mainWin.isDestroyed()) mainWin.webContents.send('window:visible', visible)
  }
  mainWin.on('minimize', () => sendVisible(false))
  mainWin.on('hide', () => sendVisible(false))
  mainWin.on('restore', () => sendVisible(true))
  mainWin.on('show', () => sendVisible(true))

  // Active study and explicitly enabled reminders continue in the tray.
  mainWin.on('close', (e) => {
    const all=s.getAll()
    if (!quitting && (engine&&engine.get().stage!=='idle'||all.studyReminderDailyEnabled)) {
      e.preventDefault()
      mainWin?.hide()
    }
  })
  mainWin.on('closed', () => {
    mainWin = null
    // The panel may still exist, so quit explicitly instead of waiting for window-all-closed.
    if (!quitting) app.quit()
  })
}

/** Get the key before anything reads the study database. Windows gives it silently, unless a
 * password is set or Windows can no longer open it; then the person is asked. */
async function openVault(dataDir: string, file: string): Promise<{ vault: Vault; close: () => void }> {
  let vault = new Vault(dataDir, safeStorage)
  const encrypted = existsSync(file) && statSync(file).size > 0 && !isPlainDatabase(file)
  const opens = (key: string): boolean => encrypted ? keyOpens(file, key) : vault.passwordOn
  let key = vault.openWithWindows(), close = (): void => undefined
  if (key && encrypted && !opens(key)) key = null
  if (!key && !encrypted && !vault.passwordOn) {
    // Nothing is locked yet: a first start, or the first start of a version that locks.
    if (vault.exists) { if (existsSync(vault.path)) renameSync(vault.path, `${vault.path}.old-${Date.now()}`); rmSync(join(dataDir, 'backups', 'vault.json'), { force: true }); vault = new Vault(dataDir, safeStorage) }
    key = vault.create()
  }
  if (!key) ({ key, close } = await askForKey(vault, vault.passwordOn ? 'password' : 'windows', opens))
  setDatabaseKey(key)
  return { vault, close }
}

async function start(): Promise<void> {
  setCatalogLoader(loadMainCatalog)
  electronApp.setAppUserModelId(runtimeAppId(__FOCUSRECALL_QA__))
  // No application menu: it only carried zoom and reload shortcuts.
  Menu.setApplicationMenu(null)
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
    attachTextContextMenu(window.webContents)
  })
  configureSpellCheck()
  electronSession.defaultSession.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false))
  electronSession.defaultSession.setPermissionCheckHandler(()=>false)

  // The override isolates both the database and Chromium profile.
  const dataDir = startupDataDirectory || app.getPath('userData')
  mkdirSync(dataDir, { recursive: true })
  const config = readConfig(dataDir)
  const file=databaseFile(dataDir,config.demo)
  // Made-up demo and test data stay readable; a test profile can ask for the lock to test it.
  let vault: Vault | null = null, closeLock = (): void => undefined, openBackups = 0
  if (!config.demo && (!startupDataDirectory || process.env.A14_LOCK_TEST_PROFILE === '1') && safeStorage.isEncryptionAvailable()) {
    const opened = await openVault(dataDir, file)
    vault = opened.vault
    closeLock = opened.close
    // A failed attempt changes nothing: the readable database still opens, and Settings says so.
    try { encryptFile(file) } catch (error) { console.error('A14 Pomodoro could not lock the study database.', error) }
    openBackups = encryptBackups(dirname(backupFolder(file, 'manual'))).plain
  }
  db = installPendingRestore(file,openDatabase) ?? openDatabase(file)
  if (config.demo) seedDemo(db)
  // A locked database cannot be read by another program; LifeOS gets its own small file instead, if the user shares it.
  if(!config.demo&&!startupDataDirectory&&!vault){coachLink=new StudyPublisher(file);coachLink.start()}

  const settings = (settingsRepo = new SettingsRepo(db))
  if(vault){lifeosShare=new LifeosShare(db,file,settings);lifeosShare.start()}
  nativeTheme.on('updated', () => syncMainWindowChrome(settings.getAppearance()))
  const library = new LibraryRepo(db)
  const logs = new LogRepo(db)
  const blocks = new BlocksRepo(db, logs)
  const distractions = new DistractionRepo(db)
  const presence = new PresenceRepo(db, distractions)
  const captures = new CaptureRepo(db)
  const sessionRepo = new SessionRepo(db)
  const statsRepo = new StatsRepo(db, logs)
  engine = new SessionEngine(sessionRepo, logs, distractions, captures, settings, () => blocks.summaries())
  const suspendTiming = (): void => { engine?.interruptTiming(); broadcast('clock:changed', null) }
  const resumeTiming = (): void => { engine?.interruptTiming(true); broadcast('clock:changed', null) }
  powerMonitor.on('suspend', suspendTiming)
  powerMonitor.on('lock-screen', suspendTiming)
  powerMonitor.on('resume', resumeTiming)
  powerMonitor.on('unlock-screen', resumeTiming)
  captureBox = new CaptureBox()
  const popupPlace = (): { panelBounds: Electron.Rectangle | null; panelSize: ReturnType<typeof settings.getAppearance>['panelSize'] } => ({
    panelBounds: panel?.bounds() ?? null,
    panelSize: settings.getAppearance().panelSize
  })
  const openCapture = (mode: CaptureMode): void => {
    if (mode === 'stuck' && !settings.getAll().captures.stuck) return
    if (mode === 'note' && !engine?.get().running) return
    captureBox?.setIconTheme(settings.getAppearance().appIconTheme)
    void captureBox?.show(mode, popupPlace())
  }
  const watcher = new NativeForegroundWatcher(undefined,undefined,()=>{engine?.get()})
  reasons = new ReasonPopup()
  tracker = new Tracker(watcher, distractions, (appName) => {
    broadcast('rest:nudge', { app: appName })
    windowsNotifier.quiet('Rest works better away from screens', `${appName} pulls you back into focus mode. Rest works better away from it.`)
  }, () => { engine?.get() }, (start, end) => desk?.verdict(start, end) ?? null)
  desk = new DeskCheck(presence, (status) => broadcast('desk:changed', status), (look) => broadcast('desk:seen', look), (config) => broadcast('desk:configure', config))
  const applyDesk = (s: AppSettings): void => desk?.setEnabled(deskConsented(s), s.deskCheckCamera, s.deskCheckPlaces)
  applyDesk(settings.getAll())
  engine.on('timingInterrupted', ({ at }) => { desk?.interrupt(at); tracker?.interrupt(at) })
  tracker.setEnabled(trackingConsented(settings.getAll()),settings.getAll().foregroundTrackingTitlesEnabled)
  watcher.on('status', (status) => broadcast('tracking:changed', status))

  // The Switch picker opens in the main window; afterwards A14 Pomodoro goes back to where it was.
  let restoreAfterSwitch: 'minimize' | 'hide' | null = null
  const openSwitch = (): void => {
    if (!engine?.get().running) return
    if (mainWin && !mainWin.isDestroyed()) restoreAfterSwitch = mainWin.isMinimized() ? 'minimize' : mainWin.isVisible() ? null : 'hide'
    showMain()
    broadcast('ui:openSwitch', null)
  }
  const switchClosed = (): void => {
    const how = restoreAfterSwitch
    restoreAfterSwitch = null
    if (!how || !engine?.get().running || !mainWin || mainWin.isDestroyed()) return
    if (how === 'minimize') mainWin.minimize()
    else mainWin.hide()
  }
  const hotkeys = new Hotkeys({
    distracted: () => {
      try {
        if (engine?.get().running) engine.toggleDistracted()
      } catch {
        // Nothing running; the key does nothing.
      }
    },
    switch: openSwitch,
    stuck: () => {
      if (!engine?.get().running) return
      engine.mark('stuck', null)
      broadcast('capture:marked', { kind: 'stuck' })
      openCapture('stuck')
    },
    resisted: () => {
      if (!engine?.get().running) return
      engine.mark('resisted', null)
      broadcast('capture:marked', { kind: 'resisted' })
    },
    note: () => openCapture('note')
  })
  const keysOf = (a: AppSettings): Record<HotkeyName, string> => ({
    distracted: a.hotkeyDistracted,
    switch: a.hotkeySwitch,
    stuck: a.captures.stuck ? a.hotkeyStuck : '',
    resisted: a.captures.resisted ? a.hotkeyResisted : '',
    note: a.hotkeyNote
  })
  hotkeys.configure(keysOf(settings.getAll()))

  /** The single place settings change: persist, apply to the panel, tell every window. */
  function setSetting<K extends SettingKey>(key: K, value: AppSettings[K], deferPanel = false): AppSettings {
    if (key === 'foregroundTrackingEnabled' && typeof value !== 'boolean') throw new Error('Choose on or off for automatic tracking.')
    persistTrackingPreference(key,()=>settings.set(key,value),()=>settings.getAll(),(enabled,titles)=>tracker?.setEnabled(enabled,titles))
    if (key.startsWith('deskCheck')) applyDesk(settings.getAll())
    if(key.startsWith('studyReminder'))reminders?.invalidate()
    const all = settings.getAll()
    if (key === 'hotkeyDistracted' || key === 'hotkeySwitch' || key === 'hotkeyStuck' || key === 'hotkeyResisted' || key === 'hotkeyNote' || key === 'captures') {
      hotkeys.configure(keysOf(all))
      broadcast('hotkeys:changed', hotkeys.status())
    }
    if (deferPanel) setImmediate(() => panel?.sync(settings.getAll(), settings.getAppearance()))
    else panel?.sync(all, settings.getAppearance())
    tray?.setPanelOpen(all.panelOpen)
    broadcast('settings:changed', all)
    return all
  }
  const togglePanel = (): void => void setSetting('panelOpen', !settings.getAll().panelOpen)
  /** Close the panel from its own close button: the main window comes back. */
  const closePanel = (): void => {
    setSetting('panelOpen', false)
    showMain()
  }

  /** Save the appearance, apply the scale to every window, and tell every window. */
  function setAppearance(a: Appearance): Appearance {
    const saved = settings.setAppearance(a)
    panel?.sync(settings.getAll(), saved)
    tray?.setIconTheme(saved.appIconTheme)
    reasons?.setIconTheme(saved.appIconTheme)
    captureBox?.setIconTheme(saved.appIconTheme)
    for (const win of BrowserWindow.getAllWindows()) if (!win.isDestroyed()) win.setIcon(appIconPath(saved.appIconTheme))
    syncMainWindowChrome(saved)
    broadcast('appearance:changed', saved)
    tray?.update(engine!.get())
    return saved
  }

  panel = new PanelController((pos) => settings.set('panelPosition', pos))
  tray = new TrayController(
    () => settings.getAppearance(),
    { onShow: showMain, onTogglePanel: togglePanel, onQuit: () => ((quitting = true), app.quit()) },
    () => settings.getAll().language
  )

  let lastStage: Stage = engine.get().stage
  engine.on('changed', (state) => {
    reminders?.invalidate()
    broadcast('session:changed', state)
    tray?.update(state)
    desk?.sync(state)
    tracker?.sync(state)
    if (state.running) hotkeys.activate()
    else hotkeys.deactivate()
    if (!state.running) {
      reasons?.hide()
      captureBox?.hide()
    }
    const all = settings.getAll()
    if (state.stage === 'focus' && lastStage !== 'focus') {
      // A block starts: show the panel and get the main window out of the way (both are settings).
      // Create the panel window after the start IPC returns so Focus renders at once.
      if ((all.studyExperience==='quick'||all.panelAutoShow) && !all.panelOpen) setSetting('panelOpen', true, true)
      if (all.minimizeOnStart && all.starterGuideCompleted && mainWin && !mainWin.isDestroyed() && !mainWin.isMinimized()) mainWin.minimize()
    } else if (lastStage === 'focus' && state.stage !== 'focus'&&all.studyExperience!=='quick') {
      // Focus ended (Finish here or on the panel): the panel goes, the main window comes back for recall.
      if (all.panelOpen) setSetting('panelOpen', false)
      showMain()
    }
    lastStage = state.stage
  })
  const music = new RestMusic(windowsMusic, status => broadcast('music:changed', status))
  engine.on('restStarted', () => {
    const st = settings.getAll()
    if (st.studyExperience!=='quick'&&st.restMusic && st.restPlaylist) void music.command('open', st.restPlaylist, st.restMusicAutoPlay)
  })
  engine.on('restEnded', () => { void music.end() })
  app.once('before-quit', () => { void music.end() })
  engine.on('partEnded', ({ blockId, endedAt }) => {
    desk?.partEnded(blockId, endedAt)
    tracker?.partEnded(blockId, endedAt)
    const sessionId=distractions.sessionOfBlock(blockId)
    if(sessionId!==null)distractions.refreshSessionStats(sessionId)
  })
  engine.on('longAbsence', ({ minutes }) => {
    reasons?.setIconTheme(settings.getAppearance().appIconTheme)
    void reasons?.show({ kind: 'absence', minutes }, popupPlace())
  })
  engine.on('restOver', ({ blockId }) => {
    broadcast('session:restOver', { blockId })
    if(settings.getAll().studyExperience!=='quick')showMain()
  })

  engine.on('targetReached', ({ blockId, itemName }) => {
    broadcast('session:targetReached', { blockId })
    const target = engine?.get().running?.targetSeconds ?? 0
    windowsNotifier.quiet(translate(settings.getAll().language, 'Target reached'), settings.getAll().studyExperience==='quick'?itemName:translate(settings.getAll().language, '{duration} on {subject}. Moving to recall now is a good idea.', { duration: formatDuration(target), subject: itemName }))
  })

  const openFromReminder=():void=>{showMain();if(engine?.get().stage==='idle')broadcast('ui:openHome',null)}
  reminders=new StudyReminderService({
    settings:()=>settings.getAll(),read:()=>settings.readRaw('studyReminderState'),write:state=>settings.writeRaw('studyReminderState',state),
    supported:()=>Notification.isSupported(),send:(title,body)=>sendStudyReminder(translate(settings.getAll().language,title),translate(settings.getAll().language,body),openFromReminder),
    context:()=>{
      const state=engine!.get()
      let active=false
      try{active=powerMonitor.getSystemIdleState(60)==='active'}catch{/* Skip this optional reminder when Windows activity status is unavailable. */}
      return {active,busy:state.stage!=='idle'||!!state.running||!!state.recovery||!!state.sitting,appFocused:!!mainWin&&!mainWin.isDestroyed()&&mainWin.isFocused()}
    },
    patterns:()=>[] // Retired personal scheduling; no hidden Stats rebuild.
  })
  registerIpc({
    coachSync:()=>lifeosShare?.status()??coachLink?.status()??{state:'offline',auto:true,producerOnline:false,message:'Local sync is isolated from demo and QA profiles.'},
    lifeosShare,
    protection: new Protection(vault, config.demo, () => !isPlainDatabase(file), openBackups),
    music,
    reminders,
    databaseFile:file,
    restartForRestore:()=>{
      // Prevent new IPC work first; normal will-quit disposes services and closes SQLite.
      quitting=true;app.relaunch();setTimeout(()=>app.quit(),100)
    },
    db,
    stats: statsRepo,
    library,
    blocks,
    logs,
    settings,
    session: engine,
    distractions,
    showMain,
    openSwitch,
    switchClosed,
    hideReasons: () => reasons?.hide(),
    captures,
    sessions: sessionRepo,
    openCapture,
    closeCapture: () => captureBox?.hide(),
    popupReady: (which) => (which === 'reasons' ? reasons?.markReady() : captureBox?.markReady()),
    hotkeyStatus: () => hotkeys.status(),
    trackingStatus: () => watcher.status(),
    desk,
    presence,
    togglePanel,
    closePanel,
    preparationPanel: (open) => {panel?.setPreparing(open,open&&mainWin&&!mainWin.isDestroyed()?screen.getDisplayMatching(mainWin.getBounds()).workArea:undefined);panel?.sync(settings.getAll(),settings.getAppearance());if(open&&settings.getAll().minimizeOnStart&&settings.getAll().starterGuideCompleted&&mainWin&&!mainWin.isDestroyed()&&!mainWin.isMinimized())mainWin.minimize()},
    focusPanel: async () => { setSetting('panelOpen',true); await panel?.focusControls() },
    panelHover: (over) => panel?.hover(over),
    demo: {
      active: config.demo,
      // Switching restarts A14 Pomodoro on the other database; the two never mix.
      set: (on) => {
        writeConfig(dataDir, { demo: on })
        quitting = true
        app.relaunch()
        app.exit(0)
      }
    },
    setSetting,
    setAppearance
  })

  const keepHint = (): void => {
    const p = paletteFor(settings.getAppearance(), nativeTheme.shouldUseDarkColors)
    vault?.setHint({ language: settings.getAll().language, dark: nativeTheme.shouldUseDarkColors, colors: { bg: p.bg, surface: p.surface, border: p.border, text: p.text, muted: p.muted, accent: p.focus, onAccent: p.onAccent } })
  }
  keepHint()
  app.once('before-quit', keepHint)
  openMainWindow()
  closeLock()
  Notification.handleActivation(openFromReminder)
  // Popups (reasons, captureBox) and a closed floating panel create their
  // Chromium windows lazily on first use, avoiding 3 idle renderer processes at startup.
  const all = settings.getAll()
  tray.update(engine.get())
  desk.sync(engine.get())
  tracker.sync(engine.get())
  tray.setPanelOpen(all.panelOpen)
  panel.sync(all, settings.getAppearance())
  reminders.start()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) openMainWindow()
  })
}

/**
 * Spell-check in English and, when Windows has it, Arabic. On Windows the
 * system spell checker is used, so only languages installed in Windows are
 * available.
 */
function configureSpellCheck(): void {
  const ses = electronSession.defaultSession
  const available = ses.availableSpellCheckerLanguages
  const pick = (re: RegExp): string[] => {
    const exact = available.filter((l) => re.test(l))
    return exact.length ? [exact[0]] : []
  }
  const english = pick(/^en-US$/i).length ? pick(/^en-US$/i) : pick(/^en/i)
  const langs = [...english, ...pick(/^ar/i)]
  try {
    if (langs.length) ses.setSpellCheckerLanguages(langs)
  } catch {
    // Some platforms ignore explicit languages and follow the OS.
  }
}

app.on('before-quit', () => {
  quitting = true
})

app.on('window-all-closed', () => {
  app.quit()
})

app.on('will-quit', () => {
  reminders?.dispose()
  coachLink?.stop()
  lifeosShare?.stop()
  engine?.dispose()
  desk?.dispose()
  tracker?.dispose()
  reasons?.destroy()
  captureBox?.destroy()
  globalShortcut.unregisterAll()
  panel?.destroy()
  tray?.destroy()
  db?.close()
  db = null
})
