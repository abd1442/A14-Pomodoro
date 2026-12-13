import { useLayoutEffect, useRef, useState } from 'react'

export interface ChartSeries {
  key: string
  label: string
  color: string
}

export interface ChartDatum {
  label: string
  tooltipLabel?: string
  values: Record<string, number>
  line?: number | null
}

function niceMax(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 1
  const exp = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / exp
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10
  return step * exp
}

function makeTicks(max: number, count = 4): number[] {
  const step = max / count
  const ticks: number[] = []
  for (let i = 0; i <= count; i++) ticks.push(Math.round(step * i * 100) / 100)
  return ticks
}

function useBoxSize(): [React.RefObject<HTMLDivElement | null>, { width: number; height: number }] {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 520, height: 240 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = (): void => {
      const w = Math.round(el.clientWidth)
      const h = Math.round(el.clientHeight)
      if (w > 0 && h > 0) setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, size]
}

function topRoundedRect(x: number, y: number, w: number, h: number, r: number): string {
  if (h <= 0 || w <= 0) return ''
  const rad = Math.min(r, w / 2, h)
  return `M${x},${y + h}V${y + rad}Q${x},${y} ${x + rad},${y}H${x + w - rad}Q${x + w},${y} ${x + w},${y + rad}V${y + h}Z`
}

/**
 * Lightweight, zero-dependency responsive SVG bar/stacked/composed chart.
 * Keeps axis numbers LTR and uses app theme tokens directly.
 */
