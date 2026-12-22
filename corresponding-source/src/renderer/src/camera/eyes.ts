// What the models find in one picture. They are small ready-made detectors that
// ship with the app and run on the processor alone: light ones from Google
// MediaPipe (Apache-2.0) for every look, and a sharper one for a hint of a phone.
import { FaceLandmarker, ObjectDetector, PoseLandmarker, type Detection, type FaceLandmarkerResult, type NormalizedLandmark } from '@mediapipe/tasks-vision'
import { POSE_POINTS, type DeskLook } from '@core/deskCheck'
import { canvas, type Picture } from './canvas'
import { openSharp, type Sharp } from './sharp'

const best = (found: Detection[], name: string): { score: number; box: number[] } | null => {
  let top: { score: number; box: number[] } | null = null
  for (const d of found) {
    const score = d.categories.find((c) => c.categoryName === name)?.score ?? 0
    const b = d.boundingBox
    if (b && score > (top?.score ?? 0)) top = { score, box: [b.originX, b.originY, b.width, b.height] }
  }
  return top
}

/** The light detector's faintest hint worth a sharper look. */
const HINT = 0.05
/** After a sharper look found nothing it rests at least this long, and long enough to stay under a tenth of one core. */
const REST_MS = 6_000
const LET_GO = 3

export interface Eyes {
  look(source: Picture, W: number, H: number, eager: boolean): Promise<DeskLook>
  /** Time the last look took that must not slow the next one: a phone just seen needs confirming, and a no is followed by a rest instead. */
  extra(): number
}

/** Direction of the face plus how far the eyes turn in it, in degrees. */
function gazeOf(r: FaceLandmarkerResult): number[] | null {
  const m = r.facialTransformationMatrixes[0]?.data
  const shapes = r.faceBlendshapes[0]?.categories
  if (!m || !shapes) return null
  const eye = (name: string): number => shapes.find((c) => c.categoryName === `eyeLook${name}`)?.score ?? 0
  const deg = 180 / Math.PI
  const yaw = Math.atan2(m[8], m[10]) * deg, pitch = Math.asin(Math.max(-1, Math.min(1, m[9]))) * deg
  const side = (eye('OutLeft') + eye('InRight') - eye('InLeft') - eye('OutRight')) / 2
  const up = (eye('UpLeft') + eye('UpRight') - eye('DownLeft') - eye('DownRight')) / 2
  return [yaw + side * 30, pitch + up * 25]
}

