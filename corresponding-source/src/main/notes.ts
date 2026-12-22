import { clipboard, ClipboardItem } from 'electron'
import { randomUUID } from 'node:crypto'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { lstat,mkdir,readFile,realpath,rename,unlink,writeFile } from 'node:fs/promises'
import { EMPTY_DESTINATION, isRecallNote, mergeMarkdown, noteFile, validateStrokes, type NoteInput, type NoteKind, type QuickNoteInput, type StudyNote } from '@core/notes'
import { nextReview, noteTitle, type NotebookEntry, type NotebookSource, type ReviewGrade } from '@core/notebook'
import type { Db } from './db/database'
import type { SettingsRepo } from './repos/settings'
import { DATA_IDENTITY } from '@core/identity'

const toNote = (r: Record<string, unknown>): StudyNote => ({ id: String(r.id), itemId: Number(r.item_id), blockId: r.block_id as number | null, title: String(r.title), text: String(r.text), strokes: JSON.parse(String(r.strokes)), image: r.image as string | null, destination: JSON.parse(String(r.destination)), updatedAt: String(r.updated_at), link: r.link as string | null, status: r.status as StudyNote['status'], error: r.error as string | null, kind: r.kind as NoteKind, answer: String(r.answer), pinned: r.pinned === 1, createdAt: String(r.created_at ?? r.updated_at) })

const withAnswer = (n: NoteInput): string => n.answer?.trim() ? `${n.text}\n\n${n.answer}` : n.text

