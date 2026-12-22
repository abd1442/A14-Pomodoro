import { useCallback, useDeferredValue, useEffect, useMemo } from 'react'
import { QUALITY_LABEL, type Quality } from '@core/distractions'
import { blockWrittenText, filterBlocks, filterByQuality, flattenBlocks, rangeFor, type GroupBy, type RangePreset } from '@core/history'
import { categoryAndChildren, categoryTree } from '@core/library'
import { fieldByKey } from '@core/logfields'
import { addDays, weekStartKey } from '@core/studyDay'
import type { Id } from '@core/types'
import { Button, Segmented, inputBase } from '../components/ui'
import { displayField, formatDate, t } from '../i18n'
import { useHistoryList } from '../store/kept'
import { useLibrary } from '../store/library'
import { useLogSchema } from '../store/logSchema'
import { useNotebook } from '../store/notebook'
import { useSettings } from '../store/session'
import { useToday } from '../store/studyDay'
import { useUi, type HistoryViewState } from '../store/ui'
import { MonthView, WeekView } from './history/Calendars'
import { Logbook, nextMonth } from './history/Logbook'
import { Overview } from './history/Overview'
import './history/history.css'

const PRESETS: { value: RangePreset; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'this-week', label: 'This week' },
  { value: 'last-week', label: 'Last week' },
  { value: 'this-month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'last-30', label: '30 days' }
]

