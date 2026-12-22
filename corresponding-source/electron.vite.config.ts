import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const core = { '@core': resolve('src/core') }
const mainLocales = ['ar', 'es', 'fr', 'zh-Hans', 'pt-BR', 'de'] as const

const studyCopyFiles = {
  learnExpansion: resolve('src/core/learnExpansionCopy.json'),
  learn: resolve('src/core/learnCopy.json'),
  strategyVisual: resolve('src/core/strategyVisualCopy.json'),
  advice: resolve('src/core/adviceCopy.json'),
  adviceBrief: resolve('src/core/adviceBriefCopy.json')
} as const

/** Keep only English in the main Learn/Advice chunks and split the other six languages into on-demand chunks. */
function studyCopyByLanguage(): Plugin {
  const byPath = new Map(Object.values(studyCopyFiles).map((p) => [p.replace(/\\/g, '/'), p]))
  const pickLang = (file: string, lang: string): Record<string, unknown> => {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, unknown>>
    const out: Record<string, unknown> = {}
    for (const [id, entry] of Object.entries(raw)) out[id] = entry[lang]
    return out
  }
  return {
    name: 'study-copy-by-language',
    enforce: 'pre',
    resolveId(id) {
      if (id.startsWith('virtual:study-copy/')) return '\0' + id
      return null
    },
    load(id) {
      if (id.startsWith('\0virtual:study-copy/')) {
        const lang = id.slice('\0virtual:study-copy/'.length)
        const bundle = {
          learnExpansion: pickLang(studyCopyFiles.learnExpansion, lang),
          learn: pickLang(studyCopyFiles.learn, lang),
          strategyVisual: pickLang(studyCopyFiles.strategyVisual, lang),
          advice: pickLang(studyCopyFiles.advice, lang),
          adviceBrief: pickLang(studyCopyFiles.adviceBrief, lang)
        }
        return `export default ${JSON.stringify(bundle)}`
      }
      const norm = id.split('?')[0].replace(/\\/g, '/')
      const match = byPath.get(norm)
      if (!match) return null
      const raw = JSON.parse(readFileSync(match, 'utf8')) as Record<string, Record<string, unknown>>
      const enOnly: Record<string, { en: unknown }> = {}
      for (const [key, entry] of Object.entries(raw)) enOnly[key] = { en: entry.en }
      // Still JSON: Vite's own JSON step turns it into a module.
      return JSON.stringify(enOnly)
    }
  }
}

/** The vision runtime comes from its package, served and shipped beside the models in public/vision. */
function visionRuntime(): Plugin {
  const names = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']
  const read = (name: string): Buffer => readFileSync(resolve('node_modules/@mediapipe/tasks-vision/wasm', name))
  return {
    name: 'vision-runtime',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = names.find((n) => req.url?.split('?')[0] === `/vision/${n}`)
        if (!name) return next()
        res.setHeader('Content-Type', name.endsWith('.wasm') ? 'application/wasm' : 'text/javascript')
        res.end(read(name))
      })
    },
    generateBundle() {
      for (const name of names) this.emitFile({ type: 'asset', fileName: `vision/${name}`, source: read(name) })
    }
  }
}

export default defineConfig({
  main: {
    build: { minify: true },
    define: { __FOCUSRECALL_QA__: JSON.stringify(process.env.FOCUSRECALL_QA_BUILD === '1') },
    plugins: [{
      name: 'build-profile',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'build-profile.json', source: JSON.stringify({ profile: process.env.FOCUSRECALL_QA_BUILD === '1' ? 'qa' : 'production' }) })
        for (const lang of mainLocales) {
          const parsed = JSON.parse(readFileSync(resolve('src/core/locales', `${lang}.json`), 'utf8'))
          this.emitFile({ type: 'asset', fileName: `locales/${lang}.json`, source: JSON.stringify(parsed) })
        }
      }
    }],
    resolve: {
      alias: {
        ...core,
        './translationCatalogs': resolve('src/main/lazyCatalogs.ts')
      }
    }
  },
  preload: {
    build: { minify: true },
    resolve: { alias: core }
  },
  renderer: {
    build: { minify: true, rollupOptions: { input: { index: resolve('src/renderer/index.html'), camera: resolve('src/renderer/camera.html'), lock: resolve('src/renderer/lock.html') } } },
    resolve: {
      alias: {
        ...core,
        '@renderer': resolve('src/renderer/src'),
        './translationCatalogs': resolve('src/renderer/src/initialCatalogs.ts')
      }
    },
    plugins: [react(), tailwindcss(), visionRuntime(), studyCopyByLanguage()],
    worker: { plugins: () => [studyCopyByLanguage()] }
  }
})
