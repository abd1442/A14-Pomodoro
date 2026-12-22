import Database from 'better-sqlite3'
import { createHash, randomUUID } from 'node:crypto'
import { closeSync, copyFileSync, existsSync, fsyncSync, linkSync, openSync, readSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, utimesSync, writeSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

/** The study database is encrypted as a whole (AES-256, the SQLCipher 4 format).
 * One key serves the database and every backup; vault.ts keeps it. */
let databaseKey: string | null = null
export function setDatabaseKey(key: string | null): void {
  if (key !== null && !/^[0-9a-f]{64}$/.test(key)) throw new Error('Invalid database key.')
  databaseKey = key
}
export const currentKey = (): string | null => databaseKey
export const hasDatabaseKey = (): boolean => databaseKey !== null

const PLAIN_HEADER = Buffer.from('SQLite format 3\0', 'latin1')
/** An ordinary SQLite file that any program can read. New or empty files are not. */
export function isPlainDatabase(file: string): boolean {
  if (!existsSync(file) || statSync(file).size < PLAIN_HEADER.length) return false
  const head = Buffer.alloc(PLAIN_HEADER.length), fd = openSync(file, 'r')
  try { readSync(fd, head, 0, head.length, 0) } finally { closeSync(fd) }
  return head.equals(PLAIN_HEADER)
}

function applyKey(db: Database.Database, key: string): void {
  db.pragma("cipher='sqlcipher'")
  db.pragma('legacy=4')
  db.pragma(`key="x'${key}'"`)
}

/** Every open of an app database goes through here. Plain files (older backups, demo data) still open. */
export function openFile(file: string, options: Database.Options = {}, key: string | null = databaseKey): Database.Database {
  const plain = isPlainDatabase(file)
  const db = new Database(file, options)
  try {
    if (key && !plain && file !== ':memory:') applyKey(db, key)
    return db
  } catch (error) { db.close(); throw error }
}

export function keyOpens(file: string, key: string): boolean {
  if (isPlainDatabase(file)) return false
  let db: Database.Database | null = null
  try {
    db = openFile(file, { readonly: true, fileMustExist: true }, key)
    db.prepare('SELECT count(*) FROM sqlite_master').get()
    return true
  } catch { return false } finally { db?.close() }
}

/** Change the key of a closed file in place; null removes encryption. */
export function rekeyFile(file: string, from: string | null, to: string | null): void {
  const db = openFile(file, { fileMustExist: true }, from)
  try {
    db.pragma('journal_mode = DELETE')
    if (to) {
      if (isPlainDatabase(file)) { db.pragma("cipher='sqlcipher'"); db.pragma('legacy=4') }
      db.pragma(`rekey="x'${to}'"`)
    } else if (!isPlainDatabase(file)) db.pragma("rekey=''")
  } finally { db.close() }
}

/** A digest of every table and row, to prove two files hold the same records. */
export function contentDigest(file: string, key: string | null = databaseKey): string {
  const db = openFile(file, { readonly: true, fileMustExist: true }, key), hash = createHash('sha256')
  try {
    const objects = db.prepare("SELECT type,name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name").all() as { type: string; name: string; sql: string }[]
    for (const object of objects) {
      hash.update(JSON.stringify(object))
      if (object.type !== 'table') continue
      const rows = db.prepare(`SELECT * FROM "${object.name.replaceAll('"', '""')}"`)
      for (const row of rows.raw().safeIntegers().iterate() as Iterable<unknown[]>)
        hash.update(JSON.stringify(row, (_key, value: unknown) => typeof value === 'bigint' ? `${value}n` : value) + '\n')
    }
    return hash.digest('hex')
  } finally { db.close() }
}

/** Antivirus and indexing hold a freshly written file for a moment on Windows; wait for them, up to about 3 s. */
function patiently<T>(work: () => T): T {
  for (let wait = 20; ; wait *= 2) {
    try { return work() } catch (error) {
      if (wait > 1500 || !['EPERM', 'EBUSY', 'EACCES'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, wait)
    }
  }
}

const flush = (file: string): void => { const fd = openSync(file, 'r+'); try { fsyncSync(fd) } finally { closeSync(fd) } }

/** Overwrite, then remove. On an SSD Windows may still keep old cells until they are reused. */
function wipe(file: string): void {
  if (!existsSync(file)) return
  try {
    const size = statSync(file).size, blank = Buffer.alloc(Math.min(1 << 20, Math.max(1, size))), fd = openSync(file, 'r+')
    try { for (let at = 0; at < size; at += blank.length) writeSync(fd, blank, 0, Math.min(blank.length, size - at), at); fsyncSync(fd) } finally { closeSync(fd) }
  } finally { patiently(() => unlinkSync(file)) }
}

const LEFTOVER = /\.(?:plain|locking)-[a-f0-9]{8}$/
function clearLeftovers(file: string): void {
  // An interrupted run can leave the readable original under a second name; the locked file is complete by then.
  if (isPlainDatabase(file) || !databaseKey || !keyOpens(file, databaseKey)) return
  for (const name of readdirSync(dirname(file))) if (name.startsWith(basename(file)) && LEFTOVER.test(name)) wipe(join(dirname(file), name))
}

/** Turn a plain database into an encrypted one. The locked copy must hold exactly the
 * same records before it takes the original's place in a single step. */
export function encryptFile(file: string): boolean {
  if (!databaseKey) throw new Error('No database key.')
  if (!existsSync(file)) return false
  if (!isPlainDatabase(file)) { clearLeftovers(file); return false }
  const db = openFile(file, { fileMustExist: true })
  try {
    if ((db.pragma('wal_checkpoint(TRUNCATE)') as { busy: number }[]).some(r => r.busy)) throw new Error('Another process is using the study database.')
    db.pragma('journal_mode = DELETE')
  } finally { db.close() }
  // Short, because Windows stops at 260 characters and SQLite adds a suffix of its own.
  const id = randomUUID().slice(0, 8), stage = `${file}.locking-${id}`, original = `${file}.plain-${id}`
  try {
    copyFileSync(file, stage)
    rekeyFile(stage, null, databaseKey)
    if (isPlainDatabase(stage) || contentDigest(stage) !== contentDigest(file, null)) throw new Error('The locked copy did not match your records. Nothing was changed.')
    flush(stage)
    let linked = false
    try { linkSync(file, original); linked = true } catch { /* Some drives have no second names; the original is then only replaced. */ }
    patiently(() => renameSync(stage, file))
    for (const side of ['-wal', '-shm']) rmSync(file + side, { force: true })
    if (linked) try { wipe(original) } catch { /* Cleared at the next start. */ }
    return true
  } finally { if (existsSync(stage)) wipe(stage) }
}

/** Lock the app's own older backups. A file that cannot be read is left exactly as it is. */
export function encryptBackups(root: string): { locked: number; plain: number } {
  const result = { locked: 0, plain: 0 }
  const walk = (folder: string): void => {
    if (!existsSync(folder)) return
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.isFile() && entry.name.endsWith('.db') && isPlainDatabase(path)) {
        const { atime, mtime } = statSync(path)
        try { encryptFile(path); result.locked++ } catch (error) { console.error('A14 Pomodoro could not lock a backup.', (error as { code?: string }).code ?? (error as Error).message); result.plain++; continue }
        try { utimesSync(path, atime, mtime) } catch { /* The date only sorts the list. */ }
      }
    }
  }
  walk(root)
  return result
}