export function MiniBarChart({
  data,
  series,
  stacked = false,
  yUnit = '',
  yDomain,
  yTicks,
  grid = true,
  radius = 6,
  lineSeries,
  formatTooltipTitle,
  formatTooltipValue,
  formatLineValue
}: {
  data: ChartDatum[]
  series: ChartSeries[]
  stacked?: boolean
  yUnit?: string
  yDomain?: [number, number]
  yTicks?: number[]
  grid?: boolean
  radius?: number
  lineSeries?: { label: string; color: string; domain: [number, number] }
  formatTooltipTitle?: (d: ChartDatum) => string
  formatTooltipValue?: (value: number, series: ChartSeries) => [string, string]
  formatLineValue?: (value: number) => [string, string]
}): React.JSX.Element {
  const [boxRef, { width, height }] = useBoxSize()
  const [hovered, setHovered] = useState<number | null>(null)

  const padTop = 10
  const padBottom = 26
  const padLeft = 42
  const padRight = lineSeries ? 34 : 10
  const plotW = Math.max(40, width - padLeft - padRight)
  const plotH = Math.max(40, height - padTop - padBottom)

  let maxVal = 0
  for (const d of data) {
    if (stacked) {
      let sum = 0
      for (const s of series) sum += Math.max(0, d.values[s.key] ?? 0)
      if (sum > maxVal) maxVal = sum
    } else {
      for (const s of series) {
        const v = d.values[s.key] ?? 0
        if (v > maxVal) maxVal = v
      }
    }
  }
  const [yMin, yMax] = yDomain ?? [0, niceMax(maxVal)]
  const ySpan = Math.max(1e-6, yMax - yMin)
  const ticks = yTicks ?? makeTicks(yMax, 4)
  const yOf = (v: number): number => padTop + plotH - ((Math.min(yMax, Math.max(yMin, v)) - yMin) / ySpan) * plotH

  const count = Math.max(1, data.length)
  const slotW = plotW / count
  const barW = Math.max(2, Math.min(44, slotW * 0.68))
  const labelStep = Math.max(1, Math.ceil(56 / Math.max(1, slotW)))

  let linePath = ''
  const lineTicks = lineSeries ? [lineSeries.domain[0], (lineSeries.domain[0] + lineSeries.domain[1]) / 2, lineSeries.domain[1]] : []
  if (lineSeries && data.length) {
    const [lMin, lMax] = lineSeries.domain
    const lSpan = Math.max(1e-6, lMax - lMin)
    const pts: string[] = []
    for (let i = 0; i < data.length; i++) {
      const v = data[i].line
      if (v === null || v === undefined || !Number.isFinite(v)) continue
      const x = padLeft + i * slotW + slotW / 2
      const y = padTop + plotH - ((Math.min(lMax, Math.max(lMin, v)) - lMin) / lSpan) * plotH
      pts.push(`${pts.length ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`)
    }
    linePath = pts.join('')
  }

  const active = hovered !== null && hovered < data.length ? data[hovered] : null
  const activeX = hovered !== null ? padLeft + hovered * slotW + slotW / 2 : 0
  const tooltipRight = activeX > width * 0.62

  return (
    <div
      ref={boxRef}
      dir="ltr"
      className="chart-wrapper relative h-full w-full select-none"
      onMouseLeave={() => setHovered(null)}
    >
      <svg width={width} height={height} className="block overflow-visible">
        {ticks.map((t) => {
          const y = yOf(t)
          return (
            <g key={t}>
              {grid && <line x1={padLeft} x2={padLeft + plotW} y1={y} y2={y} stroke="var(--tf-border)" strokeOpacity={0.5} />}
              <text x={padLeft - 8} y={y + 4} textAnchor="end" fill="var(--tf-muted)" fontSize={13}>
                {t}{yUnit}
              </text>
            </g>
          )
        })}

        {lineSeries && lineTicks.map((t) => {
          const [lMin, lMax] = lineSeries.domain
          const y = padTop + plotH - ((t - lMin) / Math.max(1e-6, lMax - lMin)) * plotH
          return (
            <text key={t} x={padLeft + plotW + 8} y={y + 4} textAnchor="start" fill="var(--tf-muted)" fontSize={13}>
              {t}
            </text>
          )
        })}

        {hovered !== null && hovered < data.length && (
          <rect
            x={padLeft + hovered * slotW}
            y={padTop}
            width={slotW}
            height={plotH}
            fill="var(--tf-surface-2)"
            opacity={0.75}
            rx={4}
          />
        )}

        {data.map((d, i) => {
          const cx = padLeft + i * slotW + slotW / 2
          const x = cx - barW / 2
          if (stacked) {
            let acc = 0
            const nonZero = series.filter((s) => (d.values[s.key] ?? 0) > 0)
            const topKey = nonZero.length ? nonZero[nonZero.length - 1].key : null
            return (
              <g key={i}>
                {series.map((s) => {
                  const v = Math.max(0, d.values[s.key] ?? 0)
                  if (!v) return null
                  const y0 = yOf(acc)
                  acc += v
                  const y1 = yOf(acc)
                  const bh = Math.max(0, y0 - y1)
                  return s.key === topKey && radius > 0 ? (
                    <path key={s.key} d={topRoundedRect(x, y1, barW, bh, radius)} fill={s.color} />
                  ) : (
                    <rect key={s.key} x={x} y={y1} width={barW} height={bh} fill={s.color} />
                  )
                })}
              </g>
            )
          }
          const s = series[0]
          if (!s) return null
          const v = Math.max(0, d.values[s.key] ?? 0)
          const y1 = yOf(v)
          const bh = Math.max(0, padTop + plotH - y1)
          return bh > 0 ? (
            <path key={i} d={topRoundedRect(x, y1, barW, bh, radius)} fill={s.color} />
          ) : null
        })}

        {linePath && (
          <path d={linePath} fill="none" stroke={lineSeries!.color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        )}

        {data.map((d, i) => {
          if (i % labelStep !== 0 && i !== data.length - 1) return null
          const x = padLeft + i * slotW + slotW / 2
          return (
            <text key={i} x={x} y={height - 6} textAnchor="middle" fill="var(--tf-muted)" fontSize={13}>
              {d.label}
            </text>
          )
        })}

        {data.map((_, i) => (
          <rect
            key={i}
            x={padLeft + i * slotW}
            y={padTop}
            width={slotW}
            height={plotH}
            fill="transparent"
            onMouseEnter={() => setHovered(i)}
          />
        ))}
      </svg>

      {active && (
        <div
          className="pointer-events-none absolute top-2 z-10 rounded-[10px] border border-line bg-surface px-3 py-2 text-sm text-ink shadow-md"
          style={tooltipRight ? { right: Math.max(8, width - activeX + 10) } : { left: Math.max(8, activeX + 10) }}
        >
          <div className="mb-1 font-medium">{formatTooltipTitle ? formatTooltipTitle(active) : active.tooltipLabel ?? active.label}</div>
          {series.map((s) => {
            const raw = active.values[s.key] ?? 0
            if (stacked && series.length > 3 && raw === 0) return null
            const [valText, nameText] = formatTooltipValue ? formatTooltipValue(raw, s) : [String(raw), s.label]
            return (
              <div key={s.key} className="flex items-center justify-between gap-4 whitespace-nowrap tabular-nums">
                <span className="flex items-center gap-1.5 text-muted">
                  <span className="inline-block size-2 rounded-full" style={{ background: s.color }} />
                  {nameText}
                </span>
                <span className="font-medium">{valText}</span>
              </div>
            )
          })}
          {lineSeries && active.line !== null && active.line !== undefined && Number.isFinite(active.line) && (() => {
            const [valText, nameText] = formatLineValue ? formatLineValue(active.line) : [String(active.line), lineSeries.label]
            return (
              <div className="flex items-center justify-between gap-4 whitespace-nowrap tabular-nums">
                <span className="flex items-center gap-1.5 text-muted">
                  <span className="inline-block size-2 rounded-full" style={{ background: lineSeries.color }} />
                  {nameText}
                </span>
                <span className="font-medium">{valText}</span>
              </div>
            )
          })()}
        </div>
      )}
    </div>
  )
}
