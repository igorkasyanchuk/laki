// Stacked workspaces: one cut from another's branch (laki new --on, the new-workspace page's On top of…): its base the
// parent's branch, parent its id, parentBase the parent's base then, parentTip the parent branch's commit then. Ship
// opens its PR against the parent's branch while the parent's PR is open, else the parent's base (stackBase). Once the
// parent's PR merged (the PR scan: stackMerged sets parentMerged), its next step is Move onto <base> (restack, the
// user's click, never by itself): the parent's commits dropped with git rebase --onto <base> <the parent's tip> (a merge
// of the base instead where the project merges with merge commits: the parent's commits are in the base as they were),
// its PR's base changed with gh, and the branch pushed again (--force-with-lease, a rebase's) while its PR is open.
// Conflicts: put back as it was, over to its agent, as wsUpdate's. Archiving or deleting a parent with children asks
// first (App's rmFacts, archive). Move stack (stackMove, a workspace with ones stacked on it): it and each above in turn,
// a child following its just-moved parent's branch. ponytail: one at a time, the first conflict or refusal stops it
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Workspace } from '../shared/types.ts'
import { changed, exec, findProject, findWs, firstLine, git, gitGuard, hasRef, prs, SAFE_GIT, save, send, state, tabsOf, tracked, wsArchive, wsLog, wsRm } from './core.ts'
import { baseRef, scanStats, splitPlan, treeOf, turnIndex } from './files.ts'
import { atWork, noneOpen, putBack, scanPRs } from './pr.ts'
import { hooksOf, hooksSnap, shipSecrets } from './ship.ts'

type NewOn = { on?: unknown; project?: unknown; base?: unknown; branch?: unknown }
// wsNew's: on, a workspace whose branch it starts from
export async function stackNew<T extends NewOn>(p: T, make: (q: T) => Promise<Workspace>) {
  if (p.on === undefined || p.on === '') return make(p)
  if (p.branch !== undefined && p.branch !== '') throw new Error('on top of another workspace: a new branch, not an existing one') // it was never cut from the parent's
  const parent = findWs(String(p.on))
  if (parent.kind !== 'worktree' || !parent.branch || parent.archived) throw new Error(`${parent.name ?? parent.id} has no branch of its own to build on${parent.archived ? ' (archived)' : ''}`)
  if (p.project !== undefined && p.project !== '.' && findProject(String(p.project)).id !== parent.project) throw new Error(`${parent.name ?? parent.id} is another project's workspace`)
  if (p.base !== undefined && p.base !== '' && p.base !== parent.branch) throw new Error(`on ${parent.name ?? parent.id}: its base is ${parent.branch}, not ${String(p.base)}`)
  const tip = (await git(parent, 'rev-parse', '--verify', `${parent.branch}^{commit}`)).trim()
  const ws = await make({ ...p, project: parent.project, base: parent.branch, on: undefined })
  Object.assign(ws, { parent: parent.id, parentBase: parent.base, parentTip: tip })
  wsLog(ws, `on top of ${parent.name ?? parent.id} (${parent.branch} at ${tip.slice(0, 7)})`)
  save()
  changed()
  return ws
}

