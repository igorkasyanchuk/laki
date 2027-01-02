// The daemon's model: projects, workspaces (git worktrees), tabs (PTY sessions), agent status from hooks and
// the follow-up queue. One process owns it all; clients get `View`s pushed on every change. Its other parts are
// modules that import it and that it imports: hosts, pr, files, remote, resources, artifacts, meters, phone,
// schedule (main.ts and the others import each directly, not through core.ts). None of the modules in this cycle
// reads another's const or let as it loads (test/load-order.test.ts); the data folder is dir.ts', out of it.
import { storageNote } from '../shared/storage.ts'
import { type ItemKey, type Sent, sentEqual, viewSnap } from '../shared/viewPatch.ts'
import { artHostOk } from '../shared/artHosts.ts'
import { trailersOk } from '../shared/prTemplate.ts'
import { noteStates } from '../shared/reviewNotes.ts'
import type { ReviewNote } from '../shared/reviewNotes.ts'
import { type ChildProcess, execFile, spawn } from 'node:child_process'
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { accessSync, chmodSync, constants as fsConstants, copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, statfsSync, statSync, writeFileSync } from 'node:fs'
import { homedir, release, userInfo } from 'node:os'
import type { ElicitView } from '../shared/elicit.ts'
import { askLate } from './lateAsks.ts'
import { ELICIT_HOOK_S, elicitDrop, elicitWait } from './elicit.ts'
import { scriptKept, scriptLog } from './scriptLogs.ts'
import { subsInit } from './submodules.ts'
import { branchForeign, prForeign, subsOn } from './forkHeld.ts'
import { leadMode, startCheck } from './wsNewChecks.ts'
export { leadMode, startCheck }
import { teamHold, teamHook, teamSweep } from './team.ts'
import { type AllowRule, allowRuleOf, alwaysAskOf, askMark, type Perm, permOf, rulePattern, notable, sayable, standing, TELL_WHY, waitKind } from '../shared/ask.ts'
import { mcpDeny, mcpHeld } from './mcpRules.ts' // C16
import { looksInjected } from '../shared/fence.ts'
import { guardFor } from './tempGuards.ts'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { logTail, priorOf, readJson, writeAtomic } from '../shared/conn.ts'
import { logSummaryText, summarizeLog } from '../shared/logSummary.ts'
import { envAllowOf, envSplit } from '../shared/env.ts'
import { AGENT_NAMES, agentBin, FORK_HELD, endpointOk, MASK, type TurnMark, LABS, CLAUDE_MODES, claudeMode, type NativeSeen,
  SEP_WHERE, type SepWhere, actionSlug, againOnEnter, checkOk, type CheckRun, type Proof, type Agent, AGENTS, ALIAS, ANSWER_WHY, answerOk, API,
  type Doctor, doctorRows, doctorText, EFFORTS, FAST, SUBAGENTS, subagentsCheck, GOAL_SAYS, type GoalState, type ClosedTab, flowsOn, type Gate,
  type AccountAgent, isAccountAgent, isAgent, latin, nonLatin, type LogLine, type Memory, MEMORY_MAX, neverAsks, codexBoxed, PERM_WORDS, permInArgs, permOfArgs, withinCeiling,
  PERMS, SANDBOX, SANDBOX_NO, sandboxOff, sandboxStop, type Boxed, NET_OK, NET_NO, netEntryOk, type PR, type PRAllow, prAllows, PR_OFF, prefixOk, RESET_AGENTS, type Preset,
  prIn, type Proc, type Project, type ProjectConfig, RAIL_PINS, refsIn, REMOTE, rowsOf, RUN_SCRIPTS, type RunAction, type RunScript,
  type Sep, type Settings, specsOn, botsOn, type State, type Status, type Tab, TAB_COLORS, type TabView, taskTitle, type Template,
  type McpNow, type BotRoom, type MachineLoad, type View, type TurnChanges, type TabLoop, agentOn, CHAT_KEEP_DAYS, NO_PROJECT, WHEN_DONE_WAIT, type WhenDone, type Workspace, WS_SORTS, type WsSort, type TabStuck, wsShown } from '../shared/types.ts'
import { ownPriceOk, priceYours } from '../shared/prices.ts'
import type { PromptCtx, PromptRec } from '../shared/promptHistory.ts'
import { maskPrompt, promptAdd, promptNoise, typedOf } from '../shared/promptHistory.ts'
import { CAPS } from '../shared/caps.ts'
import { opencodeLines } from '../shared/modelParse.ts'
import { VERSION } from '../shared/version.ts'
import { emojiOf, isIconName, lookOf, onIconLook, setIconLook } from '../shared/icons.ts'
import { planDone, planFrom, stepsPct, stepsPlan, type TabPlan } from '../shared/todos.ts'
import { loopCmd, loopFeed, loopNew, type LoopSeen } from '../shared/loop.ts'
import { signedOutNow, usual, USUAL_KEEP, USUAL_MIN } from '../shared/nextStep.ts'
import { FLOW_ENDED, flowView, pausedFlows } from '../shared/workflow.ts'
import { lakiBusy } from './atWork.ts'
import { beforeMissed } from './beforeUpdate.ts'
import { DATA_SECRETS, dir, flowTrustDrop, inRig, walkFile } from './dir.ts'
import { lookDefaults } from './lookDefaults.ts'
import { STARTER_DROPPED } from './starterEnv.ts'
import { pictureIn } from './picture.ts'
import { clientName } from './clients.ts'
import * as agentCliMod from './agentCli.ts'
import { botsView } from './bots.ts'
import { leftoversView } from './leftovers.ts'
import { ghAccountOk, GH_AS_OUT, ghRun, ghTab } from './ghAccount.ts'; import { reviewsTurned, reviewsView } from './reviewsFor.ts'; import { landView } from './landWatch.ts'
import { latersView } from './later.ts'
import { accountStays } from '../shared/accountMove.ts'
import { shapeNo } from '../shared/settingsShape.ts'
import { leadAccount, accountEnv, accountFor, accountIds, accountNamed, accounts, accountUsed, claudeVersion, effortsSaid, homeDir, loginCmd, modelNeedsView, modelRefused } from './accounts.ts'
import { permSecrets, redact, transcriptOf } from './share.ts'
import { heldMask } from './heldValues.ts'
import { glanceView } from './glance.ts'; import { stashView } from './stash.ts'; import { netFailed, netOk, netView } from './offline.ts'; import { mailDrop, taskLeft } from './mailbox.ts'; import { turnDrop } from './turnKeep.ts' // A78: a removed workspace's mail; R93: a tab's long-turn files
import { diagRedact as redactDiag } from '../shared/secrets.ts'
import { agentLogDrop } from './agentLog.ts'
import { busyLoad, worked } from './worked.ts'
import { copiedOf, envMissingOf } from './copied.ts'
import { envRestore, envRetry, envUnread } from './envKeys.ts'
import { keysHeld, keysLeft, keysLocked, keysWhere, onKeys, setHeadless } from './keychain.ts'
import { fromIssue } from './issueStart.ts'
import * as ptyDiedMod from './ptyDied.ts'
import * as screensMod from './screens.ts'
import { STATE_V } from '../shared/update.ts'
import * as cs from './codespace.ts'
import { type Client, scrollbackSet, Session } from './session.ts'
import { markedEnv, type ShellMarks, shellMarks } from './shellMarks.ts'
import { HostPty, ptyForget, ptyGone, ptyHooks, ptyList, ptyLost, ptyOn, ptyPid, ptyTakes, ptyUp, ptyVersion, ptyWake, ptyWhy } from './ptyHost.ts'
import { AcpPty } from './acp.ts'
import { secretsDrop, secretsDropWs } from './secrets.ts'
import { COPILOT } from '../shared/install.ts'
import { type SignedOut, signedOutView, turnSignedOut } from './signin.ts'
import type { McpAuth } from './mcpAuth.ts'
import { PTY_PROTO, ptySock } from '../ptyhost/proto.ts'
import { helperBin } from '../shared/helper.ts'
import { type GateBy, gatingOf, toolGate, toolGateOn, urlKey, scanWidgets, widgetEvent, widgetGates, widgetHome, widgetsGone, widgetsOff, widgetsView, widgetTick, widgetTools, toolsKey, toolResult } from './widgets.ts'
import { artifacts, canvases, keepPublished, links, type Published, publishedBy } from './artifacts.ts'
import { asleep, behind, isLive, restoredAt, sleepMins, sleepNow, wake } from './resources.ts'
import { botQuiet, delegated, phone, phoneLong, prune, pushed, pushFails, riskTold } from './phone.ts'
import { lastKeep, screenSaid } from './reply.ts'
import { tgMigrate, tgView, tgWsGone } from './telegram.ts'
import { slackView } from './slack.ts'
import { serversView } from './servers.ts'
import { remoteAwake, remoteDevices, remoteView, shareLink, stopShares, stopTunnels, tunnelsOf } from './remote.ts'
import { setupTold, stuck, stuckScan } from './stuck.ts'
import { wakeOffered, wakeScan } from './wakeOffer.ts'
import { stopScan } from './stopWhy.ts'
import { bgHold, bgHoldScan } from './bgHold.ts'
import { nudgeHold, nudgeTaken } from './nudge.ts'
import type { CheckEnd } from './checkTurn.ts'
import { shipNow } from './shipSteps.ts'
import { followGone, followsLeft, followStopped } from './botFollow.ts'
import { mcpShareStop, mcpShareWhere } from './mcpShare.ts'
import { bgLeft, wsGoneAdd, goalOf, goalSeen, kidEnd, kidsAtWork, meterRead, meterView, ownStatusLine, piCtx, statusDir, statusGone, statusOn, statusSh, todayView, unpricedOf } from './meters.ts'
import { scanNow } from './usageScan.ts'
import { resetsSeen } from './usage.ts'; import { configRead } from '../shared/configSchema.ts'; import { botsDailyOk } from '../shared/botsDaily.ts'
import { burnParse, burnView, capHold, capOver, capParse, capSet, capSettings, capToolEnd, capView, costWarnParse, dayView, promptWaits, wsCost } from './cap.ts'
import { reviewDrop, undoDrop, archiveDrop, collisions, pageable, scanOverlaps, scanStats, stats, viewWs } from './files.ts'
import { flowFiles, limitUp, pendingTick, pendingView, REMINDERS_DONE, RUNS_SHOWN, schedulesView, startPending } from './schedule.ts'
import { broken, cloudCheck, cloudNew, csGone, forward, hostCfg, hostCfgBad, hosts, hostTab, hostTabGone, hostUp, readHostCfg, readHostCfgs, slot, sshOpts } from './hosts.ts'
import { ghRepos, gitOps, headOf, idleLeft, prFromSaid, prSeen, prSoon, relate, retry, scanPRs, unrelate } from './pr.ts'
import { ticketOf } from './tickets.ts'
import { managedView, policy, policyAgent, policySettings, policyTick } from './policy.ts'
import { alertShow, popupShow, popupsView } from './alerts.ts'
import { hookCause, hookFiles as wsHookFiles, type HookWhy, nativeAgrees } from './hookHealth.ts'
import { hookSpool } from './hookSpool.ts'
import { spotlightSet, tmSet } from './backup.ts'
import { ownBoxOn, WRAP_NET } from '../shared/wrap.ts'
import { mcpOk } from '../shared/mcp.ts'
import { toolsNew } from './wsTools.ts'
import { SHELL_DIRS, SHELL_KINDS, shellKind } from '../shared/shells.ts'
import { proxyDrop } from './netProxy.ts'
import { BLOCK, isolationEnv, wsPort, PORT_BASE } from '../shared/isolation.ts'
import { safeOn, safeView } from './safe.ts'
import { ASKS, BUSY, busyPhase, CHAT_GONE, CURSOR_ASKS, escEnded } from '../shared/screens.ts'
import { guardsLive } from '../shared/talk.ts'
import { newerThanTested, TESTED } from '../shared/agentTested.ts'
import { keysDir, netProxyUp, realOf, sandboxBin, tabKeysPut, WRAP_MISSING, wrapBin, wrapped, wrapSeen } from './wrapBox.ts'
import { keepFile, unsavedFiles } from './unsavedFiles.ts'
import { backups, backupToday, diskFullNow, lastSaved, newestCopy, readState, rescueLook, save, saveSaid, saveErrNow, saveFlush, saveNow, saveStop, scrubCopies, StateBad } from './stateSave.ts'
import { agentCmd, cursorHookOf, mcpOf, promptLater, ungated } from './agentCmd.ts'
export { agentCmd, codexMemory, mcpOf, memoryFirst } from './agentCmd.ts' // an agent's command line (agentCmd.ts), as other modules import it from here
import { ended as scriptEnded, shellsBusy } from './scriptEnd.ts'; import { plainAnswer, plainMoved } from './shellWaits.ts'
import { checkLimit, deliver, dndNote, dndOn, failHold, fallback, joinTurn, send, sendMode, sessionEnded, steerable, textFor, typeInto, varsIn } from './queue.ts'
import { noPics, picBranch, picShort, titleFrom } from './naming.ts' // a workspace's and a tab's names from prompts, #7's pictures
import { copyIncludes, spareDrop, spareMake, spareTake } from './worktreeOps.ts'
import { raceTip, settle } from './raceBase.ts'
import { soonList, wsRm } from './wsArchive.ts'
export * from './queue.ts' // send, the queue, Quiet, limits' continue (queue.ts), as other modules import them from here
export * from './worktreeOps.ts' // a new worktree's copies, the spare, import, wsPeek (worktreeOps.ts), as other modules import them from here
export * from './wsArchive.ts' // a workspace archived, restored, deleted, repaired (wsArchive.ts), as other modules import them from here
export * from './callers.ts' // who's calling (callers.ts), as other modules import it from here
export * from './layouts.ts' // layouts and uiDo (layouts.ts), as other modules import them from here
export { APPS, apps, BROWSERS, openIn, openPath } from './openIn.ts' // Open in's, as other modules import them from here
export { diskFullNow, save, saveErrNow, saveFlush, saveNow, saveStop } // state.json's writes (stateSave.ts), as other modules import them from here
export { hookSpool, netProxyUp, realOf, sandboxBin, WRAP_MISSING, wrapped } // the wrapper sandbox's, as other modules import them from here
import { inRepo, memoryOf, memorySet, notesOf, notesSet } from './projectMemory.ts'; import { makingEnd, makingHas, makingStart, makingView } from './makingWs.ts'; import { folderNow, foldersAsk, folderSlow, mayRead } from './folderFacts.ts'; import { FRESH, fresh, freshDrop, keptOf, servedKept, viewCost, viewTook } from './viewFacts.ts'
export { REPO_MEMORY, REPO_NOTES, byTab, inRepo, memoryAdd, memoryNote, memoryOf, memoryParse, memoryParts, memoryRm, memoryRoot, memorySet, memoryText, notesOf, notesSet } from './projectMemory.ts' // a project's memory and notes (projectMemory.ts), as other modules import them from here
import { bareSet, bareWhy, gitGuard, gitTampered, gitWrites, SAFE_GIT, safeGitEnv } from './gitFence.ts'
export { gitGuard, gitTampered, gitWrites, SAFE_GIT } // a sandboxed agent's git folders (gitFence.ts), as other modules import them from here
import { rmStorage, storageOf, storageRoot } from './storage.ts'
import { lendsView, peek } from './browse.ts'
import { run } from './toolStop.ts'
import { wsProxyOn, wsProxyUrl } from './wsProxy.ts'
import { CURSOR_PLUGIN, cursorHooks, OPENCODE_PLUGIN, PI_EXTENSION, STATUS_SH } from './agentScripts.ts'
import { aliasOf, aliasPermOf, ownArgs, pathFrom } from './loginShell.ts'
import { cardOf } from './showCards.ts'
import { aheadOf } from './prAhead.ts'
import { pathsCheck, sparseAdd, wsDir } from './sparse.ts'
import { treeCommit } from './stepTree.ts'
import { branchesOut, branchFree } from './branchTidy.ts'
import { lsofName } from './shells.ts'
import { noKeys } from '../shared/queueText.ts'
import { repoEnvNo } from '../shared/repoEnv.ts'
export { adoptLoginPath, aliasOf, aliasPermOf, ownArgs, pathFrom } from './loginShell.ts'
export { show, showDone } from './showCards.ts'
export { fileSave, filesSent, imageSave, imagesTidy, keepIn } from './pasted.ts' // pasted pictures and files (pasted.ts), as other modules import them from here
export { chatFile, KEPT_META, keptChat, keptOnly, keptRoot, rmStorage, storageFull, storageHas, storageInfo, storageOf, storageRoot, storageTidy } from './storage.ts' // a workspace's storage folder (storage.ts), as other modules import them from here
import { askedFiles } from './pasted.ts' // C12: a prompt's files, its turn's
export { run, stopOf, toolStop } from './toolStop.ts' // a command here (execFile), ended by a Laki AI read tool's Stop

export const statePath = join(dir, 'state.json')
export const runDir = join(dir, 'run')
export const shell = process.env.SHELL || userInfo().shell || '/bin/zsh'
// Settings › Terminal › Shell (shared/shells.ts): what a shell tab on this Mac starts, else the login shell; one picked
// and gone since (uninstalled, Homebrew moved) gives the login shell, said in the workspace's log (spawnTab). Agents,
// setup, run, teardown and Run ▾'s scripts stay on the login shell: a project's .laki.json runs the same for everyone
const runnable = (p: string) => {
  try {
    accessSync(p, fsConstants.X_OK)
    return statSync(p).isFile()
  } catch {
    return false
  }
}
export const termShell = (): { path: string; gone?: string } => (p => (!p ? { path: shell } : runnable(p) ? { path: p } : { path: shell, gone: p }))(state.settings?.termShell)
export function termShellOk(v: unknown): string | undefined {
  if (v === undefined || v === null || v === '') return undefined
  if (typeof v !== 'string' || !isAbsolute(v) || v.length > 1024 || v.includes('\0')) throw new Error('Shell: its full path, such as /opt/homebrew/bin/fish')
  if (!shellKind(v)) throw new Error(`Shell: Laki starts ${Object.keys(SHELL_KINDS).join(', ')} (what it types into one is quoted for it)`)
  if (!runnable(v)) throw new Error(`Shell: ${v} isn't a program on this Mac`)
  return v
}
// the shells to pick from: /etc/shells' and the usual install folders' (shared/shells.ts SHELL_DIRS), each one Laki starts
export function termShells(p: { check?: unknown } = {}): { login: string; shells: string[]; ok?: string } {
  if (p.check !== undefined) return { login: shell, shells: [], ok: termShellOk(p.check) }
  let listed: string[] = []
  try {
    listed = readFileSync('/etc/shells', 'utf8').split('\n').map(l => l.trim()).filter(l => l.startsWith('/'))
  } catch {}
  const all = [...listed, ...SHELL_DIRS.flatMap(d => Object.keys(SHELL_KINDS).map(k => join(d, k)))]
  return { login: shell, shells: [...new Set(all)].filter(x => x !== shell && shellKind(x) && runnable(x)) }
}
const shellGone = new Set<string>() // a picked shell found gone, told once a run (spawnTab)

export const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a)

// development mode (settings.devMode): what happened to each workspace (ws:<id>: PR scans, the PR switches' choices,
// what went to its agent, its tabs' turns) and widget (widget:<id>: fetches, actions), for ⋯ › Logs and Settings ›
// Widgets. The last 500 lines of each; a line among the last 6 again (each scan says the same few) is counted (n),
// dated anew and moved to the end; text may be a function, called only in development mode. ponytail: in memory, a daemon restart or dev mode
// going off starts them over (a removed workspace's lines stay until then)
const events = new Map<string, LogLine[]>()
export const devKeep = new Set<string>() // keys logged without dev mode too: a widget laki widget dev linked (widget:<id>)
export function devLog(key: string, line: string | (() => string)) {
  if (!state.settings?.devMode && !devKeep.has(key)) {
    for (const k of events.keys()) if (!devKeep.has(k)) events.delete(k)
    return
  }
  const text = typeof line === 'function' ? line() : line
  const l = events.get(key) ?? []
  const same = l.slice(-6).find(x => x.text === text)
  if (same) {
    same.n = (same.n ?? 1) + 1
    same.at = Date.now()
    l.splice(l.indexOf(same), 1)
    l.push(same) // the log stays in time order
  } else {
    l.push({ at: Date.now(), text })
    if (l.length > 500) l.splice(0, l.length - 500)
  }
  events.set(key, l)
}
export const logs = (o: { key: string }) => events.get(String(o.key)) ?? []
export const wsLog = (ws: { id: string }, text: string | (() => string)) => devLog(`ws:${ws.id}`, text)
export const firstLine = (e: unknown) => String((e as { stderr?: string }).stderr || (e as Error).message || e).trim().split('\n')[0].slice(0, 300)

// the agents to start: Settings' presets, or each agent as it is: claude and codex, and the others found on PATH,
// looked for again when the last look is FOUND_MS old and something asks (the view, a picker): one installed while the
// daemon runs shows within that, and open windows get it (changed). ponytail: by age, not by a picker opening
let found: { list: Preset[]; at: number } | undefined
const FOUND_MS = () => Number(process.env.LAKI_FOUND_MS) || 10_000
export const onPath = (cmd: string) => (process.env.PATH ?? '').split(':').some(d => d && existsSync(join(d, cmd)))
function foundNow() {
  if (found && Date.now() - found.at < FOUND_MS()) return found.list
  const list = [...AGENTS.filter(a => a === 'claude' || a === 'codex' || onPath(agentBin(a))).map(a => ({ name: a, agent: a }) as Preset), ...(onPath('copilot') ? [{ ...COPILOT }] : [])] // cursor-agent: the cursor agent (AGENTS), its ACP profile no more
  if (found && JSON.stringify(found.list) !== JSON.stringify(list)) setImmediate(() => changed()) // after the view being built now
  found = { list, at: Date.now() }
  return list
}
// a new install's (settings.sandboxNew) start claude and codex in their sandbox, claude's network to its list (netList)
export const presets = (): Preset[] => state.settings?.presets ?? foundNow().map(p => (state.settings?.sandboxNew && SANDBOX[p.agent as Agent] ? { ...p, sandbox: true, ...(NET_OK[p.agent as Agent]?.includes('list') && { net: 'list' as const }) } : p))
export const presetNamed = (name?: string) => (name ? presets().find(p => p.name === name) : undefined)
export const presetOf = (t: Tab) => presetNamed(t.profile ?? t.preset)

export let state: State = { projects: [], workspaces: [], tabs: [] }
priceYours.of = () => state.settings?.prices // your model prices (Settings › Usage) over Laki's, wherever priceOf runs in the daemon
export const sessions = new Map<string, Session>()
export type Runtime = {
  ended?: true // F117: its script or command ended while nobody looked: a dot, till it's looked at
  tool?: string // C41: the tool its agent runs, for screen readers
  staleSecrets?: true /* started before the Keychain gave a secret its env has (envAgain): Restart tab */; stuck?: TabStuck /* #3: why this worker can't go on (stuck.ts) */; bgHold?: { at: number; tell: () => void } /* a done held for its background work (bgHold.ts) */; nudged?: number /* sent its open to-dos (nudge.ts), when */; nudgeTaken?: boolean; stretchAt?: number /* its turn's start, kept past its end (stuck's key) */; retryFrom?: number /* retrying an API error since */; endAt?: number /* its last turn's end */; loopSeen?: LoopSeen; loop?: TabLoop; loopLet?: boolean /* the same command failing (shared/loop.ts): this turn's failures, its mark, Let it work's (none till the turn ends) */; inTool?: number /* claude's PreToolUse to its PostToolUse: a tool call under way (cap.ts waits for its end) */; held?: string /* F15: the always-ask glob its ask touches (no rule answers it) */; goalEnd?: GoalState | 'cleared' /* A1: the goal that
  stopped, for its held turn end's words (goalTick) */; signedOut?: SignedOut /* A2, C6: signin.ts */; mcpAuth?: McpAuth /* an MCP server that needs a sign-in (mcpAuth.ts) */; boxed?: Boxed /* a command its sandbox stopped this turn
  (sandboxStop) */; marks?: (TurnMark & { data: unknown })[] /* P5: its turns' chips (widgetEvents' turnMark) */; lastAt?: number; turnFrom?: number; waitFrom?: number; aliasPerm?: string /* aliasPermOf's, as it started */; askedFiles?: string[] /* C12: its turn's prompt's files (pasted.ts) */;
  waited?: number /* the turn's working time, by its hooks' at (turnTook) */; allowed?: { at: number; tool: string; what: string; rule: string }[] /* F14: asks a
  project rule answered */; failed?: string; unresumed?: string /* why it didn't come back after a restart (unresumedTell) */; autoContinued?: boolean; contSent?: boolean; mode?: string; modeUnknown?: boolean; hookAt?: number; perm?: Perm;
  permCmd?: string; permCut?: boolean; progress?: { pct: number; note?: string }; plan?: TabPlan; planAsk?: string; status: Status; done: boolean; limit?: number;
  last?: string; seen?: number; escAt?: number; stopKey?: number /* its last Esc or ⌃C: escAt's, kept past a hook (sweepRunning) */; stopTold?: number /* the one followStopped told of */; since?: number; hooked?: boolean; noteDue?: string /* agy's: Laki's note, in front of the first message typed into a new chat (memoryFirst) */; runAt?: number; idleAt?: number; waitAt?: number; askKey?: string;
  mcpNow?: McpNow; published?: Published[]; later?: NodeJS.Timeout; bg?: number; team?: { n: number; m: number }; teamIdle?: string[]; teamStop?: { tab: string; state: string; payload?: Record<string, unknown> } /* team.ts */; compacting?: number; phase?: 'thinking'; limitTold?: number /* X49: the stretch its plan limit was told for */; wentOn?: string /* X49: the tab its work went on in (limitGoOn) */; asked?: string; firstAsk?: string /* A55: its turn's first prompt (asked: the last) */; suggest?: string; secret?: { restarted?: true /* R193 */; id: string; label: string; fields?: { name: string; plain?: boolean }[]; saved?: 'project' | 'all' }; elicit?: { view: ElicitView; done: (out?: object) => void } /* #1: an MCP server's form or link its hook holds (elicitWait) */;
  changes?: TurnChanges } // perm: the permission it asks for (claude's PermissionRequest: the ask's tool, what, rule), until its next hook that isn't a wait;
  // permCmd: a Bash ask's whole command (2,000 characters at most; perm's what is a line of 300), with it, for askExplain; permCut: it was longer than that;
  // changes: what its last turn changed (turns.ts); secret: what it asks you for (secrets.ts, laki secret); asked: its last prompt (claude's UserPromptSubmit,
  // codex's input-messages); suggest: the next one, guessed (turns.ts, settings.nextPrompt) until a turn starts; compacting: claude's PreCompact, until its next
  // hook; bg: since when its turn is paused on its own subagents (turn); hookAt: when the newest hook it took started (turn); later: a codex turn's end waiting to
  // see whether it was the chat's (hook); askKey: the ask the last pushed view gave; idleAt: since when it's idle (sleepy); published: what its publish tools made
  // this turn (keepPublished)
export const rt = new Map<string, Runtime>()
export const ports = new Map<string, number[]>()
export const procs = new Map<string, Record<number, Proc>>() // what listens on each port, by workspace (scanPorts)
export const prs = new Map<string, PR>()
export const prNone = new Map<string, string>() // R141: why a workspace has no PR to look for (pr.ts scanPR): said where its PR would be
export const prOf = (ws: string) => prs.get(ws)
// what follows agents' turns (workflows): each turn's end, its last answer, a usage limit's reset, a failure
export const checks = new Map<string, CheckRun>() // Done means checked (verify.ts): each workspace's last check
export const proofs = new Map<string, Proof>() // and the Proof card of its last checked turn (verify.ts)
export const annotAt = new Map<string, number>() // and when its extensions' notes on diff lines last changed (P6: widgets.ts annotate)
// a path in a storage folder's proof/: Laki's own (the Proof card's), never another method's to write
export const proofIn = (root: string, path: string) => relative(root, path).split(sep)[0] === 'proof'
export const gitTidyMod: { loose?: (p: Project) => Promise<number> } = {} // B8: gitTidy.ts' (core doesn't import it)
export const checkHooks: { will?: (tab: Tab) => boolean; again?: (tab: Tab) => boolean /* W56: its check now, forced; false: there's none */; later?: (tab: Tab) => boolean /* R182: what's queued goes first, its check after that turn */; prompt?: (tab: Tab, prompt: unknown) => void } = {} // verify.ts': a check follows this turn's end (the app waits for it to notify); A1b: a prompt the agent took (yours pauses Laki's goal)
// each turn's start (claude's UserPromptSubmit: its first hook, before any edit) and end
export const turnStarts = new Set<(tab: Tab, o: { prompt?: string; goesOn: boolean /* F136: the turn before goes on: Laki's continue */ }) => void>()
export const turnEnds = new Set<(tab: Tab, o: { last?: string; limit?: number; failed: boolean; again?: number /* an API error: Laki sends continue in so many ms */; signedOut?: true /* C50: only the user can sign in; failed too */ }) => void>()
// and each turn that stops to ask (a moment after its hook: the menu it draws, askOf's options; none read: none)
export const turnWaits = new Set<(tab: Tab, o: { question: string; options: { n: number; label: string }[] }) => void>()
// and each Done check's end (verify.ts say; R182: skipped: nothing to check; unchecked: it couldn't run, text says why; red: the workspace's check fails, by another tab's turn), each change of a workspace's PR (pr.ts prEvents: the pr.* events): Bots' wake-ups
export const checkEnds = new Set<(ws: Workspace, tab: Tab, status: CheckEnd, text: string, turn?: number /* W68: verify.ts checkTurn */) => void>()
export const prChanges = new Set<(ws: Workspace, ev: string, pr: PR, extra: Record<string, unknown>) => void>()
export type Conn = Client & { patch?: readonly ItemKey[] /* P2: it takes patches: these by item */; sent?: Sent /* P2: what it got last, the next patch's base */; remote?: boolean; device?: string /* D3: remote access's paired device, by its id */; locked?: boolean /* D6: a passkey device's page before its unlock: only UNLOCK's calls, nothing sent but LOCK_EVS */; held?: boolean /* a quick tunnel's page before the Mac allows it (main.ts' quickAsk): locked, and no call at all */; at?: number /* D6: its last call */; asked?: Set<unknown> /* D6: the calls it made while locked, the only answers it gets */; ip?: string /* D6: the address its tunnel reported (a wrong PIN's log) */; view?: { tab: string | null; tabs?: string[]; focused: boolean; browse?: boolean; shown?: boolean; ws?: string | null } } // browse: the app's window, which has the agent browser; shown: its page is visible (a closed window is only hidden); ws: its selected workspace (null: a page over them, the Board's)
export const clients = new Set<Conn>()
let lastSize = { cols: 120, rows: 32 } // the newest client size: new tabs start at it

// ---------- persistence


// U10: a new install's defaults (an install from before keeps what it had): the base fetched from origin before a
// worktree, the row's next-step chip, memory compaction off until you turn it on (it sends text to Laki AI's model),
// and no macOS notification as a turn finishes (asks still notify; finishes are in Needs you); the edge glow while an
// agent waits, the floating windows kept out of screen recording. On a Mac its window is
// the Frosted design (Settings › Layout › Design: macOS's glass), set where the theme pair is
const NEW_DEFAULTS = { syncBase: 'origin', rowMarks: { step: true }, memoryCompact: { on: false }, notifyOn: { done: false }, wsTint: true, edgeGlow: true, hideFloats: true, railHide: ['board', 'browsers'] as string[], railColors: { schedules: 'red', desk: 'lime', ai: 'pink' } } as const // wsTint: a new install starts on Laki's theme (and Frosted on a Mac), where it's made to show
// an install from before hideSecrets, not asked yet (load): main.ts' one notice
export const askSecrets = { on: false }
export const askPty = { on: false } // R9: an install from before the pty host's default, asked once (main.ts)
export const askFrosted = { on: false } // a Mac's install from before Frosted, on Classic: the view's one banner (askFrosted)
// R7: the state's schema number, stamped as it's saved. One a newer Laki wrote (a higher v) is copied aside as
// state.json.v<N> before this one's first save, and the view says so (newerData): its fields this build doesn't know
// may not survive
export { STATE_V } // shared/update.ts' (Go back reads it too); 2: secret values out of it (envKeys.ts), their names null
let newerData: number | undefined
// load's steps out of Labs: Workflows and the rail's Terminal and Browser, then Notes, then My Desk (state.coreOn: how many ran)
const CORE_ON = [['workflows', 'railShells', 'railBrowsers'], ['notes'], ['desk']] as const
let copyLoaded: { at: number; why: string } | undefined
// R117: once a start, as its alerts are up (main.ts)
export const copySaid = () => copyLoaded && void Promise.resolve(alertShow({ title: 'Loaded from a copy', text: `Laki's state.json was ${copyLoaded.why}: this is its copy of ${new Date(copyLoaded.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}. What changed after that isn't in it.` }, 'notice', 'Laki')).catch(() => {})
export function load() {
  mkdirSync(runDir, { recursive: true, mode: 0o700 })
  // save()'s temp copies a killed daemon left (each save names its own; the one before 0.69 always state.json.tmp)
  for (const f of (() => { try { return readdirSync(dir) } catch { return [] } })()) {
    const m = /^state\.json(?:\.(\d+)\.[0-9a-f]{8})?\.tmp$/.exec(f)
    if (m && Number(m[1]) !== process.pid) rmSync(join(dir, f), { force: true })
  }
  const had = existsSync(statePath) || existsSync(statePath + '.bak') || backups().length > 0
  let from = statePath
  let lost = had && !existsSync(statePath) ? 'gone' : '' // R117: the newest copy that reads is loaded then too
  if (existsSync(statePath)) {
    try {
      state = readState(statePath)
    } catch (e) {
      // never start empty over it: the next save would write over every project, workspace and resume id
      const broken = `${statePath}.broken-${Date.now()}`
      renameSync(statePath, broken)
      log(`state.json unreadable (${(e as Error).message}): kept as ${broken}`)
      lost = `one Laki couldn't read${e instanceof StateBad ? ` (${e.message})` : ''}`
    }
    if (!lost) backupToday()
  }
  if (lost) {
    const c = newestCopy()
    if (c) state = c.state
    from = c?.file ?? ''
    if (c) copyLoaded = { at: c.at, why: lost }
    log(c ? `state.json ${lost === 'gone' ? 'is gone: ' : ''}loaded ${basename(c.file)}` : 'no backup reads: starting empty')
    setImmediate(saveNow) // the next start has a state.json
  }
  const v = Number((state as { v?: unknown }).v) || 0
  if (from && v > STATE_V) {
    newerData = v
    const aside = `${statePath}.v${v}`
    try {
      if (!existsSync(aside)) copyFileSync(from, aside), chmodSync(aside, 0o600)
      log(`state.json is v${v}, written by a newer Laki (this one knows v${STATE_V}): kept as ${aside}`)
    } catch (e) {
      log(`state.json.v${v}: ${(e as Error).message}`)
    }
  }
  if ((state.unsaved = rescueLook(state.unsaved))) log(`what the last stop couldn't save is in ${state.unsaved.file}: the window offers it`) // R6
  state.projects ??= []
  for (let no = shapeNo(state.settings); no; no = shapeNo(state.settings)) delete (state.settings as Record<string, unknown>)[no.key], log(`settings left out, ${no.why}`) // S82: else the window can't open
  state.workspaces ??= []
  busyLoad(from ? (() => { try { return statSync(from).mtimeMs } catch { return Date.now() } })() : Date.now()) // the agents' last stretch each: one open then closed at that save
  state.tabs ??= []
  state.schedules ??= []
  state.runs ??= []
  state.todos ??= []
  state.reminders ??= []
  state.flows ??= []
  onIconLook(changed), setIconLook(lookOf(state.settings)) // the UI kit's icons in an extension: the pack the app has (changed: Lucide's come a moment later)
  for (const [ws, g] of Object.entries(state.widgetGrants ?? {})) {
    const keep = g.filter(k => k.includes('#')) // an Always from before its hash (widgetTools.ts grantKey): asked again, once
    if (keep.length) state.widgetGrants![ws] = keep
    else delete state.widgetGrants![ws]
  }
  for (const p of state.projects) if (p.kind === 'shells' && p.name === 'Shells') p.name = 'Terminals' // its first name (0.7)
  // ponytail: a project's terminal from before `term` (0.25's builds), known by quickMake's name and its shells only; a renamed one stays a workspace
  for (const w of state.workspaces) if (w.term === undefined && w.kind === 'local' && /^terminal-\d+$/.test(w.id) && /^terminal \d+$/.test(w.name ?? '') && state.tabs.every(t => t.workspace !== w.id || t.kind === 'shell')) w.term = true
  for (const w of state.workspaces) if (w.csState === 'Creating') Object.assign(w, { csState: 'Failed', csError: 'Laki stopped while gh made it: delete this workspace (gh codespace list says whether one was left)' }) // csMake's, gone with it
  // memory's compaction, on by default since 0.29: a choice saved before keeps (0.24's `off`, then 0.25's switch, whose
  // off dropped the key); Settings now always saves `on`
  const mc = state.settings?.memoryCompact as { on?: boolean; off?: boolean } | undefined
  if (mc && typeof mc === 'object' && typeof mc.on !== 'boolean') ((mc.on = false), delete mc.off)
  // secret values out of state.json (envKeys.ts): read back from the Keychain; one still in it (state v1, a restored
  // backup) moved into the Keychain, then state.json and its dated copies saved without it, now. Before anything reads
  // them (the push's URL just below)
  if ((setHeadless(state.settings?.allowHeadless), envRestore(state))) setImmediate(() => (save(), scrubCopies())) // the ones you let be read with Laki closed known first (keychain.ts)
  const hook = state.settings?.webhook
  if ((hook?.format as string) === 'telegram') tgMigrate(hook!) // Settings › Telegram since 0.60: its token to the Keychain, off state.json
  else if (hook?.answer && hook.url && !answerOk(hook)) Object.assign(hook, { answer: false, answerOff: true }) // a public ntfy.sh topic's taps: off, Settings says why; a URL the Keychain didn't give this time: left as it is
  // .laki.json's trust: projects from before it keep working, trusted as their file is now (a host's as it's first read)
  if (!state.cfgTrust) for (const p of state.projects) if (!p.kind) p.trusted = p.host ? 'as-read' : cfgHash(fileCfg(p))
  state.cfgTrust = true
  // Check for updates (on unless false): one saved off before 0.33 is back on, once; turned off after that, it stays off
  if (!state.updatesOn && state.settings?.updateCheck === false) delete state.settings.updateCheck
  state.updatesOn = true
  // U1, U2: a new install starts small: the rail's Projects, Schedule, Workflows, My Desk, Notes, Terminal, More (Board, Browser), AI and Settings, no achievements game. LABS'
  // pages and buttons are saved off, each still its own switch (Settings › General › Pages; its Labs switch: all at
  // once). One from before keeps what it had: labs true, once. A test's daemon (dir.ts' inRig) leaves it all alone, the
  // tests being of those pages, unless LAKI_TEST_LEAN=1
  // R4: plan limits no longer ask the agents' usage endpoints unless set to true: an install from before that left one
  // unset hears it once (Settings › Resources' note), a new one never
  if (state.settings?.usageNote === undefined) state.settings = { ...state.settings, usageNote: had && ['claude', 'codex'].some(a => state.settings?.usage?.[a] === undefined) }
  // U13: What's new shows once a version (App's WhatsNew): a new install has seen its own, one from before U13 none
  if (state.settings?.seenVersion === undefined) state.settings = { ...state.settings, seenVersion: had ? '' : VERSION }
  // a new install keeps its worktrees out of Time Machine and Spotlight (backup.ts); one from before keeps them in (the
  // Disk page says how much they take). A test's daemon only with LAKI_TEST_LEAN=1: tmutil isn't a test's to run
  if (!had && process.platform === 'darwin' && state.settings?.tmExclude === undefined && (!inRig() || process.env.LAKI_TEST_LEAN === '1')) state.settings = { ...state.settings, tmExclude: true, spotlightExclude: true }
  // R9: a new install's terminals outlive the daemon (the pty host); one from before keeps what it had (off) and is
  // asked once (main.ts: askPty, ptyHostAsked). A test's daemon only with LAKI_TEST_ASK_PTY=1
  if (!had && state.settings?.ptyHost === undefined) state.settings = { ...state.settings, ptyHost: true, ptyHostAsked: true }
  // a tab's MCP file whose tab is gone (a daemon that died first): its env out of the data folder
  try {
    for (const f of readdirSync(join(dir, 'mcp'))) if (!state.tabs.some(t => `${t.id}.json` === f)) rmSync(join(dir, 'mcp', f), { force: true })
  } catch {}
  askPty.on = had && state.settings?.ptyHost === undefined && !state.settings?.ptyHostAsked && (!inRig() || process.env.LAKI_TEST_ASK_PTY === '1')
  // a new install hides secret-looking variables from agents (childEnv); one from before is asked once (main.ts:
  // askSecrets). A test's daemon neither, but with LAKI_TEST_LEAN=1 (a new install) or LAKI_TEST_ASK_SECRETS=1
  if (!had && state.settings?.hideSecrets === undefined && (!inRig() || process.env.LAKI_TEST_LEAN === '1')) state.settings = { ...state.settings, hideSecrets: true, hideSecretsAsked: true }
  askSecrets.on = had && state.settings?.hideSecrets === undefined && !state.settings?.hideSecretsAsked && (!inRig() || process.env.LAKI_TEST_ASK_SECRETS === '1')
  // a Mac's install from before Frosted, still on Classic: a banner asks once (the view's askFrosted, gone once answered
  // or the design changed). A test's daemon only with LAKI_TEST_ASK_FROSTED=1
  if (had) state.settings = { ...state.settings, ...(state.settings?.design === 'frosted' && { frostedAsked: true }) /* it has tried it */, ...lookDefaults(state.settings) }
  askFrosted.on = had && process.platform === 'darwin' && !state.settings?.frostedAsked && (!inRig() || process.env.LAKI_TEST_ASK_FROSTED === '1')
  // a new install's default profiles start claude and codex in their sandbox (presets); one from before keeps none. A
  // test's daemon, as with Labs below, only with LAKI_TEST_LEAN=1: the rest of the tests are of agents without one
  if (!had && state.settings?.sandboxNew === undefined && (!inRig() || process.env.LAKI_TEST_LEAN === '1')) state.settings = { ...state.settings, sandboxNew: true }
  if (state.settings?.labs === undefined && (!inRig() || process.env.LAKI_TEST_LEAN === '1'))
    state.settings = { ...state.settings, labs: had, ...(!had && { ...Object.fromEntries(LABS.map(k => [k, false])), achievements: { off: true }, theme: 'laki', themeAuto: true, themeLight: 'laki-light', themeDark: 'laki', ...(process.platform === 'darwin' && { design: 'frosted', diffLook: 'quiet', frostedAsked: true }), motion: 'high', ...NEW_DEFAULTS }) } // B2: Laki's own theme pair, light or dark as the system is, with its orange (macOS's accent color is a click away in Appearance), on a Mac the Frosted design and its Quiet diffs
  // pages out of Labs, now core: an install that saved them off (a new install's Labs off, or a switch) has them on once,
  // each step once; after that each switch is the user's
  const ran = state.coreOn === true ? 1 : state.coreOn || 0
  if (state.settings) for (const k of CORE_ON.slice(ran).flat()) if (state.settings[k] === false) delete state.settings[k]
  state.coreOn = CORE_ON.length
  slugActions() // actions from before slugs
  wsProxyOn() // F5: workspace addresses listen before a tab starts
}

export const machine: { load?: MachineLoad } = {} // #1: resources.ts loadTick's, while the Mac is short on memory or overloaded
// Recording mode hides it (a private workspace, or one of a private project), as phone.ts' hidden
export const recHidden = (id: string) => (w => !!w && !!state.settings?.recording && (!!w.private || !!state.projects.find(p => p.id === w.project)?.private))(state.workspaces.find(x => x.id === id))
// secret env values the Keychain didn't give as Laki started (envKeys.ts): asked again as an app window connects or
// comes to the front (main.ts), a minute apart at most; the view's envUnread while any still waits
let envTried = 0
export function envAgain(now = Date.now(), force = false) {
  if (!envUnread() || (!force && now - envTried < ENV_AGAIN)) return
  envTried = now
  const r = envRetry(state)
  if (!r.got) return
  log(`env: ${r.got} secret value${r.got > 1 ? 's' : ''} read from the Keychain now${r.left ? `, ${r.left} still not` : ''}`)
  // the live tabs whose env has one of them (each started without it): Restart tab; shared MCP servers whose env
  // changed: started again (main.ts' envHooks.back: mcpShare)
  for (const t of state.tabs) if ((s => s && !s.exited)(sessions.get(t.id)) && r.keys.some(k => keyIn(t, k))) rtOf(t.id).staleSecrets = true
  envHooks.back?.()
  changed()
}
export const envHooks: { back?: () => void } = {}
// a secret's key (envKeys.ts spots) in a tab's env: global, its project's, its profile's, an MCP server its agent has
function keyIn(t: Tab, k: string) {
  const ws = state.workspaces.find(w => w.id === t.workspace)
  const mcp = (name: string) => t.kind === 'agent' && mcpOf(t).some(m => m.name === name)
  let m: RegExpExecArray | null
  if ((m = /^env:project:([^:]+):mcp:(.+):[^:]+$/.exec(k))) return ws?.project === m[1] && mcp(m[2])
  if ((m = /^env:project:([^:]+):[^:]+$/.exec(k))) return ws?.project === m[1]
  if ((m = /^env:profile:(.+):[^:]+$/.exec(k))) return t.kind === 'agent' && (t.profile ?? t.preset) === m[1]
  if ((m = /^env:mcp:(.+):[^:]+$/.exec(k))) return mcp(m[1])
  return /^env:[^:]+$/.test(k)
}
// Restart tab (the tab bar's, on staleSecrets): started again now with them, an agent's chat resumed; a turn at work or
// a question open: not now (it says so)
export async function secretsRestart(p: { tab: string }) {
  const t = findTab(p.tab)
  const busy = () => { if (rtOf(t.id).status !== 'idle' || asking(t.id)) throw new Error(`${t.name} is at work: restart it once it's done`) }
  busy()
  const cwd = await shellCwd(t.workspace, t.id) // R161: a shell back in its folder
  busy()
  if (!state.tabs.includes(t)) throw new Error(`no tab ${p.tab}`) // closed meanwhile
  spawnTab(t, { resume: t.kind === 'agent', ...(cwd && { cwd }) })
  changed()
  return { ok: true }
}
const ENV_AGAIN = Number(process.env.LAKI_ENV_AGAIN_MS) || 60_000
onKeys(() => envAgain(Date.now(), true)) // a wrapped value the app unwrapped now (keychain.ts): its tabs' env filled at once
export const freeBytes = (at: string) => {
  try {
    while (!existsSync(at) && dirname(at) !== at) at = dirname(at) // a folder not made yet: its volume is its nearest one's
    const s = statfsSync(at)
    return s.bavail * s.bsize
  } catch {
    return undefined // no answer: not a reason to refuse
  }
}
// before a worktree is made or files copied into one: under 500 MB free it would likely stop halfway
export const DISK_FLOOR = 500e6
export function roomFor(at: string, what: string) {
  const free = inRig() && existsSync(join(dir, 'test-disk-full')) ? 0 : freeBytes(at)
  if (free !== undefined && free < DISK_FLOOR) throw new Error(`the disk has ${Math.round(free / 1e6)} MB free: not enough to ${what}. Free some space (Settings › Resources shows what Laki holds), then try again`)
}
// a tab's use (usedAt) on disk at most USED_SAVE behind: a crash (the battery out, no shutdown to save it) finds the
// agents you used lately and restoreAll brings them back at once, not asleep as unused since some older save
const USED_SAVE = Number(process.env.LAKI_USED_SAVE_MS ?? 60_000)
export const used = (tab: Tab, now = Date.now()) => void ((tab.usedAt = now), now - lastSaved() >= USED_SAVE && save())

// ---------- hooks: how agents report their state (absolute paths: they run from any shell)

const here = dirname(fileURLToPath(import.meta.url))
const cliPath = [join(here, 'cli.js'), join(here, '../cli/main.ts')].find(p => existsSync(p))!
// node (or Electron as node: the bundle's helper when it has one, helper.ts) + the CLI script: the launchers on PATH, the
// skills', laki mcp's, an extension's $LAKI_CLI
export const cliArgv = [helperBin(process.execPath, existsSync), ...process.execArgv.filter(a => a.startsWith('--experimental') || a === '--no-warnings'), cliPath]
export const cliEnv = process.versions.electron ? ['ELECTRON_RUN_AS_NODE=1'] : []
export const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`
export const ENV_KEY = /^[A-Za-z_][A-Za-z0-9_]*$/ // what an env var's name may be (settings, projects, a host's script)
// `laki hook` as its own script (cli/hook.ts: conn.ts only, 2-3x quicker to start than the whole CLI), else the CLI's
const hookPath = [join(here, 'hook.js'), join(here, '../cli/hook.ts'), cliPath].find(p => existsSync(p))!
const hookArgv = [...cliArgv.slice(0, -1), hookPath] // on the CLI's binary: the bundle's helper when it has one
const hookCmd = (st: string) => [...cliEnv, ...hookArgv.map(q), 'hook', st].join(' ')

// where an agent's hook files are, and the command its hooks run (`<argv> hook <state>`): this Mac's `laki hook`, or
// an SSH host's script (hostHooks)
export const roomHooks: { answering?: (room: BotRoom) => string[]; result?: (group: string, bot: string, m: { text: string; ws: string[]; why?: true }) => void } = {} // A77, A113: botRooms.ts'
export type Hooks = { dir: string; argv: string[]; cmd: (st: string) => string }
export const localHooks: Hooks = { dir, argv: ['/usr/bin/env', ...cliEnv, ...hookArgv], cmd: hookCmd }

// claude's settings files, one per mix of a tab's switches (claude takes one --settings): fast (fastMode), gated (an
// extension's tool gate was on as the tab started: its PreToolUse hook is waited for, as it may answer). Else this Mac's
// PreToolUse and PostToolUse hooks run in the background ("async": claude doesn't wait for them, a tool call spared
// two starts of laki hook); they say when they started (hook.ts' at), and the daemon takes no state from one older than
// a newer hook's (turn). A gate turned on later reaches a tab as it restarts. A host's are waited for (its script sends
// no time)
// sandbox: the profile's Sandbox switch, claude's own sandbox on (its Bash commands write only in the folders it works
// in: the worktree, and the repo's git folder through --add-dir, agentCmd), with Laki's laki CLI outside it (it talks to
// the daemon on 127.0.0.1) and nothing asked for a sandboxed command
export const claudeFile = (o: { fast?: boolean; gated?: boolean; sandbox?: boolean }) => `claude-settings${o.fast ? '-fast' : ''}${o.gated ? '-gated' : ''}${o.sandbox ? '-sandbox' : ''}.json`

// how an agent's hooks reach `laki hook`: claude's settings files, opencode's plugin, pi's extension (by their path in h.dir)
export function hookFiles(h: Hooks): Record<string, string> {
  const c = (st: string, matcher?: string, bg = false) => [{ ...(matcher ? { matcher } : {}), hooks: [{ type: 'command', command: h.cmd(st), timeout: 5, ...(bg && { async: true }) }] }]
  const local = h === localHooks
  const settings = (gated: boolean) => ({
    hooks: {
      SessionStart: c('start'),
      UserPromptSubmit: c('running'),
      PreToolUse: c('running', '*', local && !gated),
      PostToolUse: c('running', '*', local),
      PostToolUseFailure: c('running', '*', local), // a command that failed: its sandbox's words (sandboxStop) give the tab its boxed; C20: every tool's, for tool.result
      // permission prompts and questions, not the 60s idle reminder
      Notification: c('waiting', 'permission_prompt|elicitation_dialog|elicitation_url_dialog|agent_needs_input'),
      // a permission ask as it's shown, with the tool and its input (turn: the tab's perm); laki hook prints nothing for
      // it, so claude asks in its own menu as before. ponytail: a host's Write sends its whole file through the terminal
      PermissionRequest: c('waiting', '*'),
      // #1: an MCP server's form or link: a card while laki hook waits for it (elicitWait); this Mac's only (a host's
      // script sends nothing back)
      ...(local && { Elicitation: [{ hooks: [{ type: 'command', command: h.cmd('elicit'), timeout: ELICIT_HOOK_S }] }] }),
      Stop: c('idle'),
      TeammateIdle: c('team', undefined, local), TaskCreated: c('team', undefined, local), // an agent team's teammates idle or at work (team.ts)
      StopFailure: c('failed'),
      PreCompact: c('compacting'), // a long chat summed up (auto or /compact): the tab says so until the next hook
    },
    // Progress on tabs, and the Laki note's rename and PR of its own workspace: claude runs them without asking each time
    // (this Mac's CLI only: a host has none)
    ...(h === localHooks && { permissions: { allow: [`Bash(${LAKI_CLI} progress:*)`, `Bash(${LAKI_CLI} rename .:*)`, `Bash(${LAKI_CLI} pr .:*)`, `Bash(${LAKI_CLI} memory add .:*)`, `Bash(${LAKI_CLI} memory rm .:*)`] } }),
    // claude's own numbers (meters.ts' status line): Laki's script keeps them, then runs yours. Over a project's own
    // statusLine (--settings wins); this Mac's only: a host can't reach the daemon's files
    ...(h === localHooks && statusOn() && { statusLine: { type: 'command', command: q(statusSh), padding: 0 } }), cleanupPeriodDays: Math.max(1, Math.round(Number(state.settings?.chatKeepDays) || CHAT_KEEP_DAYS)), ...(state.settings?.thinking !== false && { showThinkingSummaries: true }) /* settings.thinking: its thinking said in its transcript (share.ts chatOf); a claude too old to know the key ignores it */, // its transcripts' days (claude's 30 by default): the Reader, resume and search read them
  })
  // S12, S6: Laki's data folder isn't a sandboxed claude's to read (daemon.json's token, the phone's tap-key, Laki AI's
  // key, state.json, accounts, the pty host's pty.json and socket): its Bash commands (denyRead, the narrower allowRead
  // wins) and its Read tool (deny rules: an allow can't carve one out, so each entry but the allowed by name). Allowed
  // back: pasted images and files, secrets you gave (laki secret's files), the storage folders and worktrees when they're
  // in it (its own cwd). Its laki calls and hooks run outside the sandbox, with its tab's token and key. ponytail: every
  // workspace's secrets, storage folder and worktree (one settings file for all), and the Read tool's list is the folder's entries as the file is written
  // (DATA_SECRETS for ones made later); claude's sandbox only (codex's workspace-write reads everything)
  const allow = [join(dir, 'images'), join(dir, 'files'), join(dir, 'ws-secrets'), storageRoot(), join(dir, 'worktrees')].filter(d => d.startsWith(`${dir}/`))
  const sock = ptySock().startsWith(`${dir}/`) ? [] : [ptySock()]
  const hidden = [...new Set([...DATA_SECRETS, ...(() => { try { return readdirSync(dir) } catch { return [] } })()])].map(n => join(dir, n)).filter(f => !allow.some(a => f === a || a.startsWith(`${f}/`)))
  const box = { sandbox: { enabled: true, autoAllowBashIfSandboxed: true, excludedCommands: ['laki *', ...(local ? [`${LAKI_CLI} *`] : [])], ...(local && { filesystem: { denyRead: [dir, ...sock], allowRead: allow } }) } }
  const boxed = (gated: boolean) => ({ ...box, ...(local && { permissions: { ...settings(gated).permissions, deny: [...hidden, ...sock].sort().flatMap(f => [`Read(/${f})`, `Read(/${f}/**)`]) } }) })
  const two = [false, true]
  const claude = Object.fromEntries(two.flatMap(fast => two.flatMap(gated => two.map(sandbox => [claudeFile({ fast, gated, sandbox }), JSON.stringify({ ...settings(gated), ...(fast && { fastMode: true }), ...(sandbox && boxed(gated)) }, null, 2)]))))
  return {
    ...claude,
    'opencode/plugin/laki.js': OPENCODE_PLUGIN.replace('HOOK', () => JSON.stringify(h.argv)),
    'pi/laki.js': PI_EXTENSION.replace('HOOK', () => JSON.stringify(h.argv)), 'cursor-plugin/.cursor-plugin/plugin.json': CURSOR_PLUGIN, 'cursor-plugin/hooks/hooks.json': cursorHooks(h.cmd('cursor')), // cursor-agent's: --plugin-dir (agentCmd)
  }
}

// ---------- the laki command in any shell (Settings › General › Command line): cliLauncher.ts
export { cliInstall, cliRefresh, cliRemove, cliState } from './cliLauncher.ts'

// /laki:new in claude tabs: a plugin Laki loads with --plugin-dir (agentCmd; this Mac's only: a host has no laki CLI),
// its commands: new, a new session for a task: a new workspace in this project (laki new .) with the agent named; and
// those other modules add (pluginFiles: skill.ts' /laki:extension, the extension guide, which core can't import)
export const LAKI_CLI = `/usr/bin/env ${[...cliEnv, `LAKI_HOME=${dir}`, ...cliArgv].map(q).join(' ')}`
export const pluginFiles: (() => Record<string, string>)[] = []
export const claudePlugin = (): Record<string, string> => ({
  ...Object.assign({}, ...pluginFiles.map(f => f())),
  'claude-plugin/.claude-plugin/plugin.json': JSON.stringify({ name: 'laki', description: "Laki's commands for its tabs: /laki:new, /laki:extension, /laki:orchestrate", author: { name: 'Laki' } }, null, 2),
  'claude-plugin/commands/new.md': `---
description: A new Laki session for a task, in a workspace of its own in this project, with codex, claude or another agent
argument-hint: <the task> [with codex | claude | gemini | grok | opencode | pi]
allowed-tools: Bash(${LAKI_CLI} new:*)
---
Start a new Laki session for this request: $ARGUMENTS

A session is a new workspace in this project (a git worktree of its own on a new branch; in a folder that isn't git,
another session in it) with an agent started on the task. This session goes on as it is: don't do the task here.

1. The agent: the one the request names (claude, codex, gemini, grok, opencode, pi or cursor); none named: claude.
2. The prompt: the task as the new agent needs it without this conversation: what to do, the files and facts from
   here that matter, how to tell it's done. Leave out the agent's name and "start a new session".
3. Run it, one command (the prompt in single quotes, each ' in it written as '\\''):

       ${LAKI_CLI} new . --preset <agent> --prompt '<prompt>'

   \`--name <short-name>\` names the workspace, \`--base <branch>\` starts it from another branch. PRs and issues
   the prompt names are only its related links (it came from them; its own PR, once it opens one, is its PR). A
   session about a PR without changing it (a review): \`--link <url>\` makes that PR its PR; working on the PR's own
   branch: \`--pr <url>\`.
4. Say in one line what it made: the workspace id it printed, and the agent.
`,
})

// the storage folder, for the start note and the laki skill (skill.ts): files, and links to what an agent publishes
export const STORAGE_NOTE = storageNote() // F14: shared/storage.ts, from its table of kinds

// What Laki is and what its CLI does for an agent (a preset's laki, unset: on): told to claude and codex at every start
export const LAKI_NOTE = () =>
  `You run in a tab of Laki, an app that runs coding agents side by side, each task in a workspace of its own (a git worktree or a folder). Its CLI is \`${LAKI_CLI}\`, \`laki\` below (\`laki help\` lists it all); \`.\` is your workspace ($LAKI_WORKSPACE). Use it when it helps, quietly:
- \`laki rename . "<a few words>"\`: name the workspace after its task once the task is clear (the user sees the name in Laki's sidebar). A name the user gave it stays (Laki refuses yours): rename it then only when they ask, with \`--asked\` (Laki has them confirm it).
- \`laki pr . <url|number>\`: make the pull request you opened or work on this workspace's PR, when it isn't one on this branch (a PR of this branch, once pushed, is its PR on its own).
- \`laki new . --prompt '<task>'\`: hand a separate task to another agent, in a new workspace (PRs the prompt names are only its related links; \`--link <url>\`: the PR it's about, as for a review).
- \`laki browser open /path\`, \`laki browser screenshot\`: look at the app the workspace serves on $PORT.
- \`laki guide workflow|diagram|brainstorm|browser|ui|show\` (MCP: laki_guide): the format, before you write a workflow, a diagram or a brainstorm's files, drive the browser, or put a laki-ui block in your answer.
- Helpers: a quick review or idea, \`laki ask @<name>\` (one answer); going on with a helper you opened, \`laki tab . --reuse --preset <p> --name <n> --prompt …\` (an idle or asleep one gets it); a new tab only for parallel work. \`laki sleep <tab>\` puts a helper you opened to sleep once it's done.
- \`laki name <name>\`, \`laki agents\`, \`laki ask @<name> "<question>"\` (prints its reply), \`laki send @<name> "<text>"\`: talk to other agents in Laki by name, when the user asks you to work with them.
- When you name a file in an answer (a screenshot, an image, code), write its path relative to the workspace's root (\`site/og.png\`, not \`og.png\`) or in full: Laki previews pictures and opens files from the paths in your answers.
- A file to upload in a web page (Claude in Chrome's file_upload, Playwright's browser_file_upload) must be inside your workspace: copy one from elsewhere in first (\`cp <path> .\`, kept out of commits), then upload it, rather than posting without it or asking the user to attach it.
- \`laki open <file>[:line]\`: show the user a file of your workspace beside your tab in Laki, scrolled to that line (\`laki open src/app.ts:42\`).
- \`laki show "<what to look at>" --open <folder|file|url>\`: a card under your tab in Laki with a button that opens it (a folder in Finder, a file in its app, a page in the browser), instead of asking the user to run \`open …\`; \`--open\` again for more (4 at most). They asked to see it: \`laki show --view <file>\` opens it in Laki now; away from the Mac: \`laki phone send <file> --caption "…"\` sends it to their phone.
- ${STORAGE_NOTE}${widgetTools().length ? TOOLS_NOTE : ''}`
// the user's extensions give tools (an action's tool): said only while one is on
const TOOLS_NOTE = `
- \`laki widget tools\`: tools the user's Laki extensions give you (a deploy, a ticket, a note…) and when to use them; \`laki widget tool <id> <action> '<json>'\` runs one (Laki may ask the user first). MCP: their ext_ tools.`

// codex's own developer_instructions (its config.toml): -c would replace them, so Laki's note isn't given then.
// ponytail: a line match, any table, CODEX_HOME from this process (a preset's env may point elsewhere)
export const codexOwn = () => {
  try {
    return /^\s*developer_instructions\s*=/m.test(readFileSync(join(process.env.CODEX_HOME || join(homedir(), '.codex'), 'config.toml'), 'utf8'))
  } catch {
    return false
  }
}

// Progress on tabs (settings.progress): told to claude and codex at every start, since the laki skill loads only for
// Laki's own tasks
export const PROGRESS_NOTE = () =>
  `You run in a Laki tab that shows how far along you are. While you work on a task, about every 20-30 seconds of work, run \`${LAKI_CLI} progress <0-100> "<what you're on>"\`: your estimate of the whole task, not the step (weigh the steps by how long they take), never going back down, 100 when it's done. Skip it for a quick answer.`

export function writeHooks() {
  for (const [f, text] of Object.entries({ ...hookFiles(localHooks), ...claudePlugin() })) {
    mkdirSync(dirname(join(dir, f)), { recursive: true })
    writeFileSync(join(dir, f), text)
  }
  writeFileSync(statusSh, STATUS_SH)
  chmodSync(statusSh, 0o755)
}

const ARGS_REFUSED = /cannot be used with|cannot be used multiple times|unexpected argument|unknown option|unrecognized (option|argument)|error: unknown/i

// ---------- view and events

export const rtOf = (id: string) => {
  let r = rt.get(id)
  if (!r) rt.set(id, (r = { status: 'idle', done: false }))
  return r
}
// a tab's turn as its hooks (or screen) last said: workflows' agent blocks read it
export const tabStatus = (id: string): Status => rt.get(id)?.status ?? 'idle'

// an agent whose turns Laki follows: by its hooks (HOOKED), or by its screen (sweepRunning)
export const tracked = (t: Tab) => t.kind === 'agent' && (isAgent(t.preset) || t.preset === 'acp')
// a hook, notify or plugin says when a turn ends (Runtime.hooked: one came); the rest by OSC 7501 or their screen
export const HOOKED = new Set(['claude', 'codex', 'opencode', 'pi', 'cursor'])
// BUSY: what an agent shows while it works, on screen or in its window title (shared/screens.ts, with the other words
// read off a screen): a quiet screen without it means the turn is over; ASKS: grok's title while a permission prompt waits
const QUIET = Number(process.env.LAKI_QUIET_MS) || 4000 // a turn with no hook: idle this long after its last output (tests' shorter)

declare const __BUILT__: string | undefined // electron.vite.config.ts' define: the build's time (none run from source)
const BUILT = typeof __BUILT__ === 'string' ? __BUILT__ : undefined

// Update when idle (Settings › Updates, laki update --when-idle, MCP's laki_update_when_idle): kept here, so it outlives
// the app's restart. The app downloads the release, installs it once no agent works or asks (`by`, the agent that
// asked, aside: its turn goes on, this daemon outlives the app), then restarts this daemon, if it's older, once none
// works or asks at all. In memory: it ends with this daemon (the restart it asked for)
let updateIdle: { at: number; by?: string } | undefined
export function updateWhenIdle(o: { on?: boolean; caller?: { ws?: unknown; tab?: unknown } }) {
  updateIdle = o.on === false ? undefined : { at: Date.now(), ...(agentCaller(o.caller) && typeof o.caller?.tab === 'string' && { by: o.caller.tab }) }
  log(updateIdle ? `update when idle${updateIdle.by ? ` (asked by ${updateIdle.by})` : ''}` : 'update when idle: off')
  changed()
  return updateIdle ?? null
}

// How long a turn usually takes: a clean end's working time (its asks' waits out), kept per project and profile when it
// ran USUAL_MIN or more, the newest USUAL_KEEP (state.turnTimes); a running tab's view carries their usual (nextStep.ts)
const turnKey = (t: Tab) => `${state.workspaces.find(w => w.id === t.workspace)?.project ?? ''}\t${t.profile ?? t.preset ?? ''}`
function turnTook(tab: Tab, sec: number) {
  if (!tracked(tab) || !(sec >= USUAL_MIN)) return
  const list = ((state.turnTimes ??= {})[turnKey(tab)] ??= [])
  list.push(Math.round(sec))
  list.splice(0, Math.max(0, list.length - USUAL_KEEP))
  save()
}

// a tab's status now: asleep, exited, its agent's (hooks), a script's, a shell's (its agent's, or busy)
export function statusOf(t: Tab): Status {
  const s = sessions.get(t.id)
  if (asleep.has(t.id)) return 'idle'
  if (!s || s.exited) return 'exited'
  if (tracked(t)) return rtOf(t.id).status
  if (t.kind === 'script' || s.plain !== undefined) return s.plain !== undefined ? 'waiting' : 'running' // U378
  return shellAgents.get(t.id)?.status ?? (busyShells.has(t.id) ? 'running' : 'idle')
}

// what a status means for a tab's times, noted as the view sees it: every change of status comes with changed(), which
// builds a view within 30 ms. A turn's start (runAt), its idle and wait since, its estimate gone as it ends, its next
// wait or end pushed again once it runs
function noteStatus(t: Tab, status: Status) {
  const r = rtOf(t.id)
  if (status === 'exited' || (status === 'running' && r.idleAt !== undefined)) (r.progress = undefined), r.plan && (r.plan.stale = true) // F46: kept past its turn's end, till its next prompt (or its end); its plan an earlier turn's then
  if (status === 'running' || status === 'waiting') r.runAt ??= Date.now()
  else r.runAt = undefined
  if (status === 'idle') r.idleAt ??= Date.now()
  else r.idleAt = undefined
  if (status === 'waiting') r.waitAt ??= Date.now()
  else r.waitAt = undefined
  if (status === 'running') pushed.delete(t.id)
}

// a tab as the view has it, from its record and its runtime; nothing changed. The fields' order is the JSON's (the
// renderer and test/view-snapshot.test.ts compare it)
export function tabView(t: Tab, status: Status): TabView {
  const s = sessions.get(t.id)
  const r = rtOf(t.id)
  const sleeping = asleep.has(t.id)
  const waiting = status === 'waiting', idle = status === 'idle'
  const menu = waiting && s ? s.ask(shellAgents.has(t.id)) : undefined
  const asked = menu && r.perm ? { ...menu, ...r.perm } : menu
  const guard = asked && waitKind({ ask: asked, planAsk: r.planAsk, secret: r.secret, elicit: r.elicit }) === 'perm' ? guardFor(asked) : undefined // S60
  const injected = asked?.tool === 'Bash' && !!s && looksInjected(s.screenText(60), asked.cmd ?? asked.what) // S56: untrusted words just before it: said on its card, no standing choice for this one (Allow, Deny and saved rules stay)
  const ask = guard || injected ? { ...asked!, ...(guard && { guard }), ...(injected && { injected: true as const, options: asked!.options.filter(o => !standing(o.label)) }) } : asked
  // usedAt: restoreAll's, moved by every hook: not the view's (a tool call would send one)
  const u = status === 'running' && tracked(t) ? usual(state.turnTimes?.[turnKey(t)] ?? []) : undefined
  const planOn = state.settings?.livePlan !== false
  const looping = status === 'running' ? r.loop : undefined // the same command failing: Needs you's while it runs
  const its = delegated(t) // A132: its bot hears its turns' ends: not finished for you
  const signedOut = signedOutView(r)
  const done = r.done && (!its || signedOutNow({ signedOut })) // signed out: only you can sign in, from the Inbox too
  const needAt = waiting ? r.waitAt : idle && t.riskHeld ? t.riskHeld.at : done && idle ? r.idleAt : looping?.since
  const mcpAuth = (a => a?.names.length ? { names: a.names, ...(a.login && { login: a.login.name }) } : undefined)(r?.mcpAuth) // the servers waiting, the one whose login runs (mcpAuth.ts)
  const card = cardOf(t.id)
  const share = shareLink(t.id)
  const hookless = deafOf(t.id) // hooks not heard (hookTick)
  return { // its record, less what's the daemon's own
    ...t, flying: undefined, wants: undefined, asked: undefined,
    ...(u && { usual: u }),
    usedAt: undefined,
    bgTold: undefined,
    draft: undefined,
    // what it may do, and what holds it
    ...(r.allowed && { allowed: r.allowed }),
    ...(r.held && waiting && { held: r.held }),
    ...(waiting && limitUp(t.id) && { limitUp: limitUp(t.id) }),
    ...(t.draft && { drafted: true }),
    ...(uncovered(t) && { ungated: true }),
    ...(r.staleSecrets && status !== 'exited' && { staleSecrets: true }),
    ...(signedOut && { signedOut }),
    ...(mcpAuth && { mcpAuth }),
    ...(r.failed && idle && !r.signedOut && { failed: r.failed }),
    ...(wakeOffered(t.id) && { woke: true as const }), // a turn left quiet by the Mac's sleep: Continue offered (wakeOffer.ts)
    ...(r.unresumed && { failed: `Didn't resume after the restart: ${r.unresumed}` }), // a Needs you card, exited as it is
    ...(busyShells.get(t.id) && { front: busyShells.get(t.id) }), ...(state.settings?.ptyHost && sessions.has(t.id) && !(sessions.get(t.id)!.pty instanceof HostPty) && { inDaemon: true as const }),
    ...(rt.get(t.id)?.ended && { ended: true as const }), // F117
    ...(state.settings?.sayTools === 'on' && rtOf(t.id).status === 'running' && rtOf(t.id).inTool && rtOf(t.id).tool && { tool: rtOf(t.id).tool }), // C41
    ...(tracked(t) && half.has(t.id) && { typing: halfTyped(t.id) }), ...(steerable(t) && { steers: true }), // a message sent mid-turn goes into it (send's steer), not the queue: the Reader's Send says which
    ...(c => c && { capHold: c })(capHold(t)), ...netView(t), ...(r.stuck && { stuck: r.stuck }), ...(r.bgHold && { bgHold: r.bgHold.at }), ...(r.askedFiles && { askedFiles: r.askedFiles }),
    ...(looping && { loop: looping }),
    ...(r.boxed && (waiting || idle) && { boxed: r.boxed }), ...(r.aliasPerm && status !== 'exited' && { aliasPerm: r.aliasPerm }),
    // claude's permission mode, while it runs
    ...(t.preset === 'claude' && status !== 'exited' && !sleeping && r.mode && {
      mode: r.mode,
      ...(r.modeUnknown && { modeUnknown: true }),
      bypassNo: bypassNo(t),
    }),
    ...(card && { card }),
    // its status and turn
    status,
    code: s?.exited && !sleeping ? s.exitCode : undefined,
    done,
    ...(its && { delegated: true as const }),
    limit: r.limit,
    ...(r.limit && !!t.preset && RESET_AGENTS.includes(t.preset) && !state.workspaces.find(w => w.id === t.workspace)?.host && (n => n && { resets: n })(resetsSeen(t.preset, accountNamed(accountFor(t, presetOf(t)?.account))?.dir))), // this Mac's account: a host's tab signs in there
    last: r.last,
    runAt: r.runAt,
    ...(needAt && { needAt }),
    ask,
    ...(sleeping && { asleep: true }),
    ...(queued.has(t.id) && !dormant.has(t.id) && { queued: true }),
    ...(r.progress && { progress: r.progress }),
    ...(r.compacting && status === 'running' && { compacting: true }), ...(r.phase && status === 'running' && { phase: r.phase }), ...(r.mcpNow && status === 'running' && { mcpNow: r.mcpNow }), ...(r.team && status === 'running' && { team: r.team }),
    ...(r.suggest && idle && { suggest: r.suggest }),
    // what it left: a secret asked for, its changes, its marks, its plan
    ...(r.secret && { secret: r.secret }),
    ...(r.elicit && { elicit: r.elicit.view }),
    ...(r.changes && { changes: r.changes }),
    ...(r.marks?.length && { marks: r.marks.map(({ data: _, ...m }) => m) }),
    ...(r.plan && planOn && { plan: r.plan }),
    ...(r.planAsk && waiting && planOn && { planAsk: r.planAsk }),
    // a shell's agent, a shared view, the meters
    ...(shellAgents.has(t.id) && { runs: shellAgents.get(t.id)!.agent }),
    ...(share && { share }),
    ...meterView(t),
    ...(hookless && { hookless }),
  }
}

// its setup tab's last lines while setup runs (the agent tab's SetupStrip), sent at most 2 a second (spawnTab's onOutput)
const setupTail = (w: Workspace) => (t => t && { tab: t.id, lines: (sessions.get(t.id)?.screenText(4) ?? '').split('\n').map(l => l.trimEnd()).filter(Boolean).slice(-4) })(state.tabs.findLast(t => t.workspace === w.id && t.kind === 'setup'))
let setupSent = 0
// a workspace as the view has it: its record and what the scans found.
function wsView(w: Workspace, c = projectConfig(w), proj = state.projects.find(p => p.id === w.project), wsTabs?: readonly TabView[]) {
  const portNames = c.ports && typeof c.ports === 'object' ? Object.fromEntries(Object.entries(c.ports).filter(([, v]) => typeof v === 'string')) : undefined // a repo's file: strings only
  const ticket = ticketOf(w.id)
  return {
    ...wsOut(w),
    ...(aheadOf(w.id) && { remoteAhead: aheadOf(w.id) }),
    ...(s => s && { ship: s })(shipNow(w.id)), // V106
    ...(!w.muted && (proj?.muted ? { muted: true, mutedBy: 'project' as const } : botQuiet(w, wsTabs) && { muted: true, mutedBy: 'bot' as const })), // Mute project, a bot's (phone.ts botQuiet): every check of a workspace's muted holds
    spend: capView(w, wsTabs, proj),
    cost: wsCost(w, wsTabs, proj),
    ...(s => ({ setup: s, setupTail: s ? setupTail(w) : undefined }))(fresh(`setup|${w.id}`, FRESH, () => existsSync(setupMarker(w)))),
    // what runs there
    ports: ports.get(w.id) ?? [], // $PORT, while something of its own listens there (F95)
    procs: procs.get(w.id),
    portNames,
    url: wsProxyUrl(w), // F5: <ws>.<project>.localhost (wsProxy.ts)
    tunnels: tunnelsOf(w.id),
    pr: prs.get(w.id), prNone: prNone.get(w.id),
    run: !!c.run,
    scripts: RUN_SCRIPTS.filter(k => typeof c[k] === 'string' && c[k].trim()),
    // what the scans found: its diff's size, a broken worktree, the radar, the Done check, its proof, annotations
    stat: stats.get(w.id),
    broken: broken.get(w.id), gitOp: gitOps.get(w.id), gating: gatingOf(w.id), // a paused rebase, merge, cherry-pick or revert (pr.ts)
    overlaps: collisions.get(w.id),
    check: checks.get(w.id),
    proof: proofs.get(w.id),
    annotAt: annotAt.get(w.id), envMissing: envMissingOf(w.id) /* F119 */, copied: copiedOf(w.id), // copied.ts: copied files the checkout changed since
    // its storage folder's files and links, the viewer's keys
    artifacts: artifacts.get(w.id),
    links: links.get(w.id), canvas: canvases.get(w.id), // #8: its canvas's frames
    artKey: urlKey(`artifact:${w.id}`),
    ...(pageable(w) && { wtKey: urlKey(`worktree:${w.id}`) }),
    pending: w.pending && pendingView(w.pending), left: idleLeft(w), // F65
    ...(ticket && { ticket }),
  }
}

// a project as the view has it: a Terminals or Browsers one as it is; else what it waits on, its setup script, GitHub,
// and (B6) the memory and notes in its checkout
// #5: a project's picture for its badge (picture.ts' pictureIn: the best logo, icon or favicon in its folder), a plain
// folder's too, read again when its file's mtime changes (none found: the folder's own, a file added at its root).
// ponytail: a logo added in public/ to a project that had none shows after a restart
const pictures = new Map<string, { url: string; file: string; mtime: number }>()
const mtimeOf = (f: string) => statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0
export function pictureOf(p: Project) {
  if (p.host || p.kind) return ''
  const had = pictures.get(p.path) // by its folder: an id is given again to the next project of that name
  if (!mayRead(p.path) || (had && mtimeOf(had.file) === had.mtime)) return had?.url ?? ''
  const at: { file?: string } = {}
  const url = pictureIn(p.path, at)
  const file = at.file ?? p.path
  pictures.set(p.path, { url, file, mtime: mtimeOf(file) })
  return url
}
function projectView(p: Project, cfg?: ProjectConfig) {
  if (p.kind) return p
  const may = mayRead(p.path), disk = <T>(what: string, read: () => T, none?: T) => (may ? fresh(`${p.path}|${what}`, FRESH, read) : ((keptOf(`${p.path}|${what}`) as T | undefined) ?? none)) // F273; R363
  const c = cfg ?? projectConfig({ project: p.id } as Workspace), h = cfgWait(p), pic = p.picture === false ? '' : pictureOf(p)
  return {
    ...p, root: undefined, // Project.root: folderMove.ts' same-repo check, not the window's
    ...(pic && { picture: pic }),
    ...(h && { cfgWait: h }),
    ...(c.setup && { hasSetup: true }),
    ...(!p.host && p.git !== false && disk('subs', () => existsSync(join(p.path, '.gitmodules'))) && { hasSubmodules: true }),
    ...((b => b && { branchPrefix: b })(ownPrefix(p))),
    ...(c.prompts?.length && { repoTemplates: c.prompts }), ...(b => b?.length && { cfgBad: b })(cfgRead(p).bad),
    ...(!p.host && (r => r && { github: true, ghRepo: r })(onGitHub(p.path))), ...(!p.host && !p.kind && !disk('there', () => existsSync(p.path), true) && { gone: true }), ...((s => s && { slow: s })(p.host ? undefined : folderSlow(p.path))), ...(!p.host && !p.kind && disk('bare', () => bareSet(p.path)) && { bare: true as const }), // gone: folderMove.ts' card (folderGone's: a Terminals or Browsers project never)
    ...(inRepo(p) && { memory: disk('memory', () => memoryOf(p)), notes: disk('notes', () => notesOf(p)) }),
  }
}

// R363: a far project's facts read again (folderFacts.ts), true when any is news; each one's that are older than ms
const factsWas = new Map<string, string>(), factsRead = (path: string) => (p => !!p && (freshDrop(`${path}|`), promptsSeen.delete(path), (now => now !== factsWas.get(path) && !!factsWas.set(path, now))(JSON.stringify({ ...projectView(p), c: cfgRead(p).h }))))(state.projects.find(p => !p.host && !p.kind && p.path === path))
export const foldersLook = (ms = FRESH) => foldersAsk(state.projects.flatMap(p => (p.host || p.kind || p.archived ? [] : [p.path])), ms, factsRead, changed)
export function view(): View {
  const status = new Map(state.tabs.map(t => [t.id, statusOf(t)]))
  for (const t of state.tabs) noteStatus(t, status.get(t.id)!)
  const tabs: TabView[] = state.tabs.map(t => tabView(t, status.get(t.id)!))
  const tabsByWs = new Map<string, TabView[]>(), projById = new Map(state.projects.map(p => [p.id, p])), cfgByProj = new Map<string, ProjectConfig>()
  for (const t of tabs) (tabsByWs.get(t.workspace) ?? (tabsByWs.set(t.workspace, []), tabsByWs.get(t.workspace)!)).push(t)
  const cfgOf = (id: string) => cfgByProj.get(id) ?? (c => (cfgByProj.set(id, c), c))(projectConfig({ project: id } as Workspace))
  // an archived project: none of it in the lists (sidebar, pickers, ⌘K, MCP's state), but Settings' Archived projects
  const shelved = new Set(state.projects.filter(p => p.archived).map(p => p.id))
  const hidden = new Set(state.workspaces.filter(w => shelved.has(w.project)).map(w => w.id))
  return {
    ...(n => n && { modelNeeds: n, claudeHas: claudeVersion() })(modelNeedsView()),
    popups: popupsView(), unfinished: makingView(),
    ...(agentCliMod.outdated.length && { agentUpdates: agentCliMod.outdated }), // A9: a dot on Settings
    ...(scriptKept() && { scriptRuns: true as const }), ...(state.backupLast && { backupLast: state.backupLast }), // #B2: Settings › General › Backup's last one
    projects: state.projects.filter(p => !p.archived).map(p => projectView(p, p.kind ? undefined : cfgOf(p.id))), ...(state.desktops?.length && { desktops: state.desktops }), ...(b => b && { bots: b })(botsView()), // Desktops, Bots (Labs)
    ...(shelved.size && {
      archivedProjects: state.projects.filter(p => p.archived).map(p => ({
        id: p.id, name: p.name, path: p.path, ...(p.host && { host: p.host }), archived: p.archived!,
        workspaces: state.workspaces.filter(w => w.project === p.id && !w.archived).length,
      })),
    }),
    ...glanceView(), ...stashView(hidden), ...(l => l && { leftovers: l })(leftoversView()), // F283, U168
    ...(l => l && { reviews: l })(reviewsView()), ...(l => l && { landRed: l })(landView()), // F103, F174
    workspaces: state.workspaces.filter(w => !hidden.has(w.id)).map(w => wsView(w, cfgOf(w.project), projById.get(w.project), tabsByWs.get(w.id) ?? [])),
    tabs: hidden.size ? tabs.filter(t => !hidden.has(t.workspace)) : tabs,
    presets: presets(),
    settings: state.settings ?? {},
    remote: remoteView(),
    remoteDevices: remoteDevices(),
    schedules: schedulesView(),
    runs: state.runs && [...state.runs.slice(0, RUNS_SHOWN), ...state.runs.slice(RUNS_SHOWN).filter(r => r.held)], // T4: a held one, past the newest, still has its Run it
    todos: state.todos,
    ...(state.settings?.calendar !== false && { reminders: state.reminders!.filter(r => !r.done || r.at > Date.now() - REMINDERS_DONE) }), // done ones: the last few months'
    layouts: state.layouts,
    widgets: widgetsView(),
    widgetHome: widgetHome(),
    imgKey: urlKey('img'), // main.ts' GET /img: an extension's https pictures for the app window (L7)
    ...(flowsOn(state.settings) && { flows: state.flows?.map(flowView), flowFiles: flowFiles.at, flowHeard: flowFiles.heard }),
    ...(flowsOn(state.settings) && (p => p.length && { pausedFlows: p })(pausedFlows(state.flowStats))),
    api: API,
    ...(state.ghOut && (o => Object.keys(o).length > 0 && { ghOut: o })(Object.fromEntries(Object.entries(state.ghOut).filter(([h]) => state.workspaces.some(w => !w.archived && (w.host ?? '') === h))))), // none of its workspaces left: nothing scans there to clear it
    ...(state.unsaved && { unsavedRescue: state.unsaved }), ...(diskFullNow() && { diskFull: diskFullNow() }), ...(saveErrNow() && { saveErr: saveErrNow() }), ...(unsavedFiles() && { unsavedFiles: unsavedFiles() }), // R192
    ...(machine.load && { load: { ...machine.load, heavy: machine.load.heavy.filter(h => !recHidden(h.ws)) } }), // Recording mode: a private one's name not in its menu
    ...(envUnread() && { envUnread: envUnread() }), ...(keysLocked().length && { secretsLocked: keysLocked() }), ...(keysLeft().length && { secretsLeft: keysLeft() }), ...(keysHeld().length && { secretsHeld: keysHeld() }), // names only (keychain.ts)
    ...(state.secretsKept?.length && { secretsKept: state.secretsKept }),
    ...(dndOn() && { dnd: { until: state.dnd!.until, ...(state.dnd!.open && { open: true }) } }), // U8; open: until it's turned off
    ...((g => g.length > 0 && { tempGuards: g })(guardsLive(state.tempGuards))), // X32
    ...((b => b && { burn: b })(burnView())), ...(dayView() && { day: dayView() }) /* A333 */, // X48: the 10 minutes' spend past the burn cap
    ...((l => l.length > 0 && { lends: l })(lendsView())), // Lend to agent: which Browsers tab each workspace's agent drives
    ...(state.digest && { digest: state.digest }),
    caps: CAPS,
    built: BUILT,
    today: todayView(),
    ...(scanNow.at || scanNow.running ? { usageScan: { at: scanNow.at, ...(scanNow.running && { running: true as const }) } } : {}),
    ...(doneSoon && { whenDone: { act: doneSoon.act, at: doneSoon.at } }),
    ...(soonList().length && { archivedSoon: soonList() }),
    ...(state.settings?.ptyHost && ptyWhy() && { ptyHostOff: ptyWhy(), ptyInDaemon: [...sessions.values()].filter(x => !x.exited && !(x.pty instanceof HostPty)).length }), // R9: why new terminals run in the daemon, and how many a restart would stop
    ...(updateIdle && { updateIdle }),
    ...(trouble && { trouble }),
    ...(safeOn() && { safe: safeView() }), // safe mode after crashes (safe.ts): MainArea's banner
    ...(state.laters?.length && { laters: latersView() }),
    ...(state.mergeQueues?.length && { mergeQueues: state.mergeQueues }), ...(state.unanswered && { unanswered: state.unanswered }), // unanswered.ts: Needs you › Unanswered
    ...(newerData && { newerData }),
    ...(askFrosted.on && !state.settings?.frostedAsked && (state.settings?.design ?? 'classic') === 'classic' && { askFrosted: true }),
    ...(t => t && { telegram: t })(tgView()), // Settings › Telegram: no token, no code
    ...(s => s && { slack: s })(slackView()), // X9: Settings › Telegram › Slack: the same
    ...(l => l.length > 0 && { pushFails: l })(pushFails()), // M38
    ...(s => s && { servers: s })(serversView()), // X10: other Lakis' snapshots, read only
    ...(state.settings?.bots === true && state.botRooms?.length && { botRooms: state.botRooms.map(r => (at => (at?.length ? { ...r, answering: at } : r))(roomHooks.answering?.(r))) }), // X11, A77
    ...((m => m && { managed: m })(managedView())),
  }
}

let pending: NodeJS.Timeout | null = null
// the view as last sent: the same again isn't (claude's every tool call says running; each view the app gets, it
// draws again whole). A client that connects gets one of its own (main.ts)
let sent: Sent | undefined
// a client that connects: the view now (whole: P2's patches start from it), and the next change goes out to all,
// whatever was sent before it came
export function hello(c: Conn) {
  sent = undefined
  c.sent = undefined
  c.send({ ev: 'state', view: view() })
}
// laki mcp's subscriptions (viewTick): a number that moves as the view may have, long-polled; no WebSocket client of its
// own (one would count in clients: asks, sleep and Done decide by it). A5: on 'tools', one that moves only as the
// extensions' tools do (widgetTools.ts toolsKey: one on or off, one's tool added or gone): its tools/list_changed
const [seqs, waits] = [{ view: 0, tools: 0 }, { view: new Set<() => void>(), tools: new Set<() => void>() }]
let toolsWas = ''
export const viewWait = (after: number, ms: number, on: 'view' | 'tools' = 'view') => new Promise<{ seq: number }>(ok => {
  if (after !== seqs[on] || !ms) return ok({ seq: seqs[on] })
  const f = () => (clearTimeout(t), waits[on].delete(f), ok({ seq: seqs[on] }))
  const t = setTimeout(f, ms)
  waits[on].add(f)
})
const tick = (on: 'view' | 'tools') => (seqs[on]++, [...waits[on]].forEach(f => f()))
let lookAgain: NodeJS.Timeout | undefined // F273: a view with kept facts in it: one more, with them read anew
export function changed() {
  if (pending) return
  pending = setTimeout(() => {
    pending = null
    tick('view')
    if ((k => k !== toolsWas && ((toolsWas = k), true))(toolsKey())) tick('tools')
    const t0 = performance.now()
    servedKept()
    const v = view()
    const built = performance.now() - t0
    if (servedKept()) lookAgain ??= setTimeout(() => ((lookAgain = undefined), changed()), FRESH).unref()
    void foldersLook(); for (const t of v.tabs) rtOf(t.id).askKey = JSON.stringify(t.ask ?? null) // what the clients were given
    prune() // a pushed ask answered or gone: its Telegram message says so now
    const busyWs = new Set(v.tabs.filter(t => t.status === 'running' && tracked(t)).map(t => t.workspace))
    for (const w of state.workspaces) worked(w.id, busyWs.has(w.id)) // an agent's: a shell's command isn't
    const agents = agentsBusy(v)
    keepAwake('agents', agents || lakiBusy(state.flows))
    keepAwake('remote', remoteAwake()) // D8
    whenDone(agents)
    ptyTurns()
    if (!clients.size) return void ((sent = undefined), viewTook(built)) // nobody to send it to
    const t1 = performance.now()
    const snap = viewSnap(v)
    viewTook(built + performance.now() - t1)
    if (sentEqual(sent, snap)) return
    sent = snap
    const ev = { ev: 'state', view: v, snap } // main.ts reuses snap for ?patch=1, strips it on the wire
    for (const c of clients) c.send(ev)
  }, 30)
}

export const broadcast = (msg: unknown) => clients.forEach(c => c.send(msg))

// settings.keepAwake: the Mac doesn't sleep while an agent works or waits for you (caffeinate -i: the screen may still
// sleep and lock, the lid still sleeps it; -w: it ends with the daemon, a crash too); D8: while remote access runs
// (remote.ts remoteAwake). settings.keepScreenOn: the agents' hold keeps the display on too (-d), remote access's never.
// One process for every reason held. Set at each view (changed()).
// ponytail: macOS's caffeinate only; elsewhere none is found, said once
let awake: ChildProcess | undefined
let awakeScreen = false // the running one holds the display
let noCaffeinate = false
const awakeFor = new Set<'agents' | 'remote'>()
function keepAwake(why: 'agents' | 'remote', want: boolean) {
  if (why === 'agents') want &&= state.settings?.keepAwake === true
  if (want) awakeFor.add(why)
  else awakeFor.delete(why)
  const on = awakeFor.size > 0 && !noCaffeinate
  const screen = on && awakeFor.has('agents') && state.settings?.keepScreenOn === true
  if (on === !!awake && screen === awakeScreen) return
  awake?.kill()
  awakeScreen = screen
  if (!on) return void (awake = undefined)
  const p = spawn('caffeinate', [screen ? '-di' : '-i', '-w', String(process.pid)], { stdio: 'ignore' })
  p.on('error', e => ((noCaffeinate = true), log(`keep awake: ${e.message}`)))
  p.on('exit', () => awake === p && (awake = undefined))
  awake = p
}

// settings.whenDone: once all that was going is done (an agent working or asking you, a workflow run, a scheduled task
// or a workspace's late start due within the hour), a countdown of WHEN_DONE_WAIT (the view's whenDone: App's bar,
// whose Cancel turns the setting off), then the Mac sleeps, locks or shuts down and the setting goes off: once, not
// every evening. Something going while it's set arms it; set with nothing going, it waits for the next.
// ponytail: macOS only (pmset, loginwindow's shut down); lock is the display's sleep, which locks under macOS's default
// "require password after the display turns off: immediately"
const WHEN_DONE_AHEAD = 60 * 60_000
const WHEN_DONE_CMD: Record<Exclude<WhenDone, 'off'>, [string, string[]]> = {
  sleep: ['pmset', ['sleepnow']],
  lock: ['pmset', ['displaysleepnow']],
  shutdown: ['osascript', ['-e', 'tell application "loginwindow" to «event aevtrsdn»']],
}
let doneArmed = false
let doneSoon: { act: Exclude<WhenDone, 'off'>; at: number; timer: NodeJS.Timeout } | undefined
const doneWait = () => Number(process.env.LAKI_WHEN_DONE_MS) || WHEN_DONE_WAIT
export const agentsBusy = (v: View) => v.tabs.some(t => (t.status === 'running' || t.status === 'waiting') && (tracked(t) || !!t.runs))
function goingNow(agents: boolean) {
  const soon = Date.now() + WHEN_DONE_AHEAD
  return (
    agents || lakiBusy() || // R368: a bot's turn too
    (state.flows ?? []).some(r => !r.sim && (r.status === 'running' || (r.status === 'waiting' && r.wait?.kind !== 'timer') || r.status === 'queued' || (r.status === 'paused' && r.wait?.kind !== 'day'))) || // W9: a wait for a time holds nothing // a simulation (W7) does nothing
    (state.schedules ?? []).some(s => s.on && s.next !== undefined && s.next <= soon) ||
    state.workspaces.some(w => !w.archived && w.pending && !w.pending.failed && (w.pending.at === undefined || w.pending.at <= soon))
  )
}
function whenDone(agents: boolean) {
  const set = state.settings?.whenDone
  const act: WhenDone = set && Object.hasOwn(WHEN_DONE_CMD, set) ? set : 'off' // one it doesn't know (an older file's): off
  const going = goingNow(agents)
  if (act === 'off' || going || doneSoon?.act !== act) doneSoon && (clearTimeout(doneSoon.timer), (doneSoon = undefined), changed())
  if (act === 'off') return void (doneArmed = false)
  if (going) return void (doneArmed = true)
  if (!doneArmed || doneSoon) return
  const timer = setTimeout(() => {
    doneSoon = undefined
    if (goingNow(agentsBusy(view()))) return void changed() // a hook within the last view's 30 ms: armed still, it counts again once that's done
    doneArmed = false
    state.settings = { ...state.settings, whenDone: 'off' }
    save()
    changed()
    const [cmd, args] = WHEN_DONE_CMD[act]
    log(`when done: ${act}`)
    execFile(cmd, args, e => e && log(`when done: ${act}: ${e.message}`))
  }, doneWait())
  doneSoon = { act, at: Date.now() + doneWait(), timer }
  changed()
}

// tabs: every pane on screen; tab: the focused one (older clients send only that)
export const shown = (v: { tab: string | null; tabs?: string[] }) => v.tabs ?? (v.tab ? [v.tab] : [])
export const viewed = (tab: string) => [...clients].some(c => c.view?.focused && shown(c.view).includes(tab))

export function setView(c: Conn, v: { tab: string | null; tabs?: string[]; focused: boolean; browse?: boolean; shown?: boolean; ws?: string | null }) {
  const hidden = c.view?.shown === false
  const wsWas = c.view && (c.view.ws === undefined ? state.tabs.find(t => t.id === c.view?.tab)?.workspace : c.view.ws)
  const statWas = viewWs(c.view)
  c.view = v
  const here = v.ws === undefined ? state.tabs.find(t => t.id === v.tab)?.workspace : v.ws
  // a restart's tabs (restoreAll) in the workspace a window shows: now, ahead of the queue
  if (here && v.shown !== false && queued.size) void agentCliMod.probesReady().then(() => tabsOf(here).forEach(t => restoreNow(t.id)))
  if (hidden && v.shown !== false) widgetTick() // the window's back: what fell due meanwhile
  else if (v.shown !== false && here !== wsWas) widgetTick(undefined, 'select') // another workspace: its extensions' instances, if stale
  if (v.shown !== false && (hidden || viewWs(v) !== statWas)) void scanStats(viewWs(v) ?? undefined) // the Review tab's diff size for the workspace now on screen
  if (!v.focused) return
  for (const id of shown(v)) {
    const r = rt.get(id)
    if (r?.done || r?.ended) {
      r.done = false, delete r.ended
      changed()
    }
  }
}

// ---------- lookups

export function findProject(ref: string): Project {
  const abs = resolve(ref)
  const p = state.projects.find(p => p.id === ref || p.name === ref || (p.host ? `${p.host}:${p.path}` === ref : p.path === abs && !p.kind)) // Terminals and Browsers: home, not that folder's project
  if (!p) throw new Error(`no project ${ref}`)
  return p
}

export function findWs(ref: string): Workspace {
  const w = state.workspaces.find(w => w.id === ref) ?? only(state.workspaces.filter(w => w.id.startsWith(ref)), ref)
  if (!w) throw new Error(`no workspace ${ref}`)
  return w
}

const only = <T>(xs: T[], ref: string) => {
  if (xs.length > 1) throw new Error(`${ref} matches ${xs.length} workspaces`)
  return xs[0]
}

export const tabsOf = (ws: string) => state.tabs.filter(t => t.workspace === ws)

export function findTab(id: string): Tab {
  const t = state.tabs.find(t => t.id === id)
  if (!t) throw new Error(`no tab ${id}`)
  return t
}

// resolveTarget reads "<workspace>[/<tab>]": a tab by id, name or 1-based number; default the first agent tab.
export function resolveTarget(ref: string): Tab {
  const direct = state.tabs.find(t => t.id === ref)
  if (direct) return direct
  if (ref.startsWith('@')) { // an agent's @name (laki name), in any workspace
    const named = state.tabs.find(t => t.alias === ref.slice(1).toLowerCase())
    if (!named) throw new Error(`no agent is named ${ref} (laki agents lists the names)`)
    return named
  }
  const [wref, tref] = ref.split('/')
  const ws = findWs(wref)
  const tabs = tabsOf(ws.id)
  const t = !tref ? tabs.find(t => t.kind === 'agent') : (tabs.find(t => t.id === tref || t.name === tref) ?? tabs[Number(tref) - 1])
  if (!t) throw new Error(`no tab ${tref ?? '(agent)'} in ${ws.id}`)
  return t
}

// ---------- git

export type At = { path: string; host?: string } // a folder on this Mac, or on an SSH host

export async function git(at: At, ...args: string[]): Promise<string> {
  const { stdout } = await exec(at, 'git', args).catch(e => Promise.reject(bareWhy(at, e))) // R5: core.bare=true said as such
  return stdout.trim()
}
export const hasRef = (at: At, ref: string) => git(at, 'rev-parse', '--verify', '--quiet', ref).then(Boolean, () => false)

// git worktree add, its files written by one worker per core (checkout.workers=0: about 1.5-2x on a big repo; git
// before 2.32 ignores the key) unless the project's own git config, here or on its host, sets checkout.workers
// ponytail: read once per repo per daemon (by its host and path); a config changed meanwhile counts after a restart
const ownWorkers = new Map<string, Promise<boolean>>()
// one git worktree change at a time per repo (by its host and path): two at once race in git itself (an add reads every
// worktree's admin folder, .git/worktrees/<id>, while another add half writes one or a remove, move or prune deletes it:
// "failed to read .git/worktrees/<id>/commondir"), as several workspaces made at once did. run: the git worktree call
// alone (never a teardown script or a hook around it); a failed one never blocks the next. gitTidy's prune (under nice) too
const worktreeQueue = new Map<string, Promise<unknown>>()
export function worktreeDo<T>(proj: Pick<Project, 'host' | 'path'>, run: () => Promise<T>): Promise<T> {
  const key = `${proj.host ?? ''}:${proj.path}`
  const go = (worktreeQueue.get(key) ?? Promise.resolve()).then(run)
  worktreeQueue.set(key, go.catch(() => {}))
  return go
}
export function worktreeAdd(proj: Project, ...args: string[]) {
  if (!proj.host) roomFor(args.find(a => isAbsolute(a)) ?? proj.path, 'make a worktree') // R4: where the worktree goes (the worktrees folder may be on another volume)
  const key = `${proj.host ?? ''}:${proj.path}`
  let own = ownWorkers.get(key)
  if (!own) ownWorkers.set(key, (own = git(proj, 'config', '--get', 'checkout.workers').then(v => v !== '', () => false))) // unset: exit 1
  return worktreeDo(proj, async () => git(proj, ...SAFE_GIT, ...((await own) ? [] : ['-c', 'checkout.workers=0']), 'worktree', 'add', ...args)) // no repo hook (post-checkout) nor fsmonitor runs
}

// Laki's own gh calls since the hour began, by kind (pr view, api graphql…) and, where the caller says, why (the PR
// scan's: timer, event, refresh, ship, start): its log says how many each hour (ghHour), and an extension's run that hits
// GitHub's rate limit says how many in its log (ghSaid). Every gh of yours shares one quota (GraphQL: 5000 points an hour)
const ghCalls = { since: Date.now(), by: new Map<string, number>(), why: new Map<string, Map<string, number>>() }
export function ghCount(args: string[], why?: string) {
  const k = [args[0], args[1] && !args[1].startsWith('-') ? args[1].split('/')[0] : ''].filter(Boolean).join(' ')
  ghCalls.by.set(k, (ghCalls.by.get(k) ?? 0) + 1)
  if (why) (m => m.set(why, (m.get(why) ?? 0) + 1))(ghCalls.why.get(k) ?? (ghCalls.why.set(k, new Map()), ghCalls.why.get(k)!))
}
export function ghSaid() {
  const all = [...ghCalls.by].sort((a, b) => b[1] - a[1])
  const n = all.reduce((t, [, c]) => t + c, 0)
  const whys = (k: string) => (m => (m?.size ? ` (${[...m].map(([w, c]) => `${w} ${c}`).join(', ')})` : ''))(ghCalls.why.get(k)) // 'pr view 61 (timer 12, event 40, refresh 9)'
  return `${n} since ${new Date(ghCalls.since).toTimeString().slice(0, 5)}${n ? ` (${all.map(([k, c]) => `${k} ${c}${whys(k)}`).join(', ')})` : ''}`
}
export function ghHour() {
  if (ghCalls.by.size) log(`gh: Laki's own calls, ${ghSaid()}`)
  ghCalls.by.clear()
  ghCalls.why.clear()
  ghCalls.since = Date.now()
}

// a sandboxed agent can make a repo inside its worktree with a config of its own (core.fsmonitor: a program), and link it
// in the index. git status, diff and add go in to ask if it's dirty, and run that outside the sandbox as you. Flags, as
// a .gitmodules the agent writes (ignore = none, fetchRecurseSubmodules) beats diff.ignoreSubmodules and fetch's config
// (turns.ts' treeOf: add -A has no flag). dirty: a moved commit still shows; uncommitted work inside one doesn't (wsPeek
// and Archive if clean ask `unsaved`, which looks there its own way)
const NESTED: Record<string, string[]> = { status: ['--ignore-submodules=dirty'], diff: ['--ignore-submodules=dirty', '--submodule=short'], show: ['--submodule=short'], fetch: ['--no-recurse-submodules'] } // short: your diff.submodule=diff runs git in there too
export function noNested(at: At, args: string[]) {
  // a folder project is no repo to Laki, whatever .git an agent made in it: this git would be under that config
  if (state.projects.find(p => p.id === (at as { project?: string }).project)?.git === false) throw new Error(`${at.path}: not a git repo`)
  let i = 0
  while (args[i] === '-c' || args[i]?.startsWith('--')) i += args[i] === '-c' ? 2 : 1 // git's own, before the command
  return [...args.slice(0, i + 1), ...(NESTED[args[i]] ?? []), ...args.slice(i + 1)]
}

// a command in a folder: here, or on its SSH host (with the PATH its login shell has)
export async function exec(at: At, cmd: string, args: string[], { why, ...o }: { timeout?: number; maxBuffer?: number; env?: NodeJS.ProcessEnv /* this Mac's only */; why?: string /* a gh's reason (ghCount) */ } = {}) {
  if (cmd === 'gh') ghCount(args, why)
  if (cmd === 'git') args = noNested(at, args)
  if (!at.host) return ghRun(at, cmd, args, { cwd: at.path, maxBuffer: 64 << 20, ...o }) // C52: as its project's account
  const h = await hostUp(at.host)
  return slot(at.host, () => run('ssh', [...sshOpts(at.host!), at.host!, `export PATH=${q(h.path)}; cd ${q(at.path)} && exec ${[cmd, ...args].map(q).join(' ')}`], { maxBuffer: 64 << 20, ...o }))
}

// main: the repo's own main branch (origin's HEAD, else main or master), the new-workspace page's base unless picked
// out: where each checked-out one is (a new workspace can't take it); of: how far that one is ahead of base
export async function branches(projectRef: string, of?: string, base?: string) {
  const p = findProject(projectRef)
  if (p.git === false) return { current: '', branches: [], main: '', out: {} }
  const [current, list, head] = await Promise.all([git(p, 'rev-parse', '--abbrev-ref', 'HEAD'), git(p, 'branch', '--sort=-committerdate', '--format=%(refname:short)') /* M41: the newest work first */, git(p, 'symbolic-ref', '--short', '-q', 'refs/remotes/origin/HEAD').catch(() => '')])
  const all = list.split('\n').filter(Boolean)
  const name = head.replace(/^origin\//, '')
  const main = [name, 'main', 'master'].find(b => b && all.includes(b)) ?? (head || current)
  const ahead = of && all.includes(of) ? await git(p, 'rev-list', '--count', `refs/heads/${of}`, '--not', (await hasRef(p, `${base}^{commit}`)) ? base! : main).then(Number, () => undefined) : undefined
  return { current, branches: all, main, out: await branchesOut(p), ...(ahead !== undefined && { ahead }) }
}

export const slug = (s: string) =>
  latin(s) // Cyrillic transliterated, accents dropped: перевірка логіна is perevirka-lohina
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32)
    .replace(/-+$/, '')

// four random letters or digits: what tells two workspaces of one name apart (fix-login-k3x9)
export const tail = () => Math.random().toString(36).slice(2, 6).padEnd(4, '0')

// uniqueWsId: an id no workspace, deleted one in the trash (R111: its kept files' ref is by its id), worktree dir or kept
// laki/<id> branch (wsRm keeps branches; but the one it's made on: on) uses yet; a taken one gets a random tail
export async function uniqueWsId(want: string, proj?: Project, on?: string) {
  const base = want || `ws-${tail()}`
  const taken = async (id: string) =>
    state.workspaces.some(w => w.id === id) || makingHas(id) || !!state.wsTrash?.some(r => r.id === id) ||
    (!!proj &&
      ((await hasDir(proj, id)) ||
        (on !== `${branchPrefix(proj)}${id}` && await git(proj, 'rev-parse', '--verify', '--quiet', `refs/heads/${branchPrefix(proj)}${id}`).then(
          () => true,
          () => false,
        ))))
  let id = base
  while (await taken(id)) id = `${base}-${tail()}`
  return id
}

// a worktree's folder there already (one an earlier Laki left)
const hasDir = async (proj: Project, id: string) =>
  proj.host
    ? exec({ host: proj.host, path: '/' }, 'test', ['-e', `${(await hostUp(proj.host)).dir}/worktrees/${proj.id}/${id}`]).then(() => true, () => false)
    : existsSync(join(worktreesOf(proj), id))

// allocPort: 3100 + n*10, the first not taken by another live workspace (F7: n is its slot, shared/isolation.ts)
export function allocPort() {
  const used = new Set(state.workspaces.filter(w => !w.archived).map(w => w.port))
  let port = PORT_BASE
  while (used.has(port)) port += BLOCK
  return port
}

// the project's .laki.json, from its own folder only: never a worktree's, whose branch (a PR's checkout, a fork's, an
// agent's commit) could bring its own setup, teardown, run, env, copy or ports (a host's: read there, readHostCfg)
// views ask per workspace: read and hashed again only when its size or time moves (cfgRead)
const cfgSeen = new Map<string, { sig: string; c: ProjectConfig; h: string; bad?: string[] }>()
function cfgRead(p: Project): { c: ProjectConfig; h: string; bad?: string[] /* C66 */ } {
  if (p.host) return (c => ({ c, h: cfgHash(c), bad: hostCfgBad.get(`${p.host}:${p.path}`) }))(hostCfg.get(`${p.host}:${p.path}`) ?? {})
  const f = join(p.path, '.laki.json'); if (!mayRead(p.path)) return cfgSeen.get(f) ?? { c: {}, h: '' } // R363: nothing read yet: nothing of it trusted
  const st = statSync(f, { throwIfNoEntry: false })
  const pr = promptFiles(p)
  const sig = `${st ? `${st.mtimeMs}:${st.size}` : ''}|${pr.map(x => `${x.name}:${x.at}:${x.size}`).join(',')}`
  const had = cfgSeen.get(f)
  if (had?.sig === sig) return had
  let { c, bad }: { c: ProjectConfig; bad?: string[] } = configRead(st ? (() => { try { return readFileSync(f, 'utf8') } catch { return '' } })() : '')
  if (bad?.length && bad.join() !== had?.bad?.join()) log(`${p.name}: .laki.json: ${bad.join('; ')}`)
  const prompts = repoPrompts(p, pr)
  if (prompts.length) c = { ...c, prompts } // in what's hashed: an edit to the folder waits for your trust, as .laki.json does
  const r = { sig, c, h: cfgHash(c), ...(bad?.length && { bad }) }
  cfgSeen.set(f, r)
  return r
}
export const fileCfg = (p: Project) => cfgRead(p).c
export const trustedCfg = (p: Project): ProjectConfig => (({ c, h }) => (h === p.trusted ? c : {}))(cfgRead(p)) // what of it Laki may act on
// a repo's prompt templates: .laki/prompts/*.md in the main checkout (a team reviews them in PRs), each a template named by
// its front matter's name: (else the file's name), its text the rest; REPO_PROMPTS_MAX files of PROMPT_MAX bytes at most
export const REPO_PROMPTS = join('.laki', 'prompts')
const REPO_PROMPTS_MAX = 50
const PROMPT_MAX = 64 * 1024
// each file lstat'd: a link (or a folder of them linked out of the repo) is left out, never read, so no file outside the
// project reaches the view. Read again at most every PROMPTS_FRESH ms (views ask per workspace)
const PROMPTS_FRESH = 2000
const promptsSeen = new Map<string, { at: number; files: { name: string; at: number; size: number }[] }>()
function promptFiles(p: Project) {
  const had = promptsSeen.get(p.path)
  if (had && Date.now() - had.at < PROMPTS_FRESH) return had.files
  const d = join(p.path, REPO_PROMPTS)
  let files: { name: string; at: number; size: number }[] = []
  try {
    if (realpathSync(d) === join(realpathSync(p.path), REPO_PROMPTS)) // .laki and prompts themselves no links
      files = readdirSync(d)
        .filter(n => n.endsWith('.md'))
        .sort()
        .slice(0, REPO_PROMPTS_MAX)
        .flatMap(name => (st => (st?.isFile() && st.size <= PROMPT_MAX ? [{ name, at: st.mtimeMs, size: st.size }] : []))(lstatSync(join(d, name), { throwIfNoEntry: false })))
  } catch {} // none
  promptsSeen.set(p.path, { at: Date.now(), files })
  return files
}
export function promptOf(file: string, text: string): Template | undefined {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text)
  const name = (m && /^name:\s*(.+)$/m.exec(m[1])?.[1].trim().replace(/^(['"])(.*)\1$/, '$2')) || file.replace(/\.md$/, '')
  const body = (m ? text.slice(m[0].length) : text).trim()
  return name && body ? { name: name.slice(0, 80), text: body, repo: true } : undefined
}
function repoPrompts(p: Project, files = promptFiles(p)): Template[] {
  return files.flatMap(f => {
    try {
      return (t => (t ? [t] : []))(promptOf(f.name, readFileSync(join(p.path, REPO_PROMPTS, f.name), 'utf8')))
    } catch {
      return []
    }
  })
}
// its trust (projectTrust, the app's sheet): the hash of what it says. One you haven't trusted as it is gives its port
// names only: none of its setup, teardown, run, scripts, env, copy or expose. Projects from before this were trusted
// as they were (load)
export const cfgHash = (c: ProjectConfig) => createHash('sha256').update(JSON.stringify(c)).digest('hex')
export const cfgWait = (p: Project) => (({ c, h }) => (Object.keys(c).some(k => k !== 'ports') && h !== p.trusted ? h : undefined))(cfgRead(p))
// env a .laki.json never sets, trusted or not: they change how programs start (a shell's rc, node, the linker, an
// agent's endpoint or its folder); each refused once in daemon.log
// S12: and what makes git, Python, Ruby, Perl or npm run code of a repo's choosing in every tab and script
const envSaid = new Set<string>()
const envOk = (p: Project, env: unknown) =>
  env && typeof env === 'object'
    ? Object.fromEntries(
        Object.entries(env).filter(([k]) => {
          const why = repoEnvNo(k); if (!why) return true
          if (!envSaid.has(`${p.id}:${k}`)) (envSaid.add(`${p.id}:${k}`), log(`${p.name}: .laki.json's env ${k} refused: ${why}`))
          return false
        }),
      )
    : undefined
// the app's config wins field by field
export function projectConfig(ws: Workspace): ProjectConfig {
  const proj = state.projects.find(p => p.id === ws.project)
  const { c: raw, h } = proj ? cfgRead(proj) : { c: {} as ProjectConfig, h: '' }
  const file: ProjectConfig = proj && h === proj.trusted ? { ...raw, env: envOk(proj, raw.env) } : { ports: raw.ports }
  const { env, actions: _, templates: __, ...cmds } = proj?.config ?? {} // actions, templates: the renderer's (Run ▾, a new workspace's prompt)
  const own = Object.fromEntries(Object.entries(cmds).filter(([, v]) => typeof v === 'string' && v.trim()))
  return { ...file, ...own, env: { ...file.env, ...env } }
}

// the .laki.json a project's root has, for the settings dialog's placeholders
export async function projectFileConfig(ref: string): Promise<ProjectConfig> {
  const p = findProject(ref)
  if (p.host) return (await readHostCfg(p), hostCfg.get(`${p.host}:${p.path}`) ?? {})
  return readJson(join(p.path, '.laki.json')) ?? {}
}

// a project's prompt templates as kept: a name and a text each
const templatesOk = (l: unknown): Template[] | undefined => {
  const ok = (Array.isArray(l) ? l : []).filter((t): t is Template => typeof t?.name === 'string' && typeof t.text === 'string')
  return ok.length ? ok.map(t => ({ name: t.name, text: t.text })) : undefined
}

// a project's actions as kept: for an agent or a shell (an unfinished one too, as Settings has it: Run ▾ skips it)
function actionsOk(l: unknown): RunAction[] | undefined {
  const ok = (Array.isArray(l) ? l : []).filter((a): a is RunAction => typeof a?.name === 'string' && typeof a.text === 'string' && (a.target === 'shell' || a.target === 'any' || isAgent(a.target)))
  return ok.length ? ok.map(a => ({ name: a.name, target: a.target, text: a.text, ...(typeof a.slug === 'string' && a.slug.trim() && { slug: a.slug }) })) : undefined
}

// every action's slug (a workflow's use: names it), unique across Settings' and every project's: one without gets its
// name's, a taken or odd one is made one (actionSlug); the list just saved (first) yields to the others
function slugActions(first?: RunAction[]) {
  const lists = [state.settings?.actions, ...state.projects.map(p => p.config?.actions)].filter((l): l is RunAction[] => Array.isArray(l))
  const order = first ? [...lists.filter(l => l !== first), first] : lists
  const taken = new Set<string>()
  for (const l of order) for (const a of l) if (a && typeof a === 'object') a.slug = actionSlug(String(a.slug || a.name || ''), taken)
}

// a group's own model, effort, permission mode and base (Edit group): short words, a branch's characters
const sepWords = (x: Sep) => Object.fromEntries((['perm', 'model', 'effort', 'base'] as const).flatMap(k => (typeof x[k] === 'string' && (k === 'perm' || x[k]!.trim()) && /^[\w./:@[\]-]{0,120}$/.test(x[k]!.trim()) ? [[k, x[k]!.trim()]] : [])))
type ProjectPatch = { envAllow?: unknown; ghAccount?: unknown; chatHistory?: unknown; burnCap?: unknown; teamMessages?: unknown; keepRunning?: boolean; paths?: unknown; muted?: boolean; name?: string; config?: ProjectConfig; seps?: Sep[]; rows?: string[]; notes?: string; sort?: string; memory?: Memory[]; color?: string; icon?: string; letters?: string; picture?: boolean; private?: boolean; allow?: unknown; alwaysAsk?: unknown; inRepo?: boolean; cap?: unknown; costWarn?: unknown }
// S26: the project as the patch leaves it, on a copy: refused whole, or nothing of it changed yet (main.ts asks it before
// a secret is stored). then: what else it does, once it's taken
function projectDraft(ref: string, o: ProjectPatch) {
  const p = { ...findProject(ref) }
  const then: (() => void)[] = []
  // Commit trailers: up to five Token: value lines (shared/prTemplate.ts TRAILER), else the whole set refused
  const trailers = o.config ? trailersOk(o.config.trailers) : undefined
  if (o.burnCap !== undefined) p.burnCap = burnParse(o.burnCap); if (o.ghAccount !== undefined) p.ghAccount = ghAccountOk(o.ghAccount) // U241; C52
  if (o.envAllow !== undefined) p.envAllow = (l => (l.length ? l : undefined))([...new Set((Array.isArray(o.envAllow) ? o.envAllow : []).map(String).filter(e => ENV_KEY.test(e)))].slice(0, 100)) // S116
  if (o.costWarn !== undefined) p.costWarn = costWarnParse(o.costWarn) // #3: its own amounts over Settings' (cap.ts costWarnOf); null: Settings'
  if (o.keepRunning !== undefined && p.host) p.keepRunning = o.keepRunning === true || undefined // #2 (hosts.ts keepOn)
  if (o.teamMessages !== undefined) p.teamMessages = o.teamMessages === 'ask' ? 'ask' : undefined // A64: a family's messages ask first too (unset: they don't)
  if (o.paths !== undefined) p.paths = pathsCheck(p, o.paths) // F6 (sparse.ts); none: the whole repo
  if (o.cap !== undefined) p.cap = (c => (c.usd || c.tokens ? c : undefined))(capParse(o.cap)) // its new workspaces' spend cap (cap.ts); not an agent's (main.ts)
  // F15: Always ask for, the whole list as Settings has it (main.ts refuses it to agents and remote access): path globs
  if (o.alwaysAsk !== undefined) {
    if (!Array.isArray(o.alwaysAsk) || o.alwaysAsk.length > 50 || o.alwaysAsk.some(g => typeof g !== 'string' || !g.trim() || g.trim().length > 200)) throw new Error('alwaysAsk: a list of up to 50 path globs (migrations/**, .github/**, yarn.lock)')
    const globs = [...new Set((o.alwaysAsk as string[]).map(g => g.trim()))]
    p.alwaysAsk = globs.length ? globs : undefined
    then.push(() => log(`always-ask globs of ${p.id}: ${globs.join(', ') || 'none'}`))
  }
  // F14: its auto-answer rules, the whole list as Settings has it (main.ts refuses it to agents and remote access);
  // each one Laki takes (rulePattern: no risky or chained command, no path out of the worktree), else refused whole
  if (o.allow !== undefined) {
    if (policy()?.allowRules === false) throw new Error('auto-answer rules are turned off by your organization')
    if (!Array.isArray(o.allow) || o.allow.length > 100) throw new Error('allow: a list of up to 100 rules')
    const ok = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0
    const rules = o.allow.map((x: { tool?: unknown; pattern?: unknown; addedAt?: unknown; hits?: unknown } | null) => {
      const pattern = rulePattern(String(x?.tool ?? ''), x?.pattern)
      if (!pattern) throw new Error(`${String(x?.tool ?? '?')} ${String(x?.pattern ?? '')}: not a rule Laki takes (a Bash command or a path in the worktree; never a risky or chained command, a bare *, or a path outside)`)
      const n = (v: unknown) => (ok(v) ? (v as number) : 0)
      return { tool: String(x!.tool), pattern, addedAt: n(x!.addedAt) > 0 ? n(x!.addedAt) : Date.now(), ...(n(x!.hits) > 0 && { hits: Math.floor(n(x!.hits)) }) }
    })
    p.allow = rules.length ? rules : undefined
    then.push(() => log(`auto-answer rules of ${p.id}: ${rules.map(r => `${r.tool} ${r.pattern}`).join(', ') || 'none'}`))
  }
  // its color (TAB_COLORS') and icon (an ICONS name or an emoji): '' (a color's none too) clears it; anything else is
  // refused before any change
  if (o.color !== undefined && !['', 'none', ...TAB_COLORS].includes(o.color)) throw new Error(`${o.color} isn't a color: one of ${TAB_COLORS.join(', ')}`)
  if (o.icon !== undefined && o.icon !== '' && !isIconName(o.icon) && !emojiOf(o.icon)) throw new Error("a project's icon is an icon's name or an emoji")
  const letters = o.letters === undefined ? undefined : String(o.letters).trim().toUpperCase()
  if (letters && !/^[\p{L}\p{N}]{1,2}$/u.test(letters)) throw new Error("a project's badge is one or two letters or digits")
  if (o.color !== undefined) p.color = o.color && o.color !== 'none' ? o.color : undefined
  if (o.icon !== undefined) p.icon = isIconName(o.icon) ? o.icon : emojiOf(o.icon)
  // #5: its badge: two letters or digits of yours ('' its own again), its repo's picture or not
  if (letters !== undefined) p.letters = letters || undefined
  if (o.picture !== undefined) p.picture = o.picture === false ? false : undefined
  // Recording mode hides it and its workspaces; Mute project: wsView's muted for each of its workspaces; F110's switch
  for (const k of ['private', 'muted', 'chatHistory'] as const) if (o[k] !== undefined) p[k] = o[k] === true || undefined
  if (o.sort !== undefined) p.sort = WS_SORTS.includes(o.sort as WsSort) && o.sort !== 'manual' ? (o.sort as WsSort) : undefined
  // its name in Laki; '' (the ⋯'s Rename, Settings' Name emptied): its folder's again, a host's with the host; Terminals' and Browsers' keep theirs
  if (typeof o.name === 'string' && (o.name.trim() || !p.kind)) p.name = Array.from(o.name.trim()).slice(0, 80).join('') || (p.host ? `${basename(p.path)} (${p.host})` : basename(p.path))
  // B6: in the repo or in Laki (this Mac's choice; nothing moves either way), before what's written goes there
  if (o.inRepo !== undefined) {
    if (o.inRepo === true && (p.host || p.kind || p.git === false)) throw new Error(`${p.name}: notes and memory go in a repo on this Mac only`)
    p.inRepo = o.inRepo === true || undefined
  }
  if (typeof o.notes === 'string') then.push(() => notesSet(p, o.notes!))
  if (Array.isArray(o.memory)) {
    // the whole list, as the page has it: each with an id and some text; the user's MEMORY_MAX at most (refused past it,
    // unless it had more before: a list from before the limit can still be trimmed), agents' the newest MEMORY_MAX
    const ok = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0
    let m = o.memory
      .filter((x, i) => typeof x?.id === 'string' && /^[\w-]{1,40}$/.test(x.id) && typeof x.text === 'string' && x.text.trim() && o.memory!.findIndex(y => y?.id === x.id) === i)
      .map(x => ({ id: x.id, text: x.text.slice(0, 20000), at: ok(x.at) ? x.at : Date.now(), ...(ok(x.edited) && { edited: x.edited }), ...(x.auto === true && { auto: true }), ...(typeof x.by === 'string' && x.by.trim() && { by: x.by.slice(0, 80) }) }))
    const mine = (l: Memory[]) => l.filter(x => !x.auto).length
    if (mine(m) > MEMORY_MAX && mine(m) > mine(memoryOf(p) ?? [])) throw new Error(`${p.name} keeps ${MEMORY_MAX} memories of yours: delete one first`)
    let extra = m.length - mine(m) - MEMORY_MAX
    m = m.filter(x => !(x.auto && extra-- > 0)) // the oldest learned ones go
    then.push(() => memorySet(p, m))
  }
  if (Array.isArray(o.seps)) {
    const seps = o.seps.filter((x, i) => /^sep-\w{1,20}$/.test(x?.id) && typeof x.name === 'string' && x.name.trim() && o.seps!.findIndex(y => y?.id === x.id) === i).map(x => ({ id: x.id, name: Array.from(x.name.trim()).slice(0, 40).join(''), ...(typeof x.color === 'string' && /^[a-z]{1,12}$/.test(x.color) && x.color !== 'none' ? { color: x.color } : {}), ...(typeof x.template === 'string' && x.template.trim() ? { template: Array.from(x.template.trim()).slice(0, 200).join('') } : {}), ...(typeof x.preset === 'string' && x.preset.trim() ? { preset: Array.from(x.preset.trim()).slice(0, 80).join('') } : {}), ...(WS_SORTS.includes(x.sort as WsSort) ? { sort: x.sort } : {}), ...(SEP_WHERE.includes(x.where as SepWhere) ? { where: x.where } : {}), ...sepWords(x) }))
    p.seps = seps.length ? seps : undefined
    if (!p.seps) p.rows = undefined
  }
  if (Array.isArray(o.rows) && p.seps) p.rows = o.rows.filter(x => typeof x === 'string').slice(0, 2000)
  if (o.config) {
    // a masked view's value (an agent's, remote access's page): the one it has, as it is
    const env = Object.fromEntries(Object.entries(o.config.env ?? {}).filter(([k]) => ENV_KEY.test(k)).map(([k, v]) => [k, v === MASK && p.config?.env?.[k] !== undefined ? p.config.env[k] : v]))
    p.config = {
      setup: o.config.setup?.trim() || undefined,
      teardown: o.config.teardown?.trim() || undefined,
      suspend: o.config.suspend?.trim() || undefined,
      resume: o.config.resume?.trim() || undefined,
      run: o.config.run?.trim() || undefined,
      ...Object.fromEntries(RUN_SCRIPTS.map(k => [k, o.config![k]?.trim() || undefined])),
      ticket: typeof o.config.ticket === 'string' ? o.config.ticket.trim() || undefined : undefined, // linked tickets (tickets.ts)
      trailers,
      ticketTitle: o.config.ticketTitle === false ? false : undefined, // the key in Ship's PR title (ship.ts shipWords): on unless false
      expose: o.config.expose?.trim() || undefined,
      actions: actionsOk(o.config.actions),
      templates: templatesOk(o.config.templates),
      env: Object.keys(env).length ? env : undefined,
      mcp: mcpOk(o.config.mcp, p.config?.mcp, MASK, ENV_KEY, !!sandboxBin()), // its MCP servers (shared/mcp.ts): main.ts refuses them to agents and remote access; #5: a shared one changed: its process stops
      worktrees: typeof o.config.worktrees === 'string' && o.config.worktrees.trim() ? o.config.worktrees.trim().slice(0, 1000) : undefined,
      submodules: o.config.submodules === false ? false : undefined, // its new worktrees' submodules checked out (subsInit): on unless false
      branchPrefix: typeof o.config.branchPrefix === 'string' && o.config.branchPrefix.trim() ? o.config.branchPrefix.trim().slice(0, 60) : undefined, // as typed; one git wouldn't take: Settings' (branchPrefix)
      pr: prAllowOk(o.config.pr),
      check: checkOk(o.config.check, effortsSaid),
      simulator: typeof o.config.simulator === 'boolean' ? o.config.simulator : undefined,
      workflows: o.config.workflows === true || undefined, // Applicable for Workflows: the workspace menu's Run workflow ›
      layout: typeof o.config.layout === 'string' && o.config.layout.trim() ? o.config.layout.trim().slice(0, 100) : undefined, // a saved layout's name (settings.layouts): new workspaces start as it
      mergeText: p.config?.mergeText, mergeMethod: p.config?.mergeMethod, // prAct's only: a page opened before a merge would send an older one
    }
    then.push(() => setTimeout(() => mcpShareStop(), 0))
  }
  return { p, then }
}
export const projectOk = (ref: string, o: ProjectPatch): Project => projectDraft(ref, o).p
export function projectSet(ref: string, o: ProjectPatch) {
  const { p: next, then } = projectDraft(ref, o)
  for (const f of then) f() // its repo's notes and memory files first: one refused changes nothing of the project
  const p = Object.assign(findProject(ref), next)
  if (o.config) {
    // merge when green off for the project: its workspaces' switches go too, so turning it on again merges nothing unasked
    if (!prAllows(p.config, 'land')) for (const w of state.workspaces) if (w.project === p.id) w.autoLand = undefined
    if (p.config?.actions) slugActions(p.config.actions)
  }
  save()
  changed()
  return p
}

// a project's PR switches: only the ones turned from their default (prAllows)
function prAllowOk(a: unknown): PRAllow | undefined {
  if (!a || typeof a !== 'object') return undefined
  const r = Object.fromEntries((['approve', 'close', 'merge', 'land', 'revert', 'optional', 'askAgain', 'update'] as const).filter(k => typeof (a as PRAllow)[k] === 'boolean' && (a as PRAllow)[k] !== !PR_OFF.includes(k)).map(k => [k, (a as PRAllow)[k]]))
  return Object.keys(r).length ? r : undefined
}

// where a project's new worktrees go: its own folder (the app's project settings; relative: to the repo), else
// Settings' root with a folder per project, else <data>/worktrees/<project>. ~ is the home folder. A host's stay
// in its ~/.laki-host (ponytail: no folder of choice there). Workspaces keep their path: a change moves none
export const tilde = (p: string) => p.replace(/^~(?=\/|$)/, homedir())
export function worktreesOf(proj: Project) {
  const own = proj.config?.worktrees?.trim()
  const root = typeof state.settings?.worktrees === 'string' ? state.settings.worktrees.trim() : ''
  return own ? resolve(proj.path, tilde(own)) : root ? join(resolve(homedir(), tilde(root)), proj.id) : join(dir, 'worktrees', proj.id)
}

export const setupMarker = (ws: Workspace) => join(runDir, `${ws.id}.setup`)
export const settingUp = (ws: Workspace) => existsSync(setupMarker(ws)) // its setup script runs (agents wait for it)

// backup.ts: a worktree out of Time Machine (settings.tmExclude) and its folder out of Spotlight (spotlightExclude), on a
// Mac; never the main checkout (a local workspace), a host's or a codespace's. spotWhy: why a project's folder wasn't
// marked (the doctor says it)
export const spotWhy = new Map<string, string>()
const excludable = (w: Workspace) => process.platform === 'darwin' && w.kind === 'worktree' && !w.host && w.codespace === undefined && !w.archived
export async function excludeWs(ws: Workspace, proj: Project) {
  if (!excludable(ws)) return
  if (state.settings?.tmExclude) await tmSet(ws.path, true, m => log(`${ws.id}: ${m}`))
  if (state.settings?.spotlightExclude) spotMark(proj, true)
}
function spotMark(proj: Project, on: boolean) {
  if (proj.host) return
  const why = spotlightSet(worktreesOf(proj), on, { theirs: state.workspaces.filter(w => w.project === proj.id && excludable(w)).map(w => w.path), project: proj.path })
  if (why) spotWhy.get(proj.id) !== why && log(`Spotlight: ${proj.id}: ${why}`), spotWhy.set(proj.id, why)
  else spotWhy.delete(proj.id)
}
export async function excludeAll(k: 'tmExclude' | 'spotlightExclude', on: boolean) {
  if (process.platform !== 'darwin') return
  if (k === 'spotlightExclude') return void state.projects.forEach(p => !p.kind && spotMark(p, on))
  for (const w of state.workspaces.filter(excludable)) await tmSet(w.path, on, m => log(`${w.id}: ${m}`))
}

// ---------- projects

// U7: a repository cloned and added as a project (Welcome's and ⌘K's Clone a repository). url: https://, ssh://,
// git@host:path, owner/repo (GitHub's: gh's clone, so its sign-in is used; without gh, https) or a repo's folder here.
// Never a transport that runs a program (ext::, file://, a leading -): argv, no shell, -- before the url. into: the
// folder it goes under (unset: ~/code when it's there, else beside the last project, else home)
// Its progress (git's stderr, a \r between lines) goes to the windows as cloneProgress { line }, the last line, four a
// second at most; 15 minutes at most
function cloneRun(cmd: string, args: string[], say: (line: string) => void) {
  return new Promise<void>((ok, no) => {
    const c = spawn(cmd, args, { env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, stdio: ['ignore', 'ignore', 'pipe'] })
    let err = ''
    let at = 0
    const timer = setTimeout(() => c.kill(), 15 * 60_000)
    c.stderr!.setEncoding('utf8').on('data', d => {
      err = (err + d).slice(-4000)
      const line = err.split(/[\r\n]/).findLast(l => l.trim())?.trim()
      if (line && Date.now() - at > 250) (at = Date.now()), say(line.slice(0, 160))
    })
    c.on('error', e => (clearTimeout(timer), no(e)))
    c.on('close', code => (clearTimeout(timer), code === 0 ? ok() : no(Object.assign(new Error(`${cmd} ended with ${code ?? 'a signal'}`), { stderr: err.replace(/\r/g, '\n') }))))
  })
}
const CLONE_URL = /^(https:\/\/|ssh:\/\/|git@[\w.-]+:)[\w@:/.~%+-]+$/
const GH_REPO = /^\w[\w.-]*\/[\w.-]+$/
export async function projectClone(url: unknown, into?: unknown): Promise<Project> {
  const u = typeof url === 'string' ? url.trim() : ''
  const local = isAbsolute(u) && existsSync(u)
  const gh = !local && GH_REPO.test(u)
  if (!local && !gh && !CLONE_URL.test(u)) throw new Error('what to clone: https://…, ssh://…, git@host:owner/repo.git, or owner/repo on GitHub')
  const last = state.projects.findLast(p => !p.host && !p.kind)
  const parent = typeof into === 'string' && into.trim() ? resolve(homedir(), tilde(into.trim())) /* a relative one: under your home */ : existsSync(join(homedir(), 'code')) ? join(homedir(), 'code') : last ? dirname(last.path) : homedir()
  const name = (u.split(/[/:]/).filter(Boolean).at(-1) ?? '').replace(/\.git$/, '')
  if (!name || name.startsWith('.') || name.startsWith('-')) throw new Error(`no folder name in ${JSON.stringify(u)}`)
  const dest = join(parent, name)
  if (existsSync(dest)) throw new Error(`${dest} is already there: open it as a project, or clone into another folder`)
  mkdirSync(parent, { recursive: true })
  const say = (line: string) => broadcast({ ev: 'cloneProgress', line })
  const clone = (x: string) => cloneRun('git', ['-c', 'protocol.ext.allow=never', 'clone', '--progress', '--', x, dest], say)
  try {
    if (gh) await cloneRun('gh', ['repo', 'clone', u, dest, '--', '--progress'], say).catch(() => (rmSync(dest, { recursive: true, force: true }), clone(`https://github.com/${u}.git`)))
    else await clone(u)
  } catch (e) {
    rmSync(dest, { recursive: true, force: true }) // half a clone: none
    throw new Error(`clone failed: ${String((e as { stderr?: string }).stderr || (e as Error).message).trim().split('\n').at(-1)}`)
  }
  return projectAdd(dest)
}

const newIn = (into: unknown, last = state.projects.findLast(p => !p.host && !p.kind)) => (typeof into === 'string' && into.trim() ? resolve(homedir(), tilde(into.trim())) /* a relative one: under your home */ : existsSync(join(homedir(), 'code')) ? join(homedir(), 'code') : last ? dirname(last.path) : homedir())
// U371: the repository that folder would be inside of (its name), and whether it ignores it; none, or none it can read: {}
export async function projectNewIn(name: unknown, into?: unknown): Promise<{ repo?: string; ignored?: boolean }> {
  let at = newIn(into)
  const dest = join(at, typeof name === 'string' ? name.trim() : '')
  while (!existsSync(at) && dirname(at) !== at) at = dirname(at) // not made yet: where it will be
  const repo = await git({ path: at }, 'rev-parse', '--show-toplevel').catch(() => '')
  return repo ? { repo: basename(repo), ignored: await git({ path: at }, 'check-ignore', '-q', dest).then(() => true, () => false) } : {}
}
// #10: a brand-new project (Welcome's and ⌘K's New project): a folder made under into (as Clone's), git init with a
// first commit (a README), added; an empty folder already there is taken, one with anything in it refused. The user's
// git identity; none set: Laki's, so the first worktree can start at once
export async function projectNew(name: unknown, into?: unknown): Promise<Project> {
  const n = typeof name === 'string' ? name.trim() : ''
  if (!/^\w(?:[\w .-]*\w)?$/.test(n) || n.length > 100) throw new Error('a folder name: letters, digits, spaces, . _ or -, starting and ending with a letter or digit')
  const parent = newIn(into)
  const dest = join(parent, n)
  if (existsSync(dest) && (!statSync(dest).isDirectory() || readdirSync(dest).some(f => f !== '.DS_Store'))) throw new Error(`${dest} is already there with files in it: open it as a project, or pick another name`)
  const made = !existsSync(dest)
  mkdirSync(dest, { recursive: true })
  const at = { path: dest }
  try {
    writeFileSync(join(dest, 'README.md'), `# ${n}\n`)
    await git(at, 'init', '-q', '-b', 'main')
    await git(at, 'add', 'README.md') // a Finder's .DS_Store left out
    const commit = (...who: string[]) => git(at, ...who, '-c', 'commit.gpgsign=false', 'commit', '-q', '--no-verify', '-m', 'First commit') // Laki's README: your hooks are for your code
    await commit().catch(() => commit('-c', 'user.name=Laki', '-c', 'user.email=new@laki.invalid')) // no identity set
  } catch (e) {
    for (const x of made ? [dest] : [join(dest, '.git'), join(dest, 'README.md')]) rmSync(x, { recursive: true, force: true }) // half made: none, an empty folder of yours as it was
    throw new Error(`new project failed: ${firstLine(e)}`)
  }
  const had = state.projects.find(p => !p.host && !p.kind && p.git === false && p.path === realpathSync(dest)) // that empty folder added before: a plain folder until now
  if (had) (had.git = true), save(), changed()
  return projectAdd(dest)
}

// a git repository (its top level), or any other folder (git: false)
// back: an archived project's folder added again brings it back (yours; an agent's is refused: the user does)
export async function projectAdd(path: string, back = true): Promise<Project> {
  const remote = REMOTE.exec(path.trim())
  if (remote && !existsSync(path)) return hostProjectAdd(remote[1], remote[2], back)
  const abs = resolve(path)
  if (!statSync(abs, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`${path} is not a folder`)
  const top = await git({ path: abs }, 'rev-parse', '--show-toplevel').catch(() => '')
  const root = top || realpathSync(abs)
  const existing = state.projects.find(p => !p.host && !p.kind && p.path === root)
  if (existing && top && existing.git === false) (existing.git = true), pictures.delete(root), save(), changed() // added again after a git init
  if (existing) return unshelve(existing, back)
  return projectPush({ id: '', name: basename(root), path: root, git: !!top })
}

// the sidebar's + › Shell and Browser: a new shell in your home folder, or a page in a browser, each a workspace of
// the Terminals (kind shells) or Browsers project (made by the first one; a project like any other: dragged, folded, removed);
// a shell with project: a project's + › Terminal, a local workspace in its own folder (place: where, as wsNew's);
// project bot:<id>: that bot's own terminal (Bots › Terminal), one a bot, in its folder (<data>/bots/<id>: its work, its artifacts)
const URL_OK = /^(https?:\/\/\S+|about:blank)$/
let quick: Promise<unknown> = Promise.resolve()
// one at a time: two quick clicks would both pick terminal 1 (an id is taken only once its workspace is pushed)
type Quick = { kind: 'shells' | 'browsers'; url?: string; project?: string; place?: string; from?: unknown; byBot?: string /* main.ts' own word */ }
export function quickNew(o: Quick) {
  const r = quick.then(() => quickMake(o))
  quick = r.catch(() => {})
  return r
}
async function quickMake(o: Quick) {
  if (o.kind !== 'shells' && o.kind !== 'browsers') throw new Error('kind: shells or browsers')
  if (o.url !== undefined && !URL_OK.test(o.url)) throw new Error('url: http(s) only')
  const mine = o.project !== undefined && o.kind === 'shells' ? state.projects.find(p => p.id === o.project && p.kind !== 'browsers') : undefined
  const bot = o.kind === 'shells' && !mine ? state.bots?.find(b => `bot:${b.id}` === o.project) : undefined
  if (o.project !== undefined && !mine && !bot) throw new Error(`no project ${o.project} for a terminal`)
  const its = bot && state.workspaces.find(w => w.botTerm === bot.id)
  if (its && state.tabs.some(t => t.workspace === its.id && rtOf(t.id).status !== 'exited')) return its
  if (its) await wsRm(its.id) // its shell ended: a new one
  const p = mine ?? state.projects.find(p => p.kind === o.kind && !p.host) ?? projectPush({ id: '', name: o.kind === 'shells' ? 'Terminals' : 'Browsers', path: homedir(), git: false, kind: o.kind })
  const word = o.kind === 'shells' ? 'terminal' : 'browser'
  const names = new Set(state.workspaces.filter(w => w.project === p.id).map(w => w.name ?? w.id))
  let n = 1
  while (names.has(`${word} ${n}`)) n++
  const agents = agentCaller(o.from) || o.byBot // S116: an agent's or a bot's: its shell gets no secret-looking variables
  const ws = await wsNew({ project: p.id, local: true, another: true, name: bot?.name ?? `${word} ${n}`, ...(agents && { agent: 'agent' }), preset: o.kind === 'shells' && !bot ? 'shell' : 'none', ...(o.kind === 'browsers' && { browser: o.url ?? 'about:blank' }), ...(mine && o.place && { place: o.place }) })
  ws.name = o.url && o.url !== 'about:blank' ? new URL(o.url).host : `${word} ${n}` // its id is terminal-1: the name with its space; a page's site until its title comes
  if (o.kind === 'shells') ws.term = true
  if (bot) {
    Object.assign(ws, { name: bot.name, botTerm: bot.id, path: join(dir, 'bots', bot.id) })
    mkdirSync(ws.path, { recursive: true, mode: 0o700 }) // a bot that hasn't said a word yet has none
    addTab(ws.id, { kind: 'shell', ...(agents && { openedBy: '' }) })
  }
  save()
  changed()
  return ws
}

// No project (laki new --no-project, the new-workspace page's No project): a project of kind scratch, first in the
// sidebar, each of its workspaces a plain folder <data>/scratch/<id> of its own (no git, no worktree, no base branch);
// archived and restored like the rest; wsToProject makes one a project of its own, in place. ponytail: its folder stays when
// the workspace is deleted, as a Local one's does
export const scratchDir = () => join(dir, 'scratch')
export const scratchOf = (ws: Workspace) => state.projects.find(p => p.id === ws.project)?.kind === 'scratch'
export function scratchProject() {
  const have = state.projects.find(p => p.kind === 'scratch' && !p.archived)
  if (have) return have
  mkdirSync(scratchDir(), { recursive: true, mode: 0o700 })
  const p = projectPush({ id: '', name: 'No project', path: scratchDir(), git: false, kind: 'scratch' })
  state.projects = [p, ...state.projects.filter(x => x !== p)] // the sidebar's first
  save()
  return p
}
// Make it a project…: a No project workspace's folder becomes a project (a git one when it has git by now), the
// workspace its own (its Local)
export async function wsToProject(p: { ws?: unknown }) {
  const ws = findWs(String(p.ws ?? ''))
  if (findProject(ws.project).kind !== 'scratch') throw new Error(`${ws.name ?? ws.id} is in a project already`)
  const top = await git({ path: ws.path }, 'rev-parse', '--show-toplevel').catch(() => '')
  if (top && realpathSync(top.trim()) !== realpathSync(ws.path)) throw new Error(`its folder is inside another git repository (${top.trim()}): run git init in it first, or move it out`) // projectAdd would take that one
  const had = new Set(state.projects.map(x => x.id))
  const proj = await projectAdd(ws.path, false)
  if (ws.name && !had.has(proj.id)) proj.name = ws.name // a new one: the workspace's name; one you had keeps its own
  ws.project = proj.id
  ws.branch = ws.base = proj.git ? await git(proj, 'rev-parse', '--abbrev-ref', 'HEAD').catch(() => '') : ''
  save()
  changed()
  return proj
}

// a folder on an SSH host (host:path; a relative path or ~ is from its home): a repository's top level, or the folder
async function hostProjectAdd(host: string, path: string, back: boolean): Promise<Project> {
  const h = await hostUp(host)
  const want = path.startsWith('/') ? path : `${h.home}/${path.replace(/^~(\/|$)/, '')}`
  const where = 'cd "$1" 2>/dev/null || { echo "no folder $1" >&2; exit 1; }; echo "$(git rev-parse --show-toplevel 2>/dev/null)"; pwd -P'
  const { stdout } = await exec({ host, path: '/' }, 'sh', ['-c', where, 'sh', want], { timeout: 30000 }).catch(e => {
    throw new Error(`${host}:${path}: ${String(e.stderr || e.message).trim().split('\n').at(-1)}`)
  })
  const [top, real] = stdout.split('\n')
  const root = top || real
  if (!root?.startsWith('/')) throw new Error(`${host}:${path} is not a folder`)
  const existing = state.projects.find(p => p.host === host && p.path === root)
  if (existing) return unshelve(existing, back)
  const p = projectPush({ id: '', name: `${basename(root)} (${host})`, path: root, git: !!top, host }) // told apart from one here in every list
  void readHostCfg(p).then(changed)
  return p
}

function projectPush(p: Project) {
  const base = slug(p.name) || 'project'
  p.id = base
  for (let n = 2; state.projects.some(x => x.id === p.id); n++) p.id = `${base}-${n}`
  state.projects.push(p)
  save()
  if (!p.kind && !p.host) scanWidgets() // its .laki/extensions
  changed()
  return p
}

// a project archived (on false: back): out of the sidebar, the pickers, ⌘K and MCP's state (view leaves it and its
// workspaces out, archivedProjects lists it), its worktrees, chats and history kept; refused while one of its agents
// works or asks you. Its agents sleep (claude and codex resume their chats as they're looked at again), what can't
// sleep ends (a shell's tab closes; an agent's tab stays, Enter starts it); its restores wait (dormant), its
// scheduled tasks fail saying so, a new workspace in it is refused, its PRs aren't scanned
export function projectArchive(o: { project: string; on: boolean }) {
  const p = findProject(o.project)
  if (p.kind) throw new Error(`${p.name} can't be archived`)
  if (!o.on) return void unshelve(p)
  const wss = new Set(state.workspaces.filter(w => w.project === p.id && !w.archived).map(w => w.id))
  const tabs = state.tabs.filter(t => wss.has(t.workspace))
  const live = (t: Tab) => !!sessions.get(t.id) && !sessions.get(t.id)!.exited && !asleep.has(t.id)
  const busy = tabs.filter(t => live(t) && (tracked(t) ? ['running', 'waiting'].includes(rtOf(t.id).status) : shellAgents.has(t.id)))
  if (busy.length) throw new Error(`${p.name}: ${busy.map(t => t.name).join(', ')} ${busy.length > 1 ? 'are' : 'is'} working or asking you; archive it once ${busy.length > 1 ? 'they finish' : 'that ends'}`)
  if (state.flows?.some(r => r.project === p.id && !FLOW_ENDED.includes(r.status))) throw new Error(`${p.name}: a workflow runs in it; archive it once that ends (or stop it)`)
  for (const w of wss) stopTunnels(w), stopShares({ ws: w }) // nothing of it stays public with no row to show it
  for (const t of tabs) {
    if (queued.has(t.id)) dormant.add(t.id) // a restore not started yet: it waits for the project to come back
    if (!live(t)) continue
    try {
      sleepNow(t.id)
    } catch {
      sessions.get(t.id)!.end('\r\n\x1b[90m[ended: its project was archived]\x1b[0m\r\n')
    }
  }
  p.archived = Date.now()
  log(`archived project ${p.id}`)
  save()
  changed()
}
export const projectArchived = (id: string) => !!state.projects.find(p => p.id === id)?.archived
// back from the archive (its menu's Undo, Settings' Bring back, its folder added again)
function unshelve(p: Project, back = true) {
  if (p.archived && !back) throw new Error(`${p.name} is archived: the user brings it back (Settings › Archived projects)`)
  if (p.archived) delete p.archived, log(`project ${p.id} back from the archive`), save(), changed()
  return p
}

export function projectRm(ref: string) {
  const p = findProject(ref)
  // worktrees, and the folder's sessions scheduled tasks made (their own agents): delete them first
  const live = state.workspaces.filter(w => w.project === p.id && (w.kind === 'worktree' || w.schedule) && !w.archived)
  if (live.length) throw new Error(`${p.name} has workspaces: delete them first (${live.map(w => w.id).join(', ')})`)
  for (const w of state.workspaces.filter(w => w.project === p.id)) dropWs(w), rmStorage(w) // their storage folders too
  void spareDrop(p), delete state.widgetGrants?.[`project:${p.id}`] // F7: its spare worktree; U242: its tools' Always
  state.projects = state.projects.filter(x => x !== p)
  state.schedules = state.schedules?.filter(s => s.project !== p.id) // its tasks go with it
  state.todos = state.todos?.filter(t => t.project !== p.id), state.makingWs = state.makingWs?.filter(m => m.project !== p.id) // and its board's to-dos; R191: its workspaces cut off as they were made: neither Finish nor Remove works without it
  secretsDrop(p.id) // and the secrets kept for it (secrets.ts): a project later named the same gets the same id
  flowTrustDrop(Object.keys(state.flowTrust ?? {}).filter(k => k.startsWith(`project:${p.id}:`)), state.flowTrust) // its workflows' trust and trusted texts (workflow.ts' agentKey)
  if (state.settings?.railPlans) state.settings.railPlans = state.settings.railPlans.filter(x => x.project !== p.id) // and its specs' rail pins
  if (p.host && !state.projects.some(x => x.host === p.host)) void hosts.get(p.host)?.then(h => h.master.kill(), () => {}) // its host's last
  save()
  if (!p.kind && !p.host) scanWidgets() // its .laki/extensions go from the list (their stores stay)
  changed()
}

// ---------- tabs

// this Mac's environment without the daemon's own (Electron as node, Laki's, a Claude Code session's): what a
// tab's or a widget's command starts from
export function plainEnv() {
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined || k.startsWith('ELECTRON_') || k.startsWith('LAKI_') || k === 'CLAUDECODE' || k.startsWith('CLAUDE_CODE_')) continue
    env[k] = v
  }
  return env
}

// an agent tab's: with hideSecrets on, the daemon's own environment without its secret-looking names (shared/env.ts:
// its agent's own key, its profile's envAllow and the project's pass); Settings', the project's and the profile's env go on
// top as ever. S116: a shell an agent or a bot opened too (Tab.openedBy), never one of yours
export function childEnv(ws: Workspace, tab: Tab, extra: Record<string, string> = {}) {
  const agent = tab.kind === 'agent'
  const allow = () => [...envAllowOf(agent ? tab.preset : undefined, (agent ? presetOf(tab) : presetNamed(tab.openedBy))?.envAllow), ...projAllow(ws.project)]
  const base = (agent || tab.openedBy !== undefined) && state.settings?.hideSecrets ? envSplit(plainEnv(), allow()).pass : plainEnv()
  return { ...base, ...lakiEnv(ws, tab, extra) }
}
// the names an agent of this profile doesn't get (What it sees, laki doctor): none while hideSecrets is off
const projAllow = (id?: string) => state.projects.find(p => p.id === id)?.envAllow ?? [] // S116
export const heldWhyFrom = (agent: string, profile?: string, project?: string) => (state.settings?.hideSecrets ? envSplit(plainEnv(), [...envAllowOf(agent, presetNamed(profile)?.envAllow), ...projAllow(project)]).why : {}) // each one's reason: its name, or its value's shape (never the value)

// what Laki adds to a tab's environment: over this Mac's (childEnv), or all of it on an SSH host (hostScript); hooks:
// where its agents' hook files are
export function lakiEnv(ws: Workspace, tab: Tab, extra: Record<string, string> = {}, hooks = dir): Record<string, string> {
  const storage = tab.id ? storageOf(ws) : ws.storage // teardown's stand-in makes none
  const port = wsPort(ws, state.projects.find(p => p.id === ws.project))
  return {
    // an agent's links as links (OSC 8: claude's [#12](url) shows #12, xterm opens it); an env below may say 0. Not
    // in shells: tools that honor it put the escapes in piped output too
    ...(tab.kind === 'agent' && { FORCE_HYPERLINK: '1' }),
    ...(!ws.host && ghTab(ws)), ...state.settings?.env, // C52: its project's GitHub account; Settings → General: every session's
    ...projectConfig(ws).env,
    ...presetOf(tab)?.env,
    ...(!ws.host && accountEnv(tab.account)), // its account's config folder (accounts.ts): none for the agent's own
    ...(tab.kind === 'agent' && state.settings?.progress && { LAKI_PROGRESS: '1' }), // the laki skill: report how far along with laki progress
    TERM: 'xterm-256color',
    COLORTERM: 'truecolor',
    TERM_PROGRAM: 'laki',
    LAKI_APP: 'true', // an agent (or its skill) can tell it runs in Laki
    LAKI_WORKSPACE: ws.id,
    LAKI_TAB: tab.id,
    ...(port && { PORT: String(port), ...((u => u && { LAKI_URL: u })(wsProxyUrl(ws))) }), // F95: none in Terminals and Browsers; F5: its own address, by the workspace proxy, to $PORT
    ...isolationEnv(port ?? 0, ws.project), // F7: LAKI_SLOT, PORT_1…9, LAKI_DB_SUFFIX, COMPOSE_PROJECT_NAME
    ...(!ws.host && { LAKI_HOME: dir }), // the laki CLI's: there's none on a host
    LAKI_PROJECT_PATH: (p => (p?.host || !ws.host ? p?.path : undefined))(state.projects.find(p => p.id === ws.project)) ?? ws.path, // the repo itself: setup copies .env etc. from it (a codespace's: its own)
    ...(storage && { LAKI_STORAGE_FOLDER: storage }), // its files for the user to keep: every tab's the same
    // ponytail: these replace one the user set
    ...(tab.preset === 'opencode' && { OPENCODE_CONFIG_DIR: join(hooks, 'opencode') }), // Laki's plugin, on top of the user's config
    ...(tab.preset === 'claude' && !ws.host && statusLineEnv(ws, tab)), // its status line's JSON kept, yours run after (meters.ts)
    ...extra,
  }
}

// where statusline.sh keeps the tab's JSON, and your own command it runs (always given: the setting turned on while it
// runs then works too)
function statusLineEnv(ws: Workspace, tab: Tab): Record<string, string> {
  mkdirSync(statusDir, { recursive: true, mode: 0o700 })
  const own = ownStatusLine(ws, tab)
  return { LAKI_STATUSLINE_DIR: statusDir, ...(own && { LAKI_STATUSLINE_CMD: own }) }
}

// projectNetAllow: a host a sandboxed agent's list has in this project (the card's Allow this domain), or taken off
// (rm); the user's alone (gates.ts). A tab gets it as it starts (its settings file is written then)
export function projectNetAllow(p: { project?: unknown; host?: unknown; rm?: unknown }) {
  const proj = state.projects.find(x => x.id === String(p.project ?? ''))
  if (!proj) throw new Error(`no project ${String(p.project ?? '')}`)
  const host = String(p.host ?? '').trim().toLowerCase()
  if (!netEntryOk(host)) throw new Error(`a host's name (example.com, *.example.com, localhost:3000): ${host || 'none'}`)
  const now = (proj.netAllow ?? []).filter(h => h !== host)
  proj.netAllow = p.rm ? now : [...now, host].slice(-200)
  if (!proj.netAllow.length) delete proj.netAllow
  save()
  changed()
  return { project: proj.id, netAllow: proj.netAllow ?? [] }
}

// adopt: a terminal that outlived the daemon (ptyAdopt): nothing is started, its start's keys are the ones it has
export type SpawnOpts = { cmd?: string; prompt?: string; resume?: boolean; env?: Record<string, string>; cwd?: string; adopt?: { pty: HostPty; cols: number; rows: number; hook: string; token: string } }

const uncovered = (t: Tab) => t.preset === 'claude' && ungated.has(t.id) && toolGateOn() && !!sessions.get(t.id) && !sessions.get(t.id)!.exited && !asleep.has(t.id)
// a tab whose command its sandbox stopped (the view's boxed): started once more without it, its chat resumed. The tab's
// switch only (its profile keeps its sandbox; a closed tab reopened keeps the tab's); the user's alone (gates.ts)
export function tabUnbox(p: { tab?: unknown }) {
  const tab = findTab(String(p.tab ?? ''))
  if (tab.kind !== 'agent' || (!sandboxed(tab) && !wrapped(tab))) throw new Error(`${tab.name} isn't in a sandbox`)
  if (wrapped(tab)) tab.wrap = false // the wrapper's: its own sandbox (if any) stays as it was
  else tab.sandbox = false
  rtOf(tab.id).boxed = undefined
  save()
  if (!asleep.has(tab.id)) spawnTab(tab, { resume: true }) // asleep: it starts so as it wakes
  changed()
  return { restarted: !asleep.has(tab.id) }
}
export function gateRestart(p: { tab?: string } = {}) {
  const all = state.tabs.filter(t => uncovered(t) && (!p.tab || t.id === findTab(p.tab).id))
  const idle = all.filter(t => rtOf(t.id).status === 'idle' && !asking(t.id))
  let restarted = 0
  for (const t of idle)
    try {
      spawnTab(t, { resume: true })
      restarted++
    } catch (e) {
      log(`gate restart ${t.id}: ${(e as Error).message}`) // its folder gone, a policy's no: the others still start
    }
  if (restarted) changed()
  return { restarted, left: all.length - restarted }
}
export function spawnTab(tab: Tab, o: SpawnOpts = {}) {
  rtOf(tab.id).unresumed = undefined // started again: unresumedAdd says if it fails again
  const ws = findWs(tab.workspace)
  if (!ws.host && !existsSync(ws.path)) throw new Error(`${ws.path} is gone`)
  // a managed policy's agents and approvals at every start (a restore, a wake, Enter), not only as the tab is made
  // (tabSpec): a tab made before a lock doesn't come back as it was. Refused: it stays ended, a notice in Laki's window
  // says why (a restore's error reaches no one else: daemon.log)
  if (tab.kind === 'agent') {
    const pr = presetOf(tab)
    try {
      policyAgent(tab.preset ?? 'custom', tab.perm === undefined ? pr?.perm : tab.perm || undefined, ownArgs(tab.preset, pr?.args), tab.cmd)
    } catch (e) {
      wsLog(ws, `${tab.name}: not started: ${(e as Error).message}`)
      try {
        alertShow({ title: 'Not started', text: `${tab.name}: ${(e as Error).message}`, to: tab.id, from: { tab: tab.id } }, 'notice') // from it: a minute's limit per tab, so each refused one says so
      } catch {} // a minute's notices used up, or the workspace hidden: daemon.log has it
      throw e
    }
  }
  // R8: over a spend cap a new chat's first prompt waits in its tab's queue (cap.ts promptWaits): it starts without it
  if (tab.kind === 'agent' && o.cmd === undefined && !o.adopt && o.prompt && !o.resume && tracked(tab) && promptWaits(tab, o.prompt)) o = { ...o, prompt: undefined }
  const marker = setupMarker(ws)
  const wait = tab.kind === 'agent' && existsSync(marker) ? `printf '\\033[90mwaiting for the setup script (see the setup tab)…\\033[0m\\r\\n'; /bin/sh -c ${q(`while [ -e ${q(marker)} ]; do sleep 0.3; done`)}; ` : '' // in sh: fish has no do/done
  let file = shell
  let args: string[]
  // what its hooks carry, new each start: an SSH host's escape codes (hostTab), a local one's laki hook (LAKI_HOOK,
  // main.ts' hookWho): another tab's process can't report this one's turns
  const hookKey = o.adopt?.hook ?? randomBytes(12).toString('hex')
  // S12: and what its laki calls carry (conn.ts' rpc): the daemon knows the tab by it, whatever its process tree became.
  // None on a host (no CLI there reaches this daemon)
  const tabToken = o.adopt ? o.adopt.token : ws.host ? '' : randomBytes(32).toString('hex')
  let argEnv: Record<string, string> | undefined // an agent's values (agentCmd)
  let marks: ShellMarks | undefined // F118
  if (o.adopt) args = []
  else if (ws.host) [file, args] = ['/bin/sh', ['-c', wait + hostTab(ws, tab, o, hookKey)]]
  else if (tab.kind === 'shell') {
    const t = termShell()
    if (t.gone) {
      log(`${tab.name}: its shell, ${t.gone}, isn't there: the login shell instead`)
      if (!shellGone.has(t.gone)) {
        shellGone.add(t.gone) // once a run: a notice, kept until closed
        try {
          alertShow({ title: 'Your shell is gone', text: `${t.gone} isn't there: shell tabs start your login shell (${shell}) until you pick another in Settings › Terminal › Shell.`, to: tab.id }, 'notice', 'Laki')
        } catch {}
      }
    }
    if (state.settings?.shellMarks !== false) marks = shellMarks(t.path)
    ;[file, args] = [t.path, marks?.args ?? ['-l']]
    if (tab.shell !== (file === shell ? undefined : file)) (tab.shell = file === shell ? undefined : file), save() // what varsIn quotes for, an adopted tab's too
  }
  else {
    if (tab.kind === 'agent' && o.cmd === undefined && wrapped(tab) && !wrapBin()) { // S13: bwrap on Linux
      // its wrapper sandbox can't start: neither does it (never without the sandbox it was set up with)
      wsLog(ws, `${tab.name}: not started: ${WRAP_MISSING}`)
      try {
        alertShow({ title: 'Not started', text: `${tab.name}: ${WRAP_MISSING}`, to: tab.id, from: { tab: tab.id } }, 'notice')
      } catch {}
      throw new Error(WRAP_MISSING)
    }
    const later = tab.kind === 'agent' && o.cmd === undefined && promptLater(tab, o.prompt, !!o.resume) // typed in once it's ready, off argv
    if (later) (tab.queue = [o.prompt!, ...(tab.queue ?? [])]), save()
    const a = tab.kind === 'agent' && o.cmd === undefined ? agentCmd(tab, later ? undefined : o.prompt, !!o.resume) : undefined
    argEnv = a?.env
    args = [tab.preset === 'acp' ? '-lc' : '-lic', wait + (o.cmd ?? a?.cmd ?? (tab.cmd || 'true'))] // an ACP agent's stdout is its protocol: no interactive shell's
  }
  const old = sessions.get(tab.id)
  old?.kill()
  if (old && tab.kind === 'agent' && !asleep.has(tab.id) && !tab.flying && ['running', 'waiting'].includes(rtOf(tab.id).status)) runHooks.gone?.([tab.id], 'its agent was started again during its turn', 'failed') // R178: that turn went with it (flying: a message on its way goes in again)
  asleep.delete(tab.id)
  // its account (claude, codex on this Mac): kept from its first start, so a restart or a resume stays on it
  const account = ws.host ? undefined : accountFor(tab, presetOf(tab)?.account)
  if (account !== tab.account) (tab.account = account), save()
  if (tab.preset === 'acp' && ws.host) throw new Error('ACP agents run on this Mac, not an SSH host')
  if (state.settings?.ptyHost) ptyWake() // none up since a failed start: tried now, for the next terminal
  const viaHost = !!state.settings?.ptyHost && ptyTakes() && tab.preset !== 'acp' // R6: its terminal in the pty host, where it outlives this daemon
  const ptyId = `${tab.id}.${randomBytes(6).toString('hex')}`
  const at = tab.kind === 'ship' ? ws.path : wsDir(ws) // F6: a monorepo project's first folder; Ship's git runs from the top
  const from = o.cwd ?? (tab.kind === 'shell' && !o.adopt ? tab.again?.cwd : undefined) // R161: the folder it was last in, when its start failed before
  const there = !!from && !!statSync(from, { throwIfNoEntry: false })?.isDirectory()
  const s = new Session(tab.id, file, args, { cwd: ws.host ? dir : there ? from! : at, env: markedEnv(childEnv(ws, tab, { ...o.env, ...argEnv, ...(file !== shell && !ws.host && { SHELL: file }) /* a picked shell's own: what it starts ($SHELL) is it too */, ...(!ws.host && tabKeysPut(tab.id, hookKey, tabToken)) }), marks), ...lastSize, ...(o.adopt ? { cols: o.adopt.cols, rows: o.adopt.rows, pty: () => o.adopt!.pty } : tab.preset === 'acp' ? { pty: p => new AcpPty(tab.id, p, o.resume ? undefined : o.prompt, !!o.resume) } : viaHost && { pty: p => new HostPty(ptyId, p) }) })
  if (!o.adopt) typedBy.delete(tab.id) // S89: a new process: what an agent typed into the old one is gone
  // R6: in the pty host, its start's keys are kept (pty.json, 0600) for the daemon that finds it there after this one
  if (s.pty instanceof HostPty) {
    const id = s.pty.id
    ptyKept[tab.id] = { id, hook: hookKey, token: tabToken, v: 1, ...(typedBy.has(tab.id) && { agent: true }) }
    ptySave()
    s.pty.onExit(() => ptyKept[tab.id]?.id === id && !ptyLost(id) && (delete ptyKept[tab.id], ptySave())) // told gone for a lost connection: kept, to take it back (ptyBack)
  }
  wsLog(ws, () => `${tab.name}: ${[file, ...args].join(' ').slice(0, 600)} (in ${ws.host ? `${ws.host}:` : ''}${at})`) // what it runs, as a shell line
  Object.assign(s, { hookKey, tabToken, agent: tab.kind === 'agent' })
  s.onProgram = () => programSeen(tab, s)
  sessions.set(tab.id, s)
  half.delete(tab.id) // a new process, an empty box
  if (from && !there && !ws.host) setImmediate(() => s.output(`\x1b[90m[${noKeys(from).slice(0, 300)} isn't there any more: started in the workspace's folder]\x1b[0m\r\n`)) // R161: under its last screen (restoreNow's prelude)
  if ((rtOf(tab.id).aliasPerm = tab.kind === 'agent' && !ws.host && o.cmd === undefined ? aliasPermOf(tab.preset) : undefined) && !o.adopt) s.output(`\x1b[33m[your shell's alias for ${agentBin(tab.preset as Agent)} sets its mode, not Laki: ${rtOf(tab.id).aliasPerm}]`.slice(0, 125) + '\x1b[0m\r\n')
  const born = Date.now()
  const r = rtOf(tab.id)
  // a hook on the host: OSC 7717 ; key ; state ; base64 JSON. Only with this start's key: a file shown in the tab
  // can't make one up
  if (ws.host)
    s.onHook = d => {
      const [key, st, b64 = ''] = d.split(';')
      if (key !== hookKey || !st) return
      let payload = {}
      try {
        payload = JSON.parse(Buffer.from(b64, 'base64').toString('utf8') || '{}')
      } catch {}
      hook({ tab: tab.id, state: st, payload })
    }
  // a waiting tab's ask is read off its screen: what it prints (the menu drawn late, moved, answered from the keyboard)
  // is read again 300 ms later, and a view goes out only when the ask isn't the one the last view gave
  let asking: ReturnType<typeof setTimeout> | undefined
  const wrapOn = wrapped(tab)
  s.onOutput = data => {
    if (wrapOn) wrapSeen(tab, data)
    if (tab.kind === 'setup' && Date.now() - setupSent > 500) (setupSent = Date.now()), setTimeout(changed, 500) // its tail, 2 a second
    if (r.status !== 'waiting' || asking) return
    asking = setTimeout(() => {
      if (((asking = undefined), s.plain !== undefined)) plainMoved(tab, s)
      else if (r.status === 'waiting' && JSON.stringify(s.ask() ?? null) !== r.askKey) changed()
    }, 300)
  }
  r.status = o.prompt && !o.resume ? 'running' : 'idle'
  delete r.staleSecrets // started now: with what the Keychain gives
  if (o.prompt && !o.resume) prompted.set(s, born) // hookTick: a prompt it was given
  r.since = undefined // a turn started by a prompt, not by Enter (input): it always notifies
  r.done = false
  delete r.ended, (s.onCmd = (cmd, code, ms) => tab.kind === 'shell' && !shellAgents.has(tab.id) && (busyShells.delete(tab.id) && changed() /* R376: at its prompt now, not at the next look */, scriptEnded(tab, { kind: 'shell', code, ms }, cmd))) // F117
  s.onExit = code => {
    if (sessions.get(tab.id) === s) sessionEnded(tab, s) // R118: what was being typed into it, in its queue again
    const died = s.pty instanceof HostPty && ptyDiedMod.comesBack(tab) ? s.pty.died : undefined // R175: with its host: it comes back, or stays ended
    if (sessions.get(tab.id) === s && tab.kind === 'agent' && rtOf(tab.id).status === 'running' && !asleep.has(tab.id) && died !== 'back') stuck(tab, 'exited', { code }) // #3: died mid-turn (one we ended isn't in sessions)
    if (sessions.get(tab.id) === s && tab.kind === 'agent' && ['running', 'waiting'].includes(rtOf(tab.id).status) && !asleep.has(tab.id)) setTimeout(() => (died === 'back' || sessions.get(tab.id) === s) && runHooks.gone?.([tab.id], died ? "the terminals' process stopped during its turn" : `its agent ended (code ${code})`, 'failed'), died ? 0 : RUN_GONE_MS).unref() // R178: its turn's own end may still be on its way
    if (tab.kind === 'setup' && sessions.get(tab.id) === s && code !== 0) s.term.write('', () => setupFailed(ws, tab, code, s.screenText(6)))
    if (tab.kind === 'setup') rmSync(setupMarker(ws), { force: true }), freshDrop(`setup|${ws.id}`), (yours => s.term.write('', () => scriptLog(ws, 'setup', tab.cmd ?? '', born, code, s.allText().replace(/\s*\[process exited[^\]]*\]\s*$/, ''), yours)))(sessions.get(tab.id) !== s) // less the session's own exit line
    // one we ended (close, restart, wake, archive, shutdown) is no longer in sessions: not this tab's end any more
    if (sessions.get(tab.id) !== s) return
    if (asleep.has(tab.id)) return changed() // put to sleep (sleepTick): it stays, and says so
    // `exit` closes a shell's tab, a clean exit a command's. An AI agent's stays, any exit: its last screen (the chat id
    // it printed) is there, and Enter resumes it. A host's shell that lost its connection (ssh's 255) stays too
    if (!died && ((tab.kind === 'shell' && (!ws.host || code !== 255)) || (tab.kind === 'agent' && code === 0 && !tracked(tab))) && state.tabs.includes(tab)) return closeTab(tab.id), void termGone(ws.id).catch(() => {})
    changed()
    if (died === 'back') return void s.output("\x1b[90m[the terminals' process stopped: this one comes back]\x1b[0m\r\n")
    if ((tab.kind === 'script' || tab.kind === 'dev') && !died) scriptEnded(tab, { kind: tab.kind, code, ms: Date.now() - born }) // F117
    if (tab.kind !== 'agent' && tab.kind !== 'dev' && tab.kind !== 'script' && !((ws.host || died) && tab.kind === 'shell')) return
    s.term.write('', () => {
      wsLog(ws, () => `${tab.name}: ended with code ${code} after ${Math.round((Date.now() - born) / 1000)} s: ${s.screenText(4).trim().slice(-300)}`) // why a chat didn't come back (development mode)
      if (code !== 0 && restoredAt.has(tab.id) && Date.now() - born < RESUME_WATCH()) unresumedAdd(tab, `ended with code ${code} after ${Math.round((Date.now() - born) / 1000)} s: ${s.screenText(4).trim().split('\n').at(-1)?.slice(-200) ?? ''}`)
      if (tab.preset === 'gemini') (id => id && id !== tab.resumeId && ((tab.resumeId = id), save()))(agyResume(s.screenText(12))) // agy's chat: the id it printed as it exited
      // a chat id claude/codex don't have (e.g. one with no message was never saved): Enter starts a new one. Only as it
      // starts (RESUME_FAIL): later, a chat's own words on the screen ("session not found") don't drop its id; an adopted
      // one (R6) started long before `born`
      if (tab.resumeId && code !== 0 && !o.adopt && Date.now() - born < RESUME_FAIL && CHAT_GONE.test(s.screenText(8))) {
        tab.resumeId = undefined
        save()
        s.output('\x1b[90m[that chat can\'t be resumed · press Enter to start a new one]\x1b[0m\r\n')
      } else {
        // an agent that refused its own command line as it started (clap's words, codex's and agy's; claude's): what adds flags
        if (tab.kind === 'agent' && code !== 0 && Date.now() - born < RESUME_FAIL && ARGS_REFUSED.test(s.screenText(12))) s.output(`\x1b[33m[it refused its arguments: Laki adds the profile's model, effort and permission mode${(a => (a ? `; your shell's alias ${agentBin(tab.preset as Agent)} adds ${a.slice(0, 120)}` : ''))(aliasOf[tab.preset ?? ''])}. Settings › Agents & profiles has the profile's Arguments]\x1b[0m\r\n`)
        s.output(tab.script === 'deploy' ? '\x1b[90m[Run ▾ › Deploy runs it again]\x1b[0m\r\n' : '\x1b[90m[press Enter to start it again]\x1b[0m\r\n')
      }
    })
  }
  changed()
  return s
}

// R6: terminals that outlive the daemon (settings.ptyHost; docs/dev/agents.md). The pty host keeps them; pty.json says
// whose each is and its start's keys (LAKI_HOOK, LAKI_TAB_TOKEN: their files, tabKeysPut's, which live on), so its
// hooks and laki calls are still its own. ptyAdopt, before restoreAll: every live one of a tab that's still here gets
// its Session back, the mirror drawn from the host's buffer; the rest are ended. restoreAll leaves those tabs alone.
// A turn under way (running, or waiting on the user) is kept too (status, turnAt: changed()'s ptyTurns, written only as
// it changes), so an adopted agent mid-turn reads so until its Stop hook: its queue waits, workflows don't send
// agent (S89): an agent typed into it (typedBy), so its laki calls stay the agent's under the next daemon; v: an entry that
// can say so (one from before 0.113 can't)
type PtyKept = Record<string, { id: string; hook: string; token: string; v?: 1; agent?: true; status?: 'running' | 'waiting'; turnAt?: number }>
const ptyFile = join(dir, 'pty.json')
export const adopted = new Set<string>() // R187: tabs whose terminal this daemon found running: a turn's end kept meanwhile counts at any age (hookSpool.ts)
let ptyKept: PtyKept = {}
const ptySave = () => writeAtomic(ptyFile, JSON.stringify(ptyKept), 0o600)
function ptyTurns() {
  let moved = false
  for (const [id, k] of Object.entries(ptyKept)) {
    const r = rt.get(id)
    const status = r?.status === 'running' || r?.status === 'waiting' ? r.status : undefined
    if (k.status === status) continue
    moved = true
    if (status) Object.assign(k, { status, turnAt: r!.turnFrom ?? k.turnAt ?? Date.now() })
    else delete k.status, delete k.turnAt
  }
  if (moved) ptySave()
}
export async function ptyAdopt() {
  if (!state.settings?.ptyHost) return void (await ptyGone().catch(() => {})) // turned off since: nothing runs unseen
  try {
    await ptyUp()
    const was = readJson<PtyKept>(ptyFile) ?? {}
    for (const p of await ptyList()) await adoptPty(p, was, 'outlived the daemon')
    for (const id of Object.keys(ptyKept)) if (!sessions.has(id)) delete ptyKept[id]
    ptySave()
    save()
  } catch (e) {
    log(`pty host: ${(e as Error).message}`) // none: terminals are this daemon's own, as before, until a try later gets one (ptyHost.ts retry)
    ptyKept = readJson<PtyKept>(ptyFile) ?? {} // whose each is, for that try: what still runs there goes back to its tab, or ends if the tab started another (ptyBack)
  }
}

// a terminal the host runs, back to its tab (kept: whose each is), else ended there
async function adoptPty(p: { id: string; pid: number; cols: number; rows: number; exit?: number }, kept: PtyKept, why: string) {
  const [tabId, k] = Object.entries(kept).find(([, v]) => v.id === p.id) ?? []
  const tab = state.tabs.find(t => t.id === tabId)
  const ws = tab && state.workspaces.find(w => w.id === tab.workspace)
  if (!tab || !k || !ws || ws.archived || p.exit !== undefined) return ptyForget(p.id)
  try {
    const hp = new HostPty(p.id)
    hp.pid = p.pid
    const d = await hp.attach() // throws only when the host says it isn't there
    if (k.agent || (!k.v && tab.kind === 'shell' && (state.tabs.some(t => t.workspace === ws.id && t.kind === 'agent') || ws.closed?.some(c => c.kind === 'agent')))) typedBy.add(tab.id) // S89: till you type there; not known (an older Laki's), beside an agent: taken as its
    const s = spawnTab(tab, { adopt: { pty: hp, cols: p.cols, rows: p.rows, hook: k.hook, token: k.token } })
    if (hp.waiting) hp.onLate = (d, cut) => s.replay(d, cut) // R42: no answer yet: its tab is here, its output comes as the host answers
    else s.replay(d, hp.cutOff)
    adopted.add(tab.id)
    if (k.status && tab.kind === 'agent') Object.assign(rtOf(tab.id), { status: k.status, ...(k.turnAt && { turnFrom: k.turnAt }) }) // mid-turn: till its hooks say otherwise; a shell's question is read again (shellWaits.ts)
    hp.flow() // what it printed meanwhile: after its buffer
    tab.again = undefined // keepShells' (a stop that kept it): it still runs, nothing to bring back at a later start
    log(`${tab.id}: its terminal ${why} (pid ${p.pid})`)
  } catch (e) {
    log(`${tab.id}: its terminal not taken back: ${(e as Error).message}`)
    sessions.delete(tab.id)
    ptyForget(p.id)
  }
}
// a terminal told gone for a lost connection whose tab is still here, its process still in the host (ptyHost.ts
// orphans: never ended): taken back as a restart's is; ended there when its tab started another meanwhile
const ptyHeld = () => new Set(Object.entries(ptyKept).flatMap(([t, v]) => (state.tabs.some(x => x.id === t) ? [v.id] : [])))
const ptyBack = async (p: { id: string; pid: number; cols: number; rows: number; exit?: number }) => ((s => s && !s.exited)(sessions.get(Object.entries(ptyKept).find(([, v]) => v.id === p.id)![0])) ? ptyForget(p.id) : adoptPty(p, ptyKept, 'came back with its host')) // its tab started another meanwhile (in Laki: the host was away): this one ends
ptyHooks({ changed, quitting: ptyDiedMod.keptNow, died: ptyDiedMod.died, on: () => !!state.settings?.ptyHost, keep: ptyHeld, regained: () => void ptyList().then(async l => { for (const p of l) if (ptyLost(p.id) && ptyHeld().has(p.id)) await ptyBack(p) }).catch(e => log(`pty host: ${(e as Error).message}`)) })

const RESUME_FAIL = 30000 // ms: a resume of a chat that isn't there fails at once
// CHAT_GONE (shared/screens.ts): what claude --resume / codex resume print for a chat id they don't have

// why addTab would refuse an agent: checked before wsNew makes a worktree for it
// an agent's laki new / laki tab (from, agentCaller): an agent of a preset or a shell, never a command it picks (--cmd,
// or a preset whose agent is a command): a prompt injected into it would leave a program of its own running elsewhere
// nor one that never asks (neverAsks: its own pick, else its profile's mode or flags), as workflows' bypassIn
export function agentNoCmd(o: { preset?: string; cmd?: string; perm?: string; sandbox?: boolean }) {
  if (ownCmd(o)) throw new Error("an agent can't start a command of its own (--cmd, or a command preset): the user starts it")
  if (startsAskless(o)) throw new Error(`an agent can't start an agent ${askless()}: the user starts it`)
}
// agentNoCmd's two questions (main.ts' clientNo asks them for a trusted client: without cmd, without yolo): a command of
// its own (--cmd, custom, a command profile), and an agent that never asks (its pick, else its profile's mode or flags)
export const ownCmd = (o: { preset?: string; cmd?: string }) => !!o.cmd?.trim() || o.preset === 'custom' || presetNamed(o.preset)?.agent === 'command'
export function startsAskless(o: { preset?: string; perm?: string; sandbox?: boolean }, max = state.settings?.agentPermMax) {
  const pr = presetNamed(o.preset || state.settings?.agent || 'claude')
  const agent = pr?.agent || o.preset || state.settings?.agent || 'claude'
  const args = ownArgs(agent, pr?.args)
  const never = neverAsks(agent, o.perm ?? pr?.perm, args) && !codexBoxed(agent, o.perm ?? pr?.perm, args, o.sandbox === false || pr?.sandbox === false) // A83
  return max /* A85: the user's ceiling, where set: what never asks ranks as bypass; S77: a mode its flags set wins over any other */ ? !withinCeiling(never ? 'bypassPermissions' : permInArgs(agent, args) ? permOfArgs(agent, args) : (o.perm ?? pr?.perm), max) : never
}
export const askless = () => (max => (max ? `above the permission ceiling (${PERM_WORDS[max]}: Settings › Agents & profiles)` : 'that never asks (bypass permissions, or approvals off)'))(state.settings?.agentPermMax)
function presetCheck(preset?: string, cmd?: string) {
  if (preset === 'custom' && !cmd?.trim()) throw new Error('custom preset: command missing')
  if (preset && !isAgent(preset) && preset !== 'shell' && preset !== 'custom' && !presetNamed(preset))
    throw new Error(`unknown preset ${preset} (see Settings › Agents & profiles)`)
}

// a model and effort for an agent's flags: a name (it goes on the command line, quoted), an effort it takes; a
// permission mode it has (PERMS), fast mode where there is one
export function modelCheck(agent: string, model?: string, effort?: string, perm?: string, fast?: boolean, sandbox?: boolean, subagents?: number) {
  const perms = PERMS[agent as Agent]
  if (sandbox && !SANDBOX[agent as Agent]) throw new Error(`${agent} has no sandbox here`)
  if (sandbox && perm === 'bypassPermissions') throw new Error(SANDBOX_NO)
  if (perm && !perms?.some(p => p[0] === perm)) throw new Error(perms ? `permission mode ${perm}? ${perms.map(p => p[0]).join(', ')}` : `${agent} has no permission modes here`)
  if (fast && !FAST[agent as Agent]) throw new Error(`${agent} has no fast mode`)
  subagentsCheck(agent, subagents)
  if (model && !/^(?!-)[\w.:/@[\]-]{1,120}$/.test(model)) throw new Error(`model ${model}? a name like opus, or provider/model`) // not a flag either
  // an ACP agent's effort: its own to refuse (acp.ts choose says so)
  if (effort && agent !== 'acp' && !EFFORTS[agent as Agent]?.includes(effort) && !effortsSaid.get(agent)?.has(effort)) throw new Error(EFFORTS[agent as Agent] ? `effort ${effort}? ${EFFORTS[agent as Agent]!.join(', ')}` : `${agent} takes no effort`)
}

// opencode starts on its last used model, saying nothing, when it doesn't know the one asked for (an orchestrator's
// guess): checked against `opencode models` first, run as its tab would be (the folder, Settings', the project's and the
// profile's env, Laki's config dir: a provider of their own is listed), kept 10 minutes per folder and env; a miss reads
// it again unless it was just read (a model added meanwhile). None read, as when it isn't installed: let through. Not on
// a host: its opencode isn't this one
const ocModels = new Map<string, { at: number; list: Promise<string[] | undefined> }>()
// A16: `opencode models` in a folder with this env (its tab's: Laki's config dir, a provider of their own), its ids
export const opencodeEnv = (more?: Record<string, string>) => ({ ...plainEnv(), ...state.settings?.env, ...more, OPENCODE_CONFIG_DIR: join(dir, 'opencode') })
export const opencodeModels = (cwd: string, env: NodeJS.ProcessEnv) => run('opencode', ['models'], { cwd, env, timeout: 30000, maxBuffer: 16 << 20 }).then(r => opencodeLines(r.stdout))
export async function modelKnown(agent: string, model: string | undefined, at: { path: string; project: string; host?: string }, preset?: string) {
  if (agent !== 'opencode' || !model || at.host) return
  const env = opencodeEnv({ ...projectConfig({ project: at.project } as Workspace).env, ...presetNamed(preset)?.env })
  const key = JSON.stringify([at.path, env])
  const read = (fresh: number) => {
    let c = ocModels.get(key)
    if (!c || Date.now() - c.at > fresh) {
      for (const [k, x] of ocModels) if (Date.now() - x.at > 600000) ocModels.delete(k) // each folder's (a workspace's) kept while fresh
      ocModels.set(key, (c = { at: Date.now(), list: opencodeModels(at.path, env).then(l => l.map(m => m.id), () => undefined) }))
    }
    return c
  }
  let c = read(600000)
  let list = await c.list
  if (list?.length && !list.includes(model)) list = await (c = read(5000)).list // a miss: read again, unless just read
  if (!list?.length) return void (c.at = Date.now() - 540000) // none read: let through, read again in a minute
  if (list.includes(model)) return
  const tail = (m: string) => m.split('/').pop()!.toLowerCase()
  const want = tail(model)
  const same = (m: string) => { // the letters its name shares with the asked one's, from the start
    const t = tail(m)
    let i = 0
    while (i < t.length && t[i] === want[i]) i++
    return i
  }
  const near = list.filter(m => same(m) >= 4).sort((a, b) => same(b) - same(a)).slice(0, 5)
  throw new Error(`opencode doesn't know the model ${model}: it would start on its last used one instead. Pick one of \`opencode models\`${near.length ? ` (close: ${near.join(', ')})` : ''}`)
}

// what addTab makes of a tab's options, checked (a browser page, its preset, model, effort…): tabNew's too, before it
// asks you anything
export function tabSpec(ws: Workspace, o: { kind?: Tab['kind']; preset?: string; cmd?: string; model?: string; effort?: string; perm?: string; fast?: boolean; subagents?: number; sandbox?: boolean }) {
  if (ws.browser !== undefined) throw new Error(`${ws.name ?? ws.id} is a browser page: it has no tabs`) // its page covers the terminals' place
  if (!ws.host && !existsSync(ws.path)) throw new Error(`${ws.path} is gone`) // spawnTab's, before anyone's asked
  if (!o.kind) presetCheck(o.preset, o.cmd)
  const pr = o.kind ? undefined : presetNamed(o.preset)
  const cmd = pr?.agent === 'command' ? pr.cmd || 'true' : o.cmd
  const preset = pr ? (pr.agent === 'command' ? (pr.acp ? 'acp' : 'custom') : pr.agent) : o.preset || (cmd ? 'custom' : 'shell') // acp: an ACP agent's (acp.ts)
  const kind = o.kind ?? (preset === 'shell' && !cmd ? 'shell' : 'agent')
  const models = (isAgent(preset) || preset === 'acp') && kind === 'agent' // C6: an ACP agent's too, set over ACP (acp.ts)
  const model = models ? o.model?.trim() || undefined : undefined // a shell or a command has no model
  const effort = models ? o.effort || undefined : undefined
  const perm = isAgent(preset) && kind === 'agent' ? (o.perm ?? undefined) : undefined // '': the agent's own, over its profile's
  const fast = isAgent(preset) && kind === 'agent' && typeof o.fast === 'boolean' ? o.fast : undefined // false: off, over its profile's
  const sandbox = isAgent(preset) && kind === 'agent' && typeof o.sandbox === 'boolean' ? o.sandbox : undefined // likewise
  const subagents = isAgent(preset) && kind === 'agent' ? (o.subagents ?? undefined) : undefined
  modelCheck(preset, model, effort, perm, fast, sandbox, subagents)
  if (kind === 'agent' && (sandbox ?? pr?.sandbox) && sandboxOff(preset, perm === undefined ? pr?.perm : perm || undefined, pr?.args)) throw new Error(SANDBOX_NO)
  if (kind === 'agent') policyAgent(preset, perm === undefined ? pr?.perm : perm || undefined, pr?.args, cmd) // a managed policy's agents and approvals
  return { pr, cmd, preset, kind, model, effort, perm, fast, subagents, sandbox }
}

// agent: an agent opened it (tabNew from its tab, a workspace or a run it made), whose: its tab.new is that agent's
// cwd: a new shell's folder (shellCwd's: where a shell tab of the workspace is now, as a terminal's new tab)
export function addTab(wsRef: string, o: { openedBy?: string; parentTab?: string; helper?: boolean; kind?: Tab['kind']; preset?: string; cmd?: string; name?: string; prompt?: string; forkOf?: string; resume?: string; model?: string; effort?: string; perm?: string; fast?: boolean; subagents?: number; sandbox?: boolean; vars?: boolean; agent?: string; cwd?: string; account?: string } & Cause): Tab {
  const ws = findWs(wsRef)
  const { pr, cmd, preset, kind, model, effort, perm, fast, subagents, sandbox } = tabSpec(ws, o)
  if (cmd !== o.cmd) o = { ...o, cmd }
  // a name with its task: an agent's prompt's words (not the workspace's first agent's: the workspace's name says it, and
  // it's titled as it is), a command's first words (npm run dev)
  const given = typeof o.name === 'string' ? o.name.trim().slice(0, 40) : ''
  const first = !tabsOf(ws.id).some(t => t.kind === 'agent')
  const task = !given && kind === 'agent' && preset !== 'custom' && o.prompt && !first ? taskTitle(o.prompt) : ''
  const cmdName = (cmd: string) => [basename(cmd.trim().split(/\s+/)[0]), ...cmd.trim().split(/\s+/).slice(1, 3)].join(' ').slice(0, 30)
  const agentName = pr?.name || (kind === 'agent' ? (preset === 'custom' ? cmdName(o.cmd!) : preset) : kind)
  const name = freeName(ws.id, given || (task ? `${agentName}: ${task}` : agentName))
  const titled = !!(given || task || (kind === 'agent' && o.prompt && first))
  const tab: Tab = { id: randomUUID().slice(0, 8), workspace: ws.id, name, kind, ...(titled && { titled }), ...(kind === 'agent' ? { preset } : {}), ...(pr ? { profile: pr.name } : {}), ...(o.cmd ? { cmd: o.cmd } : {}), ...(o.forkOf ? { forkOf: o.forkOf } : {}), ...(model && { model }), ...(effort && { effort }), ...(perm !== undefined && { perm }), ...(fast !== undefined && { fast }), ...(subagents && { subagents }), ...(sandbox !== undefined && { sandbox }), ...(kind === 'agent' && { usedAt: Date.now() }) }
  const cwd = kind === 'shell' && !o.cmd ? o.cwd : undefined
  if (o.resume && kind === 'agent') tab.resumeId = o.resume // a chat of its agent's (Import chats): resumed, not a new one
  if (kind === 'shell' && (o.agent || o.openedBy !== undefined)) tab.openedBy = o.openedBy ?? '' // S116
  if (o.parentTab && kind === 'agent') tab.parentTab = o.parentTab // A18: an agent's helper (main.ts tabNew)
  if (o.helper && kind === 'agent') tab.helper = true // U20: an agent's or a bot's: it sleeps sooner, its tab folds (main.ts tabNew)
  if (o.account && kind === 'agent' && isAccountAgent(preset) && accountIds(preset).includes(o.account)) tab.account = o.account // a reopened tab's (spawnTab's accountFor keeps it)
  state.tabs.push(tab)
  save()
  try {
    spawnTab(tab, { prompt: o.prompt && o.vars ? varsIn(tab, o.prompt) : o.prompt, cwd, resume: !!tab.resumeId })
  } catch (e) {
    state.tabs = state.tabs.filter(t => t !== tab)
    tabFilesGone(tab.id)
    save()
    throw e
  }
  widgetEvent('tab.new', { kind: tab.kind, ...causeRun(o) }, ws.id, tab, causeEv(o.agent, o))
  return tab
}

// a tab's wait, told: Do not disturb's log, the clients, the phone, then (its menu drawn by then) extensions' turn.waiting
// and workflows' turnWaits
export function told(tab: Tab, r: Runtime, text: string) {
  dndNote(tab, 'wait', text)
  const bell = ring(tab)
  const ev = { ev: 'turn', tab: tab.id, ws: tab.workspace, kind: 'waiting', text, ...(bell && { bell }) }
  broadcast(ev), askLate(tab.id, ev)
  phone(tab, 'waiting', text, bell)
  setTimeout(() => {
    // the extensions' turn.waiting and workflows' turnWaits, a moment later: its menu is often drawn after the hook
    const s = sessions.get(tab.id)
    if (r.status !== 'waiting') return
    const options = s && !s.exited ? s.ask()?.options : undefined
    widgetEvent('turn.waiting', { question: text.slice(0, 2000), options, ...(r.perm && { tool: r.perm.tool, what: r.perm.what }) }, tab.workspace, tab)
    for (const f of turnWaits)
      try {
        f(tab, { question: text.slice(0, 2000), options: options ?? [] })
      } catch (e) {
        log(`waits ${tab.id}: ${(e as Error).message}`)
      }
  }, 800)
}
// F14: the tab's project's auto-answer rules (none under a managed policy's allowRules: false)
const projectOfTab = (tab: Tab) => state.projects.find(p => p.id === state.workspaces.find(w => w.id === tab.workspace)?.project)
const rulesOf = (tab: Tab) => (policy()?.allowRules === false ? undefined : projectOfTab(tab)?.allow)
// F15: your Allows in a row in a project (askStreak.ts) start over: a failed Done check, an Undo of a turn, a rewind or
// a revert in one of its workspaces says the last ones weren't all right
export function streakReset(ws: string, why: string) {
  const p = state.workspaces.find(w => w.id === ws)?.project
  if (!p || !state.askStreaks?.[p]) return
  delete state.askStreaks[p]
  log(`rule suggestions of ${p}: your allows in a row start over (${why})`)
  save()
}
// F14: Allow, once its menu is drawn (3 s at most) and the ask still falls under the rule with it: the first choice, as
// answer() picks it for your click; counted on the rule, in the workspace's log and on the tab (the Reader's line).
// Anything else (no menu, another ask, a menu that isn't yes … no): told as any ask
async function autoAllow(tab: Tab, rule: AllowRule, perm: Perm, tell: () => void) {
  const r = rtOf(tab.id)
  for (let i = 0; i < 15; i++) {
    await new Promise(res => setTimeout(res, 200))
    if (r.status !== 'waiting' || r.perm !== perm || r.held) return // answered meanwhile, or another ask now
    const s = sessions.get(tab.id)
    const a = s && !s.exited ? s.ask() : undefined
    if (!a) continue
    if (allowRuleOf(rulesOf(tab), { status: 'waiting', ask: { ...a, ...perm }, secret: r.secret, planAsk: r.planAsk }) !== rule) break
    try {
      await answer({ tab: tab.id, n: a.options[0].n, label: a.options[0].label })
    } catch {
      if (answering.has(tab.id)) continue // your answer of the ask before it, a second ago: its lock goes in a moment
      break
    }
    rule.hits = (rule.hits ?? 0) + 1
    const said = `${rule.tool}: ${rule.pattern}`
    r.allowed = [...(r.allowed ?? []), { at: Date.now(), tool: perm.tool, what: perm.what, rule: said }].slice(-20)
    const line = `${tab.name}: allowed ${perm.tool} ${redact(perm.what)} by the project's rule (${said})`
    wsLog({ id: tab.workspace }, line)
    log(`auto-answer ${tab.workspace} ${line}`) // the audit: daemon.log always, the workspace's log in dev mode
    save()
    return changed()
  }
  if (r.status === 'waiting' && r.perm === perm) tell()
}

// answer: a choice of the menu a waiting agent shows (n, or the first or last), as its arrows and Enter would pick it;
// one at a time per tab, and not again for a second after (a double click, Allow and a click: the menu isn't redrawn yet)
const answering = new Set<string>()
const ANSWER_HOLD = Number(process.env.LAKI_ANSWER_HOLD_MS) || 1000 // a tab held this long after an answer's Enter (tests' shorter)
// label: the choice's words as they were asked (a notification's, a phone's button): refused when n says something else now
// say ("No, and say why": Needs you, the Reader, the ask bar): with a no only; the agent's tell-why choice gets the words
// typed into its box once its menu is gone; a plain no (agy's) sends them once it took the answer, into the turn that
// goes on (laki send --steer: agy's is interrupted for them, so it doesn't work on without them)
// note (C48; Needs you, the Reader: yours, no agent's or bot's): the words may go with a yes too (shared/ask.ts notable),
// one message into the turn that goes on, or after it for an agent that takes none
// seen (A122): the ask's mark as it was shown (shared/ask.ts askMark)
export async function answer(p: { tab: string; n?: number; pick?: 'first' | 'last'; label?: string; say?: unknown; note?: unknown /* C48 */; seen?: unknown }) {
  const t = findTab(p.tab)
  const s = sessions.get(t.id)
  if (!s || s.exited) throw new Error(`${t.name} isn't running`)
  if (rtOf(t.id).status !== 'waiting' && shellAgents.get(t.id)?.status !== 'waiting') throw new Error(`${t.name} isn't asking anything now`)
  if (answering.has(t.id)) throw new Error(`${t.name} is being answered`)
  answering.add(t.id)
  try {
    await s.flushed()
    const a = s.ask(shellAgents.has(t.id)) // read as the view reads it (tabView): the same words, so label and seen match
    if (!a?.options.length) throw new Error(`${t.name} isn't asking anything with choices now`)
    if ((p.seen !== undefined && askMark({ ...a, ...rtOf(t.id).perm }) !== p.seen) || (s.plain !== undefined && a.question !== s.plain)) throw new Error(`${t.name} asks something else now`)
    const n = p.n ?? (p.pick === 'last' ? a.options.at(-1)!.n : a.options[0].n)
    if (!a.options.some(o => o.n === n)) throw new Error(`${t.name} has no choice ${n}`)
    if (p.label !== undefined && a.options.find(o => o.n === n)!.label !== p.label) throw new Error(`${t.name} asks something else now`)
    const picked = a.options.find(o => o.n === n)!.label
    const say = typeof p.say === 'string' ? p.say.trim().slice(0, 8000) : ''
    if (say && (a.shell || (!sayable(picked) && !(p.note === true && notable(a, picked))))) throw new Error(`say goes with a no, not with ${picked}`)
    const key = `\x1b${s.appCursor ? 'O' : '['}${n > a.at ? 'B' : 'A'}`
    // one key at a time: a TUI reads a burst as one unknown key
    for (let i = 0; !a.shell && i < Math.abs(n - a.at); i++) input(t.id, key), await new Promise(r => setTimeout(r, 40))
    a.shell ? await plainAnswer(t, s, n) : input(t.id, '\r')
    setTimeout(() => answering.delete(t.id), ANSWER_HOLD)
    if (say) void sayAfter(t, s, picked, say).catch((e: Error) => wsLog({ id: t.workspace }, `to ${t.name}: why not sent: ${e.message}`))
    return { picked }
  } catch (e) {
    answering.delete(t.id)
    throw e
  }
}

async function sayAfter(t: Tab, s: Session, picked: string, say: string) {
  const plain = !TELL_WHY.test(picked)
  const asks = () => (plain ? rtOf(t.id).status === 'waiting' : !!s.ask()) // its no not heard yet; its menu still up
  for (const end = Date.now() + 3000; Date.now() < end && !s.exited && asks(); ) await new Promise(r => setTimeout(r, 100)) // its box once the menu is gone
  if (plain) return void (await sendMode({ target: t.id, text: say }, sayable(picked) || steerable(t) ? 'steer' : 'queue')) // C48: a yes's: its turn isn't stopped for them; still asking (another ask): queued, never typed into it
  if (s.exited || s.ask()) throw new Error('its menu is still up') // typed into a menu, the words would pick for it
  typeInto(s, textFor(t, say))
  if (tracked(t)) rtOf(t.id).status = 'running'
  changed()
}

// mark a tab unread: its ● again, until it's looked at
export function unread(id: string) {
  if (delegated(findTab(id))) touched(id) // A132: a bot's helper you want to come back to: yours, or its ● would never show
  rtOf(id).done = true
  changed()
}

// and the other way: seen without a look (the Needs you list's Seen)
// Needs you's ✕ (until: none: until it asks something new or starts a turn) and Snooze (until: a time, a week at most):
// the tab out of Needs you and every count (nextStep.ts needsTab) till then; turn() clears it sooner, snoozeTick at its
// time; null: back now. The user's (AGENT_NO)
export const SNOOZE_NEXT = 8.64e15
export function tabSnooze(p: { tab?: unknown; until?: unknown }) {
  const t = findTab(String(p.tab ?? ''))
  const u = p.until
  if (u !== undefined && u !== null && (typeof u !== 'number' || !Number.isFinite(u) || u <= Date.now() || u > Date.now() + 8 * 864e5)) throw new Error('until: a time within a week, or none (until it asks something new)')
  if (u === null) delete t.snoozed
  else t.snoozed = typeof u === 'number' ? Math.round(u) : SNOOZE_NEXT
  save()
  changed()
  return { snoozed: t.snoozed }
}
export function snoozeTick(now = Date.now()) {
  const over = state.tabs.filter(t => t.snoozed && t.snoozed <= now)
  for (const t of over) delete t.snoozed
  if (over.length) (save(), changed())
}
export function seen(id: string) {
  findTab(id)
  rtOf(id).done = false, delete rtOf(id).ended
  changed()
}

// rename a tab, or color it; a name no other tab of the workspace has: "claude 2" after "claude"
export function freeName(ws: string, base: string, self?: string) {
  let name = base
  for (let n = 2; tabsOf(ws).some(t => t.id !== self && t.name === name); n++) name = `${base} ${n}`
  return name
}

export function tabSet(o: { id: string; name?: string; color?: string; muted?: boolean; alias?: string; clip?: unknown; helper?: false; starred?: boolean }) {
  const t = findTab(o.id)
  // its @name: one live tab each (an ended agent's goes to the new one); '' drops it
  const alias = typeof o.alias === 'string' ? o.alias.trim().replace(/^@/, '').toLowerCase() : undefined
  if (alias && !ALIAS.test(alias)) throw new Error(`@${alias}: a name is a word of letters, digits and dashes, 24 at most, starting with a letter`)
  const had = alias ? state.tabs.find(x => x.alias === alias && x.id !== t.id) : undefined
  if (had && tabStatus(had.id) !== 'exited') throw new Error(`@${alias} is taken: ${had.name} in ${had.workspace} has it`)
  if (had) had.alias = undefined
  if (alias !== undefined) t.alias = alias || undefined
  if (o.name?.trim()) (t.name = o.name.trim().slice(0, 40)), (t.titled = true)
  if (o.color !== undefined) t.color = o.color || undefined
  if (o.muted !== undefined) t.muted = o.muted || undefined
  if (o.helper === false && (t.helper || t.parentTab)) t.helper = false // U20: Promote: a tab of its own (its parentTab kept)
  if (o.clip !== undefined) t.clip = o.clip === true // OSC 52: your answer for this shell tab (Body's clipCopy)
  if (o.starred !== undefined) t.starred = o.starred && rtOf(t.id).status === 'waiting' ? true : undefined // U67: while it waits only
  save()
  changed()
  return { ...t, draft: undefined } // an agent names its own tab: what you typed stays yours
}
// T16: a one-time bell (tab.bell): its next ask or turn end (a failure, a limit) told once as an important workspace's
// is (a card, its answers, the phone), notifyOn and mutes aside, then it's off. Do not disturb holds it (still set);
// Recording mode's hidden workspaces stay quiet (the app's QUIET, phone.ts hidden). A workspace's: its running agents'
// (none: its first agent's); off: all of its tabs'
export function ring(tab: Tab) {
  if (!tab.bell || dndOn()) return false
  delete tab.bell
  save()
  changed()
  return true
}
export function tabBell(o: { id?: string; ws?: string; on?: unknown }) {
  const on = o.on !== false
  const ref = String(o.ws ?? o.id ?? '')
  const one = !o.ws && (state.tabs.some(t => t.id === ref) || /[/@]/.test(ref))
  const all = one ? [resolveTarget(ref)] : tabsOf(findWs(ref).id).filter(t => t.kind === 'agent')
  const busy = all.filter(t => ['running', 'waiting'].includes(tabStatus(t.id)))
  const tabs = one || !on ? all : busy.length ? busy : all.slice(0, 1)
  if (!tabs.length || tabs.some(t => t.kind === 'setup')) throw new Error('a bell is for an agent, a script or a terminal')
  for (const t of tabs) t.bell = on || undefined
  save()
  changed()
  return { tabs: tabs.map(t => t.id), on }
}

// a workspace's sidebar color, name, notifications, pin, and whether CI failures and review comments go to its agent
// the rail's pins: workspaces, specs and brainstorms (settings.railPlans, while Specs is on) and bots (while Bots are
// on), RAIL_PINS in all
export const railTaken = () => state.workspaces.filter(x => x.railPin && !x.archived).length + (specsOn(state.settings) ? (state.settings?.railPlans?.length ?? 0) : 0) + (botsOn(state.settings) ? (state.bots ?? []).filter(b => b.railPin).length : 0)
export function wsSet(o: { setupFail?: null; waitingOn?: string | null; id: string; color?: string; name?: string; autoFix?: boolean; autoReview?: boolean; autoMerge?: boolean; autoLand?: boolean; muted?: boolean; important?: boolean; private?: boolean; pinned?: boolean; railPin?: boolean; icon?: string; browser?: string; unrelate?: string; pending?: { at?: number | 'limit'; prompt?: string } | null; start?: boolean; from?: { ws?: string; tab?: string }; asked?: boolean; auto?: boolean; cap?: unknown }) {
  const w = findWs(o.id)
  const cap = o.cap !== undefined ? capParse(o.cap) : undefined // its error before anything changes
  // a name you gave it stays: an agent's rename is refused unless you asked for it (asked: laki rename --asked), a
  // Browsers page's title (auto) passes it by
  const agent = o.name !== undefined && !!agentCaller(o.from)
  if (agent && w.named && !o.asked) throw new Error(`the user named this workspace (${w.name ?? w.id}): it keeps that name. Rename it only when they ask you to: laki rename . <name> --asked`)
  // a later start: null cancels it (the workspace stays, no agent), at moves it (or to the limit's reset), prompt
  // changes what it says; start: now
  if ((o.pending !== undefined || o.start) && !w.pending) throw new Error(`${w.id} has no agent waiting to start`)
  if (o.start && w.archived) throw new Error(`${w.id} is archived: restore it first`) // its folder went with the archive
  if (o.pending?.at !== undefined) startCheck(o.pending.at, w.pending!.preset, presetNamed(w.pending!.preset)?.agent ?? w.pending!.preset)
  if (o.railPin && !w.railPin && railTaken() >= RAIL_PINS) throw new Error(`the rail holds ${RAIL_PINS}: unpin one first`)
  if (o.icon !== undefined && o.icon !== '' && !isIconName(o.icon) && !emojiOf(o.icon)) throw new Error("a workspace's icon is an icon's name or an emoji")
  if (o.browser !== undefined && (w.browser === undefined || !URL_OK.test(o.browser))) throw new Error('browser: a Browsers workspace and an http(s) page')
  if (o.autoLand && !prAllows(state.projects.find(p => p.id === w.project)?.config, 'land')) throw new Error("merge when green is off for this project: its settings' Pull requests")
  if (o.name !== undefined && typeof o.name !== 'string') throw new Error("a workspace's name is text")
  if (o.color && o.color !== 'none' && !TAB_COLORS.includes(o.color)) throw new Error(`a workspace's color: ${TAB_COLORS.join(', ')} or none`)
  const say = o.pending?.prompt
  if (say !== undefined && (typeof say !== 'string' || say.length > DRAFT_MAX)) throw new Error(`its prompt: text, ${DRAFT_MAX.toLocaleString('en')} characters at most`)
  // R129: every check is above, the first change here: a refused call changes nothing
  if (o.icon !== undefined) w.icon = isIconName(o.icon) ? o.icon : emojiOf(o.icon) // '': none, its initials again
  if (o.browser !== undefined) w.browser = o.browser
  if (typeof o.unrelate === 'string') unrelate(w, o.unrelate) // the info panel's ✕ on a related link: one at a time
  if (cap) capSet(w, cap) // cap.ts; an agent's only a lower one (main.ts' agentNo)
  // Waiting on… (its ⋯, laki wait-on): one line, '' or null none; turn() clears it as its agent asks or starts anew
  if (o.waitingOn !== undefined) {
    const text = typeof o.waitingOn === 'string' ? o.waitingOn.replace(/\s+/g, ' ').trim().slice(0, 120) : ''
    w.waitingOn = text ? { text, at: Date.now() } : undefined
  }
  if (o.color !== undefined) w.color = o.color && o.color !== 'none' ? o.color : undefined
  if (o.name !== undefined && !(o.auto && w.named)) {
    const name = Array.from(o.name.trim()).slice(0, 60).join('') // by character: an emoji stays whole
    w.name = name && name !== w.id ? name : undefined // the id itself: back to it
    w.untitled = false // yours: no prompt renames it
    if (!o.auto && (!agent || o.asked)) w.named = w.name ? true : undefined // yours (or asked for): kept; back to its id: agents may name it again
    if (w.picName && agent && w.name) void picBranch(w, w.name)
    delete w.picName // named now: by its agent from the pictures, or by you (your Rename keeps the branch)
  }
  // turned on again: fix CI and fix conflicts get their tries back at the next scan (autoPR: a scan under way would
  // write its own copy of ws.fix over a reset made here)
  if (o.autoFix && !w.autoFix && w.fix) retry.add(`${w.id}:ci`)
  if (o.autoMerge && !w.autoMerge && w.fix) retry.add(`${w.id}:merge`)
  if (o.autoFix !== undefined) w.autoFix = o.autoFix || undefined
  if (o.autoReview !== undefined) w.autoReview = o.autoReview || undefined
  if (o.autoMerge !== undefined) w.autoMerge = o.autoMerge || undefined
  if (o.autoLand && !w.autoLand && (w.fix?.land || w.fix?.updated)) retry.add(`${w.id}:land`) // the head it tried may go again
  if (o.autoLand !== undefined) w.autoLand = o.autoLand || undefined
  if (o.muted !== undefined) w.muted = o.muted ? true : w.fromBot || w.keptBy ? false : undefined // false: you unmuted one a bot started (phone.ts botQuiet)
  if (o.important !== undefined) w.important = o.important || undefined
  if (o.private !== undefined) w.private = o.private || undefined // Recording mode hides it
  if (o.setupFail === null) delete w.setupFail // F82: Dismiss
  if (o.pinned !== undefined) w.pinned = o.pinned || undefined
  if (o.railPin !== undefined) w.railPin = o.railPin ? (w.railPin ?? Date.now()) : undefined
  if (o.pending === null) delete w.pending
  else if (o.pending) {
    const p = w.pending!
    if (o.pending.at === 'limit') Object.assign(p, { limit: true, at: undefined, failed: undefined })
    else if (o.pending.at !== undefined) Object.assign(p, { at: o.pending.at, limit: undefined, failed: undefined })
    if (say !== undefined) p.prompt = say
    if (p.limit) void pendingTick()
  }
  if (o.start) startPending(w, Date.now(), true)
  save()
  changed()
  if (o.autoFix || o.autoReview || o.autoMerge || o.autoLand) scanPRs(false, new Set([w.id])).catch(() => {}) // act on its PR as it is now (one scan at a time: no double sends)
  return w
}

// a new workspace first in its project's sidebar ('top'), or first under one of its seps (its id; one gone since: the
// top): with seps, the project's rows; and the workspaces' own order (a project without seps), it alone moved, so the
// others (Pinned's too) keep theirs. The caller saves
export function placeWs(ws: Workspace, place?: string) {
  if (!place) return
  const p = findProject(ws.project)
  const rest = state.workspaces.filter(w => w !== ws)
  const first = rest.findIndex(w => w.project === p.id)
  rest.splice(first < 0 ? rest.length : first, 0, ws)
  state.workspaces = rest
  if (!p.seps) return
  const sep = p.seps.find(s => s.id === place)
  const ids = rowsOf(p, rest.filter(w => w !== ws)).map(x => x.id)
  ids.splice(sep ? ids.indexOf(sep.id) + 1 : 0, 0, ws.id)
  p.rows = ids.slice(0, 2000)
}

// the sidebar's order: projects, or workspaces (by id; others keep their place after them)
export function reorder(o: { projects?: string[]; workspaces?: string[] }) {
  const by = <T extends { id: string }>(list: T[], ids: string[]) => {
    const at = (x: T) => (ids.includes(x.id) ? ids.indexOf(x.id) : ids.length)
    return [...list].sort((a, b) => at(a) - at(b)) // stable: the rest keep their order
  }
  if (o.projects) state.projects = by(state.projects, o.projects)
  if (o.workspaces) {
    state.workspaces = by(state.workspaces, o.workspaces)
    // a project with seps keeps the whole order, theirs too
    for (const p of state.projects) if (p.seps?.some(x => o.workspaces!.includes(x.id))) p.rows = o.workspaces.filter(x => typeof x === 'string').slice(0, 2000)
  }
  save()
  changed()
}

// own: Laki's own call (widgetDev), the only one that writes widgetDevAgent
// S26: the patch as it would be kept, or refused: nothing changed yet (main.ts asks it before a secret is stored)
export function settingsOk(o: Settings, own = false): Settings {
  policySettings(o as Record<string, unknown>) // a managed one only as the policy has it
  const no = shapeNo(o)
  if (no) throw new Error(no.why) // S82: the window reads these as they are
  if (o.webhook?.answer && !answerOk(o.webhook)) throw new Error(`Answer from the phone: ${ANSWER_WHY}`)
  if ((o.webhook?.format as string) === 'telegram') throw new Error('Telegram has its own section now: Settings › Telegram (a bot of yours, paired with your chat)')
  if (o.aiEndpoint) o = { ...o, aiEndpoint: String(o.aiEndpoint.url ?? '').trim() ? { url: endpointOk(o.aiEndpoint.url), model: String(o.aiEndpoint.model ?? '').trim().slice(0, 200) } : undefined } // https, or http on this Mac; no credentials. No URL: none
  if ('termShell' in o && o.termShell !== state.settings?.termShell) o = { ...o, termShell: termShellOk(o.termShell) } // checked only as it changes: Settings sends every setting back, a shell gone since too
  if ('artifactHosts' in o) o = { ...o, artifactHosts: Array.isArray(o.artifactHosts) ? [...new Set(o.artifactHosts.filter(artHostOk).map(h => h.toLowerCase()))].slice(0, 200) : undefined } // S18: names on the internet only
  if (o.botsDaily) o = { ...o, botsDaily: botsDailyOk(o.botsDaily) }
  o = capSettings(o) // #3: a cost warning's dollars; the default spend cap and the daily one (cap.ts), or refused
  if (o.pushAtMac !== undefined && o.pushAtMac !== 'hold' && o.pushAtMac !== 'push') throw new Error(`When I'm at the Mac: hold or push, not ${JSON.stringify(o.pushAtMac)}`)
  for (const [k, lo, hi] of [['pushAfter', 10, 3600], ['pushIdle', 30, 3600], ['scrollback', 1000, 50000]] as const) if (o[k] !== undefined && !(Number.isInteger(o[k]) && o[k]! >= lo && o[k]! <= hi)) throw new Error(`${k}: whole ${k === 'scrollback' ? 'lines' : 'seconds'}, ${lo} to ${hi}`)
  if ('backupEvery' in o && o.backupEvery !== undefined && o.backupEvery !== 'off' && o.backupEvery !== 'weekly') throw new Error(`Back up: weekly or off, not ${JSON.stringify(o.backupEvery)}`)
  if ('backupDir' in o && o.backupDir !== undefined) o = { ...o, backupDir: (d => { if (d && !(d.startsWith('/') || d === '~' || d.startsWith('~/'))) throw new Error("Back up into: a folder's full path (~ is home)"); return d || undefined })(String(o.backupDir).trim()) }
  if ('mcp' in o) o = { ...o, mcp: mcpOk(o.mcp, state.settings?.mcp, MASK, ENV_KEY, !!sandboxBin()) } // #6: every project's MCP servers (a value sent back masked: the one kept)
  for (const a of ['claude', 'codex'] as const) subagentsCheck(a, o.subagents?.[a])
  if (o.whenDone != null && o.whenDone !== 'off' && !Object.hasOwn(WHEN_DONE_CMD, o.whenDone)) throw new Error(`When everything is done: sleep, lock, shutdown or off, not ${JSON.stringify(o.whenDone)}`)
  if (o.env) o = { ...o, env: Object.fromEntries(Object.entries(o.env).filter(([k]) => ENV_KEY.test(k))) }
  if (o.prices) o = { ...o, prices: Object.fromEntries(Object.entries(o.prices).slice(0, 500).map(([m, v]) => [m.trim().slice(0, 200), ownPriceOk(m.trim(), v)]).filter(([m]) => m)) } // yours, checked
  const { accounts: _, widgetDevAgent, quotaSources: _q, agentPermMax: _p /* A85: permCeiling's alone (an old copy never undoes it) */, ...rest } = o // Laki's own (accountAdd…, quotaSourceSet): folders it made, never one from an import; a quota source with its token's, only there
  return own && widgetDevAgent ? { ...rest, widgetDevAgent } : rest
}
export function settingsSet(o: Settings, own = false) {
  o = settingsOk(o, own)
  if (o.ptyHost && !state.settings?.ptyHost) void ptyUp().catch((e: Error) => log(`pty host: ${(e as Error).message}`)) // R6: new terminals go there from now on
  if ('mcp' in o) setTimeout(() => mcpShareStop(), 0) // #5: a shared one no longer shared, or changed: its process stops
  if ('allowHeadless' in o) o = { ...o, allowHeadless: setHeadless(o.allowHeadless) } // With Laki closed's names: kept plain in the Keychain, or wrapped again (keychain.ts)
  const dirs = (s?: Settings) => JSON.stringify([s?.widgetDirs ?? [], s?.widgetDev ?? [], s?.widgetDevAgent ?? []])
  const dirsWere = dirs(state.settings)
  const was = state.settings
  state.settings = { ...state.settings, ...o, botsPaused: state.settings?.botsPaused } // R15: Pause all's (botsPause), never a settings page's old copy
  for (const k of ['tmExclude', 'spotlightExclude'] as const) if (k in o && !!o[k] !== !!was?.[k]) void excludeAll(k, !!o[k]) // every worktree there is, in or out
  if (Array.isArray(o.actions)) slugActions(state.settings.actions)
  if (state.settings.botsDaily?.at !== was?.botsDaily?.at) state.botsDailyFrom = Date.now() /* M52 */; setIconLook(lookOf(state.settings)); if ('scrollback' in o) scrollbackSet(state.settings.scrollback, sessions.values()) // the widgets' icons, so the app asks for their HTML again; C18: the history's lines
  save()
  changed()
  if ('diffStat' in o || 'fullReview' in o) void scanStats('') // its numbers now, not at the next scan
  if ('radar' in o) void scanOverlaps()
  if (!!state.settings.reviewsFor !== !!was?.reviewsFor) reviewsTurned() // U358
  if ('statusBridge' in o || 'storageDir' in o || 'chatKeepDays' in o || 'thinking' in o) writeHooks() // claude's settings files with or without the status line; S6: the sandbox's storage folder
  if (dirs(state.settings) !== dirsWere) scanWidgets() // the folders added or taken out, dev mode's (an agent's) too
  if ((fb => fb(was) !== fb(state.settings))((x?: Settings) => JSON.stringify([x?.limitFallback, x?.limitFallbackPaused, x?.neverSwitch]))) for (const t of state.tabs) (r => r?.limit && r.limit > Date.now() && fallback(t, r.limit))(rt.get(t.id)) // Auto fallback's order or pauses changed (a Resume): a tab stuck at its limit tries again now, not at the reset
  return state.settings
}

// laki preset (Settings › Agents & profiles, one profile by name, the others as they are): add a new name (agent claude
// unless given), set its fields ('' or null drops one; name: a new name), off/on, rm (one stays). An agent's is asked
// first in the app (main.ts' presetAsk): its args and env run in every tab of it
const PRESET_TEXT = ['args', 'cmd', 'model', 'effort', 'perm', 'account', 'system'] as const
export function presetSave(p: { name?: unknown; add?: boolean; rm?: boolean; set?: Record<string, unknown> }) {
  const name = String(p.name ?? '').trim()
  if (!name) throw new Error("a profile's name")
  const list = presets()
  const i = list.findIndex(x => x.name === name)
  if (p.add ? i >= 0 : i < 0) throw new Error(p.add ? `there's a profile ${name} already: laki preset set ${name} …` : `no profile ${name}: laki preset ls lists them`)
  const def = state.settings?.agent === name // the default agent: follows a rename, unset by a removal
  if (p.rm) {
    if (list.length < 2) throw new Error('the last profile stays')
    return settingsSet({ presets: list.filter((_, j) => j !== i), ...(def && { agent: undefined }) }).presets!
  }
  const set = p.set && typeof p.set === 'object' ? p.set : {}
  const next: Record<string, unknown> = { ...(i >= 0 ? list[i] : { name, agent: 'claude' }) }
  for (const [k, v] of Object.entries(set)) {
    if (v === '' || v === null) delete next[k]
    else if ((PRESET_TEXT as readonly string[]).includes(k) || k === 'agent' || k === 'name') next[k] = String(v).trim()
    else if (k === 'fast' || k === 'sandbox' || k === 'off' || k === 'laki' || k === 'steer' || k === 'acp' || k === 'mcpOnly') next[k] = !!v
    else if (k === 'net') next.net = String(v)
    else if (k === 'subagents' || k === 'ctx') next[k] = Number(v)
    else if (k === 'cap') (c => (c.usd || c.tokens ? (next.cap = c) : delete next.cap))(capParse(v)) // its workspaces' spend cap (cap.ts)
    else if (k === 'wrap') v === false ? delete next.wrap : (next.wrap = 'macos') // the macOS wrapper sandbox (shared/wrap.ts)
    else if (k === 'envAllow' && Array.isArray(v)) next.envAllow = [...new Set(v.map(String).filter(e => ENV_KEY.test(e)))].slice(0, 100)
    else if (k === 'env' && typeof v === 'object') next.env = Object.fromEntries(Object.entries(v as object).filter(([e]) => ENV_KEY.test(e)).map(([e, x]) => [e, String(x)]))
    else throw new Error(`a profile has no ${k}`)
  }
  const pr = next as Preset
  if (!pr.name) throw new Error("a profile's name")
  if (pr.name !== name && list.some(x => x.name === pr.name)) throw new Error(`there's a profile ${pr.name} already`)
  if (pr.agent !== 'command' && !isAgent(pr.agent)) throw new Error(`agent: ${AGENTS.join(', ')} or command`)
  if (pr.agent === 'command' && !pr.cmd) throw new Error('a command profile needs --cmd')
  if (pr.system && pr.system.length > 20000) throw new Error('a system prompt: 20,000 characters at most')
  if (pr.system && pr.agent === 'command') delete pr.system // a command takes none
  if (pr.acp && pr.agent !== 'command') delete pr.acp // ACP: a command's
  if (pr.effort && !EFFORTS[pr.agent as Agent]?.includes(pr.effort)) throw new Error(`effort: ${EFFORTS[pr.agent as Agent]?.join(', ') ?? `none for ${pr.agent}`}`)
  if (pr.perm && !PERMS[pr.agent as Agent]?.some(x => x[0] === pr.perm)) throw new Error(`perm: ${PERMS[pr.agent as Agent]?.map(x => x[0]).join(', ') ?? `none for ${pr.agent}`}`)
  if (pr.fast && !FAST[pr.agent as Agent]) delete pr.fast
  if (!SUBAGENTS[pr.agent as Agent]) delete pr.subagents; if (pr.ctx !== undefined && (pr.agent !== 'codex' || !Number.isInteger(pr.ctx) || pr.ctx < 2048 || pr.ctx > 2_000_000)) throw new Error('ctx: a codex profile\'s context window, 2,048 to 2,000,000 tokens') // C17
  subagentsCheck(pr.agent, pr.subagents)
  if (pr.sandbox && !SANDBOX[pr.agent as Agent]) delete pr.sandbox
  if (pr.sandbox && sandboxOff(pr.agent, pr.perm, pr.args)) throw new Error(SANDBOX_NO)
  if (pr.wrap && process.platform !== 'darwin') throw new Error("the wrapper sandbox is macOS's (sandbox-exec)")
  if (pr.wrap && pr.agent === 'command') throw new Error("the wrapper sandbox is for an agent's profile")
  if (pr.wrap && pr.sandbox && SANDBOX[pr.agent as Agent]) throw new Error("the wrapper and the agent's own sandbox: one or the other (sandbox-exec can't run inside another)")
  if (pr.wrap && ownBoxOn(pr.agent, pr.args, pr.env)) throw new Error("its flags turn the agent's own sandbox on: the wrapper can't run around it")
  const nets = pr.wrap ? WRAP_NET : NET_OK[pr.agent as Agent] // the wrapper's (its proxy), else the agent's own sandbox's
  if (pr.net !== undefined && !nets) delete pr.net // no sandbox, no network of its own
  if (pr.net !== undefined && !nets!.includes(pr.net)) throw new Error((!pr.wrap && NET_NO[pr.agent as Agent]?.[pr.net]) || `net: ${nets!.join(', ')}`)
  return settingsSet({ presets: i >= 0 ? list.map((x, j) => (j === i ? pr : x)) : [...list, pr], ...(def && pr.name !== name && { agent: pr.name }) }).presets!
}

// what Reset the interface keeps: what you set up or wrote (profiles, accounts, Laki AI and voice, phone pushes, remote
// access, env, actions, templates, prompts, folders, your editor, rail pins, achievements). The rest, the experimental ones too: defaults
export const SETTINGS_KEPT: (keyof Settings)[] = ['presets', 'agentsOff', 'subagents', 'codexCompact', 'thinking', 'accounts', 'accountUse', 'limitFallback', 'limitFallbackPaused', 'neverSwitch', 'ai', 'voice', 'webhook', 'remoteMail', 'remoteAuth', 'remoteTries', 'tunnelMails', 'env', 'actions', 'templates', 'planTemplates', 'prPrompts', 'storageDir', 'storageDays', 'keepStorage', 'worktrees', 'widgetDirs', 'widgetDev', 'widgetDevAgent', 'editor', 'editors', 'editorCmd', 'railPlans', 'memory', 'imageDays', 'deskTiles', 'deskTabs', 'memoryCompact', 'flowVars', 'achievements', 'specs', 'workflows', 'calendar', 'notes', 'todoList', 'layouts', 'tunnel'] // specs, workflows, calendar, notes, todoList: on unless false, so a false stays
export function uiReset() {
  const s = state.settings ?? {}
  state.settings = { ...Object.fromEntries(SETTINGS_KEPT.filter(k => s[k] !== undefined).map(k => [k, s[k]])), ...lookDefaults() } as Settings
  widgetsOff() // every extension off
  policyTick() // a managed policy's settings again
  writeHooks() // statusBridge back on
  setIconLook(lookOf(state.settings))
  save()
  changed()
  return state.settings
}

// a new worktree's branch prefix: its project's own (settings, else a trusted .laki.json's), Settings', laki/ (prefixOk: else the next)
export const ownPrefix = (p: Project) => prefixOk(p.config?.branchPrefix) || (({ c, h }) => (h === p.trusted ? prefixOk(c.branchPrefix) : ''))(cfgRead(p))
export const branchPrefix = (p?: Project) => (p && ownPrefix(p)) || prefixOk(state.settings?.branchPrefix) || 'laki/'

// a terminal (a project's, or the rail's Terminals) goes with its last tab, closed or exited: no empty row left in the
// sidebar. true: it went
export async function termGone(id: string) {
  const ws = state.workspaces.find(w => w.id === id)
  if (!ws || ws.archived || !(ws.term || state.projects.find(p => p.id === ws.project)?.kind === 'shells') || state.tabs.some(t => t.workspace === id)) return false
  await wsRm(id)
  return true
}

export const CLOSED_MAX = 10
// keep: a tab you closed (tabClose), kept for ⇧⌘T; not one that exited, nor a Run ▾ tab's or a workflow's cleanup
const RUN_GONE_MS = 3000
export const runHooks: { gone?: (tabs: readonly string[], why: string, how?: 'stopped' | 'failed') => void } = {} // schedule.ts (R178): a run whose tab can't finish it
export function closeTab(id: string, keep?: { cwd?: string }) {
  const t = findTab(id)
  runHooks.gone?.([id], 'its tab was closed')
  const spent = t.kind === 'agent' ? meterView(t).usage?.cost : undefined // its chat's cost stays in its workspace's cap (cap.ts)
  const host = spent && state.workspaces.find(w => w.id === t.workspace)
  if (host) host.spentClosed = Math.round(((host.spentClosed ?? 0) + spent) * 1e4) / 1e4
  const none = t.kind === 'agent' && t.resumeId ? unpricedOf(t) : undefined // A88: its unpriced models' tokens too
  if (none) (w => w && ((w.noneClosed ??= {})[t.resumeId!] = none))(state.workspaces.find(w => w.id === t.workspace))
  const ws = keep && (t.kind === 'agent' || t.kind === 'shell') ? state.workspaces.find(w => w.id === t.workspace) : undefined
  ;(w => w && hostTabGone(w, t))(state.workspaces.find(w => w.id === t.workspace)) // #2: its session on the host too
  if (ws) {
    const c: ClosedTab = { tab: t.id, name: t.name, kind: t.kind as ClosedTab['kind'], at: Date.now(), ...(spent && { spent }) }
    for (const k of ['preset', 'profile', 'resumeId', 'model', 'effort', 'perm', 'fast', 'subagents', 'sandbox', 'account', 'cmd'] as const) if (t[k] !== undefined) Object.assign(c, { [k]: t[k] })
    if (keep?.cwd) c.cwd = keep.cwd
    if (t.draft) c.draft = t.draft
    ;(ws.closed = [c, ...(ws.closed ?? [])]).splice(CLOSED_MAX).forEach(x => turnDrop(ws.storage, x.tab)) // R93: one past ⇧⌘T's list: its long-turn files go
  } else turnDrop(state.workspaces.find(w => w.id === t.workspace)?.storage, id) // R93: not reopenable: likewise
  followGone(t, rt.get(id)?.status) // a bot that waits on it
  sessions.get(id)?.kill()
  sessions.delete(id), asleep.delete(id), rt.delete(id)
  typedBy.delete(id), treeAgents.delete(id)
  screensMod.screenForget(id) // #S1: its kept screen too
  state.tabs = state.tabs.filter(x => x !== t)
  stopShares({ tab: id })
  statusGone(id)
  tabFilesGone(id)
  save()
  changed()
}
// a tab gone (closed, its workspace deleted, its start failed): its sandbox's settings file (netFile), its project's MCP
// servers with their env (mcpFile), its last answer, its start's keys, its proxy password (netProxy.ts)
function tabFilesGone(id: string) {
  rmSync(join(dir, 'net', `${id}.json`), { force: true })
  rmSync(join(dir, 'mcp', `${id}.json`), { force: true }), rmSync(join(runDir, `${id}.last`), { force: true }) // R7: its last answer (nothing reads a closed tab's: ⇧⌘T's is a tab of its own)
  rmSync(keysDir(id), { recursive: true, force: true }) // its start's keys (wrapBox.ts tabKeysPut)
  for (const a of ['opencode', 'pi', 'claude', 'codex', 'grok']) rmSync(join(dir, a, 'notes', `${id.replace(/[^\w.-]/g, '')}.md`), { force: true }) // memoryFile's
  proxyDrop(id)
}

// why a running claude can't be switched to Bypass (undefined: it can): the managed policy, its sandbox, or that it wasn't
// started so: claude itself only offers Bypass then
// T1: a running tab whose agent never asks: started so (its mode, its profile's mode or flags) or switched to Bypass since
// (tabMode's rt mode): a message to it is as strong as a command (main.ts' clientNo)
export const tabNeverAsks = (t: Tab) => (pr => neverAsks(t.preset, t.perm ?? pr?.perm, ownArgs(t.preset, pr?.args)) || rt.get(t.id)?.mode === 'bypassPermissions')(presetOf(t))
// the mode a tab is in now: a claude's as its footer shows it (undefined while it can't be read), else the one it started
// in: its profile's flags', its own pick, its profile's
export function modeNow(t: Tab): string | undefined {
  const r = rt.get(t.id)
  if (r?.modeUnknown) return
  return r?.mode ?? modeStart(t)
}
export const modeStart = (t: Tab) => ((pr, args) => (permInArgs(t.preset, args) ? permOfArgs(t.preset, args) : t.perm ?? pr?.perm) || undefined)(presetOf(t), ownArgs(t.preset, presetOf(t)?.args)) // the mode a (re)start is in ('': the agent's own, over its profile's)
export function bypassNo(t: Tab) {
  if (policy()?.bypass === false) return 'Your managed policy requires approvals'
  if (sandboxed(t)) return 'Its sandbox rules this out'
  const pr = presetOf(t)
  const args = ownArgs(t.preset, pr?.args) ?? ''
  if (!neverAsks(t.preset, t.perm ?? pr?.perm, args) && !/--allow-dangerously-skip-permissions\b/.test(args)) return 'Only a tab started with Bypass can switch to it'
}

// a running claude's permission mode, by its own ⇧⇥ (mid-turn too), read back from its footer after each press: nothing
// is assumed about its cycle. Round to where it began: that mode isn't in its cycle. Not persisted: a resume starts as
// the tab says (t.perm), and the chip reads what's really on. ponytail: claude only, codex's /approvals is a menu to drive;
// ⇧⇥ is the only way in, so a tab that allows Bypass passes through it for a moment on the way to a mode beyond it
const MODE_PRESSES = 8
const MODE_WAIT = 2000
const switching = new Set<string>() // two picks at once would each press, and overshoot
export async function tabMode(p: { tab?: unknown; mode?: unknown }) {
  const t = findTab(String(p.tab ?? ''))
  const s = sessions.get(t.id)
  if (t.preset !== 'claude' || !s || s.exited || asleep.has(t.id)) throw new Error('only a running Claude Code tab can switch its mode')
  const mode = String(p.mode ?? '')
  if (!CLAUDE_MODES.some(([id]) => id === mode)) throw new Error(`no permission mode called ${mode}`)
  if (asking(t.id)) throw new Error('it is asking you something: answer that first')
  if (mode === 'bypassPermissions') {
    const no = bypassNo(t)
    if (no) throw new Error(no)
  }
  if (switching.has(t.id)) throw new Error('it is still switching')
  switching.add(t.id)
  try {
    const start = claudeMode(s.screenText(6))
    if (!start) throw new Error("its mode isn't on screen now (a menu, a transcript view or a narrow pane hides Claude's footer): show its prompt, then switch") // S9: no press from a mode that was only assumed
    let now = start
    for (let i = 0; i < MODE_PRESSES && now !== mode; i++) {
      if (asking(t.id)) throw new Error('it began asking you something: answer that first') // there ⇧⇥ would pick an answer
      const was = now
      s.write('\x1b[Z') // shift-tab
      const until = Date.now() + MODE_WAIT
      while ((now = claudeMode(s.screenText(6)) ?? was) === was && Date.now() < until && !s.exited) await new Promise(ok => setTimeout(ok, 40))
      if (now === was) throw new Error("it didn't change mode")
      if (now === start) throw new Error(`${CLAUDE_MODES.find(([id]) => id === mode)![1]} isn't among the modes it offers`)
    }
    if (now !== mode) throw new Error("it didn't reach that mode")
    rtOf(t.id).mode = mode
    changed()
    return { mode }
  } finally {
    switching.delete(t.id)
  }
}

// what's typed in a tab's Reader box and not sent: read (no text), or kept (debounced by the Reader), through restarts,
// a closed tab (closeTab, tabReopen) and an archive; deleted with its tab. Yours alone: no agent reads or sets it
export const DRAFT_MAX = 100_000
export const wsOut = ({ secretOk: _, secretAt: _s, busy: _b, madeBranch: _m, ...w }: Workspace) => ({ ...w, closed: w.closed?.map(({ draft: _, ...c }) => c) }) // a workspace as anyone is told of it: closed tabs' drafts and Ship's Not a secret hashes stay here
export function tabDraft(p: { tab?: unknown; text?: unknown }) {
  const t = findTab(String(p.tab ?? ''))
  if (p.text === undefined) return { text: t.draft ?? '' }
  const text = String(p.text).slice(0, DRAFT_MAX)
  if (text === (t.draft ?? '')) return {}
  const flips = !t.draft !== !text
  if (text) t.draft = text
  else delete t.draft
  save()
  if (flips) changed() // the mark on its tab
  return {}
}

// R10: the Review tab's comments not sent yet, per workspace (FullReview.tsx): a file each in <data>/review-notes,
// kept through an archive, gone with the workspace (dropWs). The user's alone (AGENT_NO); a phone at Answer only may
// read and set them (ANSWER). at: when they were set here (none: never, the window's own copy moves in once)
const NOTES_MAX = 200
const NOTE_MAX = 4096
const notesFile = (ws: string) => join(dir, 'review-notes', `${ws}.json`)
const wsSafe = (ref: unknown) => (ws => (/^[\w.-]+$/.test(ws.id) ? ws.id : (() => { throw new Error('a workspace Laki named') })()))(findWs(String(ref ?? '')))
export function reviewNotesGet(p: { ws?: unknown }) {
  const kept = readJson<{ notes: unknown[]; at: number }>(notesFile(wsSafe(p?.ws)))
  return kept ? { notes: kept.notes, at: kept.at } : { notes: [] }
}
export function reviewNotesSet(p: { ws?: unknown; notes?: unknown }) {
  const ws = wsSafe(p?.ws)
  if (!Array.isArray(p?.notes)) throw new Error('notes: a list')
  if (p.notes.length > NOTES_MAX) throw new Error(`${NOTES_MAX} comments at most`)
  const STR = ['id', 'path', 'body', 'quote']
  const num = (v: unknown) => v === undefined || (typeof v === 'number' && Number.isFinite(v))
  const was = new Map((readJson<{ notes: ReviewNote[] }>(notesFile(ws))?.notes ?? []).map(n => [n.id, n]))
  const notes = p.notes.map((n, i) => {
    const o = n && typeof n === 'object' ? (n as Record<string, unknown>) : undefined
    if (!o || STR.some(k => typeof o[k] !== 'string') || typeof o.line !== 'number' || (o.startLine !== undefined && typeof o.startLine !== 'number') || (o.side !== 'LEFT' && o.side !== 'RIGHT')) throw new Error(`comment ${i + 1}: id, path, line, side, body and quote`)
    // sent to an agent: when, its tab, what its turn did (state, turn, hunk), Accept's done
    if (!num(o.sentAt) || !num(o.turn) || (o.tab !== undefined && (typeof o.tab !== 'string' || !/^[\w.-]{1,64}$/.test(o.tab))) || (o.state !== undefined && !['sent', 'changed', 'unchanged'].includes(o.state as string)) || (o.done !== undefined && typeof o.done !== 'boolean') || (o.hunk !== undefined && !(Array.isArray(o.hunk) && o.hunk.length === 2 && o.hunk.every(x => Number.isInteger(x))))) throw new Error(`comment ${i + 1}: sentAt, tab, state, turn, hunk or done`)
    const one: ReviewNote = { id: o.id as string, path: o.path as string, line: o.line, ...(o.startLine !== undefined && { startLine: o.startLine as number }), side: o.side, body: o.body as string, quote: o.quote as string }
    for (const k of ['sentAt', 'tab', 'state', 'turn', 'hunk', 'done'] as const) if (o[k] !== undefined) Object.assign(one, { [k]: o[k] })
    // what a turn found, set here meanwhile (reviewNotesTurn), isn't undone by a window's copy from before it
    const old = was.get(one.id)
    if (old && old.sentAt === one.sentAt && one.state === 'sent' && (old.state === 'changed' || old.state === 'unchanged')) Object.assign(one, { state: old.state, ...(old.turn !== undefined && { turn: old.turn }), ...(old.hunk && { hunk: old.hunk }) })
    if (Buffer.byteLength(JSON.stringify(one)) > NOTE_MAX) throw new Error(`comment ${i + 1}: 4 KB at most`)
    return one
  })
  mkdirSync(join(dir, 'review-notes'), { recursive: true, mode: 0o700 })
  const at = Date.now()
  writeAtomic(notesFile(ws), JSON.stringify({ notes, at }), 0o600)
  return { at }
}
// as a tab's turn ends (turns.ts): its comments sent before that turn started get what the turn did to their lines
// (noteStates against the turn's diff); the view's notesAt tells an open Review tab to read them again
export async function reviewNotesTurn(ws: Workspace, tab: string, started: number | undefined, diff: (paths: string[]) => Promise<string>, turn?: number) {
  const file = notesFile(wsSafe(ws.id))
  const kept = readJson<{ notes: ReviewNote[] }>(file)
  const mine = (kept?.notes ?? []).filter(n => n.state === 'sent' && n.tab === tab && n.sentAt !== undefined && (started === undefined || started >= n.sentAt)) // the turn after it was sent (whenIdle: once that tab's idle); ponytail: codex has no turn start: its next end counts
  if (!mine.length) return
  const states = noteStates(mine, await diff([...new Set(mine.map(n => n.path))]))
  const now = readJson<{ notes: ReviewNote[] }>(file) // read again: a window's change meanwhile kept
  if (!now) return
  let n = 0
  const notes = now.notes.map(x => (s => (s && x.state === 'sent' && x.sentAt === mine.find(m => m.id === x.id)?.sentAt ? (n++, { ...x, state: s.state, ...(s.state === 'changed' && turn !== undefined && { turn }), ...(s.hunk && { hunk: s.hunk }) }) : x))(states.get(x.id)))
  if (!n) return
  writeAtomic(file, JSON.stringify({ notes, at: Date.now() }), 0o600)
  ws.notesAt = Date.now()
  save()
  changed()
}

// ⇧⌘T, the + menu's Reopen: a tab you closed back in its workspace (the newest, or index's), its chat resumed, as it
// was (profile, model, effort, mode, fast, sandbox, account; a shell in its folder). A claude or codex chat that's gone
// starts a new one (fresh: the app says so); a profile gone: its agent's own; refused (a policy, a gone folder): kept.
// An agent's (from its tab): as its laki tab, no command of its own, none that never asks (agentNoCmd), none outside its
// profile's sandbox; the tab and its tab.new the agent's
export function tabReopen(p: { ws: string; index?: number; from?: { ws?: unknown; tab?: unknown } }): Tab & { fresh?: boolean } {
  const ws = findWs(String(p.ws ?? ''))
  if (ws.archived) throw new Error(`${ws.name ?? ws.id} is archived: restore it first`)
  const i = Number.isInteger(p.index) ? Number(p.index) : 0
  const c = ws.closed?.[i]
  if (!c) throw new Error(`no closed tab to bring back in ${ws.name ?? ws.id}`)
  const agent = c.preset === 'claude' || c.preset === 'codex' ? c.preset : undefined
  const fresh = !!c.resumeId && !!agent && !transcriptOf(agent, accountNamed(c.account ?? '')?.dir ?? homeDir(agent), c.resumeId)
  const preset = c.profile && presetNamed(c.profile) ? c.profile : c.preset
  const by = agentCaller(p.from) ? callerAgent(p.from) : undefined // its tab.new: the agent's, as tabNew's
  if (by && c.kind === 'agent') {
    agentNoCmd({ preset, cmd: c.cmd, perm: c.perm, sandbox: c.sandbox })
    if (c.sandbox === false) throw new Error("an agent can't start an agent outside its profile's sandbox: it's the user's (ask them)") // main.ts agentNo's for tabNew
  }
  if (!fresh && c.resumeId) delete ws.noneClosed?.[c.resumeId]
  if (c.spent && !fresh && c.resumeId) ws.spentClosed = Math.max(0, Math.round(((ws.spentClosed ?? 0) - c.spent) * 1e4) / 1e4) // its chat's meter counts it again
  const tab = addTab(ws.id, c.kind === 'shell' ? { kind: 'shell', name: c.name, cwd: c.cwd, agent: by } : { preset, cmd: c.cmd, name: c.name, resume: fresh ? undefined : c.resumeId, model: c.model, effort: c.effort, perm: c.perm, fast: c.fast, subagents: c.subagents, sandbox: c.sandbox, account: c.account, agent: by })
  if (c.draft) state.tabs.find(t => t.id === tab.id)!.draft = c.draft
  ws.closed = ws.closed!.filter(x => x !== c), turnDrop(ws.storage, c.tab) // R93: the old tab's long-turn files: a new tab now
  if (!ws.closed.length) delete ws.closed
  save()
  changed()
  return { ...tab, draft: undefined, ...(fresh && { fresh }) }
}

// a project whose origin is on GitHub (the new-workspace page's In a codespace): its .git/config's remote "origin",
// read again only when that file changes. ponytail: the file as written (no insteadOf, includes or a worktree's own),
// hosts.ts' ghRepoOf asks git itself before gh
const ghOrigin = new Map<string, { at: number; on: string }>()
export function onGitHub(path: string): string { // its owner/name, '' when not on GitHub
  const f = join(path, '.git', 'config'); if (!mayRead(path)) return ghOrigin.get(path)?.on ?? ''
  const at = statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0
  const had = ghOrigin.get(path)
  if (had?.at === at) return had.on
  let on = ''
  try {
    const url = /\[remote "origin"\][^[]*?^\s*url\s*=\s*(\S+)/m.exec(readFileSync(f, 'utf8'))?.[1]
    on = (url && cs.ghRepo(url)) || ''
  } catch {}
  ghOrigin.set(path, { at, on })
  return on
}

// ---------- workspaces

// another: a local workspace beside the one the folder has (a scheduled task's new session each run: a row of its own)
// place: where the sidebar shows it, 'top' (first in its project) or a sep's id (first under it); none: last
export type NewWs = { tip?: string /* R306: the commit of its base it's cut at, the base settled already: a race's; never an RPC's */; schedule?: string /* W111: the task whose run makes it, marked from the first save; never an RPC's */; snap?: string /* R232: a commit of files on the one it starts from: they come uncommitted (wsFork, turnFork), before setup and the agent; never an RPC's */; caller?: { ws?: string; tab?: string }; project: string; noProject?: boolean /* No project's: project aside (scratchProject) */; base?: string; branch?: string /* an existing local branch, checked out as it is */; preset?: string; cmd?: string; prompt?: string; name?: string;
  local?: boolean; another?: boolean; browser?: string; forkOf?: string; model?: string; effort?: string; perm?: string; fast?: boolean; subagents?: number; sandbox?: boolean;
  race?: string; issue?: string; issueParts?: { comments?: boolean; pictures?: boolean } /* F105: false: that part left out (issueStart.ts) */; issued?: Workspace['issue']; pr?: string; fork?: boolean; place?: string; linked?: string; guessed?: boolean; link?: string;
  from?: string; fromTab?: string; named?: boolean; vars?: boolean; flow?: string; hops?: number; agent?: string; noSetup?: boolean; codespace?: string; mcp?: Record<string, boolean>; skillsOff?: string[];
  startAt?: number | 'limit'; outside?: boolean; byClient?: string; cap?: unknown; forkHeld?: string /* S111: made on a held one's commits by their id (turnFork, a split, a batch's next step): held as it is; never an RPC's */ } // cap: its spend cap (cap.ts capParse: $5, 2M tokens); outside: its prompt quotes an outsider's text (a scheduled task's event): no PR guessed
  // from it (prIn); startAt: its agent later (ws.pending), at that time or as its plan limit resets; hops: the run's (flow) events' (Cause);codespace: a cloud
  // workspace, on that machine type ('': the repo's first); noSetup: a worktree without its setup script (its .worktreeinclude copy still), ws.noSetup; vars: its
  // prompt's agent variables ({{branch}}…) filled: a template's, an action's, a scheduled one; flow: the workflow run making it (workflow.ts' begin), its ws.flow
  // before its events go (an on: workspace.new run would start itself), never an RPC's; agent: an agent made it
// (byCaller's, a run an agent started: workflow.ts'), whose: its workspace.new and its tabs' tab.new are that agent's

// gh's failure as a line you can act on: not installed, not signed in, not found
export const GH_OUT = /gh auth login|not logged in|authenticat/i
// R141: a remote that isn't a GitHub host gh knows (Bitbucket, a git server of yours, a GitHub Enterprise not signed in):
// gh's words name gh auth login too, so it goes before GH_OUT
export const GH_NOT_HOST = /known GitHub host/i
export function ghSays(x: unknown, what: string, e = (x ?? {}) as { stderr?: unknown; message?: string; code?: unknown }) {
  const err = String(e.stderr || e.message)
  if (e.code === 'ENOENT') return `gh isn't installed: ${process.platform === 'darwin' ? 'brew' : 'sudo apt'} install gh, then gh auth login`
  if (/exec: gh: not found|gh: command not found|command not found: gh/.test(err)) return "gh isn't installed on the SSH host: install it there, then gh auth login" // exec's
  if (GH_NOT_HOST.test(err)) return "This repository's remote isn't a GitHub host gh knows. For GitHub Enterprise: gh auth login --hostname <host>"
  if (GH_OUT.test(err)) return GH_AS_OUT.exec(err)?.[0] ?? "gh isn't signed in: run gh auth login"
  if (/could not resolve to (a pull ?request|an issue)|no pull requests found|not found/i.test(err)) return `${what} not found`
  return `gh: ${err.trim().split('\n')[0]}`
}

// --pr: a GitHub PR (its URL, or its number in the project's repo), through your gh
type PRHead = { number: number; title: string; url: string; headRefName: string; baseRefName: string; isCrossRepository?: boolean; headRepositoryOwner?: { login: string } }
export async function prHead(proj: Project, ref: string): Promise<PRHead> {
  const { stdout } = await exec(proj, 'gh', ['pr', 'view', '--json', 'number,title,url,headRefName,baseRefName,isCrossRepository,headRepositoryOwner', '--', ref], { timeout: 20000 }).catch(e => {
    throw new Error(ghSays(e, `PR ${ref}`))
  })
  return JSON.parse(stdout)
}

// a prompt that names a GitHub PR (prIn: "review https://github.com/o/r/pull/12"; not --pr, which checks it out): the
// workspace is named after it (pr-<n>-<title>; gh failing: pr-<n>) and linked to it (prUrl), its primary PR. Not a
// session another workspace's agent started (from: its prompt's PRs are what it came from, only related), unless it
// asks for one (link: laki new --link, MCP's link)
async function fromPRLink(proj: Project, o: NewWs): Promise<NewWs> {
  const asked = o.link?.trim()
  const url = o.pr?.trim() || o.linked ? undefined : asked || (o.from || o.issued || o.outside ? undefined : prIn(o.prompt)) // an issue's or an event's: its text may name any PR
  if (!url) return o
  const pr = await prHead(proj, url).catch(e => (asked ? Promise.reject(e) : undefined)) // asked for: gh's reason
  const n = pr?.number ?? Number(url.split('/').pop())
  return { ...o, linked: pr?.url ?? url, guessed: !asked, name: o.name || (pr ? `pr-${n}-${slug(pr.title).slice(0, 24)}`.replace(/-+$/, '') : `pr-${n}`) }
}

// a race: one prompt to several agents, each in a worktree of its own (named <name>-<preset>), one after another (git
// takes one worktree add at a time); Compare in the app lays them side by side
// A82: efforts: one per agent or preset ({ codex: 'xhigh', claude: 'max' }) beside one effort for all; a level an agent
// lacks is dropped for it (said in the log), never the race refused
export async function wsFan(o: NewWs & { presets: string[]; efforts?: Record<string, unknown> }): Promise<Workspace[]> {
  if (o.noProject || o.project === NO_PROJECT) throw new Error('a race needs worktrees: a git project, not No project')
  const proj = findProject(o.project)
  const presets = [...new Set((Array.isArray(o.presets) ? o.presets : []).map(p => String(p).trim()).filter(Boolean))]
  if (presets.length < 2) throw new Error('a race needs two agents or more')
  if (presets.length > 6) throw new Error('six agents at most')
  if (o.local || proj.git === false) throw new Error('a race needs worktrees: a git project, not Local')
  if (o.pr?.trim() || o.branch !== undefined) throw new Error(`a race can't start from ${o.pr?.trim() ? 'a PR' : 'an existing branch'}: its branch is checked out once`)
  for (const p of presets) {
    if (p === 'none' || p === 'shell') throw new Error(`${p} isn't an agent`)
    presetCheck(p)
    const agent = presetNamed(p)?.agent ?? p
    if (isAgent(agent)) modelCheck(agent, o.model?.trim(), undefined, undefined, undefined, o.sandbox === true || undefined) // all of them before any worktree (a race's agents keep their own permission mode and speed; a sandbox asked for, a sandboxed agent's race: each one's)
    await modelKnown(agent, o.model?.trim() || presetNamed(p)?.model, { path: proj.path, project: proj.id, host: proj.host }, p)
    if (o.from) agentNoCmd({ preset: p, cmd: o.cmd }) // an agent's race: each preset before any worktree, not a half race left
    if (o.startAt !== undefined) startCheck(o.startAt, p, agent) // a later start: each one's (the limit: LIMIT_AGENTS only) likewise
  }
  const effortOf = (p: string) => {
    const agent = presetNamed(p)?.agent ?? p
    const e = (x => (typeof x === 'string' && x.trim() ? x.trim() : undefined))(o.efforts?.[p] ?? o.efforts?.[agent] ?? o.effort)
    try {
      return e && isAgent(agent) ? (modelCheck(agent, undefined, e), e) : undefined
    } catch {
      return void log(`race: ${p} has no effort ${e}: it starts with its own`)
    }
  }
  const efforts = new Map(presets.map(p => [p, effortOf(p)]))
  const base = await fromPRLink(proj, await fromIssue(proj, o))
  const name = slug(base.name || (base.prompt ?? '').split(/\s+/).slice(0, 4).join(' ')) || 'race'
  if (!base.pr) Object.assign(base, await raceTip(proj, base.base)) // R306: one commit for all of them
  const race = randomUUID().slice(0, 8)
  const made: Workspace[] = []
  for (const p of presets) {
    made.push(await wsNew({ ...base, preset: p, effort: efforts.get(p), perm: undefined, fast: undefined, subagents: undefined, sandbox: o.sandbox === true || undefined, name: `${name.slice(0, Math.max(8, 31 - p.length)).replace(/-+$/, '')}-${p}` /* slug keeps 32 */, race, place: undefined }))
    for (const w of [...made].reverse()) placeWs(w, o.place) // each first, the last one first: in place as it comes, in the race's order
    save()
    changed()
  }
  return made
}



// development mode's log of what making a workspace runs (key new: Settings › General's *Creation log*), each line in
// the workspace's own log too once it has an id; a failure's message last
// the CLI's laki new: from, the workspace of the agent that ran it (agentCaller); yours in a shell isn't one
// N14: the caller main.ts found by its process wins over what the RPC says; a from it says (MCP's $LAKI_WORKSPACE) is
// kept only as a non-blank string ('' would skip every agent check: agentNoCmd, cloudCheck, the agent's mark)
export const saidFrom = (v: unknown) => (typeof v === 'string' && v.trim()) || undefined
export const byCaller = <T extends NewWs>({ caller, flow: _, hops: __, fromTab: ___, snap: ____, tip: _______, schedule: _____, forkHeld: ______, ...o }: T): T => ({ ...o, from: agentCaller(caller) ?? saidFrom(o.from), fromTab: agentTab(caller)?.id, agent: callerAgent(caller) ?? agentIn(o.agent) }) as T // an RPC's: never a run's mark; its caller's agent over what it says
export async function wsNew(o: NewWs): Promise<Workspace> {
  await agentCliMod.probesReady()
  if (o.cap !== undefined) capParse(o.cap) // its error before anything is made
  const said: string[] = []
  const step = (text: string | (() => string)) => {
    if (!state.settings?.devMode) return // nothing built for a log no one keeps
    const t = typeof text === 'function' ? text() : text
    said.push(t)
    devLog('new', `${o.project}: ${t}`)
  }
  step(() => `asked: ${JSON.stringify({ ...o, prompt: o.prompt && (o.prompt.length > 200 ? `${o.prompt.slice(0, 200)}…` : o.prompt) })}`)
  if (o.noProject || o.project === NO_PROJECT) o = { ...o, project: scratchProject().id }
  try {
    const ws = await makeWs(o, step); makingEnd(step) // R191
    for (const l of said) wsLog(ws, l)
    return ws
  } catch (e) {
    step(`failed: ${firstLine(e)}`); makingEnd(step)
    throw e
  }
}
async function makeWs(o: NewWs, step: (text: string) => void): Promise<Workspace> {
  const proj = findProject(o.project); if (!proj.host && !proj.kind) await folderNow(proj.path, () => factsRead(proj.path), changed) // R363: as it is now, or why not
  if (proj.kind === 'scratch') o = { ...o, local: true, another: true, pr: undefined, base: undefined, codespace: undefined } // a folder of its own each
  if (proj.archived) throw new Error(`${proj.name} is archived: bring it back first (Settings › Archived projects)`)
  if (typeof o.name !== 'string') o = { ...o, name: undefined } // an RPC's number or object: no name (slug and trim take text)
  const asked = o.name?.trim() // the caller's, not one made below from the prompt (another's words, a PR's, an issue's)
  // an agent's (MCP's from alone: its preset unknown). ponytail: Laki AI's laki_shell and laki_run_action tabs
  // aren't marked; pass agent there too if they should be (quickNew's: an agent's or a bot's is)
  const by = o.agent || (o.from ? 'agent' : undefined)
  if (o.from) agentNoCmd(o) // an agent's (the CLI in its tab, MCP)
  if (o.branch !== undefined && (typeof o.branch !== 'string' || o.local || proj.git === false || o.codespace !== undefined || o.pr?.trim())) throw new Error('an existing branch needs a worktree of its own: not Local, a codespace or a PR')
  if (o.base?.trim().startsWith('-')) throw new Error(`base ${o.base.trim()}? a branch, not an option`) // git worktree add would read it as one
  const preset = o.preset || (o.cmd?.trim() ? 'custom' : state.settings?.agent || 'claude')
  if (preset !== 'none') presetCheck(preset, o.cmd)
  const agent = presetNamed(preset)?.agent ?? preset
  const lead = o.from && o.perm === undefined && isAgent(agent) ? leadMode(o.fromTab, agent, preset, o.sandbox) : undefined
  if (lead) o = { ...o, perm: lead.perm } // #6: its lead's mode
  if (isAgent(agent)) modelCheck(agent, o.model?.trim(), o.effort, o.perm, o.fast, o.sandbox, o.subagents ?? undefined) // before the worktree: a wrong one makes nothing
  const prof = presetNamed(preset)
  if (isAgent(agent) && (o.sandbox ?? prof?.sandbox) && sandboxOff(agent, o.perm === undefined ? prof?.perm : o.perm || undefined, ownArgs(agent, prof?.args))) throw new Error(SANDBOX_NO) // tabSpec's, before the worktree too
  await modelKnown(agent, o.model?.trim() || presetNamed(preset)?.model, { path: proj.path, project: proj.id, host: proj.host }, preset)
  if (o.codespace !== undefined) cloudCheck(proj, o)
  if (o.startAt !== undefined) startCheck(o.startAt, preset, agent, o.codespace)
  const reuse = o.branch === undefined ? undefined : await branchFree(proj, o.branch) // a local branch as it is: no new one
  if (reuse && !o.name?.trim()) o = { ...o, name: reuse.split('/').pop() } // named after it, as a PR's
  o = await fromIssue(proj, o) // after the checks: they're instant, gh isn't
  const pic = !o.name?.trim() && picShort(o.prompt) // #7: named by its agent, from the pictures
  // the folder's own workspace (not a scheduled run's session): Local again is that one, as it is (asked again below:
  // another wsNew may make it meanwhile)
  const own = () => (o.local || proj.git === false ? state.workspaces.find(w => w.project === proj.id && w.kind === 'local' && !w.schedule) : undefined)
  // an agent or a prompt asked for there: another local workspace beside it, with that agent (a folder has its own
  // from the start, a shell: the new-workspace page's Create would give that back with no agent started)
  if (own() && !o.another && (o.prompt?.trim() || o.link?.trim() || (o.preset && o.preset !== 'none'))) {
    o = { ...o, another: true, name: o.name || noPics(o.prompt ?? '').split(/\s+/).slice(0, 4).join(' ') }
    step(`${own()!.id} is the folder's own workspace: another one beside it`)
  }
  if (!own() || o.another) o = await fromPRLink(proj, o)
  const current = proj.git === false ? '' : await git(proj, 'rev-parse', '--abbrev-ref', 'HEAD')
  // a PR: the worktree on its head branch, named after it, its base the PR's, linked to it (by URL) for the PR status
  if (o.pr?.trim() && (o.local || proj.git === false)) throw new Error('a PR needs a worktree: a git project, not Local')
  const pr = o.pr?.trim() ? await prHead(proj, o.pr.trim()) : undefined
  // a fork's branch as <owner>/<branch> (gh's own name for a fork's main): never one of yours of the same name; so is
  // a PR of another remote's repo on its own branch (upstream's feature, origin a fork with a feature of its own)
  const prRepo = pr && /^https:\/\/github\.com\/([^/]+\/[^/]+)\/pull\//.exec(pr.url)?.[1]
  const origin = pr && !pr.isCrossRepository && prRepo ? (await ghRepos(proj)).find(r => r.remote === 'origin')?.repo : undefined
  const local = pr && (pr.isCrossRepository && pr.headRepositoryOwner?.login ? `${pr.headRepositoryOwner.login}/${pr.headRefName}` : origin && origin.toLowerCase() !== prRepo!.toLowerCase() ? `${prRepo!.split('/')[0]}/${pr.headRefName}` : pr.headRefName)
  if (pr) {
    const have = state.workspaces.find(w => w.project === proj.id && !w.archived && w.kind === 'worktree' && w.branch === local)
    if (have) throw new Error(`PR #${pr.number}'s branch ${local} is already checked out in workspace ${have.id}`)
    if (current === local) throw new Error(`PR #${pr.number}'s branch ${local} is checked out in ${proj.path}: switch it to another branch first`)
    o = { ...o, name: o.name || `pr-${pr.number}-${slug(pr.title).slice(0, 24)}`.replace(/-+$/, '') }
  }
  let ws: Workspace
  if (o.codespace !== undefined) ws = await cloudNew(proj, o, o.base || current, step)
  else if (o.local || proj.git === false) {
    const have = own()
    if (have && !o.another) return step(`${have.id}: the folder's own workspace, as it is`), have
    const scratch = proj.kind === 'scratch'
    let id = await uniqueWsId(o.another ? slug(o.name || (scratch ? taskTitle(o.prompt ?? '') : '')).slice(0, 40).replace(/-+$/, '') || (scratch ? 'scratch' : proj.id) : proj.id)
    while (scratch && existsSync(join(scratchDir(), id))) id = await uniqueWsId(`${id}-${tail()}`) // a deleted one's folder stays: never another's files
    ws = { id, project: proj.id, path: scratch ? join(scratchDir(), id) : proj.path, ...(proj.host && { host: proj.host }), ...(proj.paths && { paths: proj.paths }), branch: current, base: current, kind: 'local', port: allocPort(), created: Date.now() }
    if (scratch) mkdirSync(ws.path, { recursive: true, mode: 0o700 })
    // its id is the folder's (or a slug): named after what it's for, the name given or its prompt's words; with neither, its
    // agent's first prompt names it (untitled)
    const called = Array.from(asked || (o.prompt?.trim() ? taskTitle(noPics(o.prompt)) : '')).slice(0, 60).join('')
    if (called) ws.name = called
    else ws.untitled = true
  } else {
    const words = o.name || noPics(o.prompt ?? '').split(/\s+/).slice(0, 4).join(' ')
    const want = slug(words)
    const id = await uniqueWsId(want, proj, reuse)
    const path = proj.host ? `${(await hostUp(proj.host)).dir}/worktrees/${proj.id}/${id}` : join(worktreesOf(proj), id)
    const at: At & { project: string } = { path, host: proj.host, project: proj.id } // C52: gh pr checkout as its project's account
    let base = o.base || (reuse ? (await branches(proj.id)).main : current)
    if (base === reuse && (await hasRef(proj, `refs/remotes/origin/${base}`))) base = `origin/${base}` // the main branch itself: its commits against origin's, and synced leaves it as it is
    let branch = reuse ?? `${branchPrefix(proj)}${id}`
    if (!proj.host) mkdirSync(dirname(path), { recursive: true, mode: 0o700 }) // only the folders it makes (yours stay as they are); git makes a host's
    if (!pr && !o.tip) base = await settle(proj, base, o.base, step)
    const held = o.forkHeld ?? (pr ? await prForeign(proj, pr, o.pr!) : ((await branchForeign(proj, reuse)) ?? (await branchForeign(proj, base)))) // S111
    const has = (ref: string) => hasRef(proj, ref)

    if (!proj.host) makingStart(step, { id, project: proj.id, path, branch: local ?? branch, base, ...(!pr && !reuse && { madeBranch: true as const }) }, o); const paths = proj.host ? undefined : proj.paths // R191; F6: only these folders of it (sparse.ts)
    const add = pr ? [path, '--detach'] : reuse ? [path, reuse] : [path, '-b', branch, ...(base.startsWith('origin/') ? ['--no-track'] : []), o.snap ?? o.tip ?? base] // --no-track: a push never goes to origin's base
    if (!pr && !reuse && !o.snap && !held && (await spareTake(proj, path, branch, o.tip ?? base, base.startsWith('origin/')))) step(`the spare worktree, moved to ${path} and switched to ${branch} off ${base}`)
    else {
      step(`git worktree add ${add.join(' ')} (in ${proj.path})${paths ? `, only ${paths.join(', ')}` : ''}`)
      await sparseAdd(proj, paths, path, ...add.slice(1)).catch(e => {
        throw new Error(`git worktree add failed: ${String(e.stderr || e.message).trim()}`)
      })
    }
    if (o.snap && !pr && !reuse)
      await git(at, 'reset', '-q', `${o.snap}^`).catch(async e => { // half way: no worktree left
        await worktreeDo(proj, () => git(proj, 'worktree', 'remove', '--force', path)).catch(() => {})
        await git(proj, 'branch', '-D', branch).catch(() => {})
        throw new Error(`its files didn't come along: ${String(e.stderr || e.message).trim()}`)
      })
    if (!proj.host) setTimeout(() => void spareMake(proj), inRig() ? 0 : 5000).unref() // the next one's, once this one is on its way
    if (pr) {
      // gh pr checkout makes the branch (from a fork too, with its remote) where the worktree is; by URL: a number
      // would be gh's default repo's
      await (proj.host ? exec(at, 'env', [...Object.entries(safeGitEnv()).map(([k, v]) => `${k}=${v}`), 'gh', 'pr', 'checkout', pr.url, '--branch', local!], { timeout: 120000 }) : exec(at, 'gh', ['pr', 'checkout', pr.url, '--branch', local!], { timeout: 120000, env: safeGitEnv(process.env) })).catch(async e => { // its git: no repo hook (post-checkout) nor fsmonitor, a fork's too
        await worktreeDo(proj, () => git(proj, 'worktree', 'remove', '--force', path)).catch(() => {})
        throw new Error(`gh pr checkout ${pr.number}: ${ghSays(e, `PR ${pr.number}`)}`)
      })
      branch = (proj.host ? await git(at, 'symbolic-ref', '--short', '-q', 'HEAD').catch(() => '') : headOf(path)) || local! // as syncBranches reads it (rev-parse may say heads/<b> beside a remote's <b>)
      base = pr.baseRefName
      // a base you have no branch of (a release branch): origin's, for the diff
      if (!(await has(`refs/heads/${base}`)) && (await has(`refs/remotes/origin/${base}`))) base = `origin/${base}`
    }
    ws = { id, project: proj.id, path, ...(proj.host && { host: proj.host }), ...(paths && { paths }), branch, base, kind: 'worktree', port: allocPort(), created: Date.now(), ...(pr ? { prUrl: pr.url } : !reuse && { madeBranch: true }), ...((held || o.fork) && { fork: true }), ...(held && { forkHeld: held }), ...(!want && { untitled: true }) } // untitled: ws-<tail>, named by its first prompt
    if (nonLatin(words)) {
      // named in Cyrillic (or another script): the sidebar shows it as written, its id and branch transliterated
      const shown = o.name?.trim() ? Array.from(o.name.trim()).slice(0, 60).join('') : taskTitle(o.prompt ?? '')
      if (shown) (ws.name = shown), delete ws.untitled
    }
    if (!proj.host) await copyIncludes(proj, ws) // before setup and the agent: they may read .env. ponytail: not on a host (setup can copy them from $LAKI_PROJECT_PATH)
  }
  if (proj.host) await readHostCfgs(ws) // its setup, env and ports
  if (o.race) Object.assign(ws, { race: o.race, ...(o.tip && { raceBase: { ref: ws.base, sha: o.tip } }) })
  if (o.issued) ws.issue = o.issued
  if (o.linked && !ws.prUrl) Object.assign(ws, { prUrl: o.linked, prLinked: true, ...(o.guessed && { prSaid: true }) })
  if (pic && !ws.prUrl) ws.picName = true // a PR's workspace keeps its PR's name
  if (o.from && state.workspaces.some(w => w.id === o.from)) ws.from = o.from
  if (o.byClient) ws.client = clientName(o.byClient) // T1: Created by, its label as it was then
  if (o.named && !o.from && o.name?.trim()) ws.named = true // the name you typed: no agent renames it (an agent's laki new --name isn't)
  if (ws.from && o.fromTab && state.tabs.find(t => t.id === o.fromTab)?.workspace === ws.from) ws.fromTab = o.fromTab // the agent's own tab, as main.ts found it: Created by, and its workers' asks there
  if (!o.issued) for (const u of refsIn(o.prompt)) relate(ws, u) // the other PRs and issues it names (not an issue's text: any)
  if (o.browser !== undefined && proj.kind === 'browsers' && URL_OK.test(o.browser)) ws.browser = o.browser
  if (o.flow && ws.kind === 'worktree') ws.flow = o.flow // the run's, before workspace.new and its setup tab's tab.new
  if (o.noSetup && ws.kind === 'worktree') ws.noSetup = true // its setup skipped: Run ▾ runs it later (run's setup)
  if (o.cap !== undefined) ws.cap = capParse(o.cap)
  if (o.schedule) ws.schedule = o.schedule; toolsNew(ws, o) // #6: its MCP servers and skills, or its lead agent's
  // a local one's id names nothing on disk: one taken meanwhile (another wsNew between uniqueWsId and here) gets a tail
  for (const base = ws.id; ws.kind === 'local' && state.workspaces.some(w => w.id === ws.id); ) ws.id = `${base}-${tail()}`
  state.workspaces.push(ws)
  void excludeWs(ws, proj) // out of Time Machine and Spotlight, as Settings say: never in its way; once it's one of the project's (spotMark counts its folder as Laki's)
  placeWs(ws, o.place)
  save()
  if (ws.prUrl) void scanPRs(false, new Set([ws.id])) // its PR's status now, not at the minute's scan
  forward(ws)
  const cfg = projectConfig(ws)
  step(`${ws.id}: ${ws.kind} at ${ws.path}${ws.branch ? `, branch ${ws.branch}` : ''}, port ${ws.port}`)
  if (ws.noSetup) step('setup: skipped') // no marker: its agents start at once
  const cause = { run: o.flow, hops: o.hops }
  if (ws.forkHeld) step(`setup: held, ${ws.forkHeld}'s code: ${FORK_HELD}`)
  else if (subsOn(proj, ws)) await subsInit(proj, ws, step)
  if (cfg.setup && ws.kind === 'worktree' && !ws.noSetup && !ws.forkHeld) (step(`setup: ${cfg.setup}`), runSetup(ws, cfg.setup, by, cause))
  else if (ws.kind === 'worktree' && cfgWait(proj)) (ws.setupWait = true), save(), step(`setup: waits for you to trust ${proj.name}'s .laki.json`) // a skipped one's copy too
  try {
    if (o.startAt !== undefined && preset !== 'none') {
      // its agent later (schedule.ts pendingTick): what addTab would get, kept in state.json
      ws.pending = { ...(o.startAt === 'limit' ? { limit: true } : { at: o.startAt }), preset, cmd: o.cmd, prompt: o.prompt, model: o.model, effort: o.effort, perm: o.perm, fast: o.fast, subagents: o.subagents, sandbox: o.sandbox, vars: o.vars, agent: by, account: leadAccount(state.tabs.find(t => t.id === o.fromTab), agent), ...(lead && { permFrom: lead.from }) }
      save()
      step(`agent: ${preset} later, ${o.startAt === 'limit' ? 'as its plan limit resets' : new Date(o.startAt).toISOString()}`)
      if (o.startAt === 'limit') void pendingTick() // its reset read now, for the view
    } else if (preset !== 'none') {
      const t = addTab(ws.id, { preset, cmd: o.cmd, prompt: o.prompt, forkOf: o.forkOf, model: o.model, effort: o.effort, perm: o.perm, fast: o.fast, subagents: o.subagents, sandbox: o.sandbox, vars: o.vars, agent: by, account: leadAccount(state.tabs.find(t => t.id === o.fromTab), agent), ...cause })
      if (lead) t.permFrom = lead.from
      step(`agent: ${t.name}${lead ? ` in ${lead.perm} mode, its lead's (${lead.from})` : ''} (its command: the workspace's Logs)`)
    }
    else step('no agent (none)')
  } finally {
    changed() // the workspace is made, even when its agent didn't start
  }
  widgetEvent('workspace.new', { prompt: o.prompt ? o.prompt.slice(0, 2000) : undefined, agent: preset === 'none' ? undefined : preset, ...causeRun(cause) }, ws.id, undefined, causeEv(by, cause)) // an agent's: a workflow that runs commands doesn't start on it
  return ws
}

// F82: it failed (not closed by you, nor by an archive): said in the workspace till it's run again or you dismiss it; its
// agents start all the same
function setupFailed(ws: Workspace, tab: Tab, code: number, screen: string) {
  const lines = screen.split('\n').map(l => l.trimEnd()).filter(l => l && !/^\[process exited/.test(l)).slice(-4)
  ws.setupFail = { code, tab: tab.id, at: Date.now(), lines: lines.map(l => redact(heldMask(l)).slice(0, 300)) } // S116: its lead and its bot read them, state.json keeps them
  wsLog(ws, `setup: it ended with code ${code}`)
  save()
  changed()
  setupTold(ws, tab, ws.setupFail)
}
export function runSetup(ws: Workspace, setup: string, agent?: string, cause: Cause = {}) {
  if (ws.forkHeld) throw new Error(FORK_HELD)
  const was = ws.setupFail
  delete ws.setupFail
  if (was && state.tabs.some(t => t.id === was.tab)) closeTab(was.tab) // again: the one before goes
  writeFileSync(setupMarker(ws), String(Date.now())), freshDrop(`setup|${ws.id}`)
  return addTab(ws.id, { kind: 'setup', name: 'setup', cmd: setup, agent, ...cause })
}

// the app's sheet: no hash, the project's .laki.json as it is now (its text, its hash); with the hash it showed, that
// trusted, and the workspaces made meanwhile get their copy and setup (setupWait)
export async function projectTrust(o: { id: string; hash?: string }) {
  const p = findProject(o.id)
  await (p.host ? readHostCfg(p) : folderNow(p.path, () => factsRead(p.path), changed))
  const c = fileCfg(p)
  const hash = cfgHash(c)
  if (o.hash === undefined) return { hash, text: JSON.stringify(c, null, 2), trusted: !cfgWait(p), refused: Object.keys(c.env && typeof c.env === 'object' ? c.env : {}).filter(repoEnvNo) } // nothing to trust: as good as trusted
  if (o.hash !== hash) throw new Error(`${p.name}'s .laki.json changed since you looked: look at it again`)
  p.trusted = hash
  save()
  changed()
  for (const ws of state.workspaces.filter(w => w.project === p.id && w.setupWait && !w.archived)) {
    delete ws.setupWait
    save()
    if (!p.host) await copyIncludes(p, ws)
    const setup = projectConfig(ws).setup
    if (setup && !ws.forkHeld && (ws.host || existsSync(ws.path)) && !ws.noSetup) runSetup(ws, setup)
  }
  return { hash, trusted: true }
}

export const saidTried = new Map<string, string>() // prFromSaid's: the PR link each workspace's agents named last, tried
export function dropWs(ws: Workspace) {
  widgetEvent('workspace.removed', {}, ws.id) // its payload now, while it's there
  tgWsGone(ws.id) // its Telegram topic (P4)
  if (ws.archived) archiveDrop(state.projects.find(p => p.id === ws.project)?.path ?? '', ws.id) // R2: what archiving kept of it
  if (ws.reviewed && !ws.host) reviewDrop(state.projects.find(p => p.id === ws.project)?.path ?? '', ws.id) // R11
  for (const m of [prSeen, saidTried]) m.delete(ws.id)
  widgetsGone(ws.id) // its extensions' instances
  runHooks.gone?.(tabsOf(ws.id).map(t => t.id), 'its workspace was deleted')
  followsLeft(ws, 'deleted') // R183
  if (state.layouts?.[ws.id]) delete state.layouts[ws.id]
  stopTunnels(ws.id)
  stopShares({ ws: ws.id })
  forward(ws, false)
  for (const t of tabsOf(ws.id)) {
    sessions.get(t.id)?.kill()
    sessions.delete(t.id)
    asleep.delete(t.id)
    rt.delete(t.id)
    tabFilesGone(t.id)
  }
  wsGoneAdd(ws, prs.get(ws.id)) // Usage's cost per merged PR: what it was, as its tabs go
  state.tabs = state.tabs.filter(t => t.workspace !== ws.id)
  state.workspaces = state.workspaces.filter(w => w !== ws)
  taskLeft(ws) // W55, A114, A335
  ports.delete(ws.id)
  prs.delete(ws.id)
  if (ws.codespace !== undefined) csGone(ws)
  if (/^\w[\w.-]*$/.test(ws.id)) rmSync(notesFile(ws.id), { force: true }), rmSync(join(dir, 'shared', `${ws.id}.json`), { force: true }), secretsDropWs(ws.id), mailDrop(ws.id), (ws.closed ?? []).forEach(c => turnDrop(ws.storage, c.tab)) // R93: its closed tabs' long-turn files; R10: its unsent review comments; S67: its shared facts (mailbox.ts boardFile); S25: its secret files
  const walks = walkFile(ws.id)
  if (walks) rmSync(walks, { force: true }) // R13: its Walk throughs
  undoDrop(ws.id) // the Changes tab's undo records
  agentLogDrop(ws.id) // what its agents did (agentLog.ts)
}

// wsFork: a new workspace from this one's branch, its Claude chat forked (--fork-session).
export const forkAgent = (id: string) => tabsOf(id).find(t => t.preset === 'claude' && t.resumeId) // what a fork goes on with (main.ts boxNo's too)
export async function wsFork(ref: string, files: 'now' | 'commit' = 'now') {
  const src = findWs(ref), agent = forkAgent(src.id)
  // R232: its uncommitted files too, as its chat remembers them (stepTree.ts treeCommit: a commit on its HEAD, on no branch)
  const snap = files === 'commit' || src.host || !src.branch || !existsSync(src.path) /* archived: its branch alone is left */ ? undefined : await treeCommit(src, `Laki: ${src.id} as it is`)
  const n = snap ? (await git(src, 'diff', '--no-renames', '--name-only', '-z', `${snap}^`, snap)).split('\0').filter(Boolean).length : 0
  const ws = await wsNew({ project: src.project, base: src.branch, ...(n && { snap }), name: `${src.id}-fork`, preset: agent ? (presetNamed(agent.profile) ? agent.profile : 'claude') : 'shell', forkOf: agent?.resumeId, model: agent?.model, effort: agent?.effort, perm: agent?.perm, fast: agent?.fast, subagents: agent?.subagents, sandbox: agent?.sandbox, fork: src.fork })
  wsLog(ws, `fork: from ${src.id}, ${n ? `with ${n} uncommitted file${n === 1 ? '' : 's'}` : src.host ? "its last commit (a host's uncommitted files stay there)" : 'its last commit'}`)
  return ws
}

// restoreAll brings back every tab of every live workspace after a daemon restart: agents resume their chat, shells come
// back with what they ran (keepShells), a Run tab that was running starts again. Not all at once (twenty claudes
// starting together stall the Mac): each waits in `queued`, as asleep (the view's dimmed tab), and starts in turn,
// RESTORE_GAP apart (a shell a tenth of it); one a look (attach), a key or a message wants (wake), or in a workspace a
// window shows (setView), starts at once. LAKI_RESTORE_GAP 0: all at once (tests'). An agent unused (usedAt) for
// settings.sleepAfter (sleepy's minutes; 0: never) is dormant: it stays asleep until one of those wants it, as it would
// have slept had the daemon stayed up; one made before usedAt counts as unused. Not one with messages waiting for it
const RESTORE_GAP = Number(process.env.LAKI_RESTORE_GAP ?? 2500)
export const queued = new Set<string>()
export const dormant = new Set<string>() // queued ones nextRestore skips (wsTrash.ts' restored tabs too)
export function restoreAll() {
  unresumed = new Map()
  state.tabs = state.tabs.filter(t => t.kind === 'agent' || t.kind === 'shell' || (t.kind === 'dev' && t.again) || sessions.has(t.id)) // sessions: ptyAdopt's, still running
  for (const f of readdirSync(runDir)) if (/\.(setup|go|err|sb|args)$/.test(f) || (f.endsWith('.last') && !state.tabs.some(t => `${t.id}.last` === f))) rmSync(join(runDir, f), { force: true }) // hostTab's too; mcpShare's and bots' sandbox files; R7: a gone tab's last answer
  const after = sleepMins() * 60_000
  for (const ws of state.workspaces)
    if (!ws.archived)
      for (const t of tabsOf(ws.id)) {
        if (sessions.has(t.id)) continue // R6: its terminal outlived the daemon
        queued.add(t.id), asleep.add(t.id)
        if (projectArchived(ws.project) || (after && tracked(t) && !t.queue?.length && Date.now() - (t.usedAt ?? 0) > after)) dormant.add(t.id) // an archived project's: until it's back
      }
  if (dormant.size) log(`asleep since the restart (unused ${after / 60_000} min): ${[...dormant].join(', ')}`)
  if (!RESTORE_GAP) for (const id of [...queued]) if (!dormant.has(id)) restoreNow(id)
  save()
  if (queued.size) void agentCliMod.probesReady().then(nextRestore)
  else nextRestore()
}
// R175: tabs whose terminals went with the pty host (ptyDied.ts), brought back the same way: queued, shown as asleep,
// none started while held (no new host yet), then in turn
let held = false
export function restoreHold(ts: Tab[]) {
  held = true
  for (const t of ts) if (state.tabs.includes(t) && sessions.get(t.id)?.exited) queued.add(t.id), asleep.add(t.id)
  changed()
}
export function restoreLost(ts: Tab[]) {
  held = false
  unresumed ??= new Map()
  if (!RESTORE_GAP) for (const t of ts) restoreNow(t.id)
  nextRestore()
}
function nextRestore() {
  const due = state.tabs.filter(x => queued.has(x.id) && !dormant.has(x.id)), t = due.find(x => x.cutOff || x.queue?.length) ?? due[0] // R303: a turn cut off or a message waiting, then the oldest
  if (!t) return void (unresumed && !unresumedAt && (unresumedAt = setTimeout(unresumedTell, RESUME_WATCH()).unref()))
  restoreNow(t.id)
  setTimeout(nextRestore, tracked(t) ? RESTORE_GAP : RESTORE_GAP / 10).unref()
}
// agents that didn't come back after a restart (a resume that threw, or ended with an error within RESUME_WATCH): quiet
// while they resume, then one notice naming them, its Open the first, Retry starting each again, Details each why; each a
// Needs you card (rt.unresumed) till it starts again or is dismissed. LAKI_RESUME_WATCH: the tests' shorter wait
const RESUME_WATCH = () => Number(process.env.LAKI_RESUME_WATCH ?? 60_000)
let unresumed: Map<string, string> | undefined // tab → why, from restoreAll till the notice
let unresumedAt: NodeJS.Timeout | undefined
function unresumedAdd(t: Tab, why: string) {
  if (!unresumed || !tracked(t) || !agentOn(state.settings, presetOf(t)?.agent ?? t.preset)) return // one turned off: off by your choice
  unresumed.set(t.id, why)
  rtOf(t.id).unresumed = why
  changed()
}
export function unresumedTell() {
  const m = unresumed
  unresumed = unresumedAt = undefined
  const ts = [...(m ?? [])].flatMap(([id, why]) => (t => (t && rtOf(t.id).unresumed ? [{ t, why }] : []))(state.tabs.find(x => x.id === id)))
  if (!ts.length) return
  const where = (t: Tab) => state.workspaces.find(w => w.id === t.workspace)?.name ?? t.workspace
  const title = `${ts.length} agent${ts.length === 1 ? '' : 's'} didn't resume`
  log(`${title}: ${ts.map(x => `${x.t.id} (${x.why})`).join('; ')}`)
  try {
    void Promise.resolve(alertShow({ title, text: `${title}: ${ts.map(x => where(x.t)).join(', ')}`, to: ts[0].t.id, choices: ['Retry', 'Details'], notify: true }, 'notice', 'Laki')).then(a => {
      if (!a || !('choice' in a)) return
      if (a.choice === 'Details') popupShow({ title, body: ts.map(x => `- **${where(x.t)} · ${x.t.name}**: ${x.why.replace(/[*_`[\]<>]/g, ' ')}`).join('\n'), mode: 'modal' }, 'Laki').catch(e => log(`popup: ${(e as Error).message}`))
      if (a.choice === 'Retry')
        for (const { t } of ts)
          if (state.tabs.includes(t) && rtOf(t.id).unresumed && !isLive(t))
            try {
              spawnTab(t, { resume: true })
            } catch (e) {
              rtOf(t.id).unresumed = (e as Error).message
            }
      changed()
    })
  } catch (e) {
    log(`didn't resume: ${(e as Error).message}`) // Recording mode hides its workspace
  }
}
// a queued tab now (its `again` kept until then: a shutdown meanwhile keeps it for the next start). An agent's counts
// as woken (wake: what's sent waits for its turn)
export function restoreNow(id: string) {
  if (held) return false
  dormant.delete(id)
  if (!queued.delete(id)) return false
  asleep.delete(id)
  const t = state.tabs.find(x => x.id === id)
  const ws = t && state.workspaces.find(w => w.id === t.workspace)
  if (!t || !ws) return false
  const a = t.again
  const taken = () => a && ((t.again = undefined), save())
  const was = sessions.get(id)
  if (ws.archived || (was && !(was.exited && was.pty instanceof HostPty && was.pty.died))) return taken(), changed(), false // archived meanwhile: what it ran then isn't for a later start
  let ok = true
  try {
    const s = spawnTab(t, { resume: true, cwd: a?.cwd })
    taken() // R161: only now: one that didn't start keeps its folder for the next try
    if (t.kind === 'shell') (b => b && s.prelude(b))(screensMod.screenBack(t.id)) // #S1: its last screen first, dimmed (no terminal kept it)
    restoredAt.set(t.id, Date.now())
    if (a?.cmd) bringBack(s, a.cmd, !!a.run)
    bgTell(t, s, 'restart') // what its chat still ran as the daemon went
    if (t.queue?.length && tracked(t)) whenPrompt(s, () => void deliver(t.id)) // R177: no turn's end to come: it goes at its prompt, by deliver's rules (held, a limit, a cap)
  } catch (e) {
    ok = false // shown as ended: Enter tries again
    console.error(`restore ${t.id}:`, (e as Error).message)
    unresumedAdd(t, (e as Error).message)
  }
  changed()
  return ok && tracked(t)
}

// a resumed claude whose chat had commands running in the background (Bash run_in_background: a dev server, a watcher)
// or background subagents as Laki ended its process (a restart: an update, Update when idle, a crash; or sleep, wake's):
// one message once it's at its prompt, so it doesn't wait for output that never comes. Sent as yours are (send, when
// idle). Read as it resumes (spawnTab's process has written nothing yet). ponytail: claude only (share.ts bgOf reads its
// transcript); a subagent in the turn at work isn't named (the turn ended with it)
export function bgTell(t: Tab, s: Session, why: 'restart' | 'sleep') {
  const left = tracked(t) ? bgLeft(t).filter(x => !t.bgTold?.includes(x.id)) : []
  if (left.length) whenPrompt(s, () => bgGone(t, left, why))
}
export const bgGoneText = (left: { kind: string; name: string; cmd?: string; id: string }[], why: 'restart' | 'sleep' = 'restart') => {
  const shells = left.filter(x => x.kind === 'shell').map(x => `\`${x.cmd ?? x.name}\``)
  const agents = left.filter(x => x.kind === 'agent' && !x.id.startsWith('toolu_')).map(x => x.name)
  const did = why === 'sleep' ? 'Laki put this tab to sleep to free memory, which stopped' : 'Laki restarted and stopped'
  return [
    shells.length && `${did} the background commands you had running: ${shells.join(', ')}. Start again the ones you still need.`,
    agents.length && `${shells.length ? 'It also stopped' : did} your background subagents: ${agents.join(', ')}. Start them again if you still need them.`,
  ].filter(Boolean).join(' ')
}
function bgGone(t: Tab, left: { kind: string; name: string; cmd?: string; id: string }[], why: 'restart' | 'sleep') {
  const text = bgGoneText(left, why)
  if (!text || !state.tabs.includes(t)) return
  t.bgTold = [...(t.bgTold ?? []), ...left.map(x => x.id)].slice(-500) // ponytail: past 500, the oldest show as running again
  save()
  wsLog({ id: t.workspace }, `${t.name}: told what the ${why} stopped (${left.length})`)
  try {
    send({ target: t.id, text, whenIdle: true })
  } catch (e) {
    log(`${why} note ${t.id}: ${(e as Error).message}`)
  }
}

// ---------- shells across restarts

// a shell tab's folder now (its shell's, where you cd'd; not what runs in front of it), for a new shell beside it (tabNew's
// cwdOf): a local shell tab of that workspace only; none when it's gone or lsof can't say. lsof run async: it can take
// a while, and the daemon serves every terminal meanwhile
export async function shellCwd(wsRef: string, tabId: unknown): Promise<string | undefined> {
  const ws = findWs(wsRef)
  const s = typeof tabId === 'string' && !ws.host && state.tabs.some(t => t.id === tabId && t.workspace === ws.id && t.kind === 'shell') ? sessions.get(tabId) : undefined
  if (!s || s.exited) return
  if (process.platform === 'linux') return (() => { try { return readlinkSync(`/proc/${s.pty.pid}/cwd`) } catch { return undefined } })()
  return run('lsof', ['-a', '-d', 'cwd', '-Fn', '-p', String(s.pty.pid)], { timeout: 2000 }).then(r => (n => n && lsofName(n.slice(1)))(String(r.stdout).split('\n').find(l => l[0] === 'n')), () => undefined)
}

// ps's lines (pid, then the rest) by pid
export const psRows = (text: string) => new Map(text.split('\n').flatMap(l => (m => (m ? [[+m[1], m[2].trim()] as const] : []))(/^\s*(\d+)\s+(.*)$/.exec(l))))

// types what a shell ran back into it once its prompt is up (it printed, then quiet for half a second; 10 s at most)
function bringBack(s: Session, cmd: string, run: boolean) {
  s.output(`\x1b[90m[${run ? 'Laki restarted · resuming it' : 'Laki restarted · this was running here: ⏎ runs it again'}]\x1b[0m\r\n`)
  whenPrompt(s, () => typeInto(s, cmd, run), s.lastOutput) // its note isn't the prompt
}
// a new shell's prompt is up: it printed since `from` (its start), then 500 ms quiet (10 s at most)
export function whenPrompt(s: Session, then: () => void, from = s.born) {
  const wait = setInterval(() => {
    if (s.exited || sessions.get(s.tab) !== s) return clearInterval(wait)
    if ((s.lastOutput === from || Date.now() - s.lastOutput < 500) && Date.now() - from < 10000) return // the prompt, then quiet
    clearInterval(wait)
    then()
  }, 100)
}

// ---------- agent status (hooks)

// a laki hook's key: its tab's live session's, this start's (spawnTab); a late hook of a start before is another's
export function hookOk(tab: string, key: unknown) {
  const own = Buffer.from(sessions.get(tab)?.hookKey ?? '')
  const said = Buffer.from(typeof key === 'string' ? key : '')
  return own.length > 0 && own.length === said.length && timingSafeEqual(own, said)
}
// S12: the tab a token is the live start's of: none once that start ended (its process gone, the tab restarted or
// closed, the daemon started again without the pty host). Never in state.json, the view or a log; a pty host's
// terminal's is in pty.json (0600, R6: the next daemon's to know it by)
export function tabOfToken(token: unknown) {
  if (typeof token !== 'string' || token.length !== 64) return
  const said = Buffer.from(token)
  for (const [id, s] of sessions) {
    const own = Buffer.from(s.tabToken)
    if (!s.exited && own.length === said.length && timingSafeEqual(own, said)) return state.tabs.find(t => t.id === id)
  }
}
const CODEX_LATER = Number(process.env.LAKI_CODEX_LATER_MS) || 1500 // a codex notify while it still looks busy: judged this much later (tests' shorter)
export function hook(q: { tab: string; state: string; payload?: any; at?: number }) {
  const p = cursorHookOf(q), tab = state.tabs.find(t => t.id === p.tab) // Cursor's hooks as Laki's states (agentCmd.ts)
  if (tab) rtOf(p.tab).hooked = true
  if (tab && q.state === 'cursor' && /^(postToolUse|afterShell)/.test(q.payload?.hook_event_name) && rtOf(p.tab).status === 'idle') return // a command's end after its turn's (Ctrl+C, one left behind): no turn starts with it
  if (tab && p.state === 'elicit') return elicitWait(tab, p)
  if (tab && p.state === 'team') return teamHook(tab, p.payload ?? {}) // an agent team's teammate idle or at work (team.ts)
  if (tab && /^(idle|failed|start)$/.test(p.state)) elicitDrop(tab.id) // #1: a card its turn outlived
  if (tab) (s => (heard.set(tab.preset ?? '', Date.now()), s && (heardIn.add(s), deaf.delete(s))))(sessions.get(tab.id)) // heard after all: its strip goes (turn's view)
  const gate = tab && preTool(tab, p.payload)
  if (gate) return turn(p), gate
  // codex's notify comes as any of its threads ends a turn: a sub-agent's (multi-agent) or its auto-review's while the
  // chat's own turn goes on, "esc to interrupt" still on screen. Its own turn's end clears that line as it calls
  // notify: busy after a moment more, it's another thread's, dropped (its thread id isn't the chat's either)
  // ponytail: by the screen; codex's payload doesn't say which thread is the chat's
  const busy = () => {
    const s = sessions.get(p.tab)
    return !!s && !s.exited && BUSY.codex.test(`${s.title}\n${s.screenText(15)}`)
  }
  if (tab?.preset === 'codex' && p.state === 'done') {
    const r = rtOf(tab.id)
    if (kidEnd(tab, p.payload?.['thread-id'])) return // #2: a subagent's turn: never the chat's end nor its name (meters.ts)
    clearTimeout(r.later) // a newer end: the one waiting was another thread's (the chat's own comes last)
    // still busy, the chat's own turn ended meanwhile (its notify came and set it idle) or the tab started again: another thread's, dropped
    const s0 = sessions.get(p.tab)
    if (busy()) return void (r.later = setTimeout(() => (sessions.get(p.tab) !== s0 || busy() || r.status !== 'running' ? wsLog({ id: tab.workspace }, `${tab.name}: a codex thread ended (${p.payload?.['thread-id'] ?? '?'}), not the chat's turn`) : turn(p)), CODEX_LATER))
  }
  turn(p)
}

// claude's PreToolUse (state running): the tool.call event (extensions' on, after the fact) and the tool gates
// (widgetEvents.ts toolGate), whose answer goes back to the hook as claude's own JSON: a deny with its why, or the input
// an extension changed, asked of you (permissionDecision ask: Laki never grants a tool). None: nothing printed
function preTool(tab: Tab, pl: any) {
  if (pl?.hook_event_name !== 'PreToolUse' || typeof pl.tool_name !== 'string') return
  const input = pl.tool_input ?? {}
  const shown = JSON.stringify(input)
  widgetEvent('tool.call', { tool: pl.tool_name, input: shown.length > 16 << 10 ? { cut: true } : input }, tab.workspace, tab)
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  if (!ws) return
  return toolGate(ws, tab, pl.tool_name, input).then(
    d =>
      d && {
        hookSpecificOutput: d.deny
          ? { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: d.deny } : d.ask ? { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: d.ask, ...(d.input !== undefined && { updatedInput: d.input }) }
          : { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: `${d.by} changed its input (a Laki extension)`, updatedInput: d.input },
      },
    () => undefined,
  )
}

// a turn that ended on an API error: its one line for the Reader and Needs you, what Continue sends, and settings.continueOnError:
// once per turn, a minute later, unless it was answered, dismissed or something's queued
const failLine = (err: unknown, last: unknown) => (typeof err === 'string' && err ? err : err ? JSON.stringify(err) : String(last ?? '')).split('\n').find(l => l.trim())?.trim().slice(0, 200) || 'API error'
const CONTINUE_MS = Number(process.env.LAKI_CONTINUE_MS ?? 60_000)
function continueLater(tab: Tab, r: Runtime) {
  if (!state.settings?.continueOnError || r.autoContinued || tab.flow) return // a workflow's: its engine decides
  r.autoContinued = true
  const said = r.failed!
  setTimeout(() => sayContinue(tab, said), CONTINUE_MS).unref()
}
// said once more to a turn that failed so (said), unless it was answered, dismissed or something's queued; offline.ts' too (R373)
export function sayContinue(tab: Tab, said: string) {
  const r = rtOf(tab.id)
  // S11: nor over what you're typing there (a draft, keys in the last minute): its Enter would send your half line
  if (r.failed !== said || r.status !== 'idle' || (tab.queue?.length && tab.heldWhy !== 'failed') || !state.tabs.includes(tab) || tab.draft || Date.now() - (keysAt.get(tab.id) ?? 0) < 60000) return false
  r.contSent = true
  try {
    send({ target: tab.id, text: 'continue' })
    return wsLog({ id: tab.workspace }, `continued after: ${said}`), true
  } catch (e) {
    return (r.contSent = false), log(`continue ${tab.id}: ${(e as Error).message}`), false
  }
}
export function failDismiss(p: { tab?: unknown; from?: unknown }) {
  const r = rtOf(findTab(String(p.tab ?? '')).id)
  r.failed = r.unresumed = undefined
  if (r.loop && !agentTab(p.from)) (r.loop = undefined), (r.loopLet = true) // Let it work (yours: an agent can't hide its own): no mark again this turn
  changed()
}
// an agent failing the same command (shared/loop.ts, claude's Bash: its PostToolUseFailure; no other agent's hooks say a
// call failed): its mark once per spell (till that command works, Let it work, or the turn ends), the count kept up;
// told once (settings.notifyOn.loop, the app's notification; the phone as phoneLong, held at the Mac)
const loopEnd = (r: Runtime) => void (r.loopSeen = r.loop = r.loopLet = undefined)
function loopCount(tab: Tab, r: Runtime, pl: { hook_event_name?: unknown; tool_input?: { command?: unknown }; error?: unknown }) {
  if (!state.tabs.includes(tab) || r.status === 'idle') return
  const command = String(pl.tool_input?.command ?? '')
  const ok = pl.hook_event_name === 'PostToolUse'
  const hit = loopFeed((r.loopSeen ??= loopNew()), { tool: 'Bash', command, ok, error: typeof pl.error === 'string' ? pl.error : '' })
  if (ok && r.loop?.cmd === loopCmd(command).slice(0, 500)) return void ((r.loop = undefined), changed()) // it works now
  if (!hit || r.loopLet) return
  if (r.loop) return void ((r.loop = { ...r.loop, cmd: hit.cmd.slice(0, 500), n: hit.n }), changed())
  r.loop = { cmd: hit.cmd.slice(0, 500), n: hit.n, since: Date.now() }
  const ws = state.workspaces.find(w => w.id === tab.workspace)
  const who = `${ws?.name || tab.workspace} · ${tab.name}`
  const said = `Ran ${hit.cmd.slice(0, 120)} ${hit.n} times with the same error`
  wsLog({ id: tab.workspace }, `${tab.name} loops: ${hit.cmd.slice(0, 200)} failed ${hit.n} times with the same error`)
  // M31: after the view that says it loops (changed's 30 ms): a window still has a bot's workspace muted till then
  setTimeout(() => broadcast({ ev: 'loop', tab: tab.id, ws: tab.workspace, text: `${who} ${said.replace(/^R/, 'r')}` }), 60)
  // the phone's: the command is off the screen, so it's the push's question (titles only drops it), secrets' shapes masked
  if (state.settings?.notifyOn?.loop !== false) phoneLong(tab, `${who} loops`, 'loop', redact(said))
  changed()
}
// a turn's state, from a hook or from the screen (sweepRunning). at: when the hook started (hook.ts); one older than the
// newest hook taken (hookAt: a PreToolUse or PostToolUse run in the background, come after the turn's Stop or the next
// ask) changes no state, only what it says of the plan and links
const ASYNC_SKEW = 500 // ponytail: a busy Mac's node start; an answer within it (rare) waits for the tool's next hook
export function turn(p: { tab: string; state: string; payload?: any; at?: number; said?: string /* A43: sweepRunning's: an answer read off its screen */ }) {
  const tab = state.tabs.find(t => t.id === p.tab)
  if (!tab) return
  const r = rtOf(tab.id)
  const pl = p.payload ?? {}
  const was = r.status
  const at = typeof p.at === 'number' && Number.isFinite(p.at) ? p.at : undefined
  // a tool's async hook started with the ask's sync one (ExitPlanMode's PreToolUse, then its PermissionRequest or
  // Notification): its node can start a little after the ask's, so one within ASYNC_SKEW of the ask now waiting is from
  // before it too, never its answer (a tool run after you answer comes later)
  const skew = r.status === 'waiting' && p.state === 'running' && /^(Pre|Post)ToolUse$/.test(String(pl.hook_event_name)) ? ASYNC_SKEW : 0
  const late = at !== undefined && at < (r.hookAt ?? 0) + skew && (r.hookAt ?? 0) - at < 30_000 // ponytail: 30 s, so a clock set back doesn't hold its hooks for longer
  const now = at ?? Date.now() // the turn's working time (turnTook): by when each hook started
  if (at !== undefined && !late) r.hookAt = at
  if (p.state !== 'start') used(tab) // its agent worked or asked: restoreAll brings it back at once
  if (tab.snoozed && !late && (p.state === 'running' || (p.state === 'waiting' && was !== 'waiting'))) delete tab.snoozed // Needs you's ✕ or Snooze: back as it asks something new or works again
  const wsOf = !late && ((p.state === 'running' && was !== 'running') || (p.state === 'waiting' && was !== 'waiting')) ? state.workspaces.find(w => w.id === tab.workspace) : undefined
  if (wsOf?.waitingOn) delete wsOf.waitingOn // Waiting on…: over as its agent starts a turn or asks something new
  if (state.settings?.devMode) queueMicrotask(() => r.status !== was && wsLog({ id: tab.workspace }, `${tab.name}: ${was} → ${r.status}${p.state !== r.status ? ` (${p.state})` : ''}${tab.queue?.length ? `, ${tab.queue.length} queued` : ''}`))
  // claude's Stop while subagents it started in the background still work: paused, not done (they report back as a new turn, then its real
  // Stop). Its ● and the done notice wait for that; sweepRunning leaves it running meanwhile. ponytail: agents only (subagent, workflow); a
  // background shell or monitor may run for good, and a teammate is "running" as long as its team lives, idle or not (bgAgents). #2: codex's too, while its subagents work (kidsAtWork)
  if (p.state === 'idle' && pl.hook_event_name === 'Stop' && !late && teamHold(tab, p)) return changed() // its team at work (team.ts)
  if ((p.state === 'idle' && pl.hook_event_name === 'Stop' && bgAgents(pl.background_tasks)) || (p.state === 'done' && tab.preset === 'codex' && kidsAtWork(tab))) {
    r.status = 'running'
    r.bg ??= Date.now()
    return changed()
  }
  if (!late) {
    if (p.state !== 'start') r.bg = r.team = r.teamStop = undefined
    r.compacting = undefined // any hook after PreCompact's (claude's SessionStart, source compact, as it's done)
    if (p.state !== 'waiting') r.perm = r.held = r.permCmd = r.permCut = undefined // answered (its tool runs), refused or over
  }
  if (tab.preset === 'pi' && typeof pl.context_window === 'number' && pl.context_window > 0) piCtx.set(tab.id, pl.context_window) // Laki's extension's: its model's window
  switch (p.state) {
    case 'compacting':
      if (r.status !== 'waiting') r.status = 'running'
      r.compacting = Date.now()
      break
    case 'start':
      if (pl.session_id && pl.session_id !== tab.resumeId) {
        tab.resumeId = pl.session_id
        save()
      }
      return changed()
    case 'running':
      if (!late) {
        if (was !== 'running') r.stretchAt = now // #3: a new stretch (stuck's key)
        r.status = 'running'
        if (r.nudged) r.nudgeTaken = true // nudge.ts: it works again
        r.limit = r.escAt = r.suggest = r.failed = r.stuck = r.retryFrom = r.wentOn = undefined
        r.turnFrom ??= now
        if (was === 'waiting') setTimeout(() => joinTurn(tab.id), 300) // R165: an ask answered: yours that waited on it, once its menu is gone
        if (r.waitFrom !== undefined) (r.waited = (r.waited ?? 0) + Math.max(0, now - r.waitFrom)), (r.waitFrom = undefined) // an ask answered
      }
      if (pl.hook_event_name === 'UserPromptSubmit' && !nudgeTaken(r, pl.prompt)) { // Laki's nudge (nudge.ts): the same turn goes on
        if (!late) (r.turnFrom = now), (r.waited = r.waitFrom = undefined), (r.firstAsk = typeof pl.prompt === 'string' ? pl.prompt.slice(0, 4000) : undefined), (r.askedFiles = askedFiles(tab, pl)) // a turn of its own (an Esc ended the last with no hook)
        const goesOn = !!r.contSent
        if (r.contSent) r.contSent = false // the continue it was sent: still that turn's one
        else r.autoContinued = false
        titleFrom(tab, pl.prompt) // claude's
        if (typeof pl.prompt === 'string') r.asked = pl.prompt.slice(0, 4000)
        goalHeld.delete(tab.id) // A1: a prompt of yours: a turn of its own
        goalSeen(tab)
        checkHooks.prompt?.(tab, pl.prompt) // A1b
        if (Date.now() - (keysAt.get(tab.id) ?? 0) < 5000 && !typedBy.has(tab.id) && !tab.flow) promptKeep(pl.prompt, tab.workspace) // typed there by you just now
        if (pl.hook_event_name === 'UserPromptSubmit')
          for (const f of turnStarts)
            try {
              f(tab, { prompt: typeof pl.prompt === 'string' ? pl.prompt : undefined, goesOn })
            } catch (e) {
              log(`turn ${tab.id}: ${(e as Error).message}`)
            }
        if (r.plan) r.plan.stale = true // the list it had is an earlier turn's until it writes one
        loopEnd(r)
        r.planAsk = r.boxed = undefined
      }
      // its own to-do list (shared/todos.ts) and a plan it asks you to approve (ExitPlanMode's); a subagent's are its
      // own (ponytail: by agent_id, which newer claudes give)
      if (pl.tool_name && !pl.agent_id) {
        const post = pl.hook_event_name === 'PostToolUse'
        const next = planFrom(r.plan, { tool: pl.tool_name, input: pl.tool_input, result: pl.tool_response, post })
        if (next) r.plan = next.items.length ? next : undefined
        if (pl.tool_name === 'ExitPlanMode') r.planAsk = post ? undefined : String(pl.tool_input?.plan ?? '').slice(0, 20000) || undefined
      }
      if (pl.hook_event_name === 'PreToolUse' && !pl.agent_id) (r.inTool = now), state.settings?.sayTools === 'on' && typeof pl.tool_name === 'string' && ((r.tool = pl.tool_name.slice(0, 80)), changed()) // C41
      if ((pl.hook_event_name === 'PostToolUse' || pl.hook_event_name === 'PostToolUseFailure') && !pl.agent_id) delete r.inTool, capToolEnd(tab), toolResult(tab, pl) // over its cap: stopped as the call ends; C20: extensions' tool.result
      if (pl.hook_event_name === 'PostToolUse') {
        const got = publishedBy(pl)
        if (got) (r.published ??= []).push(got)
      }
      if ((pl.hook_event_name === 'PostToolUseFailure' || pl.hook_event_name === 'PostToolUse') && sandboxed(tab)) r.boxed = sandboxStop(pl) ?? r.boxed
      // the same command failing (shared/loop.ts): counted once the hook has its answer, never in its way
      if (!late && !pl.agent_id && pl.tool_name === 'Bash' && pl.is_interrupt !== true && (pl.hook_event_name === 'PostToolUse' || pl.hook_event_name === 'PostToolUseFailure')) setImmediate(() => loopCount(tab, r, pl))
      break
    case 'waiting': {
      // claude's PermissionRequest comes as its menu is shown, before its Notification (if any: that one comes later,
      // when you haven't answered): the ask is told once, with what it wants
      const again = r.status === 'waiting' && !!r.perm && pl.hook_event_name === 'Notification'
      if (pl.hook_event_name === 'PermissionRequest') {
        const w = state.workspaces.find(w => w.id === tab.workspace)
        const root = w && !w.host && typeof pl.cwd === 'string' ? (x => (x && x !== w.path && (pl.cwd === x || (pl.cwd as string).startsWith(`${x}/`)) ? x : w.path))((() => { try { return realpathSync(w.path) } catch { return '' } })()) : w?.path // the hook's cwd is a real path (/private/var/…): the root in its form, or its own folder reads as outside
        const prior = priorOf(pl, w)
        r.perm = permOf(pl, root, homedir(), prior)
        const secrets = r.perm ? permSecrets(pl.tool_input, prior) : []
        if (secrets.length) r.perm!.secrets = secrets // X1: said over its choices; no rule, Allow safe or spoken yes takes it
        const cmd = pl.tool_name === 'Bash' && typeof pl.tool_input?.command === 'string' ? (pl.tool_input.command as string) : undefined
        r.permCmd = cmd?.slice(0, 2000)
        r.permCut = cmd !== undefined && cmd.length > 2000
        r.held = mcpHeld(tab, pl) ?? alwaysAskOf(projectOfTab(tab)?.alwaysAsk, r.perm ?? {}) // F15: never a rule's, its card says why; C16: an MCP ask rule's too
        if (r.held && r.perm) log(`always-ask ${tab.workspace} ${tab.name}: ${r.perm.tool} ${redact(r.perm.what)} touches ${r.held}: asked`)
        if (sandboxed(tab)) r.boxed = sandboxStop(pl) // S66: this ask's, or none: a card never keeps an older ask's command for this one's Yes
      }
      r.status = 'waiting'
      r.limit = undefined
      r.turnFrom ??= now
      r.waitFrom ??= now
      if (again) break
      const text = pl.message ?? (r.perm ? `Claude needs your permission to use ${r.perm.tool}` : '')
      // F14: an ask a project rule allows is answered as your click would, told to no one; one it can't answer is told
      if (pl.hook_event_name === 'PermissionRequest' && r.perm && mcpDeny(tab, pl, r.perm, () => told(tab, r, text))) break // C16: deny wins: its no, no card
      const rule = pl.hook_event_name === 'PermissionRequest' && r.perm && !r.held ? allowRuleOf(rulesOf(tab), { status: 'waiting', ask: { options: [], at: 0, ...r.perm }, secret: r.secret, planAsk: r.planAsk }, false) : undefined
      if (rule && r.perm) {
        autoAllow(tab, rule, r.perm, () => told(tab, r, text))
        break
      }
      told(tab, r, text)
      break
    }
    case 'idle':
    case 'done': // codex notify: {"type":"agent-turn-complete","thread-id":…,"last-assistant-message":…}
    case 'failed': {
      // A1: a goal still at work: this end isn't the tab's (it goes on by itself): held, nothing told, until the goal stops
      if (p.state !== 'failed' && !r.goalEnd && (goalHold(tab, r, p) || nudgeHold(tab, r, p))) break // nudge.ts: open to-dos, the turn goes on
      const goalEnd = r.goalEnd
      r.goalEnd = undefined
      const took = r.turnFrom !== undefined ? now - r.turnFrom - (r.waited ?? 0) - (r.waitFrom !== undefined ? now - r.waitFrom : 0) : undefined
      r.turnFrom = r.waitFrom = r.waited = undefined
      r.status = 'idle'
      r.limit = undefined
      r.planAsk = undefined
      loopEnd(r)
      if (r.plan && planDone(r.plan)) r.plan = undefined // every step done: the list goes as the turn ends
      if (Array.isArray(pl['input-messages'])) titleFrom(tab, pl['input-messages'][0]) // codex's, at its first turn's end
      if (Array.isArray(pl['input-messages']) && typeof pl['input-messages'].at(-1) === 'string') r.asked = pl['input-messages'].at(-1).slice(0, 4000)
      const id = pl['thread-id']
      if (id && id !== tab.resumeId) {
        tab.resumeId = id
        save()
      }
      const last = pl.last_assistant_message ?? pl['last-assistant-message'] // claude's, codex's
      if (last) (r.lastAt = Date.now()), lastKeep(tab.id, (r.last = String(last))) // lastAt: its hook's own words, and when (A286)
      const err = pl.error_details ?? pl.error ?? '' // a message as it is: quoted, a limit notice isn't read
      if (p.state === 'failed' || tab.preset !== 'claude') checkLimit(tab, p.state === 'failed' ? `${last ?? ''}\n${typeof err === 'string' ? err : JSON.stringify(err)}` : '', Date.now() - now)
      // a model the installed claude is too old for (the API's claude_code_version_too_old): kept, said in words
      const refused = p.state === 'failed' && tab.preset === 'claude' ? modelRefused(tab.model || presetOf(tab)?.model?.trim(), `${last ?? ''}\n${typeof err === 'string' ? err : JSON.stringify(err)}`) : undefined
      if (refused) r.last = refused
      // A2: signed out (a failed turn's words; codex's with no answer, its screen's last lines too: its notify says no error; an
      // answer of its own may well talk of tokens and logins): the band, the message kept
      const said = `${last ?? ''}\n${typeof err === 'string' ? err : JSON.stringify(err)}`
      const out = !r.limit && !refused && (p.state === 'failed' || (tab.preset === 'claude' && said.length < 300) || (tab.preset === 'codex' && !last)) && turnSignedOut(tab, tab.preset === 'codex' ? `${said}\n${sessions.get(tab.id)?.screenText(6) ?? ''}` : said, p.state !== 'failed' && tab.preset === 'claude')
      // an API error's end (overloaded, a 500, the connection): not a limit, a refused model, signed out or your Esc
      r.failed = p.state === 'failed' && !r.limit && !refused && !out && !r.escAt ? failLine(err, last) : undefined
      const net = !!r.failed && netFailed(tab, `${r.failed}\n${said.slice(0, 2000)}`, r.failed) // R373
      const goesOn = net || (!!state.settings?.continueOnError && !r.autoContinued && !tab.flow) // continueLater's: Laki sends continue itself
      if (r.failed || (p.state !== 'failed' && !r.limit && !out)) failHold(tab, !!r.failed) // C46
      if (r.failed) net || continueLater(tab, r)
      else if (p.state !== 'failed' && !out) (r.autoContinued = false), netOk(tab.id) // a clean end: an agent with no prompt hook (opencode) has only this
      r.endAt = now
      if (r.limit) stuck(tab, 'limit', { reset: r.limit }) // #3: its lead told (a worker's)
      else if ((out && r.signedOut) || (r.failed && !goesOn)) stuck(tab, out ? 'signedout' : 'failed', { failed: r.failed }) // C50
      const checking = !r.limit && !out && p.state !== 'failed' && !!checkHooks.will?.(tab)
      const clean = !r.limit && !out && p.state !== 'failed' && !checking
      bgHold(tab, r, clean, () => riskTold(tab, clean, () => { // told now, or as its background work ends (settings.bgHold: bgHold.ts); X26: or once you keep it
        if (!viewed(tab.id)) r.done = true
        const ago = Date.now() - now > 5 * 60_000 ? `Ended at ${new Date(now).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}: ` : '' // R187: told late (kept while no daemon ran)
        const bell = !checking && ring(tab) // a check follows: its end rings it (verify.ts say)
        broadcast({ ev: 'turn', tab: tab.id, ws: tab.workspace, kind: r.limit ? 'limit' : out && r.signedOut ? 'signedout' : 'done', text: ago + (out && r.signedOut ? `Signed out: sign in to ${tab.preset === 'codex' ? 'Codex' : 'Claude Code'}, and your message goes` : out ? (r.last ?? '') : goalEnd && goalEnd !== 'cleared' ? `Goal ${GOAL_SAYS[goalEnd]}: ${goalOf(tab)?.text ?? ''}` : (r.last ?? '')), ...(p.state === 'failed' && !r.limit && !(out && r.signedOut) && { failed: r.escAt ? 'you' : r.failed && goesOn ? 'again' : 'error' }) /* C34: stopped by you, Laki goes on by itself, or over */, ...(checking && { checking }), ...(bell && { bell }) })
        if (!r.limit || bell) phone(tab, 'done', ago + (r.limit ? 'hit a usage limit' : out && r.signedOut ? 'is signed out' : out ? (r.last ?? '') : goalEnd && goalEnd !== 'cleared' ? `goal ${GOAL_SAYS[goalEnd]}` : (r.last ?? '')), bell)
      }), pl.background_tasks)
      if (!r.limit && !out && p.state !== 'failed' && took !== undefined) turnTook(tab, took / 1000) // a clean end's
      if (r.limit || out || p.state === 'failed') widgetEvent('turn.failed', { error: (typeof err === 'string' ? err : JSON.stringify(err)).slice(0, 4000) || undefined, limit: r.limit }, tab.workspace, tab)
      else riskTold(tab, true, () => widgetEvent('turn.done', { last: last ? String(last).slice(0, 4000) : undefined, seconds: r.runAt ? Math.round((now - r.runAt) / 1000) : undefined }, tab.workspace, tab))
      if (!r.limit && !out) setTimeout(() => deliver(tab.id), 800) // after the hook returns: the agent redraws its prompt (signed out: the queue waits for the sign-in)
      if (state.settings?.contextMeter !== false || state.settings?.costs !== false) setTimeout(() => meterRead(tab, true) && changed(), 1000) // its answer's usage, written by now (both off: none, as meterTick)
      for (const f of turnEnds)
        try {
          f(tab, { last: last ? String(last) : p.said, limit: r.limit, failed: (p.state === 'failed' || out) && !r.limit, ...(r.failed && goesOn && { again: CONTINUE_MS }), ...(out && r.signedOut && { signedOut: true as const }) }) // this turn's answer: r.last may be an earlier one's
        } catch (e) {
          log(`turn ${tab.id}: ${(e as Error).message}`)
        }
      prSoon(tab.workspace)
      void keepPublished(tab, r, last ? String(last) : undefined).catch(e => log(`links ${tab.id}: ${e.message}`))
      const w = state.workspaces.find(x => x.id === tab.workspace)
      if (last && w?.schedule && w.kind !== 'worktree') void prFromSaid(w) // a scheduled run's own folder session (a worktree's scan, finding none on its branch, does; the project's lasting local one would keep the first PR named)
      break
    }
    case 'interrupted':
      r.status = 'idle'
      r.turnFrom = r.waitFrom = r.waited = undefined
      loopEnd(r), followStopped(tab)
      break
  }
  changed()
}

// A1: a claude or codex tab's /goal at work keeps it running across its turns: a turn's end is held (no done, Done
// check, next step or notification) until the goal stops (reached, paused, out of budget…: its transcript says, looked
// at every 2 s), then that end is told as the goal's (Goal reached…). An end otherwise (Esc, a failure) lets it go
const goalHeld = new Map<string, Parameters<typeof turn>[0]>()
let goalTimer: NodeJS.Timeout | undefined
function goalHold(tab: Tab, r: Runtime, p: Parameters<typeof turn>[0]) {
  const id = p.payload?.['thread-id'] // codex's chat, at its first turn's end: its transcript's name
  if (typeof id === 'string' && id && id !== tab.resumeId) ((tab.resumeId = id), save())
  if (tab.goalRun || goalOf(tab)?.state !== 'working') return false // A1b: Laki's own goal holds nothing: it checks each end
  goalHeld.set(tab.id, p)
  if (capOver(tab.workspace)) r.runAt = r.turnFrom = Date.now(); r.status = 'running' // A354: over a cap, its next turn is one begun past it: stopped (cap.ts cuts), or a goal would spend on for good
  r.done = false
  goalTimer ??= setInterval(goalTick, Number(process.env.LAKI_GOAL_MS) || 2000)
  changed()
  return true
}
export function goalTick() {
  for (const [id, p] of goalHeld) {
    const tab = state.tabs.find(t => t.id === id)
    const r = rt.get(id)
    if (!tab || r?.status !== 'running') {
      goalHeld.delete(id) // closed, or ended otherwise (Esc, a failure)
      continue
    }
    const g = goalOf(tab)
    if (g?.state === 'working') continue
    goalHeld.delete(id)
    r.goalEnd = g?.state ?? 'cleared'
    turn(p)
  }
  if (!goalHeld.size && goalTimer) (clearInterval(goalTimer), (goalTimer = undefined))
}

// a Stop's background_tasks (claude's): any agent's still going. Not a teammate's (an agent team's): claude keeps its
// status "running" from its start to its shutdown, idle or working; team.ts holds the turn by TeammateIdle instead
const bgAgents = (tasks: unknown) =>
  Array.isArray(tasks) && tasks.some(t => /^(subagent|workflow)$/.test(t?.type) && !/^(completed?|done|failed|killed|stopped|cancell?ed|error)$/i.test(String(t?.status ?? '')))

// an agent's estimate of how far along its task is (laki progress, MCP's laki_progress, every 20-30 s while LAKI_PROGRESS
// is set), on its tab till its next prompt; F46: or its plan as steps, the tab's plan (pct: their done share if none)
export function progress(o: { tab?: string; pct?: number | string; note?: string; steps?: unknown }) { // pct: laki progress's word as typed (50%: 50)
  const tab = state.tabs.find(t => t.id === o.tab)
  if (!tab) throw new Error(o.tab ? `no tab ${o.tab}` : 'which tab? (run it in a Laki tab: $LAKI_TAB)')
  const plan = (p => (p && (rtOf(tab.id).plan = p), p))(stepsPlan(o.steps))
  const pct = typeof o.pct === 'number' ? o.pct : typeof o.pct === 'string' && o.pct.trim() ? Number(o.pct) : plan ? stepsPct(plan) : NaN // JSON's NaN is null
  if (!Number.isFinite(pct)) throw new Error('a percentage: 0 to 100')
  const note = typeof o.note === 'string' && o.note.trim() ? o.note.trim().replace(/\s+/g, ' ').slice(0, 120) : undefined
  const p = (rtOf(tab.id).progress = { pct: Math.min(100, Math.max(0, Math.round(pct))), ...(note && { note }) })
  wsLog({ id: tab.workspace }, `${tab.name}: ${p.pct}%${note ? ` · ${note}` : ''}`)
  changed()
  return { ok: true, ...p, ...(plan && { steps: plan.items.length }) }
}

turnEnds.add((tab, o) => void (o.limit || (delegated(tab) && !rtOf(tab.id).signedOut) || dndNote(tab, 'done', o.failed ? `stopped: ${o.last ?? ''}` : (o.last ?? ''))))
// input from a client's keyboard. Agents but claude don't say when a turn starts: Enter does.
// what xterm sends on its own, not a key: focus in/out and mouse reports (modes the agent left on)
const REPORTS = /^(?:\x1b\[[IO]|\x1b\[<\d+;\d+;\d+[Mm]|\x1b\[M[\s\S]{3})+$/

export function input(id: string, data: string, c?: Client) {
  if (asleep.has(id) && REPORTS.test(data)) return // a look's focus or a mouse over it isn't asking it to wake
  if (wake(id)) return void half.delete(id) // the key is dropped: it was asleep
  const s = sessions.get(id)
  if (!s) return
  if (c) s.follow(c)
  const tab = state.tabs.find(t => t.id === id)
  if (s.exited && tab && s.pty instanceof HostPty && s.pty.died && ptyDiedMod.comesBack(tab) && /[\r\n]/.test(data)) return queued.add(id), asleep.add(id), void wake(id) // R175: as a restart brings it back
  if (s.exited && tab && (againOnEnter(tab) || (tab.kind === 'shell' && state.workspaces.find(w => w.id === tab.workspace)?.host)) && /[\r\n]/.test(data)) {
    spawnTab(tab, { resume: true }) // Enter on an ended agent, dev server or script (or a host's shell) starts it again
    if (tracked(tab) && tab.queue?.length) rtOf(id).status = 'running' // what waits for it goes once it's up (sweepRunning)
    return
  }
  s.write(data)
  if (tab && tracked(tab) && data.includes('\r') && !prompted.has(s)) prompted.set(s, Date.now())
  if (tab && tracked(tab) && tab.preset !== 'claude' && data.includes('\r') && rtOf(id).status === 'idle') {
    // ponytail: Enter in an idle agent starts a turn (claude's hook says so itself); codex's notify ends it, the
    // others' quiet screen (sweepRunning)
    Object.assign(rtOf(id), { status: 'running', since: Date.now() })
    if (tab.preset !== 'codex' && tab.preset !== 'pi') s.turnMark() // A1: its turn's lines from here (reply.ts: agents whose chat Laki doesn't read)
    changed()
  }
  if (tab && tracked(tab) && (data === '\x1b' || data === '\x03')) interrupted(tab.id, s)
}

// Esc or ⌃C stops a turn, and no hook says so: idle once the screen shows it ended (shared/screens.ts escEnded:
// "Interrupted", "declined to answer" below any line that says it still works). 15 lines: claude's input box, status
// line and mode line come under it; and a waiting tab's menu must be gone
function interrupted(id: string, s: Session) {
  const r = rtOf(id)
  const at = (r.stopKey = Date.now())
  if (r.status !== 'running' && r.status !== 'waiting') return
  const agent = state.tabs.find(t => t.id === id)?.preset
  r.escAt = at
  for (const ms of [300, 1000, 2500, 6000, 12000]) // a loaded Mac draws it late
    setTimeout(() => {
      if (r.escAt !== at || (r.status !== 'running' && r.status !== 'waiting')) return // a new turn since
      if (!escEnded(s.screenText(15), agent) || (r.status === 'waiting' && s.ask())) return
      r.status = 'idle'
      r.escAt = r.perm = r.held = r.permCmd = r.permCut = undefined // the ask is over, as every hook but a wait says (turn)
      r.stopTold = at
      followStopped(state.tabs.find(t => t.id === id)), changed()
    }, ms).unref()
}

export function resize(id: string, cols: number, rows: number, c?: Client) {
  lastSize = { cols, rows }
  const s = sessions.get(id)
  if (c) s?.resizeFor(c, cols, rows)
  else s?.resize(cols, rows)
}

// ---------- turns that end without a hook, shells' commands, who calls

// the workspace's agent: its first live agent tab
export const agentOf = (ws: Workspace) => tabsOf(ws.id).find(t => tracked(t) && isLive(t))

// a turn that ended without a hook (an interrupt, a resumed chat's recap): running, no output for a
// while and no "esc to interrupt" on screen (claude and codex show it while they work) means idle. For an agent
// without hooks it's how every turn ends: done, as a hook would say (ponytail: a turn under 8s, likely Enter on a
// menu, ends without a notification)
const BG_MAX = 60 * 60_000, COMPACT_MAX = 5 * 60_000 // a pause on subagents past this: the screen's word again
const phaseAt = new WeakMap<Session, number>() // B15: lastOutput its phase was read at
const modeAt = new WeakMap<Session, number>() // lastOutput already checked for claudeMode once settled (>500 ms)
export function sweepRunning(now = Date.now()) {
  hookSpool() // R2: turn ends and asks laki hook kept while the daemon didn't answer
  for (const t of state.tabs) {
    const s = sessions.get(t.id)
    const r = rt.get(t.id)
    halfScan(t, s, now)
    if (t.queueMine || t.queueSoon) joinTurn(t.id) // R165: yours (and the soon ones) that waited, once they can go
    if (t.starred && r?.status !== 'waiting') (t.starred = undefined), save(), changed() // U67: a star lasts while it waits
    if (r && t.kind === 'agent') stopScan(t, r), stuckScan(t, now), bgHoldScan(t, r, now), wakeScan(t, now) // wakeOffer.ts: a turn left hanging by the Mac's sleep; bgHold.ts: a held done told; #3: a worker silent, retrying, or past its turn with a background task
    // ⇧⇥ in its terminal too; a menu over its footer says nothing, nor a screen without it (S9: the last one seen stays, marked)
    if (t.preset === 'claude' && s && !s.exited && r && r.status !== 'waiting' && modeAt.get(s) !== s.lastOutput) {
      if (now - s.lastOutput > 500) modeAt.set(s, s.lastOutput) // settled: headless xterm finished parsing
      const m = claudeMode(s.screenText(6))
      if (m ? r.mode !== m || r.modeUnknown : !r.modeUnknown) (m ? ((r.mode = m), (r.modeUnknown = undefined)) : (r.modeUnknown = true), changed())
    }
    // B15: what its turn does (thinks, or runs a tool), as its screen changes
    if (r && s && !s.exited && t.kind === 'agent' && (r.status === 'running' ? phaseAt.get(s) !== s.lastOutput : r.phase)) {
      phaseAt.set(s, s.lastOutput)
      const p = r.status === 'running' ? busyPhase(`${s.title}\n${s.screenText(15)}`, t.preset) : undefined
      if (p !== r.phase) (p ? (r.phase = p) : delete r.phase), changed()
    }
    const screen = tracked(t) && !HOOKED.has(t.preset!) && !r?.hooked // no hooks: the screen and title are all it says
    // unless it says over OSC 7501 (programSeen): working or asking is its word; idle, done or error with the tab still
    // running (a send it took no turn for: a /command) ends as a quiet screen does
    const native = screen && t.preset !== 'acp' && s ? rootOf(s)?.state : undefined
    if (native === 'working' || native === 'blocked') continue
    if (screen && !native && s && !s.exited && r?.status === 'idle' && !r.limit && !asleep.has(t.id) && now - s.lastOutput < QUIET && now - (r.idleAt ?? now) > 2000 && BUSY[t.preset!]?.test(`${s.title}\n${s.screenText(15)}`)) Object.assign(r, { status: 'running', since: now, done: false }), changed() // R59: at work again (a quiet spell taken for its end, or one it began itself)
    if ((screen || t.preset === 'cursor') && !native && s && !s.exited && r && r.status !== 'idle') { // cursor-agent's hooks say nothing of its approvals: its screen does
      const asks = t.preset === 'cursor' ? CURSOR_ASKS.test(s.screenText(40)) : ASKS.test(s.title) // 40: a long command's box above its menu
      if (asks && r.status === 'running') turn({ tab: t.id, state: 'waiting' })
      else if (!asks && r.status === 'waiting') turn({ tab: t.id, state: 'running' }) // answered
    }
    if (!s || s.exited || r?.status !== 'running' || !tracked(t) || t.preset === 'acp' || now - s.lastOutput < QUIET) continue // an ACP agent's turn ends with its prompt's answer
    if (r.team && teamSweep(t, now)) continue // its team at work, BG_MS at most (team.ts)
    if (r.bg && now - r.bg < BG_MAX && (t.preset !== 'codex' || kidsAtWork(t))) continue // its subagents work (turn): its next turn says when it's done (#2: codex's, while they're at work)
    if (r.compacting && now - r.compacting < COMPACT_MAX) continue // summing up a long chat may print nothing for a while
    // its report outranks what's left on screen; so does its Interrupted under an old working line (an Esc typed before its
    // turn began: that turn's first hook, after it, ended interrupted's looks). Only after an Esc, this turn's or up to 30 s
    // before it: the word is also in a draft, or codex's title, under a line that still works
    const stopped = !!r.stopKey && r.stopKey > Math.max(r.turnFrom ?? 0, r.since ?? 0) - 30_000 && escEnded(s.screenText(15), t.preset)
    if (!native && BUSY[t.preset!]?.test(`${s.title}\n${s.screenText(15)}`) && (!stopped || BUSY[t.preset!].test(s.title))) continue
    if (r.bg && t.preset === 'codex') { turn({ tab: t.id, state: 'done' }); continue } // #2: its subagents ended, no turn after them, its screen not busy: done now
    if (screen && now - (r.since ?? 0) > 2 * QUIET) {
      turn({ tab: t.id, state: 'idle', said: screenSaid(t.id, s) })
      continue
    }
    // an Esc its screen said nothing of, or one a late hook took escAt of (above): told once
    if (((r.status = 'idle'), r.escAt || (stopped && r.stopTold !== r.stopKey))) (r.escAt = undefined), (r.stopTold = r.stopKey), followStopped(t)
    changed()
    if (t.queue?.length) setTimeout(() => deliver(t.id), 800) // what waited for this turn's end (autoPR's too)
  }
}

// Hooks not heard: an agent whose hooks say as a turn starts (HEARS; codex's notify comes only as one ends), on this Mac,
// started DEAF_AFTER ago, given a prompt (a send, Enter, its start's) its screen answered, and not one hook since: the
// tab's view has hookless, the likely why (hookHealth.ts), until a hook comes (hook). Every 30 s (main.ts)
const HEARS = new Set(['claude', 'opencode', 'pi', 'cursor'])
const DEAF_AFTER = 2 * 60_000
export const prompted = new WeakMap<Session, number>() // a session's first prompt: a new start asks again
const deaf = new WeakMap<Session, HookWhy>()
const heardIn = new WeakSet<Session>() // sessions a hook came from: per start, not per tab (a restart under a moved app hears none)
const heard = new Map<string, number>() // each agent's last hook (Settings › Agents & profiles), this daemon's
const deafOf = (id: string) => (s => s && deaf.get(s))(sessions.get(id))
export function hookTick(now = Date.now()) {
  for (const t of state.tabs) {
    const s = sessions.get(t.id)
    if (!s) continue
    const ws = state.workspaces.find(w => w.id === t.workspace)
    const at = prompted.get(s)
    const is = !!ws && !ws.host && !heardIn.has(s) && !s.exited && tracked(t) && HEARS.has(t.preset!) && at !== undefined && s.lastOutput > at && now - s.born > DEAF_AFTER
    if (is === deaf.has(s)) continue
    if (is) deaf.set(s, hookWhy(t, ws!))
    else deaf.delete(s)
    changed()
  }
}
function hookWhy(t: Tab, ws: Workspace) {
  const pr = presetOf(t)
  const claude = t.preset === 'claude'
  // its config folder: its account's (Laki's CLAUDE_CONFIG_DIR), else one an env of yours sets
  const acct = claude ? state.settings?.accounts?.find(a => a.id === t.account)?.dir : undefined
  const own = claude && !acct ? ([["its profile's env", pr?.env], ["the project's env", projectConfig(ws).env], ["Settings' env", state.settings?.env], ["Laki's own environment (where it was started)", process.env]] as const).find(([, e]) => e?.CLAUDE_CONFIG_DIR) : undefined
  const cfg = acct ?? own?.[1]?.CLAUDE_CONFIG_DIR
  const files = claude ? [...wsHookFiles([...new Set([wsDir(ws), ws.path])]), ...(cfg ? [join(cfg, 'settings.json')] : []), join(homedir(), '.claude/settings.json'), '/Library/Application Support/ClaudeCode/managed-settings.json', '/etc/claude-code/managed-settings.json'] : []
  return hookCause({ agent: t.preset!, cwd: ws.path, files, args: pr?.args, env: own && { where: own[0], dir: own[1]!.CLAUDE_CONFIG_DIR! }, argv: hookArgv })
}
// Settings › Agents & profiles: each agent's last hook, its live tabs and how many of them aren't heard
// OSC 7501 (program.ts): the root's report against the status from hooks, counted per agent since the daemon started.
// An agent outside HOOKED that sent no hook from the tab (agy) is followed by it, as its screen is otherwise: working
// runs a turn, blocked waits (its ask still read off the screen), idle or done ends one, error fails it. Status only:
// never an answer
const natives = new Map<string, NativeSeen>()
// agy says blocked:kind=auth ("Sign in required") as every start begins, before it has read its saved sign-in, and may
// say nothing more once it has (a resumed chat after a restart: its prompt up, the tab held waiting with no menu). Only
// its login menu on screen makes that one an ask. ponytail: a menu drawn after the 2 s settle waits for its next report
function rootOf(s: Session) {
  const root = s.program.root()
  return root?.state === 'blocked' && root.kind === 'auth' && !s.ask() ? undefined : root
}
function programSeen(tab: Tab, s: Session) {
  const root = rootOf(s)
  if (!root || !tab.preset || !tracked(tab) || asleep.has(tab.id) || s.exited) return
  const n = natives.get(tab.preset) ?? { agree: 0, differ: 0 }
  natives.set(tab.preset, n)
  const r = rtOf(tab.id)
  const hook = r.status
  if (nativeAgrees(root.state, hook)) n.agree++
  else (n.differ++, (n.last = { at: Date.now(), native: root.state, hook, ...(root.app && { app: root.app }) }))
  if (HOOKED.has(tab.preset) || r.hooked || tab.preset === 'acp') return
  const st = root.state
  if (st === 'blocked' && hook !== 'waiting') turn({ tab: tab.id, state: 'waiting' })
  else if (st === 'working' && hook !== 'running') turn({ tab: tab.id, state: 'running' })
  else if ((st === 'idle' || st === 'done' || st === 'error') && (hook === 'running' || hook === 'waiting')) turn({ tab: tab.id, state: st === 'error' ? 'failed' : 'idle', ...(st === 'error' && { payload: { error: `${AGENT_NAMES[tab.preset as Agent] ?? tab.preset} said its turn failed` } }) })
}
// agy's chat id, from what it prints as it exits ("Resume with -c (or command below): agy --conversation=<id>"): the last one on screen
export const agyResume = (screen: string) => [...screen.matchAll(/\bagy --conversation=([A-Za-z0-9-]{6,64})\b/g)].at(-1)?.[1]
export const hooksSeen = () =>
  Object.fromEntries(AGENTS.map(a => [a, { ...(natives.has(a) && { native: natives.get(a) }), ...(heard.has(a) && { at: heard.get(a) }), tabs: state.tabs.filter(t => t.preset === a && tracked(t) && isLive(t)).length, deaf: state.tabs.filter(t => t.preset === a && deafOf(t.id)).length }]))

// a command line that runs an agent: its program (or a node/bun/deno/python script's) named as one, a path or not
// ponytail: by name; an agent under another name (an alias to a wrapper script) still spins
export const agentRuns = (args: string): Agent | undefined => {
  const [a = '', b = ''] = /(^|\/)cursor-agent(\/|\s|$)/.test(args) ? ['cursor'] : args.trim().split(/\s+/).map(x => (basename(x) === 'agy' ? 'gemini' : basename(x))) // agy: the gemini agent's; cursor-agent: its node under …/cursor-agent/versions/
  return isAgent(a) ? a : /^(node|bun|deno|python3?)$/.test(a) && isAgent(b) ? b : undefined
}

// a shell tab running a command (the terminal's foreground process group isn't the shell's own): running, its
// spinner, until the prompt is back. Every 2 s, one ps for all of them; not on a host (its PTY runs ssh).
// An agent typed there (claude, codex…) has no hooks: its status is read off its screen, as an agent tab's would be
// (a menu: waiting; what BUSY says it shows while it works: running; else idle, ● done if you weren't looking)
// ponytail: no notifications or turn timers for it; start the agent in its own tab for those
export const busyShells = new Map<string, string>() // the program in front, its name only
export const shellAgents = new Map<string, { agent: Agent; status: Status }>()
// who runs a laki command: the tab main.ts finds its process in (tabOfPeer), else what its $LAKI_WORKSPACE and
// $LAKI_TAB say (the CLI passes them): an agent when that tab is an agent's, or a shell tab running one (shellAgents: the
// view's runs); you typing in a shell tab, or outside Laki, aren't. Its workspace, else nothing
export const agentTab = (from?: unknown) => {
  const id = from && typeof from === 'object' && 'tab' in from && typeof from.tab === 'string' ? from.tab : '' // a call's from, as its request has it
  const t = id ? state.tabs.find(x => x.id === id) : undefined
  return t && (t.kind === 'agent' || shellAgents.has(t.id) || treeAgents.has(t.id) || typedBy.has(t.id)) ? t : undefined
}
// #14: a shell tab's agent by every process under it (under npx, a wrapper, in the background), looked at as a call from
// that tab needs it (main.ts' whoCalls), with no window too: the 2 s scan sees only the program in front, with a window.
// ponytail: a ps of every process per call from a shell tab; a tmux server's agent isn't under the tab
const treeAgents = new Map<string, Agent>()
export async function treeAgent(tab?: Tab) {
  const s = tab && sessions.get(tab.id)
  if (!tab || tab.kind !== 'shell' || !s || s.exited) return
  const { stdout } = await run('/bin/ps', ['-Ao', 'pid=,ppid=,args=']).catch(e => ({ stdout: String(e?.stdout ?? '') }))
  const kids = new Map<number, { pid: number; args: string }[]>()
  for (const [pid, rest] of psRows(stdout)) {
    const [, ppid, args = ''] = /^(\d+)\s*(.*)$/.exec(rest) ?? []
    const p = Number(ppid)
    ;(kids.get(p) ?? (kids.set(p, []), kids.get(p)!)).push({ pid, args })
  }
  let agent: Agent | undefined
  for (const q = [s.pty.pid], seen = new Set(q); q.length && !agent; )
    for (const k of kids.get(q.shift()!) ?? []) if (!seen.has(k.pid)) (seen.add(k.pid), q.push(k.pid), (agent ||= agentRuns(k.args)))
  if (agent) treeAgents.set(tab.id, agent)
  else treeAgents.delete(tab.id)
}
// #1: a terminal of its own workspace an agent typed into (main.ts' send and input) runs what it typed: a laki command
// there is the agent's until you type there yourself (keys with no escape: a terminal's answers to queries and focus or
// mouse reports start with one). S89: kept beside its keys in pty.json, as the pty host's terminal outlives this daemon
const typedBy = new Set<string>()
const typedKeep = (tab: string) => (k => k && !!k.agent !== typedBy.has(tab) && (typedBy.has(tab) ? (k.agent = true) : delete k.agent, ptySave()))(ptyKept[tab])
export const agentTyped = (tab: string) => (typedBy.add(tab), typedKeep(tab))
// keys: typed in the terminal (input), not a send: its prompt is the one claude's UserPromptSubmit records (promptKeep)
export const youTyped = (tab: string, data: string, keys = false, sent = true) => { // sent: a send's Enter with it
  if (keys ? /(?:^|[^\x1b])[\r\x03\x15]$/.test(data) : sent) ((keys && halfDone(tab)) || !keys) && !/[\x03\x15]$/.test(data) && sentAt.set(tab, Date.now()) // sent, or its box emptied (⌃C, ⌃U); ⌥⏎ (Esc, Enter) is a new line
  else if (!half.has(tab) && (!keys || rtOf(tab).status !== 'waiting' && (data.includes('\x1b') ? data.includes('\x1b[200~') : /[^\x00-\x1f\x7f]/.test(data)))) half.add(tab), !keys && keysAt.set(tab, Date.now()), changed() // not a key to its ask; a paste comes bracketed
  if (keys && (!data.includes('\x1b') || data.includes('\x1b[200~'))) keysAt.set(tab, Date.now()) // a paste is typing too
  if (!data.includes('\x1b')) typedBy.delete(tab) && typedKeep(tab)
}
const keysAt = new Map<string, number>() // when you last typed into a tab: its next prompt (claude's UserPromptSubmit) is yours
// words you typed there and haven't sent: what Laki typed now would join them, so it waits in the queue (R184: queue.ts
// deliver, send). Ones deleted a key at a time still count, till the next Enter, or while something waits, till its box is
// seen empty (halfScan). since: your last key there
const half = new Set<string>()
export const halfTyped = (tab: string) => (half.has(tab) ? keysAt.get(tab) || 1 : 0)
export function halfDone(tab: string) {
  if (!half.delete(tab)) return false
  if (state.tabs.find(t => t.id === tab)?.queue?.length) setTimeout(() => deliver(tab), 800) // ⏎ began a turn: it waits for its end
  changed()
  return true
}
// its box empty on the screen: the last line with its prompt mark has nothing after it, nor the next (a border at most);
// an agent's hint there is drawn dim (session.ts litText leaves it out)
export const boxEmpty = (screen: string) => (ls => (i => i >= 0 && /^\s*[│|]?\s*[>❯›]\s*[│|]?\s*$/.test(ls[i]) && /^[\s│|]*$|^\s*[╰└─━]/.test(ls[i + 1] ?? ''))(ls.findLastIndex(l => /^\s*[│|]?\s*[>❯›](\s|$)/.test(l))))(screen.split('\n'))
// an adopted terminal's box with words after its prompt mark: a line half typed before the restart (half is in memory only)
export function halfBack(id: string) {
  const line = sessions.get(id)?.litText(16).split('\n').findLast(l => /^\s*[│|]?\s*[>❯›](\s|$)/.test(l))
  if (!line || !/[\p{L}\p{N}]/u.test(line)) return false
  half.add(id), changed()
  return true
}
function halfScan(t: Tab, s: Session | undefined, now: number) {
  if (t.queue?.length && half.has(t.id) && s && !s.exited && now - (keysAt.get(t.id) ?? 0) > 1500 && boxEmpty(s.litText(16))) halfDone(t.id)
}
const sentAt = new Map<string, number>() // when your last message went, sent or typed there
export const sentSince = (tab: string, from: number) => (sentAt.get(tab) ?? 0) >= from

// your prompts, for the prompt boxes' history (↑ in an empty box, Settings › Keys' Prompt history): what you send through
// Laki (a send, a new workspace's or tab's, Laki AI's) and type into claude yourself; never an agent's or Laki's own
// (PR fixes, checks, workflows). <data>/prompts.json, newest last, the same words again (any spacing or case) moved to
// the end with where they went now, PROMPTS_MAX; a bare ack (ok, yes, так…) or two letters not kept (U18,
// shared/promptHistory.ts). at: its workspace's id, or where it went (a chat, a bot; its project from its workspace)
// ponytail: codex's typed in its terminal aren't caught (its notify comes as the turn ends)
export const PROMPTS_MAX = 500
let prompts: PromptRec[] | undefined
const promptsFile = () => join(dir, 'prompts.json')
const promptsSave = () => void keepFile(promptsFile(), 'Your prompt history', () => JSON.stringify(prompts)) // R192
const promptsHad = () => prompts ?? ((l, n) => ((prompts = l.map(x => (m => (m === x.text ? x : (n++, { ...x, text: m })))(maskPrompt(x.text)))), n && (log(`prompt history: secrets masked in ${n} old prompt${n === 1 ? '' : 's'}`), promptsSave()), prompts))((readJson(promptsFile()) as PromptRec[] | null) ?? [], 0) // S90: an older Laki's, once
export function promptKeep(text: unknown, at?: string | PromptCtx) {
  const t = typeof text === 'string' ? maskPrompt(typedOf(text).trim()) /* S90: before the cut: never half a secret left bare */.slice(0, 4000) : '' // what you typed, not the context Laki put after it
  if (!t || t.startsWith('/') || promptNoise(t)) return // a /command isn't a prompt to send again
  const o: PromptCtx = typeof at === 'string' ? { ws: at } : (at ?? {})
  const project = o.project ?? state.workspaces.find(w => w.id === o.ws)?.project
  promptsHad()
  prompts = promptAdd(prompts!, { text: t, at: Date.now(), ...Object.fromEntries(Object.entries({ ...o, project }).filter(([, v]) => typeof v === 'string' && v)) }, PROMPTS_MAX)
  promptsSave()
}
// newest first, each with where it went in words (where: its label, else its workspace's or project's name) and an
// older one's project from its workspace
export function promptList() {
  return [...promptsHad()].reverse().map(x => {
    const w = x.ws ? state.workspaces.find(y => y.id === x.ws) : undefined
    const project = x.project ?? w?.project
    return { ...x, ...(project && { project }), where: x.label ?? (w ? wsShown(w) : state.projects.find(p => p.id === project)?.name) }
  })
}
export const agentCaller = (from?: unknown) => agentTab(from)?.workspace
// a scheduled task's Start fresh tab or an agent's helper you typed in, messaged or answered (main.ts' input, send,
// answer): yours now, so no tidy closes or sleeps it (schedule.ts freshTidy, resources.ts helperTidy). An agent's message doesn't count
export function touched(ref: unknown, from?: unknown) {
  if (agentCaller(from) || typeof ref !== 'string') return
  const t = state.tabs.find(x => x.id === ref) ?? (() => { try { return resolveTarget(ref) } catch { return undefined } })()
  if ((t?.schedule || t?.parentTab || t?.helper) && !t.userTouched) (t.userTouched = true), save() // A18: a helper you touched (a bot's too, U20): never reaped
}
// a tab's agent in its sandbox (agentCmd's): the tab's switch, else its profile's; none with bypass permissions (its
// mode or its profile's flags)
export function sandboxed(tab: Tab) {
  const pr = presetOf(tab)
  const own = ownArgs(tab.preset, pr?.args)
  const perm = permInArgs(tab.preset, own) ? undefined : (tab.perm ?? pr?.perm)
  return !!SANDBOX[tab.preset as Agent] && !!(tab.sandbox ?? pr?.sandbox) && !sandboxOff(tab.preset, perm, own)
}
// a call from a sandboxed agent's tab (main.ts' boxNo)
export const boxedCaller = (from?: unknown) => (t => !!t && sandboxed(t))(agentTab(from))
// a tab whose agent asks something now (a permission prompt, a menu): what's typed there answers it
export const asking = (id: string) => rt.get(id)?.status === 'waiting' || shellAgents.get(id)?.status === 'waiting'
// that agent's name, for its events' from.agent: the tab's agent (claude…), else the one its shell runs
export const callerAgent = (from?: { ws?: unknown; tab?: unknown }) => (t => t && (t.preset ?? shellAgents.get(t.id)?.agent ?? treeAgents.get(t.id) ?? 'agent'))(agentTab(from))
// an agent an RPC says it is (MCP's, Laki AI's): it may add one, never take one off
export const agentIn = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : undefined)
export const fromAgent = (agent?: string) => (agent ? { from: { agent } } : {}) // an event's from, an agent's
// #5: what a workflow's run causes (its workspace and tabs, a ship, an archive) says which run and one hop more than the
// event that started it: a workflow on that event never answers its own run (an on: workspace.archived run archiving
// its worktree), and a chain stops at HOPS_MAX. Never an RPC's (byCaller, main.ts' handlers name their fields)
export type Cause = { run?: string; hops?: number }
export const causeRun = (c: Cause) => (c.run ? { run: c.run } : {})
export const causeEv = (agent: string | undefined, c: Cause) => ({ ...fromAgent(agent), ...(c.hops && { hops: c.hops }) })
// A106: an agent typed in a shell tab, in front there right now (not as the last scan saw it): what's meant for it is
// typed only then, or its shell would run it
export async function shellAgentNow(t: Tab) {
  const pid = sessions.get(t.id)?.pty.pid
  const ps = (o: string, of: number) => run('ps', ['-o', o, '-p', String(of)]).then(r => r.stdout.trim(), () => '')
  const fg = pid ? Number(await ps('tpgid=', pid)) : 0
  return fg > 0 && fg !== pid && !!agentRuns(await ps('args=', fg))
}
let shellTicking: Promise<void> | undefined // a tick waits on ps and screens: the next one doesn't start meanwhile
// asked: for (R186: what a stop would end), a window there or not
export const shellTick = (asked = false) => (shellTicking ??= shellScan(asked).finally(() => (shellTicking = undefined)))
async function shellScan(asked: boolean) {
  if (!clients.size && !asked) return // no one sees the spinner (the next tick after one connects does)
  const live = state.tabs.flatMap(t => {
    const s = sessions.get(t.id)
    return t.kind === 'shell' && s && !s.exited && !state.workspaces.find(w => w.id === t.workspace)?.host ? [[t.id, s.pty.pid] as const] : []
  })
  const fg = new Map<number, number>()
  if (live.length) {
    const { stdout } = await run('ps', ['-o', 'pid=,tpgid=', '-p', live.map(([, pid]) => pid).join(',')]).catch(e => ({ stdout: String(e?.stdout ?? '') })) // ps exits 1 when one's gone
    for (const l of stdout.split('\n')) {
      const [pid, tpgid] = l.trim().split(/\s+/).map(Number)
      if (pid > 0) fg.set(pid, tpgid)
    }
  }
  let busy = live.filter(([, pid]) => (fg.get(pid) ?? 0) > 0 && fg.get(pid) !== pid)
  let names = new Map<number, string>() // R186: argv[0]'s, never an argument (a token)
  if (busy.length) {
    // an agent started in a shell (claude typed there) works on its own clock: no spinner for it
    const { stdout } = await run('ps', ['-o', 'pid=,args=', '-p', busy.map(([, pid]) => fg.get(pid)).join(',')]).catch(e => ({ stdout: String(e?.stdout ?? '') }))
    const cmd = psRows(stdout)
    names = new Map([...cmd].map(([pid, args]) => [pid, basename(args.trim().split(/\s+/)[0]).slice(0, 40)]))
    let moved = false
    const agents = new Set<string>()
    for (const [id, pid] of busy) {
      const agent = agentRuns(cmd.get(fg.get(pid)!) ?? '')
      const s = sessions.get(id)
      if (!agent || !s) continue
      agents.add(id)
      await s.flushed()
      const was = shellAgents.get(id)
      const status: Status = s.ask(true) ? 'waiting' : BUSY[agent].test(`${s.title}\n${s.screenText(15)}`) ? 'running' : 'idle'
      if (was?.status === status && was.agent === agent) continue
      if (status === 'idle' && was && was.status !== 'idle' && !viewed(id)) rtOf(id).done = true
      shellAgents.set(id, { agent, status })
      moved = true
    }
    for (const id of shellAgents.keys()) if (!agents.has(id)) (shellAgents.delete(id), (moved = true))
    busy = busy.filter(([id]) => !agents.has(id))
    if (moved) changed()
  } else if (shellAgents.size) (shellAgents.clear(), changed())
  const now = new Map(busy.map(([id, pid]) => [id, names.get(fg.get(pid)!) ?? '']))
  shellsBusy(now, (id, from) => (s => !s || s.marks || s.altAt >= from || shellAgents.has(id))(sessions.get(id)))
  if (now.size === busyShells.size && [...now].every(([id, name]) => busyShells.get(id) === name)) return
  busyShells.clear()
  for (const [id, name] of now) busyShells.set(id, name)
  changed()
}

// ---------- accounts (accounts.ts): a tab moved to another, a sign-in

// Restart on another account: the tab's chat again on that account (the chats are shared: accounts.ts SHARED). A
// turn at work stops (the app asks first)
export function tabAccount(p: { tab: string; account: string }, own = false) { // own: you picked it (Auto fallback's: not)
  const t = findTab(p.tab)
  if (!isAccountAgent(t.preset)) throw new Error(`${t.name} isn't claude or codex: no accounts`)
  if (findWs(t.workspace).host) throw new Error(`${t.name} runs on an SSH host: its sign-in is that machine's`)
  if (!accountIds(t.preset).includes(p.account)) throw new Error(`no ${t.preset} account ${p.account}`)
  t.account = p.account
  if (own) t.accountOwn = true
  save()
  spawnTab(t, { resume: true })
  changed()
  return t
}

// C29: the default account changed: the open chats on the one before (shared accountStays) go on on the new one. An
// idle one restarts now, one at work as its turn ends (accountLate), one asking you is left and named; one not running
// starts there next time. U131: one with work in the background (behind) is left too, and named with it. ponytail: those
// at work kept in memory only: a daemon restart forgets them
const moving = new Map<string, { agent: AccountAgent; was: string }>()
export async function accountMove(p: { agent: string; was: string }) {
  const { agent, was } = p
  if (!isAccountAgent(agent)) throw new Error('accounts are for claude or codex')
  const to = accountUsed(agent)
  const o: { now: number; later: number; left: string[]; busy?: { name: string; what: string }[] } = { now: 0, later: 0, left: [] }
  if (to === was) return o
  const stays = accountStays({ tabs: state.tabs, workspaces: state.workspaces, presets: presets() }, agent, String(was))
  const work = await behind(stays)
  for (const t of stays) {
    const status = rtOf(t.id).status
    if (status === 'waiting') o.left.push(t.name)
    else if (status === 'running') moving.set(t.id, { agent, was }), o.later++
    else if (work(t)) (o.busy ??= []).push({ name: t.name, what: work(t)! })
    else accountGo(t, to), o.now++
  }
  save(), changed()
  return o
}
function accountGo(t: Tab, to: string) {
  t.account = to
  const s = sessions.get(t.id)
  if (s && !s.exited) spawnTab(t, { resume: true })
}
// a tick later: what else hears a turn's end reads the session it ended in; one at work again by then (a queued message): as that ends
turnEnds.add(tab => {
  const m = moving.get(tab.id)
  if (m)
    setTimeout(async () => {
      const what = (await behind([tab]))(tab)
      const [t] = accountStays({ tabs: state.tabs.filter(t => t.id === tab.id), workspaces: state.workspaces, presets: presets() }, m.agent, m.was)
      const to = accountUsed(m.agent)
      if (t && to !== m.was && rtOf(t.id).status === 'running') return
      moving.delete(tab.id)
      if (t && what) return void wsLog({ id: t.workspace }, `${t.name}: left on the account before: ${what}`)
      if (t && to !== m.was && rtOf(t.id).status !== 'waiting') accountGo(t, to), save(), changed()
    }, 500)
})

// Sign in: a new terminal running the agent's login in the account's folder (its own: the agent's), as you'd type it
export async function accountLogin(p: { id: string; agent: string }) {
  const agent = p.agent
  if (!isAccountAgent(agent) || !accountIds(agent).includes(p.id)) throw new Error(`no ${agent} account ${p.id}`)
  const ws = await quickNew({ kind: 'shells' })
  ws.name = `sign in: ${accounts().find(a => a.id === p.id)?.name ?? 'Default'}`
  save()
  changed()
  const t = tabsOf(ws.id)[0]
  const s = t && sessions.get(t.id)
  if (s) whenPrompt(s, () => typeInto(s, loginCmd(p.id, agent), true))
  return ws
}

// ---------- the agent browser, timers, the first-run checks, dev server, ship

// the agent browser and the sidebar's timers (browse.ts), as other modules import them from here
export { BROWSE_OPS, browse, type BrowseIn, browseDone, browserFlowSave, browserImport, TIMER_ACTS, timer } from './browse.ts'

// each agent that's on: found on PATH, and signed in where there's a cheap way to tell (doctor's, health.ts')
export const agentsFound = () =>
  Promise.all(AGENTS.filter(id => agentOn(state.settings, id)).map(async id => {
    const found = onPath(agentBin(id))
    const s = found ? await signedIn(id) : undefined
    return { id, found, ...(s !== undefined && { signedIn: s }) }
  }))
// the first-run screen's checks
export async function doctor(): Promise<Doctor> {
  const said = onPath('gh') ? (ghCount(['auth', 'status']), await run('gh', ['auth', 'status'], { timeout: 8000 }).then(r => `${r.stdout}${r.stderr}`, () => null)) : undefined
  const gh = said === undefined ? 'missing' : said === null ? 'out' : 'in'
  // its token's codespace scope (cloud workspaces'): optional, said where it's missing
  const agents = await Promise.all(
    (await agentsFound()).map(async a => {
      const version = a.found ? await run(agentBin(a.id), ['--version'], { timeout: 5000, env: { ...process.env, ...state.settings?.env } }).then(r => /\d+\.\d+\.\d+[\w.+-]*/.exec(r.stdout)?.[0], () => undefined) : undefined
      return { ...a, ...(newerThanTested(a.id, version) && { version, untested: TESTED[a.id] }) } // newer than Laki was checked with: an info line
    }),
  )
  const loose = (await Promise.all(state.projects.map(async p => ({ project: p.name, loose: (await gitTidyMod.loose?.(p)) ?? 0 })))).filter(x => x.loose > 0) // B8: over gitTidy.ts' LOOSE_MANY; count-objects only (no du)
  const bare = state.projects.filter(p => !p.host && !p.kind && !p.archived && bareSet(p.path)).map(p => p.name) // R5
  const saves = saveSaid()
  const missed = beforeMissed(), views = viewCost()
  return { ...(saves && { saves }), ...(views && { views }), ...(missed && { missed }), logs: summarizeLog(logTail(join(dir, 'daemon.log'), 1e5), Date.now()), ...(bare.length && { bare }), ...(loose.length && { loose }), ...(keysLeft().length && { keysLeft: keysLeft() }), git: onPath('git'), gh, ...(gh === 'in' && { ghCodespace: /Token scopes:.*\bcodespace\b/.test(String(said)) }), cloudflared: onPath('cloudflared'), idb: onPath('idb'), agents, path: pathFrom, hooks: await hooksRun(), hookFiles: hookFilesOk(), secrets: { on: !!state.settings?.hideSecrets, held: envSplit(plainEnv(), envAllowOf('claude', presetNamed('claude')?.envAllow)).held.length }, ...(STARTER_DROPPED.length && { starterEnv: STARTER_DROPPED }), backup: { tm: !!state.settings?.tmExclude, spotlight: !!state.settings?.spotlightExclude, ...(spotWhy.size && { skipped: [...spotWhy.values()] }) } }
}
// R6: what a bug report needs, as text (laki doctor --bundle, Copy diagnostics): versions, the doctor, each agent's
// version, counts, the Labs on, the logs' last lines; redacted (diagRedact)
export async function diagnostics(): Promise<string> {
  const [d, versions] = await Promise.all([doctor(), Promise.all(AGENTS.map(id => (onPath(agentBin(id)) ? run(agentBin(id), ['--version'], { timeout: 5000, env: { ...process.env, ...state.settings?.env } }).then(r => /\d+\.\d+[\w.+-]*/.exec(r.stdout)?.[0] ?? '?', () => '?') : Promise.resolve('not found')).then(v => `${id} ${v}`)))])
  const s = state.settings ?? {}
  const labs = LABS.filter(k => (s as Record<string, unknown>)[k] !== false)
  const live = state.workspaces.filter(w => !w.archived)
  const text = [
    `Laki ${VERSION}${BUILT ? `, built ${BUILT}` : ' (from source)'}, API ${API}`,
    `${process.platform} ${release()} ${process.arch}; node ${process.versions.node}${process.versions.electron ? `, Electron ${process.versions.electron}` : ''}`,
    `${state.projects.filter(p => !p.archived).length} projects, ${live.length} workspaces (${state.workspaces.length - live.length} archived), ${state.tabs.length} tabs (${sessions.size} running)`,
    `Labs on: ${labs.join(', ') || 'none'} (the Labs switch ${s.labs ? 'on' : 'off'})`,
    `Keys and secret values: ${keysWhere()}`,
    `Shared MCP servers: ${mcpShareWhere()}`,
    ...(trouble ? [`${trouble.n} uncaught error${trouble.n === 1 ? '' : 's'} since the daemon started, the last: ${trouble.last}`] : []),
    '',
    '## Agents',
    ...versions,
    '',
    '## Doctor',
    doctorText(doctorRows(d)),
    ...['', "## daemon.log's last 24 hours (its 5 most repeated, ● at 100 or more)", logSummaryText(d.logs ?? [])],
    '',
    '## Pty host',
    await ptyState(),
    ...(['daemon.log', 'app.log'] as const).flatMap(f => ['', `## ${f} (the last 200 lines)`, logTail(join(dir, f), 200)]),
  ].join('\n')
  return `${diagRedact(text)}\n`
}
// R9: the pty host as the diagnostics say it: the setting, running or why not, its pid, protocol and the terminals it keeps
async function ptyState() {
  const on = !!state.settings?.ptyHost
  if (!ptyOn()) return `${on ? 'on' : 'off'}; not running${ptyWhy() ? `: ${ptyWhy()}` : ''}`
  const kept = await ptyList().then(l => l.filter(p => p.exit === undefined).length, () => '?')
  return `${on ? 'on' : 'off'}; running, pid ${ptyPid()}, protocol ${ptyVersion()} (this Laki's ${PTY_PROTO}), ${kept} terminals kept${ptyWhy() ? `; ${ptyWhy()}` : ''}`
}
// a file's last n lines (of its last 512 KB: a log rotates at 10 MB)
// R6: the diagnostics redacted (shared/secrets.ts diagRedact), your home folder as ~ (its real path too)
const homes = () => [...new Set([homedir(), (() => { try { return realpathSync(homedir()) } catch { return homedir() } })()])]
export const diagRedact = (t: string) => redactDiag(t, homes())
// R6: the daemon's uncaught errors (main.ts' process handlers): counted, the last one's first line, in the view's trouble
let trouble: View['trouble']
// ponytail: a view pushed only if the error before was 5 s ago or more: one thrown by changed()'s own view() would otherwise
// schedule another changed() that throws again, for ever (the count shows with the next change anyway)
export function troubled(e: unknown) {
  try {
    const quiet = !!trouble && Date.now() - trouble.at < 5000
    trouble = { n: (trouble?.n ?? 0) + 1, last: diagRedact(firstLine(e instanceof Error ? (e.stack ?? e.message) : e)), at: Date.now() }
    if (!quiet) changed()
  } catch {}
}

// U4: whether a found agent is signed in, by where it keeps its sign-in being there (never read): claude's credentials
// file or Keychain item (security without -w: the item's attributes, not its secret), codex's auth.json, or the API key
// in the environment. undefined: no cheap way to tell (grok, opencode; agy's sign-in, Antigravity's: where it keeps it isn't said)
async function signedIn(id: Agent): Promise<boolean | undefined> {
  const env: NodeJS.ProcessEnv = { ...process.env, ...state.settings?.env } // as its tabs get it
  if (id === 'claude') return !!(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN || env.CLAUDE_CODE_USE_BEDROCK || env.CLAUDE_CODE_USE_VERTEX) || existsSync(join(env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude'), '.credentials.json')) || (process.platform === 'darwin' && (await run('security', ['find-generic-password', '-s', 'Claude Code-credentials'], { timeout: 3000 }).then(() => true, () => false)))
  if (id === 'codex') return !!env.OPENAI_API_KEY || existsSync(join(env.CODEX_HOME || join(homedir(), '.codex'), 'auth.json'))
  if (id === 'gemini') return env.GEMINI_API_KEY ? true : undefined
  return undefined
}

// doctor's hooks: Laki's hook command runs, as agents run it (hook ping: no RPC, exits at once)
export const hooksRun = () =>
  new Promise<{ ok: boolean; why?: string }>(done =>
    execFile(hookArgv[0], [...hookArgv.slice(1), 'hook', 'ping'], { env: { ...plainEnv(), ...Object.fromEntries(cliEnv.map(e => e.split('='))) }, timeout: 2000 }, e => done(e ? { ok: false, why: `Laki's hook command fails (${firstLine(e)}): restart Laki; if it stays, install the app again. ${hookCmd('ping')}` } : { ok: true })),
  )
// and the files that point agents at it (writeHooks, at the daemon's start) are there and read
export function hookFilesOk(): { ok: boolean; why?: string } {
  for (const f of Object.keys(hookFiles(localHooks)))
    try {
      const text = readFileSync(join(dir, f), 'utf8')
      if (f.endsWith('.json')) JSON.parse(text)
    } catch {
      return { ok: false, why: `${join(dir, f)} is missing or broken: Laki writes it as its daemon starts (restart Laki)` }
    }
  return { ok: true }
}

// the tab of that kind (a script's: of that script) goes, renamed or not, and a new one starts
export function replaceTab(wsRef: string, kind: Tab['kind'], cmd: string, env?: Record<string, string>, script?: RunScript, agent?: string, cause: Cause = {}) {
  const ws = findWs(wsRef)
  for (const t of tabsOf(ws.id).filter(t => t.kind === kind && t.script === script)) closeTab(t.id)
  const tab: Tab = { id: randomUUID().slice(0, 8), workspace: ws.id, name: script ?? kind, kind, cmd, ...(script && { script }) }
  state.tabs.push(tab)
  save()
  spawnTab(tab, { cmd, env })
  widgetEvent('tab.new', { kind, ...causeRun(cause) }, ws.id, tab, causeEv(agent, cause))
  return tab
}

// the run script (the dev server: the run tab), or a RUN_SCRIPTS one in a tab named as it; again: the one before goes
// setup: the setup script, in a worktree made without it (wsNew noSetup) or again
export function runDev(ref: string, script?: string, agent?: string) { // agent: an agent's laki run, or its run's
  const ws = findWs(ref)
  if (script !== undefined && script !== 'setup' && !RUN_SCRIPTS.includes(script as RunScript)) throw new Error(`no script "${script}": ${RUN_SCRIPTS.join(', ')}, setup`)
  if (script === 'setup' && (ws.kind !== 'worktree' || ws.forkHeld)) throw new Error(ws.forkHeld ? FORK_HELD : 'the setup script runs in worktrees')
  const k = (script ?? 'run') as 'run' | 'setup' | RunScript
  const cmd = projectConfig(ws)[k]
  const proj = state.projects.find(p => p.id === ws.project)
  if ((typeof cmd !== 'string' || !cmd.trim()) && proj && cfgWait(proj)) throw new Error(`${proj.name}'s .laki.json isn't trusted yet: Laki shows it, trust it there`)
  if (typeof cmd !== 'string' || !cmd.trim()) throw new Error(`no "${k}" command: set one in the project settings or .laki.json`)
  if (k === 'setup') {
    delete ws.noSetup // Run ▾'s Run the setup script goes
    changed()
    return runSetup(ws, cmd, agent) // its save
  }
  return script ? replaceTab(ws.id, 'script', cmd, undefined, script as RunScript, agent) : replaceTab(ws.id, 'dev', cmd, undefined, undefined, agent)
}

// gates (widgetEvents.ts widgetGates) before a ship, a merge or an archive: { held } when one says no. force does it anyway:
// yours only, an agent's is refused (agentCaller); by: who does it (an agent's tab says agent itself); agent: an agent's
// run's (workflow.ts' r.by), its events the agent's as an agent's tab's are
export type GateOpts = { force?: boolean; by?: GateBy; from?: { ws?: unknown; tab?: unknown }; agent?: string } & Cause
export async function gated(step: Gate, ws: Workspace, o: GateOpts) {
  const agent = !!agentCaller(o.from)
  if (o.force && agent) throw new Error(`only the user can ${step} it anyway: an agent never overrides a gate`)
  if (o.force) return wsLog(ws, `${step}: gates skipped, you said do it anyway`)
  const pr = prs.get(ws.id)
  const stat = stats.get(ws.id)
  const held = await widgetGates(step, ws, agent ? 'agent' : (o.by ?? 'you'), { pr: pr && { number: pr.number, url: pr.url, title: pr.title, state: pr.state, checks: pr.checks, review: pr.review }, stat: stat && { add: stat.add, del: stat.del, files: stat.files } })
  if (!held.length) return
  wsLog(ws, `${step}: held by ${held.map(h => `${h.name} (${h.why})`).join(', ')}`)
  return { held }
}

// by: 'ai', Laki AI looking (its tools, its chat's context): the app lights the tab (peek)
// all: the whole terminal, scrollback too (a tab's Copy contents)
export function screen(target: string, lines = 30, by?: string, all?: boolean) {
  const tab = resolveTarget(target)
  if (by === 'ai') peek(tab.workspace, tab.id)
  const s = sessions.get(tab.id)
  return s ? s.flushed().then(() => (all ? s.allText() : s.screenText(lines))) : ''
}
