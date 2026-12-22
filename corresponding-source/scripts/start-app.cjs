// Starts the finished app from this folder. It is rebuilt first only when the
// source changed, so an ordinary start never waits for development tools.
const { spawn, spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..')
const app = path.join(root, '.app')
const next = path.join(root, '.app-next')
const entry = path.join(app, 'main', 'index.js')

function newest(target) {
  const stat = fs.statSync(target)
  if (!stat.isDirectory()) return stat.mtimeMs
  // A folder's own time covers files that were removed or renamed.
  return fs.readdirSync(target).reduce((t, name) => Math.max(t, newest(path.join(target, name))), stat.mtimeMs)
}

function outdated() {
  if (!fs.existsSync(entry)) return true
  const built = fs.statSync(path.join(app, 'package.json')).mtimeMs
  return ['src', 'resources', 'package.json', 'electron.vite.config.ts'].some((p) => newest(path.join(root, p)) > built)
}

/** The build a running app reads its pages from must stay as it is. */
function running() {
  const list = spawnSync('powershell', ['-NoProfile', '-Command', "(Get-CimInstance Win32_Process -Filter \"Name='electron.exe'\").CommandLine"], { encoding: 'utf8', windowsHide: true })
  return (list.stdout || '').toLowerCase().includes(app.toLowerCase())
}

function build() {
  const started = new Date()
  fs.rmSync(next, { recursive: true, force: true })
  const done = spawnSync(process.execPath, [path.join(root, 'node_modules', 'electron-vite', 'bin', 'electron-vite.js'), 'build', '--outDir', next], { cwd: root, encoding: 'utf8', windowsHide: true })
  if (done.status !== 0) throw new Error(done.stderr || done.stdout || 'The build did not finish.')
  const { name, productName, version } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const manifest = path.join(next, 'package.json')
  fs.writeFileSync(manifest, JSON.stringify({ name, productName, version, main: './main/index.js' }))
  // Edits made while it was building count as newer.
  fs.utimesSync(manifest, started, started)
  fs.rmSync(app, { recursive: true, force: true })
  fs.renameSync(next, app)
}

try {
  if (outdated() && !running()) build()
} catch (error) {
  fs.mkdirSync(path.join(root, 'out'), { recursive: true })
  fs.writeFileSync(path.join(root, 'out', 'start-app.log'), String(error && error.stack ? error.stack : error))
  // The build before this one still works.
  if (!fs.existsSync(entry)) process.exit(1)
}
if (!process.argv.includes('--build-only')) {
  const env = { ...process.env }
  delete env.ELECTRON_RUN_AS_NODE
  spawn(path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'), [app], { cwd: root, env, detached: true, stdio: 'ignore' }).unref()
}
