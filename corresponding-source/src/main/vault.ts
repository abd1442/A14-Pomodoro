import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { LockColors } from '@core/dataProtection'
import type { AppLanguage } from '@core/localization'
import { formatRecoveryCode, parseRecoveryCode } from '@core/recoveryCode'

/** What Electron's safeStorage gives us: Windows encrypts for this Windows account only. */
export interface WindowsKeeper { isEncryptionAvailable(): boolean; encryptString(text: string): Buffer; decryptString(data: Buffer): string }
interface PasswordSlot { salt: string; n: number; r: number; p: number; iv: string; tag: string; data: string }
/** How the unlock window should look; nothing about the person's study. */
export interface VaultHint { language: AppLanguage; dark: boolean; colors: LockColors }
interface VaultFile { version: 1; windows?: string; password?: PasswordSlot; recoverySavedAt?: string; hint?: VaultHint }

const COST = { n: 1 << 17, r: 8, p: 1 }
const MIN_PASSWORD = 8
const stretch = (password: string, salt: Buffer, cost: typeof COST): Buffer =>
  scryptSync(password.normalize('NFKC'), salt, 32, { N: cost.n, r: cost.r, p: cost.p, maxmem: 256 * cost.n * cost.r })

/** Keeps the one secret that opens the study database. The secret is never written down readable:
 * Windows holds it, or the user's password does. The recovery code is the secret itself, so any
 * backup opens with it on any PC, even when this file is gone. */
export class Vault {
  private file: VaultFile | null
  private secret: Buffer | null = null
  readonly path: string
  private readonly copy: string
  constructor(folder: string, private windows: WindowsKeeper) {
    this.path = join(folder, 'vault.json')
    this.copy = join(folder, 'backups', 'vault.json')
    this.file = read(this.path) ?? read(this.copy)
  }

  get exists(): boolean { return this.file !== null }
  get passwordOn(): boolean { return !!this.file?.password }
  get recoverySaved(): boolean { return !!this.file?.recoverySavedAt }
  get hint(): VaultHint | undefined { return this.file?.hint }
  get available(): boolean { try { return this.windows.isEncryptionAvailable() } catch { return false } }
  get key(): string { return databaseKeyOf(this.need()) }
  get recoveryCode(): string { return formatRecoveryCode(this.need()) }

  create(): string {
    this.secret = randomBytes(16)
    this.save({ version: 1, windows: this.wrapWindows() })
    return this.key
  }

  openWithWindows(): string | null {
    if (!this.file?.windows) return null
    try {
      const secret = Buffer.from(this.windows.decryptString(Buffer.from(this.file.windows, 'base64')), 'base64')
      if (secret.length !== 16) return null
      this.secret = secret
      return this.key
    } catch { return null }
  }

  openWithPassword(password: string): string | null {
    const slot = this.file?.password
    if (!slot) return null
    try {
      const wrap = createDecipheriv('aes-256-gcm', stretch(password, Buffer.from(slot.salt, 'base64'), slot), Buffer.from(slot.iv, 'base64'), { authTagLength: 16 })
      wrap.setAuthTag(Buffer.from(slot.tag, 'base64'))
      this.secret = Buffer.concat([wrap.update(Buffer.from(slot.data, 'base64')), wrap.final()])
      return this.key
    } catch { return null }
  }

  /** Take a recovery code as this installation's secret, once `opens` says it fits the database. */
  openWithRecovery(code: string, opens: (key: string) => boolean): string | null {
    const secret = parseRecoveryCode(code)
    if (!secret) return null
    const key = databaseKeyOf(Buffer.from(secret))
    if (!opens(key)) return null
    this.secret = Buffer.from(secret)
    // The password was forgotten or Windows changed: start again with Windows holding the secret.
    this.save({ version: 1, windows: this.wrapWindows(), recoverySavedAt: new Date().toISOString(), hint: this.file?.hint })
    return key
  }

  checkPassword(password: string): boolean {
    const now = this.need(), other = new Vault(dirname(this.path), this.windows)
    return other.openWithPassword(password) !== null && !!other.secret && timingSafeEqual(other.secret, now)
  }

  /** With a password, Windows no longer holds the secret, so other programs cannot ask Windows for it. */
  setPassword(password: string | null): void {
    const secret = this.need(), { windows: _windows, password: _password, ...rest } = this.file!
    if (password === null) return this.save({ ...rest, windows: this.wrapWindows() })
    if (password.length < MIN_PASSWORD) throw new Error('Use at least 8 characters for the password.')
    const salt = randomBytes(16), iv = randomBytes(12), wrap = createCipheriv('aes-256-gcm', stretch(password, salt, COST), iv, { authTagLength: 16 })
    const data = Buffer.concat([wrap.update(secret), wrap.final()])
    this.save({ ...rest, password: { salt: salt.toString('base64'), ...COST, iv: iv.toString('base64'), tag: wrap.getAuthTag().toString('base64'), data: data.toString('base64') } })
  }

  markRecoverySaved(): void { this.save({ ...this.file!, recoverySavedAt: new Date().toISOString() }) }
  setHint(hint: VaultHint): void {
    if (!this.file || JSON.stringify(this.file.hint) === JSON.stringify(hint)) return
    this.save({ ...this.file, hint })
  }

  private need(): Buffer { if (!this.secret) throw new Error('Your data is locked.'); return this.secret }
  private wrapWindows(): string { return this.windows.encryptString(this.need().toString('base64')).toString('base64') }
  private save(file: VaultFile): void {
    for (const path of [this.path, this.copy]) write(path, file)
    this.file = file
  }
}

const databaseKeyOf = (secret: Buffer): string => Buffer.from(hkdfSync('sha256', secret, 'a14-pomodoro', 'study database v1', 32)).toString('hex')

/** The key a recovery code stands for, for a backup made elsewhere. */
export function keyFromRecoveryCode(code: string): string | null {
  const secret = parseRecoveryCode(code)
  return secret && databaseKeyOf(Buffer.from(secret))
}

function read(path: string): VaultFile | null {
  try {
    if (!existsSync(path) || statSync(path).size > 10_000) return null
    const file = JSON.parse(readFileSync(path, 'utf8')) as VaultFile
    return file.version === 1 && (file.windows || file.password) ? file : null
  } catch { return null }
}
function write(path: string, file: VaultFile): void {
  mkdirSync(dirname(path), { recursive: true })
  const temp = `${path}.${process.pid}.partial`
  try {
    writeFileSync(temp, JSON.stringify(file, null, 2), 'utf8')
    const fd = openSync(temp, 'r+')
    try { fsyncSync(fd) } finally { closeSync(fd) }
    renameSync(temp, path)
  } finally { rmSync(temp, { force: true }) }
}
