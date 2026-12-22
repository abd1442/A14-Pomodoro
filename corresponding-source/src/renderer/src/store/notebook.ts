import { create } from 'zustand'
import type { NotebookEntry } from '@core/notebook'

interface NotebookState {
  entries: NotebookEntry[]
  loaded: boolean
  error: string
  /** Read it if a page has not yet, or if something changed meanwhile. */
  open: () => void
  refresh: () => Promise<void>
}

/** Everything written while studying. Loaded the first time a page asks for it, then kept current. */
export const useNotebook = create<NotebookState>((set, get) => ({
  entries: [],
  loaded: false,
  error: '',
  open: () => { if (!get().loaded || stale) void get().refresh() },
  refresh: async () => {
    follow()
    stale = false
    try {
      set({ entries: await window.api.invoke('notes:feed'), loaded: true, error: '' })
    } catch (e) {
      stale = true
      set({ error: e instanceof Error ? e.message : String(e) })
    }
  }
}))

let following = false, stale = true
function follow(): void {
  if (following) return
  following = true
  const refresh = (): void => void useNotebook.getState().refresh()
  window.api.on('notes:changed', refresh)
  window.api.on('study:changed', refresh)
  // Recall and session notes appear once a session's log is saved.
  window.api.on('session:changed', (s) => { if (s.stage === 'idle') refresh(); else stale = true })
}
