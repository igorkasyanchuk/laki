// F34, F35, A45: what an agent's window shows besides words (laki_show, laki show --view; alerts.ts popupShow puts it up
// and waits): files by a path or by words of their name (files; two pictures side by side: compare), a live page of its
// own (html), tables, charts and controls (ui, the UI kit's JSON) and a form whose answer comes back typed (form). What
// a caller may show is showFile.ts'; the window hears names and reads each file here by the popup's id (popupFile), the
// path checked again. Nothing here answers with a file's bytes or a path on the disk
import { randomUUID } from 'node:crypto'
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, sep } from 'node:path'
import { SHARED, writeAtomic } from '../shared/conn.ts'
import { askForm } from '../shared/askForm.ts'
import type { ShowKind, ShowRef, ShowWhat } from '../shared/showQueue.ts'
import { secretField } from '../shared/env.ts'
import { SHOW_ANSWER, SHOW_HTML_MAX } from '../shared/showBridge.ts'
import { kindOf, SCRATCH } from '../shared/storage.ts'
import { SHOW_FILES } from '../shared/workflow.ts'
import { UI_MAX } from '../shared/uiBlock.ts'
import { specOf } from '../shared/uiSpec.ts'
import { uiHtml } from '../shared/widgetUi.ts'
import { artifactList, walkFiles } from './artifacts.ts'
import { artDir } from './botWork.ts'
import { botIdOf } from './bots.ts'
import { dir } from './dir.ts'
import { state } from './core.ts'
import { readHere } from './files.ts'
import { chatShow } from './meters.ts'
import { hidden } from './phone.ts'
import { kindOfFile, type ShowCaller, showDenied, showFile, type ShownFile, showRoots } from './showFile.ts'

const FOUND = 8 // candidates named when more than one file matches
// you: your own terminal's, any file on this Mac by its path; ws: where its names are looked for
export type ShowBy = ShowCaller | { you: true; ws?: string }
export type ShowAsk = { files?: unknown; compare?: unknown; html?: unknown; ui?: unknown; form?: unknown }
export type Found = { file: string; at: string; size: number }
const isYou = (by: ShowBy): by is { you: true; ws?: string } => 'you' in by

// ---------- a file by its name: the storage folders the caller may show, newest first (never its worktree's thousands)
type Hit = { ref: string; path: string; at: number; size: number; kind: ShowKind; abs: string }
async function named(by: ShowBy): Promise<Hit[]> {
  const who = isYou(by) ? (by.ws ? { ws: by.ws } : undefined) : by
  if (!who) return []
  const own = 'ws' in who ? who.ws : undefined
  const id = 'chat' in who ? botIdOf(who.chat) : undefined
  const loose = 'chat' in who ? [join(dir, 'images'), ...(id ? [artDir(id)] : [])].filter(p => existsSync(p)).map(p => realpathSync(p)) : []
  const out: Hit[] = []
  for (const r of showRoots(who)) {
    if (r.storage && r.ws) for (const f of await artifactList(r.ws, true)) out.push({ ref: r.ws === own ? f.path : `${r.ws}:${f.path}`, path: f.path, at: f.at, size: f.size, kind: kindOfFile(f.path), abs: join(r.at, f.path) })
    else if (loose.includes(r.at))
      for (const path of (await walkFiles(r.at)).filter(p => !showDenied(p, true)))
        (st => st && out.push({ ref: path, path, at: st.mtimeMs, size: st.size, kind: kindOfFile(path), abs: join(r.at, path) }))(statSync(join(r.at, path), { throwIfNoEntry: false }))
  }
  return out.sort((a, b) => b.at - a.at)
}
// the whole name, else every word of it somewhere in the path; "latest": the newest screenshot
export function match<T extends { path: string; kind: ShowKind }>(q: string, files: T[]): T[] {
  const s = q.trim().toLowerCase()
  if (/^(the )?latest( (screenshot|picture|image))?$/.test(s)) {
    const pics = files.filter(f => f.kind === 'image')
    return (pics.filter(f => kindOf(f.path) === 'screenshots').length ? pics.filter(f => kindOf(f.path) === 'screenshots') : pics).slice(0, 1)
  }
  const whole = files.filter(f => basename(f.path).toLowerCase() === s)
  return whole.length ? whole : files.filter(f => s.split(/\s+/).every(w => f.path.toLowerCase().includes(w)))
}

