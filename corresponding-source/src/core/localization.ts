import { initialCatalogs } from './translationCatalogs'

export const LANGUAGES = [
  { id: 'en', name: 'English', direction: 'ltr' },
  { id: 'ar', name: 'العربية', direction: 'rtl' },
  { id: 'es', name: 'Español', direction: 'ltr' },
  { id: 'fr', name: 'Français', direction: 'ltr' },
  { id: 'zh-Hans', name: '简体中文', direction: 'ltr' },
  { id: 'pt-BR', name: 'Português (Brasil)', direction: 'ltr' },
  { id: 'de', name: 'Deutsch', direction: 'ltr' }
] as const
export type AppLanguage = typeof LANGUAGES[number]['id']
export type NonEnglishLanguage = Exclude<AppLanguage, 'en'>
export const catalogs: Record<NonEnglishLanguage, Record<string, string>> = initialCatalogs
// A symmetric lookup for authoring variants, built lazily per language on first fallback miss.
const normalizedCatalogs = new Map<AppLanguage, Map<string, string>>()
let syncLoader: ((language: NonEnglishLanguage) => Record<string, string> | undefined) | null = null
const attemptedSync = new Set<AppLanguage>()

export function setCatalogLoader(loader: (language: NonEnglishLanguage) => Record<string, string> | undefined): void {
  syncLoader = loader
  attemptedSync.clear()
}

export function registerCatalog(language: NonEnglishLanguage, catalog: Record<string, string>): void {
  catalogs[language] = catalog
  normalizedCatalogs.delete(language)
}

function normalizedFor(language: NonEnglishLanguage): Map<string, string> {
  let map = normalizedCatalogs.get(language)
  if (!map) {
    map = new Map(Object.entries(catalogs[language]).map(([key, value]) => [key.trim().replaceAll('…', '...'), value]))
    normalizedCatalogs.set(language, map)
  }
  return map
}

export function isLanguage(value: unknown): value is AppLanguage {
  return LANGUAGES.some((language) => language.id === value)
}
export function normalizeLanguage(value: unknown): AppLanguage { return isLanguage(value) ? value : 'en' }
/** Translates application copy only. Never pass notes, subject names or saved answers here. */
export function translate(language: AppLanguage, english: string, values?: Record<string, string | number | null | undefined>): string {
  let catalog = language === 'en' ? undefined : catalogs[language]
  if (language !== 'en' && syncLoader && !attemptedSync.has(language) && Object.keys(catalog!).length === 0) {
    attemptedSync.add(language)
    const loaded = syncLoader(language)
    if (loaded) {
      registerCatalog(language, loaded)
      catalog = loaded
    }
  }
  const exact = catalog && Object.hasOwn(catalog, english) ? catalog[english] : undefined
  let message = english
  if (exact !== undefined) {
    message = exact
  } else if (language !== 'en') {
    const trimmed = english.trim()
    const translated = normalizedFor(language).get(trimmed.replaceAll('…', '...'))
    if (translated) {
      message = english === trimmed
        ? translated
        : english.slice(0, english.indexOf(trimmed)) + translated + english.slice(english.indexOf(trimmed) + trimmed.length)
    }
  }
  return values ? message.replace(/\{([A-Za-z][A-Za-z0-9_]*)\}/g, (token, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? isolateValue(language, values[key]) : token) : message
}

function isolateValue(language: AppLanguage, value: string | number | null | undefined): string {
  const text = String(value ?? '')
  // Keep embedded names, file paths and numbers in their own bidi run. This is
  // display-only; the stored value and editable notes are never modified.
  return language === 'ar' && text ? `\u2068${text}\u2069` : text
}
