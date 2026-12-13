import { useSettings } from './store/session'

const PARTIALS = [
  { freq: 659.25, amp: 0.55, decay: 0.55 }, // E5
  { freq: 987.77, amp: 0.25, decay: 0.4 },  // B5
  { freq: 1318.5, amp: 0.12, decay: 0.25 }  // E6
] as const

let ctx: AudioContext | null = null

/** One soft bell-like chime synthesized via Web Audio (no WAV asset or decode overhead). */
export function playChime(): void {
  const { soundsEnabled, soundVolume } = useSettings.getState().settings
  if (!soundsEnabled) return
  const vol = Math.min(1, Math.max(0, soundVolume))
  if (vol <= 0) return
  try {
    const AudioCtx = window.AudioContext
    if (!AudioCtx) return
    ctx ??= new AudioCtx()
    if (ctx.state === 'suspended') void ctx.resume()
    const now = ctx.currentTime
    const master = ctx.createGain()
    master.gain.setValueAtTime(0.0001, now)
    master.gain.linearRampToValueAtTime(vol * 0.5, now + 0.012)
    master.gain.setValueAtTime(vol * 0.5, now + 1.7)
    master.gain.linearRampToValueAtTime(0.0001, now + 1.8)
    master.connect(ctx.destination)
    for (const p of PARTIALS) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(p.freq, now)
      gain.gain.setValueAtTime(p.amp, now)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + p.decay * 6)
      osc.connect(gain)
      gain.connect(master)
      osc.start(now)
      osc.stop(now + 1.82)
    }
  } catch {
    // Audio playback is optional when the system audio device is unavailable.
  }
}
