// Avoid bundling every dictionary into every desktop window. The renderer
// installs each offline dictionary before committing the language change.
export const initialCatalogs = {ar:{}, es:{}, fr:{}, 'zh-Hans':{}, 'pt-BR':{}, de:{}}

type DictionaryLoader = () => Promise<{default: Record<string,string>}>
export const dictionaries: Record<keyof typeof initialCatalogs,DictionaryLoader> = {
  ar: () => import('@core/locales/ar.json'),
  es: () => import('@core/locales/es.json'),
  fr: () => import('@core/locales/fr.json'),
  de: () => import('@core/locales/de.json'),
  'zh-Hans': () => import('@core/locales/zh-Hans.json'),
  'pt-BR': () => import('@core/locales/pt-BR.json')
}
