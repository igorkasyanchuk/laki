// #2: build output of idle workspaces cleared: daily (buildTick, hourly: settings.buildClean on, off unless turned on),
// as you press its button (Settings › Resources › Disk: diskTidy 'build', the user's only) or dry (laki doctor --disk).
// Only in Laki's worktrees on this Mac, untouched BUILD_DAYS (pr.ts lastTouch: a turn, a look, a commit) with nothing at
// work there (pr.ts busyWhy: an agent, a queued message, a program in a terminal, a dev server, a workflow). Each of
// BUILD_OUT (or the trusted .laki.json's buildOutput) that is a real folder (no link on its way) inside the worktree,
// git ignores (with no tracked file in it), and wasn't written in BUILD_DAYS (ponytail: its own time and its entries', not every file under it).
// Xcode's DerivedData: a folder whose info.plist WorkspacePath is in one of those idle worktrees, or under a project's
// worktree folder (core.ts worktreesOf) and gone (a deleted workspace's), not written in BUILD_DAYS; shared caches
// (ModuleCache.noindex, Gradle's, CocoaPods') never. Each sweep's result: state.buildFreed (the Disk page's line)
import { existsSync } from 'node:fs'
import { lstat, readdir, readFile, realpath, rm, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, normalize, sep } from 'node:path'
import type { Workspace } from '../shared/types.ts'
import { changed, log, projectArchived, run, save, state, trustedCfg, worktreesOf } from './core.ts'
import { inRig } from './dir.ts'
import { busyWhy, lastTouch } from './pr.ts'
import { du, servesNow } from './resources.ts'
import { safeOn } from './safe.ts'

export const BUILD_DAYS = 3
export const BUILD_OUT = ['ios/build', 'android/app/build', 'android/build', '.next', '.nuxt', '.svelte-kit', '.turbo', 'target']
const DAY = 86400e3
export type BuildGoes = { ws?: string; name: string; path: string; bytes: number }
let going = false

