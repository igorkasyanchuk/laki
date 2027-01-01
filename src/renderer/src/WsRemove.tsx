// a workspace's Delete, Close and Archive, each asked first with what goes and what stays (rmFacts: its git counts,
// wsPeek), its row busy while it goes (busyWith); an extension's gates on a ship, a merge or an archive (gated); Stop
// all agents; Update (the base merged in) and its menu. Computed inline in App's render (r: App's values this render)

import { ARCHIVE_FAILED, type DetachedKept, TRASH_FAILED, WS_TRASH_DAYS, type Gate, type GateHeld, type View, type WorkspaceView } from '../../shared/types'
import { hasCap } from '../../shared/caps'
import type { Dispatch, SetStateAction } from 'react'
import { api, bridge } from './api'
import { type AppBase, wsName } from './appCtx'
import { ago, prState } from './Info'
import { bulkRisk, detachedSaid, forgeName, leftSaid, prNo, rmVerdict, shortPath } from './text'
import { chooseRows, ask, askText, choose, type Fact, type MenuItem, type Verdict } from './ui'
import { wsRiskRow } from './wsRow'

export type WsRemoveIn = Pick<AppBase, 'call' | 'closePage' | 'done' | 'isTerm' | 'restore' | 'setDialog' | 'toast'> & {
  setChecking: Dispatch<SetStateAction<string | undefined>>
  setGoing: Dispatch<SetStateAction<Record<string, string>>>
  view: View | null
  viewNow: () => View | null // the view as it is now (App's viewRef): after a question, not this render's
}