const parentOf = (ws: Workspace) => (ws.parent ? state.workspaces.find(w => w.id === ws.parent) : undefined)
const ontoOf = (ws: Workspace) => parentOf(ws)?.base ?? ws.parentBase ?? ws.base
// Ship's PR base: the parent's branch while its PR is open, else the parent's base; none for a workspace not stacked
export function stackBase(ws: Workspace) {
  if (!ws.parent || ws.parentMerged) return
  const p = parentOf(ws)
  return (p && prs.get(p.id)?.state === 'OPEN' ? p.branch : ontoOf(ws)).replace(/^origin\//, '')
}

// the PR scan's: a workspace's PR merged, its children told (their next step: Move onto its base)
export function stackMerged(parent: Workspace) {
  const kids = state.workspaces.filter(w => w.parent === parent.id && !w.parentMerged)
  if (!kids.length) return
  for (const w of kids) (w.parentMerged = true), wsLog(w, `${parent.name ?? parent.id}'s PR merged: move it onto ${ontoOf(w)}`)
  save()
  changed()
}

// R125: commits on origin's copy of its branch that it never had (a teammate's push, GitHub's Update branch), fetched since
// by anyone: --force-with-lease alone would push over them. The ones it had and rewrote (a rebase, an amend: its reflog)
// don't count
async function originAhead(ws: Workspace) {
  const at = `refs/remotes/origin/${ws.branch}`
  if (!(await hasRef(ws, at))) return
  const had = (await git(ws, 'reflog', 'show', '--format=%H', `refs/heads/${ws.branch}`).catch(() => '')).split('\n').filter(Boolean).slice(0, 500)
  const n = Number(await git(ws, 'rev-list', '--count', '--ignore-missing', at, '--not', 'HEAD', ...new Set(had)))
  if (n) throw new Error(`${ws.name ?? ws.id}'s branch on origin has ${n} commit${n === 1 ? '' : 's'} this one hasn't: pull ${n === 1 ? 'it' : 'them'} in first`)
}

// Move onto <base>: the parent's commits off this branch (or the base merged in), its base and its PR's base that one.
// was (stackMove's): the parent's tip before this call moved it: its old commits off, onto the parent's branch as it is
// now; parent and base stay, its PR's base stackBase's
export async function wsRestack(o: { ws: string; from?: { tab?: string } }, was?: string) {
  const ws = findWs(o.ws)
  const parent = parentOf(ws)
  const follow = was !== undefined && !!parent
  if (!follow && (!ws.parent || !ws.parentMerged)) throw new Error(`${ws.name ?? ws.id} isn't on top of a merged workspace`)
  gitGuard(ws, 'moved') // a planted rebase todo: before its git runs
  atWork(ws, 'move it', o.from?.tab)
  noneOpen(ws, 'move it')
  await originAhead(ws)
  const onto = follow ? parent!.branch : ontoOf(ws)
  const has = (r: string) => git(ws, 'rev-parse', '--verify', '-q', `${r}^{commit}`).then(s => s.trim(), () => '')
  // the parent's last commit this branch has: where its branch and this one part, else the tip it was cut at
  const tip = follow ? was : (parent && (await has(parent.branch)) ? (await git(ws, 'merge-base', 'HEAD', parent.branch).catch(() => '')).trim() : '') || ws.parentTip || ''
  const merges = (state.projects.find(p => p.id === ws.project)?.config?.mergeMethod ?? 'squash') === 'merge'
  // the base as origin has it now (the parent's PR merged there, not in a local branch nobody fetched): fetched, and
  // origin's when the local one is behind it (core's synced rule); offline or no origin: the local one as it is. A
  // followed parent's branch: the local one, just moved
  const remote = onto.startsWith('origin/') ? onto : `origin/${onto}`
  if (!follow) await git(ws, ...SAFE_GIT, 'fetch', '--quiet', 'origin', `refs/heads/${remote.slice('origin/'.length)}`).catch(() => {})
  const target = !follow && onto !== remote && (await has(remote)) && (await git(ws, 'merge-base', '--is-ancestor', onto, remote).then(() => true, () => false)) ? remote : onto
  if (!merges && !tip) throw new Error(`where ${ws.name ?? ws.id} left ${parent?.name ?? 'its parent'} isn't known: rebase it yourself (git rebase --onto ${onto} <its parent's last commit>)`)
  const stop = async (how: 'merge' | 'rebase', e: unknown) => {
    await putBack(ws, how, e)
    const why = String((e as { stderr?: string }).stderr || (e as Error).message).trim().split('\n')[0]
    const agent = tabsOf(ws.id).find(t => t.kind === 'agent' && tracked(t))
    if (!agent) throw new Error(`moving onto ${onto} conflicts (put back as it was): ${why}`)
    const cmd = merges ? `git merge ${target}` : `git rebase --onto ${target} ${tip}`
    send({ target: agent.id, whenIdle: true, ...(!follow && { soon: true }), text: follow ? `This branch is on top of ${onto}, which was just moved onto ${parent!.base}. Move it onto ${onto} as it is now (${cmd}), resolve the conflicts keeping what both sides mean, run the tests, then say what you changed. Don't push.` : `This branch was on top of ${parent?.branch ?? 'another branch'}, whose PR is merged into ${onto} now. Move it onto ${onto} (${cmd}), resolve the conflicts keeping what both sides mean, run the tests, then say what you changed. Don't push.` })
    wsLog(ws, `restack: conflicts, over to ${agent.name}: ${why}`)
    return { toAgent: agent.id }
  }
  const handed = merges ? await git(ws, ...SAFE_GIT, 'merge', '--no-edit', target).then(() => undefined, e => stop('merge', e)) : await git(ws, ...SAFE_GIT, 'rebase', '--onto', target, tip).then(() => undefined, e => stop('rebase', e))
  if (handed) return handed
  if (follow) (ws.parentTip = await has(parent!.branch)), (ws.parentBase = parent!.base) // its next Move onto's words: where the parent is now
  else {
    ws.base = onto
    delete ws.parent
    delete ws.parentBase
    delete ws.parentTip
    delete ws.parentMerged
  }
  const pr = prs.get(ws.id)
  let pushed: boolean = false
  let held: string | undefined
  let rejected: string | undefined
  if (pr?.state === 'OPEN') {
    const base = ((follow && stackBase(ws)) || onto).replace(/^origin\//, '')
    ;({ pushed, held, rejected } = await pushChecked(ws, 'restack'))
    await exec(ws, 'gh', ['pr', 'edit', String(pr.number), '--base', base], { timeout: 30000 }).catch(e => wsLog(ws, `restack: its PR's base not changed: ${String(e.stderr || e.message).trim().split('\n')[0]}`))
    void scanPRs()
  }
  wsLog(ws, `restack: ${merges ? 'merged' : 'rebased'} onto ${target}${pushed ? ', pushed' : ''}`)
  save()
  changed()
  void scanStats(ws.id)
  return { base: onto, ...(pushed ? { pushed: true } : {}), ...((held || rejected) && { held: `not pushed: ${held ? `${held}. Ship it to look and push` : rejected}` }) }
}

// S17: Ship's checks before the push (it publishes): a secret not passed yet or a hook the branch changed (a push runs
// pre-push as you) holds it, for Ship to show and you to pass. S22: the commit checked is the one pushed (its SHA, never
// HEAD by then); the hooks as on disk (uncommitted edits too: a push runs pre-push from there), run from Laki's checked
// copy (hooksSnap; a host's: none run). Move onto's and Fold's (what: the log's word). rejected (R125): origin's branch
// has a commit this one never had, one that came after originAhead looked too (--force-if-includes)
// ponytail: --force-if-includes needs git 2.30: an older one says it doesn't know it, and nothing is pushed (Ship pushes)
async function pushChecked(ws: Workspace, what: string): Promise<{ pushed: boolean; held?: string; rejected?: string }> {
  let pushed = false
  let rejected: string | undefined
  let held: string | undefined
  const sha = (await git(ws, 'rev-parse', 'HEAD')).trim()
  const tree = (await git(ws, 'rev-parse', `${sha}^{tree}`)).trim()
  const found = await shipSecrets(ws, tree, new Set(ws.secretOk ?? []), sha).then(r => r.found.length, () => -1)
  const all = found ? '' : await treeOf(ws, true).catch(() => '')
  const hooks = found ? [] : all ? await hooksOf(ws, all).catch(() => ['(not checked)']) : ['(not checked)']
  held = found > 0 ? `${found} possible secret${found === 1 ? '' : 's'} in it` : found < 0 ? "its secret check didn't run" : hooks.length ? `it changed git hooks a push runs as you (${hooks.slice(0, 3).join(', ')})` : undefined
  const dest = await turnIndex(ws, `${what}.hooks`)
  const hp = held || ws.host ? undefined : await hooksSnap(ws, all, dest).catch(e => void (held = (e as Error).message.replace(/^not shipped: /, '').replace(/: ship again$/, '')))
  if (held) wsLog(ws, `${what}: not pushed, ${held}: ship it to look and push`)
  else
    await git(ws, ...(hp ? ['-c', 'core.fsmonitor=false', '-c', `core.hooksPath=${hp}`] : SAFE_GIT), 'push', '--force-with-lease', '--force-if-includes', 'origin', `${sha}:refs/heads/${ws.branch}`)
      .then(() => (pushed = true), e => {
        const said = String(e.stderr || e.message).trim()
        if (/\[rejected\]/.test(said)) rejected = "origin's branch has commits this one hasn't: pull them in first"
        wsLog(ws, `${what}: not pushed: ${rejected ?? said.split('\n')[0]}`)
      })
      .finally(() => !ws.host && rmSync(dest, { recursive: true, force: true }))
  return { pushed, ...(held && { held }), ...(rejected && { rejected }) }
}

// Move stack (n): this workspace and the ones stacked on it, breadth-first (children by parent): each whose parent's PR
// merged, or whose parent this call just moved (its old tip, taken before that parent moved), restacked in turn
// (wsRestack). The first conflict (to that level's agent, as one restack does) or refusal stops it, the ones above left
// as they are: what moved, and where and why it stopped. The user's click, never by itself
export async function stackMove(o: { ws: string; from?: { tab?: string } }) {
  const start = findWs(o.ws)
  const moved: { ws: string; base: string; pushed?: boolean; held?: string }[] = []
  const was = new Map<string, string>()
  const queue = [start]
  for (let w = queue.shift(); w; w = queue.shift()) {
    const kids = state.workspaces.filter(x => x.parent === w!.id && !x.archived)
    if ((w.parent && w.parentMerged) || was.has(w.id)) {
      for (const k of kids) was.set(k.id, (await git(k, 'merge-base', 'HEAD', w.branch).catch(() => '')).trim() || k.parentTip || '')
      const r = await wsRestack({ ws: w.id, from: o.from }, w.parentMerged ? undefined : was.get(w.id)).catch((e: Error) => ({ why: e.message }))
      if ('toAgent' in r || 'why' in r) return { moved, stopped: { ws: w.id, ...r } }
      moved.push({ ws: w.id, ...r })
    }
    queue.push(...kids)
  }
  if (!moved.length) throw new Error(`nothing in ${start.name ?? start.id}'s stack to move: no parent of it merged`)
  return { moved }
}

// X9b: laki split <ws> --apply, Ship's Split into stack…: a committed workspace's diff as a stack of new workspaces, a
// layer each (splitPlan's, or the caller's: the same files, each once), each one's branch one commit on the one before
// with its layer's files as the source's HEAD has them. The commits first, in a scratch index (the source's worktree,
// index and branch untouched), and the last one's tree checked equal to HEAD's before anything is made; then a
// workspace each (make: wsNew on top of the one before, no agent, no setup: Run ▾ runs it), its branch moved to its
// commit. A failure takes the workspaces it made and their branches back. Ship opens each one's PR on the one below
// (stackBase). ponytail: a local worktree only, committed (a dirty one: commit first)
type Made = { project: string; base?: string; on?: string; name: string; preset: string; noSetup: boolean; forkHeld?: string }
export async function wsSplitApply(o: { ws: string; layers?: unknown }, make: (p: Made) => Promise<Workspace>) {
  const w = findWs(o.ws)
  if (w.kind !== 'worktree' || w.host || w.codespace !== undefined || w.archived || !existsSync(w.path)) throw new Error(`${w.name ?? w.id}: only a local worktree splits`)
  if (await git(w, ...SAFE_GIT, 'status', '--porcelain', '--untracked-files=all')) throw new Error(`${w.name ?? w.id} has uncommitted changes: commit them first, then split`)
  const plan = await splitPlan({ ws: w.id })
  const all = plan.layers.flatMap(l => l.files.map(f => f.path))
  const asked = o.layers === undefined ? plan.layers.map(l => l.files.map(f => f.path)) : o.layers
  if (!Array.isArray(asked) || !asked.every(l => Array.isArray(l) && l.length && l.every(x => typeof x === 'string'))) throw new Error('layers: lists of file paths')
  const layers = asked as string[][]
  const flat = layers.flat()
  if (flat.length !== all.length || new Set(flat).size !== flat.length || !all.every(f => flat.includes(f))) throw new Error("layers: each changed file once, all of them (laki split --dry's)")
  if (layers.length < 2) throw new Error(`${w.name ?? w.id}'s diff is one layer: nothing to split`)
  const titles = layers.map((l, i) => plan.layers.find(x => x.files.length === l.length && x.files.every(f => l.includes(f.path)))?.title ?? `Part ${i + 1}`)
  const head = await git(w, ...SAFE_GIT, 'rev-parse', 'HEAD')
  const base = await baseRef(w) // U363: what splitPlan's files count from
  let prev = await git(w, ...SAFE_GIT, 'merge-base', base, 'HEAD')
  const index = join(tmpdir(), `laki-split-${randomUUID()}`)
  const g = (args: string[], input?: string) =>
    new Promise<string>((ok, no) => {
      const c = execFile('git', ['-C', w.path, ...SAFE_GIT, ...args], { env: { ...process.env, GIT_INDEX_FILE: index }, maxBuffer: 64 << 20 }, (e, out) => (e ? no(e) : ok(out.trim())))
      if (input !== undefined) c.stdin?.end(input)
    })
  const commits: string[] = []
  try {
    for (const [i, files] of layers.entries()) {
      await g(['read-tree', prev])
      const have = new Map<string, string>()
      for (let k = 0; k < files.length; k += 200) for (const e of (await g(['--literal-pathspecs', 'ls-tree', '-z', head, '--', ...files.slice(k, k + 200)])).split('\0').filter(Boolean)) have.set(e.slice(e.indexOf('\t') + 1), e.slice(0, e.indexOf('\t')))
      // a file (or a submodule's commit) as HEAD has it, else gone (mode 0 removes it; a folder there now: its files are
      // changed files of their own); the removals first, and --replace for a file that became a folder or back
      const entry = (f: string) => (([mode, type, sha]) => (type === 'blob' || type === 'commit' ? `${mode} ${sha}\t${f}` : `0 ${'0'.repeat(40)}\t${f}`))((have.get(f) ?? '').split(' '))
      await g(['update-index', '--replace', '-z', '--index-info'], files.map(entry).sort((a, b) => Number(b.startsWith('0 ')) - Number(a.startsWith('0 '))).join('\0') + '\0')
      prev = await g(['commit-tree', await g(['write-tree']), '-p', prev, '-m', `${titles[i]} (${i + 1}/${layers.length})\n\nSplit from ${w.branch} by laki split.`])
      commits.push(prev)
    }
  } finally {
    rmSync(index, { force: true })
  }
  if ((await git(w, ...SAFE_GIT, 'rev-parse', `${prev}^{tree}`)) !== (await git(w, ...SAFE_GIT, 'rev-parse', `${head}^{tree}`))) throw new Error("the split's last layer isn't the same as its HEAD: nothing was made")
  const made: Workspace[] = []
  try {
    for (const [i, c] of commits.entries()) {
      const ws = await make({ project: w.project, ...(i ? { on: made[i - 1].id } : { base }), name: `${w.name ?? w.id} ${i + 1} of ${commits.length}`, preset: 'none', noSetup: true, forkHeld: w.forkHeld })
      made.push(ws)
      await git(ws, ...SAFE_GIT, 'reset', '--hard', '-q', c) // the one below already moved: stackNew's parentTip is its commit
    }
  } catch (e) {
    for (const x of made.reverse()) await wsRm(x.id).then(() => git(findProject(x.project), ...SAFE_GIT, 'branch', '-D', x.branch)).catch(() => {})
    throw new Error(`split stopped, what it made taken back: ${(e as Error).message}`)
  }
  wsLog(w, `split into ${made.length} stacked workspaces: ${made.map(x => x.name ?? x.id).join(', ')}`)
  save()
  changed()
  void scanStats(w.id)
  return { ws: w.id, made: made.map((x, i) => ({ ws: x.id, name: x.name ?? x.id, branch: x.branch, title: titles[i], files: layers[i].length, commit: commits[i] })) }
}

// C7: Fold the stack into this workspace (the workspace menu's, after a confirm listing them: dry): the workspaces
// stacked on it (children by parent, each level after the one below), each one's own commits (past the branch it's on)
// cherry-picked onto this branch in a scratch worktree, all or nothing: a conflict aborts and no branch moves. Then this
// branch fast-forwards there (its worktree clean), pushed with Move onto's checks while its PR is open; each child's open
// PR closed with "Folded into #n", each child archived. The user's click, never by itself; nothing running in them
export async function stackFold(o: { ws: string; dry?: boolean; from?: { tab?: string } }) {
  const ws = findWs(o.ws)
  const kids: Workspace[] = []
  for (let level = [ws]; level.length; kids.push(...level)) level = level.flatMap(p => state.workspaces.filter(x => x.parent === p.id && !x.archived))
  if (!kids.length) throw new Error(`nothing is stacked on ${ws.name ?? ws.id}`)
  const list = kids.map(k => ({ ws: k.id, name: k.name ?? k.id, branch: k.branch, ...(prs.get(k.id)?.state === 'OPEN' && { pr: prs.get(k.id)!.number }) }))
  if (o.dry) return { into: ws.id, kids: list }
  if (ws.kind !== 'worktree' || ws.host || !existsSync(ws.path)) throw new Error(`${ws.name ?? ws.id}: only a local worktree folds`)
  gitGuard(ws, 'folded')
  for (const w of [ws, ...kids]) {
    atWork(w, 'fold', o.from?.tab)
    noneOpen(w, 'fold') // now: wsArchive would refuse it only once its PR is closed
    // R86: a new file not in git too (as Split checks): folded without it, it would be left in the archived child only
    const st = existsSync(w.path) ? await git(w, ...SAFE_GIT, 'status', '--porcelain', `--untracked-files=${w === ws ? 'no' : 'all'}`) : '' // the one folded into keeps its own
    const first = st.split('\n')[0]
    if (st) throw new Error(`${w.name ?? w.id} has ${first.startsWith('??') ? 'a new file not in git' : 'uncommitted changes'} (${first.replace(/^\S{1,2}\s+/, '')}): commit ${first.startsWith('??') ? 'or remove it' : 'them'} first`)
  }
  // R143: what origin has now of each open PR's branch: a commit pushed there by someone else isn't in the local branch
  // folded, and its PR is closed. One that can't be fetched stops here: its PR is never closed unseen
  const open = [ws, ...kids].filter(w => prs.get(w.id)?.state === 'OPEN')
  if (open.length) await git(ws, ...SAFE_GIT, 'fetch', '--quiet', 'origin', ...open.map(w => `+refs/heads/${w.branch}:refs/remotes/origin/${w.branch}`)).catch(e => {
    throw new Error(`the stack's branches can't be fetched from origin, so nothing was folded: ${firstLine(e)}`)
  })
  for (const w of [ws, ...kids]) await originAhead(existsSync(w.path) ? w : { ...w, path: ws.path })
  let commits = 0
  const was = (await git(ws, ...SAFE_GIT, 'rev-parse', ws.branch)).trim()
  const tmp = join(tmpdir(), `laki-fold-${randomUUID()}`)
  await git(ws, ...SAFE_GIT, 'worktree', 'add', '--detach', '-q', tmp, was)
  const at = { ...ws, path: tmp }
  let tip: string
  try {
    // each one's own commits (past the branch below it, merges aside), a patch already folded in or on this branch left
    // out (git cherry against what's picked so far: the one below moved onto a new base, its old copies still in this
    // one's history; a fold done before)
    for (const k of kids) {
      const below = state.workspaces.find(x => x.id === k.parent)!
      for (const sha of (await git(at, ...SAFE_GIT, 'cherry', 'HEAD', k.branch, below.branch)).split('\n').flatMap(l => (l.startsWith('+ ') ? [l.slice(2).trim()] : []))) {
        await git(at, ...SAFE_GIT, 'cherry-pick', '--allow-empty', sha).catch(async e => {
          await git(at, ...SAFE_GIT, 'cherry-pick', '--abort').catch(() => {})
          throw new Error(`${k.name ?? k.id}'s commit ${sha.slice(0, 7)} conflicts with ${ws.name ?? ws.id} (${String(e.stderr || e.message).trim().split('\n')[0]}): nothing moved`)
        })
        commits++
      }
    }
    tip = (await git(at, ...SAFE_GIT, 'rev-parse', 'HEAD')).trim()
  } finally {
    await git(ws, ...SAFE_GIT, 'worktree', 'remove', '--force', tmp).catch(() => rmSync(tmp, { recursive: true, force: true }))
  }
  await git(ws, ...SAFE_GIT, 'merge', '--ff-only', '-q', tip)
  const mine = prs.get(ws.id)
  const { pushed, held, rejected } = mine?.state === 'OPEN' ? await pushChecked(ws, 'fold') : { pushed: false, held: undefined, rejected: undefined }
  // its PR open and not pushed (held, or the push failed): its branch has them here only, so the others' PRs and
  // workspaces stay as they are till it's pushed
  if (mine?.state === 'OPEN' && !pushed) {
    wsLog(ws, `fold: ${commits} commit${commits === 1 ? '' : 's'} folded in here, not pushed: the stacked workspaces and their PRs are left as they are`)
    save()
    changed()
    void scanStats(ws.id)
    return { into: ws.id, folded: [], commits, held: `not pushed${held || rejected ? `: ${held ?? rejected}` : ''}. Push it (Ship), then fold again to close the others` }
  }
  const into = mine ? `#${mine.number}` : ws.branch
  const left: string[] = [] // R109: not archived (git couldn't keep its files): there still, said
  for (const k of [...kids].reverse()) {
    const pr = prs.get(k.id)
    if (pr?.state === 'OPEN') await exec(k, 'gh', ['pr', 'close', String(pr.number), '--comment', `Folded into ${into}`], { timeout: 30000 }).catch(e => wsLog(k, `fold: its PR not closed: ${String(e.stderr || e.message).trim().split('\n')[0]}`))
    delete k.parent
    await wsArchive(k.id).catch(e => (left.push((e as Error).message), wsLog(k, `fold: not archived: ${(e as Error).message}`)))
  }
  wsLog(ws, `fold: ${commits} commit${commits === 1 ? '' : 's'} of ${kids.length} stacked workspace${kids.length === 1 ? '' : 's'} folded in${pushed ? ', pushed' : ''}`)
  save()
  changed()
  void scanStats(ws.id)
  if (mine) void scanPRs()
  return { into: ws.id, folded: list, commits, ...(pushed && { pushed: true }), ...((held || left.length > 0) && { held: [held && `not pushed: ${held}. Ship it to look and push`, ...left].filter(Boolean).join('; ') }) }
}
