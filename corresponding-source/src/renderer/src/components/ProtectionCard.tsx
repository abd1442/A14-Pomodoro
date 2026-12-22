import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { plainError, useProtection } from '../store/protection'
import { RecoveryCode } from './RecoveryCode'
import { Button, inputBase } from './ui'

type Open = 'code' | 'set' | 'change' | 'remove' | null

/** Settings: who can open the study data, the recovery code and the password. */
export function ProtectionCard(): React.JSX.Element | null {
  const { status, load } = useProtection()
  const [open, setOpen] = useState<Open>(null), [done, setDone] = useState('')
  useEffect(() => { void load() }, [load])
  if (!status) return null
  const locked = status.state === 'locked'
  const show = (next: Open): void => { setDone(''); setOpen(open === next ? null : next) }
  const finish = (message: string): void => { setOpen(null); setDone(message) }
  return (
    <div className="flex flex-col p-6">
      <h3 className="text-lg font-semibold">{t(locked ? 'Your data is locked' : status.state === 'demo' ? 'Demo data is not locked' : 'Your data is not locked')}</h3>
      <p className="mt-1 max-w-3xl text-muted">{t(
        status.state === 'demo' ? 'It is made up. Your own data has its own lock.'
          : !locked ? 'Windows could not keep a key for it, so other programs can read it.'
            : status.password ? 'The data file and its backups open only with your password or the recovery code. A stolen disk or a copied file is useless without them, and other programs cannot read it.'
              : 'The data file and its backups are encrypted. A stolen disk or a copied file cannot be read. Windows opens them for your account, so a program made for it could still ask Windows. Add a password to stop that too.')}</p>
      {locked && (
        <div className="mt-5 divide-y divide-line border-t border-line">
          <div className="py-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{t('Recovery code')}</p>
                <p className="text-sm text-muted">{t(status.recoverySaved ? 'You have saved it. It opens your data and every backup, on any PC.' : 'Not saved yet. If Windows breaks or you forget the password, it is the only way in.')}</p>
              </div>
              <Button variant={status.recoverySaved ? 'quiet' : 'primary'} aria-expanded={open === 'code'} onClick={() => show('code')}>{t(status.recoverySaved ? 'See it again' : 'Save the recovery code')}</Button>
            </div>
            {open === 'code' && <div className="mt-4"><RecoveryCode /></div>}
          </div>
          <div className="pt-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{t('Password')}</p>
                <p className="text-sm text-muted">{t(status.password ? 'Asked each time A14 Pomodoro starts.' : status.recoverySaved ? 'Off. When it is on, A14 Pomodoro asks for it each time it starts.' : 'Off. Save the recovery code first, then you can add one.')}</p>
              </div>
              {status.password
                ? <div className="flex flex-wrap gap-2"><Button aria-expanded={open === 'change'} onClick={() => show('change')}>{t('Change it')}</Button><Button variant="ghost" aria-expanded={open === 'remove'} onClick={() => show('remove')}>{t('Turn it off')}</Button></div>
                : <Button disabled={!status.recoverySaved} aria-expanded={open === 'set'} onClick={() => show('set')}>{t('Add a password')}</Button>}
            </div>
            {(open === 'set' || open === 'change' || open === 'remove') && <PasswordForm key={open} mode={open} onDone={finish} />}
          </div>
        </div>
      )}
      {status.openBackups > 0 && <p className="mt-4 text-sm text-muted">{t('{count} older backups could not be locked and can still be read.', { count: status.openBackups })}</p>}
      {done && <p role="status" className="mt-3 text-sm text-muted">{done}</p>}
    </div>
  )
}

function PasswordForm({ mode, onDone }: { mode: 'set' | 'change' | 'remove'; onDone: (message: string) => void }): React.JSX.Element {
  const take = useProtection((p) => p.take)
  const [current, setCurrent] = useState(''), [next, setNext] = useState(''), [again, setAgain] = useState(''), [wrong, setWrong] = useState(''), [busy, setBusy] = useState(false)
  const submit = async (): Promise<void> => {
    if (mode !== 'remove' && next.length < 8) return setWrong(t('Use at least 8 characters for the password.'))
    if (mode !== 'remove' && next !== again) return setWrong(t('The two passwords are not the same.'))
    setBusy(true); setWrong('')
    try {
      take(await window.api.invoke('protection:setPassword', mode === 'set' ? null : current, mode === 'remove' ? null : next))
      onDone(t(mode === 'remove' ? 'The password is off.' : 'The password is on. You will be asked for it at the next start.'))
    } catch (error) { setWrong(plainError(error)); setBusy(false) }
  }
  const field = (label: string, value: string, set: (value: string) => void, kind: string): React.JSX.Element => (
    <label className="flex min-w-48 flex-1 flex-col gap-1.5 text-sm text-muted">{label}
      <input type="password" autoComplete={kind} className={`${inputBase} w-full text-ink`} value={value} onChange={(e) => set(e.target.value)} />
    </label>
  )
  return (
    <form className="mt-4 flex max-w-2xl flex-col items-start gap-3" onSubmit={(e) => { e.preventDefault(); if (!busy) void submit() }}>
      <div className="flex w-full flex-wrap gap-3">
        {mode !== 'set' && field(t('Current password'), current, setCurrent, 'current-password')}
        {mode !== 'remove' && field(t('New password'), next, setNext, 'new-password')}
        {mode !== 'remove' && field(t('New password again'), again, setAgain, 'new-password')}
      </div>
      <Button type="submit" variant="primary" disabled={busy}>{t(mode === 'remove' ? 'Turn it off' : 'Use this password')}</Button>
      {wrong && <p role="alert" className="text-sm text-status-error">{wrong}</p>}
    </form>
  )
}
