// a workspace's storage folder: its artifacts, and the links agents publish, kept there in one hidden file, LINKS
// (.url files an agent or an older Laki left are moved into it). core.ts imports it, and its users import it directly.

import { readStorage } from './storageIO.ts'
import { counted, kindOf } from '../shared/storage.ts'
import { closeSync, existsSync, lstatSync, openSync, readdirSync, readSync, realpathSync } from 'node:fs'
import { lstat, readdir, readFile, rm, stat } from 'node:fs/promises'
import { basename, extname, join, relative, sep } from 'node:path'
import { SHARED, writeAtomic } from '../shared/conn.ts'
import { first, marksOf, shelvesNow } from './artMark.ts'
import { officeText } from './officeText.ts'
import { pdfText } from './pdf.ts'
import { widgetEvent } from './widgetEvents.ts'
import type { ArtPick, KeptArts, Link, Tab, Workspace } from '../shared/types.ts'
import { changed, findWs, KEPT_META, keptRoot, log, openPath, type Runtime, state, storageHas, storageOf, wsLog } from './core.ts'

// the status bar's Artifacts: the files in each live workspace's storage folder (hidden ones, and hidden folders, not
// walked), with the port scan; one scan at a time, one asked for meanwhile runs after it (a link just removed would be
// read back by the scan under way). R195: Laki's own folders and scratch/ aren't entered, and a
// folder is read again only once its time moved (scanFiles)
export const artifacts = new Map<string, number>()
export const links = new Map<string, Link[]>() // its kept links, newest first: the info panel's, the gallery's first
export const canvases = new Map<string, number>() // #8: its canvas's frames (.canvas/*.html, canvas.ts): the side panel's Canvas tab
// F60: each workspace's artifacts as last scanned, for artifact.new: a path not there before. null: archived, or not
// scanned yet since the daemon started; its next scan only fills it (what's there is no news)
const known = new Map<string, Set<string> | null>()
let primed = false // the first scan since the daemon started is over: a workspace unknown after it is a new one
const back = new Set<string>() // U190: put back by Undo (<ws>/<path>): no news
export const notNew = (ws: string, paths: string[]) => paths.forEach(p => back.add(`${ws}/${p}`))
const NEWS = 20 // events a scan; the rest a line in the log
function news(w: Workspace, all: string[], room: number) {
  if (!all.length && storageHas(w) === 'unknown') return known.has(w.id) || known.set(w.id, null), room // can't be read now (its disk away): what's back later is no news
  const now = new Set(all.filter(counted))
  const had = known.has(w.id) ? known.get(w.id) : primed ? new Set<string>() : null
  known.set(w.id, now)
  const added = had ? [...now].filter(f => !had.has(f) && !back.delete(`${w.id}/${f}`)) : []
  for (const path of added.slice(0, room)) widgetEvent('artifact.new', { path, kind: extname(path).slice(1).toLowerCase() }, w.id)
  if (added.length > room) log(`artifact.new ${w.id}: ${added.length - room} more new files, no event for them (${NEWS} a scan)`)
  return Math.max(0, room - added.length)
}
let scanning: Promise<void> | undefined
let rescan: Promise<void> | undefined
// a .url file's link (an Internet shortcut: [InternetShortcut], URL=…): http(s), or file:/// (a page an agent made on
// this Mac, opened by main's open-path: a document only)
export const urlOf = (text: string) => /^URL=(https?:\/\/\S+|file:\/\/\/[^\r\n]*?)\s*$/im.exec(text)?.[1] // a path may have spaces (Application Support)
// a storage folder's links: [{ url, title, at }], newest last as kept; hidden, so not an artifact of its own
export const LINKS = '.laki-links.json'
type Kept = { url: string; title: string; at: number; pin?: true; you?: true } // pin: first under Links (linkPin); you: one you pasted, gone as it's unpinned
// R91: what the scan reads of a storage folder (its agent's to write) is read as Laki's: a plain file only (never a link,
// a FIFO or a device), JSON_MAX at most, .url files URL_MAX; one refused is skipped, said once in daemon.log
const JSON_MAX = 1 << 20
const URL_MAX = 8 << 10
const small = (root: string, path: string, max: number) => readStorage(root, path, max, m => log(`artifacts: ${m}`))
export const readLinks = async (dir: string): Promise<Kept[]> => {
  try {
    const v = JSON.parse(small(dir, join(dir, LINKS), JSON_MAX) ?? '[]')
    return Array.isArray(v) ? v.filter(x => x && typeof x.url === 'string' && /^(https?:\/\/|file:\/\/\/)/.test(x.url)).map(x => ({ url: x.url, title: String(x.title ?? '') || hostOf(x.url), at: Number(x.at) || 0, ...(x.pin === true && { pin: true as const }), ...(x.you === true && { you: true as const }) })) : []
  } catch {
    return []
  }
}
const writeLinks = (dir: string, ls: Kept[]) => writeAtomic(join(dir, LINKS), `${JSON.stringify(ls, null, 1)}\n`, SHARED, { noFollow: dir }) // a storage folder's: the user's (S72: never through a link its agent put there)
// the view's: newest first, each with a key of its own (path: link:<url>, the gallery's and Info's)
const viewOf = (ls: Kept[]): Link[] => ls.map(l => ({ path: `link:${l.url}`, url: l.url, title: l.title, at: l.at, ...(l.pin && { pin: true as const }) })).sort((a, b) => +!!b.pin - +!!a.pin || b.at - a.at) // pinned first
// the files under dir (relative paths), hidden files and folders left out
export const walkFiles = async (dir: string, rel = ''): Promise<string[]> => {
  const out: string[] = []
  for (const e of await readdir(join(dir, rel), { withFileTypes: true }).catch(() => [])) {
    if (e.name.startsWith('.')) continue
    if (e.isFile()) out.push(rel ? `${rel}/${e.name}` : e.name)
    else if (e.isDirectory()) out.push(...(await walkFiles(dir, rel ? `${rel}/${e.name}` : e.name)))
  }
  return out
}
// R195: the scan's walk: walkFiles' files without scratch/ (a .url in there is no link either) and Laki's own folders, each
// folder's names kept by its time (a file added, removed or renamed moves it, a change of its rights too), everything read anew every FULL_MS;
// NAMES_MAX names a workspace at most, said once
const FULL_MS = 5 * 60_000
export const NAMES_MAX = Number(process.env.LAKI_ART_NAMES) || 20_000
type Folder = { m: number; files: string[]; dirs: string[] }
const folders = new Map<string, { full: number; at: Map<string, Folder>; said?: true }>() // by workspace, by the folder's path in it
const entered = (top: string) => (k => k !== 'laki' && k !== 'scratch')(kindOf(`${top}/x`))
let reads = 0
export const scanReads = () => reads // folders read since the start (the test's)
export async function scanFiles(id: string, root: string, now = Date.now()): Promise<string[]> {
  const had = folders.get(id)
  const c = had && now - had.full < FULL_MS ? had : { full: now, at: new Map<string, Folder>(), ...(had?.said && { said: had.said }) }
  folders.set(id, c)
  const out: string[] = []
  const walk = async (rel: string): Promise<void> => {
    if (out.length >= NAMES_MAX) return
    const st = await lstat(join(root, rel)).catch(() => undefined)
    if (!st?.isDirectory()) return void c.at.delete(rel)
    let d = c.at.get(rel)
    if (d?.m !== st.ctimeMs) { // ctime, not mtime: its rights taken away (a disk away, a chmod) are a change too
      reads++
      const es = (await readdir(join(root, rel), { withFileTypes: true }).catch(() => undefined))?.filter(e => !e.name.startsWith('.'))
      if (!es) return void c.at.delete(rel) // can't be read now: looked at again the next scan, never kept as empty
      d = { m: st.ctimeMs, files: es.filter(e => e.isFile()).map(e => e.name), dirs: es.filter(e => e.isDirectory() && (rel || entered(e.name))).map(e => e.name) }
      c.at.set(rel, d)
    }
    const at = rel ? `${rel}/` : ''
    for (const f of d!.files) if (out.length < NAMES_MAX) out.push(at + f)
    for (const n of d!.dirs) await walk(at + n)
  }
  await walk('')
  if (out.length >= NAMES_MAX && !c.said) (c.said = true), log(`artifacts ${id}: over ${NAMES_MAX} files: the rest aren't counted`)
  return out
}
export function scanArtifacts(): Promise<void> {
  if (!scanning) return (scanning = scanOnce().finally(() => (scanning = undefined)))
  return (rescan ??= scanning.catch(() => {}).then(() => ((rescan = undefined), scanArtifacts())))
}
async function scanOnce() {
  let moved = false
  try {
    let room = NEWS
    for (const id of folders.keys()) if (!state.workspaces.some(w => w.id === id && !w.archived)) folders.delete(id)
    for (const m of [artifacts, links, canvases, known]) for (const id of m.keys()) if (!state.workspaces.some(w => w.id === id)) m.delete(id) // removed ones
    for (const w of state.workspaces) {
      let all = w.storage && !w.archived ? await scanFiles(w.id, w.storage) : []
      // a .url file (an agent saved one, or an older Laki did): its link moved into LINKS, the file gone
      if (all.some(f => /\.url$/i.test(f)) && (await serial(() => fileUrls(w.storage!, all)))) all = await scanFiles(w.id, w.storage!)
      if (w.archived) known.set(w.id, null)
      else if (w.storage) room = news(w, all, room)
      const ls = w.storage && !w.archived ? viewOf(await readLinks(w.storage)) : []
      const n = all.filter(counted).length + ls.length // the status bar's count: a link is one too; Laki's own (the Proof card's…) and scratch/ aren't (F14: shared/storage.ts)
      if ((artifacts.get(w.id) ?? 0) !== n) (moved = true), n ? artifacts.set(w.id, n) : artifacts.delete(w.id)
      if (JSON.stringify(ls) !== JSON.stringify(links.get(w.id) ?? [])) (moved = true), ls.length ? links.set(w.id, ls) : links.delete(w.id)
      const fr = w.storage && !w.archived ? canvasCount(w.storage) : 0 // F48: a live route has no page; R91: read as Laki's
      if ((canvases.get(w.id) ?? 0) !== fr) (moved = true), fr ? canvases.set(w.id, fr) : canvases.delete(w.id)
    }
    primed = true
  } finally {
    if (!shelvesNow() && moved) changed()
  }
}

