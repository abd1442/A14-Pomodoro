import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'
import { exportText } from '@core/dataExport'
import { formatRecoveryCode, parseRecoveryCode } from '@core/recoveryCode'
import { openDatabase, type Db } from '../main/db/database'
import { backupFolder, installPendingRestore, LockedBackupError, prepareRestore, snapshot, validateBackup } from '../main/db/backups'
import { contentDigest, encryptBackups, encryptFile, isPlainDatabase, keyOpens, rekeyFile, setDatabaseKey } from '../main/db/cipher'
import { collectExport } from '../main/repos/dataExport'
import { keyFromRecoveryCode, Vault, type WindowsKeeper } from '../main/vault'

const base = resolve('out/qa-temp'); mkdirSync(base, { recursive: true })
const KEY = 'ab'.repeat(32), OTHER = 'cd'.repeat(32), SECRET_WORDS = 'the words I recalled'
let folder: string, file: string, db: Db | null
beforeEach(() => { folder = mkdtempSync(join(base, 'protect-test-')); file = join(folder, 'trifocus.db'); db = null; setDatabaseKey(null) })
afterEach(() => { setDatabaseKey(null); if (db?.open) db.close(); if (!resolve(folder).startsWith(base + sep)) throw new Error('Unsafe cleanup'); rmSync(folder, { recursive: true, force: true }) })
function study(connection: Db): void {
  connection.exec(`INSERT INTO categories(id,name,color,sort_order,created_at) VALUES(100,'Course','#123456',0,'2026-10-15');
    INSERT INTO items(id,category_id,name,color,default_unit,created_at) VALUES(100,100,'Statics | loads','#123456','pages','2026-10-15');
    INSERT INTO sittings(id,started_at,ended_at) VALUES(100,'2026-10-15T08:00:00Z','2026-10-15T08:10:00Z');
    INSERT INTO sessions(id,sitting_id,started_at,ended_at) VALUES(100,100,'2026-10-15T08:00:00Z','2026-10-15T08:10:00Z');
    INSERT INTO blocks(id,sitting_id,session_id,item_id,timer_mode,target_seconds,focus_started_at,focus_ended_at,focus_seconds,last_heartbeat_at,recall_text) VALUES(100,100,100,100,'flow',600,'2026-10-15T08:00:00Z','2026-10-15T08:10:00Z',600,'2026-10-15T08:10:00Z','${SECRET_WORDS}');
    INSERT INTO window_activity(block_id,stage,started_at,ended_at,process_name,window_title) VALUES(100,'focus','2026-10-15T08:00:00Z','2026-10-15T08:10:00Z','Reader','private title');`)
}
const recall = (connection: Db): unknown => (connection.prepare('SELECT recall_text r FROM blocks WHERE id=100').get() as { r: string }).r

describe('the locked database', () => {
  it('turns a readable database into an unreadable one with the same records', () => {
    db = openDatabase(file); study(db); db.close()
    const before = contentDigest(file)
    setDatabaseKey(KEY)
    expect(encryptFile(file)).toBe(true)
    expect(isPlainDatabase(file)).toBe(false)
    expect(readFileSync(file).includes(SECRET_WORDS)).toBe(false)
    expect(contentDigest(file)).toBe(before)
    expect(readdirSync(folder)).toEqual(['trifocus.db'])
    const stranger = new Database(file, { readonly: true })
    expect(() => stranger.prepare('SELECT * FROM blocks').all()).toThrow(/not a database/); stranger.close()
    expect([keyOpens(file, KEY), keyOpens(file, OTHER)]).toEqual([true, false])
    db = openDatabase(file); expect(recall(db)).toBe(SECRET_WORDS)
    expect(encryptFile(file)).toBe(false)
  })
  it('starts a new database locked, side files included', () => {
    setDatabaseKey(KEY); db = openDatabase(file); study(db)
    for (const name of readdirSync(folder).filter(n => n.startsWith('trifocus.db') && !n.endsWith('-shm'))) expect(readFileSync(join(folder, name)).includes(SECRET_WORDS)).toBe(false)
  })
  it('clears a readable leftover of an interrupted lock, and only once the locked file opens', () => {
    db = openDatabase(file); study(db); db.close()
    const left = `${file}.plain-12345678`; copyFileSync(file, left)
    setDatabaseKey(KEY); encryptFile(file); expect(existsSync(left)).toBe(true)
    setDatabaseKey(OTHER); encryptFile(file); expect(existsSync(left)).toBe(true)
    setDatabaseKey(KEY); encryptFile(file); expect(existsSync(left)).toBe(false)
  })
  it('makes locked backups, locks old ones and leaves unreadable files alone', () => {
    db = openDatabase(file); study(db)
    const root = join(folder, 'backups'), old = join(root, 'manual', 'old.db'), broken = join(root, 'manual', 'broken.db')
    snapshot(db, old); db.close()
    writeFileSync(broken, Buffer.concat([Buffer.from('SQLite format 3\0'), Buffer.alloc(900, 7)]))
    const bytes = readFileSync(broken)
    setDatabaseKey(KEY)
    expect(encryptBackups(root)).toEqual({ locked: 1, plain: 1 })
    expect(readFileSync(broken).equals(bytes)).toBe(true)
    expect(isPlainDatabase(old)).toBe(false); expect(validateBackup(old).demo).toBe(false)
    encryptFile(file); db = openDatabase(file); const fresh = join(folder, 'fresh.db'); snapshot(db, fresh)
    expect(isPlainDatabase(fresh)).toBe(false)
  })
  it.each([['a readable older backup', null], ['a backup locked elsewhere', OTHER]])('restores %s and locks it with this key', (_name, theirs) => {
    const backup = join(folder, 'theirs.db')
    db = openDatabase(join(folder, 'source.db')); study(db); snapshot(db, backup); db.close()
    if (theirs) rekeyFile(backup, null, theirs)
    setDatabaseKey(KEY); db = openDatabase(file)
    if (theirs) { expect(() => validateBackup(backup)).toThrow(LockedBackupError); expect(() => prepareRestore(db!, file, backup)).toThrow(LockedBackupError) }
    prepareRestore(db, file, backup, theirs ?? undefined); db.close()
    db = installPendingRestore(file, openDatabase)
    expect(recall(db!)).toBe(SECRET_WORDS)
    expect(isPlainDatabase(file)).toBe(false); expect(keyOpens(file, KEY)).toBe(true)
    for (const name of readdirSync(backupFolder(file, 'safety'))) expect(isPlainDatabase(join(backupFolder(file, 'safety'), name))).toBe(false)
  })
  it('gives a full copy without the lock only when asked', () => {
    setDatabaseKey(KEY); db = openDatabase(file); study(db)
    const copy = join(folder, 'copy.db'); snapshot(db, copy); rekeyFile(copy, KEY, null)
    const reader = new Database(copy, { readonly: true }); expect(recall(reader)).toBe(SECRET_WORDS); reader.close()
  })
})

