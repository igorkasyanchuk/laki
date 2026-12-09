// Brief (Labs, settings.briefs; shared/brief.ts): a page the user writes and sends to an agent. A folder each in the
// workspace's storage folder: <storage>/briefs/<slug>/ with brief.json (the title, the editor's blocks, when saved and
// sent), README.md (the same as Markdown: what the agent reads) and files/ (pasted or dropped). plans.ts' code for the
// slug, the uploads and the path checks, given this root. The user's alone (GATES). Not for a workspace on an SSH host
// or in the cloud: its agent can't read this Mac's storage folder (briefList says so, the button hides)
// ponytail: the editor always loads brief.json; README.md is written from it on every save, and one changed by someone
// else is never read back (agents only read a brief in this change)
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { readJson, SHARED, writeAtomic } from '../shared/conn.ts'
import { BRIEF, type BriefItem, briefsOn } from '../shared/brief.ts'
import { findWs, state } from './core.ts'
import { fileIn, freshSlug, inside, uploadIn } from './plans.ts'
import { storageOf } from './storage.ts'

const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/
type Doc = { title: string; blocks: unknown[]; saved: number; sent?: { at: number; tab: string } }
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
const itemOf = (id: string, d: Doc): BriefItem => ({ id, title: d.title || id, modified: d.saved, ...(d.sent && { sent: d.sent }) })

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
  return { ...itemOf(o.id, d), title: d.title, blocks: d.blocks, path: folder }
}
// the editor's save: a new one (no id) gets a folder named by its title; README.md written from its Markdown
export function briefSave(o: { ws: string; id?: string; title: string; blocks: unknown[]; markdown: string }) {
  if (!Array.isArray(o.blocks)) throw new Error('blocks: a list')
  const title = String(o.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
  const root = rootOf(o.ws)
  const id = o.id === undefined ? freshSlug(root, title, 'brief') : String(o.id)
  const folder = o.id === undefined ? inside(root, id) : folderOf(o.ws, id)
  const was = o.id === undefined ? undefined : docOf(folder)
  write(folder, { title, blocks: o.blocks, saved: Date.now(), ...(was?.sent && { sent: was.sent }) })
  writeAtomic(join(folder, 'README.md'), `# ${title || BRIEF}\n\n${String(o.markdown ?? '').trim()}\n`, SHARED)
  return { id, path: folder }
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
