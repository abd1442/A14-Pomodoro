export interface ProtectionStatus {
  /** 'open' means the file is readable by any program: demo data, a test profile, or Windows cannot keep a key. */
  state: 'locked' | 'open' | 'demo'
  password: boolean
  recoverySaved: boolean
  /** Backups in the app's own folder that could not be locked. */
  openBackups: number
}
export type LockReason = 'password' | 'windows'
export interface LockInfo { reason: LockReason; password: boolean; language: string; rtl: boolean; colors: LockColors | null; dark: boolean; text: Record<LockText, string> }
export interface LockColors { bg: string; surface: string; border: string; text: string; muted: string; accent: string; onAccent: string }
/** Keys used by the unlock page; the English text is the translation key. */
export const LOCK_TEXT = {
  title: 'Your study data is locked', password: 'Password', code: 'Recovery code', unlock: 'Unlock', checking: 'Checking…',
  askPassword: 'Enter your password to open A14 Pomodoro.', askCode: 'Enter the recovery code you saved. It opens your data without the password.',
  askWindows: 'Windows could not open your data. This can happen after Windows is reinstalled or your data is moved to another PC. Enter the recovery code you saved.',
  wrongPassword: 'That password is not right.', wrongCode: 'That code does not open this data. Check it for typing mistakes.',
  useCode: 'Forgot the password? Use the recovery code', usePassword: 'Use the password', honest: 'Without the password or the code nobody can open this data. Nothing has been deleted.'
} as const
export type LockText = keyof typeof LOCK_TEXT