const windows = (account: string): WindowsKeeper => ({
  isEncryptionAvailable: () => true, encryptString: text => Buffer.from(`${account}:${text}`),
  decryptString: data => { const text = data.toString(); if (!text.startsWith(account + ':')) throw new Error('other account'); return text.slice(account.length + 1) }
})
describe('the vault', () => {
  it('writes a code that survives sloppy typing and catches mistakes', () => {
    const secret = Uint8Array.from({ length: 16 }, (_, i) => i * 37 & 255), code = formatRecoveryCode(secret)
    expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){6}[0-9A-HJKMNP-TV-Z]{4}$/)
    expect(parseRecoveryCode(` ${code.toLowerCase().replaceAll('-', ' ').replaceAll('0', 'o').replaceAll('1', 'l')} `)).toEqual(secret)
    expect(parseRecoveryCode(code.slice(0, -1))).toBeNull()
    const wrong = (code[0] === 'A' ? 'B' : 'A') + code.slice(1); expect(parseRecoveryCode(wrong)).toBeNull()
  })
  it('opens silently for this Windows account only, and with the code anywhere', () => {
    const vault = new Vault(folder, windows('me')), key = vault.create(), code = vault.recoveryCode
    expect(new Vault(folder, windows('me')).openWithWindows()).toBe(key)
    expect(new Vault(folder, windows('thief')).openWithWindows()).toBeNull()
    expect(keyFromRecoveryCode(code)).toBe(key)
    const moved = new Vault(folder, windows('new pc'))
    expect(moved.openWithRecovery(code, k => k !== key)).toBeNull()
    expect(moved.openWithRecovery(code, k => k === key)).toBe(key)
    expect(new Vault(folder, windows('new pc')).openWithWindows()).toBe(key)
  })
  it('takes the key away from Windows when a password is on', () => {
    const vault = new Vault(folder, windows('me')), key = vault.create(); vault.markRecoverySaved()
    expect(() => vault.setPassword('short')).toThrow()
    vault.setPassword('a long password')
    for (const path of [vault.path, join(folder, 'backups', 'vault.json')]) expect(readFileSync(path, 'utf8')).not.toContain('"windows"')
    const next = new Vault(folder, windows('me'))
    expect([next.passwordOn, next.recoverySaved, next.openWithWindows(), next.openWithPassword('wrong password'), next.openWithPassword('a long password')]).toEqual([true, true, null, null, key])
    expect([next.checkPassword('wrong password'), next.checkPassword('a long password')]).toEqual([false, true])
    next.setPassword(null); expect(new Vault(folder, windows('me')).openWithWindows()).toBe(key)
  })
  it('falls back to its second copy when the file is damaged', () => {
    const vault = new Vault(folder, windows('me')), key = vault.create()
    writeFileSync(vault.path, '{'); expect(new Vault(folder, windows('me')).openWithWindows()).toBe(key)
  })
})

describe('the export', () => {
  it('hands over what was chosen and nothing else', () => {
    db = openDatabase(file); study(db)
    const now = new Date('2026-10-20T12:00:00Z'), all = collectExport(db, 30, ['sessions', 'logs', 'notes', 'distractions', 'apps', 'camera'], now), text = exportText(all)
    expect(all.sessions).toMatchObject([{ subject: 'Statics | loads', minutes: 10, recall: SECRET_WORDS }])
    expect(all.apps).toEqual([{ day: '2026-10-15', app: 'Reader', minutes: 10 }])
    expect(text).toContain(SECRET_WORDS); expect(text).toContain('Statics \\| loads'); expect(JSON.stringify(all)).not.toContain('private title')
    const few = collectExport(db, 30, ['notes'], now)
    expect(few.sessions).toBeUndefined(); expect(exportText(few)).not.toContain(SECRET_WORDS)
    expect(collectExport(db, 2, ['sessions'], now).sessions).toEqual([])
    expect(collectExport(db, 0, ['sessions'], now).sessions).toHaveLength(1)
  })
})
