// R189: the work only this Mac has, in a backup (laki backup --work; settings.backupWork: the weekly one's): a git bundle
// per project, work/<n>.bundle, of what no remote has: each live workspace's branch and its uncommitted files (as a commit
// on top, archiveKeep's: ignored files, a .env among them, never), what Archive, the trash and a failed Restore keep
// (refs/laki), and a commit on no branch (R259: a detached HEAD, an archived one whose branch is gone). Nothing a
// remote lacks: no bundle. work/manifest.json: whose each ref is, the origin (no credentials), the root commits. The refs
// it makes (TEMP) go again, an earlier run's too. One project that fails is named, the backup goes on.
// Back: dataBackup.ts puts the folder in <data>/restored-work; workRestore fetches each bundle into refs/laki/restored/ of
// the project with the same root commit, moving no branch; workStart makes a workspace of one entry
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { secretsIn } from '../shared/secrets.ts'
import { type Project, type Workspace, wsShown } from '../shared/types.ts'
import { exec, firstLine, log, SAFE_GIT, state, wsNew } from './core.ts'
import { dir } from './dir.ts'
import { archiveKeep } from './files.ts'

const TEMP = 'refs/laki/work/'
const BACK = 'refs/laki/restored/'
const TEXT_MAX = 1 << 20 // a file read for secrets: this big at most
type Entry = { ref: string; kind: 'files' | 'branch' | 'archived' | 'trash' | 'head' | 'unrestored' /* R259: a commit on no branch; files a Restore couldn't put back */; ws?: string; name: string; branch?: string; forkHeld?: string /* S111: its workspace's, for the one made of it */ }
type Packed = { name: string; file: string; origin?: string; roots: string[]; entries: Entry[] }
export type WorkDone = { projects: number; entries: number; bytes: number; secrets: string[]; failed: string[] }

const git = async (p: Project, args: string[], timeout = 60_000) => (await exec(p, 'git', [...SAFE_GIT, ...args], { timeout, maxBuffer: 64 << 20 })).stdout.trim()
const roots = async (p: Project) => (await git(p, ['rev-list', '--max-parents=0', 'HEAD'])).split('\n').filter(Boolean)
const mine = () => state.projects.filter(p => !p.host && !p.kind && p.git !== false && existsSync(p.path))
const drop = async (p: Project) => {
  for (const r of (await git(p, ['for-each-ref', '--format=%(refname)', TEMP])).split('\n').filter(Boolean)) await git(p, ['update-ref', '-d', r])
}