/** History: a logbook first, with the same sessions as a week, a month or an overview. */
export function HistoryTab(): React.JSX.Element {
  const { dayStart, weekStartsOn, quality: thresholds } = useSettings((s) => s.settings)
  const schema = useLogSchema((s) => s.schema)
  const { items, categories } = useLibrary()
  const today = useToday()
  const { data: sittings, error, refresh: reload } = useHistoryList()
  const view = useUi((s) => s.historyView), set = useUi((s) => s.setHistoryView)
  const { mode, preset, itemId, categoryId, activityId, quality, groupBy } = view
  // Typing stays ahead of the list, which follows a moment later.
  const query = useDeferredValue(view.query)
  const anchor = view.anchor ?? today

  useEffect(() => { useNotebook.getState().open() }, [])
  // The request to open a day or a session has been read into the view by now.
  useEffect(() => { useUi.getState().clearHistoryDay(); useUi.getState().clearHistorySession() }, [])

  const all = useMemo(() => flattenBlocks(sittings ?? [], dayStart), [sittings, dayStart])
  const categoryOf = useMemo(() => { const m = new Map(items.map((i) => [i.id, i.categoryId])); return (id: Id): Id | undefined => m.get(id) }, [items])
  const range = rangeFor(preset, today, weekStartsOn, view.custom ?? { from: addDays(today, -6), to: today })
  const categoryIds = useMemo(() => (categoryId ? categoryAndChildren(categories, categoryId) : null), [categories, categoryId])
  const entries = useNotebook((s) => s.entries)
  const blockText = useMemo(() => new Map(all.map((b) => [b.id, blockWrittenText(b, schema).toLocaleLowerCase()])), [all, schema])
  const written = useMemo(() => entries.filter((e) => e.sessionId !== null).map((e) => ({ session: e.sessionId, text: `${e.title}\n${e.text}\n${e.answer}`.toLocaleLowerCase() })), [entries])
  /** Search also finds sessions through the notes written in them. */
  const scope = useCallback((ranged: boolean, item: Id | null) => {
    const r = ranged ? { from: range.from, to: range.to } : { from: null, to: null }
    const base = filterBlocks(all, { range: r, itemIds: item ? [item] : null, categoryIds, activityId, query: '' }, schema, categoryOf)
    const q = query.trim().toLocaleLowerCase()
    if (!q) return filterByQuality(base, quality, thresholds)
    const noted = new Set<Id | null>()
    for (const e of written) if (e.text.includes(q)) noted.add(e.session)
    return filterByQuality(base.filter((b) => (blockText.get(b.id) ?? '').includes(q) || noted.has(b.sessionId)), quality, thresholds)
  }, [all, range.from, range.to, categoryIds, activityId, query, schema, categoryOf, quality, thresholds, written, blockText])
  const hasRange = range.from !== null || range.to !== null
  const ranged = useMemo(() => scope(true, itemId), [scope, itemId])
  const unranged = useMemo(() => (hasRange ? scope(false, itemId) : ranged), [hasRange, scope, itemId, ranged])
  const subjects = useMemo(() => (itemId !== null ? scope(true, null) : ranged), [itemId, scope, ranged])
  const activityField = fieldByKey(schema, 'activity')
  const activities = activityField ? displayField(activityField).options.filter((o) => !o.archived) : []
  const calendar = mode === 'week' || mode === 'month'
  const filters = Number(!!categoryId) + Number(!!activityId) + Number(!!quality) + Number(!calendar && preset !== 'all') + Number(calendar && !!itemId)
  const move = (by: number): void => set({ anchor: mode === 'week' ? addDays(anchor, by * 7) : `${nextMonth(anchor.slice(0, 7), by)}-01`, session: null, selectedDay: null })
  const week = weekStartKey(anchor, weekStartsOn)
  const label = mode === 'week' ? `${formatDate(week, { day: 'numeric', month: 'short' })} – ${formatDate(addDays(week, 6), { day: 'numeric', month: 'short', year: 'numeric' })}` : formatDate(`${anchor.slice(0, 7)}-01`, { month: 'long', year: 'numeric' })
  const latest = mode === 'week' ? week >= weekStartKey(today, weekStartsOn) : anchor.slice(0, 7) >= today.slice(0, 7)

  if (sittings !== null && !all.length) return (
    <div className="hs"><header className="hs-head"><h1>{t('History')}</h1></header>
      <div className="hs-none"><svg viewBox="0 0 100 100" width="96" height="96" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M22 16H70L82 28V86H22ZM70 16V28H82M34 16V86M45 38H68M45 50H68M45 62H58" /></svg><h2>{t('A place for your study story')}</h2><p>{t('Your first session will put something here. Start with what you want to study.')}</p><Button variant="primary" onClick={() => useUi.getState().setTab('home')}>{t('Start studying')}</Button></div></div>
  )
  const props = { blocks: unranged, today, anchor, day: view.selectedDay, open: view.session, onOpen: (session: Id | null) => set({ session }), reload }
  return (
    <div className="hs">
      <header className="hs-head">
        <h1>{t('History')}</h1>
        <Segmented<HistoryViewState['mode']> value={mode} onChange={(m) => set({ mode: m })} options={[{ value: 'log', label: 'Logbook' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'overview', label: 'Overview' }]} />
        {calendar && <div className="hs-move"><Button aria-label={t('Earlier')} onClick={() => move(-1)}>‹</Button><b>{label}</b><Button aria-label={t('Later')} disabled={latest} onClick={() => move(1)}>›</Button>{!latest && <Button variant="ghost" onClick={() => set({ anchor: null, session: null, selectedDay: null })}>{t('Today')}</Button>}</div>}
        <span className="flex-1" />
        <input dir="auto" type="search" className="nb-search" aria-label={t('Search history')} placeholder={t('Search sessions and notes…')} value={view.query} onChange={(e) => set({ query: e.target.value })} />
        {mode === 'log' && <select aria-label={t('Group by')} className={inputBase} value={groupBy} onChange={(e) => set({ groupBy: e.target.value as GroupBy })}><option value="day">{t('Group by day')}</option><option value="subject">{t('Group by subject')}</option><option value="category">{t('Group by category')}</option></select>}
        <Button aria-expanded={view.filters} onClick={() => set({ filters: !view.filters })}>{t('Filter')}{filters ? ` · ${filters}` : ''}</Button>
      </header>
      {view.filters && <div className="hs-filters">
        {!calendar && <><Segmented<RangePreset> value={preset === 'custom' || preset === 'day' ? ('' as RangePreset) : preset} onChange={(p) => set({ preset: p })} options={PRESETS} />
          <span><input type="date" aria-label={t('From')} className={inputBase} value={range.from ?? ''} onChange={(e) => set({ preset: 'custom', custom: { from: e.target.value || null, to: range.to } })} />{t('to')}<input type="date" aria-label={t('To')} className={inputBase} value={range.to ?? ''} onChange={(e) => set({ preset: 'custom', custom: { from: range.from, to: e.target.value || null } })} /></span></>}
        {mode !== 'log' && <select aria-label={t('Subject')} className={inputBase} value={itemId ?? ''} onChange={(e) => set({ itemId: e.target.value ? Number(e.target.value) : null })}><option value="">{t('All subjects')}</option>{items.filter((i) => !i.archived).sort((a, b) => a.name.localeCompare(b.name)).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>}
        <select aria-label={t('Category')} className={inputBase} value={categoryId ?? ''} onChange={(e) => set({ categoryId: e.target.value ? Number(e.target.value) : null })}><option value="">{t('All categories')}</option>{categoryTree(categories).map(({ category: c, depth }) => <option key={c.id} value={c.id}>{depth ? `    ${c.name}` : c.name}</option>)}</select>
        <select aria-label={t('Activity')} className={inputBase} value={activityId ?? ''} onChange={(e) => set({ activityId: e.target.value || null })}><option value="">{t('All activities')}</option>{activities.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select>
        <select aria-label={t('Session quality')} className={inputBase} value={quality ?? ''} onChange={(e) => set({ quality: (e.target.value || null) as Quality | null })}><option value="">{t('Any quality')}</option>{(Object.keys(QUALITY_LABEL) as Quality[]).map((q) => <option key={q} value={q}>{t(QUALITY_LABEL[q])}</option>)}</select>
        {filters > 0 && <Button variant="ghost" onClick={() => set({ categoryId: null, activityId: null, quality: null, preset: 'all', custom: null, itemId: null })}>{t('Clear filters')}</Button>}
      </div>}
      {error && <p role="alert" className="px-7 py-3 text-status-error">{error}</p>}
      {sittings === null ? null
        : mode === 'log' ? <Logbook blocks={ranged} unranged={subjects} today={today} by={groupBy} itemId={itemId} onItem={(id) => set({ itemId: id })} open={view.session} onOpen={(session) => set({ session })} reload={reload} query={query} />
        : mode === 'week' ? <WeekView {...props} onDay={(d) => set({ mode: 'month', anchor: d, selectedDay: d, session: null })} />
        : mode === 'month' ? <MonthView {...props} onDay={(selectedDay) => set({ selectedDay })} />
        : <Overview blocks={ranged} unranged={unranged} range={range} today={today} onPick={(d) => set({ mode: 'month', anchor: d, selectedDay: d, session: null })} />}
    </div>
  )
}
