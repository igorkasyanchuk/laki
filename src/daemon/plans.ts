// Specs and brainstorms (on unless Settings › General › Pages turns them off: specsOn): a folder each, outside the
// repo and its worktrees, at <data>/plans/<project>/specs|brainstorms/<slug>/ (the project's folder kept as its `plans`). In it:
// spec.json (the app's editor: BlockNote's blocks and the title), README.md (the same as Markdown, what agents read;
// one newer than spec.json, written by someone else, is what the editor loads), files/ (what's pasted or drawn in it)
// and whatever Laki AI or an agent puts beside them (ideas.md, prototype-*.html, *.diagram.json): a brainstorm's output.
// The app's Specs page and a project's Specs tab; MCP's laki_plans, laki_plan_read, laki_plan_new, laki_plan_write.
// ponytail: a removed project's plans stay in <data>/plans (they're the user's documents); a project added again with
// the same id finds them
import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, utimesSync } from 'node:fs'
import { readJson, SHARED, writeAtomic } from '../shared/conn.ts' // SHARED: a spec's folder is the user's (opened, sent, committed outside Laki): 0644
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { PLAN_KINDS, type Plan, type PlanFile, type PlanKind, specsOn } from '../shared/types.ts'
import { findProject, save, slug, state } from './core.ts'
import { dir } from './dir.ts'
import { IMAGES, MEDIA_MAX } from './files.ts'
import { PDF_MAX, type PdfDoc, pdfOf } from './pdf.ts'
import { fileGone } from './unsavedFiles.ts'
import { urlKey, urlKeyOk } from './widgets.ts'

type Ref = { project: string; kind: PlanKind; slug: string }
const FOLDER: Record<PlanKind, string> = { spec: 'specs', brainstorm: 'brainstorms' }
const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/
const OWN = ['spec.json', 'README.md', '.chat.json', '.undo.json'] // the editor's and its chat's: never an agent's to write (README.md: planEdit's)
const WRITABLE = ['.md', '.html', '.txt', '.json', '.csv', '.svg', '.mmd'] // what laki_plan_write may make
const MAX_WRITE = 2 << 20
const MAX_TEXT = 2 << 20

// a bot's own pages (3.2): project `bot:<id>`, in <data>/bots/<id>/artifacts/docs, the same layout and checks; they need
// no Specs switch (only its editor) and no project. Who may name one: main.ts call() (its own bot's chat, or the window)
const BOT_REF = /^bot:([\w-]+)$/
const botRef = (ref: unknown) => (typeof ref === 'string' ? BOT_REF.exec(ref)?.[1] : undefined)
const idOf = (ref: string) => (botRef(ref) ? botRootOf(ref, false).id : findProject(ref).id)
function botRootOf(ref: string, make: boolean) {
  const id = botRef(ref)!
  if (!state.bots?.some(b => b.id === id)) throw new Error(`no bot ${id}`)
  const root = join(dir, 'bots', id, 'artifacts', 'docs')
  if (make) mkdirSync(root, { recursive: true, mode: 0o700 })
  return { id: ref, root }
}
const on = (ref?: unknown) => {
  if (!botRef(ref) && !specsOn(state.settings)) throw new Error('Specs & Brainstorms are off: turn them on in Settings › General › Pages')
}

// a project's plans folder: <data>/plans/<name>-<id> (just <id> when that's its name), made at its first plan and kept
function rootOf(ref: string, make: boolean): { root?: string } {
  // ponytail: a bot's page has no chat of its own (planOfChat's ids are a project's)
  if (botRef(ref)) return botRootOf(ref, make)
  const p = findProject(ref)
  if (p.kind) throw new Error('Terminals and Browsers have no specs')
  if (!p.plans && make) {
    const name = slug(p.name)
    p.plans = join(dir, 'plans', name && name !== p.id ? `${name}-${p.id}` : p.id)
    save()
  }
  return { root: p.plans }
}

function folderOf(o: Ref, make = false) {
  if (!PLAN_KINDS.includes(o.kind)) throw new Error(`kind: spec or brainstorm, not ${o.kind}`)
  if (!SLUG.test(String(o.slug))) throw new Error(`${o.slug}: not a spec's name`)
  const { root } = rootOf(o.project, make)
  const at = root && join(root, FOLDER[o.kind], o.slug)
  if (!at || (!make && !existsSync(at))) throw new Error(`no ${o.kind} ${o.slug} in ${o.project}`)
  return at
}

