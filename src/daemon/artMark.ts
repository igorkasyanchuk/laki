// F171: the artifacts called important, first in every list of them. A workspace's files: .laki-important.json in its
// storage folder (paths in it), so an archive, a Restore and a rewrite keep them; its links: their pin (artifacts.ts
// linkPin). A bot's own files and links: Bot.important. MARK_MAX of each, links among them. shelves (U312): each bot's
// important ones, its workspaces' too, for its chat; read again as artifacts are scanned, never per view
import { existsSync, realpathSync, statSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { SHARED, writeAtomic } from '../shared/conn.ts'
import type { Bot, BotShelf } from '../shared/types.ts'
import { artFile, artNo, linkPin, links, readLinks } from './artifacts.ts'
import { artDir, storesOf } from './botWork.ts'
import { changed, findWs, log, save, state } from './core.ts'
import { storageOf } from './storage.ts'
import { readStorage } from './storageIO.ts'

export const MARKS = '.laki-important.json'
export const MARK_MAX = 12
const FULL = `${MARK_MAX} important ones at most, links too: take the mark off one first`
export function marksOf(dir: string | undefined): string[] {
  if (!dir) return []
  try {
    const v: unknown = JSON.parse(readStorage(dir, join(dir, MARKS), 64 << 10, m => log(`artifacts: ${m}`)) ?? '[]')
    return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && !!x && !artNo(x)))].slice(0, MARK_MAX) : []
  } catch {
    return [] // not JSON: an agent wrote over it
  }
}
// important ones first, else as they were
export const first = <T extends { important?: true }>(l: T[]) => [...l.filter(x => x.important), ...l.filter(x => !x.important)]

// a workspace's: path (in its storage folder) or url. One that's gone is dropped at the next write
export async function artMark(p: { ws?: unknown; path?: unknown; url?: unknown; title?: unknown; important?: unknown }) {
  const ws = findWs(String(p.ws ?? ''))
  const dir = storageOf(ws)
  if (!dir) throw new Error(`${ws.name || ws.id}: only a workspace on this Mac has artifacts`)
  const on = p.important !== false
  const pins = (await readLinks(dir)).filter(l => l.pin) // the file's: the view's come with the next scan
  const marks = marksOf(dir).filter(x => existsSync(join(dir, x)))
  if (p.url !== undefined) {
    if (on && !pins.some(l => l.url === p.url) && marks.length + pins.length >= MARK_MAX) throw new Error(FULL)
    await linkPin({ ws: ws.id, url: p.url, title: p.title, pin: on, keep: true })
  } else {
    const path = on ? relative(realpathSync(dir), artFile(dir, p.path)) : String(p.path ?? '')
    if (on && !marks.includes(path) && marks.length + pins.length >= MARK_MAX) throw new Error(FULL)
    writeAtomic(join(dir, MARKS), `${JSON.stringify([...marks.filter(x => x !== path), ...(on ? [path] : [])], null, 1)}\n`, SHARED, { noFollow: dir })
  }
  if (!shelvesNow()) changed() // the lists open now read it again
  return { important: on }
}

// a bot's own: a file of its artifacts, or a link
const plain = (s: unknown, n: number) => String(s ?? '').replace(/[\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
export function botMark(b: Bot, o: { path?: string; url?: string; title?: unknown }, on: boolean) {
  const root = artDir(b.id)
  const was = (b.important ?? []).filter(x => (x.path === undefined || existsSync(join(root, x.path))) && (o.url !== undefined ? x.url !== o.url : x.path !== o.path))
  if (on) {
    if (was.length >= MARK_MAX) throw new Error(FULL)
    if (o.url !== undefined) {
      const u = URL.canParse(o.url) ? new URL(o.url) : undefined
      if (!u || !/^https?:$/.test(u.protocol)) throw new Error(`${o.url || 'a link'}: an http(s) address`)
      if (u.username || u.password) throw new Error('a link with a user or password in it: not kept')
      was.push({ url: o.url, title: plain(o.title, 80) || u.host, at: Date.now() })
    } else was.push({ path: relative(realpathSync(root), artFile(root, o.path)), at: Date.now() })
  }
  b.important = was.length ? was : undefined
  save()
  if (!shelvesNow()) changed()
  return { important: on }
}
// the window's, on a bot's Artifacts tab
export function botArtMark(o: { id?: unknown; path?: unknown; url?: unknown; title?: unknown; important?: unknown }) {
  const b = state.bots?.find(x => x.id === o.id)
  if (!b) throw new Error('no such bot')
  return botMark(b, o.url !== undefined ? { url: String(o.url), title: o.title } : { path: String(o.path ?? '') }, o.important !== false)
}

const shelves = new Map<string, BotShelf[]>()
export const shelfOf = (id: string) => shelves.get(id)
const file = (root: string, path: string) => (st => (st?.isFile() ? { path: join(root, path), name: basename(path), at: st.mtimeMs } : undefined))(statSync(join(root, path), { throwIfNoEntry: false }))
function shelf(b: Bot): BotShelf[] {
  const root = artDir(b.id)
  const own = (b.important ?? []).flatMap((x): BotShelf[] => (x.url !== undefined ? [{ url: x.url, name: x.title ?? x.url, at: x.at }] : (f => (f ? [{ ...f, rel: x.path! }] : []))(file(root, x.path ?? ''))))
  const theirs = storesOf(b).flatMap((w): BotShelf[] => [
    ...marksOf(w.storage).flatMap(p => (f => (f ? [{ ...f, rel: p, ws: w.id }] : []))(file(w.storage!, p))),
    ...(links.get(w.id) ?? []).filter(l => l.pin).map(l => ({ url: l.url, name: l.title, at: l.at, ws: w.id })),
  ])
  return [...own, ...theirs].sort((x, y) => y.at - x.at).slice(0, MARK_MAX)
}
// true: one changed, and the view with it
export function shelvesNow() {
  let moved = false
  for (const id of shelves.keys()) if (!state.bots?.some(b => b.id === id)) shelves.delete(id)
  for (const b of state.bots ?? []) {
    const l = shelf(b)
    if (JSON.stringify(l) === JSON.stringify(shelves.get(b.id) ?? [])) continue
    moved = true
    if (l.length) shelves.set(b.id, l)
    else shelves.delete(b.id)
  }
  if (moved) changed()
  return moved
}
