export type Picture = HTMLVideoElement | HTMLImageElement | OffscreenCanvas

export const canvas = (w: number, h: number): [OffscreenCanvas, OffscreenCanvasRenderingContext2D] => {
  const c = new OffscreenCanvas(w, h)
  return [c, c.getContext('2d', { willReadFrequently: true })!]
}
