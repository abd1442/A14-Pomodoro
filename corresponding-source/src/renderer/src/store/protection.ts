import { create } from 'zustand'
import type { ProtectionStatus } from '@core/dataProtection'

interface ProtectionState { status: ProtectionStatus | null; load: () => Promise<void>; take: (status: ProtectionStatus) => void }
export const useProtection = create<ProtectionState>((set) => ({
  status: null,
  load: async () => set({ status: await window.api.invoke('protection:status') }),
  take: (status) => set({ status })
}))
export const plainError = (error: unknown): string => error instanceof Error ? error.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(error)
