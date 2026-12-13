import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const core = { '@core': resolve('src/core') }
const mainLocales = ['ar', 'es', 'fr', 'zh-Hans', 'pt-BR', 'de'] as const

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
    build: { minify: true },
    resolve: {
      alias: {
        ...core,
        '@renderer': resolve('src/renderer/src'),
        './translationCatalogs': resolve('src/renderer/src/initialCatalogs.ts')
      }
    },
    plugins: [react(), tailwindcss()]
  }
})
