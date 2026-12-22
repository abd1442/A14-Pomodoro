import { lazy, useState, type ComponentType } from 'react'
import { useHistoryList, useStatsRaw } from './store/kept'
import { useNotebook } from './store/notebook'

type Read = () => Promise<unknown>
const waiting: Read[] = []

/** A screen kept out of the first load, then read ahead while the app is at rest, so opening it never waits. */
export function ahead<P extends object>(read: () => Promise<ComponentType<P>>): ComponentType<P> {
  let ready: ComponentType<P> | null = null
  const load = (): Promise<ComponentType<P>> => read().then((c) => (ready = c))
  const Waiting = lazy(() => load().then((c) => ({ default: c }))) as unknown as ComponentType<P>
  waiting.push(load)
  return function Ahead(props: P) {
    // Chosen once: swapping later would throw away what the screen already holds.
    const [Body] = useState<ComponentType<P>>(() => ready ?? Waiting)
    return <Body {...props} />
  }
}

const calm = (): Promise<void> => new Promise((resolve) => requestIdleCallback(() => resolve(), { timeout: 2000 }))

/** Read the missing screens, then the records they show, one at a time and only while nothing else is going on. */
export function readAhead(): () => void {
  let live = true
  void (async () => {
    for (const load of [...waiting, async () => useNotebook.getState().open(), useHistoryList.ahead, useStatsRaw.ahead]) {
      await calm()
      if (!live) return
      await load().catch(() => undefined)
    }
  })()
  return () => { live = false }
}
