// The camera page: hidden, sealed off from the network, and alive only while
// the camera is on. Each picture stays in this page's memory for one check;
// only scores and body points leave it.
import type { DeskConfig, DeskLook } from '@core/deskCheck'
import { canvas } from './canvas'
import { openEyes } from './eyes'

/** Looks are at least this far apart, and further on a slow PC: the work never fills more than a tenth of one core for long. */
const EVERY_MS = 2_000
const SLOWEST_MS = 10_000
const SHARE = 0.1
/** While nothing in the picture moves, the last answer still holds for this many looks. */
const MAX_STILL = 4

let config: DeskConfig = { camera: '', testing: false }
let ended = false

function fail(reason: string): void {
  if (ended) return
  ended = true
  void window.api.invoke('desk:failed', reason)
}
function explain(error: unknown): string {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Windows is blocking the camera. Turn on camera access for desktop apps in Windows privacy settings.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera was found.'
  if (name === 'NotReadableError' || name === 'AbortError') return 'Another app is using the camera.'
  return 'The camera check could not start.'
}

const infrared = (label: string): boolean => /\bIR\b|infrared/i.test(label)
async function openCamera(name: string): Promise<MediaStream> {
  const video = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 5 } }
  let stream = await navigator.mediaDevices.getUserMedia({ video })
  // Names are only visible once a camera is open.
  const cameras = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput' && d.label)
  void window.api.invoke('desk:cameras', cameras.map((c) => c.label))
  const current = stream.getVideoTracks()[0].label
  const wanted = cameras.find((c) => c.label === name) ?? (infrared(current) ? cameras.find((c) => !infrared(c.label)) : undefined)
  if (wanted && wanted.label !== current) {
    stream.getTracks().forEach((t) => t.stop())
    stream = await navigator.mediaDevices.getUserMedia({ video: { ...video, deviceId: { exact: wanted.deviceId } } })
  }
  stream.getVideoTracks()[0].addEventListener('ended', () => fail('The camera was disconnected.'))
  return stream
}

async function run(): Promise<void> {
  config = await window.api.invoke('desk:config')
  window.api.on('desk:configure', (c) => { config = c })
  const [eyes, stream] = await Promise.all([openEyes(new URL('vision/', document.baseURI).href), openCamera(config.camera)])
  const video = document.createElement('video')
  video.muted = true
  video.srcObject = stream
  await video.play()

  const [small, smallCtx] = canvas(48, 36)
  let before: Uint8ClampedArray | null = null
  let last: DeskLook | null = null
  let still = 0

  const look = async (): Promise<DeskLook> => {
    const W = video.videoWidth, H = video.videoHeight
    smallCtx.drawImage(video, 0, 0, small.width, small.height)
    const now = smallCtx.getImageData(0, 0, small.width, small.height).data
    let light = 0, spread = 0, moved = 0
    const cells = now.length / 4
    for (let i = 0; i < now.length; i += 4) light += (now[i] + now[i + 1] + now[i + 2]) / 3 / cells
    for (let i = 0; i < now.length; i += 4) {
      spread += Math.abs((now[i] + now[i + 1] + now[i + 2]) / 3 - light) / cells
      if (before) moved = Math.max(moved, Math.abs(now[i + 1] - before[i + 1]))
    }
    const aspect = W / H
    // A closed camera cover is one flat dark colour; an empty dim room is not.
    if (light < 8 || (light < 40 && spread < 2)) {
      before = null
      return (last = { dark: true, aspect, person: 0, box: null, phone: 0, zoom: 0, phoneBox: null, pose: null, gaze: null })
    }
    if (before && last && !last.dark && last.phone < 0.1 && moved < 14 && still < MAX_STILL) { still++; return last }
    before = now
    still = 0

    return (last = await eyes.look(video, W, H, config.testing))
  }

  const tick = async (): Promise<void> => {
    if (ended) return
    const started = performance.now()
    try {
      if (video.readyState >= 2) await window.api.invoke('desk:look', await look())
    } catch {
      return fail('The camera check stopped. It tries again by itself.')
    }
    const work = performance.now() - started
    const wait = config.testing ? Math.max(300, work) : Math.min(SLOWEST_MS, Math.max(EVERY_MS, (work - eyes.extra()) / SHARE)) - work
    setTimeout(() => void tick(), Math.max(100, wait))
  }
  void tick()
}

run().catch((error) => fail(explain(error)))
