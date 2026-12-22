import { useEffect, useRef, useState } from 'react'
import { DESK_DISCLOSURE, DESK_LABEL, MAX_PLACES, NEW_DESK_MEMORY, deskConsented, readLook, stepDesk, type DeskLook, type DeskPlace } from '@core/deskCheck'
import { t } from '../i18n'
import { useDesk } from '../store/desk'
import { useSettings } from '../store/session'
import { confirmAction } from './appDialogs'
import { DeskIcon, deskText } from './DeskBadge'
import { SettingSwitch } from './SettingSwitch'
import { Button, inputBase } from './ui'

const LEARN_MS = 4_000
function beep(pitch: number): void {
  const sound = new AudioContext(), tone = sound.createOscillator(), level = sound.createGain()
  tone.frequency.value = pitch
  level.gain.value = 0.08
  tone.connect(level).connect(sound.destination)
  tone.onended = () => void sound.close()
  tone.start()
  tone.stop(sound.currentTime + 0.18)
}

/** Settings: agree to the camera, choose it, and see live what it understands. */
export function DeskCheckCard(): React.JSX.Element {
  const { settings, set } = useSettings()
  const status = useDesk((d) => d.status)
  const [deleted, setDeleted] = useState('')
  const enabled = deskConsented(settings)
  const places = settings.deskCheckPlaces
  /** Which place is being learned right now, and what came of the last try. */
  const [learning, setLearning] = useState<DeskPlace['kind'] | null>(null)
  const [missed, setMissed] = useState(false)
  // Click, look there, and hear a beep: nobody can look at a book and at a button at once.
  useEffect(() => {
    if (!learning) return
    const gazes: number[][] = []
    const off = window.api.on('desk:seen', (l) => { if (l.gaze) gazes.push(l.gaze) })
    const done = setTimeout(() => {
      const last = gazes.slice(-4)
      const middle = (i: number): number => Math.round(last.map((g) => g[i]).sort((x, y) => x - y)[Math.floor(last.length / 2)])
      setLearning(null)
      setMissed(last.length < 2)
      beep(last.length < 2 ? 260 : 660)
      if (last.length >= 2) void set('deskCheckPlaces', [...places, { kind: learning, yaw: middle(0), pitch: middle(1) }].slice(-MAX_PLACES))
    }, LEARN_MS)
    return () => { off(); clearTimeout(done) }
  }, [learning]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!status.testing) setLearning(null) }, [status.testing])
  const turn = async (on: boolean): Promise<void> => {
    if (on) await set('deskCheckConsentVersion', 1)
    await set('deskCheckEnabled', on)
  }
  // Leaving Settings ends the test, so the camera never stays on behind it.
  useEffect(() => () => void window.api.invoke('desk:test', false), [])
  const clear = async (): Promise<void> => {
    if (!await confirmAction('Delete everything Desk Check has logged? Distractions already counted from it stay in your sessions.', 'Delete log', 'Delete the Desk Check log?', true)) return
    await window.api.invoke('desk:deleteLog')
    setDeleted(t('The Desk Check log was deleted.'))
  }
  return (
    <div className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-xl font-semibold">{t('Let the camera notice when you stop studying')}</h3>
          <p className="mt-1 text-sm text-muted">{t('It logs where you look: the screen, your book, up or somewhere else. It also logs when you pick up your phone, stand up or leave.')}</p>
        </div>
        <SettingSwitch label="Desk Check" checked={enabled} onChange={(v) => void turn(v)} />
      </div>
      <p className="mt-4 text-sm text-muted">{t(DESK_DISCLOSURE)}</p>
      {enabled && (
        <div className="mt-5 grid gap-5 border-t border-line pt-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,17rem)]">
          <div className="flex flex-col items-start gap-4">
            {status.cameras.length > 1 && (
              <label className="flex w-full max-w-sm flex-col gap-1.5 text-sm text-muted">{t('Camera')}
                <select className={`${inputBase} w-full text-ink`} value={settings.deskCheckCamera} onChange={(e) => void set('deskCheckCamera', e.target.value)}>
                  <option value="">{t('Choose for me')}</option>
                  {status.cameras.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
            )}
            <p className="text-sm text-muted">{t('Place the camera so it sees your head, shoulders and hands. It cannot see a phone held under the desk, and it cannot tell reading from daydreaming.')}</p>
            <Button variant={status.testing ? 'quiet' : 'primary'} onClick={() => void window.api.invoke('desk:test', !status.testing)}>{t(status.testing ? 'Stop the test' : 'Test it now')}</Button>
            {(status.testing || places.length > 0) && (
              <div className="flex flex-col gap-2">
                <p className="text-sm text-muted">{t('Show it your desk: during a test, click a button and look there until you hear the beep. Add each screen you use.')}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="quiet" size="sm" disabled={!status.testing || status.watch !== 'watching' || learning !== null || places.length >= MAX_PLACES} onClick={() => setLearning('screen')}>{t('Learn my screen')}</Button>
                  <Button variant="quiet" size="sm" disabled={!status.testing || status.watch !== 'watching' || learning !== null || places.length >= MAX_PLACES} onClick={() => setLearning('book')}>{t('Learn my book')}</Button>
                  {places.length > 0 && <Button variant="ghost" size="sm" onClick={() => void set('deskCheckPlaces', [])}>{t('Forget these places')}</Button>}
                </div>
                <p role="status" className="min-h-5 text-sm text-muted">{learning ? t('Look there now, until the beep.') : missed ? t('It could not see your face. Try again.') : places.length > 0 ? t('Screens: {screens} · Books: {books}', { screens: places.filter((p) => p.kind === 'screen').length, books: places.filter((p) => p.kind === 'book').length }) : ''}</p>
              </div>
            )}
            <div className="-ms-3.5 mt-auto flex flex-wrap items-center gap-3">
              <Button variant="ghost" size="sm" onClick={() => void clear()}>{t('Delete the camera log')}</Button>
              {deleted && <span role="status" className="text-sm text-muted">{deleted}</span>}
            </div>
          </div>
          <LiveView />
        </div>
      )}
    </div>
  )
}

