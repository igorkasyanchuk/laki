// #8: a workspace's canvas: HTML frames an agent lays out at real sizes (a 390×844 phone screen, a 1440×900 page, each
// state of a flow) side by side, for the side panel's Canvas tab (pan and zoom; double-click one to use it live). Each
// frame is a page in its storage folder's .canvas/ (hidden: not one of its Artifacts until you Keep it), the layout in
// .canvas/canvas.json; served as its artifacts are (main.ts' GET /artifact/…: the artifact CSP's sandbox, an opaque
// origin, no script reaching Laki). laki canvas put|read|rm|shot|keep|export, and MCP's laki_canvas, call these
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { SHARED, writeAtomic } from '../shared/conn.ts'
import { viewportOf } from '../shared/types.ts'
import { scanArtifacts } from './artifacts.ts'
import { browse, findWs, storageOf, wsLog } from './core.ts'
import { daemonPort } from './remote.ts'
import { urlKey } from './widgets.ts'

export type Frame = { name: string; title?: string; w: number; h: number; x: number; y: number; at: number }
export type FrameIn = { name?: unknown; html?: unknown; size?: unknown; title?: unknown; x?: unknown; y?: unknown }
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

const dirOf = (ref: string) => {
  const ws = findWs(ref)
  const at = storageOf(ws)
  if (!at) throw new Error('a canvas is for a workspace on this Mac (not a host, Terminals or Browsers)')
  return { ws, dir: join(at, DIR) }
}
async function layout(dir: string): Promise<Frame[]> {
  try {
    const v = JSON.parse(await readFile(join(dir, 'canvas.json'), 'utf8'))
    return (Array.isArray(v?.frames) ? v.frames : []).filter((f: Frame) => f && typeof f.name === 'string' && NAME.test(f.name) && existsSync(join(dir, `${f.name}.html`)))
  } catch {
    return []
  }
}
const save = (dir: string, frames: Frame[]) => writeAtomic(join(dir, 'canvas.json'), `${JSON.stringify({ frames }, null, 1)}\n`, SHARED) // a storage folder's: the user's and their agents'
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
  const frames = await layout(dir)
  if (p.name === undefined) return { frames }
  const name = nameOf(p.name)
  if (!frames.some(f => f.name === name)) throw new Error(`no frame ${name} (laki canvas read lists them)`)
  return { frames, html: await readFile(join(dir, `${name}.html`), 'utf8') }
}