// ---------- what agents publish, kept as links in the storage folder (.url files: the Artifacts, the info panel's links)
// Two ways, at a turn's end: what a publish tool returned during it (claude's PostToolUse: its Artifact tool's publish,
// or any tool named for publishing), and the links its last answer gives to where published things live (any agent
// with a hook). One already there (the agent saved it, as its note says) isn't kept twice.
export type Published = { url: string; title: string }
const URL_END = /[.,;:!?)\]}>'"`*_]+$/ // what follows a link in prose
// ponytail: the hosts published things live on; add one here when an agent's site isn't kept
export const PUBLISHED = /https:\/\/(?:claude\.ai\/(?:code\/)?artifact\/[\w-]+|(?:claude\.site|gist\.github\.com)\/\S+|chatgpt\.com\/(?:canvas\/)?share\/\S+|[\w-]+(?:\.[\w-]+)*\.(?:vercel\.app|netlify\.app|pages\.dev|github\.io|fly\.dev|onrender\.com|surge\.sh|web\.app|workers\.dev)(?:[/?#]\S*)?)/g
const PUBLISH_TOOL = /publish|deploy|upload|share/i // an MCP tool's name that says it puts something online
const sameUrl = (u: string) => u.replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase()
const hostOf = (u: string) => u.replace(/^https?:\/\//, '').split(/[/?#]/)[0]
// a PostToolUse payload's published link: claude's Artifact tool publishing a page (not reading, listing, or an asset),
// or a tool named for publishing; the first https link its answer gives, named after what it published
export function publishedBy(pl: { tool_name?: string; tool_input?: unknown; tool_response?: unknown }): Published | undefined {
  const name = String(pl.tool_name ?? '')
  const inp = (pl.tool_input && typeof pl.tool_input === 'object' ? pl.tool_input : {}) as Record<string, unknown>
  const artifact = name === 'Artifact' && (!inp.action || inp.action === 'publish') && !inp.asset
  if (!artifact && !(name.startsWith('mcp__') && PUBLISH_TOOL.test(name.split('__').pop()!))) return
  const said = (typeof pl.tool_response === 'string' ? pl.tool_response : JSON.stringify(pl.tool_response ?? '')).slice(0, 20000)
  const url = (artifact ? said.match(PUBLISHED) : said.match(/https:\/\/[^\s"'\\<>]+/g))?.[0]?.replace(URL_END, '')
  if (!url) return
  const from = [inp.title, inp.name].find((x): x is string => typeof x === 'string' && !!x.trim()) ?? (typeof inp.file_path === 'string' ? basename(inp.file_path).replace(/\.[^.]+$/, '') : '')
  return { url, title: from || hostOf(url) }
}
// the links of a last answer: its words for each ([title](url), else what precedes it on its line, less "I published")
export function publishedIn(text: string): Published[] {
  return [...text.matchAll(PUBLISHED)].map(m => {
    const url = m[0].replace(URL_END, '')
    const before = text.slice(0, m.index)
    const md = /\[([^\]\n]{1,80})\]\($/.exec(before)?.[1]
    const line = before.slice(before.lastIndexOf('\n') + 1).split(/https?:\/\/\S+|[.!?](?:\s|$)/).pop()! // its own sentence
    const words = line
      .replace(/[\s:–—\-(<]+$/, '')
      .replace(/\*\*|`/g, '')
      .replace(/^[\s>*•\-\d.)#,]+/, '')
      .replace(/^(?:(?:and|but|so|then|also)\s+)?(?:(?:i(?:['’]ve| have)?|we(?:['’]ve)?|it(?:['’]s| is))\s+)?/i, '')
      .replace(/^(?:just\s+|now\s+)?(?:published|deployed|made|created|shared|uploaded|posted|put|live)\b\s*(?:it\s+)?(?:at|to|on|here)?\s*/i, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(-8)
      .join(' ')
      .replace(/(?:^|\s+)(?:(?:to|at|on|in|and|or|is|are|was|here|via|from|with)\b\s*)+$/i, '') // "deployed it to", "and"
    const id = /artifact\/([\w-]{6})/.exec(url)?.[1]
    return { url, title: md ?? (words || (id ? `Claude artifact ${id}` : hostOf(url))) }
  })
}
let keeping: Promise<unknown> = Promise.resolve() // one at a time: two tabs ending at once mustn't both write a link
// R91: a canvas's frames, as the status bar counts them: its canvas.json read as Laki's, else its pages (.canvas a real
// folder, not a link out)
function canvasCount(root: string) {
  const at = join(root, '.canvas')
  try {
    if (!lstatSync(at).isDirectory()) return 0
    const t = small(root, join(at, 'canvas.json'), JSON_MAX)
    if (t !== undefined) return ((JSON.parse(t) as { frames?: unknown[] })?.frames ?? []).length
    return readdirSync(at).filter(f => f.endsWith('.html')).length
  } catch {
    return 0
  }
}
const serial = <T,>(f: () => Promise<T>) => {
  const p = keeping.then(f)
  keeping = p.catch(() => {})
  return p
}
// the .url files among a storage folder's: each one's link into LINKS (named by the file, dated by it; one already kept
// stays as it was), the file removed; how many went. ponytail: one that isn't a link (no URL= line, too big) stays a file
async function fileUrls(dir: string, all: string[]) {
  const kept = await readLinks(dir)
  const have = new Set(kept.map(l => sameUrl(l.url)))
  const gone: string[] = []
  for (const path of all.filter(f => /\.url$/i.test(f))) {
    const abs = join(dir, path)
    const st = await lstat(abs).catch(() => null)
    const url = st?.isFile() && st.size < URL_MAX ? urlOf(small(dir, abs, URL_MAX) ?? '') : undefined
    if (!url) continue
    if (!have.has(sameUrl(url))) kept.push({ url, title: basename(path).replace(/\.url$/i, ''), at: Math.round(st!.mtimeMs) }), have.add(sameUrl(url))
    gone.push(abs)
  }
  if (!gone.length) return 0
  writeLinks(dir, kept) // first: a crash between keeps the file, never loses the link
  await Promise.all(gone.map(f => rm(f, { force: true })))
  return gone.length
}
// linkAdd: a link kept as an agent's would be (a workflow's save block); one already kept stays as it was
export async function linkAdd(dir: string, url: string, title: string) {
  await serial(async () => {
    const kept = await readLinks(dir)
    if (!kept.some(l => sameUrl(l.url) === sameUrl(url))) writeLinks(dir, [...kept, { url, title: title.replace(/^[.\s]+/, '').slice(0, 80).trim() || hostOf(url), at: Date.now() }])
  })
  void scanArtifacts()
}
// linkPin: a link pinned to a workspace's Links (a link in an agent's answer, or one you paste in its ⋯), first there,
// kept in its storage folder (a restart and an archive keep it); http(s) only, no user or password in it, PIN_MAX at
// most. Unpinned: one an agent published stays a link, one you pasted goes (keep, a star taken off: it stays too)
export const PIN_MAX = 8
export async function linkPin(p: { ws?: unknown; url?: unknown; title?: unknown; pin?: unknown; keep?: unknown }) {
  const ws = findWs(String(p.ws ?? ''))
  const dir = storageOf(ws)
  if (!dir) throw new Error(`${ws.name || ws.id}: links are kept only for a workspace on this Mac`)
  const url = String(p.url ?? '').trim()
  const pin = p.pin !== false
  if (pin) {
    const u = (() => {
      try {
        return new URL(url)
      } catch {
        throw new Error(`${url || 'a link'}: an http(s) address`)
      }
    })()
    if (!/^https?:$/.test(u.protocol)) throw new Error(`${url}: an http(s) address`)
    if (u.username || u.password) throw new Error('a link with a user or password in it: not kept')
  }
  await serial(async () => {
    const kept = await readLinks(dir)
    const at = kept.find(l => sameUrl(l.url) === sameUrl(url))
    if (pin && !at?.pin && kept.filter(l => l.pin).length >= PIN_MAX) throw new Error(`${PIN_MAX} pinned links at most: unpin one first`)
    const title = String(p.title ?? '').replace(/[\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+/, '').slice(0, 80).trim()
    const next = at
      ? pin
        ? kept.map(l => (l === at ? { ...l, pin: true as const } : l))
        : at.you && p.keep !== true
          ? kept.filter(l => l !== at)
          : kept.map(l => (l === at ? (({ pin: _, ...rest }) => rest)(l) : l))
      : pin
        ? [...kept, { url, title: title || hostOf(url), at: Date.now(), pin: true as const, you: true as const }]
        : kept
    writeLinks(dir, next)
  })
  await scanArtifacts()
  return { pinned: pin }
}
// linkRm: a kept link taken off (the gallery's right click)
export async function linkRm(ref: string, url: string) {
  const ws = findWs(ref)
  if (!ws.storage) return
  await serial(async () => writeLinks(ws.storage!, (await readLinks(ws.storage!)).filter(l => l.url !== url)))
  await scanArtifacts()
}
export function keepPublished(tab: Tab, r: Runtime, last?: string) {
  const found = [...(r.published ?? []), ...(last ? publishedIn(last) : [])]
  r.published = undefined
  return serial(() => keepLinks(tab, found))
}
async function keepLinks(tab: Tab, found: Published[]) {
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  if (!found.length || !ws?.storage || ws.host || !existsSync(ws.storage)) return
  const dir = ws.storage
  await fileUrls(dir, await walkFiles(dir)) // the agent saved one itself: that's the one kept
  const kept = await readLinks(dir)
  const have = new Set(kept.map(l => sameUrl(l.url)))
  const now = Date.now()
  const before = kept.length
  for (const [i, p] of found.entries()) {
    if (have.has(sameUrl(p.url))) continue
    have.add(sameUrl(p.url))
    kept.push({ url: p.url, title: p.title.replace(/[\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+/, '').slice(0, 80).trim() || hostOf(p.url), at: now + i })
    wsLog(ws, `${tab.name}: kept a link it published, ${p.url}`)
  }
  if (kept.length === before) return // all kept already
  writeLinks(dir, kept)
  void scanArtifacts()
}

// artifactList: the storage folder's files for the status bar's gallery, the important ones first (F171), then newest (500 at most)
export async function artifactList(ref: string, agent = false) {
  const ws = findWs(ref)
  if (!ws.storage) return []
  const list = await Promise.all((await walkFiles(ws.storage)).filter(path => !agent || !artNo(path)).map(path => stat(join(ws.storage!, path)).then(st => ({ path, size: st.size, at: st.mtimeMs, kind: kindOf(path) }), () => null)))
  const marks = new Set(marksOf(ws.storage))
  return first(list.filter(x => !!x).map(x => ({ ...x, ...(marks.has(x.path) && { important: true as const }) })).sort((a, b) => b.at - a.at)).slice(0, 500) // the links: the view's (links), not files; F14: each with its kind
}
// A24: what an agent or a bot never sees of a storage folder: a hidden one (.laki-secrets, the links' file), its kept
// chats/ and scratch/
export const artNo = (rel: string) => rel.split(/[\\/]+/).filter(x => x && x !== '.').some((s, i) => s.startsWith('.') || (i === 0 && /^(chats|scratch)$/i.test(s)))
// laki_artifacts' list: its files (newest first, ART_LIST at most; kind: one of shared/storage.ts' (screenshots,
// reports…: F14) or an extension, md or .png) and its links
const ART_LIST = 200
// A141: a part of a list for a tool: n of it at most from the from'th, as many as fit in its answer (room characters);
// total, and next (where to go on) only when there's more. They come before the list: a cut answer still says so
const ROOM = 11_000 // under laki_bot_files' and laki_artifacts' max
export function page<T>(list: T[], from: unknown, n: number, room = ROOM): { items: T[]; total: number; next?: number } {
  const at = from ?? 0
  if (typeof at !== 'number' || !Number.isInteger(at) || at < 0 || at > list.length) throw new Error(`from: a number from 0 to ${list.length} (the last answer's next)`)
  let end = at
  for (let left = room; end < list.length && end - at < n; end++) if ((left -= JSON.stringify(list[end]).length + 1) < 0 && end > at) break
  return { items: list.slice(at, end), total: list.length, ...(end < list.length && { next: end }) }
}
// after: from that file on, in parts (its tool; `from` is who asks here)
export async function artifactsFor(p: { ws: string; kind?: unknown; after?: unknown; only?: unknown }) {
  const only = p.only === 'important' // F171
  const ws = findWs(p.ws)
  const want = typeof p.kind === 'string' && p.kind.trim() ? p.kind.trim().replace(/^\./, '').toLowerCase() : ''
  const files = (await artifactList(ws.id, true)).filter(f => (!only || f.important) && (!want || f.kind === want || extname(f.path).slice(1).toLowerCase() === want))
  const { items, total, next } = page(files.map(f => ({ path: f.path, kind: f.kind, size: f.size, at: f.at, ...(f.important && { important: true as const }) })), p.after, ART_LIST, p.after === undefined ? Infinity : ROOM)
  return { ...(p.after !== undefined && { total }), ...(next && { next, more: total - next }), files: items, links: (links.get(ws.id) ?? []).filter(l => !only || l.pin).map(l => ({ title: l.title, url: l.url, ...(l.pin && { important: true as const }) })) }
}
// laki_artifacts read: one text file's text (ART_READ at most); F71: a Word document's, a workbook's or a deck's as
// Markdown; a picture or another binary, or one that can't be read: its size only, and why
export const ART_READ = 256 << 10
export function artFile(storage: string | undefined, rel: unknown) {
  const raw = String(rel ?? '').trim()
  if (!storage || !existsSync(storage)) throw new Error('no storage folder')
  if (!raw || artNo(raw)) throw new Error(`${raw || 'a path'}: not one of its artifacts (.laki-secrets, chats and scratch stay its own)`)
  const root = realpathSync(storage)
  const abs = join(root, raw)
  if (lstatSync(abs, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error(`${raw}: a link`)
  const real = existsSync(abs) ? realpathSync(abs) : ''
  if (!real || real === root || !(real + sep).startsWith(root + sep) || artNo(relative(root, real))) throw new Error(`${raw}: not one of its artifacts`)
  if (!lstatSync(real).isFile()) throw new Error(`${raw}: not a file`)
  return real
}
export async function artifactRead(p: { ws: string; path: string }): Promise<{ path: string; kind: string; size: number; text?: string; extracted?: true; cut?: string; binary?: true; note?: string }> {
  const ws = findWs(p.ws)
  if (ws.host) throw new Error('no storage folder on an SSH host')
  const abs = artFile(ws.storage, p.path)
  const size = lstatSync(abs).size
  const kind = extname(abs).slice(1).toLowerCase() || 'file'
  try {
    const got = (await officeText(abs, size)) ?? (kind === 'pdf' ? await pdfText(abs, size, ART_READ) : undefined)
    if (got) {
      const all = Buffer.from(got.text)
      const text = all.length > ART_READ ? all.subarray(0, ART_READ).toString('utf8').replace(/\uFFFD$/, '') : got.text // never half a letter
      return { path: p.path, kind, size, text, extracted: true, ...((all.length > ART_READ || got.cut) && { cut: all.length > ART_READ ? `the first ${ART_READ >> 10} KB of its text` : 'the start of its text' }) }
    }
  } catch (e) {
    return { path: p.path, kind, size, binary: true, note: (e as Error).message }
  }
  const buf = Buffer.alloc(Math.min(size, ART_READ))
  const fd = openSync(abs, 'r')
  try {
    readSync(fd, buf, 0, buf.length, 0)
  } finally {
    closeSync(fd)
  }
  if (buf.subarray(0, 8192).includes(0) || /^(png|jpe?g|gif|webp|pdf|zip|mp4|mov|mp3|wav|heic)$/.test(kind)) return { path: p.path, kind, size, binary: true, note: 'not text: a bot keeps it (laki_artifacts keep) to attach it to a message' }
  return { path: p.path, kind, size, text: buf.toString('utf8'), ...(size > ART_READ && { cut: `the first ${ART_READ >> 10} KB of ${size >> 10} KB` }) }
}

// Add an artifact to a prompt (the prompt box's ＋ › Artifacts…): every artifact on this Mac, as a path an agent reads,
// ws's first, then the other live workspaces' (newest first), then deleted workspaces' kept ones; a workspace on a host
// (its agent elsewhere) and, in Recording mode, a private one left out. PICK_MAX at most
const PICK_MAX = 400
export async function artifactPick(p: { ws?: unknown }): Promise<ArtPick[]> {
  const here = typeof p.ws === 'string' ? state.workspaces.find(w => w.id === p.ws || w.name === p.ws) : undefined
  const veiled = (w: { private?: boolean; project: string }) => !!state.settings?.recording && (!!w.private || !!state.projects.find(x => x.id === w.project)?.private)
  const live = state.workspaces.filter(w => w.storage && !w.host && !veiled(w) && existsSync(w.storage)).sort((a, b) => (a === here ? -1 : b === here ? 1 : 0))
  const out: ArtPick[] = []
  for (const w of live) {
    const files = await Promise.all((await walkFiles(w.storage!)).map(path => stat(join(w.storage!, path)).then(st => ({ path, size: st.size, at: st.mtimeMs }), () => null)))
    const marks = new Set(marksOf(w.storage))
    out.push(...files.filter(x => !!x).filter(x => counted(x.path)).map(f => ({ path: join(w.storage!, f.path), name: f.path, size: f.size, at: f.at, from: w.name ?? w.id, where: (w === here ? 'here' : 'other') as ArtPick['where'], ...(marks.has(f.path) && { important: true as const }) })))
  }
  for (const k of await keptList()) out.push(...k.files.map(f => ({ path: join(k.path, f.path), name: f.path, size: f.size, at: k.deleted, from: k.name, where: 'deleted' as const })))
  const rank = { here: 0, other: 1, deleted: 2 }
  return first(out.sort((a, b) => rank[a.where] - rank[b.where] || b.at - a.at)).slice(0, PICK_MAX)
}

// C5: Artifacts of deleted workspaces (Settings › Resources): each kept folder (storage.ts' rmStorage: <storage>/.kept/<its
// folder>) with who it was, its files (newest first, 200 at most) and its size
const keptDir = (dir: unknown) => {
  if (typeof dir !== 'string' || !/^[^/\\]+$/.test(dir) || dir.startsWith('.') || !existsSync(join(keptRoot(), dir))) throw new Error(`no kept artifacts ${String(dir)}`)
  return join(keptRoot(), dir)
}
export async function keptList(): Promise<KeptArts[]> {
  const names = await readdir(keptRoot()).catch(() => [] as string[])
  const out = await Promise.all(
    names.filter(n => !n.startsWith('.')).map(async dir => {
      const at = join(keptRoot(), dir)
      const meta = await readFile(join(at, KEPT_META), 'utf8').then(t => JSON.parse(t) as Partial<KeptArts>, () => ({}) as Partial<KeptArts>)
      const files = (await Promise.all((await walkFiles(at)).map(path => stat(join(at, path)).then(st => ({ path, size: st.size, at: st.mtimeMs }), () => null)))).filter(x => !!x)
      const st = await stat(at).catch(() => null)
      return { dir, path: at, id: String(meta.id ?? dir), name: String(meta.name ?? dir), ...(typeof meta.project === 'string' && { project: meta.project }), ...(typeof meta.branch === 'string' && { branch: meta.branch }), deleted: Number(meta.deleted) || st?.mtimeMs || 0, files: files.sort((a, b) => b.at - a.at).slice(0, 200).map(({ path, size }) => ({ path, size })), n: files.length, bytes: files.reduce((k, f) => k + f.size, 0) }
    }),
  )
  // Recording mode: a private project's none, as its workspaces
  return out.filter(k => k.n > 0 && !(k.project && state.settings?.recording && state.projects.find(x => x.id === k.project)?.private)).sort((a, b) => b.deleted - a.deleted)
}
// one kept folder deleted, or all of them (Delete all)
export async function keptRm(p: { dir?: unknown; all?: unknown }) {
  if (p.all === true) await rm(keptRoot(), { recursive: true, force: true })
  else await rm(keptDir(p.dir), { recursive: true, force: true })
  changed()
  return { ok: true }
}
// one's folder in Finder, or a file of it in its app (a file that would run: shown in Finder, openPath's L11)
export async function keptOpen(p: { dir?: unknown; file?: unknown }) {
  const at = keptDir(p.dir)
  if (p.file === undefined) return openPath(at, 'finder', undefined, undefined, false)
  if (typeof p.file !== 'string' || !p.file || p.file.split(/[/\\]/).some(x => x === '..' || x === '') || p.file.startsWith('/')) throw new Error('which file? one of its, by its path')
  const f = join(at, p.file)
  if (!existsSync(f) || !realpathSync(f).startsWith(`${realpathSync(at)}/`)) throw new Error(`no ${p.file} in it`)
  return openPath(f, 'default')
}
