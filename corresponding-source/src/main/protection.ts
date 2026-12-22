import type { ProtectionStatus } from '@core/dataProtection'
import type { Vault } from './vault'

/** What Settings may ask of the vault. Null vault: demo data or a test profile, which stay readable. */
export class Protection {
  constructor(private vault: Vault | null, private demo: boolean, private locked: () => boolean, private openBackups = 0) {}
  get key(): string | null { return this.vault?.key ?? null }
  status(): ProtectionStatus {
    return { state: this.demo ? 'demo' : this.vault && this.locked() ? 'locked' : 'open', password: this.vault?.passwordOn ?? false, recoverySaved: this.vault?.recoverySaved ?? false, openBackups: this.openBackups }
  }
  code(password: string | null): string {
    const vault = this.need()
    this.check(vault, password)
    return vault.recoveryCode
  }
  codeKept(): ProtectionStatus { this.need().markRecoverySaved(); return this.status() }
  setPassword(current: string | null, next: string | null): ProtectionStatus {
    const vault = this.need()
    this.check(vault, current)
    // Without the code, a forgotten password would lose everything.
    if (next !== null && !vault.recoverySaved) throw new Error('Save the recovery code first. It is the only way in if you forget the password.')
    vault.setPassword(next)
    return this.status()
  }
  private need(): Vault { if (!this.vault) throw new Error('Data protection is not available here.'); return this.vault }
  private check(vault: Vault, password: string | null): void {
    if (vault.passwordOn && (password === null || !vault.checkPassword(password))) throw new Error('That password is not right.')
  }
}
