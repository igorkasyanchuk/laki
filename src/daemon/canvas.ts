// #8: a workspace's canvas: HTML frames an agent lays out at real sizes (a 390×844 phone screen, a 1440×900 page, each
// state of a flow) side by side, for the side panel's Canvas tab (pan and zoom; double-click one to use it live). Each
// frame is a page in its storage folder's .canvas/ (hidden: not one of its Artifacts until you Keep it), the layout in
// .canvas/canvas.json; served as its artifacts are (main.ts' GET /artifact/…: the artifact CSP's sandbox, an opaque
// origin, no script reaching Laki). laki canvas put|read|rm|shot|keep|export, and MCP's laki_canvas, call these.
// F48: a frame can be a live route of the workspace's dev server instead (path: /checkout, never a host: the window
// draws it from its localhost port in the Preview's sandbox); edges, arrows between frames; pins, the user's numbered
// comments on frames (the panel's Comment mode), which laki_canvas comments reads
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { mkdir, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { edgeLine } from '../shared/canvasEdge.ts'
import { SHARED, writeAtomic } from '../shared/conn.ts'
import { viewportOf } from '../shared/types.ts'
import { scanArtifacts } from './artifacts.ts'
import { browse, findWs, storageOf, wsLog } from './core.ts'
import { daemonPort } from './remote.ts'
import { urlKey } from './widgets.ts'
import { inRoot, readIn, writeNoFollow } from './storageIO.ts'

export type Frame = { name: string; title?: string; path?: string /* F48: a route of its dev server, no page here */; w: number; h: number; x: number; y: number; at: number }
export type FrameIn = { name?: unknown; html?: unknown; path?: unknown; size?: unknown; title?: unknown; x?: unknown; y?: unknown }
export type Edge = { from: string; to: string; label?: string }
export type Pin = { n: number; frame: string; x: number; y: number; text: string; at: number }
type Canvas = { frames: Frame[]; edges: Edge[]; pins: Pin[] }
// a route on the workspace's own server: a path from /, no scheme, host, backslash or space ('//x' would be a host)
const ROUTE = /^\/(?!\/)[^\s\\]{0,500}$/
const routeOf = (name: string, p: unknown) => {
  if (typeof p !== 'string' || !ROUTE.test(p) || /^\/[^/?#]*:/.test(p)) throw new Error(`${name}: path, a route of the workspace's dev server from / (as /checkout), never another host`)
  return p
}
const DIR = '.canvas'
const GAP = 80 // between frames placed one after another
const MAX_FRAMES = 60
const MAX_HTML = 2 << 20
const NAME = /^[a-z0-9][\w.-]{0,63}$/i
const nameOf = (n: unknown) => {
  const s = typeof n === 'string' ? n.trim().replace(/\.html?$/i, '') : ''
  if (!NAME.test(s) || s.includes('..')) throw new Error(`a frame's name: letters, digits, . _ - (64 at most), not ${JSON.stringify(n)}`)
  return s
}
const num = (v: unknown, what: string) => {
  const n = typeof v === 'string' ? Number(v) : v
  if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > 1e6) throw new Error(`${what}: a number of pixels`)
  return Math.round(n)
}

// S70: the storage folder is its agent's to write (a sandboxed one's too): its .canvas never a link out of it, checked
// before each read and write there (writeNoFollow: never a page through a link). ponytail: a link swapped in between
// the check and the open still wins (node has no openat)
const dirOf = (ref: string) => {
  const ws = findWs(ref)
  const at = storageOf(ws)
  if (!at) throw new Error('a canvas is for a workspace on this Mac (not a host, Terminals or Browsers)')
  const dir = join(at, DIR)
  inRoot(at, dir)
  return { ws, dir, root: at }
}
// S71: canvas.json and a frame's page read as Laki's (readIn): never through a link or a hard link, never a FIFO's wait;
// a page refused says which frame. dir: <storage>/.canvas
const JSON_MAX = 1 << 20
const pageOf = (dir: string, name: string) => {
  try {
    return readIn(dirname(dir), join(dir, `${name}.html`), MAX_HTML).toString('utf8')
  } catch (e) {
    throw new Error(`frame ${name}: ${(e as Error).message.replace(/^.*?: (?=a link|not a plain|over )/, '')}`)
  }
}
async function whole(dir: string): Promise<Canvas> {
  try {
    const v = JSON.parse(readIn(dirname(dir), join(dir, 'canvas.json'), JSON_MAX).toString('utf8'))
    const frames = (Array.isArray(v?.frames) ? v.frames : []).filter((f: Frame) => f && typeof f.name === 'string' && NAME.test(f.name) && (typeof f.path === 'string' ? ROUTE.test(f.path) : existsSync(join(dir, `${f.name}.html`))))
    const on = (n: unknown) => frames.some((f: Frame) => f.name === n)
    return { frames, edges: (Array.isArray(v?.edges) ? v.edges : []).filter((e: Edge) => on(e?.from) && on(e?.to)), pins: (Array.isArray(v?.pins) ? v.pins : []).filter((p: Pin) => on(p?.frame) && typeof p.text === 'string') }
  } catch {
    return { frames: [], edges: [], pins: [] }
  }
}
const layout = async (dir: string) => (await whole(dir)).frames
// the frames, and the edges and pins kept as they were unless given (a frame gone takes its own with it)
const save = async (dir: string, frames: Frame[], o: { edges?: Edge[]; pins?: Pin[] } = {}) => {
  const was = await whole(dir)
  const on = (n: string) => frames.some(f => f.name === n)
  const edges = (o.edges ?? was.edges).filter(e => on(e.from) && on(e.to))
  const pins = (o.pins ?? was.pins).filter(p => on(p.frame))
  return writeAtomic(join(dir, 'canvas.json'), `${JSON.stringify({ frames, ...(edges.length && { edges }), ...(pins.length && { pins }) }, null, 1)}\n`, SHARED, { noFollow: dirname(dir) }) // a storage folder's: the user's and their agents' (S72: a link there replaced)
}
const edgesOf = (v: unknown, names: string[]): Edge[] | undefined => {
  if (v === undefined) return
  if (!Array.isArray(v) || v.length > 200) throw new Error('edges: a list of { from, to, label? }, 200 at most')
  return v.map((e: { from?: unknown; to?: unknown; label?: unknown }) => {
    const [from, to] = [nameOf(e?.from), nameOf(e?.to)]
    if (!names.includes(from) || !names.includes(to)) throw new Error(`an edge from ${from} to ${to}: both frames on the canvas`)
    return { from, to, ...(typeof e.label === 'string' && e.label.trim() && { label: e.label.trim().slice(0, 60) }) }
  })
}
// one write at a time per workspace: two puts at once would each lay out from the same old canvas.json
const queue = new Map<string, Promise<unknown>>()
const serial = <T>(ws: string, f: () => Promise<T>): Promise<T> => {
  const run = (queue.get(ws) ?? Promise.resolve()).catch(() => {}).then(f)
  queue.set(ws, run)
  return run.finally(() => queue.get(ws) === run && queue.delete(ws))
}

// its frames (name, size, place), and one frame's page when asked by name (the agent reads back what it drew)
export async function canvasRead(p: { ws: string; name?: unknown }) {
  const { dir } = dirOf(p.ws)
  const { frames, edges } = await whole(dir)
  const all = { frames, ...(edges.length && { edges }) }
  if (p.name === undefined) return all
  const name = nameOf(p.name)
  const f = frames.find(x => x.name === name)
  if (!f) throw new Error(`no frame ${name} (laki canvas read lists them)`)
  return f.path ? all : { ...all, html: pageOf(dir, name) }
}
// F48: the user's pins (comments on frames), numbered; laki_canvas comments
export async function canvasComments(p: { ws: string }) {
  return { comments: (await whole(dirOf(p.ws).dir)).pins }
}
// the panel's Comment mode: its pins as they are now, each on a frame, 50 at most, numbered in order
export async function canvasPins(p: { ws: string; pins?: unknown }) {
  if (!Array.isArray(p.pins) || p.pins.length > 50) throw new Error('pins: a list, 50 at most')
  const { ws, dir } = dirOf(p.ws)
  return serial(ws.id, async () => {
    const frames = await layout(dir)
    const pins = (p.pins as { frame?: unknown; x?: unknown; y?: unknown; text?: unknown }[])
      .map(x => ({ frame: nameOf(x?.frame), x: num(x?.x, 'x'), y: num(x?.y, 'y'), text: typeof x?.text === 'string' ? x.text.trim().slice(0, 1000) : '' }))
      .filter(x => frames.some(f => f.name === x.frame)) // a frame gone since: its pins with it
      .map((x, i) => ({ n: i + 1, ...x, at: Date.now() }))
    await save(dir, frames, { pins })
    return { pins }
  })
}

// frames put on it, new or replaced: each its page and its size (phone, tablet, laptop, desktop or WxH, a phone's by
// default; a replaced one keeps its own), at x,y or else after the rightmost one
export async function canvasPut(p: { ws: string; frames?: unknown; edges?: unknown }) {
  const list = Array.isArray(p.frames) ? (p.frames as FrameIn[]) : []
  if ((!list.length && p.edges === undefined) || list.length > MAX_FRAMES) throw new Error(`frames: 1 to ${MAX_FRAMES}, each a name and its HTML or path (or edges alone)`)
  const { ws, dir, root } = dirOf(p.ws)
  const put = list.map(f => {
    const name = nameOf(f.name)
    const path = f.path === undefined ? undefined : routeOf(name, f.path)
    if (path && f.html !== undefined) throw new Error(`${name}: html or path, not both`)
    if (!path && (typeof f.html !== 'string' || !f.html.trim())) throw new Error(`${name}: its HTML, a page, or a path of the workspace's dev server`)
    if (typeof f.html === 'string' && Buffer.byteLength(f.html) > MAX_HTML) throw new Error(`${name}: over 2 MB of HTML`)
    const size = f.size === undefined ? undefined : viewportOf(String(f.size))
    if (f.size !== undefined && !size) throw new Error(`${name}: size phone, tablet, laptop, desktop or a width×height (390x844)`)
    const at = f.x === undefined && f.y === undefined ? undefined : { x: num(f.x ?? 0, 'x'), y: num(f.y ?? 0, 'y') }
    return { name, html: typeof f.html === 'string' ? f.html : undefined, path, size, at, title: typeof f.title === 'string' ? f.title.trim().slice(0, 120) : undefined }
  })
  return serial(ws.id, async () => {
    await mkdir(dir, { recursive: true, mode: 0o700 })
    inRoot(root, dir) // made just now, or a link put there meanwhile
    const frames = await layout(dir)
    // the cap before a page is written: never half a put
    if (frames.length + new Set(put.map(f => f.name).filter(n => !frames.some(x => x.name === n))).size > MAX_FRAMES) throw new Error(`${MAX_FRAMES} frames at most: laki canvas rm some first`)
    const edges = edgesOf(p.edges, [...new Set([...frames.map(f => f.name), ...put.map(f => f.name)])]) // before any write
    for (const f of put) {
      const was = frames.find(x => x.name === f.name)
      if (f.html !== undefined) writeNoFollow(root, join(dir, `${f.name}.html`), f.html)
      else await rm(join(dir, `${f.name}.html`), { force: true }) // a route now: its old page goes
      const [w, h] = f.size ?? (was ? [was.w, was.h] : [390, 844])
      const right = Math.max(0, ...frames.filter(x => x !== was).map(x => x.x + x.w + GAP))
      const next: Frame = { name: f.name, ...((f.title ?? was?.title) && { title: f.title ?? was?.title }), ...(f.path && { path: f.path }), w, h, x: f.at?.x ?? was?.x ?? right, y: f.at?.y ?? was?.y ?? 0, at: Date.now() }
      if (was) Object.assign(was, next)
      else frames.push(next)
    }
    for (const f of put) if (!f.path) delete frames.find(x => x.name === f.name)?.path // a page again
    await save(dir, frames, { ...(edges && { edges }) })
    if (put.length) wsLog(ws, `canvas: ${put.map(f => f.name).join(', ')} put`)
    void scanArtifacts() // the view's count, and the panel's tab
    return { frames, ...(edges && { edges }) }
  })
}

// frames taken off it, their pages gone
export async function canvasRm(p: { ws: string; names?: unknown }) {
  const names = (Array.isArray(p.names) ? p.names : [p.names]).map(nameOf)
  const { ws, dir } = dirOf(p.ws)
  return serial(ws.id, async () => {
    const frames = await layout(dir)
    const gone = names.filter(n => frames.some(f => f.name === n))
    if (!gone.length) throw new Error(`no frame ${names.join(', ')} (laki canvas read lists them)`)
    for (const n of gone) await rm(join(dir, `${n}.html`), { force: true })
    await save(dir, frames.filter(f => !gone.includes(f.name)))
    void scanArtifacts()
    return { removed: gone }
  })
}

// a frame moved on the canvas (the panel's drag), or given another size (V33: size, as canvasPut's)
export async function canvasMove(p: { ws: string; name?: unknown; x?: unknown; y?: unknown; size?: unknown }) {
  const name = nameOf(p.name)
  const size = p.size === undefined ? undefined : viewportOf(String(p.size))
  if (p.size !== undefined && !size) throw new Error(`${name}: size phone, tablet, laptop, desktop or a width×height (390x844)`)
  const { ws, dir } = dirOf(p.ws)
  return serial(ws.id, async () => {
    const frames = await layout(dir)
    const f = frames.find(x => x.name === name)
    if (!f) throw new Error(`no frame ${name}`)
    Object.assign(f, { x: num(p.x, 'x'), y: num(p.y, 'y'), ...(size && { w: size[0], h: size[1] }) })
    await save(dir, frames)
    return { frames }
  })
}

// Keep as artifact: a frame's page copied out as one of the workspace's Artifacts (<name>.html, or -2, -3…, never
// canvas.html), so it stays when the frame changes or goes
export async function canvasKeep(p: { ws: string; name?: unknown }) {
  const name = nameOf(p.name)
  const { ws, dir, root } = dirOf(p.ws)
  return serial(ws.id, async () => { // after a put under way: never a page half written
    if (!existsSync(join(dir, `${name}.html`))) throw new Error((await layout(dir)).some(f => f.name === name) ? `${name} is a live route of the dev server: no page of its own to keep` : `no frame ${name}`)
    inRoot(root, dir)
    const page = pageOf(dir, name)
    // a new file each time ('wx': a name taken, a link too, even one to nothing, goes on to -2, -3…); canvas.html: export's
    for (let i = 1; i < 1000; i++) {
      const path = i === 1 ? `${name}.html` : `${name}-${i}.html`
      if (path === 'canvas.html') continue
      try {
        writeFileSync(join(root, path), page, { flag: 'wx', mode: 0o644 })
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'EEXIST') continue
        throw e
      }
      void scanArtifacts()
      return { path }
    }
    throw new Error(`${name}: no free name among its Artifacts`)
  })
}

// the whole canvas as one page among its Artifacts (canvas.html): each frame at its place and size, in a sandboxed
// frame of its own, the arrows and the numbered pins over them, to open in a browser or send. A live route has no page to
// put there: a picture of it as it is now (F53), or, with no dev server or no Laki window to take one, its path in words
export async function canvasExport(p: { ws: string }) {
  const { ws, dir, root } = dirOf(p.ws)
  const shots = await serial(`${ws.id} shots`, async () => routeShots(ws.id, (await layout(dir)).filter(f => f.path))) // a queue of their own: a put doesn't wait for them, two exports don't close each other's tab (R160)
  return serial(ws.id, () => exportNow(ws, dir, root, shots))
}
const SHOTS_MAX = 20 << 20 // of base64 in one page; past it, their paths in words
async function routeShots(ws: string, frames: Frame[]) {
  const shots = new Map<string, string>()
  if (!frames.length) return shots
  let room = SHOTS_MAX
  const back = await aside(ws, frames[0].path!)
  try {
    for (const f of frames) {
      try {
        const { path } = await canvasShot({ ws, name: f.name })
        let png: string
        try {
          png = readFileSync(path).toString('base64')
        } finally {
          rmSync(path, { force: true }) // it's in the page: no file of it kept
        }
        if ((room -= png.length) < 0) break
        shots.set(`${f.name} ${f.path}`, png)
      } catch (e) {
        if (/needs Laki's window|nothing listens on|didn't answer/.test((e as Error).message)) break // the next would say the same
      }
    }
  } finally {
    await back().catch(e => wsLog({ id: ws }, `canvas: the agent browser wasn't put back: ${(e as Error).message}`))
  }
  return shots
}
// R160: the shots are taken in a tab of their own, then the workspace's agent browser is as it was: its tab, page and size.
// ponytail: an agent that uses it in the same seconds meets the shots' tab; no free tab for them: its page is opened again
async function aside(ws: string, path: string): Promise<() => Promise<void>> {
  type Tabs = { tabs?: { n: number; url: string; current?: true }[]; viewport?: string }
  const was = (await browse({ ws, op: 'tabs' }).catch(() => undefined)) as Tabs | undefined
  const cur = was?.tabs?.find(t => t.current)
  if (!was?.tabs || !cur) return async () => {} // no window to ask
  const own = await browse({ ws, op: 'tabs', act: 'new', url: path }).then(() => true, e => !/at most/.test((e as Error).message)) // one whose page didn't load is there too
  return async () => {
    const now = (await browse({ ws, op: 'tabs' })) as Tabs
    for (let n = now.tabs?.length ?? 0; n > was.tabs!.length; n--) await browse({ ws, op: 'tabs', act: 'close', n })
    if (was.viewport) await browse({ ws, op: 'viewport', text: was.viewport.replace('×', 'x') })
    if (!cur.url) await browse({ ws, op: 'tabs', act: 'close', n: cur.n }) // it was blank, and the shots' own
    else if (own) await browse({ ws, op: 'tabs', act: 'select', n: cur.n })
    else await browse({ ws, op: 'open', url: cur.url })
  }
}
async function exportNow(ws: { id: string; name?: string }, dir: string, root: string, shots: Map<string, string>) {
  const { frames, edges, pins } = await whole(dir)
  if (!frames.length) throw new Error('no frames on the canvas yet: laki canvas put')
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
  const pad = 40
  const [x0, y0] = [Math.min(...frames.map(f => f.x)), Math.min(...frames.map(f => f.y))]
  const at = (f: Frame) => ({ ...f, x: f.x - x0 + pad, y: f.y - y0 + pad + 24 })
  const by = new Map(frames.map(f => [f.name, at(f)]))
  const lines = edges.map(e => {
    const [ax, ay, bx, by2] = edgeLine(by.get(e.from)!, by.get(e.to)!)
    return `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by2}" marker-end="url(#to)"/>${e.label ? `<text x="${(ax + bx) / 2}" y="${(ay + by2) / 2 - 8}">${esc(e.label)}</text>` : ''}`
  })
  const arrows = lines.length ? `<svg><defs><marker id="to" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"/></marker></defs>${lines.join('')}</svg>` : ''
  const notes = pins.map(p => (f => `<div class="n" style="left:${f.x + (Number(p.x) || 0)}px;top:${f.y + (Number(p.y) || 0)}px"><b>${Number(p.n) || ''}</b><span>${esc(p.text)}</span></div>`)(by.get(p.frame)!))
  const parts = frames.map(f => {
      const note = (s: string) => `<p style="font:14px system-ui;padding:24px;color:#555">${esc(s)}</p>`
      const html = f.path ? note(`Live: ${f.path} on the workspace's dev server`) : (() => { try { return pageOf(dir, f.name) } catch (e) { return note((e as Error).message) } })() // S71: one refused says so in its place
      const { x, y } = by.get(f.name)!
      const head = `<div class="t" style="left:${x}px;top:${y - 24}px">${esc(f.title ?? f.name)} · ${f.w}×${f.h}${f.path ? ` · ${esc(f.path)}` : ''}</div>`
      const shot = f.path && shots.get(`${f.name} ${f.path}`)
      if (shot) return `${head}<img alt="${esc(f.title ?? f.name)}" style="left:${x}px;top:${y}px;width:${f.w}px;height:${f.h}px" src="data:image/png;base64,${shot}">`
      return `${head}<iframe sandbox="allow-scripts" title="${esc(f.title ?? f.name)}" style="left:${x}px;top:${y}px;width:${f.w}px;height:${f.h}px" srcdoc="${esc(html)}"></iframe>`
  })
  const page = `<!doctype html><meta charset="utf-8"><title>Canvas · ${esc(ws.name ?? ws.id)}</title><style>body{margin:0;background:#e9e9ec;font:12px system-ui,sans-serif}\
iframe,img{position:absolute;border:0;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.2)}.t{position:absolute;color:#555;white-space:nowrap}\
svg{position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none}line{stroke:#777;stroke-width:1.5}path,text{fill:#555}text{text-anchor:middle}\
.n{position:absolute;display:flex;gap:4px;align-items:flex-start}.n b{flex:none;min-width:22px;box-sizing:border-box;padding:0 6px;border-radius:11px;background:#2f6fed;color:#fff;line-height:22px;text-align:center}\
.n span{max-width:220px;padding:4px 8px;border-radius:6px;background:#fff;color:#222;box-shadow:0 1px 4px rgba(0,0,0,.3);white-space:pre-wrap;overflow-wrap:anywhere}</style>${[arrows, ...parts, ...notes].join('\n')}\n`
  writeNoFollow(root, join(root, 'canvas.html'), page) // S70: never through a link put there
  void scanArtifacts()
  return { path: 'canvas.html', frames: frames.length }
}

// a frame's picture, as the agent browser shows it at the frame's size (the workspace's agent browser: its size is the
// frame's after), and whether its page is taller than the frame (overflow: the pixels past its bottom)
export async function canvasShot(p: { ws: string; name?: unknown }) {
  const name = nameOf(p.name)
  const { ws, dir } = dirOf(p.ws)
  const f = (await layout(dir)).find(x => x.name === name)
  if (!f) throw new Error(`no frame ${name} (laki canvas read lists them)`)
  const url = f.path ? `http://localhost:${ws.port}${f.path}` : `http://127.0.0.1:${daemonPort}/artifact/${urlKey(`artifact:${ws.id}`)}/${encodeURIComponent(ws.id)}/${DIR}/${encodeURIComponent(name)}.html` // F48: a route, its dev server's
  await browse({ ws: ws.id, op: 'viewport', text: `${f.w}x${f.h}` })
  await browse({ ws: ws.id, op: 'open', url })
  const shot = await browse({ ws: ws.id, op: 'screenshot' })
  const scroll = await browse({ ws: ws.id, op: 'scroll', edge: 'top' }).catch(() => undefined)
  const overflow = Number(scroll?.scrolled?.max) || 0 // the agent browser's scroll: how far its page scrolls past the frame
  return { path: shot.path, w: f.w, h: f.h, ...(overflow > 0 && { overflow }) }
}