// a path in the plan's folder, links followed (as core's inside does for a workspace); a brief's too (briefs.ts)
export function inside(folder: string, rel: string) {
  const abs = resolve(folder, String(rel ?? ''))
  if (abs.startsWith(folder + sep))
    try {
      let up = abs
      while (!lstatSync(up, { throwIfNoEntry: false })) up = dirname(up)
      const root = realpathSync(folder)
      const real = realpathSync(up)
      if (real === root || real.startsWith(root + sep)) return abs
    } catch {}
  throw new Error(`${rel}: not a path in the ${basename(folder)} folder`)
}

const read = (f: string) => {
  try {
    return readFileSync(f, 'utf8')
  } catch {
    return null
  }
}
const mtime = (f: string) => statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0

// the editor's doc, if it's there and reads
function docOf(folder: string): { title?: string; blocks?: unknown[] } | null {
  const d = readJson(join(folder, 'spec.json'))
  return d && typeof d === 'object' && Array.isArray(d.blocks) ? d : null
}
const headOf = (md: string | null) => md?.match(/^#\s+(.+)$/m)?.[1].trim()

// every file but the editor's own, hidden ones and their folders left out, newest first (500 at most)
function filesOf(folder: string): PlanFile[] {
  const out: PlanFile[] = []
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.') || out.length >= 500) continue
      const abs = join(d, e.name)
      const path = relative(folder, abs)
      if (e.isDirectory()) walk(abs)
      else if (e.isFile() && !OWN.includes(path) && !path.endsWith('.tmp')) {
        const st = statSync(abs)
        out.push({ path, size: st.size, at: st.mtimeMs })
      }
    }
  }
  walk(folder)
  return out.sort((a, b) => b.at - a.at)
}

// README.md newer than the editor's doc by a second, or no doc: someone else wrote it (an agent, planEdit), and it's the truth
const outsideOf = (folder: string, doc: unknown) => !doc || mtime(join(folder, 'README.md')) > mtime(join(folder, 'spec.json')) + 1000
function planOf(project: string, kind: PlanKind, s: string, folder: string, doc = docOf(folder)): Plan {
  const md = read(join(folder, 'README.md'))
  const boxes = md?.match(/^\s*[-*] \[[ xX]\]/gm) ?? [] // its checklists: how far along it is
  const title = (outsideOf(folder, doc) && headOf(md)) || doc?.title || headOf(md) || s
  return { project, kind, slug: s, title, at: Math.max(mtime(join(folder, 'spec.json')), mtime(join(folder, 'README.md'))), path: folder, files: filesOf(folder).length, ...(boxes.length && { steps: [boxes.filter(b => !b.includes('[ ]')).length, boxes.length] as [number, number] }) }
}

// Recording mode: a private project's specs are none (its list, one opened, a file of it), as its workspaces are
const veiled = (project: string) => !!state.settings?.recording && !!state.projects.find(p => p.id === project)?.private
const unveiled = (o: Ref) => {
  if (veiled(idOf(o.project))) throw new Error(`no ${o.kind} ${o.slug} in ${o.project}`)
}

export function planList(o: { project?: string } = {}): Plan[] {
  on(o.project)
  const out: Plan[] = []
  for (const p of botRef(o.project) ? [{ id: o.project!, plans: botRootOf(o.project!, false).root }] : o.project ? [findProject(o.project)] : state.projects) {
    if (!p.plans || veiled(p.id)) continue
    for (const kind of PLAN_KINDS) {
      const at = join(p.plans, FOLDER[kind])
      for (const e of existsSync(at) ? readdirSync(at, { withFileTypes: true }) : []) if (e.isDirectory() && SLUG.test(e.name)) out.push(planOf(p.id, kind, e.name, join(at, e.name)))
    }
  }
  return out.sort((a, b) => b.at - a.at)
}

