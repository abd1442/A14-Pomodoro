import { useEffect, useState } from 'react'
import { t } from '../i18n'
import { useSession, useSettings } from '../store/session'
import { useProtection } from '../store/protection'
import { RecoveryCode } from './RecoveryCode'
import { Button, Dialog } from './ui'

/** Once per start until the recovery code is kept: without it a broken Windows would lose everything. */
export function RecoveryReminder(): React.JSX.Element | null {
  const { status, load } = useProtection(), { state, loaded } = useSession()
  const guided = useSettings((s) => s.settings.starterGuideCompleted)
  const [later, setLater] = useState(false)
  useEffect(() => { void load() }, [load])
  if (later || !loaded || !guided || state.stage !== 'idle' || state.recovery || status?.state !== 'locked' || status.recoverySaved) return null
  return (
    <Dialog title={t('Your study data is now locked')} onClose={() => setLater(true)}>
      <div className="flex flex-col gap-4">
        <p className="text-muted">{t('A stolen disk or a copied file can no longer be read. This also means a broken or reinstalled Windows cannot open it. Save this recovery code once and you can always get back in, on any PC.')}</p>
        <RecoveryCode onKept={() => setLater(true)} />
        <Button variant="ghost" className="self-start" onClick={() => setLater(true)}>{t('Remind me next time')}</Button>
      </div>
    </Dialog>
  )
}
