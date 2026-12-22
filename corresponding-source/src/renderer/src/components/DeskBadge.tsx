import { DESK_LABEL, type DeskState, type DeskStatus } from '@core/deskCheck'
import { t } from '../i18n'
import { useDesk } from '../store/desk'

const PATHS: Record<DeskState, string> = {
  desk: 'M8 2.5a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zM3.8 11.5c.3-2 1.9-3 4.2-3s3.9 1 4.2 3M2 13.5h12',
  paper: 'M8 4.2C6.5 3.2 4.5 3 2.5 3.2v9c2-.2 4 0 5.5 1 1.5-1 3.5-1.2 5.5-1v-9c-2-.2-4 0-5.5 1zM8 4.2v9',
  phone: 'M5 2h6a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM7.2 11.8h1.6',
  aside: 'M2 8c1.7-2.6 3.7-3.9 6-3.9s4.3 1.3 6 3.9c-1.7 2.6-3.7 3.9-6 3.9S3.7 10.6 2 8zM10.8 6.6a1.6 1.6 0 1 0 0 2.8',
  ceiling: 'M2 10c1.7-2.6 3.7-3.9 6-3.9s4.3 1.3 6 3.9c-1.7 2.2-3.7 3.3-6 3.3S3.7 12.2 2 10zM6.4 8a1.6 1.6 0 0 0 3.2 0M8 1.5v2.6M6.7 2.7L8 1.4l1.3 1.3',
  up: 'M8 1.8a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2zM8 5.5v4.5M3.5 3.5L8 6.5l4.5-3M8 10l-2.5 4M8 10l2.5 4',
  away: 'M3 14V2.5h7V14M10 13.5h3.5M7.5 8.2h.01M2 14h8'
}

export function DeskIcon({ state, size = 16 }: { state: DeskState; size?: number }): React.JSX.Element {
  return <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[state]} /></svg>
}

export function deskText(s: DeskStatus): string {
  switch (s.watch) {
    case 'starting': return t('Camera is starting')
    case 'watching': return s.now ? t(DESK_LABEL[s.now]) : t('Camera is on')
    case 'paused': return t('Camera is off for this session')
    case 'dark': return t('The camera is covered or it is too dark')
    case 'failed': return t(s.reason ?? 'The camera check could not start.')
    default: return t('Camera is off')
  }
}

const CAMERA = 'M2 4.5h8.5v7H2zM10.5 7l3.5-2v6l-3.5-2'
function CameraIcon({ off, size = 16 }: { off: boolean; size?: number }): React.JSX.Element {
  return <svg viewBox="0 0 16 16" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={off ? `${CAMERA}M2.5 13.5l11-11` : CAMERA} /></svg>
}

const live = (s: DeskStatus): boolean => s.watch === 'watching' || s.watch === 'dark' || s.watch === 'starting'

/** On the focus screen: says that the camera is on, what it sees, and turns it off for this session. */
export function DeskBadge(): React.JSX.Element | null {
  const status = useDesk((d) => d.status)
  if (status.watch === 'off' || status.watch === 'ready') return null
  const paused = status.watch === 'paused'
  return (
    <div className="flex items-center gap-3 text-sm text-muted" data-desk={status.watch}>
      <span className={live(status) ? 'text-focus' : ''}><CameraIcon off={!live(status)} /></span>
      <span>{deskText(status)}</span>
      <button type="button" className="rounded-md px-2 py-1 underline-offset-4 hover:text-ink hover:underline" onClick={() => void window.api.invoke('desk:pause', !paused)}>{t(paused ? 'Turn camera on' : 'Turn camera off')}</button>
    </div>
  )
}

/** On the floating panel: the camera sign, always there while the camera is on. Click turns it off or on. */
export function DeskDot({ style }: { style?: React.CSSProperties }): React.JSX.Element | null {
  const status = useDesk((d) => d.status)
  if (status.watch === 'off' || status.watch === 'ready') return null
  const paused = status.watch === 'paused'
  const title = `${deskText(status)}. ${t(paused ? 'Turn camera on' : 'Turn camera off')}`
  return (
    <button type="button" className="fp-icon" style={{ ...style, ...(live(status) ? { color: 'var(--tf-focus)' } : {}) }} title={title} aria-label={title}
      onMouseDown={(e) => e.preventDefault()} onClick={() => void window.api.invoke('desk:pause', !paused)}>
      <CameraIcon off={!live(status)} size={15} />
    </button>
  )
}
