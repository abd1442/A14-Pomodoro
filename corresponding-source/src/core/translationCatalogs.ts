import ar from './locales/ar.json'
import es from './locales/es.json'
import fr from './locales/fr.json'
import zh from './locales/zh-Hans.json'
import pt from './locales/pt-BR.json'
import de from './locales/de.json'

// Node and tests can use every language synchronously.
export const initialCatalogs = { ar, es, fr, 'zh-Hans': zh, 'pt-BR': pt, de }
