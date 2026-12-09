// Brief (Labs, settings.briefs; shared/brief.ts): a page the user writes and sends to an agent. A folder each in the
// workspace's storage folder: <storage>/briefs/<slug>/ with brief.json (the title, the editor's blocks, when saved and
// sent), README.md (the same as Markdown: what the agent reads) and files/ (pasted or dropped). plans.ts' code for the
// slug, the uploads and the path checks, given this root. The user's alone (GATES). Not for a workspace on an SSH host
// or in the cloud: its agent can't read this Mac's storage folder (briefList says so, the button hides)
// ponytail: the editor always loads brief.json; README.md is written from it on every save, and one changed by someone
// else is never read back. An agent changes one only through briefCheck (an item of its checklist done or not)
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { readJson, SHARED, writeAtomic } from '../shared/conn.ts'
import { BRIEF, type BriefItem, briefsOn } from '../shared/brief.ts'
import { broadcast, findWs, state } from './core.ts'
import { fileIn, freshSlug, inside, uploadIn } from './plans.ts'
import { storageOf } from './storage.ts'

const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/
// rev, ticks: briefCheck's count, and each item it set by block id (its checked, the rev it came with), for a save from
// a page that hadn't heard of it (briefSave's rev: the page's)
type Doc = { title: string; blocks: unknown[]; saved: number; sent?: { at: number; tab: string }; rev?: number; ticks?: Record<string, [boolean, number]> }
type Blk = { id?: string; type?: string; props?: Record<string, unknown>; content?: unknown; children?: unknown[] }
const NOT_HERE = "on an SSH host or in the cloud: its agent can't read this Mac's files"

// the workspace's briefs folder (made), or why there's none
function rootOf(ws: string): string {
  if (!briefsOn(state.settings)) throw new Error(`${BRIEF} in the tab bar is off: turn it on in Settings › General › Pages`)
  const w = findWs(ws)
  const at = storageOf(w)
  if (!at) throw new Error(`${w.name ?? w.id} is ${NOT_HERE}`)
  mkdirSync(join(at, 'briefs'), { recursive: true }) // inside's realpath needs it there
  return join(at, 'briefs')
}
const folderOf = (ws: string, id: unknown) => {
  if (!SLUG.test(String(id))) throw new Error(`${String(id)}: not a ${BRIEF.toLowerCase()}'s name`)
  const root = rootOf(ws)
  const at = inside(root, String(id))
  if (!existsSync(join(at, 'brief.json'))) throw new Error(`no ${BRIEF.toLowerCase()} ${String(id)}`)
  return at
}
const docOf = (folder: string): Doc => (d => (d && Array.isArray(d.blocks) ? d : { title: '', blocks: [], saved: 0 }))(readJson(join(folder, 'brief.json')))
const write = (folder: string, d: Doc) => writeAtomic(join(folder, 'brief.json'), JSON.stringify(d), SHARED)
// its checklist's items in document order, nested ones too (as specmd.ts writes README.md), and their text
const checks = (blocks: unknown, out: Blk[] = []): Blk[] => {
  for (const b of Array.isArray(blocks) ? (blocks as Blk[]) : []) {
    if (b?.type === 'checkListItem') out.push(b)
    checks(b?.children, out)
  }
  return out
}
const textOf = (c: unknown): string => (typeof c === 'string' ? c : Array.isArray(c) ? c.map(i => (i?.type === 'link' ? textOf(i.content) : typeof i?.text === 'string' ? i.text : '')).join('') : '')
const progressOf = (blocks: unknown) => (c => ({ done: c.filter(b => b.props?.checked === true).length, total: c.length }))(checks(blocks))
const itemOf = (id: string, d: Doc): BriefItem => ({ id, title: d.title || id, modified: d.saved, ...(d.sent && { sent: d.sent }), ...(p => p.total && p)(progressOf(d.blocks)) })

