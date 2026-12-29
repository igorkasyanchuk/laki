// F119: the keys a workspace's .env lacks against its repo's example file (.env.example, .sample, .template or .dist,
// tracked by git, at the root and in the project's folders): a strip over the box, with Add… and Not needed. Looked at
// after a workspace's copy, an Update, and each minute while a file of them changed (main.ts' copied tick). Names only:
// a value is read here to see it's set, never returned, logged or sent
import { constants, copyFileSync, chmodSync, lstatSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { writeAtomic } from '../shared/conn.ts'
import { envLine, envMissing, envPairs } from '../shared/envFile.ts'
import type { EnvMissing, Workspace } from '../shared/types.ts'
import { changed, findWs, git, projectConfig, save, sessions, state, within, wsLog } from './core.ts'

const EXAMPLES = ['.env.example', '.env.sample', '.env.template', '.env.dist']
const FILES = 5 // example files at most
const BIG = 1 << 20
const found = new Map<string, EnvMissing[]>()
const seen = new Map<string, string>() // by workspace: its files as last read
export const envMissingOf = (ws: string) => found.get(ws)
const local = (ws: Workspace) => (p => p && !p.host && !p.kind && !ws.archived && ws.kind === 'worktree' && !ws.host && !ws.forkHeld && ws.codespace === undefined && !ws.id.endsWith('.spare') ? p : undefined)(state.projects.find(x => x.id === ws.project))
const isFile = (f: string) => (s => (s?.isFile() && s.size <= BIG ? s : undefined))(statSync(f, { throwIfNoEntry: false })) // a linked .env is read, never written
const readable = (f: string) => { try { return isFile(f) } catch {} }

export async function envScan(ws: Workspace) {
  const p = local(ws)
  if (!p || state.tabs.some(t => t.workspace === ws.id && t.kind === 'setup' && sessions.get(t.id)?.exited === false)) return // its setup may write one
  const dirs = [...new Set(['', ...(ws.paths ?? p.paths ?? [])])]
  const at = dirs.flatMap(d => {
    try {
      const names = readdirSync(join(ws.path, d)).filter(n => n.startsWith('.env') && readable(join(ws.path, d, n)))
      const example = EXAMPLES.find(e => names.includes(e))
      return example ? [{ d, example, envs: names.filter(n => !/\.(example|sample|template|dist)$/.test(n)).sort() }] : []
    } catch { return [] } // not checked out
  }).slice(0, FILES)
  const given = [...Object.keys(state.settings?.env ?? {}), ...Object.keys(projectConfig(ws).env ?? {}), ...(p.envSkip ?? [])]
  const sig = JSON.stringify([given, at.map(a => [a, [a.example, ...a.envs].map(n => (s => s && [s.mtimeMs, s.size])(readable(join(ws.path, a.d, n))))])])
  if (seen.get(ws.id) === sig) return
  const out: EnvMissing[] = []
  for (const { d, example, envs } of at) {
    const file = join(d, example)
    const tracked = new Set((await git(ws, 'ls-files', '-z', '--', ...[example, ...envs].map(n => join(d, n))).catch(() => '')).split('\0'))
    if (!tracked.has(file)) continue // somebody's own
    const read = (n: string) => readFileSync(join(ws.path, d, n), 'utf8')
    const keys = envMissing(read(example), [...given, ...envs.flatMap(n => [...envPairs(read(n)).keys()])])
    // where Add writes: its .env, else one git ignores (a value put in a tracked .env.test would be committed; .envrc is a script)
    const own = envs.includes('.env') ? '.env' : envs.find(n => n !== '.envrc' && !tracked.has(join(d, n)))
    if (keys.length) out.push({ file: join(d, own ?? '.env'), example: file, keys: keys.slice(0, 50), ...(!own && { none: true as const }) })
  }
  seen.set(ws.id, sig)
  if (JSON.stringify(found.get(ws.id) ?? []) === JSON.stringify(out)) return
  out.length ? found.set(ws.id, out) : found.delete(ws.id)
  changed()
}
const scan = (ws: Workspace) => envScan(ws).catch(e => wsLog(ws, `its .env not compared with the example: ${(e as Error).message}`))
export function envTick() {
  for (const ws of state.workspaces) if (local(ws)) void scan(ws)
  for (const id of [...seen.keys(), ...found.keys()]) if (!state.workspaces.some(w => w.id === id && !w.archived)) seen.delete(id), found.delete(id)
}

// yours: a key added to the .env (the checkout's too with checkout), one this project doesn't need, or no .env yet: the
// example's copy. A file that's a link isn't changed, nor one outside the workspace
export async function envAct(o: { ws: string; act: 'add' | 'skip' | 'copy'; file?: string; key?: string; value?: string; checkout?: boolean }) {
  const ws = findWs(o.ws)
  const p = local(ws)
  const m = found.get(ws.id)?.find(x => x.file === o.file && (o.act === 'copy' ? x.none : x.keys.includes(String(o.key))))
  if (!p || !m) throw new Error('not missing any more')
  const key = String(o.key)
  const plain = (root: string) => {
    const f = join(root, m.file)
    if (!within(realpathSync(root), realpathSync(dirname(f)))) throw new Error(`${m.file} is outside its folder`)
    return { f, s: lstatSync(f, { throwIfNoEntry: false }) }
  }
  if (o.act === 'skip') (p.envSkip = [...new Set([...(p.envSkip ?? []), key])].slice(-200)), save()
  else if (o.act === 'copy') {
    const { f } = plain(ws.path)
    copyFileSync(join(ws.path, m.example), f, constants.COPYFILE_EXCL)
    chmodSync(f, 0o600)
    wsLog(ws, `${m.file}: made from ${basename(m.example)}`)
  } else {
    const value = String(o.value ?? '')
    if (!value.trim() || value.length > 32_000 || /[\r\n\0]/.test(value)) throw new Error('a value: one line')
    const add = (root: string, must: boolean) => {
      const { f, s } = plain(root)
      if (!s?.isFile()) {
        if (must) throw new Error(s ? `${m.file} is a link: Laki doesn't change it` : `no ${m.file} there`)
        return false
      }
      const text = readFileSync(f, 'utf8')
      if (envPairs(text).get(key)) return false
      const nl = text.includes('\r\n') ? '\r\n' : '\n'
      writeAtomic(f, `${text}${!text || text.endsWith('\n') ? '' : nl}${envLine(key, value)}${nl}`, s.mode & 0o7777, { noFollow: dirname(f) })
      return true
    }
    add(ws.path, true)
    const both = o.checkout === true && add(p.path, false)
    wsLog(ws, `${m.file}: ${key} added${both ? ", the checkout's too" : ''}`)
  }
  seen.delete(ws.id)
  if (o.act === 'skip') envTick()
  await envScan(ws)
  return { left: found.get(ws.id) ?? [] }
}