// a new one: a folder named by its title, README.md with it and text (a template's, or none: empty)
export function planNew(o: { project: string; kind: PlanKind; title?: string; text?: string }): Plan {
  on(o.project)
  const title = String(o.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 200) || (o.kind === 'brainstorm' ? 'Untitled brainstorm' : 'Untitled spec')
  if (!PLAN_KINDS.includes(o.kind)) throw new Error(`kind: spec or brainstorm, not ${o.kind}`)
  const s = freshSlug(join(rootOf(o.project, true).root!, FOLDER[o.kind]), title, o.kind)
  const folder = folderOf({ ...o, slug: s }, true)
  writeAtomic(join(folder, 'README.md'), `# ${title}\n\n${typeof o.text === 'string' && o.text.trim() ? `${o.text.trim()}\n` : ''}`, SHARED)
  return planOf(idOf(o.project), o.kind, s, folder)
}

// A23: a page into a project (a bot's page handed to work): README.md, spec.json, files/ and its outputs, under a fresh
// slug; never its chat, undo or history (hidden ones), never a link; UPLOAD_MAX a file, COPY_MAX in all, checked before
// a copy. The source stays
const COPY_MAX = 50 << 20
// its files to copy (want: only these; one of them a link: refused, not left out), each read by a real path in the folder
function sized(src: string, want?: (rel: string) => boolean) {
  const files: string[] = []
  let total = 0
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const abs = join(d, e.name)
      const rel = relative(src, abs)
      if (want && e.isSymbolicLink() && (rel === 'files' || want(rel))) throw new Error(`${rel}: a link, not a file: nothing is copied`)
      if (e.name.startsWith('.') || e.isSymbolicLink() || e.name.endsWith('.tmp')) continue
      if (e.isDirectory()) walk(abs)
      else if (e.isFile() && (!want || want(rel))) {
        const size = statSync(inside(src, rel)).size
        if (size > UPLOAD_MAX) throw new Error(`${rel}: over ${UPLOAD_MAX >> 20} MB`)
        if ((total += size) > COPY_MAX) throw new Error(`over ${COPY_MAX >> 20} MB in all`)
        files.push(rel)
      }
    }
  }
  walk(src)
  return files
}
const copyAll = (src: string, to: string, files: string[]) => files.forEach(f => (mkdirSync(dirname(join(to, f)), { recursive: true }), copyFileSync(join(src, f), join(to, f))))
export function planCopy(o: { page?: Partial<Ref>; to?: string; kind?: PlanKind }): Plan { // page, not from: from is who calls (GATES)
  const from = { project: String(o.page?.project ?? ''), kind: o.page?.kind as PlanKind, slug: String(o.page?.slug ?? '') }
  on(from.project)
  unveiled(from)
  const src = folderOf(from)
  if (typeof o.to !== 'string' || !o.to || botRef(o.to)) throw new Error("to: a project (its id or name)")
  on(o.to)
  const kind = o.kind ?? from.kind
  if (!PLAN_KINDS.includes(kind)) throw new Error(`kind: spec or brainstorm, not ${kind}`)
  const files = sized(src)
  const s = freshSlug(join(rootOf(o.to, true).root!, FOLDER[kind]), planOf(idOf(from.project), from.kind, from.slug, src).title, kind)
  const to = folderOf({ project: o.to, kind, slug: s }, true)
  copyAll(src, to, files)
  return planOf(idOf(o.to), kind, s, to)
}

