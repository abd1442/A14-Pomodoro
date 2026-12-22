// Desk Check: what the camera's numbers mean. No pictures reach this file,
// only scores and body points; everything here is pure so it can be tested.

/** What the log says. "paper" is a careful guess: looking down, hands off the PC. "desk" is also the answer while the face is hidden. */
export type DeskState = 'desk' | 'paper' | 'phone' | 'aside' | 'ceiling' | 'up' | 'away'
export const DESK_STATES: readonly DeskState[] = ['desk', 'paper', 'phone', 'aside', 'ceiling', 'up', 'away']
export const DESK_LABEL: Record<DeskState, string> = {
  desk: 'At the screen',
  paper: 'Reading or writing on paper',
  phone: 'On the phone',
  aside: 'Looking somewhere else',
  ceiling: 'Looking up',
  up: 'Stood up',
  away: 'Away from the desk'
}
/** Stored as the program name of distractions the camera noticed. */
export const DESK_APP = 'Desk Check'
/** A phone in the hand shorter than this is logged but is no distraction. */
export const PHONE_MIN_MS = 10_000
/** An absence shorter than this is logged but not asked about. */
export const AWAY_MIN_MS = 60_000

/** Looking away from the work for less than this is thinking: logged, not asked about. */
export const ELSEWHERE_MIN_MS = 60_000

/** Body points kept from the pose model, in this order. */
export const POSE_POINTS = [0, 7, 8, 11, 12, 13, 14, 15, 16, 19, 20, 23, 24] as const
const NOSE = 0, EARS = [1, 2], SHOULDERS = [3, 4], HANDS = [7, 8, 9, 10]

/** One look through the camera: numbers only, positions from 0 to 1. */
export interface DeskLook {
  /** Too dark to tell, or the camera cover is closed. */
  dark: boolean
  /** Frame width divided by height. */
  aspect: number
  person: number
  /** [left, top, width, height] of the nearest person. */
  box: number[] | null
  /** Phone score in the whole frame, and in a closer look around the hands. */
  phone: number
  zoom: number
  /** [left, top, width, height] of the phone. */
  phoneBox: number[] | null
  /** [x, y, visibility] for each of POSE_POINTS. */
  pose: number[][] | null
  /** Where the face and eyes point, in degrees: [to the picture's right, up]. Null when the face is hidden. */
  gaze: number[] | null
}

/** A direction the user showed: "this is my screen", "this is my book". */
export interface DeskPlace { kind: 'screen' | 'book'; yaw: number; pitch: number }
export const MAX_PLACES = 8
/** How they face the screen, learned while they type or use the mouse. */
export interface Home { yaw: number; pitch: number; looks: number }

/** How this person usually sits, learned from the first looks. */
export interface Seat { y: number; width: number; looks: number }

const isPhone = (l: Pick<DeskLook, 'phone' | 'zoom'>): boolean => l.phone >= 0.4 || (l.phone >= 0.1 && l.zoom >= 0.4)
const isPerson = (l: Pick<DeskLook, 'person' | 'pose'>): boolean => l.person >= 0.4 || (l.person >= 0.2 && l.pose !== null)

function shoulders(l: DeskLook): { y: number; width: number } | null {
  if (!l.pose) return null
  const [a, b] = SHOULDERS.map((i) => l.pose![i])
  const width = Math.hypot((a[0] - b[0]) * l.aspect, a[1] - b[1])
  return width > 0.03 ? { y: (a[1] + b[1]) / 2, width } : null
}

/** A phone lying on the desk is not phone use: it has to be at a hand. */
function inHand(l: DeskLook): boolean {
  if (!l.phoneBox) return false
  const x = l.phoneBox[0] + l.phoneBox[2] / 2, y = l.phoneBox[1] + l.phoneBox[3] / 2
  const hands = l.pose ? HANDS.map((i) => l.pose![i]).filter((h) => h[2] >= 0.4) : []
  const s = shoulders(l)
  if (hands.length && s) {
    const reach = s.width * 0.55 + Math.max(l.phoneBox[2] * l.aspect, l.phoneBox[3]) / 2
    return hands.some((h) => Math.hypot((h[0] - x) * l.aspect, h[1] - y) <= reach)
  }
  // Hands hidden: accept it only in front of the body.
  return !!l.box && x >= l.box[0] && x <= l.box[0] + l.box[2] && y >= l.box[1] && y <= l.box[1] + l.box[3]
}

/** Head tipped down: the nose sits clearly below the ears, measured in shoulder widths. */
function headDown(l: DeskLook): boolean {
  const s = shoulders(l)
  if (!l.pose || !s) return false
  const ears = EARS.map((i) => l.pose![i][1])
  return (l.pose[NOSE][1] - (ears[0] + ears[1]) / 2) / s.width > HEAD_DOWN
}
const HEAD_DOWN = 0.2