// R258: one at a time in a repository: a dry run's (Settings' count) beside the weekly one's, or two worktrees of it added
// as projects, would drop each other's TEMP refs half way
const turns = new Map<string, Promise<unknown>>()
async function inRepo<T>(p: Project, f: () => Promise<T>): Promise<T> {
  const key = await git(p, ['rev-parse', '--path-format=absolute', '--git-common-dir']).then(d => realpathSync(d), () => p.path)
  const mine = (turns.get(key) ?? Promise.resolve()).then(f, f)
  const over: Promise<unknown> = mine.catch(() => {}).then(() => turns.get(key) === over && turns.delete(key))
  turns.set(key, over)
  return mine
}
// what one project has that no remote does; into: its bundle's path (none: only counted)
async function packed(p: Project, failed: string[], into?: string): Promise<{ entries: Entry[]; bytes: number; secrets: string[] } | undefined> {
  await drop(p) // one cut short
  try {
    const all: Entry[] = []
    const secrets: string[] = []
    const wss = state.workspaces.filter(w => w.project === p.id && !w.host && w.codespace === undefined)
    for (const w of wss.filter(x => !x.archived && existsSync(x.path))) {
      const ref = `${TEMP}${w.id}`
      const has = await archiveKeep(w, ref, false, true).catch(e => (failed.push(`${p.name}, ${wsShown(w)}: ${firstLine(e)}`), false)) // its commits still go
      if (!has) {
        const at = await loose(p, w) // R259: under a ref of its own meanwhile, nothing switched; with files, their commit is on it
        if (at) await git(p, ['update-ref', `${ref}-head`, at]), all.push({ ref: `${ref}-head`, kind: 'head', ws: w.id, name: wsShown(w) })
        continue
      }
      all.push({ ref, kind: 'files', ws: w.id, name: wsShown(w), branch: w.branch })
      secrets.push(...(await secretFiles(p, w, ref)))
    }
    const refs = new Map((await git(p, ['for-each-ref', '--format=%(refname) %(objectname)', 'refs/heads', 'refs/laki/archived', 'refs/laki/archived-head', 'refs/laki/trash', 'refs/laki/unrestored'])).split('\n').map(l => l.split(' ') as [string, string]))
    for (const w of wss) if (w.branch && refs.has(`refs/heads/${w.branch}`)) all.push({ ref: `refs/heads/${w.branch}`, kind: 'branch', ws: w.id, name: wsShown(w), branch: w.branch })
    for (const [ref, sha] of refs) {
      const m = /^refs\/laki\/(archived|trash|archived-head|unrestored)\/(.+)$/.exec(ref)
      if (!m) continue
      const id = m[1] === 'unrestored' ? m[2].replace(/-\d+$/, '') : m[2] // <ws>-<time>
      const w = state.workspaces.find(x => x.id === id) ?? state.wsTrash?.find(x => x.id === id)
      // R259: its branch's last commit, there with the branch or under its files already
      if (m[1] === 'archived-head' && (refs.get(`refs/heads/${w?.branch}`) === sha || (await git(p, ['rev-parse', '-q', '--verify', `refs/laki/archived/${id}^`]).catch(() => '')) === sha)) continue
      all.push({ ref, kind: m[1] === 'archived-head' ? 'head' : (m[1] as 'archived' | 'trash' | 'unrestored'), ws: id, name: w?.name || id })
    }
    const entries: Entry[] = []
    const commits = new Set<string>()
    for (const e of all) {
      if (entries.some(x => x.ref === e.ref) || !Number(await git(p, ['rev-list', '--count', '-1', e.ref, '--not', '--remotes']))) continue
      const at = e.kind === 'branch' || e.kind === 'head' ? await git(p, ['rev-parse', e.ref]) : e.ref
      if (e.kind === 'head' && commits.has(at)) continue // on a branch, or in here, already
      const held = [...state.workspaces, ...(state.wsTrash ?? [])].find(w => w.id === e.ws)?.forkHeld
      commits.add(at), entries.push({ ...e, ...(held && { forkHeld: held }) })
    }
    if (!entries.length) return
    const what = [...entries.map(e => e.ref), '--not', '--remotes']
    if (into) await git(p, ['bundle', 'create', '--quiet', into, ...what], 10 * 60_000)
    return { entries, secrets, bytes: into ? statSync(into).size : Number(await git(p, ['rev-list', '--objects', '--disk-usage', ...what], 5 * 60_000)) || 0 }
  } finally {
    await drop(p).catch(e => log(`backup: ${p.name}: ${TEMP} left: ${firstLine(e)}`))
  }
}
// R259: a folder's commit on a detached HEAD that no branch has
async function loose(p: Project, w: Workspace) {
  const here = (...a: string[]) => git(p, ['-C', w.path, ...a])
  const at = await here('rev-parse', '-q', '--verify', 'HEAD').catch(() => '')
  if (!at || (await here('symbolic-ref', '-q', 'HEAD').then(() => true, () => false))) return
  return (await here('for-each-ref', '--contains', at, '--count=1', '--format=%(refname)', 'refs/heads')) ? undefined : at
}
// its uncommitted files with something that looks like a secret, by path
async function secretFiles(p: Project, w: Workspace, ref: string) {
  const names = (await git(p, ['diff', '--name-only', '--no-renames', '--diff-filter=d', '-z', `${ref}^`, ref]).catch(() => '')).split('\0').filter(Boolean)
  return names.flatMap(n => {
    const f = join(w.path, n)
    try {
      if (statSync(f).size > TEXT_MAX) return []
      const text = readFileSync(f, 'utf8')
      return !text.includes('\0') && secretsIn(text).length ? [`${wsShown(w)}: ${n}`] : []
    } catch {
      return [] // a link that leads nowhere, or gone meanwhile
    }
  })
}
// into: the backup's work/ folder; none: only what it would add
export async function workBackup(into?: string): Promise<WorkDone> {
  const done: WorkDone = { projects: 0, entries: 0, bytes: 0, secrets: [], failed: [] }
  const list: Packed[] = []
  if (into) await mkdir(into, { mode: 0o700 })
  for (const p of mine())
    try {
      const file = `${list.length + 1}.bundle`
      const r = await inRepo(p, () => packed(p, done.failed, into && join(into, file)))
      if (!r) continue
      const origin = (await git(p, ['remote', 'get-url', 'origin']).catch(() => '')).replace(/(\/\/)[^/@]*@/, '$1')
      list.push({ name: p.name, file, ...(origin && { origin }), roots: await roots(p), entries: r.entries })
      done.projects++, (done.entries += r.entries.length), (done.bytes += r.bytes), done.secrets.push(...r.secrets.map(s => `${p.name}: ${s}`))
    } catch (e) {
      done.failed.push(`${p.name}: ${firstLine(e)}`)
      log(`backup: ${p.name}'s work left out: ${firstLine(e)}`)
    }
  if (into) await writeFile(join(into, 'manifest.json'), JSON.stringify({ made: Date.now(), projects: list }, null, 2), { mode: 0o600 })
  return done
}