// F69: a brainstorm turned into a spec of its project: its text, what's pasted or drawn in it and its diagrams (F93: a .mmd
// and a .svg beside it too; include: its other files you picked, each one filesOf lists) under a
// fresh slug, a line naming where it came from at the end; the brainstorm stays as it was (its ideas and prototypes there)
const PROMOTED = /^[^/\\]+\.(?:diagram\.json|mmd|svg)$/i
export function planPromote(o: { project: string; slug: string; title?: string; include?: string[] }): Plan {
  on(o.project)
  const from: Ref = { project: o.project, kind: 'brainstorm', slug: o.slug }
  unveiled(from)
  const src = folderOf(from)
  if (o.include !== undefined && !Array.isArray(o.include)) throw new Error('include: a list of its files')
  const there = new Set(o.include?.length ? filesOf(src).map(f => f.path) : [])
  const also = new Set((o.include ?? []).map(f => (typeof f === 'string' && there.has(f) ? f : (() => { throw new Error(`include: no file ${String(f)} in it`) })())))
  const files = sized(src, f => f === 'README.md' || f.startsWith(`files${sep}`) || PROMOTED.test(f) || also.has(f))
  const id = idOf(o.project)
  const was = planOf(id, 'brainstorm', o.slug, src).title
  const title = String(o.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 200) || was
  const md = read(join(src, 'README.md')) ?? ''
  const text = (headOf(md) ? md.replace(/^#\s+.+$/m, () => `# ${title}`) : `# ${title}\n\n${md}`).trimEnd()
  const s = freshSlug(join(rootOf(o.project, true).root!, FOLDER.spec), title, 'spec')
  const to = folderOf({ project: o.project, kind: 'spec', slug: s }, true)
  copyAll(src, to, files.filter(f => f !== 'README.md'))
  writeAtomic(join(to, 'README.md'), `${text}\n\n## Source\n\nThe brainstorm [${was.replace(/[[\]]/g, '')}](laki://specs/${[id, 'brainstorm', o.slug].map(encodeURIComponent).join('/')}).\n`, SHARED)
  return planOf(id, 'spec', s, to)
}

// A23: a task's spec (bots.ts botsView, each view): its title and ticked items, or none when it's gone. ponytail: read
// again after BRIEF_MS, not on each view (a change shows up to 2 s late)
const BRIEF_MS = 2000
const briefs = new Map<string, { at: number; v: ReturnType<typeof briefOf> }>()
export function planBrief(project: string, slug: string) {
  const k = `${project}/${slug}`
  const had = briefs.get(k)
  if (had && Date.now() - had.at < BRIEF_MS) return had.v
  const v = briefOf(project, slug)
  if (briefs.size > 500) briefs.clear()
  briefs.set(k, { at: Date.now(), v })
  return v
}
function briefOf(project: string, slug: string) {
  try {
    const p = planOf(findProject(project).id, 'spec', slug, folderOf({ project, kind: 'spec', slug }))
    return { title: p.title, ...(p.steps && { steps: p.steps }) }
  } catch {
    return undefined
  }
}
// a spec's ref as a task names it ({ project, slug } or "project/slug"): there, or refused
export function specRef(v: unknown) {
  const [project, slug] = typeof v === 'string' ? v.split('/') : [String((v as Ref | null)?.project ?? ''), String((v as Ref | null)?.slug ?? '')]
  if (!project || !slug || !planBrief(project, slug)) throw new Error(`spec: no spec ${String(slug)} in ${String(project)}`)
  return { project: findProject(project).id, slug }
}

// a new folder's name in parent: its title's slug (fallback: none), made unique with a number (a brief's too)
export function freshSlug(parent: string, title: string, fallback: string) {
  const base = slug(title) || fallback
  let s = base
  for (let n = 2; existsSync(join(parent, s)); n++) s = `${base}-${n}`
  return s
}

// one to open: the editor's doc, README.md (outside: newer than the doc, or no doc: the editor loads it), its files
export function planGet(o: Ref) {
  on(o.project)
  unveiled(o)
  const folder = folderOf(o)
  const doc = docOf(folder)
  const markdown = read(join(folder, 'README.md')) ?? ''
  const id = idOf(o.project)
  // readmeAt: README.md's time (the page loads it again as it moves); undo: planEdit's change can be taken back (since when)
  return { plan: planOf(id, o.kind, o.slug, folder, doc), doc, markdown, outside: outsideOf(folder, doc), readmeAt: mtime(join(folder, 'README.md')), undo: mtime(join(folder, '.undo.json')) || undefined, files: filesOf(folder), key: urlKey(planScope(id, o.kind, o.slug)) } // key: its prototypes' pages
}
const planScope = (project: string, kind: string, slug: string) => `plan:${project}/${kind}/${slug}`

// the editor's save: its blocks and title, and README.md from its Markdown. seen: README.md's time as the editor last
// had it: a newer one (an agent's or planEdit's change meanwhile) is never written over, the page asks which to keep.
// keepUndo: the page's own save of what planEdit wrote (not the user's edit, which ends that undo)
export function planSave(o: Ref & { title?: string; blocks: unknown[]; markdown?: string; seen?: number; keepUndo?: boolean }) {
  on(o.project)
  if (!Array.isArray(o.blocks)) throw new Error('blocks: a list')
  const folder = folderOf(o)
  const readme = join(folder, 'README.md')
  if (typeof o.seen === 'number' && mtime(readme) > o.seen) throw new Error('README.md changed outside the editor')
  const title = cleanTitle(o.title) || o.slug
  writeAtomic(join(folder, 'spec.json'), JSON.stringify({ title, blocks: o.blocks }), SHARED)
  writeAtomic(readme, `# ${title}\n\n${String(o.markdown ?? '').trim()}\n`, SHARED)
  if (!o.keepUndo) rmSync(join(folder, '.undo.json'), { force: true })
  return { ...planOf(idOf(o.project), o.kind, o.slug, folder), readmeAt: mtime(readme) }
}
const cleanTitle = (t: unknown) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)

// Laki AI's or an agent's change to the spec or brief itself (laki_plan_edit, `laki plan edit`): README.md's body with
// each edit's find (there exactly once) replaced, or all of it as text; a new title. What it was (the doc and README.md)
// is kept as .undo.json until the user's next edit of their own: planUndo. The open page loads it at once
export function planEdit(o: Ref & { edits?: { find: string; replace: string }[]; text?: string; title?: string }) {
  on(o.project)
  const folder = folderOf(o)
  const readme = join(folder, 'README.md')
  const md = read(readme) ?? ''
  let body = typeof o.text === 'string' ? o.text.replace(/^\s*#\s+.*\n+/, '') : md.replace(/^#\s+.*\n+/, '')
  for (const e of Array.isArray(o.edits) ? o.edits : []) {
    const find = String(e?.find ?? '')
    const n = find ? body.split(find).length - 1 : 0
    if (n !== 1) throw new Error(`${JSON.stringify(find.slice(0, 80))} is ${n ? `there ${n} times: give more of the text around it` : 'not in it: read it again (it may have changed), and copy the text exactly'}`)
    body = body.replace(find, () => String(e.replace ?? ''))
  }
  const next = `# ${cleanTitle(o.title) || headOf(md) || docOf(folder)?.title || o.slug}\n\n${body.trim()}\n`
  if (Buffer.byteLength(next) > MAX_WRITE) throw new Error('over 2 MB')
  if (next === md) return { changed: false, folder }
  const undo = join(folder, '.undo.json')
  if (!existsSync(undo)) writeAtomic(undo, JSON.stringify({ doc: docOf(folder), markdown: md }), SHARED) // several edits in a row: back to before the first
  writeAtomic(readme, next, SHARED)
  const newer = new Date(Math.max(Date.now(), mtime(join(folder, 'spec.json')) + 1500)) // past planGet's outside, whenever the editor last saved
  utimesSync(readme, newer, newer)
  return { changed: true, folder }
}

// the page's Undo of planEdit's changes: the doc and README.md as they were before the first of them
export function planUndo(o: Ref) {
  on(o.project)
  const folder = folderOf(o)
  const was = readJson(join(folder, '.undo.json'))
  if (!was || typeof was.markdown !== 'string') throw new Error('nothing to undo')
  if (was.doc) writeAtomic(join(folder, 'spec.json'), JSON.stringify(was.doc), SHARED)
  else rmSync(join(folder, 'spec.json'), { force: true })
  writeAtomic(join(folder, 'README.md'), was.markdown, SHARED)
  rmSync(join(folder, '.undo.json'), { force: true })
  return planGet(o)
}

// the page's Delete of one of its files (a brainstorm's output, an attachment), after its confirm: never the editor's own
export function planFileRm(o: Ref & { path: string }) {
  on(o.project)
  const folder = folderOf(o)
  const abs = inside(folder, String(o.path ?? '').trim())
  if (OWN.includes(relative(folder, abs)) || !statSync(abs, { throwIfNoEntry: false })?.isFile()) throw new Error(`${o.path}: not a file of it to delete`)
  rmSync(abs)
}

// a file of it: text (2 MB at most), an image as a data URL (10 MB), else its size
export function planFile(o: Ref & { path: string }) {
  on(o.project)
  unveiled(o)
  return fileIn(folderOf(o), o.path)
}
// U308: an attachment of it, to open in Laki: where it is, its size and kind (by its name), and what its viewer draws: a
// PDF's pages (a Mac's), a picture's, a video's or a sound's bytes up to MEDIA_MAX. None of it: macOS's Quick Look, or Finder
const MEDIA: Record<string, readonly ['image' | 'video' | 'audio', string]> = { // IMAGES beside it, as it's asked: files.ts may not be loaded yet here
  mp4: ['video', 'video/mp4'], m4v: ['video', 'video/mp4'], mov: ['video', 'video/quicktime'], webm: ['video', 'video/webm'],
  mp3: ['audio', 'audio/mpeg'], m4a: ['audio', 'audio/mp4'], wav: ['audio', 'audio/wav'], ogg: ['audio', 'audio/ogg'], flac: ['audio', 'audio/flac'],
}
export async function planFilePath(o: Ref & { path: string }): Promise<{ path: string; size: number; kind: 'pdf' | 'image' | 'video' | 'audio' | 'file'; pdf?: PdfDoc; src?: string }> {
  on(o.project)
  unveiled(o)
  const folder = folderOf(o)
  const rel = String(o.path ?? '')
  const abs = inside(folder, rel)
  if (!relative(folder, abs).startsWith(`files${sep}`)) throw new Error(`${rel}: not one of its files/`)
  const st = lstatSync(abs, { throwIfNoEntry: false })
  if (!st?.isFile()) throw new Error(`${rel} isn't there${st ? ' as a file' : ': moved or deleted?'}`) // a link isn't followed
  const ext = extname(abs).slice(1).toLowerCase()
  const at = { path: abs, size: st.size }
  if (ext === 'pdf') return { ...at, kind: 'pdf', ...(process.platform === 'darwin' && st.size <= PDF_MAX && { pdf: await pdfOf(abs, st).catch(() => undefined) }) } // one it can't draw: Quick Look says why
  const m = IMAGES[ext] ? (['image', IMAGES[ext]] as const) : MEDIA[ext]
  return m ? { ...at, kind: m[0], ...(st.size <= MEDIA_MAX && { src: `data:${m[1]};base64,${readFileSync(abs).toString('base64')}` }) } : { ...at, kind: 'file' }
}
// a file in folder (a plan's, a brief's), its path checked
export function fileIn(folder: string, path: string) {
  const abs = inside(folder, path)
  const st = statSync(abs)
  if (!st.isFile()) throw new Error(`${path} isn't a file`)
  const mime = IMAGES[extname(abs).slice(1).toLowerCase()]
  if (mime) return st.size > 10 << 20 ? { size: st.size } : { size: st.size, image: `data:${mime};base64,${readFileSync(abs).toString('base64')}` }
  const buf = readFileSync(abs).subarray(0, MAX_TEXT)
  return buf.subarray(0, 8000).includes(0) ? { size: st.size } : { size: st.size, text: buf.toString('utf8'), cut: st.size > MAX_TEXT || undefined }
}

// what's pasted, dropped or drawn in the editor (base64): files/<random>-<name>, the path for its block
export function planUpload(o: Ref & { name: string; data: string }) {
  on(o.project)
  return uploadIn(folderOf(o), o.name, o.data)
}
// a pasted or dropped file into folder's files/ (a plan's, a brief's): its name made safe, its path checked
export const UPLOAD_MAX = 10 << 20
export function uploadIn(folder: string, name0: unknown, data: unknown) {
  const raw = String(name0 ?? '')
  const ext = extname(raw).replace(/[^\w.]+/g, '') // kept on its own: a name with no Latin letter (звіт.pdf) is all dashes, and what opens it goes by this
  const name = `${raw.slice(0, raw.length - extname(raw).length).replace(/[^\w.-]+/g, '-').replace(/^[-.]+/, '') || 'file'}${ext}`.slice(-80)
  const path = `files/${Date.now().toString(36)}-${name}`
  const b64 = String(data ?? '')
  if (b64.length > Math.ceil(UPLOAD_MAX / 3) * 4 + 4) throw new Error('a file up to 10 MB') // before it's decoded
  const buf = Buffer.from(b64, 'base64')
  if (buf.length > UPLOAD_MAX) throw new Error('a file up to 10 MB')
  writeAtomic(inside(folder, path), buf, SHARED)
  return { path }
}

// an agent's or Laki AI's output (a brainstorm's ideas, a prototype, a diagram): a text file of WRITABLE's kinds, never
// the editor's own (spec.json, README.md: the brief is the user's)
const diagramOk = (text: string) => {
  try {
    const d = JSON.parse(text)
    return !!d && typeof d === 'object' && Array.isArray(d.nodes) && (d.edges === undefined || Array.isArray(d.edges))
  } catch {
    return false
  }
}
export function planWrite(o: Ref & { path: string; text: string }) {
  on(o.project)
  const folder = folderOf(o)
  const abs = inside(folder, String(o.path ?? '').trim())
  const rel = relative(folder, abs) // ./README.md and x/../spec.json are the editor's too
  if (OWN.includes(rel)) throw new Error(`${rel} is the user's (the editor's); write another file beside it`)
  if (!WRITABLE.includes(extname(rel).toLowerCase())) throw new Error(`${rel}: only ${WRITABLE.join(' ')} files; see laki_guide('brainstorm')`)
  const text = String(o.text ?? '')
  if (Buffer.byteLength(text) > MAX_WRITE) throw new Error('over 2 MB')
  if (/\.diagram\.json$/i.test(rel) && !diagramOk(text)) throw new Error(`${rel}: not a diagram ({"kind", "nodes": [...], "edges": [...]}); see laki_guide('diagram')`) // A21: one the editor can't draw
  writeAtomic(abs, text, SHARED)
  return { path: rel, folder }
}

// a chat's id (shared/plans.ts planChat): its spec or brainstorm, folder and file (daemon/ai.ts keeps the chat there)
export function planOfChat(id: string) {
  const m = /^plan:([\w.-]+)\/(spec|brainstorm)\/([\w-]+)$/.exec(id)
  if (!m) throw new Error(`no chat ${id}`)
  on()
  const ref: Ref = { project: m[1], kind: m[2] as PlanKind, slug: m[3] }
  const folder = folderOf(ref)
  return { ...ref, folder, file: join(folder, '.chat.json') }
}

// the app's Delete, after its confirm (never MCP's nor Laki AI's): the folder and everything in it
export function planRm(o: Ref) {
  on(o.project)
  const at = folderOf(o)
  rmSync(at, { recursive: true, force: true })
  fileGone(join(at, '.chat.json')) // R192: one that couldn't be saved, its chat ended and let go of since (ai.ts aiTick): never written again
}

// GET /plan/<project>/<kind>/<slug>/<file>.html?key=…: a prototype's page in the app's sandboxed frame, with the CSP
// a JS widget's page has (an origin of its own, inline scripts and styles, images and fonts as data:, else the system's
// fonts; no requests out: not even an image, which would carry its URL's key, nor a font from the web): it never reaches the app, the daemon or the user's files
export function planPage(path: string, query: URLSearchParams): { code: number; headers: Record<string, string>; body: string } {
  const bad = (code: number, body: string) => ({ code, headers: { 'content-type': 'text/plain' }, body })
  const m = /^\/plan\/([\w.%-]+)\/(spec|brainstorm)\/([\w-]+)\/(.+\.html?)$/.exec(path) // %: a bot's ref, bot%3A<id> (A22)
  const id = (() => {
    try {
      return m && idOf(decodeURIComponent(m[1])) // a bot's: bot:<id>, as planGet made its key
    } catch {
      return undefined
    }
  })()
  if (!m || !id || !urlKeyOk(query.get('key'), planScope(id, m[2], m[3]))) return bad(401, 'bad key') // this plan's own key
  let body: string
  try {
    const file = planFile({ project: decodeURIComponent(m[1]), kind: m[2] as PlanKind, slug: m[3], path: decodeURIComponent(m[4]) })
    if (file.text === undefined) throw new Error('not text')
    body = file.text
  } catch {
    return bad(404, 'no such page')
  }
  return {
    code: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:",
      'cache-control': 'no-store',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
    },
    body,
  }
}