/** Face turned so far that the nose passes an ear. */
function turnedAway(l: DeskLook): boolean {
  if (!l.pose) return false
  const nose = l.pose[NOSE][0], ears = EARS.map((i) => l.pose![i][0])
  return nose < Math.min(...ears) || nose > Math.max(...ears)
}

/** Without anything learned, a camera on top of the screen. */
const FIRST_HOME = { yaw: 0, pitch: -4 }
const NEAR_PLACE = 16
type Zone = 'screen' | 'book' | 'down' | 'aside' | 'ceiling'
/** What lies in the direction they look, or null when the picture does not tell. */
function zoneOf(l: DeskLook, home: Home | null, places: readonly DeskPlace[]): Zone | null {
  if (!l.gaze) return turnedAway(l) ? 'aside' : headDown(l) ? 'down' : null
  const [yaw, pitch] = l.gaze
  let near: DeskPlace | null = null, distance = NEAR_PLACE
  for (const p of places) {
    const d = Math.hypot(p.yaw - yaw, p.pitch - pitch)
    if (d < distance) { near = p; distance = d }
  }
  if (near) return near.kind
  const learned = home && home.looks >= 3
  const from = places.find((p) => p.kind === 'screen') ?? (learned ? home : FIRST_HOME)
  const side = Math.abs(yaw - from.yaw), up = pitch - from.pitch
  if (up > 22) return 'ceiling'
  if (up < -14 && side < 45) return 'down'
  return side > (learned || from !== FIRST_HOME ? 32 : 40) ? 'aside' : 'screen'
}
/** What one look says by itself; null when the camera cannot see. */
export function readLook(l: DeskLook, seat: Seat | null, secondsSinceInput: number, home: Home | null = null, places: readonly DeskPlace[] = []): DeskState | null {
  if (l.dark) return null
  if (!isPerson(l)) return 'away'
  if (isPhone(l) && inHand(l)) return 'phone'
  const s = shoulders(l)
  if (s && seat && seat.looks >= 3 && (seat.y - s.y) / seat.width > 0.6) return 'up'
  const zone = zoneOf(l, home, places)
  // Hands at work on the PC settle it: a glance at the keyboard or a second screen is not leaving.
  if (zone === 'book') return secondsSinceInput >= 5 ? 'paper' : 'desk'
  if (zone === 'down') return secondsSinceInput >= (l.gaze ? 8 : 20) ? 'paper' : 'desk'
  if ((zone === 'aside' || zone === 'ceiling') && secondsSinceInput >= 4) return zone
  return 'desk'
}

export interface DeskRun { state: DeskState; startedAt: number; endedAt: number }
interface Trail { state: DeskState; at: number; looks: number }
export interface DeskMemory {
  state: DeskState | null
  since: number
  lastAt: number
  seat: Seat | null
  home: Home | null
  /** A different state that has not lasted long enough yet. */
  trail: Trail | null
  /** The last few looks: when, and whether a phone was in the hand. */
  recent: { at: number; phone: boolean }[]
}
export const NEW_DESK_MEMORY: DeskMemory = { state: null, since: 0, lastAt: 0, seat: null, home: null, trail: null, recent: [] }

/** Several looks have to agree before the log changes, so one odd frame never does. */
const NEED: Record<DeskState, { looks: number; ms: number }> = {
  desk: { looks: 2, ms: 0 },
  paper: { looks: 3, ms: 12_000 },
  phone: { looks: 2, ms: 0 },
  aside: { looks: 3, ms: 5_000 },
  ceiling: { looks: 3, ms: 5_000 },
  up: { looks: 2, ms: 0 },
  away: { looks: 3, ms: 8_000 }
}
/** With no look for this long nothing is known about the time between. */
const BLIND_MS = 45_000
/** Standing this long is a standing desk, not a stretch. */
const STANDING_DESK_MS = 4 * 60_000

