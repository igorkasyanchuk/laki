// a worktree's files: the diff against its base and its size, Changes' revert and redo, the side panel's tree,
// reads and writes, and the agent browser's uploads (uploadFiles). core.ts imports it, and its users import it directly.

export { wsOverview } from './branchRows.ts' // F279: with the module that has each one's numbers
import { execFile } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { closeSync, constants, copyFileSync, type Dirent, existsSync, fstatSync, lstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, readSync, realpathSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs'
import { lstat, readFile, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker } from 'node:worker_threads'
import { readJson, SHARED, writeAtomic } from '../shared/conn.ts'
import { diffPath } from '../shared/diffPath.ts'
import { type Coverage, LCOV_MAX, mergeCov, parseLcov } from '../shared/lcov.ts'
import { LOCK_MAX, type LockDiff, lockDiff } from '../shared/lockDiff.ts'
import { type Collision, generatedOf, lockReadable, collisionsOf, RADAR_SKIP, type Ranges, rangesOf } from '../shared/overlap.ts'
import { importPath, importsIn, type SplitFile, splitPlan as planOf } from '../shared/split.ts'
import type { Blame, Broken, Conflict, Stat, Workspace } from '../shared/types.ts'
import { followOf } from '../shared/botLive.ts'
import { FILE_MAX } from '../shared/types.ts'
import { changed, clients, type Conn, exec, findProject, findWs, firstLine, git, hasRef, log, noNested, prOf, q, run, save, shellCwd, state, trustedCfg, within, wsLog } from './core.ts'
import { dir } from './dir.ts'
import { away, broken, HERE, hostUp, live, slot, sshIn } from './hosts.ts'
import { diffFiles } from './pr.ts'
import { type officeSecret, type Sheet, SHEET_MAX, TOO_BIG } from './sheet.ts'
import { type Doc, DOC_MAX } from './doc.ts'
import { type Deck, SLIDES_MAX } from './slides.ts'
import { PDF_MAX, pdfOf } from './pdf.ts'
import { type DbAsk, DB_MAX, isDb } from './db.ts'
import { projectRoots } from './folderMove.ts'
import { onlyHere, outOfCone } from './sparse.ts'

// ---------- the worktree as a tree

export const turnDir = join(dir, 'turns')
const lines = new Map<string, Promise<unknown>>() // by workspace: one git add at a time on its index
export const g = async (ws: Workspace, args: string[], env?: NodeJS.ProcessEnv) => (await run('git', ['-c', 'core.quotePath=false', '--literal-pathspecs', ...noNested(ws, args)], { cwd: ws.path, env: env ?? process.env, maxBuffer: 256 << 20 })).stdout
// g with what git reads on its stdin (--pathspec-from-file=- and the like: thousands of paths, never past E2BIG)
export const gStdin = (ws: Workspace, args: string[], input: string, env?: NodeJS.ProcessEnv) =>
  new Promise<string>((ok, no) => {
    const p = execFile('git', ['-c', 'core.quotePath=false', '--literal-pathspecs', ...noNested(ws, args)], { cwd: ws.path, ...(env && { env }), maxBuffer: 256 << 20 }, (e, out, err) => (e ? no(Object.assign(e, { stderr: err })) : ok(out)))
    p.stdin?.on('error', () => {}) // git gone before it read it all (EPIPE): its exit says why
    p.stdin?.end(input)
  })
const emptyDir = (p: string) => {
  try {
    return !readdirSync(p).length
  } catch {
    return false
  }
}
// Laki's index of a workspace (treeOf's; Ship's copy of it, ext ship): in turnDir, a host's in Laki's folder there
// (hostUp's dir), out of a sandboxed agent's reach as turnDir is. gAt: git on one, there too (each call an ssh)
export const turnIndex = async (ws: Workspace, ext = 'index') => `${ws.host ? `${(await hostUp(ws.host)).dir}/turns` : turnDir}/${ws.id}.${ext}`
export const gAt = (ws: Workspace, idx: string, args: string[]) =>
  ws.host ? exec(ws, 'env', [`GIT_INDEX_FILE=${idx}`, 'git', '-c', 'core.quotePath=false', '--literal-pathspecs', ...noNested(ws, args)]).then(r => r.stdout) : g(ws, args, { ...process.env, GIT_INDEX_FILE: idx })
const shOk = (ws: Workspace, script: string, ...a: string[]) => exec(ws, 'sh', ['-c', script, 'sh', ...a]).then(() => true, () => false)
// a copy of the workspace's own index (not gAt: --git-path index would be Laki's)
async function indexTo(ws: Workspace, idx: string) {
  const src = resolve(ws.path, await git(ws, 'rev-parse', '--git-path', 'index'))
  if (!ws.host) copyFileSync(src, idx)
  else if (!(await shOk(ws, 'mkdir -p "$3" && chmod 700 "$3" && cp "$1" "$2"', src, idx, dirname(idx)))) throw new Error('no index')
}
const unhide = async (ws: Workspace, idx: string, paths: string[]) => {
  for (const bit of ['--no-skip-worktree', '--no-assume-unchanged']) for (let i = 0; i < paths.length; i += 500) await gAt(ws, idx, ['update-index', bit, '--', ...paths.slice(i, i + 500)]) // git takes one bit a call
}
// R113: tracked files git was told not to look at (skip-worktree, assume-unchanged) that differ from the index all the
// same: git status, add -A and Ship say nothing of them. Compared on a copy of the index with both bits off, the
// workspace's own left as it is; not one outside a sparse workspace's folders, nor one that isn't there
export async function hiddenEdits(ws: Workspace): Promise<string[]> {
  const there = (p: string) => ws.host || !!lstatSync(join(ws.path, p), { throwIfNoEntry: false })
  const marked = new Set((await git(ws, 'ls-files', '-v', '-z')).split('\0').filter(l => /^[Sa-z] /.test(l)).map(l => l.slice(2)).filter(p => !outOfCone(ws, p) && there(p)))
  if (!marked.size) return []
  const idx = await turnIndex(ws, `hidden-${randomBytes(4).toString('hex')}`) // a look's own: the window's (wsPeek) may still run beside an archive's
  if (!ws.host) mkdirSync(turnDir, { recursive: true, mode: 0o700 })
  try {
    await indexTo(ws, idx)
    await unhide(ws, idx, [...marked])
    return (await gAt(ws, idx, ['diff', '--name-only', '-z', '--no-ext-diff', '--diff-filter=MT'])).split('\0').filter(p => marked.has(p)) // M, T: one deleted by hand isn't an edit
  } finally {
    if (ws.host) await shOk(ws, 'rm -f "$1"', idx)
    else rmSync(idx, { force: true })
  }
}
// the worktree as a tree, untracked files too (turns.ts' turns, verify.ts' Done check; Ship's, fresh: the index as it is
// now, as git add -A would start from, what you staged by hand or took out included; a host's worktree: Ship's only)
// hidden (archiveKeep's, R113): files whose skip-worktree and assume-unchanged bits are off here, on an index of its own:
// the next turn's never sees them
// whole: every untracked file in it, however big (an archive's, Ship's, a batch step's; fresh is). A turn's and a Done
// check's (R194) leave out untracked ones over SKIP_OVER: git add would write each into the user's .git, at every turn;
// treeSkipped says which. Tracked files are always in it. ponytail: a big file stays out of Undo, rewind and a fork
export const SKIP_OVER = Number(process.env.LAKI_TURN_FILE_MAX) || 50 << 20
export type Skipped = { path: string; bytes: number }
const skips = new Map<string, Skipped[]>() // by workspace and tree, the newest 200
export const treeSkipped = (ws: Workspace, tree?: string): Skipped[] => skips.get(`${ws.id} ${tree}`) ?? []
export const skippedBack = (ws: string, tree: string, big: Skipped[]) => void skips.set(`${ws} ${tree}`, big) // a tree of before a restart (turns.ts turnsAdopt)
async function tooBig(ws: Workspace): Promise<Skipped[]> {
  const out = await g(ws, ['ls-files', '--others', '--exclude-standard', '-z']).catch(() => '') // by its own index: what the user added is tracked
  return out.split('\0').flatMap(path => (s => (s?.isFile() && s.size > SKIP_OVER ? [{ path, bytes: s.size }] : []))(path && !path.endsWith('/') ? lstatSync(join(ws.path, path), { throwIfNoEntry: false }) : undefined))
}
export function treeOf(ws: Workspace, fresh = false, hidden: string[] = [], whole = fresh) {
  const run1 = async () => {
    const idx = await turnIndex(ws, hidden.length ? 'keep' : 'index')
    const gi = (...args: string[]) => gAt(ws, idx, args)
    if (ws.host) await shOk(ws, 'mkdir -p "$1" && chmod 700 "$1"', dirname(idx))
    else mkdirSync(turnDir, { recursive: true, mode: 0o700 })
    const cone = ws.kind === 'worktree' && !ws.host && !!ws.paths // F6: files outside its folders aren't there: only its own index knows they aren't deleted
    let all = cone ? ['--sparse'] : [] // a new file an agent made outside them too
    if (fresh || cone || !(ws.host ? await shOk(ws, '[ -e "$1" ]', idx) : existsSync(idx)))
      try {
        await indexTo(ws, idx) // its stat data: add -A hashes only what changed
        await unhide(ws, idx, hidden)
      } catch {
        await gi('read-tree', 'HEAD').catch(() => {}) // a repo with no commit yet: none
        all = []
      }
    // a gitlink: add -A runs git status in it, under its config (core.ts' noNested), and takes no flag against it. Off
    // this index (Laki's, the agent can't touch it), add -A takes the folder back by its HEAD alone
    const links = (await gi('ls-files', '-s', '-z')).split('\0').filter(l => l.startsWith('160000 ')).map(l => ({ sha: l.split(' ')[1], path: l.slice(l.indexOf('\t') + 1) }))
    if (links.length) await gi('update-index', '--force-remove', '--', ...links.map(l => l.path))
    const big = whole || ws.host ? [] : await tooBig(ws)
    if (!big.length) await gi('add', '-A', ...all)
    else {
      const env = { ...process.env, GIT_INDEX_FILE: idx }
      await gStdin(ws, ['update-index', '--force-remove', '-z', '--stdin'], big.map(f => `${f.path}\0`).join(''), env) // in Laki's index from when it was small
      await gi('add', '-u', ...all)
      const not = new Set(big.map(f => f.path))
      const small = (await gi('ls-files', '--others', '--exclude-standard', '-z')).split('\0').filter(p => p && !not.has(p)).map(p => p.replace(/\/$/, '')) // a repo inside: its folder, as add -A takes it
      // not git add of these paths: one gone since the list was made would fail all of it, and it matches each file against each path
      // --replace, as git add does: a file where the index has a folder (F6: one not checked out), or a folder where it has a file
      if (small.length) await gStdin(ws, ['update-index', '--add', '--remove', '--replace', '-z', '--stdin'], small.map(p => `${p}\0`).join(''), env)
    }
    // a submodule never checked out (an empty folder, as git worktree add leaves it): nothing for add -A to take back
    for (const l of links) if (ws.host ? await shOk(ws, '[ -d "$1" ] && [ -z "$(ls -A "$1")" ]', l.path) : emptyDir(join(ws.path, l.path)) || (outOfCone(ws, l.path) && !existsSync(join(ws.path, l.path)))) await gi('update-index', '--add', '--cacheinfo', `160000,${l.sha},${l.path}`)
    const tree = (await gi('write-tree')).trim()
    if (big.length) skips.delete(`${ws.id} ${tree}`), skips.set(`${ws.id} ${tree}`, big)
    if (skips.size > 200) skips.delete(skips.keys().next().value!)
    if (hidden.length) rmSync(idx, { force: true })
    return tree
  }
  const p = (lines.get(ws.id) ?? Promise.resolve()).then(run1, run1)
  lines.set(ws.id, p.catch(() => {}))
  return p
}

// ---------- the diff against the base

// U363: the branch a worktree's changes count from, the one helper of Changes, Review, the diff size, the file views and
// Ship: its open PR's base as origin has it, when that's another branch than its own (unless you picked one yourself:
// wsBase); else origin's of its base when your local one is only behind it (one with commits of its own stays: origin's
// would show them as this branch's); else its base (no origin, offline). A merged PR's: its base as it was, origin's has
// the branch's commits by now. No fetch: the refs as they are, at most one git call, whether one is behind kept by their shas
const behindOf = new Map<string, boolean>()
export async function baseRef(ws: Workspace): Promise<string> {
  const pr = prOf(ws.id)
  if (pr?.state === 'MERGED') return ws.base
  const own = ws.base.replace(/^origin\//, '')
  if (pr?.state === 'OPEN' && pr.base && pr.base !== own && !ws.basePicked && (await hasRef(ws, `refs/remotes/origin/${pr.base}`))) return `origin/${pr.base}`
  if (!own || own !== ws.base) return ws.base
  const [theirs, ours] = (await git(ws, 'rev-parse', `refs/remotes/origin/${own}^{commit}`, `refs/heads/${own}^{commit}`).catch(() => '')).split('\n')
  if (!theirs || !ours || theirs === ours) return ws.base
  const key = `${theirs} ${ours}`
  if (!behindOf.has(key)) (behindOf.size > 500 && behindOf.clear()), behindOf.set(key, await git(ws, 'merge-base', '--is-ancestor', ours, theirs).then(() => true, () => false))
  return behindOf.get(key) ? `origin/${own}` : ws.base
}

// what a workspace's changes are against: a worktree's merge base with its base branch (baseRef), else HEAD
// uncommitted: Changes' and Review's Uncommitted, what isn't committed yet (against HEAD)
const diffBase = (ws: Workspace, uncommitted?: boolean) => (ws.kind === 'worktree' && !uncommitted ? baseRef(ws).then(b => git(ws, 'merge-base', b, 'HEAD')).catch(() => 'HEAD') : Promise.resolve('HEAD'))

// the text as git wrote it but its last newline (git() trims: a last line's trailing spaces would go, and a hunk to
// revert would no longer match the file); a/ and b/ whatever the user's config says (diff.mnemonicPrefix, noprefix,
// srcPrefix): Changes, Review and Revert read each file's name off them
const AB = ['--src-prefix=a/', '--dst-prefix=b/']
// since: a commit of the branch (Changes' Since: only what changed after it, what isn't committed too), by its sha:
// one HEAD has behind it, never a flag or another ref's name to git. noSpace: Hide whitespace (git diff -w) for the
// text only: files' +/- (numstat) stay git's, and a file whose changes are all whitespace is in files, not in the text
// U1: every untracked file is in files (Ship commits them all), its diff only for the first UNTRACKED_MAX; omitted says
// which files' diffs aren't here (untracked: past those; truncated: cut by the size cap), so Review never marks one
// viewed unread; path: that one file's diff alone (Review's Load diff)
const UNTRACKED_MAX = 100
const UNQUOTED = ['-c', 'core.quotePath=false'] // names as they are, in the text as in files
// git diff --raw --numstat -z's files: the raw half's status (A, D, R, else M) and a rename's old name, the other's +/-
export function statFiles(z: string) {
  const at = z.split('\0')
  const how = new Map<string, { status: string; old?: string }>()
  const files: { path: string; add: number; del: number; status: string; old?: string }[] = []
  for (let i = 0; i < at.length; i++) {
    const raw = /^:\d+ \d+ \S+ \S+ ([A-Z])/.exec(at[i])?.[1]
    if (raw) {
      const old = raw === 'R' || raw === 'C' ? at[++i] : undefined
      how.set(at[++i], { status: 'ADR'.includes(raw) ? raw : raw === 'C' ? 'A' : 'M', ...(raw === 'R' && { old }) })
      continue
    }
    const [add, del, ...p] = at[i].split('\t')
    if (del === undefined) continue
    const path = p.join('\t') || at[(i += 2)] // a rename's: no name here, then the old one and the new
    files.push({ path, add: Number(add) || 0, del: Number(del) || 0, status: 'M', ...how.get(path) })
  }
  return files
}
type Diff = { base: string; from: string; sig?: string; files: { path: string; add: number; del: number; status: string; gen?: true }[]; diff: string; omitted?: { untracked: string[]; truncated: string[] } }
// R153: what a diff is made of, as one hash: how it's asked, its base, HEAD, git's status and each file it names (size,
// times), with no git diff run. Changes and Review send back the one they have (have): the same, nothing is read again.
// ponytail: not an SSH host's (its files' times would take a call of their own): its diff is always whole
async function diffSig(ws: Workspace, from: string, how: unknown[], only: string[]): Promise<string | undefined> {
  if (ws.host) return
  try {
    const [[top, head], st] = await Promise.all([git(ws, 'rev-parse', '--show-toplevel', 'HEAD').then(o => o.split('\n')), exec(ws, 'git', ['--no-optional-locks', 'status', '--porcelain', '-z', '--untracked-files=all', ...only]).then(r => r.stdout)])
    const h = createHash('sha1').update(JSON.stringify([how, from, head, st]))
    for (const e of st.split('\0').filter(Boolean)) {
      const s = lstatSync(join(top, e.slice(3)), { bigint: true, throwIfNoEntry: false }) // a rename's old name: gone, whatever's cut off it
      if (s?.isDirectory()) return // a submodule, a repo inside: a new commit there changes neither its folder nor this status
      h.update(`${s?.size} ${s?.mtimeNs} ${s?.ctimeNs}\n`)
    }
    return h.digest('hex')
  } catch {
    return // no commit yet, a file in a folder that went: whole
  }
}
export async function diff(ref: string, uncommitted?: boolean, since?: string, noSpace?: boolean, path?: string): Promise<Diff>
export async function diff(ref: string, uncommitted?: boolean, since?: string, noSpace?: boolean, path?: string, have?: string): Promise<Diff | { same: true }>
export async function diff(ref: string, uncommitted?: boolean, since?: string, noSpace?: boolean, path?: string, have?: string): Promise<Diff | { same: true }> {
  const ws = findWs(ref)
  if (path !== undefined && (typeof path !== 'string' || !path || path.startsWith('/') || path.split('/').includes('..'))) throw new Error(`${String(path)}: a file of the workspace, by its path in it`)
  const only = path === undefined ? [] : ['--', `:(literal)${path}`]
  if (since !== undefined && (!/^[0-9a-f]{7,64}$/.test(since) || !(await git(ws, 'merge-base', '--is-ancestor', since, 'HEAD').then(() => true, () => false)))) throw new Error(`${since.slice(0, 12)} isn't a commit of this branch`)
  const from = since ?? (await diffBase(ws, uncommitted))
  const sig = typeof have === 'string' ? await diffSig(ws, from, [ws.base, !!uncommitted, !!noSpace, path], only) : undefined // before the diff: a file changed meanwhile is read again
  if (sig && sig === have) return { same: true }
  const [text, numstat, untracked] = await Promise.all([
    exec(ws, 'git', [...UNQUOTED, 'diff', '--no-color', '--no-ext-diff', ...AB, ...(noSpace ? ['-w'] : []), '-M', from, ...only]).then(r => r.stdout.replace(/\n$/, '')),
    git(ws, 'diff', '--raw', '--numstat', '-z', '-M', from, ...only),
    git(ws, ...UNQUOTED, 'ls-files', '--others', '--exclude-standard', ...only),
  ])
  const files = statFiles(numstat)
  let out = text
  const allNew = untracked.split('\n').filter(Boolean)
  const newFiles = allNew.slice(0, UNTRACKED_MAX)
  // a host's in one go, each after a NUL (git's diff of a file with one says Binary files … differ)
  const each = 'for f; do printf "\\000"; git -c core.quotePath=false diff --no-color --src-prefix=a/ --dst-prefix=b/ --no-index -- /dev/null "$f"; done; true'
  // R137: this Mac's 8 at a time, in order, no more once the text is past MAX: those only have their lines counted
  const MAX = 4 << 20
  const past = new Map<string, number>()
  let size = text.length
  const diffs = !ws.host
    ? await Promise.all(
        newFiles.map(f =>
          slot(HERE, async () => {
            if (size > MAX) return past.set(f, (await linesOf(ws, f).catch(() => 0)) ?? 0), ''
            const d = await run('git', [...UNQUOTED, 'diff', '--no-color', ...AB, '--no-index', '--', '/dev/null', f], { cwd: ws.path, maxBuffer: 16 << 20 }).then(
              r => r.stdout,
              e => String(e.stdout ?? ''), // exit 1: there are differences
            )
            size += d.length
            return d
          }),
        ),
      )
    : newFiles.length
      ? await exec(ws, 'sh', ['-c', each, 'sh', ...newFiles]).then(r => r.stdout.split('\0').slice(1), () => [])
      : []
  for (const [i, f] of newFiles.entries()) {
    const d = diffs[i] ?? ''
    if (past.has(f)) {
      files.push({ path: f, add: past.get(f)!, del: 0, status: 'A' })
      continue
    }
    out += (out ? '\n' : '') + d.replace(/\n$/, '')
    files.push({ path: f, add: d.split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')).length, del: 0, status: 'A' })
  }
  const over = allNew.slice(UNTRACKED_MAX)
  for (const f of over) files.push({ path: f, add: 0, del: 0, status: 'A' })
  // the files whose diff the cap cuts into or off (by its header: diffFiles' way)
  const heads = out.length > MAX ? [...out.matchAll(/^diff --git .*$/gm)] : []
  const truncated = [...heads.flatMap((m, i) => ((heads[i + 1]?.index ?? out.length) > MAX ? [diffPath(m[0]) ?? ''] : [])), ...past.keys()]
  return { base: ws.kind === 'worktree' ? await baseRef(ws) : ws.base, from, ...(sig && { sig }), files: await genMark(ws, files), diff: out.length > MAX ? out.slice(0, MAX) + CUT : out, ...((over.length || truncated.length) && { omitted: { untracked: over, truncated } }) }
}
const CUT = '\n… (cut)'
// the changed files' generated mark (gen: Changes and Review fold it; nothing else reads it): shared/overlap.ts
// generatedOf, one git check-attr for all of them in the worktree; its failure (a folder gone, a host down): lock files only
export async function genMark<T extends { path: string }>(ws: Workspace, files: T[]): Promise<(T & { gen?: true })[]> {
  if (!files.length) return files
  const paths = files.map(f => f.path)
  const said = (await Promise.all(Array.from({ length: Math.ceil(paths.length / 500) }, (_, i) => exec(ws, 'git', ['check-attr', '-z', 'linguist-generated', '--', ...paths.slice(i * 500, i * 500 + 500)], { timeout: 15000 }).then(r => r.stdout, () => ''))))
    .join('') // 500 paths a call: a huge diff's stay under the argument limit (an ssh line's too)
  const gen = generatedOf(paths, said)
  return files.map(f => (gen.has(f.path) ? { ...f, gen: true as const } : f))
}

// ---------- Changes' base: another branch for a worktree's diff and later compares (its base deleted, or wrong)

// the branches a worktree could compare with: local ones and origin's, its own branch left out; gone: its base isn't
// there any more (Changes says so)
export async function baseBranches(ref: string) {
  const ws = findWs(ref)
  if (ws.kind !== 'worktree') throw new Error(`${ws.id} is the repo's folder: it has no base`)
  const refs = (await git(ws, 'for-each-ref', '--format=%(refname:short)', 'refs/heads', 'refs/remotes/origin')).split('\n').filter(b => b && b !== ws.branch && b !== 'origin/HEAD' && b !== 'origin')
  const gone = !(await git(ws, 'rev-parse', '--verify', '-q', `${ws.base}^{commit}`).catch(() => ''))
  return { base: ws.base, gone, local: refs.filter(b => !b.startsWith('origin/')), remote: refs.filter(b => b.startsWith('origin/')) }
}

// a new base: a local branch, else origin's of that name; the worktree, its branch and its PR stay as they are
export async function wsBase(o: { ws: string; base: string }) {
  const ws = findWs(o.ws)
  if (ws.kind !== 'worktree') throw new Error(`${ws.id} is the repo's folder: it has no base`)
  const want = String(o.base ?? '').trim()
  if (!want || want.startsWith('-') || /\s/.test(want)) throw new Error(`base ${want || '(none)'}? a branch name`)
  // a branch only (never HEAD, a sha or HEAD~3: Commits, Ship and the radar read the base as a branch)
  const has = (r: string) => git(ws, 'show-ref', '--verify', '-q', r).then(() => true, () => false)
  const theirs = want.startsWith('origin/') ? want : `origin/${want}`
  const base = (await has(`refs/heads/${want}`)) ? want : (await has(`refs/remotes/${theirs}`)) ? theirs : ''
  if (!base) throw new Error(`no branch ${want} in ${ws.name ?? ws.id}`)
  if (base === ws.branch) throw new Error(`${base} is this workspace's own branch`)
  ws.base = base
  if (base.replace(/^origin\//, '') === prOf(ws.id)?.base) delete ws.basePicked
  else ws.basePicked = true // over its PR's (baseRef)
  save()
  changed()
  void scanStats(ws.id) // its diff size against the new base now
  return { base }
}

// ---------- the branch's commits: the side panel's Commits

// what the branch adds over its base (a worktree's; a folder's own: what no remote has), newest first, 200 at most, each
// pushed (some remote has it) or not
export async function commits(ref: string) {
  const ws = findWs(ref)
  if (state.projects.find(p => p.id === ws.project)?.git === false) throw new Error(`${ws.name ?? ws.id}: not a git repo`)
  const base = ws.kind === 'worktree' ? [await baseRef(ws)] : []
  const [log, unpushed] = await Promise.all([
    exec(ws, 'git', ['log', '--no-color', '-n', '201', '--format=%H%x1f%h%x1f%an%x1f%at%x1f%s', 'HEAD', '--not', ...(base.length ? base : ['--remotes']), '--'], { timeout: 30000 }).then(r => r.stdout),
    git(ws, 'rev-list', 'HEAD', '--not', ...base, '--remotes'), // a failure is the tab's error, never "all pushed"
  ]).catch(e => {
    throw new Error(`git log: ${firstLine(String(e.stderr || e.message))}`)
  })
  const out = new Set(unpushed.split('\n').filter(Boolean))
  const list = log
    .split('\n')
    .filter(Boolean)
    .map(l => {
      const [sha, short, author, at, ...said] = l.split('\x1f')
      return { sha, short, author, at: Number(at) * 1000, subject: said.join(' '), pushed: !out.has(sha) }
    })
  return { base: base[0], commits: list.slice(0, 200), more: list.length > 200 }
}
// one commit's changes, in diff's shape (a merge's: against its first parent)
export async function commitDiff(ref: string, sha: string) {
  const ws = findWs(ref)
  if (!/^[0-9a-f]{7,40}$/.test(String(sha))) throw new Error('a commit: its hash')
  const text = await exec(ws, 'git', ['show', '--no-color', '--no-ext-diff', ...AB, '-M', '--diff-merges=first-parent', '--format=', sha, '--'], { timeout: 30000 }).then(
    r => r.stdout.replace(/^\n+/, '').replace(/\n$/, ''),
    e => {
      throw new Error(`git show: ${firstLine(String(e.stderr || e.message))}`)
    },
  )
  const MAX = 4 << 20
  return { base: sha.slice(0, 7), from: `${sha.slice(0, 7)}^`, files: diffFiles(text), diff: text.length > MAX ? text.slice(0, MAX) + CUT : text }
}

// ---------- blame and the file on the repo's site: the full review's

// who last changed each line: at the diff's base (old) or as the worktree has it (new: a line not committed yet is the
// zero commit's). --incremental: no file text, each commit's words once
export async function blame(o: { ws: string; path: string; side?: 'old' | 'new'; uncommitted?: boolean }): Promise<Blame> {
  const ws = findWs(o.ws)
  if (state.projects.find(p => p.id === ws.project)?.git === false) throw new Error(`${ws.name}: not a git repo`)
  const rel = inside(ws, String(o.path ?? '')).slice(ws.path.length + 1)
  const at = o.side === 'old' ? [await diffBase(ws, o.uncommitted === true)] : []
  const { stdout } = await exec(ws, 'git', ['blame', '--incremental', ...at, '--', rel], { timeout: 30000 }).catch(e => {
    const why = firstLine(String(e.stderr || e.message))
    throw new Error(/no such path/i.test(why) ? (at.length ? `not in ${o.uncommitted ? 'the last commit' : ws.base}` : 'not committed yet') : `git blame: ${why}`)
  })
  const commits: Blame['commits'] = []
  const idx = new Map<string, number>()
  const lines: number[] = []
  let cur = -1
  for (const l of stdout.split('\n')) {
    const h = /^([0-9a-f]{40,64}) \d+ (\d+) (\d+)$/.exec(l)
    if (h) {
      let i = idx.get(h[1])
      if (i === undefined) idx.set(h[1], (i = commits.push({ sha: h[1], author: '', at: 0, summary: '' }) - 1))
      cur = i
      for (let k = 0; k < +h[3]; k++) lines[+h[2] - 1 + k] = cur
    } else if (cur >= 0) {
      const [key, val = ''] = [l.slice(0, l.indexOf(' ')), l.slice(l.indexOf(' ') + 1)]
      if (key === 'author') commits[cur].author = val
      else if (key === 'author-time') commits[cur].at = Number(val) || 0
      else if (key === 'summary') commits[cur].summary = val
    }
  }
  return { commits, lines: Array.from(lines, x => x ?? -1) }
}

// a remote's web address (https, ssh or scp's form; its user out, and its port but an https one's: ssh's isn't the
// site's), '' when it isn't one
export function webOf(remote: string) {
  const r = remote.trim().replace(/\/+$/, '').replace(/\.git$/, '')
  const m = /^(ssh|git|https?):\/\/(?:[^@/]+@)?([^/:]+)(:\d+)?\/(.+)$/.exec(r)
  if (m) return `https://${m[2]}${/^http/.test(m[1]) ? (m[3] ?? '') : ''}/${m[4]}`
  const scp = /^(?:[\w.-]+@)?([\w.-]+):(?!\/\/)([^\\]+)$/.exec(r)
  return scp ? `https://${scp[1]}/${scp[2]}` : ''
}
// a file's page on origin's site: at the base branch, or at the branch as pushed; line: its anchor. GitLab's and
// Bitbucket's shapes, else GitHub's
export async function fileWeb(o: { ws: string; path: string; at?: 'base' | 'branch'; line?: number }) {
  const ws = findWs(o.ws)
  const rel = inside(ws, String(o.path ?? '')).slice(ws.path.length + 1)
  const web = webOf(await git(ws, 'remote', 'get-url', 'origin').catch(() => ''))
  if (!web) throw new Error('no origin remote with a web address')
  let ref = ws.base?.replace(/^origin\//, '') || (await git(ws, 'symbolic-ref', '--short', '-q', 'refs/remotes/origin/HEAD').catch(() => '')).replace(/^origin\//, '')
  if (o.at === 'branch') {
    if (!ws.branch) throw new Error(`${ws.name} isn't on a branch`)
    if (!(await git(ws, 'for-each-ref', '--count=1', '--format=%(refname)', `refs/remotes/origin/${ws.branch}`).catch(() => ''))) throw new Error(`${ws.branch} isn't on origin: push it first`)
    ref = ws.branch
  }
  if (!ref) throw new Error("the base branch isn't known")
  const path = [...ref.split('/'), ...rel.split('/')].map(encodeURIComponent).join('/')
  const n = Number.isInteger(o.line) && o.line! > 0 ? o.line : 0
  const host = new URL(web).hostname
  if (/(^|\.)bitbucket\.org$/.test(host)) return { url: `${web}/src/${path}${n ? `#lines-${n}` : ''}` }
  return { url: `${web}/${/gitlab/.test(host) ? '-/' : ''}blob/${path}${n ? `#L${n}` : ''}` }
}

// ---------- revert: Changes' hunks, a few lines of one, or a whole file back to the base, each with an Undo

// a patch to take back (git apply -R), or files as they were (a blob's id, none: there was no file)
type Undo = { id: string; at: number; patch?: string; files?: { path: string; blob?: string; x?: true; own?: true }[]; gone?: true; dirs?: string[] } // gone: U184's Delete (fileMoves.ts): dirs its folders, x a program, own: its owner's alone to read
// kept on disk too, so a restart (every update) keeps them: <data>/undos/<ws>.json (the folder 0700, each file 0600,
// writeAtomic), read the first time a workspace's are asked for, written as one is kept or used, gone with the
// workspace (dropWs: undoDrop). A record whose patch is over UNDO_DISK stays in memory only, as before. Not in the
// backup (dir.ts BACKUP_KEEP): undo history stays on this Mac
const undos = new Map<string, Undo[]>()
const UNDOS = 20 // per workspace
const UNDO_DISK = 2 << 20
const undoFile = (ws: string) => (/^[\w.-]+$/.test(ws) ? join(dir, 'undos', `${ws}.json`) : undefined)
function undosOf(ws: string) {
  let l = undos.get(ws)
  if (!l) {
    const f = undoFile(ws)
    const read = f ? readJson<Undo[]>(f) : undefined
    undos.set(ws, (l = Array.isArray(read) ? read.filter(u => typeof u?.id === 'string') : []))
  }
  return l
}
function undosSet(ws: string, l: Undo[]) {
  undos.set(ws, l)
  const f = undoFile(ws)
  if (!f) return
  try {
    const disk = l.filter(u => Buffer.byteLength(u.patch ?? '') <= UNDO_DISK)
    if (!disk.length) return void rmSync(f, { force: true })
    mkdirSync(dirname(f), { recursive: true, mode: 0o700 })
    writeAtomic(f, JSON.stringify(disk), 0o600)
  } catch (e) {
    log(`undo records of ${ws} not kept on disk: ${(e as Error).message}`)
  }
}
export const undoDrop = (ws: string) => void (undos.delete(ws), (f => f && rmSync(f, { force: true }))(undoFile(ws)))
export function keepUndo(ws: Workspace, u: Omit<Undo, 'id' | 'at'>) {
  const id = randomBytes(6).toString('hex')
  undosSet(ws.id, [...undosOf(ws.id), { ...u, id, at: Date.now() }].slice(-UNDOS))
  return { id }
}
const gitWs = (ref: string) => {
  const ws = findWs(ref)
  if (state.projects.find(p => p.id === ws.project)?.git === false) throw new Error(`${ws.name}: not a git repo, no changes to revert`)
  return ws
}
// git apply of a patch in the workspace (-R: taken back), --check first: a failure is git's first line
async function apply(ws: Workspace, patch: string, reverse = false) {
  const args = ['apply', ...(reverse ? ['-R'] : [])]
  if (ws.host) {
    const h = await hostUp(ws.host)
    const cmd = (more: string) => `export PATH=${q(h.path)}; cd ${q(ws.path)} && git ${[...args, ...(more ? [more] : []), '-'].join(' ')}`
    for (const more of ['--check', '']) await sshIn(ws.host, cmd(more), patch).catch(e => { throw new Error(firstLine(e)) })
    return
  }
  const f = join(tmpdir(), `laki-${randomBytes(6).toString('hex')}.patch`)
  writeFileSync(f, patch, { mode: 0o600 })
  try {
    for (const more of [['--check'], []]) await run('git', [...args, ...more, f], { cwd: ws.path }).catch(e => { throw new Error(firstLine(e)) })
  } finally {
    rmSync(f, { force: true })
  }
}

// hunkUndo: one hunk of Changes back to the base: the diff read again (diff's own: a pathspec would break -M's renames,
// and the hunk wouldn't be what Changes showed), the hunk found by its text (the @@ line and its body, \r kept), then a
// forward patch from the worktree to the base. lines: indexes into its body (0: the line after @@), none: all of it
export async function hunkUndo(o: { ws: string; path: string; hunk: string; lines?: number[]; uncommitted?: boolean }) {
  const ws = gitWs(o.ws)
  inside(ws, String(o.path ?? ''))
  if (typeof o.hunk !== 'string' || !o.hunk.startsWith('@@')) throw new Error('which hunk?')
  const changed = new Error(`${o.path} changed since you looked: refresh Changes`)
  const { diff: text } = await diff(ws.id, o.uncommitted === true) // the view's: Uncommitted's hunks are against HEAD
  const all = text.split('\n')
  const start = all.findIndex(l => l.startsWith('diff --git a/') && l.endsWith(` b/${o.path}`))
  if (start < 0) throw changed
  let end = all.findIndex((l, i) => i > start && l.startsWith('diff --git '))
  if (end < 0) {
    if (text.endsWith(CUT)) throw changed // the file runs into the 4 MB cut: its hunks may be whole only in part
    end = all.length
  }
  const head = all.slice(start, end)
  const at = head.findIndex(l => l.startsWith('@@'))
  if (at < 0) throw changed // binary, or only a rename
  const meta = head.slice(0, at)
  const hunks: string[][] = []
  for (const l of head.slice(at)) l.startsWith('@@') ? hunks.push([l]) : hunks.at(-1)!.push(l)
  const hunk = hunks.find(h => h.join('\n') === o.hunk)
  if (!hunk) throw changed
  const mode = (k: string) => meta.find(l => l.startsWith(`${k} file mode `))?.slice(k.length + 11)
  const [added, deleted] = [mode('new'), mode('deleted')]
  const body = hunk.slice(1)
  if (o.lines !== undefined && (!Array.isArray(o.lines) || !o.lines.every(i => Number.isInteger(i) && i >= 0 && i < body.length))) throw new Error('lines: indexes into the hunk')
  const lines = o.lines && new Set(o.lines)
  if (lines && deleted) throw new Error(`${o.path} was deleted: it comes back whole or not at all`)
  // each line as the undo patch has it: what the agent added goes, what it took out comes back, the rest stays;
  // \ No newline at end of file follows the line before it
  const out: string[] = []
  let kept = false
  for (const [i, l] of body.entries()) {
    const picked = !lines || lines.has(i)
    if (l[0] === '\\') kept && out.push(l)
    else if (l[0] === '+') (kept = true), out.push((picked ? '-' : ' ') + l.slice(1))
    else if (l[0] === '-') (kept = picked) && out.push('+' + l.slice(1))
    else (kept = true), out.push(l)
  }
  if (!out.some(l => l[0] === '+' || l[0] === '-')) throw new Error('pick a line the agent added or took out')
  const h = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(hunk[0])
  if (!h) throw changed
  const first = Number(h[2] ?? 1) ? Number(h[1]) : Number(h[1]) + 1 // the hunk's first line in the worktree (a count of 0: the line before it)
  const a = out.filter(l => l[0] === ' ' || l[0] === '-').length
  const b = out.filter(l => l[0] === ' ' || l[0] === '+').length
  const s = (n: number) => `${n ? first : first - 1},${n}` // git's: with no lines, the start is the line before
  const p = o.path
  const gone = added && !lines // a new file taken whole: it goes
  const fileHead = [`diff --git a/${p} b/${p}`, ...(gone ? [`deleted file mode ${added}`] : deleted ? [`new file mode ${deleted}`] : []), deleted ? '--- /dev/null' : `--- a/${p}`, gone ? '+++ /dev/null' : `+++ b/${p}`]
  const patch = [...fileHead, `@@ -${s(a)} +${s(b)} @@`, ...out, ''].join('\n')
  await apply(ws, patch)
  return keepUndo(ws, { patch })
}

// each changed file's status against the base (M, A, D, R: R's old path too); an untracked one is A
async function statusOf(ws: Workspace, from: string, path: string): Promise<{ status: string; old?: string }> {
  const z = (await exec(ws, 'git', ['diff', '--name-status', '-z', '-M', from])).stdout.split('\0')
  for (let i = 0; i < z.length - 1; ) {
    const st = z[i]
    const two = st[0] === 'R' || st[0] === 'C'
    const [old, now] = two ? [z[i + 1], z[i + 2]] : [undefined, z[i + 1]]
    if (now === path) return { status: st[0] === 'C' ? 'A' : st[0], old: st[0] === 'R' ? old : undefined }
    i += two ? 3 : 2
  }
  const untracked = await git(ws, 'ls-files', '--others', '--exclude-standard', '--', path)
  if (untracked.split('\n').includes(path)) return { status: 'A' }
  throw new Error(`${path} has no changes to revert: refresh Changes`)
}
// a file's content kept in git's object store (binaries too), none when there's no file
async function blobOf(ws: Workspace, path: string) {
  const there = await exec(ws, 'test', ['-e', path]).then(() => true, () => false)
  return there ? git(ws, 'hash-object', '-w', '--', path) : undefined
}
async function rmFile(ws: Workspace, path: string) {
  const abs = inside(ws, path)
  if (ws.host) await exec(ws, 'rm', ['-f', '--', path])
  else rmSync(abs, { force: true })
}

// fileUndo: a whole file back to the base (binaries and images too); what it was kept for Undo. Nothing is staged:
// git restore --worktree, never checkout. ponytail: Undo doesn't put back mode bits
export async function fileUndo(o: { ws: string; path: string; uncommitted?: boolean }) {
  const ws = gitWs(o.ws)
  const path = String(o.path ?? '')
  inside(ws, path)
  const from = await diffBase(ws, o.uncommitted === true)
  const { status, old } = await statusOf(ws, from, path)
  if (old) inside(ws, old)
  const touched = [path, ...(old ? [old] : [])]
  const files = await Promise.all(touched.map(async p => ({ path: p, blob: await blobOf(ws, p) })))
  const restore = (p: string) => git(ws, 'restore', `--source=${from}`, '--worktree', '--', p)
  if (status === 'A') await rmFile(ws, path)
  else if (status === 'R') await restore(old!), await rmFile(ws, path)
  else await restore(path) // M, D (T: a type change, as M)
  return keepUndo(ws, { files })
}

// hunkRedo: an Undo of a revert: a patch taken back, or files written as they were (a blob back, a file it brought back
// removed); then it's gone
export async function hunkRedo(o: { ws: string; id: string }) {
  const ws = gitWs(o.ws)
  const list = undosOf(ws.id)
  const u = list.find(x => x.id === o.id)
  if (!u) throw new Error('nothing to undo')
  if (u.patch) await apply(ws, u.patch, true)
  if (u.gone) {
    for (const p of [...(u.dirs ?? []), ...(u.files ?? []).map(f => f.path)]) inside(ws, p)
    // one there already as it was stays (an Undo cut short, a delete that stopped half way); any other is never written over
    await exec(ws, 'sh', ['-c', 'while [ $# -gt 0 ]; do if [ -L "$1" ] || { [ -e "$1" ] && [ "$(git hash-object --no-filters -- "$1" 2>/dev/null)" != "$2" ]; }; then echo "$1 is there again" >&2; exit 1; fi; shift 2; done', 'sh', ...(u.files ?? []).flatMap(f => [f.path, f.blob ?? ''])]).catch(e => { throw new Error(firstLine(e)) })
    if (u.dirs?.length) await exec(ws, 'mkdir', ['-p', '--', ...u.dirs])
  }
  for (const f of u.files ?? []) {
    inside(ws, f.path)
    if (!f.blob) await rmFile(ws, f.path)
    else await exec(ws, 'sh', ['-c', 'if [ -n "$4" ] && [ -e "$2" ]; then exit 0; fi; [ -z "$3" ] || umask 077; mkdir -p "$(dirname "$2")" && git cat-file blob "$1" > "$2"', 'sh', f.blob, f.path, f.own ? 'own' : '', u.gone ? 'gone' : ''])
  }
  const run = (u.files ?? []).filter(f => f.x).map(f => f.path)
  if (run.length) await exec(ws, 'sh', ['-c', 'for f do [ -x "$f" ] || chmod +x "$f" || exit 1; done', 'sh', ...run.map(p => `./${p}`)])
  undosSet(ws.id, undosOf(ws.id).filter(x => x.id !== u.id)) // as it is now: one kept meanwhile (a big folder comes back a file at a time) stays
  return {}
}

// a new (untracked) file's text, for the sidebar's +/- (statOf) and Search everywhere (omni.ts): undefined when it's over
// 1 MB, binary (a 0 byte in its first 8,000), gone, or not a plain file (a symlink, a FIFO: never followed or read). ponytail: read async (the loop streams terminals), the first
// NEW_FILES of a workspace's; a host's never (its new files count, not their lines)
export const NEW_FILES = 100
export async function newText(w: Workspace, f: string): Promise<string | undefined> {
  if (w.host) return undefined
  try {
    const p = join(w.path, f)
    const s = await lstat(p)
    if (!s.isFile() || s.size > 1 << 20) return undefined
    const b = await readFile(p)
    return b.subarray(0, 8000).includes(0) ? undefined : b.toString('utf8')
  } catch {
    return undefined
  }
}

// R139: a new file's lines, read again only as its size or time moves. ponytail: NEW_KEPT at most, the oldest out: past
// that many new files at once each scan reads them all again, as before
const NEW_KEPT = 2000
const newKept = new Map<string, { size: number; at: number; n: number }>() // by '<workspace>\0<path>'
async function newLines(w: Workspace, f: string): Promise<number> {
  const key = `${w.id}\0${f}`
  const s = w.host ? undefined : await lstat(join(w.path, f)).catch(() => undefined)
  const had = newKept.get(key)
  if (!s?.isFile()) return newKept.delete(key), 0
  if (had?.size === s.size && had.at === s.mtimeMs) return had.n
  const t = await newText(w, f)
  const n = t ? t.split('\n').length - (t.endsWith('\n') ? 1 : 0) : 0
  newKept.delete(key)
  newKept.set(key, { size: s.size, at: s.mtimeMs, n })
  if (newKept.size > NEW_KEPT) newKept.delete(newKept.keys().next().value!)
  return n
}

// the sidebar's +/-: diff's numbers without its text, for each live git workspace; one scan at a time
export const stats = new Map<string, Stat>()
const FP_FILES = 500
let statting = false
const restat = new Set<string>() // asked for while one ran: one more pass after it, those workspaces first
async function statOf(w: Workspace): Promise<Stat> {
  // --no-optional-locks: a scan never holds index.lock while an agent or you commit
  const from = await diffBase(w)
  const [numstat, untracked, status, raw] = await Promise.all([
    git(w, '--no-optional-locks', 'diff', '--numstat', '--summary', '-M', from), // --summary: create and delete mode lines
    git(w, '--no-optional-locks', 'ls-files', '--others', '--exclude-standard'),
    git(w, '--no-optional-locks', 'status', '--porcelain'),
    git(w, '--no-optional-locks', '-c', 'core.quotePath=false', 'diff', '--raw', '--abbrev=40', from).catch(() => ''), // A4: each changed file's blobs (its name as it is)
  ])
  const st: Stat = { add: 0, del: 0, files: 0, dirty: status.split('\n').filter(Boolean).length, made: 0, gone: 0 }
  for (const l of numstat.split('\n').filter(Boolean)) {
    if (l.startsWith(' ')) {
      if (l.startsWith(' create mode')) st.made!++
      else if (l.startsWith(' delete mode')) st.gone!++
      continue
    }
    const [a, d] = l.split('\t')
    st.add += Number(a) || 0 // a binary file: -
    st.del += Number(d) || 0
    st.files++
  }
  // new files' lines (newText): a text file's newlines, a binary's none
  const fresh = untracked.split('\n').filter(Boolean)
  st.files += fresh.length
  st.made! += fresh.length
  for (const f of fresh.slice(0, NEW_FILES)) {
    st.add += await newLines(w, f)
  }
  // A4: a mark of the diff's content, so a watcher (laki mcp's subscribers) sees an edit that keeps every number above: the
  // blobs git names, the status, and for what git hasn't hashed (the worktree's own edits: a zero id; new files) each
  // file's time and size. None on a clean one. ponytail: FP_FILES of those at most, a host's by name only (no stat over
  // SSH), a touch counts as an edit; hash their content if a watcher needs it exact
  const loose = w.host ? [] : [...raw.split('\n').filter(l => / 0{40,} [A-Z]/.test(l)).map(l => l.split('\t').at(-1)!), ...fresh].slice(0, FP_FILES)
  const times = await Promise.all(loose.map(f => stat(join(w.path, f)).then(s => `${s.mtimeMs}:${s.size}`, () => '')))
  if (raw || status) st.fp = createHash('sha1').update(`${raw}\0${status}\0${times.join()}`).digest('hex').slice(0, 12)
  // F8: how far its base has moved on, and whether merging it in would be clean (merge-tree: no worktree touched)
  if (w.kind === 'worktree' && w.base) {
    const [behind, ahead] = (await git(w, '--no-optional-locks', 'rev-list', '--left-right', '--count', `${w.base}...HEAD`).catch(() => '')).trim().split(/\s+/).map(Number)
    if (behind > 0) {
      const m = await mergeCheck(w)
      Object.assign(st, { behind, ahead: ahead || 0, clean: m.clean, ...(m.conflicts?.length && { conflicts: m.conflicts }), ...(m.more && { conflictsMore: m.more }) })
    }
  }
  // U2: commits its open PR's head hasn't (Review opens on Branch then: what Ship pushes, not GitHub's diff); a head this
  // clone hasn't fetched: not known
  const pr = prOf(w.id)
  if (pr?.state === 'OPEN' && pr.head && /^[0-9a-f]{7,64}$/.test(pr.head)) {
    const n = Number((await git(w, '--no-optional-locks', 'rev-list', '--count', `${pr.head}..HEAD`).catch(() => '')).trim())
    if (n > 0) st.toPr = n
  }
  return st
}
// would merging its base in be clean: merge-tree's answer (exit 1: conflicts; anything else, an old git: not known),
// kept while neither HEAD nor the base moved (the stats scan asks every few seconds)
// #C1: and where: merge-tree -z --name-only's conflicted files and its messages (NUL separated: a name with a space or a
// newline is read as it is), each file's kind (its CONFLICT message's: rename, delete/modify, else content) and places
// (the conflict markers in the tree merge-tree wrote; one, where it has none: a delete or a binary). MERGE_FILES at most
// (more: how many past them). Still no worktree touched and no ref written: merge-tree's tree object only
type Merge = { clean?: boolean; conflicts?: Conflict[]; more?: number }
const cleanAt = new Map<string, { key: string } & Merge>()
const MERGE_FILES = 50
export const mergeClean = async (w: Workspace) => (await mergeCheck(w)).clean
export async function mergeCheck(w: Workspace): Promise<Merge> {
  const key = await git(w, '--no-optional-locks', 'rev-parse', 'HEAD', w.base).catch(() => '')
  const had = cleanAt.get(w.id)
  if (key && had?.key === key) return had
  const out = await exec(w, 'git', ['--no-optional-locks', 'merge-tree', '--write-tree', '-z', '--name-only', 'HEAD', w.base!]).then(
    () => true as const,
    e => ((e as { code?: unknown }).code === 1 ? String((e as { stdout?: unknown }).stdout ?? '') : undefined),
  )
  const m: Merge = out === true ? { clean: true, conflicts: [] } : out === undefined ? {} : await conflictsOf(w, out)
  if (key && m.clean !== undefined) cleanAt.set(w.id, { key, ...m })
  return m
}
export function mergeParse(out: string) {
  const parts = out.split('\0')
  const tree = parts[0]
  let i = 1
  const files: string[] = []
  for (; i < parts.length && parts[i] !== ''; i++) files.push(parts[i])
  const kinds = new Map<string, Conflict['kind']>()
  for (i++; i < parts.length; ) {
    const n = Number(parts[i])
    if (!Number.isInteger(n) || n < 0) break
    const paths = parts.slice(i + 1, i + 1 + n)
    const type = parts[i + 1 + n] ?? ''
    i += n + 3
    if (!type.startsWith('CONFLICT')) continue
    const kind: Conflict['kind'] = /rename/i.test(type) ? 'rename' : /delete/i.test(type) ? 'delete/modify' : 'content'
    for (const p of paths) if (!kinds.has(p) || kinds.get(p) === 'content') kinds.set(p, kind)
  }
  return { tree, files, kinds }
}
async function conflictsOf(w: Workspace, out: string): Promise<Merge> {
  const { tree, files, kinds } = mergeParse(out)
  const conflicts: Conflict[] = []
  for (const path of files.slice(0, MERGE_FILES)) {
    const text = /^[0-9a-f]{40,64}$/.test(tree) ? await exec(w, 'git', ['--no-optional-locks', 'cat-file', '-p', `${tree}:${path}`]).then(r => String(r.stdout), () => '') : ''
    const marks = text.match(/^<{7}(?: |$)/gm)?.length ?? 0
    conflicts.push({ path, places: Math.max(1, marks), kind: kinds.get(path) ?? 'content' })
  }
  return { clean: false, conflicts, ...(files.length > MERGE_FILES && { more: files.length - MERGE_FILES }) }
}
// T13: a live worktree whose folder or link broke under Laki: gone (no folder), unlinked (its .git names no record of
// the repo's, or that record doesn't name it back), moved (its .git names the repo at another place: the repo moved).
// brokenScan, at scanStats' start: every live worktree, no git call (an SSH host's or a codespace's by one sh there, a
// minute apart, only while it's connected: gone, or no .git), kept in hosts.ts' broken for the view; the other scans skip them (away)
const realOr = (p: string) => {
  try {
    return realpathSync(p)
  } catch {
    return resolve(p)
  }
}
export function brokenOf(w: Workspace): Broken | undefined {
  const proj = state.projects.find(p => p.id === w.project)
  if (w.kind !== 'worktree' || w.archived || w.host || !proj || proj.git === false) return
  if (!existsSync(w.path)) return { kind: 'gone', detail: `Its folder is gone: ${w.path}` }
  const repo = join(proj.path, '.git')
  if (!existsSync(repo) || !statSync(repo).isDirectory()) return // ponytail: a project whose .git is a file (a worktree or a submodule itself): not checked
  let link = ''
  try {
    link = /^gitdir:\s*(.+)$/m.exec(readFileSync(join(w.path, '.git'), 'utf8'))?.[1]?.trim() ?? ''
  } catch {}
  if (!link) return { kind: 'unlinked', detail: 'Its .git file is missing or names no repo' }
  const gd = resolve(w.path, link)
  const home = realOr(join(repo, 'worktrees'))
  const at = realOr(dirname(gd))
  if (basename(dirname(gd)) === 'worktrees' && basename(dirname(dirname(gd))) === '.git' && at !== home) return { kind: 'moved', detail: `Its .git names the repo at ${dirname(dirname(dirname(gd)))}, not ${proj.path}` }
  let back = ''
  try {
    back = readFileSync(join(gd, 'gitdir'), 'utf8').trim()
  } catch {}
  if (at !== home || !back || realOr(dirname(resolve(gd, back))) !== realOr(w.path)) return { kind: 'unlinked', detail: "The project's repo has no record of it" }
}
const remoteAt = new Map<string, number>()
async function brokenRemote(w: Workspace): Promise<Broken | undefined> {
  if (w.codespace !== undefined && w.codespace !== '' && w.csState !== 'Available') return broken.get(w.id) // asleep: as it was
  if (Date.now() - (remoteAt.get(w.id) ?? 0) < 60_000 || !live.has(w.host!)) return broken.get(w.id) // a host not connected: never dialed for this
  remoteAt.set(w.id, Date.now())
  const out = await exec({ host: w.host, path: '/' }, 'sh', ['-c', 'test -d "$1" || echo gone; test -e "$1/.git" || echo unlinked', 'sh', w.path]).then(r => r.stdout, () => undefined)
  if (out === undefined) return broken.get(w.id) // the host didn't answer: not known
  return out.includes('gone') ? { kind: 'gone', detail: `Its folder on ${w.host} is gone: ${w.path}`, remote: true } : out.includes('unlinked') ? { kind: 'unlinked', detail: `Its folder on ${w.host} has no .git`, remote: true } : undefined
}
export async function brokenScan() {
  void projectRoots() // Change folder's same-repo check (folderMove.ts)
  for (const id of broken.keys()) if (!state.workspaces.some(w => w.id === id && !w.archived)) broken.delete(id), remoteAt.delete(id)
  for (const w of state.workspaces) {
    if (w.kind !== 'worktree' || w.archived || w.codespace === '') continue
    const b = w.host ? await brokenRemote(w) : brokenOf(w)
    if (JSON.stringify(b) === JSON.stringify(broken.get(w.id))) continue
    if (b) broken.set(w.id, b), wsLog(w, `broken worktree: ${b.kind}: ${b.detail}`)
    else broken.delete(w.id)
    changed()
  }
}

// the hover card's: one workspace's now (the scan keeps only the shown ones'); none off a git repo or for a codespace asleep
export async function wsStat(o: { ws: string; fresh?: boolean }): Promise<Stat | null> {
  const w = findWs(o.ws)
  if (w.archived || away(w) || state.projects.find(p => p.id === w.project)?.git === false || (!w.host && !existsSync(w.path))) return null
  return (!o.fresh && stats.get(w.id)) || statOf(w) // fresh: read now, not the last scan's (a scheduled run's end)
}
// X9: laki split --dry's plan (shared/split.ts): the files changed against the base with their sizes, new ones too, and
// which other changed files each one imports (its text read here, 1 MB and SPLIT_FILES at most). Reads only: no ref,
// no file, no worktree touched. ponytail: a host's files aren't read (layers by kind there, said in note)
const SPLIT_FILES = 2000
export async function splitPlan(o: { ws: string }) {
  const w = findWs(o.ws)
  if (w.archived || away(w) || state.projects.find(p => p.id === w.project)?.git === false || (!w.host && !existsSync(w.path))) throw new Error(`${w.name ?? w.id}: no git worktree to read now (archived, asleep, or not a git repo)`)
  const from = await diffBase(w)
  const [numstat, untracked] = await Promise.all([
    git(w, '--no-optional-locks', '-c', 'core.quotePath=false', 'diff', '--numstat', '--no-renames', from),
    git(w, '--no-optional-locks', '-c', 'core.quotePath=false', 'ls-files', '--others', '--exclude-standard'),
  ])
  const files: SplitFile[] = numstat.split('\n').filter(Boolean).map(l => (([a, d, ...p]) => ({ path: p.join('\t'), add: Number(a) || 0, del: Number(d) || 0 }))(l.split('\t')))
  const fresh = new Set(untracked.split('\n').filter(Boolean))
  for (const path of fresh) files.push({ path, add: 0, del: 0 })
  const all = new Set(files.map(f => f.path))
  const top = w.host ? '' : realpathSync(w.path) + '/'
  for (const f of w.host ? [] : files.slice(0, SPLIT_FILES)) {
    const js = /\.[mc]?[jt]sx?$/.test(f.path) // its imports are read (a test's too: what its layer builds on)
    if (!fresh.has(f.path) && !js) continue
    try {
      const p = join(w.path, f.path)
      if (!realpathSync(p).startsWith(top) || (await stat(p)).size > 1 << 20) continue // a link out of the worktree isn't its file
      const b = await readFile(p)
      if (b.subarray(0, 8000).includes(0)) continue // binary
      const text = b.toString('utf8')
      if (fresh.has(f.path)) f.add = text.length && text.split('\n').length - (text.endsWith('\n') ? 1 : 0)
      if (js) f.imports = importsIn(text).map(s => importPath(f.path, s, all)).filter((x): x is string => !!x)
    } catch {} // deleted: its lines count, it imports nothing
  }
  const note = w.host ? "On an SSH host: its files aren't read, so the layers are by kind only" : files.length > SPLIT_FILES ? `Over ${SPLIT_FILES} files: imports read for the first ${SPLIT_FILES}` : undefined
  return { ws: w.id, name: w.name ?? w.id, base: w.kind === 'worktree' ? await baseRef(w) : 'HEAD', layers: planOf(files), ...(note && { note }) }
}
// a window's workspace for the Review tab: its view's ws, else (none, or null: a page over it, an SSH host's) its tab's
export const viewWs = (v: Conn['view']) => v && (v.ws ?? state.tabs.find(t => t.id === v.tab)?.workspace)
const onScreen = () => new Set([...clients].filter(c => c.view?.shown !== false).map(c => viewWs(c.view)))
// ask: a workspace whose numbers are wanted now ('': every one's); none: the timer's, dropped while a scan runs (R139:
// a repo slower than the timer had one pass right after another)
export async function scanStats(ask?: string, first = new Set<string>()): Promise<void> {
  if (statting) return void (ask !== undefined && restat.add(ask))
  statting = true
  try {
    await brokenScan().catch(e => log(`broken worktrees: ${(e as Error).message}`))
    // the sidebar's (settings.diffStat, off by default: every workspace), a race's always (Compare shows them), or the
    // full review's tab (settings.fullReview, on unless false: shown while there's a diff), which needs only the
    // workspaces a shown window has selected (core's setView scans again as that changes)
    const all = state.settings?.diffStat === true
    const seen = !all && state.settings?.fullReview !== false ? onScreen() : undefined
    const wanted = (w: Workspace) => !w.archived && !away(w) && (all || !!w.race || !!seen?.has(w.id) || (f => !!f && !f.stopped && !f.unfollowed)(followOf(w)) /* W31: its bot's idle count */) && state.projects.find(p => p.id === w.project)?.git !== false
    for (const id of stats.keys()) if (!state.workspaces.some(w => w.id === id && wanted(w))) (stats.delete(id), changed())
    const ids = new Set(state.workspaces.filter(w => !w.archived).map(w => w.id))
    for (const k of newKept.keys()) if (!ids.has(k.split('\0')[0])) newKept.delete(k)
    for (const w of [...state.workspaces].sort((a, b) => Number(first.has(b.id)) - Number(first.has(a.id)))) {
      if (!wanted(w) || (!w.host && !existsSync(w.path))) continue
      const s = await statOf(w).catch(() => undefined)
      if (JSON.stringify(s) === JSON.stringify(stats.get(w.id))) continue
      s ? stats.set(w.id, s) : stats.delete(w.id)
      changed()
    }
  } finally {
    statting = false
  }
  if (!restat.size) return
  const next = new Set(restat)
  restat.clear()
  await scanStats('', next)
}

// ---------- Collision radar (settings.radar, off unless true; overlapCheck: one workspace's now, asked from its menu):
// what each live worktree changes, by its base's lines
// (shared/overlap.ts), against the project's other worktrees and against what landed on its base since it branched.
// ponytail: two worktrees off different merge bases are compared by each one's own lines; no fetch (the base as this
// clone has it); not on SSH hosts or codespaces

export const collisions = new Map<string, Collision[]>()
let radaring = false
let baseCache = new Map<string, Ranges>() // a base's changes from a merge base to its tip, by both
const U0 = ['--no-optional-locks', '-c', 'core.quotePath=false', 'diff', '-U0', '--no-color', '--no-prefix', '--no-ext-diff', '-M']
async function rangesOfWs(w: Workspace) {
  const from = await diffBase(w)
  const [d, fresh] = await Promise.all([git(w, ...U0, from), git(w, '--no-optional-locks', '-c', 'core.quotePath=false', 'ls-files', '--others', '--exclude-standard')])
  const r = rangesOf(d)
  for (const f of fresh.split('\n').filter(Boolean)) if (!RADAR_SKIP.test(f)) r[f] = [[0, 0]]
  return { from, r }
}
type Got = Map<string, Awaited<ReturnType<typeof rangesOfWs>>>
const radarable = (w: Workspace) => w.kind === 'worktree' && !w.archived && !w.host && !away(w) && existsSync(w.path)
// w's overlaps with the project's other live worktrees (got: their ranges) and with what its base gained since it branched
async function collide(w: Workspace, live: Workspace[], got: Got, cache: Map<string, Ranges>) {
  const mine = got.get(w.id)
  if (!mine) return []
  const out: Collision[] = []
  for (const o of live) if (o !== w && o.project === w.project && got.has(o.id)) out.push(...collisionsOf(mine.r, got.get(o.id)!.r, { ws: o.id }))
  const base = await baseRef(w) // U363: as mine.from
  const tip = await git(w, 'rev-parse', '--verify', '-q', `${base}^{commit}`).catch(() => '')
  if (tip && tip !== mine.from) {
    const key = `${mine.from}..${tip}`
    const b = cache.get(key) ?? baseCache.get(key) ?? rangesOf(await git(w, ...U0, mine.from, tip).catch(() => ''))
    cache.set(key, b)
    out.push(...collisionsOf(mine.r, b, { base }))
  }
  return out
}
// the workspace menu's Check overlaps: one worktree against the others now, whether the radar runs or not
export async function overlapCheck(ref: string): Promise<Collision[]> {
  const w = findWs(ref)
  if (!radarable(w)) throw new Error('overlaps: a live worktree on this Mac only')
  const live = state.workspaces.filter(o => o.project === w.project && radarable(o))
  const got: Got = new Map()
  for (let i = 0; i < live.length; i += 4) await Promise.all(live.slice(i, i + 4).map(o => rangesOfWs(o).then(x => got.set(o.id, x), () => {}))) // 4 gits at a time: a project may have dozens
  if (!got.has(w.id)) throw new Error(`overlaps: git couldn't read ${w.name ?? w.id}'s changes`)
  return collide(w, live, got, new Map())
}
export async function scanOverlaps(): Promise<void> {
  if (radaring) return
  radaring = true
  try {
    const live = state.settings?.radar === true ? state.workspaces.filter(radarable) : []
    const got: Got = new Map()
    for (const w of live) await rangesOfWs(w).then(x => got.set(w.id, x), () => {})
    const cache = new Map<string, Ranges>()
    const next = new Map<string, Collision[]>()
    for (const w of live) (out => out.length && next.set(w.id, out))(await collide(w, live, got, cache))
    baseCache = cache
    if (JSON.stringify([...next]) !== JSON.stringify([...collisions])) {
      collisions.clear()
      for (const [k, v] of next) collisions.set(k, v)
      changed()
    }
  } finally {
    radaring = false
  }
}

// ---------- files: the side panel's tree, changed files marked

// a path in the workspace, links followed: a tracked link (or a linked folder) may point anywhere. A new file's
// nearest folder there already is what's checked; a dangling link is out. ponytail: on an SSH host by name only
export function inside(ws: Workspace, rel: string) {
  const abs = resolve(ws.path, rel)
  if (rel.trim() && abs.startsWith(ws.path + '/'))
    try {
      if (ws.host) return abs
      let up = abs
      while (!lstatSync(up, { throwIfNoEntry: false })) up = dirname(up)
      if (within(realpathSync(ws.path), realpathSync(up))) return abs
    } catch {} // a dangling link, a file as a folder, the workspace gone
  throw new Error(`${rel}: not a path inside the workspace`)
}

const MAX_FILES = 50000

// files lists the workspace's files (git's: tracked and untracked, not ignored; a plain folder's: all
// but dependencies), and how the changed ones changed: M, A (new), D, R
// project: its own folder's instead (the new-workspace page's @ completion, before there's a workspace)
// ignored: what git ignores too (Files' Show ignored files), a wholly ignored folder as one entry ending in /;
// under: such a folder's own entries, one level (opened in Files: node_modules lists nothing until then)
// lines: that file's line count alone (@app.ts#10-25 in a prompt box); not a text, over 20 MB or unreadable: none
async function linesOf(ws: Workspace, path: string): Promise<number | undefined> {
  const abs = inside(ws, path)
  if (ws.host) return (n => (n.trim() ? Number(n) : undefined))((await exec(ws, 'sh', ['-c', 'awk "END{print NR}" < "$1"', 'sh', abs])).stdout)
  const st = statSync(abs)
  if (!st.isFile() || st.size > 20 << 20) return undefined
  const buf = readFileSync(abs)
  if (buf.subarray(0, 8000).includes(0)) return undefined
  let n = buf.length && buf.at(-1) !== 10 ? 1 : 0
  for (let i = buf.indexOf(10); i >= 0; i = buf.indexOf(10, i + 1)) n++
  return n
}
export async function files(ref: string, project?: string, more: { ignored?: boolean; under?: string; lines?: string } = {}) {
  const ws = project ? (p => ({ path: p.path, host: p.host, project: p.id }))(findProject(project)) : findWs(ref)
  // Terminals and Browsers: your home folder, whose walk would be junk and macOS's prompts (Desktop, Documents…)
  if (state.projects.find(p => p.id === ws.project)?.kind) return { files: [], changed: {}, cut: false }
  if (more.lines !== undefined) return { files: [], changed: {}, cut: false, lines: await linesOf(ws as Workspace, more.lines).catch(() => undefined) }
  if (more.under !== undefined) return { files: await oneLevel(ws as Workspace, more.under), changed: {}, cut: false }
  if (ws.host && state.projects.find(p => p.id === ws.project)?.git === false) {
    const skip = [...SKIP_DIRS].flatMap((d, i) => [...(i ? ['-o'] : []), '-name', d])
    const { stdout } = await exec(ws, 'find', ['.', '(', ...skip, ')', '-prune', '-o', '-type', 'f', '-print'])
    const out = stdout.split('\n').filter(Boolean).map(l => l.slice(2))
    return { files: out.slice(0, MAX_FILES), changed: {}, cut: out.length > MAX_FILES }
  }
  if (!ws.host && (state.projects.find(p => p.id === ws.project)?.git === false || !existsSync(join(ws.path, '.git')))) {
    const out: string[] = []
    const walk = (dir: string) => {
      let es: Dirent[]
      try {
        es = readdirSync(join(ws.path, dir), { withFileTypes: true })
      } catch {
        return // unreadable: left out
      }
      for (const e of es) {
        if (out.length >= MAX_FILES) return
        const rel = dir ? `${dir}/${e.name}` : e.name
        if (e.isDirectory()) !SKIP_DIRS.has(e.name) && walk(rel)
        else out.push(rel)
      }
    }
    walk('')
    return { files: out, changed: {}, cut: out.length >= MAX_FILES }
  }
  const z = (args: string[]) => exec(ws, 'git', args).then(r => r.stdout.split('\0'))
  const [list, st, ign] = await Promise.all([z(['ls-files', '-z', '--cached', '--others', '--exclude-standard']), z(['status', '--porcelain', '-z', '--untracked-files=all']), more.ignored ? z(['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory']) : []])
  const changed: Record<string, string> = {}
  for (let i = 0; i < st.length; i++) {
    const [xy, path] = [st[i].slice(0, 2), st[i].slice(3)]
    if (!path) continue
    changed[path] = xy === '??' ? 'A' : xy.includes('D') ? 'D' : xy.includes('R') ? 'R' : xy.includes('A') ? 'A' : 'M'
    if (xy.includes('R') || xy.includes('C')) i++ // the old name follows
  }
  const all = onlyHere(ws, [...new Set(list.filter(Boolean))]) // F6: not the ones outside its folders
  return { files: all.slice(0, MAX_FILES), changed, cut: all.length > MAX_FILES, ...(more.ignored && { ignored: ign.filter(Boolean).slice(0, MAX_FILES) }) }
}
// fileSearch: the text of the workspace's files (the finder's Text): git grep, tracked and untracked files, not what git
// ignores (a plain folder: every file, --no-index), binary ones out. case: as typed (else any case); word: whole words;
// regex: an extended one (else the text as it is). The first SEARCH_MAX matches, each line cut at SEARCH_LINE characters
const SEARCH_MAX = 500
const SEARCH_LINE = 300
export async function fileSearch(o: { ws: string; q: string; case?: boolean; word?: boolean; regex?: boolean }) {
  const ws = findWs(o.ws)
  if (state.projects.find(p => p.id === ws.project)?.kind) return { files: [], total: 0, cut: false }
  const text = String(o.q ?? '')
  if (!text.trim()) return { files: [], total: 0, cut: false }
  if (text.length > 500) throw new Error('500 characters at most')
  // a plain folder: grep -r, its dependencies' folders out (git there would read a config an agent may have made: noNested)
  const plain = state.projects.find(p => p.id === ws.project)?.git === false || (!ws.host && !existsSync(join(ws.path, '.git')))
  const how = [...(o.case ? [] : ['-i']), ...(o.word ? ['-w'] : []), o.regex ? '-E' : '-F', '-e', text]
  const [cmd, args] = plain ? ['grep', ['-rnI', ...[...SKIP_DIRS].map(d => `--exclude-dir=${d}`), ...how, '.']] : ['git', ['grep', '-n', '-I', '--no-color', '--full-name', '--untracked', ...how, '--', '.']]
  const out = await exec(ws, cmd, args, { timeout: 15000, maxBuffer: 16 << 20 }).then(
    r => r.stdout,
    (e: { code?: number; stdout?: string; stderr?: string; killed?: boolean }) => {
      if (e.code === 1 && !String(e.stderr ?? '').trim()) return '' // no match
      if (e.killed || /maxBuffer/i.test(String((e as Error).message ?? ''))) return String(e.stdout ?? '') // too many: the first ones
      throw new Error(o.regex && /regex|regcomp|Unmatched|Invalid|parenthes|brack/i.test(String(e.stderr)) ? `not a regex: ${firstLine(String(e.stderr)).replace(/^(fatal|grep): /, '')}` : `${cmd} failed: ${firstLine(String(e.stderr || (e as Error).message)) || 'it failed'}`)
    },
  )
  const byFile = new Map<string, { line: number; text: string }[]>()
  let total = 0
  for (const l of out.split('\n')) {
    const m = /^(?:\.\/)?(.+?):(\d+):(.*)$/.exec(l) // grep -r's paths start ./
    if (!m) continue
    total++
    if (total > SEARCH_MAX) continue
    const hits = byFile.get(m[1]) ?? (byFile.set(m[1], []), byFile.get(m[1])!)
    hits.push({ line: Number(m[2]), text: m[3].length > SEARCH_LINE ? `${m[3].slice(0, SEARCH_LINE)}…` : m[3] })
  }
  return { files: [...byFile].map(([path, hits]) => ({ path, hits })), total, cut: total > SEARCH_MAX }
}

// fileSearchAll: the finder's All in the project: fileSearch in each of its workspaces that isn't archived, the same
// limits each (SEARCH_MAX), SEARCH_ALL matches in all; one on an SSH host is skipped and named, as is one that failed (its
// folder gone); a bad regex is the answer's error. Each file says changed: it differs from its workspace's base (the
// Changes view's files: git diff --name-only against its merge base, its untracked ones too). ponytail: one workspace after another
const SEARCH_ALL = 2000
export async function fileSearchAll(o: { project: string; q: string; case?: boolean; word?: boolean; regex?: boolean }) {
  const p = state.projects.find(x => x.id === o.project)
  if (!p) throw new Error(`no project ${o.project}`)
  const all = state.workspaces.filter(w => w.project === p.id && !w.archived)
  const skipped = all.filter(w => w.host).map(w => ({ name: w.name || w.id, why: 'on an SSH host' }))
  const groups: { ws: string; name: string; files: { path: string; hits: { line: number; text: string }[]; changed?: true }[]; total: number; cut: boolean }[] = []
  let n = 0
  let cut = false
  for (const w of all.filter(w => !w.host)) {
    if (n >= SEARCH_ALL) {
      cut = true
      break
    }
    let r: Awaited<ReturnType<typeof fileSearch>>
    try {
      r = await fileSearch({ ws: w.id, q: o.q, case: o.case, word: o.word, regex: o.regex })
    } catch (e) {
      if (/^not a regex|characters at most/.test((e as Error).message)) throw e
      skipped.push({ name: w.name || w.id, why: firstLine((e as Error).message) })
      continue
    }
    if (!r.files.length) continue
    const changed = await changedFiles(w)
    groups.push({ ws: w.id, name: w.name || w.id, files: r.files.map(f => ({ ...f, ...(changed.has(f.path) && { changed: true as const }) })), total: r.total, cut: r.cut })
    n += Math.min(r.total, SEARCH_MAX)
  }
  return { groups, skipped, cut }
}
// a workspace's files that differ from its base (its merge base, as the Changes view: not what landed on the base
// since), untracked ones too (none: no base, a folder's own workspace)
async function changedFiles(w: Workspace) {
  if (!w.base || w.kind !== 'worktree') return new Set<string>()
  const z = (args: string[]) => exec(w, 'git', ['--no-optional-locks', ...args]).then(r => r.stdout.split('\0').filter(Boolean), () => [] as string[])
  const [diff, untracked] = await Promise.all([diffBase(w).then(b => z(['diff', '--name-only', '-z', b])), z(['ls-files', '-z', '--others', '--exclude-standard'])])
  return new Set([...diff, ...untracked])
}

// a folder's entries, its folders ending in / (a link to one too: pnpm's node_modules) (an ignored one opened in Files:
// git lists nothing in it)
async function oneLevel(ws: Workspace, rel: string) {
  const at = rel.replace(/\/+$/, '')
  const abs = inside(ws, at)
  const names = ws.host ? (await exec(ws, 'ls', ['-Ap', abs])).stdout.split('\n').filter(Boolean) : readdirSync(abs, { withFileTypes: true }).map(e => (e.isDirectory() || (e.isSymbolicLink() && dirLink(join(abs, e.name))) ? `${e.name}/` : e.name))
  return names.slice(0, MAX_LEVEL).map(n => `${at}/${n}`)
}
// a link to a folder; a dangling, looping or unreadable one: a file
const dirLink = (p: string) => {
  try {
    return statSync(p).isDirectory()
  } catch {
    return false
  }
}
const MAX_LEVEL = 5000 // ponytail: one folder's first 5,000 entries
const SKIP_DIRS = new Set(['node_modules', '.git', 'vendor', 'target', 'dist', 'build', '.venv', '__pycache__'])

export async function fileNew(o: { ws: string; path: string; dir?: boolean }) {
  const ws = findWs(o.ws)
  const abs = inside(ws, o.path)
  if (ws.host) {
    const make = '[ ! -e "$1" ] || { echo "$3 is there already" >&2; exit 1; }; if [ "$2" = dir ]; then mkdir -p "$1"; else mkdir -p "$(dirname "$1")" && : > "$1"; fi'
    await exec(ws, 'sh', ['-c', make, 'sh', abs, o.dir ? 'dir' : 'file', o.path]).catch(e => {
      throw new Error(String(e.stderr || e.message).trim().split('\n').at(-1))
    })
    return { path: abs.slice(ws.path.length + 1) }
  }
  if (existsSync(abs)) throw new Error(`${o.path} is there already`)
  mkdirSync(o.dir ? abs : dirname(abs), { recursive: true })
  if (!o.dir) writeFileSync(abs, '', { flag: 'wx' })
  return { path: abs.slice(ws.path.length + 1) }
}

// a file of a workspace's storage folder (its Artifacts), for the app's viewer (main.ts' GET /artifact/…): its path,
// inside the folder (links followed, none out of it); never on a host
export function artifactFile(id: string, rel: string) {
  const ws = findWs(id)
  if (!ws.storage || ws.host) throw new Error('no storage folder')
  return inside({ ...ws, path: ws.storage }, rel)
}

// a file of a workspace's worktree, for View as page (main.ts' GET /worktree/…: a changed HTML file and what it loads
// beside it): its path, inside the worktree (links followed, none out of it), nothing of .git; never on a host, and
// never a Terminals or Browsers workspace's (pageable: its folder is your home, not a project's)
export function pageable(ws: Workspace) {
  return !ws.host && !state.projects.find(p => p.id === ws.project)?.kind
}
export function worktreeFile(id: string, rel: string) {
  const ws = findWs(id)
  if (!pageable(ws) || rel.toLowerCase().split('/').includes('.git')) throw new Error('not a file of the worktree') // any case: macOS's volumes don't tell .GIT from .git
  return inside(ws, rel)
}

export const IMAGES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon', bmp: 'image/bmp' }
export const MAX_TEXT = 512 << 10
// audio and video the preview and the artifacts viewer play: a file's kind always, its data URL with media: true
// ponytail: whole files as data URLs, MEDIA_MAX each; a streaming route with Range if bigger ones matter
export const MEDIA: Record<string, string> = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', flac: 'audio/flac', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', ogv: 'video/ogg' }
export const MEDIA_MAX = 25 << 20

// a workbook's sheets, read in a worker (sheetWorker.ts): a crafted one (a zip bomb of shared parts) never stalls the
// daemon; 256 MB of heap and 3 s at most, past either TOO_BIG
const SHEET_MS = 3000
function sheetWorker() {
  const here = dirname(fileURLToPath(import.meta.url))
  for (const p of [join(here, 'sheetWorker.js'), join(here, '../sheetWorker.js'), join(here, 'sheetWorker.ts')]) if (existsSync(p)) return p
  throw new Error('sheet worker not found')
}
let sheetLine: Promise<unknown> = Promise.resolve() // one workbook (or deck, or document) at a time: never several 256 MB workers at once
type SheetKind = 'slides' | 'doc' | 'secret'
export function sheetsOf(path: string): Promise<Sheet[]>
export function sheetsOf(path: string, kind: 'slides'): Promise<Deck>
export function sheetsOf(path: string, kind: 'doc'): Promise<Doc>
export function sheetsOf(path: string, kind: 'secret'): Promise<ReturnType<typeof officeSecret>>
export function sheetsOf(path: string, kind?: SheetKind) {
  const p = sheetLine.then(() => sheetRead(path, kind))
  sheetLine = p.catch(() => {})
  return p
}
function sheetRead(path: string, kind?: SheetKind) {
  return new Promise<Sheet[] | Deck | Doc | ReturnType<typeof officeSecret>>((res, rej) => {
    const w = new Worker(sheetWorker(), { workerData: { path, kind }, resourceLimits: { maxOldGenerationSizeMb: 256 } })
    const big = () => rej(new Error(TOO_BIG))
    const t = setTimeout(() => (big(), void w.terminate()), SHEET_MS)
    w.once('message', (m: { sheets?: Sheet[]; slides?: Deck; doc?: Doc; secret?: ReturnType<typeof officeSecret>; err?: string }) => (r => (r ? res(r) : rej(new Error(m.err))))(m.sheets ?? m.slides ?? m.doc ?? m.secret))
    w.once('error', (e: NodeJS.ErrnoException) => (e.code === 'ERR_WORKER_OUT_OF_MEMORY' ? big() : rej(e)))
    w.once('exit', () => (clearTimeout(t), big())) // a settled promise ignores it
  })
}

// #1: a SQLite database's tables, rows or a query (db.ts), read in a worker (dbWorker.ts) as a workbook is: 256 MB of
// heap and DB_MS at most, one at a time
const DB_MS = 5000
let dbLine: Promise<unknown> = Promise.resolve()
export function dbOf(path: string, q: DbAsk) {
  const p = dbLine.then(
    () =>
      new Promise<unknown>((res, rej) => {
        const here = dirname(fileURLToPath(import.meta.url))
        const file = [join(here, 'dbWorker.js'), join(here, '../dbWorker.js'), join(here, 'dbWorker.ts')].find(f => existsSync(f))
        if (!file) return rej(new Error('database worker not found'))
        const tmp = mkdtempSync(join(tmpdir(), 'laki-db-')) // its clone's: gone as the worker ends, a stalled one too
        let w: Worker
        try {
          w = new Worker(file, { workerData: { path, q, tmp }, resourceLimits: { maxOldGenerationSizeMb: 256 } })
        } catch (e) {
          rmSync(tmp, { recursive: true, force: true })
          return rej(e)
        }
        const slow = () => rej(new Error(`it took over ${DB_MS / 1000} s: a narrower query, or open it in its app`))
        const t = setTimeout(() => (slow(), void w.terminate()), DB_MS)
        w.once('message', (m: { r?: unknown; err?: string }) => (m.err === undefined ? res(m.r) : rej(new Error(m.err))))
        w.once('error', (e: NodeJS.ErrnoException) => (e.code === 'ERR_WORKER_OUT_OF_MEMORY' ? rej(new Error('too big to show')) : rej(e)))
        w.once('exit', () => (clearTimeout(t), rmSync(tmp, { recursive: true, force: true }), slow())) // a settled promise ignores it
      }),
  )
  dbLine = p.catch(() => {})
  return p
}
// the RPC's: a database of the workspace's (or its storage folder's), never on a host; what to read (DbAsk)
export async function dbRead(o: { ws: string; path: string; storage?: boolean; op?: unknown; table?: unknown; sort?: unknown; desc?: unknown; filter?: unknown; sql?: unknown }) {
  const ws = findWs(o.ws)
  if (ws.host) throw new Error('a database on an SSH host opens in its app there')
  const base = o.storage ? ws.storage : ws.path
  if (!base) throw new Error('no storage folder')
  if (o.storage && String(o.path ?? '').split(/[\\/]+/).includes('.laki-secrets')) throw new Error("a secret's file isn't read here")
  const abs = inside({ ...ws, path: base }, o.path)
  const head = Buffer.alloc(16)
  const fd = openSync(abs, 'r')
  try {
    readSync(fd, head, 0, 16, 0)
  } finally {
    closeSync(fd)
  }
  if (!isDb(head)) throw new Error(`${o.path} isn't a SQLite database`)
  const s = (v: unknown) => (typeof v === 'string' ? v : '')
  const q: DbAsk = o.op === 'rows' ? { op: 'rows', table: s(o.table), sort: s(o.sort) || undefined, desc: o.desc === true, filter: s(o.filter).slice(0, 200) || undefined } : o.op === 'query' ? { op: 'query', sql: s(o.sql).slice(0, 20000) } : { op: 'tables' }
  return dbOf(abs, q)
}

// fileRead: a file for the preview: text (the first 512 KB), an image (up to 10 MB), audio or video (`media`, its
// kind; `src`, its data URL, only asked for: media true, MEDIA_MAX), or only its size. base: an image as it was where
// the workspace's changes start (diff's base, through git show), for Changes' before and after
// a picture anywhere on this Mac by its full path (a terminal link's hover card: a screenshot in a scratchpad, /tmp…):
// an image's name and an image's bytes (a link named .png to a key file shows nothing), 10 MB at most; not over remote
// access (main.ts REMOTE_NO)
const MAGIC: Record<string, (b: Buffer) => boolean> = {
  png: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  jpg: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  gif: b => /^GIF8[79]a/.test(b.toString('latin1', 0, 6)),
  webp: b => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP',
  bmp: b => b.toString('latin1', 0, 2) === 'BM',
  ico: b => b.readUInt32BE(0) === 0x00000100,
  svg: b => /<svg[\s>]/i.test(b.toString('utf8', 0, 4096)),
}
// a relative path a terminal shows, ⌘-clicked (tabPath): the first place it is, from the shell's folder now up (git's
// paths are from the repo's root: an ancestor's), then the workspace's. None: not there, or a host's (not this Mac's)
export async function tabPath(tabId: string, path: string): Promise<string | undefined> {
  const t = state.tabs.find(x => x.id === tabId)
  const ws = t && findWs(t.workspace)
  if (!ws || ws.host || !path || isAbsolute(path)) return
  const dirs: string[] = []
  for (let d = await shellCwd(ws.id, t.id); d && !dirs.includes(d); d = dirname(d)) dirs.push(d)
  return [...dirs, ws.path].map(d => resolve(d, path)).find(p => existsSync(p))
}

export function imageRead(p: { path?: unknown }) {
  const path = typeof p.path === 'string' ? p.path : ''
  const ext = extname(path).slice(1).toLowerCase().replace('jpeg', 'jpg')
  if (!path.startsWith('/') || !MAGIC[ext]) throw new Error('not an image')
  const st = statSync(path)
  if (!st.isFile()) throw new Error('not a file')
  if (st.size > 10 << 20) return { size: st.size }
  const buf = readFileSync(path)
  if (buf.length < 4 || !MAGIC[ext](buf)) throw new Error('not an image')
  return { size: buf.length, image: `data:${IMAGES[ext]};base64,${buf.toString('base64')}` }
}

// F5: the files that likely draw an element picked in the Preview: git grep for each of its words in turn (its id, a
// class, its text), the first that's in one or two files (more says nothing). Best effort: none on a host, past 3 s
// a word, or for a word under 3 characters; built and vendored files left out
const GUESS_SKIP = [':!*.min.*', ':!*.map', ':!*.lock', ':!package-lock.json', ':!dist/', ':!build/', ':!out/', ':!vendor/', ':!node_modules/']
export async function sourceGuess(o: { ws: string; words?: unknown }) {
  const ws = findWs(o.ws)
  const words = Array.isArray(o.words) ? o.words.filter((w): w is string => typeof w === 'string' && w.trim().length >= 3 && w.length <= 80).slice(0, 4) : []
  if (ws.host || !existsSync(ws.path)) return []
  for (const w of words) {
    const r = await run('git', ['grep', '-l', '-I', '-F', '--untracked', '-e', w.trim(), '--', '.', ...GUESS_SKIP], { cwd: ws.path, timeout: 3000, maxBuffer: 1 << 20 }).catch(() => null) // none found: exit 1
    const files = String(r?.stdout ?? '').split('\n').filter(Boolean)
    if (files.length && files.length <= 2) return files
  }
  return []
}

// F19: both sides of a lock file read whole here (over the window's 512 KB), lock: what changed in it; none: can't be read
// ponytail: this Mac's only, a host's shows its diff
async function lockRead(ws: Workspace, abs: string, uncommitted: boolean, manifest?: boolean): Promise<{ size: number; lock?: LockDiff }> {
  const rel = abs.slice(ws.path.length + 1)
  if (ws.host || !lockReadable(rel)) return { size: 0 }
  const size = await stat(abs).then(s => (s.isFile() ? s.size : 0), () => 0)
  if (size > LOCK_MAX) return { size }
  const [before, after] = await Promise.all([
    run('git', ['--no-optional-locks', 'show', `${await diffBase(ws, uncommitted)}:${rel}`], { cwd: ws.path, maxBuffer: LOCK_MAX }).then(r => r.stdout, e => (/maxBuffer/i.test(String(e.message)) ? undefined : '')), // new here: none
    size ? readFile(abs, 'utf8').catch(() => '') : '',
  ])
  const lock = before === undefined ? undefined : lockDiff(before, after, rel, manifest)
  return { size, ...(lock && { lock }) }
}
// F24: the workspace's LCOV report, for the diff's files: the trusted .laki.json's `coverage`, else the usual two, in each
// of a part-of-a-repo project's folders (E14: every one there is, put together), else at the repo's top; null: none there.
// One that's a link out of the worktree isn't read. Only read, never run for. ponytail: this Mac's only, as lockRead
const LCOV = ['coverage/lcov.info', 'lcov.info']
type Report = { path: string; at: number; found: ReturnType<typeof parseLcov> }
const lcovs = new Map<string, { sig: string; all: Report[] }>() // by workspace, its last: a diff asks every 15 s, and a report can be 32 MB
export async function coverage(o: { ws: string; paths?: unknown }): Promise<Coverage | null> {
  const ws = findWs(o.ws)
  if (ws.host) return null
  const want = new Set((Array.isArray(o.paths) ? o.paths : []).filter((p): p is string => typeof p === 'string').slice(0, 500))
  const own = trustedCfg(findProject(ws.project)).coverage
  const there = async (path: string, strict = false) => {
    if (!existsSync(resolve(ws.path, path))) return undefined
    const st = await stat((() => { try { return inside(ws, path) } catch (e) { if (strict) throw e; return '/' } })())
    return st.isFile() && st.size <= LCOV_MAX ? { path, at: st.mtimeMs, size: st.size } : undefined
  }
  type At = NonNullable<Awaited<ReturnType<typeof there>>>
  const first = async (paths: string[], strict?: boolean): Promise<At[]> => {
    for (const p of paths) { const r = await there(p, strict); if (r) return [r] }
    return []
  }
  let list: At[]
  if (typeof own === 'string' && own.trim()) list = await first([own.trim()], true)
  else {
    list = (await Promise.all((ws.paths ?? []).map(d => first(LCOV.map(f => join(d, f)))))).flat()
    if (!list.length) list = await first(LCOV)
  }
  let room = LCOV_MAX // all of them together
  list = list.filter(r => (room -= r.size) >= 0)
  if (!list.length) return null
  const sig = JSON.stringify([list, [...want]])
  const had = lcovs.get(ws.id)
  const roots = [...new Set([ws.path, realpathSync(ws.path)])]
  const all = had?.sig === sig ? had.all : await Promise.all(list.map(async r => ({ path: r.path, at: r.at, found: parseLcov(await readFile(inside(ws, r.path), 'utf8'), roots, want, r.path) })))
  lcovs.delete(ws.id), lcovs.set(ws.id, { sig, all })
  if (lcovs.size > 8) lcovs.delete(lcovs.keys().next().value!)
  const files: Coverage['files'] = {}
  for (const r of all)
    for (const [f, c] of r.found) {
      const at = await stat(join(ws.path, f)).then(s => s.mtimeMs, () => Infinity)
      files[f] = mergeCov(Object.hasOwn(files, f) ? files[f] : undefined, { ...c, ...(at > r.at && { old: true as const }) })
    }
  return { path: all.map(r => r.path).join(', '), at: Math.max(...all.map(r => r.at)), files }
}

export async function fileRead(o: { ws: string; path: string; base?: boolean; storage?: boolean; uncommitted?: boolean; media?: boolean; stat?: boolean; all?: boolean; lock?: { manifest?: boolean } }) { // lock: F19, a lock file's change as packages (lockDiff), never its text; stat: its size and time only (an open artifact's look for a change)
  let ws = findWs(o.ws)
  if (o.storage) {
    // a file in its storage folder (the status bar's Artifacts), never on a host: read as one of its own; never a
    // secret's file (secrets.ts' .laki-secrets: an agent gets its path, nobody its text through Laki)
    if (!ws.storage || ws.host || o.base) throw new Error('no storage folder')
    if (String(o.path ?? '').split(/[\\/]+/).filter(x => x && x !== '.').includes('.laki-secrets')) throw new Error("a secret's file isn't read here")
    ws = { ...ws, path: ws.storage }
  }
  const abs = inside(ws, o.path)
  if (o.lock) return lockRead(ws, abs, o.uncommitted === true, o.lock.manifest)
  if (o.base) {
    const mime = IMAGES[extname(abs).slice(1).toLowerCase()]
    if (!mime) throw new Error(`${o.path} isn't an image`)
    const rel = abs.slice(ws.path.length + 1)
    const show = `${await diffBase(ws, o.uncommitted === true)}:${rel}`
    const stdout = ws.host
      ? Buffer.from((await exec(ws, 'sh', ['-c', 'git show "$1" | head -c 10485761 | base64', 'sh', show])).stdout, 'base64') // base64: text over ssh
      : (
          await run('git', ['show', show], { cwd: ws.path, encoding: 'buffer', maxBuffer: 10 << 20 }).catch(e => {
            throw new Error(/maxBuffer/i.test(String(e.message)) ? 'over 10 MB' : `not in ${ws.base}`)
          })
        ).stdout
    if (ws.host && !stdout.length) throw new Error(`not in ${ws.base}`)
    if (stdout.length > 10 << 20) throw new Error('over 10 MB')
    return { size: stdout.length, image: `data:${mime};base64,${stdout.toString('base64')}` }
  }
  if (ws.host) return hostFileRead(ws, abs, o.path, o.media)
  return readHere(abs, o)
}
// a file of this Mac's, its path already checked (fileRead's; a popup's: showWhat.ts)
export async function readHere(abs: string, o: { path?: string; media?: boolean; stat?: boolean; all?: boolean }) {
  const st = statSync(abs)
  if (!st.isFile()) throw new Error(`${o.path ?? basename(abs)} isn't a file`)
  if (o.stat) return { size: st.size, at: st.mtimeMs }
  const mime = IMAGES[extname(abs).slice(1).toLowerCase()]
  if (mime) return st.size > 10 << 20 ? { size: st.size } : { size: st.size, image: `data:${mime};base64,${readFileSync(abs).toString('base64')}` }
  const av = MEDIA[extname(abs).slice(1).toLowerCase()]
  if (av) return { size: st.size, media: av.split('/')[0], ...(o.media && st.size <= MEDIA_MAX && { src: `data:${av};base64,${readFileSync(abs).toString('base64')}` }) }
  if (/\.(sqlite3?|db3?)$/i.test(abs) && st.size <= DB_MAX) {
    // #1: a SQLite database: its tables (db.ts, in a worker), the rows and queries through dbRead; one it can't read, a
    // file card that says why
    const head = Buffer.alloc(16)
    const fd = openSync(abs, 'r')
    try {
      readSync(fd, head, 0, 16, 0)
    } finally {
      closeSync(fd)
    }
    if (isDb(head))
      try {
        return { size: st.size, db: (await dbOf(abs, { op: 'tables' })) as { tables: unknown[] } }
      } catch (e) {
        return { size: st.size, why: (e as Error).message }
      }
  }
  if (/\.xls[xm]$/i.test(abs) && st.size <= SHEET_MAX) {
    // an Excel workbook: its sheets as tables (sheet.ts, in a worker); one it can't read, a file card as before; one
    // past its limits or its time, a file card that says why
    try {
      return { size: st.size, sheets: await sheetsOf(abs) }
    } catch (e) {
      return { size: st.size, ...((e as Error).message === TOO_BIG && { why: TOO_BIG }) }
    }
  }
  // #7: a JSON or JSONL file's Load all: up to JSON_ALL, not MAX_TEXT (a 500 MB log: its start, never all of it)
  const max = o.all && (JSONISH.test(abs) || /\.html?$/i.test(abs)) ? JSON_ALL : MAX_TEXT // a page's whole: To Canvas
  // #8: a PowerPoint deck as slides (slides.ts, in the workbook's worker); a .ppt, an encrypted one or one past its
  // limits: a file card that says why
  if (/\.ppt$/i.test(abs)) return { size: st.size, why: 'A .ppt of old: save it as .pptx to see it here' }
  if (/\.pptx$/i.test(abs) && st.size <= SLIDES_MAX)
    try {
      return { size: st.size, slides: await sheetsOf(abs, 'slides') }
    } catch (e) {
      return { size: st.size, why: (e as Error).message }
    }
  // C24: a Word document's text (doc.ts, in the same worker); a .doc, an encrypted one or one past its limits: a file
  // card that says why
  if (/\.doc$/i.test(abs)) return { size: st.size, why: 'A .doc of old: save it as .docx to see it here' }
  if (/\.doc[xm]$/i.test(abs))
    try {
      if (st.size > DOC_MAX) throw new Error(TOO_BIG)
      return { size: st.size, doc: await sheetsOf(abs, 'doc') }
    } catch (e) {
      const m = (e as Error).message
      return { size: st.size, why: m === TOO_BIG ? 'Too big to show here' : m === 'not a zip' ? 'Not a Word document: nothing to show' : m }
    }
  // #5: a PDF's pages, drawn by macOS (pdf.ts), to see and comment on; off a Mac, or one it can't draw: a file card
  if (/\.pdf$/i.test(abs) && process.platform === 'darwin' && st.size <= PDF_MAX)
    try {
      return { size: st.size, pdf: await pdfOf(abs, st) }
    } catch (e) {
      return { size: st.size, why: (e as Error).message }
    }
  let buf = Buffer.alloc(Math.min(st.size, max))
  const fd = openSync(abs, 'r')
  try {
    buf = buf.subarray(0, readSync(fd, buf, 0, buf.length, 0)) // less when it shrank since statSync
  } finally {
    closeSync(fd)
  }
  if (buf.subarray(0, 8000).includes(0)) return { size: st.size } // binary
  return textOf(buf, st.size, max)
}
export const JSONISH = /\.(json|jsonl|ndjson)$/i
export const JSON_ALL = 32 << 20

// a text file's answer; lossy: not UTF-8 (the text isn't its bytes: saving it would change them)
export function textOf(buf: Buffer, size: number, max = MAX_TEXT) {
  const text = buf.toString('utf8')
  return { size, text, cut: size > max || undefined, lossy: (size <= max && !Buffer.from(text).equals(buf)) || undefined }
}

// a file on an SSH host inside its workspace: inside() only read the path, so the shell checks where it leads, as
// realpath does here: $F the file, $R the workspace; pwd -P follows its folders' links, the file itself is no link
// (ponytail: a link inside the workspace is refused there too). Sets $f, the file by its real folder
export const HOST_IN = 'r=$(cd "$R" && pwd -P) && d=$(cd "${F%/*}" && pwd -P) && f="$d/${F##*/}" && case "$f" in "$r"/*) [ -f "$f" ] && [ ! -L "$f" ] ;; *) false ;; esac'

// fileRead on an SSH host: the same answers, read there (base64: text over ssh)
async function hostFileRead(ws: Workspace, abs: string, rel: string, media?: boolean) {
  const av = MEDIA[extname(abs).slice(1).toLowerCase()]
  const mime = IMAGES[extname(abs).slice(1).toLowerCase()] ?? av
  const max = av ? (media ? 10 << 20 : 0) : mime ? 10 << 20 : MAX_TEXT // media: 10 MB here, its base64 within exec's 16 MB
  const read = `[ -f "$1" ] || { echo "$3 isn't a file" >&2; exit 3; }; F=$1 R=$5; ${HOST_IN} || { echo "$3: not a file inside the workspace" >&2; exit 3; }; n=$(wc -c < "$f"); echo $n; if [ "$2" = text ] || [ "$n" -le "$4" ]; then head -c "$4" "$f" | base64; fi`
  const { stdout } = await exec(ws, 'sh', ['-c', read, 'sh', abs, mime ? 'image' : 'text', rel, String(max), ws.path]).catch(e => {
    throw new Error(String(e.stderr || e.message).trim().split('\n').at(-1))
  })
  const nl = stdout.indexOf('\n')
  const size = Number(stdout.slice(0, nl).trim())
  const buf = Buffer.from(stdout.slice(nl + 1), 'base64')
  if (av) return { size, media: av.split('/')[0], ...(media && size <= max && { src: `data:${av};base64,${buf.toString('base64')}` }) }
  if (mime) return size > max ? { size } : { size, image: `data:${mime};base64,${buf.toString('base64')}` }
  if (buf.subarray(0, 8000).includes(0)) return { size } // binary
  return textOf(buf, size)
}

// fileWrite: the file preview's edit, saved over the file (its mode kept). Only a whole UTF-8 text file the preview
// could show; was: the text the edit started from, so a file changed since (an agent at work) isn't written over
// unless force
export async function fileWrite(o: { ws: string; path: string; text: string; was?: string; force?: boolean }) {
  const ws = findWs(o.ws)
  const abs = inside(ws, o.path)
  if (typeof o.text !== 'string') throw new Error('no text to save')
  if (Buffer.byteLength(o.text) > MAX_TEXT) throw new Error('over 512 KB: edit it in your editor')
  const now = await fileRead({ ws: o.ws, path: o.path })
  if (!('text' in now) || now.cut || now.lossy) throw new Error(`${o.path} can't be edited here: open it in your editor`)
  if (!o.force && now.text !== o.was) throw new Error(`${o.path} changed since you opened it`)
  if (ws.host) await sshIn(ws.host, `F=${q(abs)} R=${q(ws.path)}; ${HOST_IN} || { echo ${q(`${o.path}: not a file inside the workspace`)} >&2; exit 3; }; cat > "$f"`, o.text)
  else writeAtomic(abs, o.text, SHARED) // R7: whole or not at all, its mode kept (a workspace's file)
  return { size: Buffer.byteLength(o.text) }
}

// git's own reason, out of a failed call: its error: line, else its fatal: one, else its first that isn't a warning, a
// hint, progress or node's Command failed
export const gitWhy = (e: unknown) => {
  const l = String((e as { stderr?: unknown }).stderr || (e as Error).message || e).split('\n').map(x => x.trim()).filter(Boolean)
  return (l.find(x => x.startsWith('error:')) ?? l.find(x => x.startsWith('fatal:')) ?? l.find(x => !/^(warning:|hint:|Command failed|Preparing worktree)/.test(x)) ?? l[0] ?? '?').slice(0, 200)
}

// R2: an archived workspace's files as they were (uncommitted and new ones; not ignored ones, nor a submodule's own
// changes: the app's question names those) under refs/laki/archived/<ws> in its repo. Restore puts them back, deleting
// the workspace drops them. ponytail: local worktrees only; a host's is archived as before
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904' // git's own, of nothing
export const archivedRef = (ws: string) => `refs/laki/archived/${ws}`
// R124: the commit its branch was on, whether it had uncommitted files or not: Restore makes the branch there again when
// it's gone; dropped with archivedRef, and by a Restore. Not among what an archive "has" (hasSaved): no change of its own
export const archivedHead = (ws: string) => `refs/laki/archived-head/${ws}`
export async function archiveHead(ws: Workspace) {
  if (ws.host || ws.codespace !== undefined || !/^[\w.-]+$/.test(ws.id)) return
  const at = (r: string) => g(ws, ['update-ref', archivedHead(ws.id), r])
  await at(`refs/heads/${ws.branch}`).catch(() => at('HEAD')).catch(e => wsLog(ws, `archive: ${archivedHead(ws.id)} not written: ${gitWhy(e)}`))
}
// ref: another place for it (a deleted workspace's trash: wsTrash.ts); always: kept with nothing uncommitted too, its
// parent (HEAD) then holding the branch's commits
export async function archiveKeep(ws: Workspace, ref = archivedRef(ws.id), always = false, strict = false) {
  if (ws.host || ws.codespace !== undefined || !/^[\w.-]+$/.test(ws.id) || !existsSync(ws.path)) return false
  try {
    if (ws.unrestored?.ref === ref) throw new Error(`${ref} still has files a Restore couldn't put back`) // R115: git couldn't move them away then
    const tree = await treeOf(ws, true, await hiddenEdits(ws))
    const head = (await g(ws, ['rev-parse', '-q', '--verify', 'HEAD']).catch(() => '')).trim()
    if (!always && head && tree === (await g(ws, ['rev-parse', `${head}^{tree}`])).trim()) {
      await g(ws, ['update-ref', '-d', ref]).catch(() => {}) // an earlier archive's, never taken back: not over this one at Restore
      return false // nothing of its own
    }
    const env = { ...process.env, GIT_AUTHOR_NAME: 'Laki', GIT_AUTHOR_EMAIL: 'laki@localhost', GIT_COMMITTER_NAME: 'Laki', GIT_COMMITTER_EMAIL: 'laki@localhost' }
    const c = (await g(ws, ['commit-tree', '--no-gpg-sign', tree, ...(head ? ['-p', head] : []), '-m', `Laki: ${ws.id} as ${ref === archivedRef(ws.id) ? 'archived' : 'deleted'}`], env)).trim()
    await g(ws, ['update-ref', ref, c])
    return true
  } catch (e) {
    wsLog(ws, `${ref === archivedRef(ws.id) ? 'archive' : 'delete'}: its uncommitted files weren't kept: ${gitWhy(e)}`)
    if (strict) throw e // the trash's (wsTrash.ts) and wsArchive's (R109): neither goes on without it
    return false
  }
}
// R115: one that fails (a conflict's markers left, a file in the way) keeps them safe: the ref moves to one of its own,
// refs/laki/unrestored/<ws>-<time>, which no later archive writes over and only the trash's days end (wsTrash.ts), and the
// error says where and why (unrestored). Tried again from there (wsFilesBack), never over what changed here since
const UNRESTORED = 'refs/laki/unrestored/'
export async function archiveBack(ws: Workspace, ref = archivedRef(ws.id)) {
  if (ws.host || ws.codespace !== undefined) return
  const at = (r: string) => g(ws, ['rev-parse', '-q', '--verify', r]).then(s => s.trim(), () => '')
  const sha = await at(ref)
  if (!sha) return
  const again = ref.startsWith(UNRESTORED)
  try {
    const [was, head] = [await at(`${ref}^`), await at('HEAD')]
    // the branch moved while it was archived: its changes on top of what's there now (conflicts as markers, the ref kept),
    // not the older tree over the newer commits
    if (was && head && was !== head) await g(ws, ['cherry-pick', '-n', ref]).finally(() => g(ws, ['reset', '-q']).catch(() => {}))
    else {
      if (again) {
        const now = await treeOf(ws, true, await hiddenEdits(ws))
        const differ = async (a: string, b: string) => new Set((await g(ws, ['diff', '--name-only', '--no-renames', '-z', a, b])).split('\0').filter(Boolean))
        const [its, kept] = [await differ(was || EMPTY_TREE, now), await differ(ref, now)]
        const new1 = [...its].filter(p => kept.has(p))
        if (new1.length) throw new Error(`${new1.slice(0, 3).join(', ')}${new1.length > 3 ? ` and ${new1.length - 3} more` : ''} changed here since: commit or move ${new1.length > 1 ? 'them' : 'it'} first`)
      }
      await g(ws, ['restore', `--source=${ref}`, '--worktree', '--', '.']) // no-overlay (restore's default): a tracked file the ref lacks (deleted before the archive) is removed, as cherry-pick's delete is above
    }
  } catch (e) {
    const unrestored = { ref, why: gitWhy(e), at: Date.now() }
    const to = `${UNRESTORED}${ws.id}-${unrestored.at}`
    if (!again && (await g(ws, ['update-ref', to, sha]).then(() => at(to), () => '')) === sha) (unrestored.ref = to), await g(ws, ['update-ref', '-d', ref, sha]).catch(() => {})
    throw Object.assign(new Error(`its uncommitted files didn't come back (${unrestored.why}): git has them at ${unrestored.ref}`), { unrestored })
  }
  await g(ws, ['update-ref', '-d', ref]).catch(() => {})
  wsLog(ws, 'restored with its uncommitted files as they were')
}
// its days over (wsTrashTidy): by the time in its name
export async function unrestoredTidy(repo: string, before: number) {
  for (const ref of (await repoGit(repo, ['for-each-ref', '--format=%(refname)', UNRESTORED])).split('\n')) if (Number(/-(\d{13})$/.exec(ref)?.[1] ?? Infinity) < before) await repoGit(repo, ['update-ref', '-d', ref])
}
// R8: an archived workspace's kept files before it's deleted (archivedTidy): there at all, and as a patch git apply takes
// (--binary: pictures too), against the commit it was archived on (none: from nothing)
const repoGit = (repo: string, args: string[]) => new Promise<string>((ok, no) => execFile('git', ['-C', repo, ...args], { maxBuffer: 256 << 20 }, (e, out) => (e ? no(e) : ok(out))))
export const archiveHas = (repo: string, ws: string) => (/^[\w.-]+$/.test(ws) && existsSync(repo) ? repoGit(repo, ['rev-parse', '-q', '--verify', archivedRef(ws)]).then(s => !!s.trim(), () => false) : Promise.resolve(false))
export async function archivePatch(repo: string, ws: string) {
  const ref = archivedRef(ws)
  const parent = (await repoGit(repo, ['rev-parse', '-q', '--verify', `${ref}^`]).catch(() => '')).trim() || EMPTY_TREE
  return repoGit(repo, ['-c', 'core.quotePath=false', 'diff', '--binary', '--no-color', '--no-ext-diff', parent, ref])
}
export const reviewDrop = (repo: string, ws: string) => void (/^[\w.-]+$/.test(ws) && existsSync(repo) && execFile('git', ['-C', repo, 'update-ref', '-d', `refs/laki/reviewed/${ws}`], () => {})) // R11: Since I reviewed's mark, gone with its workspace
export const archiveDrop = (repo: string, ws: string) => void (/^[\w.-]+$/.test(ws) && existsSync(repo) && [archivedRef(ws), archivedHead(ws)].forEach(r => execFile('git', ['-C', repo, 'update-ref', '-d', r], () => {})))

// browser upload's files: each a file in the workspace or its artifacts folder (links followed: a link out is refused),
// FILE_MAX at most, as their real paths; a relative one is the workspace's. Never a terminal's workspace (your home folder)
export function uploadFiles(ws: Workspace, files: unknown, selector?: string): string[] {
  if (!selector?.trim()) throw new Error('browser upload: onto which <input type=file>? a CSS selector, then the files')
  if (ws.host || ws.codespace !== undefined) throw new Error("browser upload: the workspace's files are on another machine, the agent browser on this Mac")
  if (findProject(ws.project).kind) throw new Error("browser upload: a terminal's or a browser's workspace is your home folder: upload from a project's workspace")
  if (!Array.isArray(files) || !files.length || files.length > 20 || files.some(f => typeof f !== 'string' || !f.trim())) throw new Error('browser upload: which files? 1 to 20 paths in the workspace')
  const roots = [ws.path, ws.storage].flatMap(d => (d && existsSync(d) ? [realpathSync(d)] : []))
  return (files as string[]).map(f => {
    const real = (a => (existsSync(a) ? realpathSync(a) : ''))(resolve(ws.path, f.trim()))
    if (!real) throw new Error(`browser upload: ${f}: no such file`)
    if (!roots.some(r => within(r, real))) throw new Error(`browser upload: ${f} isn't in the workspace or its artifacts folder: only those go to a page`)
    // a copy is what the page gets: Chromium reads a picked file when the page does, later, outside any sandbox, so the
    // path itself (swapped for a link to a file the agent's sandbox won't read) would let it through. ponytail: a
    // folder of the path swapped between realpath and open isn't caught; openat per part if it matters
    const fd = openSync(real, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK) // NONBLOCK: a fifo never hangs it
    try {
      const st = fstatSync(fd)
      if (!st.isFile()) throw new Error(`browser upload: ${f} isn't a file`)
      if (st.size > FILE_MAX) throw new Error(`browser upload: ${f} is over 25 MB`)
      const to = join(mkdtempSync(join(upDir(), 'u-')), basename(real))
      // from the fd opened above, 64 KB at a time (never the whole file in memory); one grown past FILE_MAX since: refused
      let out: number | undefined
      try {
        out = openSync(to, 'wx', 0o600)
        const buf = Buffer.allocUnsafe(64 << 10)
        for (let n = 0, all = 0; (n = readSync(fd, buf, 0, buf.length, null)) > 0; ) {
          if ((all += n) > FILE_MAX) throw new Error(`browser upload: ${f} is over 25 MB`)
          for (let at = 0; at < n; ) at += writeSync(out, buf, at, n - at)
        }
        closeSync(out)
        out = undefined
      } catch (e) {
        if (out !== undefined) closeSync(out)
        rmSync(dirname(to), { recursive: true, force: true }) // no half copy left
        throw e
      }
      return to
    } finally {
      closeSync(fd)
    }
  })
}
// uploads' copies, a day each (a page reads its file when it sends it)
const UPLOADS = join(dir, 'uploads')
function upDir() {
  mkdirSync(UPLOADS, { recursive: true, mode: 0o700 })
  for (const d of readdirSync(UPLOADS)) (at => at < Date.now() - 86_400_000 && rmSync(join(UPLOADS, d), { recursive: true, force: true }))(statSync(join(UPLOADS, d), { throwIfNoEntry: false })?.mtimeMs ?? 0)
  return UPLOADS
}
