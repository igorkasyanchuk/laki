// Copied files (copyIncludes': .env and what .worktreeinclude or the project's copy list names): each one copied into a
// worktree is kept with what was written (its hash, and the checkout's size and mtime then) in the storage folder's
// .laki-copied.json. A tick a minute compares: behind when the checkout's file changed and the worktree's copy is still
// what was copied (Update copies it again), diverged when both changed (Update only when named: the user's yes; an
// .env-like file's keys that differ, by name, never a value). A deleted source drops out. Not on an SSH host or a
// codespace (nothing is copied there). ponytail: the first 200 files of up to 1 MB each (.worktreeinclude's and the
// copy list's come first): a node_modules copied whole (copyIgnored) isn't followed
import { createHash, randomBytes } from 'node:crypto'
import { chmodSync, constants, copyFileSync, lstatSync, readFileSync, realpathSync, renameSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Project, Workspace } from '../shared/types.ts'
import { writeAtomic } from '../shared/conn.ts'
import { changed, findWs, state, within, wsLog } from './core.ts'
import { envScan, envTick } from './envMissing.ts'
export { envAct, envMissingOf } from './envMissing.ts'
import { storageOf } from './storage.ts'
import { readStorage } from './storageIO.ts'

type Rec = { hash: string; size: number; mtime: number }
export type Copied = { behind: string[]; diverged: string[] }
const MAX = 200
const BIG = 1 << 20
const recs = new Map<string, Record<string, Rec>>() // by workspace, as its file has them
const found = new Map<string, Copied>() // the tick's
export const copiedOf = (ws: string) => found.get(ws)
const fileOf = (ws: Workspace, make = false) => (s => s && join(s, '.laki-copied.json'))(make ? storageOf(ws) : ws.storage) // a read makes no folder
const plain = (f: string) => (s => (s?.isFile() ? s : undefined))(lstatSync(f, { throwIfNoEntry: false })) // a file, not a link
const hashOf = (f: string) => (s => (s && s.size <= BIG ? createHash('sha256').update(readFileSync(f)).digest('hex') : undefined))(plain(f))
function recsOf(ws: Workspace) {
  if (recs.has(ws.id)) return recs.get(ws.id)
  const f = fileOf(ws)
  try {
    const r = f ? (JSON.parse(readStorage(dirname(f), f, 1 << 20, m => wsLog(ws, `copied files: ${m}`)) ?? 'null') as Record<string, Rec>) : undefined // R89: never a FIFO's wait
    if (r && typeof r === 'object') return recs.set(ws.id, r).get(ws.id)
  } catch {}
}
function keep(ws: Workspace, r: Record<string, Rec>) {
  recs.set(ws.id, r)
  const f = fileOf(ws, true)
  if (f) try { writeAtomic(f, JSON.stringify(r), 0o600, { noFollow: dirname(f) }) } catch (e) { wsLog(ws, `copied files: not kept: ${(e as Error).message}`) }
}

// copyIncludes' end: what the worktree has of the list now, as the checkout has it (copied now, or before: a spare's, a
// restore's), kept. The spare worktree keeps nothing: its workspace, once taken, does
export function copiedKeep(proj: Project, ws: Workspace, rels: Iterable<string>) {
  if (state.workspaces.some(w => w.id === ws.id && w.path !== ws.path)) return // F112: its try-out worktree (prove.ts): the workspace's own record stays
  void setTimeout(() => void envScan(ws).catch(() => {}), 500).unref() // F119: once its first files are in; the tick says a failure
  if (proj.host || ws.codespace !== undefined || ws.id.endsWith('.spare')) return
  const r: Record<string, Rec> = {}
  const was = recsOf(ws)
  for (const rel of rels) {
    if (Object.keys(r).length >= MAX) break
    const s = plain(join(proj.path, rel))
    const h = s && s.size <= BIG ? hashOf(join(ws.path, rel)) : undefined
    if (s && h && h === hashOf(join(proj.path, rel))) r[rel] = { hash: h, size: s.size, mtime: s.mtimeMs }
    else if (h && was?.[rel]) r[rel] = was[rel] // yours, put back by a Restore: still followed from the copy it began as
  }
  if (Object.keys(r).length || was) keep(ws, r)
}

