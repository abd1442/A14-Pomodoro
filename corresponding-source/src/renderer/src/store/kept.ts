import { useEffect, useMemo } from 'react'
import { create } from 'zustand'
import type { HistorySitting } from '@core/blocks'
import { buildStatSessions, type FactorDef, type StatSession, type StatsRaw, type StatsSettings } from '@core/statsData'
import { useLibrary } from './library'

interface Kept<T> { data: T | null; error: string }

/** After this long a page still shows what it has at once, and reads again behind it. */
const TRUST_MS = 5 * 60_000

/**
 * A large read shared by every page that needs it. It stays in memory, is
 * marked out of date by any change to study records, and is read again at once
 * only while a page is showing it.
 */
function keep<T>(read: () => Promise<T>): { (): Kept<T> & { refresh: () => Promise<void> }; ahead: () => Promise<void> } {
  const store = create<Kept<T>>(() => ({ data: null, error: '' }))
  let current = 0, showing = 0, stale = true, at = 0, following = false
  const refresh = async (): Promise<void> => {
    const request = ++current
    stale = false
    at = Date.now()
    try {
      const data = await read()
      if (request === current) store.setState({ data, error: '' })
    } catch (e) {
      if (request === current) { stale = true; store.setState({ error: e instanceof Error ? e.message : String(e) }) }
    }
  }
  const changed = (): void => { stale = true; if (showing) void refresh() }
  const follow = (): void => {
    if (following) return
    following = true
    window.api.on('study:changed', changed)
    window.api.on('distractions:changed', changed)
    window.api.on('log:schemaChanged', changed)
    // Work in progress is read once it is finished, or the next time a page opens.
    window.api.on('session:changed', (s) => { if (s.stage === 'idle') changed(); else stale = true })
    let before = names()
    useLibrary.subscribe(() => { const now = names(); if (now !== before) { before = now; changed() } })
  }
  function useKept(): Kept<T> & { refresh: () => Promise<void> } {
    const state = store()
    useEffect(() => {
      follow()
      showing++
      if (stale || Date.now() - at > TRUST_MS) void refresh()
      return () => { showing-- }
    }, [])
    return { ...state, refresh }
  }
  /** Read it before any page asks. */
  useKept.ahead = async (): Promise<void> => { follow(); if (stale) await refresh() }
  return useKept
}

const names = (): string => { const { items, categories } = useLibrary.getState(); return JSON.stringify([items, categories]) }

export const useStatsRaw = keep<StatsRaw>(() => window.api.invoke('stats:raw'))
export const useHistoryList = keep<HistorySitting[]>(() => window.api.invoke('history:list'))

/** Share built StatSessions across Learn and Stats so both never rebuild the same raw dataset. */
let builtCache: {
  raw: StatsRaw
  dayStart: string
  stages: StatsSettings['stages']
  quality: StatsSettings['quality']
  result: { sessions: StatSession[]; factors: FactorDef[] }
} | null = null

export function useBuiltStats(raw: StatsRaw | null, settings: StatsSettings): { sessions: StatSession[]; factors: FactorDef[] } | null {
  return useMemo(() => {
    if (!raw) return null
    if (
      builtCache &&
      builtCache.raw === raw &&
      builtCache.dayStart === settings.dayStart &&
      builtCache.stages === settings.stages &&
      builtCache.quality === settings.quality
    ) {
      return builtCache.result
    }
    const result = buildStatSessions(raw, settings)
    builtCache = { raw, dayStart: settings.dayStart, stages: settings.stages, quality: settings.quality, result }
    return result
  }, [raw, settings.dayStart, settings.stages, settings.quality])
}
