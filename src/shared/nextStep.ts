// One next step (git: its project's a repo; merge: the project lets the app merge):
// the single thing a workspace needs from you now, from its tabs, its Done check and its PR:
// the toolbar's button (⌘G) and a chip on its sidebar row. busy: nothing for you yet (an agent works, CI runs), the
// button says so and the row shows no chip. The palette's *For <workspace>* lists every one that applies; this picks one.
import { askPress, botRows } from './botRows.ts'
import { BOT_TO, FLOW_ASKS } from './island.ts'
import { planNow } from './todos.ts'
import { type GitOp, type PopupView, RERUN_STALE, type TabView, type View, veiled, type WorkspaceView } from './types.ts'
import type { FlowView } from './workflow.ts'

export type StepId = 'continue' | 'signin' | 'setup' | 'answer' | 'plan' | 'check' | 'restack' | 'opResolve' | 'opContinue' | 'conflict' | 'ci' | 'review' | 'again' | 'merge' | 'archive' | 'look' | 'ship' | 'working' | 'wait'
export type Step = { id: StepId; label: string; tip?: string; tab?: string; busy?: boolean; tone?: 'ask' | 'bad' | 'go'; stack?: number } // stack: Move stack's n

// the live workspaces stacked on this one, at any depth (by parent): Move stack (n)'s n, it included
export const stackAbove = (w: WorkspaceView, all: WorkspaceView[]): number => {
  const ids = new Set([w.id])
  for (let more = true; more; ) {
    more = false
    for (const x of all) if (x.parent && !x.archived && ids.has(x.parent) && !ids.has(x.id)) (ids.add(x.id), (more = true))
  }
  return ids.size - 1
}

// a paused rebase, merge, cherry-pick or revert (the view's gitOp) in words: Rebasing feature/x; and its conflicts
const OP_WORDS: Record<GitOp['kind'], string> = { rebase: 'Rebasing', merge: 'Merging', 'cherry-pick': 'Cherry-picking', revert: 'Reverting' }
export const opWords = (op: GitOp) => `${OP_WORDS[op.kind]}${op.branch ? ` ${op.branch}` : ''}`
export const opLeft = (op: GitOp) => (n => (n ? `${n}${n >= 50 ? '+' : ''} conflicted file${n === 1 ? '' : 's'}` : 'no conflicts left'))(op.conflicts.length)

// U121: its agent is signed out: stopped until you sign in, not finished (the view keeps `failed` off it: core.ts). An MCP
// server's sign-in (mcpAuth) isn't: the agent works on without its tools, and the tab's band says so
export const signedOutNow = (t: Pick<TabView, 'signedOut'>) => !!t.signedOut && t.signedOut.step !== 'in'

