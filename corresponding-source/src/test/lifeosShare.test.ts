import { expect, it } from 'vitest'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { formatLinkCode, parseLinkCode } from '@core/linkCode'
import { formatRecoveryCode } from '@core/recoveryCode'
import { openDatabase } from '../main/db/database'
import { seedDemo } from '../main/demo'
import { setDatabaseKey } from '../main/db/cipher'
import { LifeosShare, sharePath } from '../main/lifeosShare'
import { SettingsRepo } from '../main/repos/settings'

it('keeps the LifeOS code apart from the recovery code', () => {
  const secret = new Uint8Array(16).fill(7)
  expect(parseLinkCode(formatLinkCode(secret).toLowerCase())).toEqual(secret)
  expect(parseLinkCode(formatRecoveryCode(secret))).toBeNull()
})

it('shares session facts only, encrypted, follows changes and leaves nothing behind when off', () => {
  const dir = mkdtempSync(join(tmpdir(), 'a14l-')), file = join(dir, 's.db')
  setDatabaseKey('ab'.repeat(32))
  const db = openDatabase(file), settings = new SettingsRepo(db)
  const share = new LifeosShare(db, file, settings)
  try {
    seedDemo(db)
    const block = db.prepare('SELECT id FROM blocks WHERE focus_ended_at IS NOT NULL ORDER BY id DESC LIMIT 1').pluck().get() as number
    const change = db.prepare('UPDATE blocks SET recall_text=?,focus_seconds=? WHERE id=?')
    change.run('PRIVATE RECALL WORDS', 1500, block)
    const subject = db.prepare('SELECT i.name FROM blocks b JOIN items i ON i.id=b.item_id WHERE b.id=?').pluck().get(block) as string

    share.start()
    expect(share.status()).toMatchObject({ sharing: false, state: 'offline' })
    expect(existsSync(sharePath(file))).toBe(false)
    expect(() => share.code()).toThrow()

    share.set(true)
    const first = readFileSync(sharePath(file)), code = share.code()
    for (const word of ['SQLite', subject, 'PRIVATE']) expect(first.includes(word)).toBe(false)
    expect(share.status()).toMatchObject({ sharing: true, state: 'waiting' })
    share.update()
    expect(readFileSync(sharePath(file))).toEqual(first)
    settings.writeRaw('unrelated', { a: 1 }); share.update()
    expect(readFileSync(sharePath(file))).toEqual(first)
    // Rewording a recall is private; LifeOS only knows that one was written.
    change.run('OTHER PRIVATE WORDS', 1500, block); share.update()
    expect(readFileSync(sharePath(file))).toEqual(first)
    change.run('OTHER PRIVATE WORDS', 1560, block); share.update()
    expect(readFileSync(sharePath(file))).not.toEqual(first)

    // Written for the matching test in A14 LifeOS, which opens a real file from here.
    if (process.env.A14_LINK_SAMPLE) {
      copyFileSync(sharePath(file), join(process.env.A14_LINK_SAMPLE, 's.db.lifeos'))
      db.pragma('wal_checkpoint(TRUNCATE)'); copyFileSync(file, join(process.env.A14_LINK_SAMPLE, 's.db'))
      writeFileSync(join(process.env.A14_LINK_SAMPLE, 'code.txt'), code)
    }

    share.set(false)
    for (const end of ['', '.tmp', '.coach-sync.json', '.coach-ack.json']) expect(existsSync(sharePath(file) + end)).toBe(false)
    share.set(true)
    expect(share.code()).not.toBe(code)
  } finally { share.stop(); db.close(); setDatabaseKey(null); rmSync(dir, { recursive: true, force: true }) }
})