/** Take in one look. Returns the new memory and, when the state changed, the run that ended. */
export function stepDesk(m: DeskMemory, l: DeskLook, at: number, secondsSinceInput: number, places: readonly DeskPlace[] = []): { memory: DeskMemory; closed: DeskRun | null } {
  if (m.lastAt && at < m.lastAt) return { memory: m, closed: null }
  const raw = readLook(l, m.seat, secondsSinceInput, m.home, places)
  if (raw === null || (m.lastAt && at - m.lastAt > BLIND_MS)) {
    const { memory, closed } = endDesk(m, m.lastAt)
    return raw === null ? { memory, closed } : { ...stepDesk(memory, l, at, secondsSinceInput, places), closed }
  }
  let seat = m.seat
  const s = shoulders(l)
  if (s && (raw === 'desk' || raw === 'paper')) {
    seat = seat ? { y: seat.y * 0.9 + s.y * 0.1, width: seat.width * 0.9 + s.width * 0.1, looks: seat.looks + 1 } : { ...s, looks: 1 }
  }
  if (s && raw === 'up' && m.state === 'up' && at - m.since > STANDING_DESK_MS) seat = { ...s, looks: 3 }

  let home = m.home
  if (l.gaze && raw === 'desk' && secondsSinceInput < 3) {
    const [yaw, pitch] = l.gaze
    // Looking down at the keys says nothing about where the screen is.
    if (!home) home = { yaw, pitch, looks: 1 }
    else if (Math.abs(yaw - home.yaw) < 25 && pitch > home.pitch - 12) home = { yaw: home.yaw * 0.9 + yaw * 0.1, pitch: home.pitch * 0.9 + pitch * 0.1, looks: home.looks + 1 }
    else home = home.looks < 3 ? { yaw, pitch: Math.max(pitch, home.pitch), looks: 1 } : home
  }

  const recent = [...m.recent, { at, phone: raw === 'phone' }].slice(-4)
  const next: DeskMemory = { ...m, lastAt: at, seat, home, recent }
  const change = (state: DeskState, from: number): { memory: DeskMemory; closed: DeskRun | null } => {
    const start = Math.max(from, m.state ? m.since : from)
    return {
      memory: { ...next, state, since: start, trail: null },
      closed: m.state && start > m.since ? { state: m.state, startedAt: m.since, endedAt: start } : null
    }
  }
  if (raw === m.state) return { memory: { ...next, trail: null }, closed: null }
  if (raw === 'phone') {
    const hits = recent.filter((r) => r.phone)
    return hits.length >= NEED.phone.looks ? change('phone', hits[0].at) : { memory: next, closed: null }
  }
  // Starting out, someone at the desk needs no second opinion.
  if (m.state === null && raw !== 'away') return change(raw, at)
  const same = m.trail && (m.trail.state === raw || (m.state === 'phone' && raw !== 'away' && m.trail.state !== 'away'))
  const trail: Trail = same ? { state: raw, at: m.trail!.at, looks: m.trail!.looks + 1 } : { state: raw, at, looks: 1 }
  // A phone is easy to miss for a look or two, so letting go of it takes longer.
  const looks = m.state === 'phone' ? 3 : NEED[raw].looks
  if (trail.looks >= looks && at - trail.at >= (m.state === 'phone' && raw === 'paper' ? 0 : NEED[raw].ms)) return change(raw, trail.at)
  return { memory: { ...next, trail }, closed: null }
}

/** Stop watching: close the current run at `at`, but never later than one look after the last one. */
export function endDesk(m: DeskMemory, at: number): { memory: DeskMemory; closed: DeskRun | null } {
  const end = Math.min(at, m.lastAt + 10_000)
  return {
    memory: { ...NEW_DESK_MEMORY, seat: m.seat, home: m.home },
    closed: m.state && end > m.since ? { state: m.state, startedAt: m.since, endedAt: end } : null
  }
}

/** The camera knows better than the keyboard: 'there' or 'away' for a stretch without input, or null when it did not watch enough. */
export function deskVerdict(runs: readonly DeskRun[], start: number, end: number): 'there' | 'away' | null {
  let seen = 0
  let away = 0
  for (const r of runs) {
    const ms = Math.min(r.endedAt, end) - Math.max(r.startedAt, start)
    if (ms <= 0) continue
    seen += ms
    if (r.state === 'away') away += ms
  }
  if (end <= start || seen < (end - start) * 0.8) return null
  return away >= AWAY_MIN_MS ? 'away' : 'there'
}

/** Seconds in each state. */
export function deskTotals(runs: readonly DeskRun[]): Record<DeskState, number> {
  const out: Record<DeskState, number> = { desk: 0, paper: 0, phone: 0, aside: 0, ceiling: 0, up: 0, away: 0 }
  for (const r of runs) out[r.state] += Math.max(0, r.endedAt - r.startedAt) / 1000
  return out
}

export type DeskWatch = 'off' | 'ready' | 'starting' | 'watching' | 'paused' | 'dark' | 'failed'
export interface DeskStatus {
  watch: DeskWatch
  reason: string | null
  now: DeskState | null
  since: string | null
  /** Names of the cameras found the last time the camera was on. */
  cameras: string[]
  testing: boolean
}
export interface DeskConfig { camera: string; testing: boolean }
/** A saved line of the log, as History shows it. */
export interface DeskEntry { id: number; state: DeskState; startedAt: string; endedAt: string }

export function deskConsented(s: { deskCheckEnabled: boolean; deskCheckConsentVersion: 0 | 1 }): boolean {
  return s.deskCheckEnabled === true && s.deskCheckConsentVersion === 1
}
export const DESK_DISCLOSURE = 'Off by default. When on, your camera is used only during active focus. Each picture is checked on this PC and thrown away at once: nothing is recorded, saved or sent. Only the log is kept, for example "4:32 on the phone, 2 min".'
