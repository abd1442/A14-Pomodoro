// Original visual essays metadata. Copy text lives separately in learnExpansion.ts
// so main process and startup chunks never bundle 138 KB of multi-language prose.
export const EXPANDED_LESSONS = [
  { id: 'chunking', concept: 'compare-concepts', related: ['explain-step'], kind: 'visual', group: 'understand' },
  { id: 'workspace', concept: 'fade-support', related: ['thought-parking'], kind: 'visual', group: 'understand' },
  { id: 'incubation', concept: 'stuck-break', related: ['rest-accessible'], kind: 'visual', group: 'adapt' },
  { id: 'mentalset', concept: 'compare-concepts', related: ['worked-example'], kind: 'visual', group: 'adapt' },
  { id: 'starting', concept: 'return-small', related: ['plan-feasible'], kind: 'visual', group: 'adapt' },
  { id: 'palace', concept: 'cue-ladder', related: ['recall-attempt'], kind: 'visual', group: 'remember' },
  { id: 'sleep', concept: 'spacing-return', related: ['rest-recovery'], kind: 'visual', group: 'remember' },
  { id: 'transfer', concept: 'compare-concepts', related: ['explain-step'], kind: 'visual', group: 'understand' },
  { id: 'exam', concept: 'question-design', related: ['spacing-return', 'error-retry'], kind: 'visual', group: 'practice' },
  { id: 'difficulty', concept: 'fade-support', related: ['worked-example', 'cue-ladder'], kind: 'visual', group: 'practice' },
  { id: 'together', concept: 'explain-step', related: ['feedback-specific', 'evidence-claim'], kind: 'visual', group: 'understand' },
  { id: 'switching', concept: 'one-interruption', related: ['restart-note', 'thought-parking'], kind: 'visual', group: 'adapt' },
  { id: 'sources', concept: 'evidence-claim', related: ['compare-concepts'], kind: 'visual', group: 'notice' },
  { id: 'context', concept: 'spacing-return', related: ['delayed-check', 'recall-attempt'], kind: 'visual', group: 'remember' },
  { id: 'forgetting', concept: 'cue-ladder', related: ['compare-concepts', 'spacing-return'], kind: 'visual', group: 'remember' },
  { id: 'motivation', concept: 'plan-feasible', related: ['return-small', 'choose-target'], kind: 'visual', group: 'adapt' },
  { id: 'targeted', concept: 'error-retry', related: ['feedback-specific', 'delayed-check'], kind: 'visual', group: 'practice' },
  { id: 'pressure', concept: 'plan-feasible', related: ['question-design', 'rest-accessible'], kind: 'visual', group: 'practice' },
  { id: 'methods', concept: 'compare-concepts', related: ['delayed-check', 'explain-step'], kind: 'visual', group: 'notice' }
] as const

export type ExpansionId = typeof EXPANDED_LESSONS[number]['id']
