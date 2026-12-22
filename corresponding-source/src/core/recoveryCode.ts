/** A 128-bit secret written as 28 characters: 26 of data and 2 that catch typing mistakes.
 * No I, L, O or U, so it can be copied by hand. */
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

function checksum(data: string): string {
  // Position-weighted, so swapped neighbours are caught as well as wrong letters.
  let a = 0, b = 0
  for (const letter of data) { a = (a + LETTERS.indexOf(letter) + 1) % 31; b = (b + a) % 31 }
  return LETTERS[a] + LETTERS[b]
}

export function formatRecoveryCode(secret: Uint8Array): string {
  if (secret.length !== 16) throw new Error('Invalid secret.')
  let bits = 0, count = 0, data = ''
  for (const byte of secret) {
    bits = (bits << 8) | byte; count += 8
    while (count >= 5) { count -= 5; data += LETTERS[(bits >> count) & 31] }
    bits &= (1 << count) - 1
  }
  data += LETTERS[(bits << (5 - count)) & 31]
  return (data + checksum(data)).match(/.{4}/g)!.join('-')
}

/** Accepts any spacing, small letters, and O/I/L typed for 0/1. Null when it cannot be a code. */
export function parseRecoveryCode(text: string): Uint8Array | null {
  const clean = text.toUpperCase().replace(/[\s\-–—]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  if (clean.length !== 28 || [...clean].some(letter => !LETTERS.includes(letter))) return null
  const data = clean.slice(0, 26)
  if (checksum(data) !== clean.slice(26)) return null
  const secret = new Uint8Array(16)
  let bits = 0, count = 0, at = 0
  for (const letter of data) {
    bits = (bits << 5) | LETTERS.indexOf(letter); count += 5
    if (count >= 8 && at < 16) { count -= 8; secret[at++] = (bits >> count) & 255 }
    bits &= (1 << count) - 1
  }
  return secret
}
