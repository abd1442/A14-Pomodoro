import { create } from 'zustand'
import type { DeskStatus } from '@core/deskCheck'

/** What Desk Check is doing now, owned by the main process. */
export const useDesk = create<{ status: DeskStatus }>(() => ({
  status: { watch: 'off', reason: null, now: null, since: null, cameras: [], testing: false }
}))

window.api.on('desk:changed', (status) => useDesk.setState({ status }))
void window.api.invoke('desk:status').then((status) => useDesk.setState({ status }))
