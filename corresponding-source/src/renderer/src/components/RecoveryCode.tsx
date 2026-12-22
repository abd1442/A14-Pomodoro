import { useState } from 'react'
import { t } from '../i18n'
import { plainError, useProtection } from '../store/protection'
import { Button, inputBase } from './ui'

/** Show, save and confirm the recovery code. With a password on, it is asked for again first. */
export function RecoveryCode({ onKept }: { onKept?: () => void }): React.JSX.Element {
  const status = useProtection((p) => p.status), take = useProtection((p) => p.take)
  const [password, setPassword] = useState(''), [code, setCode] = useState(''), [note, setNote] = useState(''), [failed, setFailed] = useState(false)
  const needsPassword = !!status?.password
  const run = async (work: () => Promise<void>): Promise<void> => {
    setNote(''); setFailed(false)
    try { await work() } catch (error) { setFailed(true); setNote(plainError(error)) }
  }
  const secret = needsPassword ? password : null
  const kept = async (): Promise<void> => { take(await window.api.invoke('protection:codeKept')); onKept?.() }
  return (
    <div className="flex flex-col gap-3">
      {needsPassword && !code && (
        <label className="flex max-w-sm flex-col gap-1.5 text-sm text-muted">{t('Password')}
          <input type="password" className={`${inputBase} text-ink`} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
      )}
      {code && <p dir="ltr" data-recovery-code className="select-text rounded-lg border border-line bg-surface-2 px-4 py-3 text-center font-mono text-base tracking-wide">{code}</p>}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={needsPassword && !password} onClick={() => void run(async () => {
          const path = await window.api.invoke('protection:saveCode', secret)
          if (!path) return
          await useProtection.getState().load()
          setNote(t('Saved. Move it off this PC, for example to paper or a password manager.'))
          onKept?.()
        })}>{t('Save the code to a file')}</Button>
        {code
          ? <Button onClick={() => void run(kept)}>{t('I wrote it down')}</Button>
          : <Button disabled={needsPassword && !password} onClick={() => void run(async () => setCode(await window.api.invoke('protection:code', secret)))}>{t('Show the code')}</Button>}
      </div>
      {note && <p role={failed ? 'alert' : 'status'} className={`text-sm ${failed ? 'text-status-error' : 'text-muted'}`}>{note}</p>}
    </div>
  )
}