const yours = (ref: string): ShownFile | undefined => {
  const st = isAbsolute(ref) ? statSync(ref, { throwIfNoEntry: false }) : undefined
  if (!st?.isFile()) return undefined
  const path = realpathSync(ref)
  // U57: nor one of a workspace Recording mode hides
  if (state.workspaces.some(w => hidden(w) && [w.storage, w.path].some(r => r && existsSync(r) && path.startsWith(realpathSync(r) + sep)))) return undefined
  // one of a workspace's: as its own agent shows it (a page gets its viewer)
  for (const w of state.workspaces)
    if (!w.archived && !w.host && [w.storage, w.path].some(r => r && existsSync(r) && path.startsWith(realpathSync(r) + sep)))
      try {
        return showFile({ ws: w.id }, path)
      } catch {} // an .env of it: yours to see all the same
  return { root: dirname(path), path, rel: basename(path), kind: kindOfFile(path) }
}
// one file, or what its name could be (several: nothing opens, the agent asks which)
async function resolve(by: ShowBy, ref: string, all: () => Promise<Hit[]>): Promise<ShownFile | Found[]> {
  const who = isYou(by) ? (by.ws ? { ws: by.ws } : undefined) : by
  const at = /^([\w.-]+):(?!\/\/)(.+)$/.exec(ref) // another workspace's, as a candidate names it
  let no: Error | undefined
  try {
    if (!who) throw new Error(`${ref}: no such file`)
    return showFile(who, at ? at[2] : ref, at?.[1])
  } catch (e) {
    no = e as Error
  }
  const y = isYou(by) ? yours(ref) : undefined
  if (y) return y
  if (isAbsolute(ref)) throw no
  const hits = match(ref, await all())
  if (hits.length === 1) return showFile(who!, hits[0].abs)
  if (!hits.length) throw no
  return hits.slice(0, FOUND).map(h => ({ file: h.ref, at: new Date(h.at).toISOString(), size: h.size }))
}

export const refOf = (f: ShownFile): ShowRef => (st => ({ name: basename(f.path), kind: f.kind, size: st.size, at: st.mtimeMs, ...(f.ws && { ws: f.ws, path: f.rel }), ...(f.wt && { wt: true as const }) }))(statSync(f.path))

