import { useRef } from 'react'
import { t } from '../i18n'
import { useUi } from '../store/ui'

/** The line between two panes: drag it, or use the arrow keys, to resize the pane it belongs to. */
export function Divider({ id, initial, min, max, side }: { id: string; initial: number; min: number; max: number; side: 'start' | 'end' }): React.JSX.Element {
  const width = useUi((s) => s.panes[id]) ?? initial
  const setPane = useUi((s) => s.setPane)
  const from = useRef<{ x: number; width: number } | null>(null)
  const clamp = (n: number): number => Math.round(Math.min(max, Math.max(min, n)))
  // The pane grows toward the divider; both directions flip in a right-to-left layout.
  const sign = (): number => (side === 'start' ? 1 : -1) * (document.documentElement.dir === 'rtl' ? -1 : 1)
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={t('Resize panes')}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      className="pane-divider"
      onPointerDown={(e) => { from.current = { x: e.clientX, width }; e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault() }}
      onPointerMove={(e) => { if (from.current) setPane(id, clamp(from.current.width + (e.clientX - from.current.x) * sign())) }}
      onPointerUp={() => { from.current = null }}
      onPointerCancel={() => { from.current = null }}
      onDoubleClick={() => setPane(id, initial)}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
        e.preventDefault()
        setPane(id, clamp(width + (e.key === 'ArrowRight' ? 24 : -24) * sign()))
      }}
    />
  )
}

export const usePane = (id: string, initial: number): number => useUi((s) => s.panes[id]) ?? initial
