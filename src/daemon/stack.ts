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
import type { Workspace } from '../shared/types.ts'
import { changed, exec, findProject, findWs, git, gitGuard, prs, rtOf, save, send, state, tabsOf, tracked, wsLog } from './core.ts'
import { scanStats } from './files.ts'
import { scanPRs } from './pr.ts'

type NewOn = { on?: unknown; project?: unknown; base?: unknown }
// wsNew's: on, a workspace whose branch it starts from
export async function stackNew<T extends NewOn>(p: T, make: (q: T) => Promise<Workspace>) {
  if (p.on === undefined || p.on === '') return make(p)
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

// Move onto <base>: the parent's commits off this branch (or the base merged in), its base and its PR's base that one.
// was (stackMove's): the parent's tip before this call moved it: its old commits off, onto the parent's branch as it is
// now; parent and base stay, its PR's base stackBase's
export async function wsRestack(o: { ws: string; from?: { tab?: string } }, was?: string) {
  const ws = findWs(o.ws)
  const parent = parentOf(ws)
  const follow = was !== undefined && !!parent
  if (!follow && (!ws.parent || !ws.parentMerged)) throw new Error(`${ws.name ?? ws.id} isn't on top of a merged workspace`)
  gitGuard(ws, 'moved') // a planted rebase todo: before its git runs
  const busy = tabsOf(ws.id).find(t => t.kind === 'agent' && t.id !== o.from?.tab && rtOf(t.id).status === 'running')
  if (busy) throw new Error(`${busy.name} is at work in ${ws.name ?? ws.id}: move it once its turn ends (or stop it first)`)
  const onto = follow ? parent!.branch : ontoOf(ws)
  const has = (r: string) => git(ws, 'rev-parse', '--verify', '-q', `${r}^{commit}`).then(s => s.trim(), () => '')
  // the parent's last commit this branch has: where its branch and this one part, else the tip it was cut at
  const tip = follow ? was : (parent && (await has(parent.branch)) ? (await git(ws, 'merge-base', 'HEAD', parent.branch).catch(() => '')).trim() : '') || ws.parentTip || ''
  const merges = (state.projects.find(p => p.id === ws.project)?.config?.mergeMethod ?? 'squash') === 'merge'
  // the base as origin has it now (the parent's PR merged there, not in a local branch nobody fetched): fetched, and
  // origin's when the local one is behind it (core's synced rule); offline or no origin: the local one as it is. A
  // followed parent's branch: the local one, just moved
  const remote = onto.startsWith('origin/') ? onto : `origin/${onto}`
  if (!follow) await git(ws, 'fetch', '--quiet', 'origin', remote.slice('origin/'.length)).catch(() => {})
  const target = !follow && onto !== remote && (await has(remote)) && (await git(ws, 'merge-base', '--is-ancestor', onto, remote).then(() => true, () => false)) ? remote : onto
  if (!merges && !tip) throw new Error(`where ${ws.name ?? ws.id} left ${parent?.name ?? 'its parent'} isn't known: rebase it yourself (git rebase --onto ${onto} <its parent's last commit>)`)
  const stop = async (how: string, e: unknown) => {
    await git(ws, how, '--abort').catch(() => {})
    const why = String((e as { stderr?: string }).stderr || (e as Error).message).trim().split('\n')[0]
    const agent = tabsOf(ws.id).find(t => t.kind === 'agent' && tracked(t))
    if (!agent) throw new Error(`moving onto ${onto} conflicts (put back as it was): ${why}`)
    const cmd = merges ? `git merge ${target}` : `git rebase --onto ${target} ${tip}`
    send({ target: agent.id, whenIdle: true, text: follow ? `This branch is on top of ${onto}, which was just moved onto ${parent!.base}. Move it onto ${onto} as it is now (${cmd}), resolve the conflicts keeping what both sides mean, run the tests, then say what you changed. Don't push.` : `This branch was on top of ${parent?.branch ?? 'another branch'}, whose PR is merged into ${onto} now. Move it onto ${onto} (${cmd}), resolve the conflicts keeping what both sides mean, run the tests, then say what you changed. Don't push.` })
    wsLog(ws, `restack: conflicts, over to ${agent.name}: ${why}`)
    return { toAgent: agent.id }
  }
  const handed = merges ? await git(ws, 'merge', '--no-edit', target).then(() => undefined, e => stop('merge', e)) : await git(ws, 'rebase', '--onto', target, tip).then(() => undefined, e => stop('rebase', e))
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
  if (pr?.state === 'OPEN') {
    const base = ((follow && stackBase(ws)) || onto).replace(/^origin\//, '')
    await git(ws, 'push', '--force-with-lease', 'origin', `HEAD:${ws.branch}`).then(() => (pushed = true), e => wsLog(ws, `restack: not pushed: ${String(e.stderr || e.message).trim().split('\n')[0]}`))
    await exec(ws, 'gh', ['pr', 'edit', String(pr.number), '--base', base], { timeout: 30000 }).catch(e => wsLog(ws, `restack: its PR's base not changed: ${String(e.stderr || e.message).trim().split('\n')[0]}`))
    void scanPRs()
  }
  wsLog(ws, `restack: ${merges ? 'merged' : 'rebased'} onto ${target}${pushed ? ', pushed' : ''}`)
  save()
  changed()
  void scanStats()
  return { base: onto, ...(pushed ? { pushed: true } : {}) }
}

// Move stack (n): this workspace and the ones stacked on it, breadth-first (children by parent): each whose parent's PR
// merged, or whose parent this call just moved (its old tip, taken before that parent moved), restacked in turn
// (wsRestack). The first conflict (to that level's agent, as one restack does) or refusal stops it, the ones above left
// as they are: what moved, and where and why it stopped. The user's click, never by itself
export async function stackMove(o: { ws: string; from?: { tab?: string } }) {
  const start = findWs(o.ws)
  const moved: { ws: string; base: string; pushed?: boolean }[] = []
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