const BONES = [[3, 4], [3, 5], [5, 7], [4, 6], [6, 8], [3, 11], [4, 12], [11, 12]]

/** What the app keeps of each picture: a line figure and one word. The picture itself never comes here. */
function LiveView(): React.JSX.Element {
  const status = useDesk((d) => d.status)
  const { settings } = useSettings()
  const places = settings.deskCheckPlaces
  const [look, setLook] = useState<DeskLook | null>(null)
  const memory = useRef(NEW_DESK_MEMORY)
  useEffect(() => window.api.on('desk:seen', (l) => {
    // Hands off the keyboard is assumed here, so looking down at a book can be tried out.
    memory.current = stepDesk(memory.current, l, Date.now(), 999, places).memory
    setLook(l)
  }), [places])
  useEffect(() => { if (!status.testing) { setLook(null); memory.current = NEW_DESK_MEMORY } }, [status.testing])
  const state = look ? readLook(look, memory.current.seat, 999, memory.current.home, places) : null
  const W = 320, H = 240
  const p = look?.pose
  const xy = (i: number): [number, number] => [(1 - p![i][0]) * W, p![i][1] * H]
  const seen = (i: number): boolean => !!p && p[i][2] > 0.4
  const head = p ? { c: [(xy(1)[0] + xy(2)[0]) / 2, (xy(1)[1] + xy(2)[1]) / 2], r: Math.max(12, Math.hypot(xy(3)[0] - xy(4)[0], xy(3)[1] - xy(4)[1]) * 0.27) } : null
  const phone = look && state === 'phone' ? look.phoneBox : null
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface-2/50">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={state ? t(DESK_LABEL[state]) : t('Live test')}>
        {p && head && <g fill="none" stroke="var(--tf-focus)" strokeWidth="4" strokeLinecap="round">
          <circle cx={head.c[0]} cy={head.c[1]} r={head.r} />
          {look?.gaze ? <line x1={xy(0)[0]} y1={xy(0)[1]} x2={xy(0)[0] - Math.sin(look.gaze[0] * Math.PI / 180) * head.r * 2.4} y2={xy(0)[1] - Math.sin(look.gaze[1] * Math.PI / 180) * head.r * 2.4} />
            : <circle cx={xy(0)[0]} cy={xy(0)[1]} r="2" fill="var(--tf-focus)" />}
          {BONES.filter(([a, b]) => seen(a) && seen(b)).map(([a, b]) => <line key={`${a}-${b}`} x1={xy(a)[0]} y1={xy(a)[1]} x2={xy(b)[0]} y2={xy(b)[1]} />)}
        </g>}
        {phone && <rect x={(1 - phone[0] - phone[2]) * W} y={phone[1] * H} width={phone[2] * W} height={phone[3] * H} rx="4" fill="var(--tf-line-detected)" />}
        {!look && <text x={W / 2} y={H / 2} textAnchor="middle" dominantBaseline="middle" fontSize="13" fill="var(--tf-muted)">{t(status.testing ? 'Camera is starting' : 'Your figure appears here during a test')}</text>}
      </svg>
      <p role="status" className="flex min-h-12 items-center gap-2.5 border-t border-line px-4 py-2.5 text-base font-medium">
        {state ? <><DeskIcon state={state} size={18} />{t(DESK_LABEL[state])}</> : <span className="text-sm font-normal text-muted">{deskText(status)}</span>}
      </p>
    </div>
  )
}