const inside = (root: string, p: string) => p === root || p.startsWith(root.endsWith(sep) ? root : root + sep)
const relOk = (r: unknown): r is string => typeof r === 'string' && !!r.trim() && !isAbsolute(r) && !normalize(r).split(sep).includes('..') && normalize(r) !== '.'
const named = (w: Workspace) => w.name ?? w.id
// when it was last written: the folder's time and its entries'
async function written(p: string) {
  let at = (await stat(p)).mtimeMs
  for (const e of await readdir(p).catch(() => [])) at = Math.max(at, await lstat(join(p, e)).then(s => s.mtimeMs, () => 0))
  return at
}
// its build folders that may go
async function wsOut(w: Workspace, before: number): Promise<{ rel: string; path: string }[]> {
  const root = await realpath(w.path).catch(() => '')
  if (!root) return []
  const p0 = state.projects.find(x => x.id === w.project)
  const own = p0 ? trustedCfg(p0).buildOutput : undefined
  const list = Array.isArray(own) ? own.filter(relOk).slice(0, 20) : BUILD_OUT
  const found: string[] = []
  for (const rel of list) {
    const p = join(root, normalize(rel))
    const st = await lstat(p).catch(() => undefined)
    if (!st?.isDirectory()) continue // none, a file or a link
    if ((await realpath(p).catch(() => '')) !== p || p === root) continue // a link on its way: out of the worktree, maybe
    if ((await written(p).catch(() => Infinity)) >= before) continue
    found.push(p.slice(root.length + 1))
  }
  if (!found.length) return []
  // git's own ignore rules (a tracked folder isn't ignored): what it prints is what it ignores
  const out = await run('git', ['-C', root, 'check-ignore', '--', ...found.map(r => `${r}/`)]).then(r => r.stdout, (e: { stdout?: string }) => e.stdout ?? '')
  const ign = new Set(out.split('\n').map(s => s.trim().replace(/\/$/, '')).filter(Boolean))
  // a folder with a tracked file in it (one added past .gitignore with -f) stays: its changes would go with it; git
  // failing: all stay
  const tracked = await run('git', ['-C', root, 'ls-files', '-z', '--', ...found]).then(r => r.stdout.split('\0').filter(Boolean), () => undefined)
  if (!tracked) return []
  return found.filter(r => ign.has(r) && !tracked.some(f => f.startsWith(`${r}/`))).map(rel => ({ rel, path: join(root, rel) }))
}
// Xcode's DerivedData of Laki's worktrees: idle ones' and gone ones'
async function derived(idle: Workspace[], before: number): Promise<BuildGoes[]> {
  const base = join(homedir(), 'Library/Developer/Xcode/DerivedData')
  if (process.platform !== 'darwin' && !inRig()) return []
  const roots = state.projects.filter(p => !p.host).map(worktreesOf)
  const live = state.workspaces.filter(w => !w.archived && !w.host)
  const goes: BuildGoes[] = []
  for (const e of await readdir(base).catch(() => [])) {
    if (e.startsWith('.') || e === 'ModuleCache.noindex' || e === 'SymbolCache.noindex') continue // shared by every project
    const p = join(base, e)
    if (!(await lstat(p).catch(() => undefined))?.isDirectory()) continue
    const plist = await readFile(join(p, 'info.plist'), 'utf8').catch(() => '')
    let at = /<key>WorkspacePath<\/key>\s*<string>([^<]*)<\/string>/.exec(plist)?.[1]?.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    if (!at && plist && process.platform === 'darwin') at = await run('plutil', ['-extract', 'WorkspacePath', 'raw', '-o', '-', join(p, 'info.plist')]).then(r => r.stdout.trim(), () => '') // a binary one
    if (!at || !isAbsolute(at)) continue
    const w = live.find(x => inside(x.path, at))
    if (w ? !idle.includes(w) : !roots.some(r => inside(r, at)) || existsSync(at)) continue // a live one at work, or not Laki's
    if ((await written(p).catch(() => Infinity)) >= before) continue
    goes.push({ ...(w && { ws: w.id }), name: `${w ? named(w) : 'a deleted workspace'}: Xcode's DerivedData ${e}`, path: p, bytes: (await du(p)) ?? 0 })
  }
  return goes
}
export async function buildSweep(o: { dry?: boolean; days?: number; now?: number } = {}): Promise<{ goes: BuildGoes[]; bytes: number }> {
  if (going) throw new Error('build output is being cleared now')
  going = true
  try {
    const now = o.now ?? Date.now()
    const days = o.days ?? BUILD_DAYS
    const before = now - days * DAY
    const idle = state.workspaces.filter(w => w.kind === 'worktree' && !w.archived && !w.host && w.codespace === undefined && !projectArchived(w.project) && now - lastTouch(w, now) >= days * DAY && !busyWhy(w))
    const goes: BuildGoes[] = []
    for (const w of idle) for (const { rel, path } of await wsOut(w, before)) goes.push({ ws: w.id, name: `${named(w)}: ${rel}`, path, bytes: (await du(path)) ?? 0 })
    goes.push(...(await derived(idle, before)))
    if (o.dry) return { goes, bytes: goes.reduce((n, g) => n + g.bytes, 0) }
    const gone: BuildGoes[] = []
    for (const g of goes) {
      const w = g.ws ? state.workspaces.find(x => x.id === g.ws) : undefined
      if (w && (busyWhy(w) || (await servesNow(w.id)))) continue // at work again meanwhile, or a server on any port (F95)
      await rm(g.path, { recursive: true, force: true }).then(() => gone.push(g), e => log(`build output: ${g.path} not cleared: ${(e as Error).message}`))
    }
    const bytes = gone.reduce((n, g) => n + g.bytes, 0)
    state.buildFreed = { at: now, bytes, ws: new Set(gone.map(g => g.ws ?? g.path)).size }
    save()
    changed()
    if (gone.length) log(`build output: cleared ${gone.length} folders, ${(bytes / 1e9).toFixed(1)} GB`)
    return { goes: gone, bytes }
  } finally {
    going = false
  }
}
// hourly: once a day, with settings.buildClean on
export async function buildTick(now = Date.now()) {
  if (state.settings?.buildClean !== true || safeOn() || going) return
  if (now - (state.buildFreed?.at ?? 0) < DAY) return
  await buildSweep({ now })
}
