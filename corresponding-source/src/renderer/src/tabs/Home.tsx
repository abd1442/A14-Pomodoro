import { t as uiText, formatTime, count } from '../i18n'
import { lazy, Suspense, useMemo, useState } from 'react'
import { HeatMap } from '../components/HeatMap'
import { DayCheckinCard, useDay } from '../components/DayCheckin'
import { ItemPicker } from '../components/ItemPicker'
import { SetupCard } from '../components/SetupCard'
import { useGoalDraft } from '../components/TimerControls'
import { useLibrary } from '../store/library'
import { Button } from '../components/ui'
import { useBlocks } from '../store/blocks'
import { useNextBlockPlan } from '../store/plan'
import { sessionCommand, useSession, useSettings } from '../store/session'
import { useToday } from '../store/studyDay'
import { useLocalCalendarDay } from '../hooks/useLocalCalendarDay'
import { showTodayCheck } from '@core/homePreferences'
import type { PickerItem } from '@core/types'
import './home.css'

const DailyStudyGoal = lazy(() => import('../components/DailyStudyGoal').then(m=>({default:m.DailyStudyGoal})))

/**
 * A single launch plan across window sizes, followed by optional daily tools.
 */
export function HomeTab(): React.JSX.Element {
  const plan = useNextBlockPlan()
  const sitting = useSession((s) => s.state.sitting)
  const [goal, setGoal] = useGoalDraft()
  const today = useToday()
  const calendarDay = useLocalCalendarDay()
  const settings = useSettings(s=>s.settings)
  const { answers: checkin, reload: reloadCheckin } = useDay(today)
  const checkVisible = showTodayCheck(settings.showTodayCheck,settings.todayCheckSkippedDate,calendarDay)
    && !(checkin?.day === today && checkin.done)
  const libraryReady = useLibrary(s=>s.loaded)
  const allItems = useLibrary(s=>s.items)
  const subjects = useMemo(() => allItems.filter(i=>!i.archived), [allItems])
  const [orderedSubjects,setOrderedSubjects]=useState<PickerItem[]>([])
  const start = async (itemId = plan.subject?.id): Promise<void> => {
    if (!itemId) return
    await sessionCommand(() =>
      window.api.invoke('preparation:begin', { itemId, timerMode: plan.mode, targetSeconds: plan.targetSeconds, goal: goal.trim() || null })
    )
  }

  const tools = subjects.length > 0
  const notices = (sitting || (tools && checkVisible)) && <div className="home-notices">{sitting && (
    <div className="home-sitting">
      <span className="size-2 shrink-0 rounded-full bg-rest" />
      <span className="min-w-0 flex-1">{uiText("Sitting in progress since ")}{formatTime(new Date(sitting.startedAt), { hour: '2-digit', minute: '2-digit' })} ·{' '}
        {count(sitting.blockCount,'session')}{uiText(". Start continues it.")}</span>
      <Button variant="ghost" size="sm" onClick={() => sessionCommand(() => window.api.invoke('session:endSitting'))}>{uiText("End sitting")}</Button>
    </div>
  )}
  {tools && checkVisible && <div className="home-checkin" data-today-check><p className="text-sm text-muted">{uiText("Optional daily check-in")}</p><DayCheckinCard answers={checkin} reload={reloadCheckin}/></div>}
  </div>

  return (
    <div className="home-root">
      <div className="study-desk" data-tools={tools || undefined}>
        <div className="home-col home-col-start">
          <SetupCard plan={plan} goal={goal} setGoal={setGoal}
            subjects={orderedSubjects.length ? orderedSubjects : subjects}
            onStart={()=>void start()} startLabel={sitting?'Start next session':'Start'}/>
          {tools && <div className="home-goal"><Suspense fallback={null}><DailyStudyGoal/></Suspense></div>}
        </div>
        <div className="home-col home-col-main">
          {notices}
          <section className="home-subjects">
            {subjects.length ? <h2>{uiText("Subjects")}</h2> :
              <><h2>{uiText("Add your first subject")}</h2>
              <p className="text-muted">{uiText("A course, book, skill or anything you want to learn.")}</p></>}
            <ItemPicker firstStart={libraryReady && !subjects.length && settings.starterGuideCompleted}
              homeOrdering onOrder={setOrderedSubjects} layout="tiles"
              selectedId={plan.subject?.id ?? null} onSelect={i=>plan.setSubject(i.id)}
              onConfirm={id=>void start(id)}/>
          </section>
          {tools && <section className="home-activity" aria-label={uiText("Activity")}><h2>{uiText("Activity")}</h2><div className="home-bottom"><YearCard/></div></section>}
        </div>
      </div>
    </div>
  )
}

function YearCard(): React.JSX.Element {
  const blocks = useBlocks((s) => s.blocks)
  return <HeatMap blocks={blocks} minimal fillWidth />
}