// html: kept in the workspace's storage folder (scratch/show/<id>/: gone in a week), served as its artifacts are: the
// sandbox, an origin of its own. A link in the way (a boxed agent's scratch → elsewhere) is refused
function writePage(ws: string | undefined, id: string, html: string): ShownFile {
  const w = ws ? state.workspaces.find(x => x.id === ws) : undefined
  if (!w?.storage || w.host) throw new Error("html: a live page is kept in your workspace's storage folder, and there's none here. Send it as body instead (no script runs there)")
  mkdirSync(w.storage, { recursive: true })
  const root = realpathSync(w.storage)
  let at = root
  for (const seg of [SCRATCH, 'show', id]) {
    at = join(at, seg)
    if (lstatSync(at, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`html: ${SCRATCH}/show is a link: a real folder only`)
    mkdirSync(at, { recursive: true })
  }
  const path = join(at, 'index.html')
  writeAtomic(path, html, SHARED, { noFollow: root }) // S72: an index.html that's a link: replaced, never written through
  return { root, path, rel: [SCRATCH, 'show', id, 'index.html'].join('/'), kind: 'page', ws: w.id }
}

// a box in a ui asks for no secret either: its words as they're drawn, a template filled in from its data
function uiSecrets(spec: NonNullable<ReturnType<typeof specOf>>): string | undefined {
  const html = uiHtml(spec.ui, { data: spec.data, config: {} }, { full: true })
  const boxes = html.matchAll(/(?:<label class="k-field"><span>([^<]*)<\/span>)?<(?:input type="(?:text|number)"|textarea)([^>]*)>/g)
  return [...boxes].flatMap(([, label = '', at]) => [label, ...[...at.matchAll(/(?:name|placeholder|aria-label)="([^"]*)"/g)].map(m => m[1])]).find(secretField)
}

const jsonOf = (s: string): unknown => {
  try {
    return JSON.parse(s)
  } catch (e) {
    throw new Error(`form: not JSON (${(e as Error).message})`)
  }
}
// everything it shows, or the file it couldn't tell (found). asks: it waits for an answer by itself
export async function showWhat(o: ShowAsk, by: ShowBy, id: string): Promise<{ what: ShowWhat; refs: ShownFile[]; asks: boolean; title?: string } | { ask: string; found: Found[] }> {
  const wanted = (Array.isArray(o.files) ? o.files : o.files === undefined || o.files === '' ? [] : [o.files]).map(x => String(x ?? '').trim()).filter(Boolean)
  if (wanted.length > SHOW_FILES) throw new Error(`files: ${SHOW_FILES} at most`)
  let list: Promise<Hit[]> | undefined
  const all = () => (list ??= named(by))
  const refs: ShownFile[] = []
  for (const ref of wanted) {
    const f = await resolve(by, ref, all)
    if (Array.isArray(f)) return { ask: ref, found: f }
    if (f.kind === 'folder') throw new Error(`${ref}: a folder. laki show --open shows one in Finder`)
    refs.push(f)
  }
  if (o.compare === true && (refs.length !== 2 || refs.some(f => f.kind !== 'image'))) throw new Error('compare: exactly 2 pictures in files, before and after')
  const what: ShowWhat = { ...(o.compare === true && { compare: true as const }) }
  let asks = false
  if (o.html !== undefined && o.html !== '') {
    if (typeof o.html !== 'string' || Buffer.byteLength(o.html) > SHOW_HTML_MAX) throw new Error(`html: a page's text, ${SHOW_HTML_MAX >> 20} MB at most`)
    if (refs.length) throw new Error('html or files, not both in one window')
    refs.push(writePage(isYou(by) ? by.ws : 'ws' in by ? by.ws : undefined, id, o.html))
  }
  const files = refs.map(refOf)
  // a page that calls laki.answer waits for it: alone in its window, where the answer is shown to you before it goes
  if (files.length === 1 && files[0].kind === 'page' && files[0].ws && files[0].size <= SHOW_HTML_MAX && SHOW_ANSWER.test(readFileSync(refs[0].path, 'utf8'))) (files[0].live = true), (asks = true)
  if (files.length) what.files = files
  if (o.ui !== undefined && o.ui !== '') {
    const json = typeof o.ui === 'string' ? o.ui : JSON.stringify(o.ui)
    if (json.length > UI_MAX) throw new Error(`ui: ${UI_MAX >> 10} KB at most`)
    const spec = specOf(json)
    if (!spec) throw new Error("ui: not the UI kit's JSON (an element, or { ui, data }): laki_guide ui has checked examples")
    const s = uiSecrets(spec)
    if (s) throw new Error(`ui: its form asks for "${s}": a secret never comes back to an agent. Use laki_secret (laki secret request)`)
    what.ui = json
    if (/"run":|"do":"send"/.test(JSON.stringify(spec.ui))) asks = true // its controls, not a row of its data named run
  }
  if (o.form !== undefined && o.form !== '') {
    if (what.files?.[0]?.live) throw new Error('form or a page that answers, not both')
    const fields = askForm(typeof o.form === 'string' ? jsonOf(o.form) : o.form)
    // a choice's picture: one of the caller's own files, read by its place in refs as the others are
    for (const f of fields) for (const c of f.cards ?? []) {
      if (c.image === undefined) continue
      const pic = await resolve(by, String(c.image), all)
      if (Array.isArray(pic)) return { ask: String(c.image), found: pic }
      if (pic.kind !== 'image') throw new Error(`form: ${f.name}'s ${c.value}: its image isn't a picture`)
      c.image = refs.push(pic) - 1
    }
    what.form = fields
    asks = true
  }
  const title = what.files ? (what.compare ? `${files[0].name} and ${files[1].name}` : o.html ? undefined : files.length === 1 ? files[0].name : `${files.length} files`) : undefined
  return { what, refs, asks, ...(title && { title }) }
}

// U57: a laki alert's picture: one file by its path, what main can make a thumbnail of (nativeImage: PNG, JPEG), small
// enough for popupFile to read whole
export function alertImage(by: ShowBy, ref: unknown): ShownFile {
  const r = String(ref ?? '').trim()
  const f = isYou(by) ? yours(r) : showFile(by, r)
  if (!f) throw new Error(`image: ${r}: no such file (its whole path)`)
  if (!/\.(png|jpe?g)$/i.test(f.path)) throw new Error('image: a PNG or a JPEG')
  if (statSync(f.path).size > 10 << 20) throw new Error('image: 10 MB at most')
  return f
}

// ---------- the window reads them: by the popup and the file's place in it, what showFile says now
const up = new Map<string, { by: ShowBy; refs: ShownFile[] }>()
const UP = 40 // ponytail: in memory, the newest popups'; an older window's files say so
export function showKeep(id: string, by: ShowBy, refs: ShownFile[]) {
  if (!refs.length) return
  up.set(id, { by, refs })
  if (up.size > UP) up.delete(up.keys().next().value!)
}
export function popupFile(o: { id?: unknown; n?: unknown; media?: unknown }) {
  const p = up.get(String(o?.id ?? ''))
  const f = p?.refs[Number(o?.n)]
  if (!p || !f) throw new Error("this window's file isn't kept any more: ask for it again")
  const now = isYou(p.by) ? yours(f.path) : showFile(p.by, f.path)
  if (now?.path !== f.path) throw new Error(`${basename(f.path)}: not there any more`)
  return readHere(f.path, { media: o.media === true })
}

// U60: the last things shown, newest first, for ⌘K › Recently shown: where each file is, never its bytes. Opened again
// only to look at: a window of its own (a new id, in no popup's list), its files checked again by showFile, its choices,
// form and page's answer gone. ponytail: in memory, the last 20; a restart forgets them
const PAST = 20
type Past = { id: string; title: string; name: string; at: number; by: ShowBy; refs: ShownFile[]; body: string; compare?: true; ui?: string; asks?: string[] /* its form's questions */; tab?: string; ws?: string }
const past: Past[] = []
export function pastAdd(p: Past) {
  past.unshift(p)
  past.length = Math.min(past.length, PAST)
}
// A46: changed while it's up: what it shows now
export const pastSet = (id: string, o: Partial<Past>) => (p => void (p && Object.assign(p, o)))(past.find(x => x.id === id))
const pastHid = (p: Past) => (p.ws ? hidden(state.workspaces.find(w => w.id === p.ws)) : !!state.settings?.recording && 'chat' in p.by) || p.refs.some(f => hidden(state.workspaces.find(w => w.id === f.ws)))
export const showsRecent = () => past.filter(p => !pastHid(p)).map(p => ({ id: p.id, title: p.title, name: p.name, at: p.at, files: p.refs.map(f => basename(f.path)), ...(p.refs[0] && { kind: p.refs[0].kind }), ...(p.tab && { tab: p.tab }), ...(p.ws && { ws: p.ws }) }))
// tab: a chat's card asks (F39): one past a restart is found in what that tab's chat says it showed, its files by the names
// the agent gave ("latest" is another one by now; a name several have now: not it), as its own agent's
async function ofChat(tab: string, id: string): Promise<Past | undefined> {
  const t = state.tabs.find(x => x.id === tab)
  const s = t && chatShow(t.id, id)
  if (!s) return undefined
  const by = { ws: t.workspace }
  const refs: ShownFile[] = []
  for (const f of s.files) {
    const w = /^(the )?latest\b/i.test(f) ? undefined : await showWhat({ files: [f] }, by, id).catch(() => undefined) // gone, or not its to show
    if (w && !('found' in w)) refs.push(...w.refs)
  }
  return refs.length ? { id, title: s.title, name: t.name, at: 0, by, refs, body: '', tab: t.id, ws: t.workspace } : undefined
}
export async function showAgain(o: { id?: unknown; tab?: unknown }) {
  const p = past.find(x => x.id === o?.id) ?? (typeof o?.tab === 'string' ? await ofChat(o.tab, String(o.id)) : undefined)
  if (!p || pastHid(p)) throw new Error("it isn't kept any more: ask the agent to show it again")
  const gone: string[] = []
  const refs = p.refs.flatMap(f => {
    try {
      const now = isYou(p.by) ? yours(f.path) : showFile(p.by, f.path)
      if (now?.path === f.path) return [now]
    } catch {} // moved, deleted, or not its to show any more: named below
    gone.push(basename(f.path))
    return []
  })
  const body = p.body || (p.asks ?? []).map(q => `- ${q}`).join('\n')
  if (!refs.length && !body && !p.ui) throw new Error(`${gone.join(', ')}: not there any more`)
  const id = randomUUID().slice(0, 8)
  showKeep(id, p.by, refs)
  return { id, title: p.title, name: p.name, body, ...(refs.length && { files: refs.map(refOf) }), ...(p.compare && refs.length === 2 && { compare: true as const }), ...(p.ui && { ui: p.ui }), ...(p.tab && state.tabs.some(t => t.id === p.tab) && { tab: p.tab }), ...(p.ws && { ws: p.ws }), ...(gone.length && { gone }) }
}