export function wsRemoveOf(r: WsRemoveIn) {
  const { call, closePage, done, isTerm, restore, setChecking, setDialog, setGoing, toast, view, viewNow } = r
  // U8: Stop all agents (⌘K, the File menu, a key of yours): the turns under way named, asked once, then each gets Esc
  const stopAllAsk = async () => {
    const v = viewNow()
    const at = v?.tabs.filter(t => t.kind === 'agent' && t.status === 'running') ?? []
    if (!at.length) return toast('No agent is at work')
    const names = at.map(t => `${v!.workspaces.find(w => w.id === t.workspace)?.name ?? t.workspace} · ${t.name}`)
    if (!(await ask(`Stop ${at.length === 1 ? 'the agent' : `all ${at.length} agents`} at work?`, { text: `${names.slice(0, 8).join(', ')}${names.length > 8 ? ` and ${names.length - 8} more` : ''}. Each gets its interrupt key (Esc): nothing is closed, its chat stays. What's queued for one waits for its Resume queue.`, ok: 'Stop all', danger: true }))) return
    const r = await call<{ stopped: string[] }>('stopAll', {}).catch(() => undefined) // call's toast said why
    if (r) toast(`Stopped ${r.stopped.length} of ${at.length}`)
  }
  // F89: its lock file came with it: what's installed is older than the branch; its setup script, on a click
  const updated = (w: WorkspaceView, did: string, lock?: string[], undo?: () => void /* F176 */) => {
    if (!lock) return toast(did, undo)
    const text = `${did}. ${lock.slice(0, 3).join(', ')} changed: the installed packages are older than the branch`
    if (w.kind !== 'worktree' || w.host || !viewNow()?.projects.find(p => p.id === w.project)?.hasSetup) return toast(text, undo)
    toast(text, () => void call('run', { ws: w.id, script: 'setup' }).then(() => toast('Its setup script runs'), () => {}), 'Run setup', undefined, undefined, 30_000, [undo ? { label: 'Undo', run: undo } : { label: 'Not now', run: () => {} }])
  }
  // F8: the base merged in (clean), or its agent asked to (conflicts): the status bar's ↓n and the Ship sheet's Update
  const updateWs = (w: WorkspaceView) => call<{ merged?: boolean; told?: boolean; lock?: string[]; rebuilt?: string[] }>('wsUpdate', { ws: w.id }).then(r => (r.merged ? updated(w, `Merged ${w.base} in${r.rebuilt ? `, ${r.rebuilt.slice(0, 3).join(', ')} made again` : ''}`, r.lock, r.rebuilt && (() => void call('wsUpdate', { ws: w.id, how: 'undo' }).then(() => toast('Undone: the branch is as it was before the merge'), () => {}))) : toast('Its agent merges it in and resolves the conflicts'), r))
  // the status bar's ↓n: updateWs, or a rebase, which asks first when the branch is pushed (a force push would follow, yours to do)
  const behindMenu = (w: WorkspaceView): MenuItem[] => [
    { head: `${w.stat?.behind} behind ${w.base}` },
    { label: w.stat?.clean !== false ? `Update: merge ${w.base} in` : `Update: ask the agent to merge ${w.base} in (conflicts)`, icon: 'gitCompare', run: () => void updateWs(w).catch(() => {}) },
    {
      label: `Rebase onto ${w.base}…`,
      icon: 'fork',
      run: async () => {
        if (w.pr && !(await ask(`Rebase ${w.branch}?`, { text: `It has a PR (#${w.pr.number}): after a rebase the branch needs a force push, which Laki never does for you.`, ok: 'Rebase' }))) return
        await call<{ lock?: string[] }>('wsUpdate', { ws: w.id, how: 'rebase' }).then(r => updated(w, `Rebased onto ${w.base}`, r.lock)).catch(() => {})
      },
    },
    ...(hasCap(viewNow(), 'ws.overview') ? [{ label: 'Every branch behind…', icon: 'gitCompare' as const, run: () => setDialog('branches') }] : []),
  ]
  const busyWith = async <T,>(ids: string[], what: string, f: () => Promise<T>) => {
    setGoing(g => ({ ...g, ...Object.fromEntries(ids.map(id => [id, what])) }))
    try {
      return await f()
    } finally {
      setGoing(g => Object.fromEntries(Object.entries(g).filter(([id]) => !ids.includes(id))))
    }
  }
  // what Delete takes with it, said first, a line each: where it is, uncommitted files, commits not pushed, its PR, agents
  // at work, servers, the storage folder's files; the daemon's git counts (wsPeek) are waited for 1.5 s at most
  type Peek = { dirty?: number; ahead?: number; unpushed?: number; subs?: string[]; ignored?: string[]; files?: string[]; op?: string; unseen?: boolean; kept?: boolean }
  // and what git status doesn't count (the daemon's `unsaved`): uncommitted or unpushed work inside a submodule, ignored files your
  // checkout hasn't got the same. Archive's second question (wsArchive's { dirty }) lists them too
  const few = (a: string[]) => `${a.slice(0, 3).join(', ')}${a.length > 3 ? ` and ${a.length - 3} more` : ''}`
  // trashed: Keep deleted workspaces is on for it, which keeps the worktree's files, never a submodule's own changes
  const peekFacts = (pk: Peek, kept = false, trashed = false): Fact[] => [
    ...(pk.subs ? [{ label: 'Submodules', icon: 'gitBranch', tone: kept ? 'warn' : 'bad', value: `${few(pk.subs)}: uncommitted or unpushed work, ${kept ? 'kept in the stopped codespace' : trashed ? "lost: Deleted workspaces doesn't keep a submodule's changes" : 'lost'}` } as Fact] : []),
    ...(pk.ignored ? [{ label: 'Ignored files', icon: 'files', tone: kept ? 'warn' : 'bad', value: `${few(pk.ignored)}: not in your checkout, ${kept ? 'kept in the stopped codespace' : 'lost'}` } as Fact] : []),
  ]
  const peekWs = async (w: WorkspaceView): Promise<Peek> => (hasCap(view, 'ws.peek') ? await Promise.race([api.call<Peek>('wsPeek', { id: w.id }).catch(() => ({ unseen: true })), new Promise<Peek>(r => setTimeout(() => r({ unseen: true }), 1500))]) : {})
  // archive: the same, but the storage folder stays (archive keeps it), and a codespace is stopped, its files kept.
  // Each line's icon is tinted by what it means for you (green: nothing lost, amber: mind it, red: lost), the PR's state
  // is a pill, and the verdict over them sums it up: Safe to delete (merged, or nothing of its own), else what to check
  const rmFacts = async (w: WorkspaceView, archive = false, pk?: Peek): Promise<{ facts: Fact[]; verdict?: Verdict }> => {
    pk ??= await peekWs(w)
    const cs = w.codespace !== undefined
    const stops = archive && cs // what's in it stays
    const n = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`
    const tabs = view?.tabs.filter(t => t.workspace === w.id && t.status !== 'exited') ?? []
    const busy = tabs.filter(t => t.kind === 'agent' && (t.status === 'running' || t.status === 'waiting'))
    const pr = w.pr
    const merged = pr?.state === 'MERGED'
    const open = !!pr && !merged && pr.state !== 'CLOSED'
    const keptArts = archive || view?.settings?.keepStorage !== false // C5: kept, unless Also delete its artifacts (below)
    // a local worktree's uncommitted files and unpushed commits: kept that many days to undo (wsTrash.ts); a host's or a codespace's go
    const trash = !archive && w.kind === 'worktree' && hasCap(view, 'ws.trash') ? (view?.settings?.wsTrashDays ?? WS_TRASH_DAYS) : 0
    const away = !!w.host || cs
    const facts: Fact[] = [{ label: 'Project', icon: 'folder', value: view?.projects.find(p => p.id === w.project)?.name ?? '' }]
    if (w.kind === 'worktree') facts.push({ label: 'Branch', icon: 'gitBranch', value: `${w.branch} → ${w.base} (${cs && !stops ? 'only what was pushed stays' : 'stays'})` })
    facts.push(cs ? { label: 'Codespace', icon: 'cloud', value: `${w.codespace || '(being made)'}: ${stops ? 'stopped, its files kept' : 'deleted on GitHub'}` } : { label: 'Folder', icon: 'folderOpen', value: `${w.host ? `${w.host}:` : ''}${shortPath(w.path)}${w.kind === 'worktree' ? ' (removed)' : ' (stays)'}` })
    const kept = trash && !away ? `kept ${trash} days: Undo, or Settings › Resources › Deleted workspaces` : ''
    if (pk.dirty !== undefined) facts.push({ label: 'Changes', icon: 'changes', tone: pk.dirty ? (stops || kept ? 'warn' : 'bad') : 'ok', value: pk.dirty ? `${n(pk.dirty, 'uncommitted file')}${pk.files?.length ? ` (${few(pk.files)})` : ''}: ${stops ? 'kept in the stopped codespace' : kept || 'lost'}` : 'none uncommitted' })
    if (trash && away && (pk.dirty || pk.unpushed || pk.unseen || pk.kept)) facts.push({ label: 'Not kept', icon: 'trash', tone: 'warn', value: `${w.host ? `on ${w.host}` : 'in a codespace'}: nothing goes to Deleted workspaces, there's no Undo` })
    facts.push(...peekFacts(pk, stops, !!kept))
    if (pk.op) facts.push({ label: 'Paused', icon: 'gitMerge', tone: 'bad', value: `a ${pk.op}: ${archive ? 'continue or abort it first' : "lost, Undo doesn't bring it back"}` })
    if (pk.ahead) facts.push({ label: 'Commits', icon: 'gitCommit', tone: pk.unpushed ? 'warn' : 'ok', value: `${n(pk.ahead, 'commit')} not in ${w.base}${pk.unpushed ? `, ${pk.unpushed} not pushed` : ', all pushed'} (on the branch)` })
    if (pr) facts.push({ label: pr.forge === 'gitlab' ? 'MR' : 'PR', icon: merged ? 'gitMerge' : 'pr', pr: prState(pr), chip: merged ? 'Merged' : pr.draft && open ? 'Draft' : open ? 'Open' : 'Closed', value: `${prNo(pr)}${pr.title ? ` · ${pr.title}` : ''} (stays on ${forgeName(pr)})` })
    if (pr?.author) facts.push({ label: 'Author', icon: 'user', value: `${pr.author}${pr.mine ? ' (you)' : ''}` })
    facts.push({ label: 'Tabs', icon: 'terminal', tone: busy.length ? 'warn' : undefined, value: tabs.length ? `${n(tabs.length, 'tab')}${busy.length ? `, ${busy.length} agent${busy.length === 1 ? '' : 's'} at work: stopped` : ''}` : 'none' })
    if (w.ports.length) facts.push({ label: 'Servers', icon: 'server', value: `${w.ports.map(p => `:${p}`).join(', ')}: stopped` })
    if (w.artifacts) facts.push({ label: 'Artifacts', icon: 'files', tone: keptArts ? undefined : 'warn', value: `${n(w.artifacts, 'file')}${archive ? ' (kept)' : keptArts ? ' (kept in Artifacts of deleted workspaces, unless you tick below)' : ': deleted'}` })
    // stacked (daemon/stack.ts): what's on top of it keeps its branch as base; asked about here, before it goes
    const kids = view?.workspaces.filter(x => x.parent === w.id && !x.archived) ?? []
    if (kids.length) facts.push({ label: 'On top of it', icon: 'gitBranch', tone: 'warn', value: `${kids.map(wsName).join(', ')}: ${kids.length === 1 ? 'its' : 'their'} base stays ${w.branch} (keep the branch for them)` })
    facts.push({ label: 'Created', icon: 'clock', value: ago(w.created) })
    const verdict = rmVerdict({ archive, kept: (archive || !!kept) && !w.host && w.codespace === undefined, trash: kept ? trash : undefined, kids: kids.length, cs: stops, worktree: w.kind === 'worktree', dirty: pk.dirty, subs: pk.subs?.length, ignored: pk.ignored?.length, op: pk.op, unseen: pk.unseen, saved: pk.kept, ahead: pk.ahead, unpushed: pk.unpushed, lost: !stops, pr, busy: busy.length, queued: tabs.reduce((n, t) => n + (t.queueMine?.length ?? 0), 0), artifacts: w.artifacts ?? 0, keptArts })
    return { facts, verdict }
  }
  // U29: one of several in the sidebar's bulk Delete or Archive: rmFacts' inputs as a row (wsRow.ts) and its RmState
  const rmRow = async (w: WorkspaceView, archive: boolean, pk?: Peek) => {
    pk ??= await peekWs(w)
    const v = view ?? { tabs: [], workspaces: [], projects: [], settings: undefined, caps: undefined, api: undefined }
    return wsRiskRow(w, v as Pick<View, 'tabs' | 'workspaces' | 'projects' | 'settings' | 'caps' | 'api'>, archive, { dirty: pk.dirty, ahead: pk.ahead, unpushed: pk.unpushed, subs: pk.subs?.length, ignored: pk.ignored?.length, op: pk.op, unseen: pk.unseen, kept: pk.kept })
  }
  // C51: refused for another git worktree in its folder: the same words, with the way to it
  const inside = (e: Error) => ((at => at && bridge?.reveal && toast(e.message, () => void bridge!.reveal!(at), 'Show in Finder'))(/another git worktree inside it \((.+?)(?:, branch |\):)/.exec(e?.message ?? '')?.[1]), undefined)
  const rmWs = async (w: WorkspaceView) => {
    // C5: its artifacts are kept (Settings › Resources › Artifacts of deleted workspaces) unless this is ticked
    const drop = w.artifacts && view?.settings?.keepStorage !== false ? { label: `Also delete its ${w.artifacts === 1 ? 'artifact' : `${w.artifacts} artifacts`}`, on: false } : undefined
    const { facts, verdict } = await rmFacts(w)
    if ((await choose(`Delete ${wsName(w)}?`, `Its tabs stop${w.kind === 'worktree' ? ', the worktree is removed (the branch stays)' : ''}.`, [{ label: 'Cancel' }, { label: 'Delete', primary: true, danger: true }], drop, undefined, facts, verdict)) !== 1) return
    const rm = (allowLose?: true) => busyWith([w.id], 'deleting', () => call<{ trashed?: boolean; detached?: DetachedKept; left?: string } | null>('wsRm', { id: w.id, ...(drop?.on && { dropArtifacts: true }), ...(allowLose && { allowLose }) }).then(x => x ?? {}, (e: Error) => (inside(e), e?.message?.includes(TRASH_FAILED) ? ('trash' as const) : undefined)))
    let r = await rm()
    // git couldn't keep its work in the trash (wsTrash.ts): nothing was deleted; gone for good only on a second yes
    if (r === 'trash') r = (await ask(`Delete ${wsName(w)} without the trash?`, { text: "Its uncommitted files and unpushed commits couldn't be kept (the toast says why): deleted now, they're gone for good.", ok: 'Delete anyway', danger: true })) ? await rm(true) : undefined
    if (!r || r === 'trash') return // the toast says why
    // kept in the trash (wsTrash.ts): Undo makes it again, its files and commits back
    done(`Deleted ${wsName(w)}${w.kind === 'worktree' && w.branch ? `: its branch ${w.branch} stays` : ''}${detachedSaid([r.detached])}${leftSaid([r.left], r.trashed ? 'its files are in Deleted workspaces' : 'nothing of its own was in it')}`, r.trashed ? () => call('wsTrashRestore', { id: w.id }).then(() => done(`${wsName(w)} is back`)) : undefined)
  }
  // U29: several archived or deleted at once: a row each (WsRemove's rmRow: its peek, 1.5 s at most, all at once),
  // ticked, what they come to over them (bulkRisk) with Untick risky ones; Delete's Archive instead archives the ticked
  const several = (ws_: WorkspaceView[]) => (ws_.length === 1 ? wsName(ws_[0]) : `${ws_.length} workspaces`)
  const riskRows = async (ws_: WorkspaceView[], archive: boolean) => (rs => ({ rows: rs.map(r => r.row), risk: bulkRisk(rs.map(r => r.state), archive) }))(await Promise.all(ws_.map(w => rmRow(w, archive))))
  // several deleted at once (the bar's trash, or Delete with them picked): their artifacts kept (C5, as one's own
  // delete), unless the box is ticked; kept in Deleted workspaces, Undo brings them back (wsTrashRestore); one git
  // couldn't keep there (TRASH_FAILED) is asked about once more, as rmWs does, and goes only on that Yes
  // archive: what Archive instead does with the worktrees (none offered without it, nor for archived ones); went: once you said Delete
  const rmSome = async (ws_: WorkspaceView[], o: { archive?: (ws_: WorkspaceView[]) => unknown; went?: () => void } = {}) => {
    if (!ws_.length) return
    const arts = ws_.reduce((n, w) => n + (w.artifacts ?? 0), 0)
    const one = ws_.length === 1
    const drop = arts && view?.settings?.keepStorage !== false ? { label: `Also delete ${one ? 'its' : 'their'} ${arts === 1 ? 'artifact' : `${arts} artifacts`}`, on: false } : undefined
    const wts = !!o.archive && ws_.some(w => w.kind === 'worktree') // Archive instead: worktrees only
    const { rows, risk } = await riskRows(ws_, false)
    const { i, ids } = await chooseRows(`Delete ${several(ws_)}?`, { text: `${one ? 'Its' : 'Their'} tabs stop and the worktrees are removed (the branches stay).${drop ? ` ${one ? 'Its' : 'Their'} artifacts are kept unless you tick below.` : ''}`, verdict: risk, rows, risky: risk.risky.map(k => ws_[k].id), check: drop, buttons: [{ label: 'Cancel' }, ...(wts ? [{ label: 'Archive instead' }] : []), { label: 'Delete {n}', primary: true, danger: true }] })
    const go = ws_.filter(w => ids.includes(w.id))
    const plain = go.filter(w => w.kind !== 'worktree') // only a worktree archives: the rest left as they are, and said
    if (wts && i === 1) return (plain.length && toast(`${plain.map(wsName).join(', ')} not archived: only a worktree workspace can be`), o.archive!(go.filter(w => w.kind === 'worktree')))
    if (i !== (wts ? 2 : 1) || !go.length) return
    o.went?.()
    const rm = (w: WorkspaceView, allowLose?: true) => call<{ trashed?: boolean; detached?: DetachedKept; left?: string } | null>('wsRm', { id: w.id, ...(drop?.on && { dropArtifacts: true }), ...(allowLose && { allowLose }) }).then(x => x ?? {}, (e: Error) => (e?.message?.includes(TRASH_FAILED) ? ('trash' as const) : undefined))
    const res = await busyWith(go.map(w => w.id), 'deleting', () => Promise.all(go.map(w => rm(w))))
    const failed = go.filter((_, k) => res[k] === 'trash') // nothing of them deleted yet
    if (failed.length && (await ask(`Delete ${several(failed)} without the trash?`, { text: `${failed.map(wsName).join(', ')} couldn't be kept in Deleted workspaces (the toast says why): deleted now, their uncommitted files and unpushed commits are gone for good.`, ok: 'Delete anyway', danger: true }))) {
      const again = await busyWith(failed.map(w => w.id), 'deleting', () => Promise.all(failed.map(w => rm(w, true))))
      failed.forEach((w, k) => (res[go.indexOf(w)] = again[k]))
    }
    const gone = go.filter((_, k) => res[k] && res[k] !== 'trash') // each failure said by call's toast
    if (!gone.length) return
    const trashed = gone.filter(w => (res[go.indexOf(w)] as { trashed?: boolean }).trashed)
    const k = gone.length
    const wt = gone.some(w => w.kind === 'worktree')
    const undo = () => Promise.allSettled(trashed.map(w => call('wsTrashRestore', { id: w.id }).then(() => w))).then(b => {
      const back = b.flatMap(x => (x.status === 'fulfilled' ? [x.value] : []))
      if (back.length) done(`${several(back)} ${back.length === 1 ? 'is' : 'are'} back`)
      else throw (b[0] as PromiseRejectedResult).reason // none: not undone, it may be tried again
    })
    done(`Deleted ${several(gone)}${drop?.on ? ` and ${k === 1 ? 'its' : 'their'} artifacts` : ''}${wt ? `: ${k === 1 ? 'its branch stays' : 'their branches stay'}` : ''}${detachedSaid(gone.map(w => (res[go.indexOf(w)] as { detached?: DetachedKept }).detached))}${leftSaid(gone.map(w => (res[go.indexOf(w)] as { left?: string }).left), 'files of their own are in Deleted workspaces')}`, trashed.length ? undo : undefined)
  }
  // a terminal closes as a tab does: asked only while something runs in it (an agent, a command, a server) or it keeps artifacts
  const closeTerm = async (w: WorkspaceView) => {
    const busy = w.ports.length > 0 || (!!w.artifacts && view?.settings?.keepStorage === false) || (view?.tabs ?? []).some(t => t.workspace === w.id && t.status !== 'exited' && (t.kind === 'agent' || t.status === 'running' || !!t.runs))
    if (busy && !(await ask(`Close ${wsName(w)}?`, { text: 'What runs in it stops.', ...(await rmFacts(w)), ok: 'Close', danger: true }))) return
    if (!(await busyWith([w.id], 'closing', () => call('wsRm', { id: w.id }).then(() => true, () => false)))) return
    done(`Closed ${wsName(w)}`)
  }
  const rmItem = (w: WorkspaceView): MenuItem => (isTerm(w) ? { label: 'Close terminal', icon: 'x', key: 'x', danger: true, tip: 'Ends its shells and removes it', run: () => closeTerm(w) } : w.browser !== undefined ? { label: 'Delete browser, keep session', icon: 'trash', key: 'd', danger: true, tip: 'Its row goes. Its address and your sign-ins stay: open it again from + › Browser', run: () => closePage(w) } : { label: 'Delete workspace', icon: 'trash', key: 'd', danger: true, tip: w.kind === 'worktree' ? 'Removes it and its worktree; its branch stays' : 'Removes it from Laki; its folder stays', run: () => rmWs(w) })
  // an extension's gates on a ship, a merge or an archive: Checking… on its button while they run (checking: the step and
  // workspace; an archive's row says it, busyWith); a hold says what held it, each by its icon, then Do it anyway (asked
  // first) or the agent's fix, shown to change first. f(force) makes the call; undefined: failed (the toast says), or not done
  const gatesOn = (step: Gate, w?: WorkspaceView) => (view?.widgets ?? []).some(x => x.on && x.gates?.includes(step) && (!x.project || x.project === w?.project)) // a repo's: its project's only
  const gated = async <T,>(w: WorkspaceView, step: Gate, f: (force?: boolean) => Promise<T>): Promise<T | undefined> => {
    const key = `${step}:${w.id}`
    const on = gatesOn(step, w)
    if (on) setChecking(key)
    const r = await f().finally(() => on && setChecking(c => (c === key ? undefined : c)))
    const held = (r as { held?: GateHeld[] } | null | undefined)?.held
    if (!held) return r
    if (held.some(h => h.stopped)) return // F127: you cancelled the check: not done, nothing more to ask
    const fix = held.flatMap(h => (h.fix ? [h.fix] : [])).join('\n\n')
    const agent = !!fix && (view?.tabs ?? []).some(t => t.workspace === w.id && t.kind === 'agent' && t.status !== 'exited')
    const words = { ship: 'shipped', merge: 'merged', archive: 'archived', tool: 'run' }[step]
    const n = await choose(`Not ${words}`, undefined, [{ label: 'Cancel' }, ...(agent ? [{ label: 'Ask the agent to fix it', primary: true }] : []), { label: 'Do it anyway', danger: true }], undefined, undefined, held.map(h => ({ icon: h.icon, label: h.name, value: h.why })))
    if (agent && n === 1) {
      const text = await askText('Ask the agent to fix it', { text: `To ${wsName(w)}'s agent, once it's free. Change it as you like.`, value: fix, multi: true, ok: 'Send' })
      return void (text?.trim() && call('send', { target: w.id, text, whenIdle: true, steer: true }).then(() => toast('Sent to the agent'), () => {}))
    }
    if (n !== (agent ? 2 : 1)) return
    if (!(await ask(`${{ ship: 'Ship', merge: 'Merge', archive: 'Archive', tool: 'Run' }[step]} ${wsName(w)} anyway?`, { text: `Past what ${held.map(h => h.name).join(', ')} said.`, ok: 'Do it anyway', danger: true }))) return
    return f(true)
  }
  // R109: git couldn't keep these ones' uncommitted files, so nothing was archived: only on this second yes, without them
  const lost = (e: Error) => (inside(e), e?.message?.includes(ARCHIVE_FAILED) ? ('lost' as const) : undefined)
  const loseAsk = (ws_: WorkspaceView[]) =>
    ws_.length === 1
      ? ask(`Archive ${wsName(ws_[0])} without its uncommitted files?`, { text: "They couldn't be kept for Restore (the toast says why): archived now, they're lost for good. The branch stays.", ok: 'Archive anyway', danger: true })
      : ask(`Archive ${ws_.length} workspaces without their uncommitted files?`, { text: `${ws_.map(wsName).join(', ')}: their files couldn't be kept for Restore (the toast says why). Archived now, they're lost for good; the branches stay.`, ok: 'Archive anyway', danger: true })
  // archive: asked first, with what goes (its uncommitted changes, with the worktree) and what stays; Undo brings it
  // back. One that changed since it was asked is asked again. asked: the caller asked already (several at once)
  const archive = async (w: WorkspaceView, asked = false) => {
    const old = !hasCap(view, 'archive.dirty') // its daemon archives whatever is there
    const pk: Peek = asked ? {} : await peekWs(w)
    const cs = w.codespace !== undefined // its codespace stops, its files stay
    const scratch = view?.projects.find(p => p.id === w.project)?.kind === 'scratch' // No project's: its folder stays
    const gone = w.broken?.kind === 'gone' // R135: its folder isn't there: nothing to look at, nothing kept
    const loses = !scratch && !!(gone || pk.dirty || pk.subs || pk.ignored)
    if (!asked && !(await ask(`Archive ${wsName(w)}?`, { text: scratch ? 'Its tabs stop; its folder stays as it is. Restore it from the No project menu.' : cs ? "Its tabs stop and its codespace stops; its files stay until GitHub deletes a stopped codespace (after 30 days by default). Restore it from the project's menu." : gone ? "Its tabs stop. Its folder isn't there now, so uncommitted files in it can't be kept for Restore; the branch stays." : `Its tabs stop and the worktree is removed${loses ? ', with what is only in it' : ''}; the branch stays. Restore it from the project's menu.`, ...(await rmFacts(w, true, pk)), ok: 'Archive', danger: loses && !cs }))) return
    let forced = false
    type Got = (Peek & { held?: GateHeld[]; detached?: DetachedKept; left?: string }) | null | undefined
    const send = (ifClean: boolean, allowLose?: true) => busyWith([w.id], gatesOn('archive', w) && !forced ? 'checking' : 'archiving', () => call<Got>('wsArchive', { id: w.id, ifClean, force: forced, ...(allowLose && { allowLose }) }).catch(lost))
    const go = (ifClean: boolean) => async (force?: boolean): Promise<Got> => {
      forced ||= !!force
      let x = await send(ifClean)
      if (x === 'lost') x = (await loseAsk([w])) ? await send(false, true) : undefined
      return x === 'lost' ? undefined : x
    }
    let r: Got = old && asked ? { dirty: -1 } : await gated(w, 'archive', go(!old && !loses)) // what it was asked about goes
    if (r === undefined) return // the toast says why, or it wasn't done
    if (r?.dirty) {
      const k = r.dirty - (r.subs?.length ?? 0) - (r.ignored?.length ?? 0) // wsArchive's count is all of them
      const lost = k > 0 ? `${k} uncommitted ${k === 1 ? 'change goes' : 'changes go'} with the worktree` : r.dirty > 0 ? 'what is only in the worktree goes with it' : 'the worktree is removed'
      if (!(await ask(`Archive ${wsName(w)}?`, { text: `Its tabs stop and ${lost} (the branch stays).`, facts: peekFacts(r), ok: 'Archive', danger: true }))) return
      if ((r = await gated(w, 'archive', go(false))) === undefined) return
    }
    done(`Archived ${wsName(w)}${detachedSaid([r?.detached])}${leftSaid([r?.left], 'Restore brings its files back once it is gone')}`, () => restore(w.id))
  }
  return { archive, archiveLost: lost, behindMenu, busyWith, closeTerm, gated, gatesOn, loseAsk, peekFacts, peekWs, rmFacts, rmItem, rmRow, rmSome, rmWs, riskRows, several, stopAllAsk, updateWs }
}
