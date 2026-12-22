import type { LegacyLessonId, LessonId } from '@core/learn'
import { learnLesson } from '@core/learn'
import type { AppLanguage } from '@core/localization'
import { expansionText, isExpansion } from '@core/learnExpansion'
import { adviceText } from '@core/adviceText'
import { t } from '../../i18n'

const ideaTitle: Record<LegacyLessonId, string> = { familiarity: 'Familiar ≠ remembered', retrieve: 'Recall, then check', spacing: 'Give ideas another day', explain: 'Connect the steps', examples: 'Support, then independence', feedback: 'Make feedback usable', mix: 'Practice choosing a method', reflect: 'A small plan can change' }
/** A lesson's title, its one move and its longer explanation, whichever file they live in. */
export const lessonTitle = (id: LessonId, language: AppLanguage): string => (isExpansion(id) ? expansionText(id, language).title : t(ideaTitle[id]))
export const lessonAction = (id: LessonId, language: AppLanguage): string => (isExpansion(id) ? expansionText(id, language).action : adviceText(learnLesson(id)!.concept, language).action)
export const lessonDetail = (id: LessonId, language: AppLanguage): string => (isExpansion(id) ? expansionText(id, language).detail : adviceText(learnLesson(id)!.concept, language).detail)