export class NotesService {
  private pendingSaves = 0
  get isBusy(): boolean { return this.pendingSaves > 0 }
  private externalQueues=new Map<string,Promise<void>>()
  private revisions=new Map<string,number>()
  private sendingNotes=new Map<string,number>()
  constructor(private db: Db, private settings: SettingsRepo, _request: typeof fetch = fetch, private externalWriter?:(note:NoteInput)=>Promise<string>) {}
  // Legacy IPC clients cannot reconnect or upload to the removed integration.
  configured(): boolean { return false }
  setToken(token: string): void {
    if (token.trim()) throw new Error('Notion integration has been removed. Use Obsidian or save locally.')
    this.settings.writeRaw('notionTokenEncrypted', null)
  }
  async sections(_page: string): Promise<{id:string;label:string;placement:'inside'|'after'}[]> {
    throw new Error('Notion integration has been removed. Use Obsidian or save locally.')
  }
  list(itemId: number, blockId?: number): StudyNote[] {
    const rows = blockId === undefined ? this.db.prepare('SELECT * FROM study_notes WHERE item_id = ? ORDER BY updated_at DESC').all(itemId) : this.db.prepare('SELECT * FROM study_notes WHERE item_id = ? AND block_id = ? ORDER BY updated_at DESC').all(itemId, blockId)
    return (rows as Record<string, unknown>[]).map(toNote)
  }
  get(id: string): StudyNote | null {
    const row = this.db.prepare('SELECT * FROM study_notes WHERE id = ?').get(id) as Record<string, unknown> | undefined
    return row ? toNote(row) : null
  }
  /** Everything written while studying. Text kept on a session (recall, its free
   * note, review marks, stuck notes) is read from there, never copied. */
  feed(): NotebookEntry[] {
    const base = { answer: '', drawing: false, pinned: false, done: false, box: 0, dueAt: null, noteId: null }
    const row = (sql: string): Record<string, unknown>[] => this.db.prepare(sql).all() as Record<string, unknown>[]
    const place = (r: Record<string, unknown>): Pick<NotebookEntry, 'itemId' | 'blockId' | 'sessionId' | 'at' | 'title'> => ({ itemId: Number(r.item_id), blockId: r.block_id as number | null, sessionId: r.session_id as number | null, at: String(r.at), title: String(r.title ?? '') })
    const out: NotebookEntry[] = row(`SELECT n.id, n.item_id, n.block_id, b.session_id, COALESCE(n.created_at, n.updated_at) AS at, n.title, n.text, n.answer, n.kind, n.pinned, n.review_box, n.due_at,
        n.image IS NOT NULL AS drawing, b.recall_text FROM study_notes n LEFT JOIN blocks b ON b.id = n.block_id`).map((r) => {
      const recall = isRecallNote(String(r.id))
      // The recall page itself is the newer text once it was corrected in History.
      return { ...base, ...place(r), key: `note-${String(r.id)}`, noteId: String(r.id), source: recall ? 'recall' : (r.kind as NoteKind), text: recall ? String(r.recall_text ?? r.text) : String(r.text),
        answer: String(r.answer), drawing: r.drawing === 1, pinned: r.pinned === 1, box: Number(r.review_box), dueAt: r.due_at as string | null }
    })
    const add = (source: NotebookSource, sql: string): void => { for (const r of row(sql)) out.push({ ...base, ...place(r), key: `${source}-${String(r.id)}`, source, text: String(r.text ?? ''), done: r.done === 1 }) }
    add('recall', `SELECT b.id, b.item_id, b.id AS block_id, b.session_id, b.focus_ended_at AS at, b.recall_text AS text FROM blocks b
      WHERE b.focus_ended_at IS NOT NULL AND trim(COALESCE(b.recall_text,'')) <> '' AND NOT EXISTS (SELECT 1 FROM study_notes n WHERE n.id = 'recall-' || b.id)`)
    add('review', `SELECT b.id, b.item_id, b.id AS block_id, b.session_id, b.focus_ended_at AS at, b.to_review_text AS text, b.to_review_done AS done FROM blocks b WHERE b.focus_ended_at IS NOT NULL AND b.review_marked = 1`)
    add('stuck', `SELECT m.id, b.item_id, b.id AS block_id, b.session_id, m.at, m.note AS text FROM session_marks m JOIN blocks b ON b.id = m.block_id WHERE m.kind = 'stuck' AND trim(COALESCE(m.note,'')) <> ''`)
    // A session's free note is stored on each of its parts; show it once.
    const seen = new Set<string>()
    for (const r of row(`SELECT b.id, b.item_id, b.id AS block_id, b.session_id, b.focus_ended_at AS at, v.value AS text FROM block_log_values v JOIN log_fields f ON f.id = v.field_id JOIN blocks b ON b.id = v.block_id WHERE f.key = 'note' AND b.focus_ended_at IS NOT NULL ORDER BY b.id`)) {
      const text: unknown = JSON.parse(String(r.text)), once = `${String(r.session_id)}:${String(text)}`
      if (typeof text !== 'string' || !text.trim() || seen.has(once)) continue
      seen.add(once)
      out.push({ ...base, ...place(r), key: `session-${String(r.id)}`, source: 'session', text })
    }
    return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  }
  quick(itemId: number, blockId: number, input: QuickNoteInput): StudyNote {
    const text = input.text.trim()
    if (!text) throw new Error('Write something before saving.')
    return this.saveLocal({ id: randomUUID(), itemId, blockId, title: noteTitle(text), text, strokes: [], image: null, destination: { ...EMPTY_DESTINATION }, kind: input.kind, answer: input.kind === 'question' ? input.answer.trim() : '' })
  }
  pin(id: string, pinned: boolean): void {
    this.db.prepare('UPDATE study_notes SET pinned = ? WHERE id = ?').run(pinned ? 1 : 0, id)
  }
  review(id: string, grade: ReviewGrade, now = Date.now()): void {
    const row = this.db.prepare('SELECT review_box FROM study_notes WHERE id = ?').get(id) as { review_box: number } | undefined
    if (!row) return
    const next = nextReview(row.review_box, grade, now)
    this.db.prepare('UPDATE study_notes SET review_box = ?, due_at = ? WHERE id = ?').run(next.box, next.dueAt, id)
  }
  search(query: string): StudyNote[] {
    const rows = this.db.prepare("SELECT DISTINCT item_id FROM study_notes").all() as { item_id: number }[]
    const needle = query.toLocaleLowerCase()
    return rows.flatMap(r => this.list(r.item_id)).filter(n => `${n.title}\n${n.text}`.toLocaleLowerCase().includes(needle)).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt))
  }
  /** Remove a note; exported files stay, and a session's recall page is edited from its session. */
  delete(id: string): void {
    if (!/^[a-z0-9-]{1,80}$/i.test(id)) throw new Error('Invalid note ID.')
    if (this.sendingNotes.has(id)) throw new Error('Wait for this note to finish sending before deleting it.')
    const note=this.db.prepare('SELECT block_id FROM study_notes WHERE id=?').get(id) as {block_id:number|null}|undefined
    if(note && note.block_id!==null && isRecallNote(id))throw new Error('This note belongs to a session. Edit it from the session instead.')
    this.db.prepare('DELETE FROM study_notes WHERE id=?').run(id)
    this.revisions.delete(id)
  }
  async save(input: NoteInput, sync: boolean): Promise<StudyNote> {
    // SQLite is committed before any vault operation can wait or fail.
    const saved=this.saveLocal(input),revision=(this.revisions.get(input.id)??0)+1
    this.revisions.set(input.id,revision)
    if(!sync || input.destination.kind==='none')return saved
    const snapshot:NoteInput=JSON.parse(JSON.stringify(input))
    // "Notes" and "Notes.md" name the same vault file. Queue their writes
    // together so simultaneous exports cannot read an old version and lose a note.
    let key=`removed:${snapshot.id}`
    if(snapshot.destination.kind==='obsidian'){
      try{key=resolve(snapshot.destination.vaultPath,noteFile(snapshot.destination.file)).toLowerCase()}
      catch{/* Optional vault destinations are reported below if invalid. */}
    }
    const previous=this.externalQueues.get(key)??Promise.resolve()
    this.pendingSaves++
    this.sendingNotes.set(input.id,(this.sendingNotes.get(input.id)??0)+1)
    const task=previous.then(async()=>{
      if(this.revisions.get(snapshot.id)!==revision)return
      try{
        if(snapshot.destination.kind!=='obsidian')throw new Error('This old destination is no longer supported. Choose Obsidian; your note is saved locally.')
        const link=await (this.externalWriter?this.externalWriter(snapshot):this.writeObsidian(snapshot))
        if(!this.db.open || this.revisions.get(snapshot.id)!==revision)return
        this.db.transaction(()=>{
          this.db.prepare("UPDATE study_notes SET status='synced',error=NULL,link=? WHERE id=?").run(link,snapshot.id)
          if(snapshot.blockId!==null)this.db.prepare('UPDATE blocks SET notes_link=? WHERE id=?').run(link,snapshot.blockId)
        })()
      }catch(err){
        if(this.db.open && this.revisions.get(snapshot.id)===revision)this.db.prepare("UPDATE study_notes SET status='failed',error=? WHERE id=?").run(err instanceof Error?err.message:String(err),snapshot.id)
      }
    })
    const settled=task.then(()=>undefined,()=>undefined);this.externalQueues.set(key,settled)
    try{await task;return this.db.open?this.get(input.id)!:saved}
    finally{this.pendingSaves--;const remaining=(this.sendingNotes.get(input.id)??1)-1;if(remaining)this.sendingNotes.set(input.id,remaining);else this.sendingNotes.delete(input.id);if(this.externalQueues.get(key)===settled)this.externalQueues.delete(key)}
  }
  private saveLocal(input: NoteInput): StudyNote {
    return this.db.transaction(() => {
      if (!/^[a-z0-9-]{1,80}$/i.test(input.id) || input.text.length > 150000 || input.title.length > 200 || (input.answer?.length ?? 0) > 20000 || input.image && (!/^data:image\/png;base64,[a-z0-9+/=]+$/i.test(input.image) || input.image.length > 8_000_000)) throw new Error('The note is too large or invalid.')
      validateStrokes(input.strokes)
      const old = this.db.prepare('SELECT item_id, block_id FROM study_notes WHERE id = ?').get(input.id) as { item_id: number; block_id: number | null } | undefined
      if (old && (old.item_id !== input.itemId || old.block_id !== null && old.block_id !== input.blockId)) throw new Error('This note belongs to another subject or session.')
      if (input.blockId !== null && !this.db.prepare('SELECT id FROM blocks WHERE id = ? AND item_id = ?').get(input.blockId, input.itemId)) throw new Error('The note does not match this session subject.')
      const previousLink = this.db.prepare('SELECT link FROM study_notes WHERE id = ?').get(input.id) as {link:string|null}|undefined
      this.db.prepare(`INSERT INTO study_notes (id,item_id,block_id,title,text,strokes,image,destination,updated_at,created_at,kind,answer) VALUES (@id,@itemId,@blockId,@title,@text,@strokes,@image,@destination,@now,@now,COALESCE(@kind,'note'),COALESCE(@answer,''))
        ON CONFLICT(id) DO UPDATE SET status=CASE WHEN title=excluded.title AND text=excluded.text AND strokes=excluded.strokes AND image IS excluded.image AND destination=excluded.destination AND status='synced' THEN status ELSE 'local' END,
        link=CASE WHEN destination=excluded.destination THEN link ELSE NULL END,
        block_id=excluded.block_id,title=excluded.title,text=excluded.text,strokes=excluded.strokes,image=excluded.image,destination=excluded.destination,updated_at=excluded.updated_at,kind=COALESCE(@kind,kind),answer=COALESCE(@answer,answer),error=NULL`).run({id:input.id,itemId:input.itemId,blockId:input.blockId,title:input.title,text:input.text,strokes:JSON.stringify(input.strokes),image:input.image,destination:JSON.stringify({ ...EMPTY_DESTINATION, ...input.destination }),now:new Date().toISOString(),kind:input.kind??null,answer:input.answer??null})
      const saved=this.get(input.id)!
      if(input.blockId!==null&&saved.link)this.db.prepare('UPDATE blocks SET notes_link=? WHERE id=?').run(saved.link,input.blockId)
      else if(input.blockId!==null && previousLink?.link)this.db.prepare('UPDATE blocks SET notes_link=NULL WHERE id=? AND notes_link=?').run(input.blockId,previousLink.link)
      return saved
    })()
  }
  private async safePath(vault: string, filename: string): Promise<string> {
    if (!vault) throw new Error('Choose your Obsidian vault folder in Settings or this note.')
    const root = await realpath(vault), target = resolve(root, noteFile(filename)), rel = relative(root, target)
    if (rel.startsWith('..') || resolve(root, rel) !== target) throw new Error('The file must stay inside the selected vault.')
    let cursor = root
    for (const part of rel.split(sep)) { cursor=join(cursor,part);try{if((await lstat(cursor)).isSymbolicLink())throw new Error('Choose a note without symbolic links or junctions inside the vault.')}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e} }
    return target
  }
  private async writeObsidian(note: NoteInput): Promise<string> {
    const d = note.destination, file = await this.safePath(d.vaultPath,d.file)
    await mkdir(dirname(file), { recursive: true })
    let existing='',existed=false;try{existing=await readFile(file,'utf8');existed=true}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
    let imageFile: string | undefined
    if (note.image) {
      imageFile = `A14Pomodoro-${note.id}.png`
      // Keep an existing attachment's name, including notes sent before the rename.
      const candidates=DATA_IDENTITY.drawingPrefixes.map(prefix=>`${prefix}-${note.id}.png`)
      const linked=candidates.find(name=>existing.includes(`](${name})`))
      if(linked)imageFile=linked
      else for(const name of candidates){try{const info=await lstat(join(dirname(file),name));if(info.isSymbolicLink())throw new Error('The drawing path is a symbolic link.');if(info.isFile()){imageFile=name;break}}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}}
      const imagePath = join(dirname(file),imageFile)
      try{if((await lstat(imagePath)).isSymbolicLink())throw new Error('The drawing path is a symbolic link.')}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
      await writeFile(imagePath, Buffer.from(note.image.split(',')[1], 'base64'))
    }
    const merged = mergeMarkdown(existing,note.id,note.title,withAnswer(note),d.heading,new Date().toLocaleDateString(),imageFile)
    const temporary = `${file}.focusrecall-${randomUUID()}.tmp`
    try {
      await writeFile(temporary,merged,{encoding:'utf8',flag:'wx'})
      // Detect another editor's changes during preparation. Atomic replacement
      // still cannot coordinate an uncooperative writer after this last check.
      let current:string|null=null
      try{current=await readFile(file,'utf8')}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}
      if(current!==(existed?existing:null))throw new Error('The Obsidian file changed while sending. Your note is saved locally. Try sending again.')
      await rename(temporary,file)
    } finally {try{await unlink(temporary)}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e}}
    return `obsidian://open?vault=${encodeURIComponent(d.vaultName || basename(resolve(d.vaultPath)))}&file=${encodeURIComponent(noteFile(d.file).replace(/\.md$/i,''))}`
  }
  async copy(note: NoteInput, image: boolean): Promise<void> { if (image && note.image) await clipboard.write([new ClipboardItem({ 'image/png': new Blob([Buffer.from(note.image.split(',')[1],'base64')],{type:'image/png'}) })]); else await clipboard.writeText(withAnswer(note)) }
}