/** Load the models from the app's own folder. */
export async function openEyes(folder: string): Promise<Eyes> {
  const files = { wasmLoaderPath: `${folder}vision_wasm_internal.js`, wasmBinaryPath: `${folder}vision_wasm_internal.wasm` }
  const model = (name: string) => ({ modelAssetPath: folder + name, delegate: 'CPU' as const })
  const [detector, poser, facer] = await Promise.all([
    ObjectDetector.createFromOptions(files, { baseOptions: model('efficientdet_lite0.tflite'), runningMode: 'IMAGE', scoreThreshold: HINT, maxResults: 25, categoryAllowlist: ['person', 'cell phone'] }),
    PoseLandmarker.createFromOptions(files, { baseOptions: model('pose_landmarker_lite.task'), runningMode: 'IMAGE', numPoses: 1 }),
    FaceLandmarker.createFromOptions(files, { baseOptions: model('face_landmarker.task'), runningMode: 'IMAGE', numFaces: 1, minFaceDetectionConfidence: 0.4, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true })
  ])
  const [close, closeCtx] = canvas(320, 320)
  const [head, headCtx] = canvas(256, 256)
  /** The face finder works on a close cut of the head: a face is small in a picture of a desk. */
  const gazeIn = (source: Picture, marks: NormalizedLandmark[], W: number, H: number): number[] | null => {
    const at = [0, 7, 8].map((i) => [marks[i].x * W, marks[i].y * H])
    const between = (a: number[], b: number[]): number => Math.hypot(a[0] - b[0], a[1] - b[1])
    const wide = between([marks[11].x * W, marks[11].y * H], [marks[12].x * W, marks[12].y * H])
    const size = Math.max(wide * 1.1, between(at[1], at[2]) * 2.6, 40)
    const x = (at[0][0] + at[1][0] + at[2][0]) / 3 - size / 2, y = (at[0][1] + at[1][1] + at[2][1]) / 3 - size / 2
    headCtx.fillRect(0, 0, head.width, head.height)
    headCtx.drawImage(source, x, y, size, size, 0, 0, head.width, head.height)
    return gazeOf(facer.detect(head))
  }
  // undefined: not needed yet. null: this PC does without it.
  let sharp: Sharp | null | undefined
  let restUntil = 0
  let restHint = 0
  /** Sharper looks without a phone since the last one with it. One miss does not mean it was put down. */
  let misses = LET_GO
  let extra = 0

  const look: Eyes['look'] = async (source, W, H, eager) => {
    extra = 0
    const aspect = W / H
    const found = detector.detect(source).detections
    const person = best(found, 'person')
    const phone = best(found, 'cell phone')
    const marks = person && person.score >= 0.2 ? poser.detect(source).landmarks[0] : undefined
    const pose = marks ? POSE_POINTS.map((i) => [marks[i].x, marks[i].y, marks[i].visibility ?? 0]) : null
    const gaze = marks ? gazeIn(source, marks, W, H) : null
    const part = (b: number[] | null): number[] | null => (b ? [b[0] / W, b[1] / H, b[2] / W, b[3] / H] : null)
    const answer = (score: number, zoom: number, phoneBox: number[] | null): DeskLook =>
      ({ dark: false, aspect, person: person?.score ?? 0, box: part(person?.box ?? null), phone: score, zoom, phoneBox, pose, gaze })
    if (!person || (!phone && misses >= LET_GO)) return answer(phone?.score ?? 0, 0, part(phone?.box ?? null))

    const hint = phone?.score ?? 0
    const started = performance.now()
    if (sharp === undefined) sharp = await openSharp(`${folder}rfdetr_nano_int8.onnx`).catch(() => null)
    if (sharp) {
      // Resting after a no, unless the hint grew clearly stronger.
      if (performance.now() < restUntil && hint < restHint + 0.15) return answer(0, 0, null)
      const s = await sharp.look(source)
      const yes = s.score >= 0.4
      if ((yes && misses > 0) || (!yes && misses >= LET_GO - 1)) extra = performance.now() - started
      misses = yes ? 0 : Math.min(LET_GO, misses + 1)
      restUntil = misses >= LET_GO ? performance.now() + (eager ? 3_000 : Math.max(REST_MS, sharp.cost() * 10)) : 0
      restHint = hint
      return yes ? answer(s.score, 0, s.box) : answer(0, 0, null)
    }
    if (!phone) return answer(0, 0, null)

    let zoom = 0
    let box = phone.box
    if (phone.score >= 0.1 && phone.score < 0.4) {
      // Only a hint of a phone: look again, closer, right where it was.
      const size = Math.min(H, Math.max(box[2], box[3]) * 3)
      const x = Math.min(W - size, Math.max(0, box[0] + box[2] / 2 - size / 2)), y = Math.min(H - size, Math.max(0, box[1] + box[3] / 2 - size / 2))
      closeCtx.drawImage(source, x, y, size, size, 0, 0, close.width, close.height)
      const again = best(detector.detect(close).detections, 'cell phone')
      if (again) {
        zoom = again.score
        const k = size / close.width
        if (zoom >= 0.4) box = [x + again.box[0] * k, y + again.box[1] * k, again.box[2] * k, again.box[3] * k]
      }
    }
    return answer(phone.score, zoom, part(box))
  }
  return { look, extra: () => extra }
}
