import type { Check, CheckId, CheckOf } from '@core/diagnosis'
import type { LabId, LessonId } from '@core/learn'
import { t } from '../../i18n'

interface CheckCopy {
  /** What was found, when it is worth changing and when it is fine. */
  act: string
  steady: string
  chart: string
  why: string
  now: string
  next: string
  week: string
  lesson: LessonId
  lab?: LabId
}
export const CHECK_COPY: Record<CheckId, CheckCopy> = {
  norecall: { act: 'Your sessions end without recall', steady: 'You recall after most sessions', chart: 'Your sessions, four weeks', lesson: 'retrieve',
    why: 'With the page open, the page does the work. Pulling it out yourself is what makes it easier to find next time.',
    now: 'Write what you remember from your last session, then compare.', next: 'Stop two minutes early. Close everything and write three lines from memory.', week: 'Recall the same subject again on a different day.' },
  fading: { act: 'Some subjects are slipping away', steady: 'You return to your subjects in time', chart: 'When you studied each subject', lesson: 'spacing',
    why: 'Memory drops quickly at first. Each return lifts it and makes the next drop slower.',
    now: 'Try to recall the one that has waited longest.', next: 'Start with ten minutes on the subject that has waited longest.', week: 'Give each subject two short returns instead of one long day.' },
  drift: { act: 'Breaks are cutting your focus up', steady: 'Your focus holds well', chart: 'Where in a session you break off', lesson: 'switching', lab: 'switch',
    why: 'A break costs more than its own minutes. You also pay to find your place again.',
    now: 'Feel the cost yourself in one minute.', next: 'When something pulls you away, write it down and stay until the timer ends.', week: 'Remove the one thing that takes most of your lost time.' },
  illusion: { act: 'It feels clear, but less comes back', steady: 'What feels clear also comes back', chart: 'How clear it felt, and what came back', lesson: 'familiarity', lab: 'sure',
    why: 'Reading again makes a page feel known. Only an attempt from memory shows what you can really use.',
    now: 'Guess how much will come back, then test the guess.', next: 'Before you rate a session, answer one question with the page closed.', week: 'Turn the parts that did not come back into questions.' },
  bunched: { act: 'One subject sits mostly on one day', steady: 'Your study is spread over days', chart: 'Time on this subject, four weeks', lesson: 'forgetting',
    why: 'The same hours hold longer when they are spread out. One long day feels productive and fades sooner.',
    now: 'Recall what is left from that day.', next: 'Split the next long day into two shorter ones.', week: 'Leave at least one day between two visits to this subject.' },
  target: { act: 'You plan longer than you study', steady: 'You reach the length you plan', chart: 'Planned and studied minutes', lesson: 'reflect',
    why: 'A length you can finish gives you an ending, and the ending is where you recall. Move the line to see what fits you.',
    now: 'Set a length that most of your sessions reach.', next: 'Name one small result to reach before the timer ends.', week: 'Add five minutes only after a week of finished sessions.' },
  tired: { act: 'Your later sessions lose more time', steady: 'You stay steady through the day', chart: 'Time lost, by session of the day', lesson: 'incubation',
    why: 'Attention runs down across a day. A real rest brings part of it back. Add rests to see the difference.',
    now: 'Look at your last long day.', next: 'Take a rest away from the screen before the third session.', week: 'Put the hardest subject first in the day.' },
  review: { act: 'Your notes are waiting for you', steady: 'You keep up with your notes', chart: 'Your questions and key points by wait', lesson: 'targeted', lab: 'chunk',
    why: 'A card you know moves up and waits longer. A card you miss comes back soon. Your time goes where it is needed.',
    now: 'Review the cards that are due.', next: 'Write one question for each session while the timer runs.', week: 'Clear the due cards on three different days.' },
  stuck: { act: 'You keep getting stuck in one place', steady: 'You rarely stay stuck', chart: 'Where you marked that you were stuck', lesson: 'examples',
    why: 'Go from a full solution to a half one, then to only the start, then alone. Each step removes a little help.',
    now: 'Turn what stopped you into a question to answer.', next: 'Study one solved example first, then cover it and redo it.', week: 'Ask someone about the point that stopped you most.' }
}