// frames put on it, new or replaced: each its page and its size (phone, tablet, laptop, desktop or WxH, a phone's by
// default; a replaced one keeps its own), at x,y or else after the rightmost one
export async function canvasPut(p: { ws: string; frames?: unknown }) {
  const list = Array.isArray(p.frames) ? (p.frames as FrameIn[]) : []
  if (!list.length || list.length > MAX_FRAMES) throw new Error(`frames: 1 to ${MAX_FRAMES}, each a name and its HTML`)
  const { ws, dir } = dirOf(p.ws)
  const put = list.map(f => {
    const name = nameOf(f.name)
    if (typeof f.html !== 'string' || !f.html.trim()) throw new Error(`${name}: its HTML, a page`)
    if (Buffer.byteLength(f.html) > MAX_HTML) throw new Error(`${name}: over 2 MB of HTML`)
    const size = f.size === undefined ? undefined : viewportOf(String(f.size))
    if (f.size !== undefined && !size) throw new Error(`${name}: size phone, tablet, laptop, desktop or a width×height (390x844)`)
    const at = f.x === undefined && f.y === undefined ? undefined : { x: num(f.x ?? 0, 'x'), y: num(f.y ?? 0, 'y') }
    return { name, html: f.html, size, at, title: typeof f.title === 'string' ? f.title.trim().slice(0, 120) : undefined }
  })
  return serial(ws.id, async () => {
    await mkdir(dir, { recursive: true, mode: 0o700 })
    const frames = await layout(dir)
    // the cap before a page is written: never half a put
    if (frames.length + new Set(put.map(f => f.name).filter(n => !frames.some(x => x.name === n))).size > MAX_FRAMES) throw new Error(`${MAX_FRAMES} frames at most: laki canvas rm some first`)
    for (const f of put) {
      const was = frames.find(x => x.name === f.name)
      await writeFile(join(dir, `${f.name}.html`), f.html)
      const [w, h] = f.size ?? (was ? [was.w, was.h] : [390, 844])
      const right = Math.max(0, ...frames.filter(x => x !== was).map(x => x.x + x.w + GAP))
      const next: Frame = { name: f.name, ...((f.title ?? was?.title) && { title: f.title ?? was?.title }), w, h, x: f.at?.x ?? was?.x ?? right, y: f.at?.y ?? was?.y ?? 0, at: Date.now() }
      if (was) Object.assign(was, next)
      else frames.push(next)
    }
    await save(dir, frames)
    wsLog(ws, `canvas: ${put.map(f => f.name).join(', ')} put`)
    void scanArtifacts() // the view's count, and the panel's tab
    return { frames }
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
  const { ws, dir } = dirOf(p.ws)
  return serial(ws.id, async () => { // after a put under way: never a page half written
    if (!existsSync(join(dir, `${name}.html`))) throw new Error(`no frame ${name}`)
    let path = `${name}.html`
    for (let i = 2; existsSync(join(ws.storage!, path)) || path === 'canvas.html'; i++) path = `${name}-${i}.html` // canvas.html: export's, written over each time
    await copyFile(join(dir, `${name}.html`), join(ws.storage!, path))
    void scanArtifacts()
    return { path }
  })
}

// the whole canvas as one page among its Artifacts (canvas.html): each frame at its place and size, in a sandboxed
// frame of its own, to open in a browser or send
export async function canvasExport(p: { ws: string }) {
  const { ws, dir } = dirOf(p.ws)
  return serial(ws.id, () => exportNow(ws, dir))
}
async function exportNow(ws: { id: string; name?: string; storage?: string }, dir: string) {
  const frames = await layout(dir)
  if (!frames.length) throw new Error('no frames on the canvas yet: laki canvas put')
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
  const pad = 40
  const [x0, y0] = [Math.min(...frames.map(f => f.x)), Math.min(...frames.map(f => f.y))]
  const parts = await Promise.all(
    frames.map(async f => {
      const html = await readFile(join(dir, `${f.name}.html`), 'utf8')
      const [x, y] = [f.x - x0 + pad, f.y - y0 + pad + 24]
      return `<div class="t" style="left:${x}px;top:${y - 24}px">${esc(f.title ?? f.name)} · ${f.w}×${f.h}</div><iframe sandbox="allow-scripts" title="${esc(f.title ?? f.name)}" style="left:${x}px;top:${y}px;width:${f.w}px;height:${f.h}px" srcdoc="${esc(html)}"></iframe>`
    }),
  )
  const page = `<!doctype html><meta charset="utf-8"><title>Canvas · ${esc(ws.name ?? ws.id)}</title><style>body{margin:0;background:#e9e9ec;font:12px system-ui,sans-serif}iframe{position:absolute;border:0;background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.2)}.t{position:absolute;color:#555}</style>${parts.join('\n')}\n`
  await writeFile(join(ws.storage!, 'canvas.html'), page)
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
  const url = `http://127.0.0.1:${daemonPort}/artifact/${urlKey(`artifact:${ws.id}`)}/${encodeURIComponent(ws.id)}/${DIR}/${encodeURIComponent(name)}.html`
  await browse({ ws: ws.id, op: 'viewport', text: `${f.w}x${f.h}` })
  await browse({ ws: ws.id, op: 'open', url })
  const shot = await browse({ ws: ws.id, op: 'screenshot' })
  const scroll = await browse({ ws: ws.id, op: 'scroll', edge: 'top' }).catch(() => undefined)
  const overflow = Number(scroll?.scrolled?.max) || 0 // the agent browser's scroll: how far its page scrolls past the frame
  return { path: shot.path, w: f.w, h: f.h, ...(overflow > 0 && { overflow }) }
}
