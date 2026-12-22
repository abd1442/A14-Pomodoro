import { dictionaries, studyCopy } from './initialCatalogs'
import { useSyncExternalStore } from 'react'
import { normalizeLanguage, registerCatalog, translate, type AppLanguage } from '@core/localization'
import { registerStudyCopy } from '@core/studyCopyRegistry'
import { fieldDisplay, groupDisplayName, scaleDisplay } from '@core/localizedFields'
import type { LogField, LogGroup, ScaleConfig } from '@core/logfields'
import { localizedDuration } from '@core/localizedDuration'
import { localizedDate, localizedDateTime, localizedTime, type DateValue } from '@core/localizedDate'
import { localizedCount, localizedEvidenceCount, type CountUnit } from '@core/localizedCount'

let language: AppLanguage = 'en'
const listeners = new Set<() => void>()
const subscribe = (listener: () => void): (() => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export function applyLanguage(value: unknown): void {
  const next = normalizeLanguage(value)
  document.documentElement.lang = next
  document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr'
  if (next === language) return
  language = next
  for (const listener of listeners) listener()
}
/** A language change rerenders the existing tree; it never remounts or clears a draft. */
export function useLanguage(): AppLanguage { return useSyncExternalStore(subscribe, () => language, () => 'en') }
export function t(english: string, values?: Record<string, string | number | null | undefined>): string { return translate(language, english, values) }
export const currentLanguage = (): AppLanguage => language
export const formatDate = (value:DateValue, options?:Intl.DateTimeFormatOptions):string => localizedDate(value,language,options)
export const formatTime = (value:DateValue, options?:Intl.DateTimeFormatOptions):string => localizedTime(value,language,options)
export const formatDateTime = (value:DateValue):string => localizedDateTime(value,language)
export const count = (value:number, unit:CountUnit):string => localizedCount(value,unit,language)
export const countEvidence = (value:number, unit:string):string => localizedEvidenceCount(value,unit,language)
export const formatDuration = (seconds:number):string => localizedDuration(seconds,language)
export const displayField = (field: LogField): LogField => fieldDisplay(language, field)
export const displayGroup = (group: LogGroup): string => groupDisplayName(language, group)
export const displayScale = (scale: ScaleConfig): ScaleConfig => scaleDisplay(language, scale)
// The existing settings event synchronizes every app and floating window.
let requested: AppLanguage | undefined
let loading = Promise.resolve()
function requestLanguage(value: unknown): Promise<void> {
  const next = normalizeLanguage(value)
  if (requested === next) return loading
  requested = next
  if (next === 'en' || next === language) {
    applyLanguage(next)
    return loading = Promise.resolve()
  }
  loading = Promise.all([
    dictionaries[next](),
    studyCopy[next]().catch(() => null)
  ]).then(([module, copyModule]) => {
    if (requested !== next) return
    registerCatalog(next,module.default)
    if (copyModule) registerStudyCopy(next, copyModule.default)
    applyLanguage(next)
  }).catch(error => {
    if (requested !== next) return
    console.error('Could not load offline language',error)
    requested = undefined
    applyLanguage('en')
  })
  return loading
}

import type { AppSettings } from '@core/settings'

let initialSettings: Promise<AppSettings | null> | null = null

export function fetchInitialSettings(): Promise<AppSettings | null> {
  return (initialSettings ??= window.api.invoke('settings:getAll').catch(() => null))
}

export async function initializeLanguage(): Promise<void> {
  window.api.on('settings:changed', settings => { void requestLanguage(settings.language) })
  const settings = await fetchInitialSettings()
  if (!requested) await requestLanguage(settings?.language)
  // A settings event may supersede the original request while it loads.
  while (true) {
    const current = loading
    await current
    if (current === loading) return
  }
}