// ---------- back: <data>/restored-work
const at = () => join(dir, 'restored-work')
export type WorkBack = { id: string; project: string; name: string; kind: Entry['kind']; branch?: string }
function kept(): Packed[] {
  if (!existsSync(join(at(), 'manifest.json'))) throw new Error('no work was restored: laki restore a backup made with --work first')
  const l = (JSON.parse(readFileSync(join(at(), 'manifest.json'), 'utf8')) as { projects?: unknown }).projects
  return (Array.isArray(l) ? (l as Packed[]) : []).filter(x => typeof x?.name === 'string' && /^\d+\.bundle$/.test(String(x.file)) && Array.isArray(x.entries) && Array.isArray(x.roots))
}
const homeOf = async (k: Packed) => {
  for (const p of mine()) if ((await roots(p).catch(() => [] as string[])).some(r => k.roots.includes(r))) return p
}
const refOf = (e: Entry) => `${BACK}${e.ref.replace(/^refs\//, '')}`
// each project's bundle, checked, then fetched under refs/laki/restored: no branch moves; what can't be, with why
export async function workRestore(): Promise<{ entries: WorkBack[]; failed: string[] }> {
  const entries: WorkBack[] = []
  const failed: string[] = []
  for (const [i, k] of kept().entries()) {
    const p = await homeOf(k)
    if (!p) {
      failed.push(`${k.name}: no project here has its history${k.origin ? ` (clone ${k.origin}, add it, then again)` : ''}`)
      continue
    }
    try {
      const file = join(at(), k.file)
      await git(p, ['bundle', 'verify', '--quiet', file], 5 * 60_000)
      await git(p, ['fetch', '--quiet', '--no-tags', '--no-write-fetch-head', file, `+refs/*:${BACK}*`], 10 * 60_000)
      entries.push(...k.entries.map((e, n) => ({ id: `${i + 1}.${n + 1}`, project: p.name, name: String(e.name), kind: e.kind, ...(e.branch && { branch: String(e.branch) }) })))
    } catch (e) {
      failed.push(`${k.name}: ${/prerequisite/i.test(String((e as { stderr?: string }).stderr)) ? 'commits it builds on are missing here: git fetch, then again' : firstLine(e)}`)
    }
  }
  return { entries, failed }
}
// a new workspace of one of them: its commits on a new branch, its uncommitted files uncommitted again
export async function workStart(p: { id?: unknown }) {
  const [i, n] = String(p.id).split('.').map(Number)
  const k = kept()[i - 1]
  const e = k?.entries[n - 1]
  const proj = k && (await homeOf(k))
  if (!e || !proj) throw new Error(`no restored work ${String(p.id)}: laki restore --work lists it`)
  const ref = await git(proj, ['rev-parse', '--verify', `${refOf(e)}^{commit}`]).catch(() => { throw new Error('laki restore --work first: it isn\'t in the repository yet') })
  // a branch: an empty commit on it, which snap takes off again: started there, but against the project's base (its own
  // tip as its base would show no change, and leave Ship nothing to ship)
  const snap = e.kind === 'branch' || e.kind === 'head' ? await git(proj, ['-c', 'user.name=Laki', '-c', 'user.email=laki@localhost', 'commit-tree', '--no-gpg-sign', '-p', ref, '-m', 'Laki: a restored branch', `${ref}^{tree}`]) : ref
  const ws = await wsNew({ project: proj.id, name: `${e.name}-restored`.replace(/[^\w.-]+/g, '-').slice(0, 40), preset: 'shell', snap, ...(typeof e.forkHeld === 'string' && { forkHeld: e.forkHeld }) })
  return { id: ws.id, branch: ws.branch, path: ws.path }
}