// above: how many are stacked on it (stackAbove): its Move onto moves them too (Move stack)
export function nextStep(w: WorkspaceView, tabs: TabView[], o: { merge?: boolean; git?: boolean; above?: number } = {}): Step | undefined {
  if (w.archived) return
  const mine = tabs.filter(t => t.workspace === w.id)
  const waits = mine.find(t => t.status === 'waiting')
  if (waits?.planAsk) return { id: 'plan', label: 'Approve the plan', tip: `${waits.name} asks you to approve its plan, or change it`, tab: waits.id, tone: 'ask' }
  if (waits) return { id: 'answer', label: `Answer ${waits.name}`, tip: waits.ask?.question || waits.ask?.options.map(x => x.label).join(' / ') || 'It waits for you', tab: waits.id, tone: 'ask' }
  const held = mine.find(t => t.riskHeld) // U50: Risk Hold's: its queue and what goes on from it wait for you
  if (held?.riskHeld) return { id: 'answer', label: `Keep or undo ${held.name}'s turn`, tip: `Held by Risk Hold: it adds ${held.riskHeld.reason} in ${held.riskHeld.file}`, tab: held.id, tone: 'ask' }
  const loops = mine.find(t => t.loop) // failing the same command (shared/loop.ts): Needs you's Nudge, Stop, Let it work
  if (loops?.loop) return { id: 'answer', label: `${loops.name} loops`, tip: `Ran ${loops.loop.cmd} ${loops.loop.n} times with the same error: open it to nudge or stop it`, tab: loops.id, tone: 'bad' }
  const runs = mine.find(t => t.status === 'running' && (t.kind === 'agent' || t.runs))
  if (runs) return { id: 'working', label: (runs.plan && !runs.plan.stale && planNow(runs.plan)) || `${runs.name} works`, tip: 'Nothing for you yet: it tells you when it needs you', tab: runs.id, busy: true }
  const op = w.gitOp // git stopped in the middle of one: nothing else moves till it's done or aborted
  if (op?.conflicts.length) return { id: 'opResolve', label: 'Resolve', tip: `${opWords(op)}: ${opLeft(op)} (${op.conflicts.slice(0, 3).map(f => f.split('/').pop()).join(', ')}${op.conflicts.length > 3 ? '…' : ''}): the agent fixes them`, tone: 'bad' }
  if (op) return { id: 'opContinue', label: 'Continue', tip: `${opWords(op)}: ${opLeft(op)}: git ${op.kind} --continue`, tone: 'go' }
  const out = mine.find(signedOutNow)
  if (out) return out.signedOut!.step === 'opened' ? { id: 'answer', label: 'Finish signing in', tip: `${out.name}: its login is open in a terminal tab`, tab: out.id, tone: 'bad' } : { id: 'signin', label: 'Sign in', tip: `${out.name} stopped: ${out.signedOut!.agent} is signed out`, tab: out.id, tone: 'bad' }
  const failed = mine.find(failedYours) // A132: a bot's helper's is its bot's, and hides no step of yours
  if (failed) return { id: 'continue', label: 'Continue', tip: `${failed.name} stopped: ${failed.failed}`, tab: failed.id, tone: 'bad' }
  if (w.setupFail && !w.setup) return { id: 'setup', label: 'Run setup again', tip: `Its setup script ended with code ${w.setupFail.code}: ${w.setupFail.lines.at(-1) ?? 'no output'}`, tone: 'bad' }
  if (w.check?.status === 'checking') return { id: 'working', label: 'Checking its work', tip: 'Its Done check runs before you\'re told it\'s done', busy: true }
  if (w.check?.status === 'over' || (w.check?.status === 'failed' && w.check.quiet)) return { id: 'check', label: 'Fix the failing check', tip: `${w.check.steps.find(s => s.state === 'fail')?.name ?? 'Its check'} ${w.check.quiet ? "failed: its agent wasn't told" /* F91: laki check's */ : `still fails after ${w.check.tries} tries`}`, tab: w.check.tab, tone: 'bad' }
  // stacked (daemon/stack.ts): its parent's PR merged, its commits to leave this branch; the user's click
  if (w.parent && w.parentMerged)
    return o.above
      ? { id: 'restack', label: `Move stack (${o.above + 1})`, stack: o.above + 1, tip: `Its parent's PR merged: it goes onto ${(w.parentBase ?? 'its base').replace(/^origin\//, '')}, then the ${o.above === 1 ? 'one' : `${o.above}`} stacked on it, each onto the one below (and their PRs' bases), to the first conflict`, tone: 'go' }
      : { id: 'restack', label: `Move onto ${(w.parentBase ?? 'its base').replace(/^origin\//, '')}`, tip: "Its parent's PR merged: its commits leave this branch, which goes onto that base (and its PR's base too)", tone: 'go' }
  const pr = w.pr
  const left = w.stat?.dirty ?? 0 // U122: not in the PR: the worktree would take them along
  if (pr && pr.state !== 'OPEN' && left > 0) return { id: 'look', label: `${left} file${left === 1 ? '' : 's'} left`, tip: `#${pr.number} is ${pr.state.toLowerCase()}, ${left} file${left === 1 ? " isn't" : "s aren't"} committed: look before archiving`, tone: 'ask' }
  if (pr && pr.state !== 'OPEN') return { id: 'archive', label: 'Archive', tip: `#${pr.number} is ${pr.state.toLowerCase()}: its worktree can go`, tone: 'go' }
  if (pr && w.reviewOf && (pr.approvedByMe || pr.commentedByMe) && !left) return { id: 'archive', label: 'Archive', tip: `Your review of #${pr.number} is sent: its worktree can go`, tone: 'go' } // F103
  if (pr?.conflict) return { id: 'conflict', label: 'Resolve conflicts', tip: `#${pr.number} conflicts with ${pr.base ?? 'its base'}${(c => (c?.length ? ` in ${c.length + (w.stat?.conflictsMore ?? 0)} file${c.length + (w.stat?.conflictsMore ?? 0) === 1 ? '' : 's'} (${c.slice(0, 3).map(x => x.path.split('/').pop()).join(', ')}${c.length > 3 ? '…' : ''})` : ''))(w.stat?.conflicts)}: the agent merges it in`, tone: 'bad' } // #C1: which files, as merging it in here finds them
  const rerun = pr && w.autoFix && w.fix?.pr === pr.number && w.fix.rerun?.head === pr.head ? w.fix.rerun : undefined // F173
  const old = rerun && Date.now() - rerun.at < RERUN_STALE && (pr?.list ?? []).every(c => c.state !== 'fail' || rerun.jobs.some(j => c.url?.split(/[/?#]/).includes(j))) // the jobs it re-ran, their new result not there yet; else they failed again
  if (rerun && (pr?.checks === 'pending' || (pr?.checks === 'fail' && w.fix?.ci !== pr.head && old))) return { id: 'wait', label: 'CI re-run', tip: `CI re-run: ${rerun.why}. Nothing is sent to the agent unless it fails again`, busy: true }
  if (pr?.checks === 'fail' && pr.baseRed && w.autoFix) return { id: 'wait', label: `Red on ${pr.base ?? 'its base'} too`, tip: `#${pr.number}: ${pr.baseRed.names.join(', ')} fail${pr.baseRed.names.length === 1 ? 's' : ''} there as well: Fix failing CI waits until that passes`, busy: true }
  if (pr?.checks === 'fail' && pr.baseRed) return { id: 'ci', label: 'Fix CI', tip: `Fails on ${pr.base ?? 'its base'} too: ${pr.baseRed.names.join(', ')}. Not this branch's, it seems: a click still sends #${pr.number}'s to the agent`, tone: 'ask' } // F98
  if (pr?.checks === 'fail') return { id: 'ci', label: 'Fix CI', tip: `#${pr.number}'s failing checks, sent to the agent`, tone: 'bad' }
  if (pr?.review === 'CHANGES_REQUESTED' && pr.changes?.length && pr.changes.every(x => pr.again?.includes(x))) return { id: 'again', label: `Ask ${pr.again!.length === 1 ? pr.again![0] : 'them'} again`, tip: `What ${pr.again!.join(', ')} asked for on #${pr.number} is pushed: a review asked again on GitHub, as you`, tone: 'go' } // F101
  if (pr?.review === 'CHANGES_REQUESTED') return { id: 'review', label: 'Address the review', tip: `Changes asked for on #${pr.number}${pr.changes?.length ? ` by ${pr.changes.join(', ')}` : ''}: its comments, sent to the agent`, tone: 'bad' }
  if (pr?.queued) return { id: 'wait', label: "In GitHub's queue", tip: `#${pr.number}${pr.queued.position ? ` is number ${pr.queued.position}` : ' waits'} in GitHub's merge queue: it merges there`, busy: true }
  if (pr?.held) return { id: 'wait', label: 'CI waits for approval', tip: `#${pr.number} is from a fork: GitHub holds its ${pr.held === 1 ? 'run' : `${pr.held} runs`} until you approve (Info › Approve and run)`, tone: 'ask' } // yours to do, not a wait
  if (pr?.checks === 'pending') return { id: 'wait', label: 'CI runs', tip: `#${pr.number}'s checks are running`, busy: true }
  if (pr?.checks === 'cancelled') return { id: 'wait', label: 'Checks cancelled', tip: `#${pr.number}: run them again on ${pr.forge === 'gitlab' ? 'GitLab' : 'GitHub'}, or push`, busy: true }
  if (pr && pr.draft) return { id: 'wait', label: 'Draft PR', tip: `#${pr.number} is a draft`, busy: true }
  if (pr && pr.ready !== false && pr.review !== 'REVIEW_REQUIRED' && o.merge) return { id: 'merge', label: `Merge #${pr.number}`, tip: `${pr.title ?? ''}${pr.title ? ': ' : ''}${pr.checks ? 'checks pass' : 'no checks'}, no conflicts`, tone: 'go' }
  // R302: what it really waits for: only its base moved on, a check or a rule GitHub still wants, or reviews
  if (pr?.ready === false && pr.behind && pr.review !== 'REVIEW_REQUIRED') return { id: 'wait', label: w.autoLand && w.fix?.updated === pr.head && w.fix?.updateNo !== pr.head ? `Updating from ${pr.base ?? 'its base'} · ${w.fix?.updates ?? 1} of 3` : `Behind ${pr.base ?? 'its base'}`, tip: `#${pr.number} is green, only behind ${pr.base ?? 'its base'}, which its repository wants in first`, busy: true }
  if (pr?.ready === false && pr.review === 'APPROVED') return { id: 'wait', label: 'Blocked on GitHub', tip: `#${pr.number}: a check or a rule its repository requires isn't met yet`, busy: true }
  if (pr) return { id: 'wait', label: 'In review', tip: `#${pr.number} waits for its reviews`, busy: true }
  const done = mine.find(t => t.kind === 'agent' && t.done && t.status === 'idle')
  const changed = w.stat ? w.stat.files > 0 || w.stat.dirty > 0 : !!done
  if (done && o.git !== false) return { id: 'look', label: 'Review changes', tip: `${done.name} is done: what it changed`, tab: done.id }
  if (w.kind === 'worktree' && changed && !w.prNever) return { id: 'ship', label: 'Ship', tip: 'Commit, push, open a PR', tone: 'go' }
}

// the Review tab's Next (FullReview's bar, ⌘K's Review next): the other workspaces whose next step is a review, their
// changes to look at (look) or an open PR ready to merge or waiting for its reviews; not archived, nor hidden by
// Recording mode (veiled), and only one with a Review tab (as App's reviewTab: its diff scanned, with files or an open
// PR). A PR with green checks first, then the oldest change waiting (its agent's finish, else made)
export function reviewQueue(v: Pick<View, 'workspaces' | 'tabs' | 'projects' | 'settings'>, current?: string | null): WorkspaceView[] {
  const w = veiled(v as View)
  const git = new Map(w.projects.map(p => [p.id, p.git !== false]))
  const tabsByWs = new Map<string, TabView[]>()
  for (const t of w.tabs) (tabsByWs.get(t.workspace) ?? (tabsByWs.set(t.workspace, []), tabsByWs.get(t.workspace)!)).push(t)
  const review = (x: WorkspaceView) => {
    const st = nextStep(x, tabsByWs.get(x.id) ?? [], { merge: true })
    const pr = x.pr?.state === 'OPEN' && !x.pr.draft ? x.pr : undefined
    return (st?.id === 'look' && (!x.pr || x.pr.state === 'OPEN')) /* a merged one's leftover files: Changes', no review */ || st?.id === 'merge' || (st?.id === 'wait' && !!pr && pr.checks !== 'pending' && pr.checks !== 'cancelled')
  }
  const since = (x: WorkspaceView) => {
    let min = Infinity
    for (const t of tabsByWs.get(x.id) ?? []) if (t.done && t.needAt && t.needAt < min) min = t.needAt
    return min === Infinity ? (x.created ?? 0) : min
  }
  const green = (x: WorkspaceView) => (x.pr?.state === 'OPEN' && x.pr.checks === 'pass' ? 0 : 1)
  const tab = (x: WorkspaceView) => !!x.stat && (x.stat.files > 0 || x.pr?.state === 'OPEN') && x.browser === undefined && !x.term
  return w.workspaces
    .filter(x => x.id !== current && !x.archived && git.get(x.project) !== false && tab(x) && review(x))
    .map(x => ({ x, g: green(x), s: since(x) }))
    .sort((a, b) => a.g - b.g || a.s - b.s)
    .map(o => o.x)
}

// the edge glow (settings.edgeGlow): an ask or a secret request waits in a tab that isn't the focused one, the window
// in use (focused), not in Do not disturb; Recording mode's hidden workspaces aside (veiled), a muted tab or workspace and
// an archived one too, as Needs you counts. Reduced motion, a flat look and the phone: styles.css' and App's
export function waitsElsewhere(v: Pick<View, 'workspaces' | 'tabs' | 'projects' | 'settings' | 'dnd'>, focusedTab: string | null | undefined, focused: boolean) {
  if (!focused || v.dnd) return false
  const w = veiled(v as View)
  const live = new Set(w.workspaces.filter(heard).map(x => x.id))
  return w.tabs.some(t => (t.status === 'waiting' || !!t.secret || !!t.riskHeld) && t.id !== focusedTab && !t.muted && live.has(t.workspace))
}
// the remote page's icon badge (navigator.setAppBadge: the page's, and Web Push's payload for its service worker): what
// Needs you counts, as the Dock's: Recording mode's hidden workspaces (veiled), a muted tab, a muted or archived workspace
// and one not in the view aside
export function badgeOf(v: Pick<View, 'workspaces' | 'tabs' | 'projects' | 'settings' | 'flows' | 'popups' | 'bots'>) {
  const w = veiled(v as View)
  const live = new Set(w.workspaces.filter(heard).map(x => x.id))
  return w.tabs.filter(t => counted(t) && !t.muted && live.has(t.workspace)).length + flowWaits(w).length + popupWaits(w).length + botWaits(w).length
}
// B38: the bots that ask you, one each (its kept card, A130, or its question; n: how many more), the longest waiting first:
// every count, the menu bar's list and Inbox, the Dock's menu, a bubble. One off or with Notifications: Off: none. Recording
// mode: its name alone (a question may be about a private project). opts: what's pressed there (botRows.ts askPress)
export type BotWait = { id: string; tab: string /* BOT_TO and its id: a click opens its chat */; name: string; icon?: string; at: number; text: string; thread?: string; ask: string; opts: { n: number; label: string }[] }
export const botWaits = (v: Pick<View, 'bots'> & { settings?: View['settings'] }): BotWait[] =>
  (v.bots ?? [])
    .filter(b => !b.off && b.notify !== 'off')
    .flatMap(b => {
      const [r, ...more] = botRows(b)
      if (!r) return []
      const bare = !!v.settings?.recording
      const q = (b.asks ?? (b.ask ? [b.ask] : [])).find(x => x.id === r.id)
      const opts = bare || b.cards?.some(c => c.id === r.id) ? [] : askPress(q, true, false).options // a kept card: in its chat
      return [{ id: b.id, tab: BOT_TO + b.id, name: b.name, ...(b.icon && { icon: b.icon }), at: b.cards?.[0]?.at ?? b.at ?? 0, text: bare ? '' : `${r.text ?? ''}${more.length ? ` And ${more.length} more.` : ''}`.trim(), ...(r.thread && { thread: r.thread }), ask: r.id, opts }]
    })
    .sort((a, b) => a.at - b.at)
// A130: a bot's cards that wait for your Yes (daemon/ownerAsk.ts), the oldest first; counted and listed by its bot (botWaits)
export const botCards = (v: Pick<View, 'bots'>) => (v.bots ?? []).flatMap(b => (b.cards ?? []).map(c => ({ ...c, bot: b.id, name: b.name }))).sort((a, b) => a.at - b.at)
// M9: the workflow runs that ask you something themselves (an agent's ask in one is its tab's card), the oldest first:
// Needs you's rows over the rest, and in every count; a muted, archived or Waiting on… workspace's aside. v: veiled
export function flowWaits(v: Pick<View, 'flows' | 'workspaces'>): FlowView[] {
  const ws = new Map(v.workspaces.map(w => [w.id, w]))
  return (v.flows ?? []).filter(r => r.status === 'waiting' && !r.sim && !!r.wait && FLOW_ASKS.includes(r.wait.kind) && (w => !w || heard(w))(r.ws ? ws.get(r.ws) : undefined)).sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
}
// F36: the windows that wait for your answer (laki_show: View.popups), the oldest first: Needs you's rows, the Board's and
// every count; a muted, archived or Waiting on… workspace's aside, and one Recording mode hides (hid)
export function popupWaits(v: Pick<View, 'popups' | 'workspaces'>): PopupView[] {
  const ws = new Map(v.workspaces.map(w => [w.id, w]))
  return (v.popups ?? []).filter(p => !p.hid && (w => !w || heard(w))(p.ws ? ws.get(p.ws) : undefined)).sort((a, b) => a.at - b.at)
}
// U5: the Board's columns, from the same rules: what the sidebar's Needs you counts (needsTab) is always in Answer, Review
// or Fix, never in Working, Merge or Done. setup: its setup script runs
// A132: a bot's helper (delegated): what it finished or failed is its bot's, which is told; what only you can do stays yours
export const failedYours = (t: TabView) => !!t.failed && !(t.delegated && t.status === 'idle')
export const needsTab = (t: TabView) => (t.status === 'waiting' || !!t.secret || !!t.riskHeld || failedYours(t) || signedOutNow(t) || !!t.loop || (!!t.done && t.status === 'idle' && !t.delegated)) && !snoozedNow(t)
// Needs you's ✕ and Snooze (core.ts tabSnooze): out of the list and every count till then. Probably done: a finished
// turn nobody opened for a day, folded under Needs you's Probably done, counted nowhere (counted: the Dock's, the menu
// bar's, the rail's, the page's badge)
// a workspace Needs you and the counts hear from: not muted, archived or Waiting on… something
export const heard = (w: Pick<WorkspaceView, 'muted' | 'archived' | 'waitingOn'>) => !w.muted && !w.archived && !w.waitingOn
// C8: hidden from the sidebar now (Workspace.hidden): until its time, and with untilAsk until one of its tabs asks
export const hiddenNow = (w: Pick<WorkspaceView, 'hidden'>, asks: boolean, now: number) => !!w.hidden && (!w.hidden.till || w.hidden.till > now) && !(w.hidden.untilAsk && asks)
export const snoozedNow = (t: Pick<TabView, 'snoozed'>, now = Date.now()) => (t.snoozed ?? 0) > now
export const DONE_DAY = 864e5
export const probablyDone = (t: TabView, now = Date.now()) => t.status !== 'waiting' && !t.secret && !t.failed && !signedOutNow(t) && !t.riskHeld && !!t.done && !!t.needAt && now - t.needAt > DONE_DAY
export const counted = (t: TabView, now = Date.now()) => needsTab(t) && !probablyDone(t, now)
// Snooze's times (Needs you's ⋯): an hour, this evening (18:00, before 17:00 only), tomorrow 9:00, next Monday 9:00
export function snoozeTimes(now = new Date()): { label: string; at: number }[] {
  const at = (days: number, h: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, h).getTime()
  return [
    { label: '1 hour', at: now.getTime() + 36e5 },
    ...(now.getHours() < 17 ? [{ label: 'This evening', at: at(0, 18) }] : []),
    { label: 'Tomorrow 9:00', at: at(1, 9) },
    { label: 'Next week', at: at(((8 - now.getDay()) % 7) || 7, 9) },
  ]
}
export const BOARD = [['working', 'Working'], ['answer', 'Answer'], ['review', 'Review'], ['fix', 'Fix'], ['merge', 'Merge'], ['waiting', 'Waiting on'], ['done', 'Done']] as const
export type BoardCol = (typeof BOARD)[number][0]
export function boardCol(w: WorkspaceView, tabs: TabView[], o: { merge?: boolean; git?: boolean; asks?: boolean /* F36: a window of its agent's waits for you */ } = {}): BoardCol {
  if (o.asks) return 'answer'
  const mine = tabs.filter(t => t.workspace === w.id)
  if (w.waitingOn) return 'waiting' // Waiting on…: its line on the card; a new ask or turn clears it
  if (mine.some(t => t.status === 'waiting' || t.secret || failedYours(t) || signedOutNow(t) || t.loop || t.riskHeld)) return 'answer' // loop: an agent failing the same command; riskHeld: Risk Hold's Keep or Undo
  const needs = mine.some(needsTab) // a finish you haven't looked at
  const st = nextStep(w, tabs, o)
  if (!needs && (w.setup || st?.id === 'working')) return 'working'
  if (st && ['setup', 'check', 'restack', 'conflict', 'ci', 'review'].includes(st.id)) return 'fix'
  if (needs || st?.id === 'look' || st?.id === 'ship') return 'review'
  return st?.id === 'merge' || st?.id === 'wait' ? 'merge' : 'done'
}

// How long a turn usually takes (a running agent tab's "4 min · usually 6"): the median of a project's and profile's
// last turns' working time in seconds (core.ts turnTook keeps USUAL_KEEP that ran USUAL_MIN or more), none under USUAL_N
export const USUAL_MIN = 20
export const USUAL_N = 5
export const USUAL_KEEP = 20
export function usual(samples: number[]): number | undefined {
  const s = samples.filter(x => x >= USUAL_MIN).sort((a, b) => a - b)
  if (s.length < USUAL_N) return
  const m = s.length >> 1
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2)
}
const mins = (sec: number) => Math.max(1, Math.round(sec / 60))
export const usualText = (ran: number, usualSec: number) => `${mins(ran)} min · usually ${mins(usualSec)}`
// past twice its usual and 5 minutes: its time drawn in the waiting color (no notice: settings.longTurn is the alert)
export const overUsual = (ran: number, usualSec: number) => ran >= 2 * usualSec && ran >= 300

// a phone's Reader, its box empty: a few replies a tap sends, by how the turn ended (failed: again or the error; it
// changed files: the tests, the diff, on; else on, or a sum-up), Laki AI's guess first (suggest). None while it works
// or asks (its options are the answers), none that runs a command (a `!` line: never from one tap), 4 at most
export type QuickReply = { label: string; text: string }
export function quickReplies(t: Pick<TabView, 'status' | 'failed' | 'changes' | 'suggest' | 'asleep'>): QuickReply[] {
  if (t.status !== 'idle' && !t.asleep) return []
  const own: QuickReply[] = t.failed
    ? [{ label: 'Retry', text: 'Try that again.' }, { label: 'Show the error', text: 'What was the error? Show it in full.' }]
    : t.changes
      ? [{ label: 'Run the tests', text: 'Run the tests.' }, { label: 'Explain the diff', text: 'Explain what you changed, file by file.' }, { label: 'Continue', text: 'Continue.' }]
      : [{ label: 'Continue', text: 'Continue.' }, { label: 'Sum up', text: 'Sum up what you did and what is left.' }]
  const guess = t.suggest?.trim()
  return [...(guess && !own.some(o => o.text === guess) ? [{ label: guess.length > 40 ? `${guess.slice(0, 39)}…` : guess, text: guess }] : []), ...own].filter(o => !o.text.trimStart().startsWith('!')).slice(0, 4)
}

// your own quick replies (settings.selReplies, Settings › Prompt templates): by Reply on words selected in an answer or
// a terminal, up to five, each an icon (an emoji) and its text: a click quotes the words with it in the prompt box, ⌥-click
// sends it. On a phone they follow its own quick replies (above). As a client saved them: checked
export type SelReply = { icon?: string; text: string }
export const SEL_REPLIES_MAX = 5
export const SEL_EXAMPLES: SelReply[] = [{ icon: '👍', text: 'Sounds good' }, { icon: '❓', text: 'Why this?' }, { icon: '🔧', text: 'Fix this' }, { icon: '🧪', text: 'Add a test for this' }]
export const selReplies = (v: unknown): SelReply[] =>
  (Array.isArray(v) ? v : [])
    .filter((r): r is SelReply => !!r && typeof r === 'object' && typeof (r as SelReply).text === 'string' && !!(r as SelReply).text.trim())
    .slice(0, SEL_REPLIES_MAX)
    .map(r => ({ text: r.text.trim().slice(0, 500), ...(typeof r.icon === 'string' && r.icon.trim() && { icon: r.icon.trim().slice(0, 16) }) }))
