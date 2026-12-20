// Off-screen showcase capture for the F04b brand rollout.
// It refuses to use a packaged or personal profile. Windows QA can run this
// after `npm run build`; every BrowserWindow is created with show:false,
// offscreen:true, skipTaskbar:true and x/y -32000.
const fs = require('node:fs')
const path = require('node:path')
const cp = require('node:child_process')
const crypto = require('node:crypto')

const root = path.resolve('out/qa-temp/brand-showcase')
const output = path.resolve('docs/screenshots/current')
const electron = require('electron')
fs.mkdirSync(root, { recursive: true })
fs.mkdirSync(output, { recursive: true })
fs.writeFileSync(path.join(root, 'QA-FICTIONAL.txt'), 'Fictional brand showcase profile only\n')
fs.writeFileSync(path.join(root, 'config.json'), JSON.stringify({ demo: true }, null, 2))

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function connect() {
  for (let i = 0; i < 120; i++) {
    try {
      const targets = await fetch('http://127.0.0.1:9222/json/list').then((response) => response.json())
      const target = targets.find((entry) => entry.type === 'page' && entry.url.includes('/out/renderer/index.html'))
      if (!target) throw new Error('renderer target not ready')
      const socket = new WebSocket(target.webSocketDebuggerUrl)
      await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
      const pending = new Map(); let id = 0
      socket.onmessage = (event) => { const message = JSON.parse(event.data); const item = pending.get(message.id); if (!item) return; pending.delete(message.id); message.error ? item.reject(new Error(message.error.message)) : item.resolve(message.result) }
      const call = (method, params = {}) => new Promise((resolve, reject) => { const next = ++id; pending.set(next, { resolve, reject }); socket.send(JSON.stringify({ id: next, method, params })) })
      const evaluate = async (expression) => { const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text); return result.result.value }
      return { call, evaluate, close: () => socket.close() }
    } catch { await wait(250) }
  }
  throw new Error('Off-screen Electron renderer did not start')
}

;(async () => {
  const app = cp.spawn(electron, ['.', '--remote-debugging-port=9222'], { cwd: path.resolve('.'), windowsHide: true, stdio: 'ignore', env: { ...process.env, A14_BRAND_CAPTURE: '1', FOCUSRECALL_DATA_DIR: root } })
  const cdp = await connect()
  const capture = async (name) => {
    await wait(450)
    const shot = await cdp.call('Page.captureScreenshot', { format: 'png' })
    const bytes = Buffer.from(shot.data, 'base64')
    fs.writeFileSync(path.join(output, name), bytes)
    return { file: name, sha256: crypto.createHash('sha256').update(bytes).digest('hex') }
  }
  try {
    const shots = [await capture('home.png')]
    await cdp.evaluate("[...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Settings')?.click()")
    shots.push(await capture('appearance.png'))
    fs.writeFileSync(path.join(output, 'manifest.json'), JSON.stringify({ capture: 'off-screen Electron', fictionalProfile: root, screenshots: shots }, null, 2) + '\n')
    console.log(`Captured ${shots.length} off-screen brand showcase images.`)
  } finally {
    cdp.close(); app.kill()
  }
})().catch((error) => { console.error(error.stack || error); process.exitCode = 1 })