// each minute (main.ts' ticks): every live local worktree's copied files against its checkout's
export function copiedTick() {
  envTick()
  let moved = false
  for (const ws of state.workspaces) {
    const p = state.projects.find(x => x.id === ws.project)
    const r = p && !p.host && !p.kind && !ws.archived && ws.kind === 'worktree' && ws.codespace === undefined ? recsOf(ws) : undefined
    const f = r ? compare(p!, ws, r) : undefined
    if (JSON.stringify(f) !== JSON.stringify(found.get(ws.id))) (moved = true), f ? found.set(ws.id, f) : found.delete(ws.id)
  }
  for (const id of found.keys()) if (!state.workspaces.some(w => w.id === id)) (moved = true), found.delete(id)
  for (const id of recs.keys()) if (!state.workspaces.some(w => w.id === id)) recs.delete(id)
  if (moved) changed()
}
function compare(p: Project, ws: Workspace, r: Record<string, Rec>): Copied | undefined {
  const out: Copied = { behind: [], diverged: [] }
  let edit = false
  for (const [rel, k] of Object.entries(r)) {
    const s = plain(join(p.path, rel))
    if (!s || s.size > BIG) {
      delete r[rel] // its source deleted (or grown past 1 MB): nothing to follow
      edit = true
      continue
    }
    if (s.size === k.size && s.mtimeMs === k.mtime) continue // the checkout's as copied
    const hs = hashOf(join(p.path, rel))
    const hd = hashOf(join(ws.path, rel))
    if (hs === k.hash || (hd && hd === hs)) Object.assign(k, { hash: hs, size: s.size, mtime: s.mtimeMs }), (edit = true) // touched, or both the same now
    else if (hd) (hd === k.hash ? out.behind : out.diverged).push(rel) // none: the worktree's copy deleted, its own choice
  }
  if (edit) keep(ws, r)
  return out.behind.length || out.diverged.length ? out : undefined
}

// Update: the files named (a diverged one only so: the user's yes), else every behind one, copied again from the
// checkout; project: each of its workspaces' behind ones (the project page's Update all). As copyIncludes: never
// through a link, nor into a folder the worktree links out
export function copiedUpdate(o: { ws?: string; project?: string; files?: string[] }) {
  const wss = typeof o.project === 'string' ? state.workspaces.filter(w => w.project === o.project && found.has(w.id)) : [findWs(String(o.ws ?? ''))]
  const updated: { ws: string; file: string }[] = []
  for (const ws of wss) {
    const f = found.get(ws.id)
    const r = recsOf(ws)
    const p = state.projects.find(x => x.id === ws.project)
    if (!f || !r || !p) continue
    const want = !o.project && Array.isArray(o.files) ? o.files.filter(x => f.behind.includes(x) || f.diverged.includes(x)) : f.behind
    const done: string[] = []
    for (const rel of want) {
      const src = join(p.path, rel)
      const dst = join(ws.path, rel)
      try {
        if (!plain(src) || !plain(dst) || !within(realpathSync(ws.path), realpathSync(dirname(dst)))) continue
        const tmp = `${dst}.laki-${randomBytes(4).toString('hex')}` // a new file renamed over it: a link put there since is replaced, never written through
        try {
          copyFileSync(src, tmp, constants.COPYFILE_EXCL)
          chmodSync(tmp, plain(src)!.mode & 0o7777)
          renameSync(tmp, dst)
        } finally {
          rmSync(tmp, { force: true })
        }
        const s = plain(src)!
        r[rel] = { hash: hashOf(dst)!, size: s.size, mtime: s.mtimeMs }
        done.push(rel)
      } catch (e) {
        wsLog(ws, `copied files: ${rel}: ${(e as Error).message}`)
      }
    }
    if (!done.length) continue
    keep(ws, r)
    wsLog(ws, `copied again from the checkout: ${done.join(', ')}`)
    updated.push(...done.map(file => ({ ws: ws.id, file })))
  }
  copiedTick()
  return { updated }
}

// an .env-like file's keys that differ between the checkout and the worktree, by name only: never a value
const ENVISH = /(^|\/)\.env[\w.-]*$|\.env$/
const keysOf = (f: string) => new Map(readFileSync(f, 'utf8').split('\n').flatMap(l => (m => (m ? [[m[1], m[2].trim()] as const] : []))(/^\s*(?:export\s+)?([A-Za-z_][\w.-]*)\s*=(.*)$/.exec(l))))
export function copiedKeys(o: { ws: string; file: string }) {
  const ws = findWs(o.ws)
  const f = found.get(ws.id)
  const p = state.projects.find(x => x.id === ws.project)
  if (!p || !f || !(f.behind.includes(o.file) || f.diverged.includes(o.file))) throw new Error(`${o.file} isn't a copied file that changed`)
  if (!ENVISH.test(o.file)) throw new Error(`${o.file} isn't an .env file: open both to compare`)
  const [a, b] = [join(p.path, o.file), join(ws.path, o.file)]
  if (!plain(a) || !plain(b)) throw new Error(`${o.file} isn't a plain file on both sides now`) // never through a link
  const there = keysOf(a)
  const here = keysOf(b)
  return {
    added: [...there.keys()].filter(k => !here.has(k)), // in the checkout's only
    removed: [...here.keys()].filter(k => !there.has(k)), // in the worktree's only
    changed: [...there.keys()].filter(k => here.has(k) && here.get(k) !== there.get(k)),
  }
}
