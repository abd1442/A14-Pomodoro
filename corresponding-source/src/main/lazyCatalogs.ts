import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { NonEnglishLanguage } from '@core/localization'

// Main process loads non-English catalogs on demand from out/main/locales/<lang>.json
// instead of bundling all 6 dictionaries (~1.7 MB) into the startup entry script.
export const initialCatalogs = { ar: {}, es: {}, fr: {}, 'zh-Hans': {}, 'pt-BR': {}, de: {} }

export function loadMainCatalog(language: NonEnglishLanguage): Record<string, string> | undefined {
  try {
    return JSON.parse(readFileSync(join(__dirname, 'locales', `${language}.json`), 'utf8')) as Record<string, string>
  } catch {
    // Keep English fallback if the locale JSON has not been emitted (e.g. direct unit runs).
    return undefined
  }
}
