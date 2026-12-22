import { useEffect, useMemo } from 'react'
import { diagnose, type Check } from '@core/diagnosis'
import { fieldByKey } from '@core/logfields'
import { buildStatSessions, type StatSession } from '@core/statsData'
import { completedStatsSessions } from '@core/statsEvidenceSummary'
import { useStatsRaw } from '../../store/kept'
import { useLibrary } from '../../store/library'
import { useNotebook } from '../../store/notebook'
import { useSettings } from '../../store/session'
import { useToday } from '../../store/studyDay'

export interface Diagnosis { checks: Check[]; sessions: StatSession[]; feltSteps: number; error: string; ready: boolean; reload: () => void }

/** The nine checks over your own sessions and notes, recomputed when either changes. */
export function useDiagnosis(): Diagnosis {
  const { data: raw, error, refresh: reload } = useStatsRaw()
  const settings = useSettings((s) => s.settings)
  const items = useLibrary((s) => s.items)
  const { entries, loaded, open } = useNotebook()
  const today = useToday()
  useEffect(() => { open() }, [open])
  const sessions = useMemo(() => (raw ? completedStatsSessions(buildStatSessions(raw, { dayStart: settings.dayStart, stages: settings.learningStages, quality: settings.quality }).sessions, today, Date.now()) : []), [raw, settings.dayStart, settings.learningStages, settings.quality, today])
  const feltSteps = Math.max(2, (raw && fieldByKey(raw.schema, 'understanding')?.scale?.max) || 4)
  const checks = useMemo(() => (raw ? diagnose({ sessions, notes: entries, activeItems: items.filter((i) => !i.archived).map((i) => i.id), today, now: Date.now(), feltSteps }) : []), [raw, sessions, entries, items, today, feltSteps])
  return { checks, sessions, feltSteps, error, ready: raw !== null && loaded, reload: () => void reload() }
}
