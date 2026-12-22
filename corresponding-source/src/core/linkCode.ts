import { formatRecoveryCode, parseRecoveryCode } from './recoveryCode'

/** The code that connects A14 LifeOS. The word in front keeps it apart from the recovery code. */
const PREFIX = 'LINK-'
export const formatLinkCode = (secret: Uint8Array): string => PREFIX + formatRecoveryCode(secret)
export function parseLinkCode(text: string): Uint8Array | null {
  const clean = text.trim().toUpperCase()
  return clean.startsWith('LINK') ? parseRecoveryCode(clean.slice(4)) : null
}
