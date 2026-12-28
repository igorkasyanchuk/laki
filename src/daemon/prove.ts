// F112: do the tests a branch adds fail on the code before it? Its new and changed test files (what else is under a test
// folder with them) over a detached worktree of the merge base in <data>/prove/<ws>, the workspace's dependency folders
// cloned in; the files run there, then in the workspace. Only on a click, the user's; the worktree goes whatever happens
// (proveTidy: what a daemon that died left). ponytail: a dependency the branch added is there too; one language at a time
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import type { Project, Proved, Workspace } from '../shared/types.ts'
import { TEST_PATH } from '../shared/shipTests.ts'
import { testFails } from '../shared/testFails.ts'
import { filesCmd } from '../shared/testOne.ts'
import { isTestPath } from '../shared/walk.ts'
import { findProject, findWs, git, log, trustedCfg, worktreeDo } from './core.ts'
import { dir } from './dir.ts'
import { g, gStdin, treeOf } from './files.ts'
import { SAFE_GIT } from './gitFence.ts'
import { wsDir } from './sparse.ts'
import { step } from './verify.ts'
import { cloneDirs, copyIncludes } from './worktreeOps.ts'

const PROVE_MIN = 5
// a runner's words for a module, a name or a package that isn't there: the test never ran, which proves nothing
export const MISSING = /cannot find (module|package)|ERR_MODULE_NOT_FOUND|ModuleNotFoundError|ImportError|No module named|does not provide an export|cannot load such file|uninitialized constant|failed to resolve import|no required module provides|command not found|is not a function|\.go:\d+:\d+: undefined: /i
// named or placed as a test, but nothing a runner takes: a snapshot, a fixture, tsconfig.spec.json
const DATA = /\.(snap|json|ya?ml|md|txt|csv|html|css|xml|svg|png|jpe?g|gif|webp)$/i
const proveDir = () => join(dir, 'prove')
const busy = new Set<string>()

const drop = (ws: { id: string; project: string }) => dropOld(findProject(ws.project), join(proveDir(), ws.id))
// a detached worktree of a commit, the workspace's dependency folders cloned in (F172's too: baseRun.ts), and its end
export async function makeOld(ws: Workspace, at: string, sha: string): Promise<Workspace> {
  const proj = findProject(ws.project)
  mkdirSync(dirname(at), { recursive: true, mode: 0o700 })
  const there: Workspace = { ...ws, path: at, cloned: undefined, unrestored: undefined }
  await worktreeDo(proj, () => git(proj, ...SAFE_GIT, 'worktree', 'add', '--detach', at, sha))
  await cloneDirs({ ...proj, path: ws.path }, there, () => false, true) // the workspace's first: copyIncludes clones the checkout's where none is
  await copyIncludes(proj, there)
  return there
}
// proj: none, it went: git's own prune does the rest
export async function dropOld(proj: Project | undefined, at: string) {
  if (proj) await worktreeDo(proj, () => git(proj, ...SAFE_GIT, 'worktree', 'remove', '--force', at)).catch(() => {}) // half made, or gone
  rmSync(at, { recursive: true, force: true })
  if (proj) await worktreeDo(proj, () => git(proj, 'worktree', 'prune')).catch(e => log(`${at}: ${(e as Error).message}`))
}
export async function proveTidy() {
  for (const id of existsSync(proveDir()) ? readdirSync(proveDir()) : []) {
    if (busy.has(id)) continue
    try {
      await drop(findWs(id))
    } catch {
      rmSync(join(proveDir(), id), { recursive: true, force: true }) // its workspace went since: git's own prune does the rest
    }
  }
}

export async function testProve(o: { ws: string }): Promise<Proved> {
  const ws = findWs(o.ws)
  if (ws.kind !== 'worktree' || ws.host || ws.archived) throw new Error('only in a worktree on this Mac')
  if (busy.has(ws.id)) throw new Error('its tests are being tried already')
  busy.add(ws.id)
  try {
    return await prove(ws)
  } finally {
    await drop(ws)
      .catch(e => log(`prove ${ws.id}: ${(e as Error).message}`)) // a file still being written there: proveTidy's
      .finally(() => busy.delete(ws.id))
  }
}
async function prove(ws: Workspace): Promise<Proved> {
  const proj = findProject(ws.project)
  const base = await git(ws, 'merge-base', ws.base, 'HEAD')
  const tree = await treeOf(ws)
  const all = (await g(ws, ['diff', '--name-only', '--no-renames', '--diff-filter=AM', '-z', base, tree])).split('\0').filter(f => f && (isTestPath(f) || TEST_PATH.test(f)))
  const at = relative(ws.path, wsDir(ws)) // F6: where its scripts run
  const files = all.filter(f => TEST_PATH.test(f) && !DATA.test(f) && (!at || f.startsWith(`${at}/`)))
  if (!files.length) throw new Error('this branch adds or changes no test file')
  const script = (() => {
    try {
      return String(JSON.parse(readFileSync(join(wsDir(ws), 'package.json'), 'utf8')).scripts?.test ?? '')
    } catch {
      return ''
    }
  })()
  const cmd = filesCmd(files.map(f => (at ? f.slice(at.length + 1) : f)), proj.config?.testFiles ?? trustedCfg(proj).testFiles, script)
  if (!cmd) throw new Error('how do these test files run? Set "testFiles" in .laki.json: a command with {files}, as "npx vitest run {files}"')

  await drop(ws) // a dead daemon's
  const there = await makeOld(ws, join(proveDir(), ws.id), base)
  await gStdin(there, [...SAFE_GIT, 'checkout', tree, '--pathspec-from-file=-', '--pathspec-file-nul'], all.join('\0'))

  const before = await step(there, 'prove', cmd, false, [], 'the new tests on the old code', PROVE_MIN)
  const late = `took over ${PROVE_MIN} minutes`
  if (before.late) return { verdict: 'unsure', files, why: `on the old code they ${late}` }
  if (before.code !== 0 && MISSING.test(before.raw)) return { verdict: 'unsure', files, why: 'on the old code they need something the branch adds: they never ran', out: before.out }
  const now = await step(ws, 'prove', cmd, false, [], 'the new tests', PROVE_MIN)
  if (now.code !== 0) return { verdict: 'red', files, ...(now.late && { why: late }), out: now.out }
  if (before.code === 0) return { verdict: 'same', files }
  const n = testFails(before.raw)?.failed
  return { verdict: 'proved', files, ...(n && { n }), out: before.out }
}
