import { create } from 'zustand'
import type { Id } from '@core/types'
import type { DayRange, GroupBy, RangePreset } from '@core/history'
import type { Quality } from '@core/distractions'
import type { NotebookGroup } from '@core/notebook'

export type Tab = 'home' | 'notes' | 'learn' | 'history' | 'stats' | 'library' | 'settings'

export type CategoryView = 'subjects' | 'notes' | 'review' | 'stats'
export type SubjectView = 'notes' | 'sessions' | 'review' | 'stats'

/** Transient browsing context; retained across tabs, never written to the study database. */
export interface HistoryViewState {
  mode: 'log' | 'week' | 'month' | 'overview'
  /** The filter row is showing. */
  filters: boolean
  /** The session whose details are open. */
  session: Id | null
  /** The day the week or month in view contains; null follows today. */
  anchor: string | null
  quality: Quality | null
  preset: RangePreset
  custom: DayRange | null
  itemId: Id | null
  categoryId: Id | null
  activityId: string | null
  query: string
  groupBy: GroupBy
  selectedDay: string | null
}
export const initialHistoryView = (): HistoryViewState => ({mode:'log',filters:false,session:null,anchor:null,quality:null,preset:'all',custom:null,itemId:null,categoryId:null,activityId:null,query:'',groupBy:'day',selectedDay:null})

export type LibraryRoute =
  | { kind: 'root' }
  | { kind: 'category'; id: Id; view: CategoryView }
  | { kind: 'subject'; id: Id; view: SubjectView }

/** What the Notes page shows. */
export interface NotesViewState { group: NotebookGroup; itemId: Id | null; query: string; selected: string | null; reviewing: boolean }

interface UiState {
  /** Counts requests to open a page at one place, so a page kept in memory starts there afresh. */
  jumps: Partial<Record<Tab, number>>
  notesView: NotesViewState
  setNotesView: (patch: Partial<NotesViewState>) => void
  openNotes: (patch?: Partial<NotesViewState>) => void
  /** Widths the user dragged, by divider. */
  panes: Record<string, number>
  setPane: (id: string, width: number) => void
  historyView: HistoryViewState
  setHistoryView: (patch: Partial<HistoryViewState>) => void
  settingsPage: 'general'|'log'|'appearance'|'about'
  tab: Tab
  library: LibraryRoute
  /** The between-blocks screen is showing (a sitting is open and the user has not exited to Home). */
  between: boolean
  setTab: (tab: Tab) => void
  openLibrary: (route: LibraryRoute) => void
  openSubject: (id: Id, view?: SubjectView) => void
  showBetween: () => void
  exitToHome: () => void
  /** A day picked on a heat map, for History to open. */
  historyDay: string | null
  openHistoryDay: (day: string) => void
  clearHistoryDay: () => void
  historySessionId: Id | null
  openHistorySession: (id: Id) => void
  clearHistorySession: () => void
}

const jump = (s: UiState, tab: Tab): UiState['jumps'] => ({ ...s.jumps, [tab]: (s.jumps[tab] ?? 0) + 1 })

export const useUi = create<UiState>((set) => ({
  jumps:{},
  notesView:{group:'all',itemId:null,query:'',selected:null,reviewing:false},
  setNotesView:patch=>set(s=>({notesView:{...s.notesView,...patch}})),
  openNotes:patch=>set(s=>({jumps:jump(s,'notes'),tab:'notes',between:false,notesView:{group:'all',itemId:null,query:'',selected:null,reviewing:false,...patch}})),
  panes:{},
  setPane:(id,width)=>set(s=>({panes:{...s.panes,[id]:width}})),
  historyView:initialHistoryView(),
  setHistoryView:patch=>set(s=>({historyView:{...s.historyView,...patch}})),
  settingsPage:'general',
  tab: 'home',
  library: { kind: 'root' },
  between: false,
  setTab: (tab) => set({ tab, between: false }),
  openLibrary: (library) => set({ tab: 'library', library, between: false }),
  openSubject: (id, view = 'notes') => set({ tab: 'library', library: { kind: 'subject', id, view }, between: false }),
  showBetween: () => set({ between: true }),
  exitToHome: () => set({ between: false, tab: 'home' }),
  historyDay: null,
  openHistoryDay: (day) => set(s=>({ jumps: jump(s, 'history'), tab: 'history', between: false, historyDay: day, historySessionId:null,historyView:{...s.historyView,mode:'month',anchor:day,preset:'all',selectedDay:day,session:null,itemId:null,categoryId:null,activityId:null,quality:null,query:''} })),
  clearHistoryDay: () => set({ historyDay: null }),
  historySessionId:null,
  openHistorySession:(id)=>set(s=>({jumps:jump(s,'history'),tab:'history',between:false,historyDay:null,historySessionId:id,historyView:{...s.historyView,mode:'log',session:id,preset:'all',selectedDay:null,itemId:null,categoryId:null,activityId:null,quality:null,query:'',groupBy:'day'}})),
  clearHistorySession:()=>set({historySessionId:null})
}))