const HEAD: { [K in CheckId]: (c: CheckOf<K>, name: (id: number) => string) => string } = {
  norecall: (c) => t('You wrote something from memory after {done} of {count} sessions.', { done: c.done, count: c.sessions.length }),
  fading: (c, name) => (c.rows[0]?.late ? t('{subject} has waited {days} days. Its usual gap is {usual}.', { subject: name(c.rows[0].itemId), days: c.rows[0].since, usual: c.rows[0].usual }) : t('Longest wait right now, in days: {days}', { days: c.rows[0]?.since ?? 0 })),
  drift: (c) => (c.fadeAt !== null ? t('{rate} breaks an hour, and more of them after minute {minute}.', { rate: c.perHour.toFixed(1), minute: c.fadeAt }) : t('{rate} breaks an hour. They take {share}% of your study time.', { rate: c.perHour.toFixed(1), share: Math.round(c.lostShare) })),
  illusion: (c) => (c.gap > 0 ? t('Your feeling of understanding is {gap} points above what you recalled.', { gap: Math.round(c.gap) }) : t('You recalled at least as much as you felt you understood.')),
  bunched: (c, name) => t('{share}% of your time on {subject} was on a single day.', { share: Math.round(c.share * 100), subject: c.itemId === null ? '' : name(c.itemId) }),
  target: (c) => t('You plan {planned} minutes and usually study {typical}.', { planned: Math.round(c.planned), typical: Math.round(c.typical) }),
  tired: (c) => { const p = c.places.find((x) => x.place === c.from) ?? c.places[c.places.length - 1]; return t('Session {place} of the day loses {lost}% of its time. The first loses {first}%.', { place: p?.place ?? 1, lost: Math.round(p?.lost ?? 0), first: Math.round(c.places[0]?.lost ?? 0) }) },
  review: (c) => (c.due ? t('Cards due now: {due}', { due: c.due }) : c.boxes.some(Boolean) ? t('Nothing is due right now.') : t('You have {count} notes and no questions to test yourself with.', { count: c.plain })),
  stuck: (c, name) => (c.rows[0] ? t('{count} times on {subject} in four weeks.', { count: c.rows[0].count, subject: name(c.rows[0].itemId) }) : t('No stuck marks in four weeks.'))
}
const NEED: Record<CheckId, string> = {
  norecall: 'Sessions still needed: {count}', fading: 'Needs a subject studied on two days.', drift: 'Sessions still needed: {count}',
  illusion: 'Rate understanding and recall. Sessions still needed: {count}', bunched: 'Needs more time on one subject.', target: 'Sessions still needed: {count}',
  tired: 'Later sessions still needed: {count}', review: 'Notes still needed: {count}', stuck: 'Sessions still needed: {count}'
}

/** The finding in one sentence, with the person's own numbers in it. */
export const checkSentence = (c: Check, name: (id: number) => string): string =>
  c.state === 'wait' ? t(NEED[c.id], { count: c.need }) : (HEAD[c.id] as (c: Check, name: (id: number) => string) => string)(c, name)
/** Without enough records nothing is claimed, only what will be looked at. */
export const checkTitle = (c: Check): string => t(c.state === 'act' ? CHECK_COPY[c.id].act : c.state === 'wait' ? (c.id === 'norecall' ? 'Recall after your sessions' : CHECK_COPY[c.id].chart) : CHECK_COPY[c.id].steady)
export const checkForLesson = (id: LessonId): CheckId | undefined => (Object.keys(CHECK_COPY) as CheckId[]).find((k) => CHECK_COPY[k].lesson === id)
