import { t as uiText } from '../i18n'

const SECTION_GUIDES: Record<string, { steps: string[]; text: string }> = {
  overview: { steps:['Recorded sessions','Totals & averages','Activity over time'], text:'Focused time excludes distracted time. Averages use the sessions in your selected date range. The heatmap shows how study is spread across days.' },
  subjects: { steps:['Subject sessions','Time & progress','Compare subjects'], text:'Progress keeps each subject’s recorded units. Hours and progress measure different things; a subject with more study time is not automatically learned better.' },
  factors: { steps:['Recorded conditions','Session outcomes','Compare & check signal'], text:'The charts compare conditions you logged, such as sleep or energy, with outcomes. Read the sample counts and signal dots before treating a gap as a useful pattern.' },
  setup: { steps:['Place, sound & setup','Grouped sessions','Compare outcomes'], text:'This section compares recorded setup choices. A promising setup is a pattern in your sessions, not a guarantee for the next session.' },
  time: { steps:['Session start times','Time groups','Average outcomes'], text:'Time groups describe when recorded sessions began. A strong-looking time slot with few sessions may be less reliable than a modest gap supported by more sessions.' },
  rhythm: { steps:['Study dates & sessions','Consistency & continuity','Patterns over weeks'], text:'This section describes repeated study and continuity. Blank days mean no recorded study; they do not establish why you missed a day.' },
  distractions: { steps:['Recorded distractions','Reasons & durations','Patterns to investigate'], text:'Marked distractions, detected app/site activity and no-input time are different records. Detection helps you review time; it cannot know your intent.' },
  rest: { steps:['Recorded rest','Following study','Compare outcomes'], text:'These charts compare rest patterns with later recorded study. They describe associations; longer rest can coincide with fatigue or longer preceding study.' },
  methods: { steps:['Logged activities','Session outcomes','Compare methods'], text:'Activities describe what you did. They may be used for different subjects or material, so inspect context and sample counts before changing your method.' },
  stage: { steps:['Tracked + prior hours','Subject learning stage','Compare outcomes'], text:'Stages group subjects by accumulated study hours, including hours you entered from before A14 Pomodoro. They are time milestones, not a test of mastery.' },
  modes: { steps:['Flow, Fixed or Adaptive','Recorded sessions','Compare outcomes'], text:'Timer modes may be chosen for different kinds of work. Adaptive uses qualifying sessions from the same subject and falls back to your default until enough exist.' },
  report: { steps:['Report month','Recorded findings','Review & export'], text:'The report summarizes its selected month. Check that month and any report options before exporting; a report is a snapshot of the available records.' }
}

export function StatsSectionExplainer({ id }: { id: string }): React.JSX.Element | null {
  const guide = SECTION_GUIDES[id]
  if (!guide) return null
  return <details className="stats-section-help"><summary className="cursor-pointer text-sm text-focus">{uiText("How this section works")}</summary><div className="tf-fade-in mt-4"><div className="grid gap-3 sm:grid-cols-3">{guide.steps.map((step,i)=><div key={step} className="flex items-center gap-3 rounded-lg bg-surface-2/50 p-3"><span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-focus/10 font-timer text-focus">{i+1}</span><span className="text-sm font-medium">{uiText(step)}</span></div>)}</div><p className="mt-4 text-sm leading-relaxed text-muted">{uiText(guide.text)}</p></div></details>
}
