// The sharper look for a phone: RF-DETR Nano (Roboflow, Apache-2.0) on ONNX
// Runtime (MIT). It finds far more phones than the light detector but works
// about eight times harder, so it only runs on a hint, with rests in between,
// and not at all on a PC that is too slow for it.
import { InferenceSession, Tensor, env } from 'onnxruntime-web/wasm'
import { canvas, type Picture } from './canvas'

const SIDE = 384
const PHONE = 77
const MEAN = [0.485, 0.456, 0.406], SPREAD = [0.229, 0.224, 0.225]
/** Slower than this per look and the light detector carries on alone. */
const TOO_SLOW_MS = 3_000

export interface Sharp { look(source: Picture): Promise<{ score: number; box: number[] }>; cost(): number }

/** Load it; null when this PC should not run it. */
export async function openSharp(model: string): Promise<Sharp | null> {
  const memory = (navigator as { deviceMemory?: number }).deviceMemory
  if (memory && memory <= 4) return null
  env.wasm.numThreads = 1
  const session = await InferenceSession.create(model, { executionProviders: ['wasm'] })
  const [, ctx] = canvas(SIDE, SIDE)
  const cells = SIDE * SIDE
  const input = new Float32Array(3 * cells)
  let cost = 0
  const look: Sharp['look'] = async (source) => {
    const started = performance.now()
    ctx.drawImage(source, 0, 0, SIDE, SIDE)
    const px = ctx.getImageData(0, 0, SIDE, SIDE).data
    for (let i = 0; i < cells; i++) for (let k = 0; k < 3; k++) input[k * cells + i] = (px[i * 4 + k] / 255 - MEAN[k]) / SPREAD[k]
    const out = await session.run({ pixel_values: new Tensor('float32', input, [1, 3, SIDE, SIDE]) })
    const scores = out.logits.data as Float32Array, boxes = out.pred_boxes.data as Float32Array
    const [, guesses, kinds] = out.logits.dims
    let top = 0
    for (let i = 1; i < guesses; i++) if (scores[i * kinds + PHONE] > scores[top * kinds + PHONE]) top = i
    const [x, y, w, h] = boxes.slice(top * 4, top * 4 + 4)
    cost = performance.now() - started
    return { score: 1 / (1 + Math.exp(-scores[top * kinds + PHONE])), box: [x - w / 2, y - h / 2, w, h] }
  }
  // The first run also sets things up; the second one tells how fast this PC is.
  const [blank] = canvas(SIDE, SIDE)
  await look(blank)
  if (cost < TOO_SLOW_MS * 2) await look(blank)
  if (cost > TOO_SLOW_MS) { await session.release(); return null }
  return { look, cost: () => cost }
}
