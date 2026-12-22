import { useState } from 'react'
import type { LifeosLinkStatus } from '@core/api'
import { formatTime, t } from '../i18n'
import { plainError } from '../store/protection'
import { SettingSwitch } from './SettingSwitch'
import { Button } from './ui'

/** Settings: hand session records to A14 LifeOS, and to nothing else. */
export function LifeosLink({ status, take }: { status: LifeosLinkStatus; take: (status: LifeosLinkStatus) => void }): React.JSX.Element {
  const [code, setCode] = useState(''), [busy, setBusy] = useState(false), [wrong, setWrong] = useState('')
  const run = async (work: () => Promise<void>): Promise<void> => {
    setBusy(true); setWrong('')
    try { await work() } catch (error) { setWrong(plainError(error)) } finally { setBusy(false) }
  }
  const share = (on: boolean): Promise<void> => run(async () => { setCode(''); take(await window.api.invoke('lifeos:share', on)) })
  const connected = status.state === 'synced'
  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-semibold">{t('Share with A14 LifeOS')}</h3>
          <p className="mt-1 max-w-3xl text-muted">{t('LifeOS gets your subjects, session times and ratings, and stays up to date by itself. Your notes, distractions and window titles are not shared, and other apps stay locked out.')}</p>
        </div>
        <SettingSwitch label={t('Share with A14 LifeOS')} checked={!!status.sharing} disabled={busy} onChange={(on) => void share(on)} />
      </div>
      {status.sharing && (
        <div className="flex flex-col gap-3 border-t border-line pt-4">
          <p role="status" className="font-medium">{t(status.state === 'error' ? 'The shared file could not be updated. Trying again.' : connected ? 'LifeOS is connected and up to date' : 'Waiting for LifeOS')}
            {connected && status.lastSyncAt && <span className="font-normal text-muted"> · {formatTime(status.lastSyncAt)}</span>}</p>
          {!connected && <p className="max-w-3xl text-sm text-muted">{t('Only once: copy the code, then paste it in LifeOS under Settings, Connections. If you already did, just open LifeOS.')}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <Button variant={connected ? 'quiet' : 'primary'} disabled={busy} onClick={() => void run(async () => setCode(await window.api.invoke('lifeos:copyCode')))}>{t('Copy the LifeOS code')}</Button>
            {code && <span role="status" className="text-sm text-muted">{t('Copied. It leaves the clipboard after two minutes.')}</span>}
          </div>
          {code && <p dir="ltr" data-link-code className="select-text rounded-lg border border-line bg-surface-2 px-4 py-3 text-center font-mono text-base tracking-wide">{code}</p>}
        </div>
      )}
      {wrong && <p role="alert" className="text-sm text-status-error">{wrong}</p>}
    </div>
  )
}