// newest first; a workspace whose agent can't read them: none, and why
export function briefList(o: { ws: string }): { list: BriefItem[]; notHere?: string } {
  let root: string
  try {
    root = rootOf(o.ws)
  } catch (e) {
    if (String((e as Error).message).includes(NOT_HERE)) return { list: [], notHere: NOT_HERE }
    throw e
  }
  const ids = existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter(e => e.isDirectory() && SLUG.test(e.name) && existsSync(join(root, e.name, 'brief.json'))) : []
  return { list: ids.map(e => itemOf(e.name, docOf(join(root, e.name)))).sort((a, b) => b.modified - a.modified) }
}
// brief.json as saved (README.md is never read back): its own title ('' for none), the blocks, its folder
export function briefRead(o: { ws: string; id: string }) {
  const folder = folderOf(o.ws, o.id)
  const d = docOf(folder)
  return { ...itemOf(o.id, d), title: d.title, blocks: d.blocks, path: folder, rev: d.rev ?? 0 }
}
// the editor's save: a new one (no id) gets a folder named by its title; README.md written from its Markdown. rev: the
// last briefCheck the page heard of; one it hadn't wins over the page's checkbox (its block's checked set, the Markdown's
// line flipped too)
export function briefSave(o: { ws: string; id?: string; title: string; blocks: unknown[]; markdown: string; rev?: number }) {
  if (!Array.isArray(o.blocks)) throw new Error('blocks: a list')
  const title = String(o.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  const root = rootOf(o.ws)
  const id = o.id === undefined ? freshSlug(root, title, 'brief') : String(o.id)
  const folder = o.id === undefined ? inside(root, id) : folderOf(o.ws, id)
  const was = o.id === undefined ? undefined : docOf(folder)
  let md = String(o.markdown ?? '').trim()
  const items = checks(o.blocks)
  for (const [k, [done, rev]] of Object.entries(was?.ticks ?? {})) {
    const n = items.findIndex(b => b.id === k)
    if (rev <= Number(o.rev ?? 0) || n < 0 || (items[n].props?.checked === true) === done) continue
    items[n].props = { ...items[n].props, checked: done }
    md = flip(md, n, done, items.length)
  }
  write(folder, { title, blocks: o.blocks, saved: Date.now(), ...(was?.sent && { sent: was.sent }), ...(was?.rev && { rev: was.rev, ticks: was.ticks }) })
  writeAtomic(join(folder, 'README.md'), `# ${title || BRIEF}\n\n${md}\n`, SHARED)
  return { id, path: folder, ...(was?.rev && { rev: was.rev }) }
}
// README.md's nth checklist line (`- [ ]`, `- [x]`, outside a code block) set to done
// ponytail: the daemon can't write README.md from the blocks (specmd.ts is the renderer's), so the line is flipped in
// place; a paragraph of the user's that starts with "- [ ] " would count as one: then it's left as it is (total differs)
function flip(md: string, n: number, done: boolean, total: number) {
  const lines = md.split('\n')
  const at: number[] = []
  let fence = false
  lines.forEach((l, i) => ((fence = /^\s*```/.test(l) ? !fence : fence), !fence && /^\s*- \[[ xX]\] /.test(l) && at.push(i)))
  if (at.length !== total) return md
  lines[at[n]] = lines[at[n]].replace(/^(\s*- \[)[ xX]\]/, `$1${done ? 'x' : ' '}]`)
  return lines.join('\n')
}
// the spec sent last in a workspace (briefCheck's without an id)
const lastSent = (ws: string) => {
  const sent = briefList({ ws }).list.filter(b => b.sent).sort((a, b) => b.sent!.at - a.sent!.at)[0]
  if (!sent) throw new Error(`no ${BRIEF.toLowerCase()} sent in this workspace yet`)
  return sent.id
}
// an item of its checklist done (or not: done false), by its number (1 up, nested ones counted, in order) or the start
// of its text (case aside; one that is all of it wins; more: refused, each named). An agent's, in its own workspace
// (main.ts agentNo), or the user's: brief.json's block, README.md's line, an open page told (ev brief: it ticks the box,
// keeping what's typed). It never makes, renames or deletes one, nor touches another block
export function briefCheck(o: { ws?: string; id?: string; item: string | number; done?: boolean }) {
  if (!o.ws) throw new Error('which workspace? (laki spec … --ws <workspace>, or from its agent\'s tab)')
  const ws = findWs(String(o.ws)).id // main.ts: an agent's own when unset
  const id = o.id === undefined || o.id === '' ? lastSent(ws) : String(o.id)
  const folder = folderOf(ws, id)
  const d = docOf(folder)
  const items = checks(d.blocks)
  const name = d.title || id
  if (!items.length) throw new Error(`${name} has no checklist`)
  const said = (i: number) => `${i + 1}. ${textOf(items[i].content).trim()}`
  const q = String(o.item ?? '').trim()
  let n: number
  if (/^\d+$/.test(q)) {
    n = Number(q) - 1
    if (n < 0 || n >= items.length) throw new Error(`no item ${q}: ${name} has ${items.length}`)
  } else {
    if (!q) throw new Error("item: its number, or the start of its text")
    const low = q.toLowerCase()
    const hits = items.map((b, i) => [i, textOf(b.content).trim().toLowerCase()] as const).filter(([, t]) => t.startsWith(low))
    const all = hits.filter(([, t]) => t === low)
    const one = all.length === 1 ? all : hits
    if (!one.length) throw new Error(`no item of ${name} starts with "${q}"`)
    if (one.length > 1) throw new Error(`"${q}" starts ${one.length} items of ${name}: ${one.map(([i]) => said(i)).join('; ')}: give its number`)
    n = one[0][0]
  }
  const done = o.done !== false
  const b = items[n]
  if ((b.props?.checked === true) !== done) {
    b.props = { ...b.props, checked: done }
    const rev = (d.rev ?? 0) + 1
    write(folder, { ...d, rev, ...(b.id && { ticks: { ...d.ticks, [b.id]: [done, rev] } }) }) // saved as it was: not the user's change (Send's "updated")
    const readme = join(folder, 'README.md')
    const md = existsSync(readme) ? readFileSync(readme, 'utf8') : ''
    const next = flip(md, n, done, items.length)
    if (next !== md) writeAtomic(readme, next, SHARED)
    broadcast({ ev: 'brief', ws, id, ...(b.id && { block: b.id }), checked: done, rev, ...progressOf(d.blocks) })
  }
  return { ...progressOf(d.blocks), item: said(n) }
}
// sent to that tab now (the window sent it through send): when and where
export function briefSent(o: { ws: string; id: string; tab: string }) {
  const folder = folderOf(o.ws, o.id)
  if (!state.tabs.some(t => t.id === o.tab && t.workspace === findWs(o.ws).id)) throw new Error(`no tab ${o.tab} in that workspace`)
  const d = docOf(folder)
  write(folder, { ...d, sent: { at: Date.now(), tab: o.tab } })
  return itemOf(o.id, docOf(folder))
}
export const briefUpload = (o: { ws: string; id: string; name: string; data: string }) => uploadIn(folderOf(o.ws, o.id), o.name, o.data)
export const briefFile = (o: { ws: string; id: string; path: string }) => fileIn(folderOf(o.ws, o.id), String(o.path ?? ''))
// the editor's Delete, after its confirm: the folder and everything in it (as a spec's)
export function briefRm(o: { ws: string; id: string }) {
  rmSync(folderOf(o.ws, o.id), { recursive: true, force: true })
}
