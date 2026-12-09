// Pasted pictures and attached files (a prompt box's, a terminal's, Telegram's, an agent's screenshot): kept in
// <data>/images and <data>/files, each in its workspace's folder, and tidied by age: moved out of core.ts as they were
// (test/docs.test.ts CORE_MAX); core re-exports them. In core's cycle: nothing here reads another module's binding as it
// loads (test/load-order.test.ts)
import { randomUUID } from 'node:crypto'
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { FILE_MAX, IMAGE_DAYS } from '../shared/types.ts'
import { state } from './core.ts'
import { dir } from './dir.ts'

// a pasted image, kept for an agent's prompt (by its path)
// pasted images and attached files (fileSave's folders) older than settings.imageDays (Settings › AI; unset: IMAGE_DAYS)
// go: as one is saved, and hourly
// each in its workspace's folder (images/<ws>/, files/<ws>/: a wrapped agent reads its own workspace's only, wrapBox.ts),
// one for none (_global: a new workspace's or a to-do's, Laki AI's); dated by its name (<ms>-<hex>), one level down
// too, a folder from before (images/<ms>-<hex>.png at the top) as it was
const DATED = /^\d{10,}-/
export const keepIn = (sub: 'images' | 'files', ws?: unknown) => join(dir, sub, typeof ws === 'string' && state.workspaces.some(w => w.id === ws) ? ws : '_global')
export function imagesTidy() {
  const days = Number(state.settings?.imageDays) >= 1 ? Number(state.settings!.imageDays) : IMAGE_DAYS
  const held = new Set(state.todos?.flatMap(t => t.images ?? []).flatMap(p => [basename(p), basename(dirname(p))])) // a to-do's: kept until it starts (an image by its name, a file by its folder)
  const ls = (d: string) => {
    try {
      return readdirSync(d, { withFileTypes: true })
    } catch {
      return []
    }
  }
  const tidy = (d: string, top: boolean) => {
    for (const f of ls(d))
      if (top && f.isDirectory() && (f.name === '_global' || state.workspaces.some(w => w.id === f.name) || !DATED.test(f.name))) tidy(join(d, f.name), false) // a workspace's folder (never followed: a link isn't one; its id may start with a number, 1234567890-fix)
      else if (DATED.test(f.name)) Number(f.name.split('-')[0]) < Date.now() - days * 86400e3 && !held.has(f.name) && rmSync(join(d, f.name), { force: true, recursive: true })
  }
  for (const sub of ['images', 'files']) tidy(join(dir, sub), true)
}
// what one workspace's folder (or _global) may hold, pictures and files each: past it a save is refused until old ones
// go (imagesTidy). Its files' sizes, one level down (a file's own folder)
export const KEEP_MAX = 200 << 20
function roomIn(d: string, add: number) {
  let used = 0
  const walk = (at: string, deep: boolean) => {
    for (const f of (() => {
      try {
        return readdirSync(at, { withFileTypes: true })
      } catch {
        return []
      }
    })())
      if (f.isDirectory()) deep && walk(join(at, f.name), false)
      else if (f.isFile()) used += statSync(join(at, f.name), { throwIfNoEntry: false })?.size ?? 0
  }
  walk(d, true)
  if (used + add > KEEP_MAX) throw new Error(`no room: ${basename(d) === '_global' ? 'pasted files of no workspace keep' : 'this workspace keeps'} ${KEEP_MAX >> 20} MB at most (older ones go after the days in Settings › AI)`)
}
export function imageSave(o: { data: string; ext?: string; ws?: string }) {
  const ext = ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(o.ext ?? '') ? o.ext : 'png'
  const buf = Buffer.from(o.data, 'base64')
  if (!buf.length || buf.length > 20 << 20) throw new Error('an image up to 20 MB')
  const images = keepIn('images', o.ws)
  mkdirSync(images, { recursive: true, mode: 0o700 })
  imagesTidy()
  roomIn(images, buf.length)
  const path = join(images, `${Date.now()}-${randomUUID().slice(0, 6)}.${ext}`)
  writeFileSync(path, buf)
  return path
}
// any other file attached to a prompt (PromptInput's chips): <data>/files/<ws>/<ms>-<hex>/<its name>, a folder each so the
// name stays as it was (0700, the file 0600); its path goes into the prompt. The name: its last part only, no control
// or bidi characters, never '', '.' or '..', cut to 200 bytes with its extension kept
function fileName(n: unknown) {
  let s = String(n ?? '').split(/[/\\]/).pop()!.replace(/[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu, '').trim()
  if (/^\.*$/.test(s)) s = 'file'
  const ext = extname(s).length <= 16 ? extname(s) : ''
  while (Buffer.byteLength(s) > 200) s = [...s.slice(0, s.length - ext.length)].slice(0, -1).join('') + ext
  return s
}
export function fileSave(o: { name: string; data: string; ws?: string }) {
  const buf = typeof o?.data === 'string' ? Buffer.from(o.data, 'base64') : null
  if (!buf || buf.length > FILE_MAX) throw new Error('a file up to 25 MB')
  imagesTidy()
  roomIn(keepIn('files', o.ws), buf.length)
  const at = join(keepIn('files', o.ws), `${Date.now()}-${randomUUID().slice(0, 6)}`)
  mkdirSync(at, { recursive: true, mode: 0o700 })
  const path = join(at, fileName(o.name))
  writeFileSync(path, buf, { mode: 0o600 })
  return path
}
