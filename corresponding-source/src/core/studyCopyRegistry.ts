import type { AppLanguage } from './localization'

export interface StudyCopyBundle {
  learnExpansion: Record<string, unknown>
  learn: Record<string, unknown>
  strategyVisual: Record<string, unknown>
  advice: Record<string, unknown>
  adviceBrief: Record<string, unknown>
}

const bundles = new Map<AppLanguage, StudyCopyBundle>()

/** Register one non-English language's Learn and Advice text once loaded on demand. */
export function registerStudyCopy(language: AppLanguage, bundle: StudyCopyBundle): void {
  bundles.set(language, bundle)
}

export function registeredStudyCopy<K extends keyof StudyCopyBundle>(language: AppLanguage, key: K): Record<string, unknown> | undefined {
  return bundles.get(language)?.[key]
}
