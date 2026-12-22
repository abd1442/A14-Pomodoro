import Database from 'better-sqlite3'
import { createCipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto'
import { existsSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { formatLinkCode } from '@core/linkCode'
import { StudyPublisher, type StudySyncStatus } from './coachSync'
import { currentKey } from './db/cipher'

/** Local protocol shared with A14 LifeOS (its src/main/pomodoroLink.ts). The file is
 * magic (10 bytes), iv (12), tag (16), then a small SQLite database under AES-256-GCM. */
const MAGIC = Buffer.from('A14LINK01\n', 'latin1')
export const sharePath = (database: string): string => `${database}.lifeos`
const SETTING = 'lifeosLink'

export interface ShareSettings { readRaw(key: string): unknown; writeRaw(key: string, value: unknown): void }

/** The link has a secret of its own. It is made from the database key in one direction only, so
 * LifeOS can open the shared file and nothing else; a new id makes every earlier code useless. */
const linkSecret = (databaseKey: string, id: string): Buffer =>
  Buffer.from(hkdfSync('sha256', Buffer.from(databaseKey, 'hex'), id, 'a14 lifeos link v1', 16))
const fileKey = (secret: Buffer): Buffer => Buffer.from(hkdfSync('sha256', secret, 'a14-pomodoro', 'lifeos shared file v1', 32))

/** Only what LifeOS shows: subject, category, times, timer kind and ratings. Recall text is
 * reduced to written or not. Notes, distractions, apps and window titles are never copied. */
const TABLES: { name: string; columns: string; select: string }[] = [
  { name: 'categories', columns: 'id PRIMARY KEY, name', select: 'SELECT id,name FROM categories WHERE id IN (SELECT i.category_id FROM items i JOIN blocks b ON b.item_id=i.id WHERE b.focus_ended_at IS NOT NULL)' },
  { name: 'items', columns: 'id PRIMARY KEY, category_id, name', select: 'SELECT id,category_id,name FROM items WHERE id IN (SELECT item_id FROM blocks WHERE focus_ended_at IS NOT NULL)' },
  { name: 'sessions', columns: 'id PRIMARY KEY, started_at', select: 'SELECT id,started_at FROM sessions WHERE id IN (SELECT session_id FROM blocks WHERE focus_ended_at IS NOT NULL)' },
  { name: 'blocks', columns: 'id PRIMARY KEY, item_id, session_id, focus_started_at, focus_ended_at, focus_seconds, recall_text, recall_rating, recall_rating_touched, timer_mode, origin, review_marked, to_review_done',
    select: `SELECT id,item_id,session_id,focus_started_at,focus_ended_at,focus_seconds,CASE WHEN TRIM(COALESCE(recall_text,''),' '||char(9,10,13))<>'' THEN 'written' END,recall_rating,recall_rating_touched,timer_mode,origin,review_marked,to_review_done FROM blocks WHERE focus_ended_at IS NOT NULL` },
  { name: 'core', columns: 'block_id PRIMARY KEY, progress_amount, progress_unit, focus_rating', select: 'SELECT l.block_id,l.progress_amount,l.progress_unit,l.focus_rating FROM block_log_core l JOIN blocks b ON b.id=l.block_id WHERE b.focus_ended_at IS NOT NULL' },
  { name: 'log_fields', columns: 'id PRIMARY KEY, key', select: "SELECT id,key FROM log_fields WHERE key='focus'" },
  { name: 'block_log_values', columns: 'block_id, field_id, touched', select: "SELECT v.block_id,v.field_id,v.touched FROM block_log_values v JOIN log_fields f ON f.id=v.field_id JOIN blocks b ON b.id=v.block_id WHERE f.key='focus' AND b.focus_ended_at IS NOT NULL" }
]

function collect(db: Database.Database): { rows: unknown[][][]; digest: string } {
  const rows = db.transaction(() => TABLES.map(table => db.prepare(table.select).raw().all() as unknown[][]))()
  return { rows, digest: createHash('sha256').update(JSON.stringify(rows)).digest('hex') }
}

function pack(rows: unknown[][][], secret: Buffer): Buffer {
  const copy = new Database(':memory:')
  let plain: Buffer
  try {
    copy.transaction(() => TABLES.forEach((table, index) => {
      copy.exec(`CREATE TABLE ${table.name} (${table.columns})`)
      const insert = copy.prepare(`INSERT INTO ${table.name} VALUES (${table.columns.replace(/[^,]+/g, '?')})`)
      for (const row of rows[index]!) insert.run(...row)
    }))()
    copy.exec('CREATE VIEW block_log_core AS SELECT * FROM core')
    plain = copy.serialize()
  } finally { copy.close() }
  const iv = randomBytes(12), wrap = createCipheriv('aes-256-gcm', fileKey(secret), iv, { authTagLength: 16 })
  wrap.setAAD(MAGIC)
  const data = Buffer.concat([wrap.update(plain), wrap.final()])
  return Buffer.concat([MAGIC, iv, wrap.getAuthTag(), data])
}

export type LifeosStatus = StudySyncStatus & { locked: true; sharing: boolean }

/** Keeps the shared file up to date while sharing is on, and removes it when it is turned off. */
export class LifeosShare {
  private publisher?: StudyPublisher
  private timer?: NodeJS.Timeout
  private changes = -1
  private digest = ''
  private problem = false
  private readonly file: string
  constructor(private db: Database.Database, database: string, private settings: ShareSettings) { this.file = sharePath(database) }

  private get id(): string | null {
    const id = (this.settings.readRaw(SETTING) as { id?: unknown } | null)?.id
    return typeof id === 'string' && /^[0-9a-f]{32}$/.test(id) ? id : null
  }
  get sharing(): boolean { return this.id !== null }
  private secret(): Buffer {
    const id = this.id, key = currentKey()
    if (!id || !key) throw new Error('Sharing with A14 LifeOS is off.')
    return linkSecret(key, id)
  }
  code(): string { return formatLinkCode(this.secret()) }

  start(): void {
    if (!this.sharing) { this.remove(); return }
    this.update()
    this.publisher = new StudyPublisher(this.file)
    this.publisher.start()
    this.timer = setInterval(() => this.update(), 2000)
    this.timer.unref()
  }

  /** Writes only when something LifeOS shows has changed. */
  update(): void {
    try {
      const changes = this.db.prepare('SELECT total_changes()').pluck().get() as number
      if (changes === this.changes && !this.problem) return
      const { rows, digest } = collect(this.db)
      if (digest !== this.digest || !existsSync(this.file)) {
        const stage = `${this.file}.tmp`
        try { writeFileSync(stage, pack(rows, this.secret())); renameSync(stage, this.file) } finally { rmSync(stage, { force: true }) }
        this.digest = digest
      }
      this.changes = changes
      this.problem = false
    } catch (error) {
      // LifeOS may be reading the file at this moment; the next round tries again.
      if (!this.problem) console.error('A14 Pomodoro could not update the LifeOS file yet.', (error as { code?: string }).code ?? (error as Error).name)
      this.problem = true
    }
  }

  set(on: boolean): LifeosStatus {
    if (on !== this.sharing) {
      this.stop()
      this.settings.writeRaw(SETTING, on ? { id: randomBytes(16).toString('hex') } : null)
      this.digest = ''; this.changes = -1
      this.start()
    }
    return this.status()
  }

  status(): LifeosStatus {
    const base: StudySyncStatus = this.publisher?.status() ?? { state: 'offline', auto: true, producerOnline: false }
    return { ...base, ...(this.problem ? { state: 'error' as const } : {}), locked: true, sharing: this.sharing }
  }

  stop(): void {
    if (this.timer) { clearInterval(this.timer); this.timer = undefined; this.update() }
    this.publisher?.stop()
    this.publisher = undefined
  }
  private remove(): void {
    for (const end of ['', '.tmp', '.coach-sync.json', '.coach-ack.json']) try { rmSync(this.file + end, { force: true }) } catch { /* Held open for a moment; the next start removes it. */ }
  }
}
