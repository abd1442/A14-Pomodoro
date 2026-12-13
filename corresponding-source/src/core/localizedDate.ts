import type { AppLanguage } from './localization'

const DEFAULT_DATE: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }
const DEFAULT_TIME: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' }
const DEFAULT_DATETIME: Intl.DateTimeFormatOptions = { ...DEFAULT_DATE, hour: '2-digit', minute: '2-digit' }
const stringCache = new Map<string, Intl.DateTimeFormat>()
const refCache = new WeakMap<Intl.DateTimeFormatOptions, Map<string, Intl.DateTimeFormat>>()
export type DateValue = string | number | Date | null | undefined

function getFormatter(language: AppLanguage, options: Intl.DateTimeFormatOptions, calendarDay: boolean): Intl.DateTimeFormat {
  let byLang = refCache.get(options)
  const tag = calendarDay ? language + '|1' : language
  if (byLang) {
    const hit = byLang.get(tag)
    if (hit) return hit
  }
  const opts = calendarDay ? { ...options, calendar: 'gregory', timeZone: 'UTC' } : { ...options, calendar: 'gregory' }
  const key = language + JSON.stringify(opts)
  let formatter = stringCache.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(language, opts)
    stringCache.set(key, formatter)
  }
  if (!byLang) refCache.set(options, (byLang = new Map()))
  byLang.set(tag, formatter)
  return formatter
}

/** Display only. Calendar keys are Gregorian dates, not UTC instants; timestamps
 * remain in the computer's local timezone. Stored keys and export IDs stay ISO. */
export function localizedDate(value: DateValue, language: AppLanguage, options: Intl.DateTimeFormatOptions = DEFAULT_DATE): string {
  if (value === null || value === undefined || value === '') return '—'
  let date: Date
  let calendarDay = false
  if (typeof value === 'string' && value.length === 10 && value.charCodeAt(4) === 45 && value.charCodeAt(7) === 45) {
    const year = Number(value.slice(0, 4))
    const month = Number(value.slice(5, 7))
    const day = Number(value.slice(8, 10))
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1 || day > 31) return '—'
    date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0, 0))
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return '—'
    calendarDay = true
  } else {
    date = value instanceof Date ? value : new Date(value)
  }
  if (!Number.isFinite(date.getTime())) return '—'
  return getFormatter(language, options, calendarDay).format(date)
}

export function localizedTime(value: DateValue, language: AppLanguage, options: Intl.DateTimeFormatOptions = DEFAULT_TIME): string {
  return localizedDate(value, language, options)
}

export function localizedDateTime(value: DateValue, language: AppLanguage): string {
  return localizedDate(value, language, DEFAULT_DATETIME)
}
