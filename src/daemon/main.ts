// The terminal host: owns PTYs, state and scans; outlives the app. Reached over 127.0.0.1 only: POST /rpc (Authorization: Bearer <token>) and a WebSocket at /ws
// ({ auth: <token> } first, or Bearer). The token lives in <data>/daemon.json (0600); a browser page can't read it, and an Origin that isn't ours is refused anyway.
import './starterEnv.ts' // first: the starter's git and npm variables gone before any module reads process.env
import { earlyHost } from './ptyEarly.ts' // second: the pty host starting beside the daemon's other modules as they load
import { gateStop, toolGateFlag } from './widgetEvents.ts'
import { scrollbackSet } from './session.ts'
import { mcpRulesSet } from './mcpRules.ts'
import * as agentWaits from './agentWaits.ts'
import { execFileSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { chmodSync, closeSync, existsSync, fstatSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs'
import { createServer, type IncomingMessage } from 'node:http'
import { fileURLToPath } from 'node:url'
import type { Socket } from 'node:net'
import { basename, join } from 'node:path'
import { WebSocketServer } from 'ws'
import { chatImport, chatList } from './chats.ts'
import { chatCtx } from '../shared/promptHistory.ts'
import { aiAllow, aiEarlier, aiRewind, aiMerge, aiRelay, aiShip, aiBackends, aiBackendTest, aiHooks, aiResume, aiWake, tgRpcs, askExplain, promptBlame, speakSum, reviewSteps, shipDraftAi, promptQuestions, promptImprove, agentChat, aiAnswer, aiCredits, aiUsage, aiAsk, aiHelp, aiOpenApp, aiShot, aiChatRm, aiChats, aiContinue, aiEndpointKey, aiEndpointTest, aiForget, aiImage, aiKey, aiNew, aiOpen, aiPermission, aiQuestion, aiState, aiStop, aiTick, aiUnqueue, aiUnqueueBy, studioChatRm, studioChats } from './ai.ts'
import { voiceLiveChunk, voiceModels, voiceSpend, voiceSuggest, voiceText, voiceWords } from './voice.ts'
import { planChat, specPrompt } from '../shared/plans.ts'
import { allAsked, backAsked, rotateLog, writeAtomic } from '../shared/conn.ts'
import { envAllowOf, envSplit } from '../shared/env.ts'
import * as clientLogMod from './clientLog.ts'
import { HostPty, ptyClose, ptyEarly, ptyGone, ptyOn, ptySent } from './ptyHost.ts'
import { aiTotals, picked, API, restTill, agentWords, wsShown, isAgent, isHiddenEvent, masked, maskProject, maskSettings, onlyProjects, type Project, recorded, type Settings, type Tab, type View, type Workspace, unmasked } from '../shared/types.ts'
import { CAPS, oldName } from '../shared/caps.ts'
import { BUILD, BUILT_FROM, VERSION } from '../shared/version.ts'
import { meme } from './fun.ts'
import { itemsKnown, type Sent, viewDiff } from '../shared/viewPatch.ts'
import { conflictApply, conflictAsk, conflictRead, conflictReopen } from './conflicts.ts'
import { filesRescue, filesRetry, unsavedWire } from './unsavedFiles.ts'
import * as core from './core.ts'
import { folderMove, repairBare, repairWorktrees } from './folderMove.ts'
import { outFetch, outProxyOk } from './outProxy.ts'
import { unanswered, unansweredHeard, unansweredTick } from './unanswered.ts'
import * as agentCliMod from './agentCli.ts'
import * as uninstallMod from './uninstall.ts'
import * as screensMod from './screens.ts'
import * as backupMod from './dataBackup.ts'; import { backUndo, beforeCopies, beforeLate, beforeMissed, beforeUpdate } from './beforeUpdate.ts'; import * as workMod from './workBackup.ts'
import * as syncMod from './settingsSync.ts'
import * as gitTidyMod from './gitTidy.ts'
import * as buildMod from './buildOut.ts'
import * as baseSyncMod from './baseSync.ts'
import * as followupMod from './followup.ts'
import * as askStreak from './askStreak.ts'
import { signIn } from './signin.ts'
import { mcpAuthTick, mcpSignIn } from './mcpAuth.ts'
import { mcpRelay } from './mcpRelay.ts'
import { mcpShareEnvAgain, mcpShareHttp, mcpShareLogs, mcpShareRestart, mcpShareStats, mcpShareStop } from './mcpShare.ts'
import * as shipMod from './ship.ts'
import * as draftsMod from './drafts.ts'; import * as stashMod from './stash.ts'; import { raceFrom } from './raceBase.ts'; import { botsDailyNow } from './botsDaily.ts'
import * as leadMod from './lead.ts'
import * as archiveMod from './archive.ts'
import * as laterMod from './later.ts'
import { dir, inRig } from './dir.ts'
import { clockSet, now as clockNow } from '../shared/clock.ts'
import { CRASH_N, safeCrash, safeLeave, safeOn, safeStart, safeStop, stopGrace } from './safe.ts'
import * as scheduleMod from './schedule.ts'
import * as hostsMod from './hosts.ts'
import * as prMod from './pr.ts'
import { copiedKeys, copiedTick, copiedUpdate, envAct } from './copied.ts'
import * as filesMod from './files.ts'
import * as remoteMod from './remote.ts'
import * as e2e from './e2e.ts'
import { confirmCode } from '../shared/pins.ts'
import { activity, activityList } from './remoteLog.ts'
import { deviceName, remoteLine } from './remoteLine.ts'
import { lateAsksTo, lateHooks } from './lateAsks.ts'; import { artifactAllow, artifactHosts, artifactPage, imgPage, page, pinBad, pinsNow, PWA, pwaPage, webhookOk } from './pwaServe.ts'
import { agentDid, agentLogOf } from './agentLog.ts'
import { agentCalls, toolCount, toolDaysSave } from './toolDays.ts'
import { CONFIRM, confirmKnown, confirmOf, type ConfirmWhat, TICKET_MS } from '../shared/confirm.ts'
import * as resourcesMod from './resources.ts'
import * as artifactsMod from './artifacts.ts'
import * as artMarkMod from './artMark.ts'
import * as canvasMod from './canvas.ts'
import * as metersMod from './meters.ts'
import { screenReply } from './reply.ts'
import { hostScan, usageScan, usageScanStop } from './usageScan.ts'
import * as phoneMod from './phone.ts'; import { asksStop } from './phoneAsks.ts'; import { farAnswer, farEvent } from './chatFar.ts'
import * as tgMod from './telegram.ts'
import * as slackMod from './slack.ts'
import * as serversMod from './servers.ts'
import * as roomsMod from './botRooms.ts'
import { policy, policyTick } from './policy.ts'; import { health } from './health.ts'; import { looked, wsRecap } from './recap.ts'; import { fileCopy, fileMove, fileRm } from './fileMoves.ts'
import * as ticks from './ticks.ts'
import { hookAdd, hookExpose, hookKey, hookList, hookRm, hookSecret, hookStop, inboundStart } from './inbound.ts'
import * as briefsMod from './briefs.ts'
import * as desktopsMod from './desktops.ts'
import * as botsMod from './bots.ts'; import { planHooks, planLook } from './botHold.ts'; import { botRestore, botTrashList } from './botTrash.ts'
import * as botWork from './botWork.ts'; import { giveUpCard } from './botGiveUp.ts'
import { botSpendBy, botTurn, botTurns } from './botTurns.ts'
import { reviewAgentNotes, reviewNote, reviewNoteHide } from './reviewNotes.ts'; import * as threadMod from './threadDrafts.ts'
import { askNow, askWait, clientAsked, clientAskNo } from './askWaits.ts'
import { inbox, mailList, mailPut, shared } from './mailbox.ts'; import { prRead } from './prRead.ts'; import { glanceList, glanceMark, glancePut, glanceRemove } from './glance.ts'
import { botAgentAnswer } from './botAnswer.ts'
import * as botKit from './botKit.ts'
import * as vaultMod from './botVault.ts'; import { leftoverApi } from './leftovers.ts'
// a bot's own tools' methods: call() gives them the bot whose chat calls
const BOT_OWN = new Set(['botKeep', 'botPlan', 'botRemember', 'botAllow', 'botWake', 'botTasks', 'botFocus', 'botSuggest', 'botWorkspaces', 'botMessage', 'botRoutine', 'botNew', 'botFiles', 'botRead', 'botWrite', 'botArtifact', 'botShell', 'botVault', 'botVaultAsk', 'botHttp', 'botAgentAnswer'])
import { devCapture } from './devCapture.ts'
import { ownWork } from './toolStop.ts'; import { ghAccounts } from './ghAccount.ts'; import { botAskNow } from './botPhone.ts'
import * as shellsMod from './shells.ts'
import { ticketTick } from './tickets.ts'
import { agentCommands, refreshSkills, skillAudit, skills, skillsDid, skillSet } from './skill.ts'
import { bgGet, bgSet } from './background.ts'
import { boxAccountState, boxTokenSaved, claudeToken, tokenSavedAt, tokensEnding } from './claudeSignIn.ts'
import { ctxSaid } from '../shared/ctxWindow.ts'; import { batteryTick } from './battery.ts'; import { leadAccount, accountAdd, accountRm, accountSet, accountViews, agentModels, quotaNames, quotaSourceRm, quotaSourceSet, quotaToken, usageReset, usageWho } from './accounts.ts'
import { quotaUsage, usage, withForecast } from './usage.ts'
import { chatWithApps, mcpAppCall, mcpPage } from './mcpApps.ts'
import { planCopy, planEdit, planFile, planFilePath, planFileRm, planGet, planList, planNew, planPage, planPromote, planRm, planSave, planUndo, planUpload, planWrite } from './plans.ts'
import { noteFile, noteGet, noteList, noteNew, noteRestore, noteRm, noteSave, noteTrashTidy, noteUpload, todoListGet, todoListSave } from './notes.ts'
import { historyFind } from './history.ts'
import { proveTidy, testProve } from './prove.ts'; import { baseTidy } from './baseRun.ts'
import { checkAgain, checkOne, checkStop, checkTidy, council, goalClear, goalSet, opinionLast, proofShot, runSecondOpinion } from './verify.ts'
import { contextExcise } from './excise.ts'
import { reviewDiff, reviewMark, longStop, longTurnTick, restoreHeldTurns, riskKeep, sideAsk, sideNew, sideState, tabHandover, turnDiff, turnFork, turnList, turnRewind, turnTold, turnsAdopt, turnsDrop, turnsKept, turnsTidy, turnUndo } from './turns.ts' // turnStarts, turnEnds: each turn's changes, the next prompt
import { alertAnswer, alertShow, alertsLoad, alertsSeen, noticesTo, popupAnswer, popupShow } from './alerts.ts'
import { popupFile, showAgain, showsRecent } from './showWhat.ts'
import { phoneSend } from './phoneFile.ts'
import { guardAdd, guardRm } from './tempGuards.ts'
import { handoff, limitGoOn, limitPair } from './handoff.ts'; import { tryStronger } from './stronger.ts'
import * as reviewsMod from './reviewsFor.ts'; import { issueClaim } from './issueTaken.ts'; import { landApi, landWire } from './landWatch.ts'; import { SILENT_TICK, silentTick, silentWire } from './botSilent.ts'
import { stuckHooks } from './stuck.ts'
import { prArtifacts } from './prArtifacts.ts'
import { contextParts } from './contextParts.ts'
import { cutOffGo } from './cutOff.ts'; import { wakeDismiss, wakeMark } from './wakeOffer.ts'
import { browserLend, lendTick, lendTurnEnd } from './browse.ts'
import { sendWith, turnBack, turnBackStart, turnBackTick } from './turnModel.ts'
import { capTick, dayHooks, dayMore, stopGo, wsCapRaise, monthHooks } from './cap.ts'; import { escBy, stopBy } from './stopWhy.ts'
import { suggest, suggestAnswer } from './suggest.ts'
import { flakeClear, flakeSuggestNow } from './flaky.ts'
import { kcWarm, keychainOn, keySweep, setWrapper, wrapping } from './keychain.ts'
import { envNames, envPreWrap, envStash } from './envKeys.ts'
import { elicitAnswer } from './elicit.ts'
import { projectSkills, wsTools } from './wsTools.ts'
import { gatedBrowse, gateLog } from './browserGate.ts'
import { type Follower, followNew, followsOff } from './botFollow.ts'
import { wakeOn, wakeTick } from './wakeOn.ts'; import { napTick } from './flowSleep.ts'; import { gitLock, gitUnlock } from './worktreeOps.ts'; import { artifactBack, artifactRm } from './artRm.ts'; import { freshDrop } from './viewFacts.ts'
import { scriptLogs } from './scriptLogs.ts'
import { keptNames, secretsBack, secretAsk, secretForget, secretGive, secretKeep, secretsTidy } from './secrets.ts'
import { runPart, fixtureApi, flowAnswer, flowEvent, flowTrace, flowTest, flowForget, flowGet, flowHistory, flowList, flowPause, flowRestore, flowResume, flowRevert, flowRm, flowSave, flowStart, flowStop, flowHold, flowFirst, flowStopAll, flowSlept, flowPreAnswer, flowTick, flowTrash, flowTrashTidy, flowTrust, flowTrustDiff, flowWaitEnd, flowExport, flowImport, flowImportSave, flowStep, flowBreak, flowVarSet } from './workflow.ts'
import { eventsWait, factsTick, widgetFace, scanWidgets, stopAgents, widgetInstall, widgetUpdate, widgetExport, widgetRemix, widgetRestore, widgetTrash, widgetTrashTidy, widgetSlug, widgetUndo, widgetAction, widgetEvent, widgetGrantRm, widgetPush, widgetStreamStop, widgetAsks, widgetPermission, widgetToolAnswer, answered, widgetToolCall, widgetTools, widgetCheck, widgetDev, widgetFileSave, widgetFiles, widgetMock, widgetNew, widgetFromTerm, widgetPage, widgetReload, widgetRender, widgetContext, widgetRm, widgetRun, widgetRuns, widgetAnnotations, widgetStore, widgetTerm, termStop, widgetSet, widgetsStop, widgetTick, widgetWhat, widgetWrite, writerOf, widgetFull, widgetLogs, widgetLog, widgetLogClear, widgetEmit, widgetEvents } from './widgets.ts'
import { memoryCompact, memoryCompactLog, memoryTick } from './memory.ts'
import { device, sim, simSweep } from './device.ts'
import { cmdAsk, exposeAsk, fromTab, type Params, presetAsk, renameAsk, rmAsk, windowAsk, wsRmAsk } from './agentAsks.ts'
import { devOf, devOrigins, devSocks, failsOf, FAILS_MAX, farSocks, idleLock, lock, lockedSay, lockOk, offer, OLD_PAGE, pushSub, refusedWs, saltKeep, saltOf, saltsBusy, SEALED_AGE, sealedFailed, sockDevice, UNLOCK, unlocked } from './wsGuard.ts'
import { agentContext, skillCompare, agentContextOpen, mcpCheck, mcpConfirm, mcpImport } from './sees.ts'
import { backupToday, SAVE_MS, saveWrites } from './stateSave.ts'
import { stackFold, stackMove, stackNew, wsRestack, wsSplitApply } from './stack.ts'
import { tabBoxOnce, tabUnboxed } from './sandboxAsk.ts'
import { warmTick, warmTyped } from './warmCompact.ts'
import { localModels, localPull, localUnload, MODEL_NAME } from './localModels.ts'
import { hideTick, wsHide, wsShow } from './wsHide.ts'
import { toolPic } from './showFile.ts'
import { fromAgent } from '../shared/fence.ts'
import { wsFlowDraft } from './flowDraft.ts'
import { voiceLocalFind, voiceWarmStop } from './voiceLocal.ts'
import { omniSearch } from './omni.ts'
import { tabKeysTidy } from './wrapBox.ts'
import { trashKeep, untrash, wsTrashList, wsTrashRestore, wsTrashRm, wsTrashTidy } from './wsTrash.ts'
import { branchTidy } from './branchTidy.ts'
import { AGENT_NO, AGENT_OK, AGENT_OWN, ANSWER_NO, ANSWER_OK, CALLER, CLIENT_READ, CLIENT_SCOPE, CLIENT_WS, clientMethod, FROM, OPEN, READS, REMOTE_NO, REMOTE_OK, SLACK_OK, TELEGRAM_OK } from './gates.ts'
import * as clientsMod from './clients.ts'
import * as clientBots from './clientBots.ts'; import { makingDo, makingSaid } from './makingWs.ts'; import { outboxTick } from './outbox.ts'
import * as botBatch from './botBatch.ts'; import { cmdEnded, cmdPart, waits as cmdWaits } from './joinShell.ts'; import { plainTick } from './shellWaits.ts'; import { syncedAdd, syncedProjects } from './syncedFolder.ts'; import { swapAsk } from './askOver.ts'; import { heldMaskDeep } from './heldValues.ts'; import { endHooks } from './scriptEnd.ts'
import { typedAsk, typedOn } from './botTyped.ts'
import { runAsked, runPort } from './portBusy.ts'
import { botToolTest } from './botTools.ts'
import { preShip } from './preShip.ts'
import * as consultMod from './consult.ts'
import * as botRoute from './botRoute.ts'
import { agentNo, agentSend, ANSWER_SAYS, bangNo, BOUND_PICKS, hiddenNo, notAgent, ownWs, remoteNo, stringOnly, takesFrom, turnsSeen, typed, wsRef, yours } from './rpcGates.ts'
clockSet(inRig()) // a test's daemon: LAKI_NOW, its clock (shared/clock.ts), before any tick reads it
// settingsSet and projectSet in the order they came: one waiting on its secrets' wrap (envPreWrap, the app's window: 3 s
// at most) holds the next, so an older save never lands over a newer one (Settings sends them all)
let setTurn: Promise<unknown> = Promise.resolve()
const inTurn = <T>(f: () => Promise<T>) => {
  const r = setTurn.then(f)
  setTurn = r.catch(() => {})
  return r
}
// S26: a change with secrets in it: checked whole first (patch throws: nothing stored), its secrets stored, then kept. One
// refused after all (the policy changed meanwhile): the store put back to what the state has, not at some later save
async function withSecrets<T>(patch: () => Parameters<typeof envPreWrap>[0], keep: () => T): Promise<T> {
  const p = patch()
  try {
    await envPreWrap(p)
    return keep()
  } catch (e) {
    try {
      envStash(core.state)
    } catch (x) {
      core.log(`secrets: the store not put back: ${(x as Error).message}`) // the change's own reason is what you see
    }
    throw e
  }
}

// a daemon a tab started (its laki CLI) is no tab's: what it runs (a widget's laki new, Laki AI's agents) comes from no workspace
delete process.env.LAKI_WORKSPACE
delete process.env.LAKI_TAB
delete process.env.LAKI_TAB_TOKEN_FILE // S13: Laki AI's codex's laki mcp's
delete process.env.LAKI_HOOK // nor its hooks' key: a laki hook from what the daemon starts would be that tab's
delete process.env.LAKI_HOOK_FILE
delete process.env.LAKI_TAB_TOKEN // S12: nor that tab's: what the daemon starts (Laki AI's laki mcp, the pty host) would call as its agent
delete process.env.LAKI_APP_TOKEN // S1: nor the app's (a test's CLI has it), whatever this daemon's starter had
delete process.env.LAKI_CLIENT_TOKEN // T1: nor a trusted client's (a CLI it ran started this daemon): never in an agent's or a shell's env
delete process.env.LAKI_CLIENT_TOKEN_FILE
const appPipe = process.env.LAKI_APP_PIPE === '3' // S1: the app (or the test rig) reads the app's token on fd 3
delete process.env.LAKI_APP_PIPE
mkdirSync(dir, { recursive: true, mode: 0o700 })
chmodSync(dir, 0o700) // state, queued messages and agents' answers live here

// ---------- single instance: a lock file with our pid. It's hard-linked from a file already holding the
// pid, so no one ever reads it empty and takes a starting daemon's lock for a stale one. A stale one (its pid dead, or
// another program's) is renamed aside, not removed: of starters that found it at once, one moves it and the others find
// it gone; one that moved a lock other than the one it judged (another starter's, made meanwhile) puts it back. Before
// that, a daemon whose daemon.json port still answers /rpc's ping is live whatever the lock's pid says (one reused, a
// pid from another namespace): refused. Replacing a stale lock is one starter at a time (lockDir: mkdir is atomic; one
// left by a starter that died is taken after LOCK_DIR_STALE), so a put-back never meets a third starter's lock
const lockPath = join(dir, 'daemon.lock')
const lockDir = `${lockPath}.d`
const LOCK_DIR_STALE = 10e3
// a live process running the daemon (node …/daemon/main.ts, Electron-as-node …/daemon.js, or `laki daemon`)
function isDaemon(pid: number) {
  try {
    return /daemon(\.js|\/main\.ts)|\sdaemon\s*$/m.test(execFileSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' }))
  } catch {
    return false
  }
}

// the lock as it is now: its pid and its file (inode) together, read through one descriptor; a link to nothing: no ino;
// none: gone
function lockNow(): { pid: number; ino?: number } | undefined {
  let fd: number | undefined
  try {
    fd = openSync(lockPath, 'r')
    return { ino: fstatSync(fd).ino, pid: Number(readFileSync(fd, 'utf8').trim()) || 0 }
  } catch {
    return lstatSync(lockPath, { throwIfNoEntry: false }) ? { pid: 0 } : undefined
  } finally {
    if (fd !== undefined) closeSync(fd)
  }
}
// daemon.json's port answers a ping with its token: a daemon runs there
async function answering(): Promise<boolean> {
  try {
    const { port, token } = JSON.parse(readFileSync(join(dir, 'daemon.json'), 'utf8')) as { port: number; token: string }
    const r = await fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method: 'ping', params: {} }), signal: AbortSignal.timeout(1500) })
    return (await r.json())?.result === 'pong'
  } catch {
    return false
  }
}
async function takeLock(): Promise<boolean> {
  const tmp = `${lockPath}.${process.pid}`
  const aside = `${lockPath}.stale.${process.pid}`
  writeFileSync(tmp, String(process.pid))
  try {
    for (let i = 0; i < 50; i++) {
      try {
        linkSync(tmp, lockPath)
        return true
      } catch {}
      const was = lockNow()
      if (!was) continue // gone meanwhile (another starter set it aside): try again
      if (was.pid && was.pid !== process.pid && isDaemon(was.pid)) return false
      if (await answering()) return false
      try {
        mkdirSync(lockDir) // one starter replaces it at a time
      } catch {
        if (Date.now() - (statSync(lockDir, { throwIfNoEntry: false })?.mtimeMs ?? Date.now()) > LOCK_DIR_STALE) rmSync(lockDir, { recursive: true, force: true }) // its starter died in there
        await new Promise(r => setTimeout(r, 50))
        continue // another starter is at it: try again, and read what it made
      }
      try {
        if (lockNow()?.ino !== was.ino) continue // changed meanwhile: judged again
        renameSync(lockPath, aside) // stale: dead, or its pid now belongs to another program
        if (was.ino !== undefined && statSync(aside, { throwIfNoEntry: false })?.ino !== was.ino)
          try {
            linkSync(aside, lockPath) // not the one judged stale: back
          } catch {}
        rmSync(aside, { force: true })
      } catch {
        // moved meanwhile: try again
      } finally {
        rmSync(lockDir, { recursive: true, force: true })
      }
    }
    return false
  } finally {
    rmSync(tmp, { force: true })
    rmSync(aside, { force: true })
  }
}
if (!(await takeLock())) {
  console.log('laki daemon already running')
  process.exit(0)
}
backupMod.resume(); backUndo(); beforeUpdate() // R254: a restore cut off; R257; R188: another version: the data as it was, before anything reads or writes it
safeStart() // safe mode after three young deaths in a row (safe.ts)
outFetch() // Settings' Outbound proxy: the daemon's fetch through it while one is set (outProxy.ts)

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a)

core.adoptLoginPath(!!process.env.LAKI_FROM_APP) // the app's: its login shell's PATH; any: the agents' aliases there
// the Keychain's values read together, not one sync spawn each as the state loads; the state only parsed here (readJson
// would set an unreadable one aside before core.load's own handling of it)
if (keychainOn()) await (st => kcWarm([...envNames(st), ...(Array.isArray(st?.settings?.inHooks) ? st.settings.inHooks.map((h: { name?: unknown }) => hookKey(String(h?.name))) : []), 'openrouter', 'endpoint', 'widget-secrets', 'telegram', ...vaultMod.vaultNames(st), ...quotaNames(st), ...keptNames(st)]))((() => { try { return JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')) } catch {} })()) // webhooks' secrets too; R2: bots' vaults, quota sources' tokens and kept secrets, never a sync spawn each later
core.load(); await core.foldersLook() /* R363 */; scrollbackSet(core.state.settings?.scrollback); keySweep() // key files still in plain text: into the Keychain now (keychain.ts), not at their first read
const BORN = inRig() ? structuredClone(core.state) : undefined // testReset's: the state this test daemon started with
alertsLoad(), core.copySaid() // the notices kept, and what waited as the last daemon went (alerts.ts); R117: a state.json gone or unreadable
policyTick() // a managed policy: before any tab starts again (spawnTab checks it), then every 5 minutes
core.writeHooks()
ptyEarly(earlyHost)
await core.ptyAdopt(); core.flyBack(); turnsAdopt(); restoreHeldTurns(); scheduleMod.runOutcomes(); core.hookSpool(); void botWork.procsAdopt() // R18: hooks kept while it was down, at once; R6: terminals that outlived the last daemon (settings.ptyHost), before the rest start again; R3: their turns' starts; T1: a scheduled run's end, from its tab's turns
tabKeysTidy(new Set(core.state.tabs.map(t => t.id))) // a closed tab's keys a crash left (wrapBox.ts)
await core.netProxyUp().catch((e: Error) => log(`wrapper sandbox's network proxy: ${e.message}`)) // its port and passwords: a kept terminal's go on
turnBackStart(), core.restoreAll(), secretsBack(), scheduleMod.runsBack() // R178: runs whose turn went with the last daemon
flowResume(), void phoneMod.asksBack().catch((e: Error) => log(`asks from before the restart: ${e.message}`)) // M47; workflow runs back at their blocks (safe mode: once you leave it, flowTick's)
scanWidgets()
try {
  refreshSkills()
  core.cliRefresh()
} catch (e) {
  log(`skills: ${(e as Error).message}`)
}

const token = randomBytes(32).toString('hex')
// S1: the app's own: the user's. Never on disk: the app that starts this daemon reads it on fd 3 (LAKI_APP_PIPE), an
// app that finds it running asks for it (appPair: its process checked), and its window gets it from main (conn IPC)
const appToken = randomBytes(32).toString('hex')
// Browsers always send Origin on a WebSocket; node clients (CLI, hooks, Electron main) send none.
// app://laki: the built app's pages (S9: main serves out/renderer on it; file:// pages are any file's on the disk).
// LAKI_DEV_ORIGIN: a dev renderer's, on this Mac only, for a dev run only (wsGuard.ts devOrigins)
const dev = devOrigins(process.env, fileURLToPath(import.meta.url), inRig())
if (dev.ignored) log('LAKI_DEV_ORIGIN ignored: not a dev run')
const origins = new Set(['app://laki', ...dev.origins])
// remote access (core.ts) adds its page's origin and its own token while it runs
const originOk = (o: string | undefined) => o === undefined || origins.has(o) || (!!o && o === remoteMod.remoteOrigin())
const { same } = remoteMod
// remote access's token only from its page: a client with no Origin (curl past Cloudflare's sign-in) needs ours
// ponytail: any program of the same user can read daemon.json's token: a Keychain item or a peer check if that matters
// M5: remote access's Origin takes its token only: ours with it would skip the caller check (whoCalls) as a phone's page
const tokenOk = (t: string | null | undefined, o: string | undefined) => !!t && (!!o && o === remoteMod.remoteOrigin() ? remoteMod.accessOk(t) : same(t, token) || same(t, appToken))
const isApp = (t: string | null | undefined, o: string | undefined) => !!t && !(!!o && o === remoteMod.remoteOrigin()) && same(t, appToken)
// the Host a request names: this daemon's own address, or remote access's while it runs. A page on another site whose
// name was pointed at 127.0.0.1 (DNS rebinding) names its own: turned away on every route
let port = 0
// D5: the address the tunnel says a remote request came from (CF-Connecting-IP, Tailscale's login), for the log and the
// Mac's notice only: shown, never decided on (the sealed-call counter's is farWho's)
const ipOf = (req: IncomingMessage) => {
  const h = (k: string) => String(req.headers[k] ?? '').split(',')[0].trim()
  return [h('cf-connecting-ip') || h('x-forwarded-for'), h('tailscale-user-login')].filter(Boolean).join(' ').replace(/[^\w.:@ -]/g, '').slice(0, 80)
}
// S14: the address a failed sealed call counts against (sealedFailed): X-Forwarded-For's last entry, the hop the proxy
// added (Cloudflare and Tailscale serve both append it: its first ones and CF-Connecting-IP behind Tailscale are the
// client's to pick), else CF-Connecting-IP, else the socket's
const farWho = (req: IncomingMessage) => (String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim() || String(req.headers['cf-connecting-ip'] ?? '').trim() || req.socket.remoteAddress || '?').slice(0, 80)
const hostOk = (h: string | undefined) => h === `127.0.0.1:${port}` || h === `localhost:${port}` || (!!h && h === (o => o && new URL(o).host)(remoteMod.remoteOrigin()))

// ---------- the API: same methods over HTTP and WebSocket

type Handler = (p: any, c?: core.Conn) => unknown
type In<F extends (p: never, ...a: never[]) => unknown> = NonNullable<Parameters<F>[0]> & { from?: unknown } // a handler's params as its function takes them, and what the daemon adds to every call (an agent's from)
// T14: satisfies, not a type: each method's own name, params and result stay its own (Api, shared/api.ts)
const api = {
  ping: (p: { caps?: unknown }) => (p.caps ? { pong: true, api: API, caps: CAPS, version: VERSION, build: BUILD, from: BUILT_FROM } : 'pong'), // plain: 'pong', as every CLI's alive() wants; version: A9's laki --version
  state: async (p: { byClient?: string; pick?: readonly (keyof View)[] /* F276: only these keys, cut last of all (call) */; shells?: true /* R186: the programs in front looked at now */; from?: unknown } | undefined, c) => (await (p?.shells && core.shellTick(true)), (v => (c && own.get(c)?.() ? v : masked(v)))((v => (p?.byClient && clientsMod.clientWho(p.byClient)?.projects ? onlyProjects(v, clientsMod.clientWho(p.byClient)!.projects!) : v))(core.agentCaller(p?.from) || p?.byClient ? recorded(core.view()) : core.view()))), // T1: a trusted client's too, kept to its projects // S7: an agent's, in Recording mode: no private workspace (whoCalls asks who only then); S3: its secrets only to your own window (own)
  projectAdd: async (p: { path: string; ask?: unknown /* R381 */; desktop?: string; from?: unknown }) => syncedAdd(p, () => desktopsMod.desktopPut(() => core.projectAdd(p.path, !core.agentCaller(p.from)), core.agentCaller(p.from) ? undefined : p.desktop)), // an agent's: never out of the archive; desktop: the window's current one (Desktops)
  projectClone: async (p: { url: string; into?: string; desktop?: string }) => desktopsMod.desktopPut(() => core.projectClone(p.url, p.into), p.desktop), // U7: yours only (FROM, AGENT_NO)
  projectNewIn: (p: { name?: string; into?: string }) => core.projectNewIn(p.name, p.into), projectNew: async (p: { name: string; into?: string; desktop?: string }) => desktopsMod.desktopPut(() => core.projectNew(p.name, p.into), p.desktop), // #10: yours only, as projectClone
  briefList: (p: In<typeof briefsMod.briefList>) => briefsMod.briefList({ ws: p?.ws }), // Brief (Labs; briefs.ts)
  briefRead: (p: In<typeof briefsMod.briefRead>) => briefsMod.briefRead({ ws: p?.ws, id: p?.id }),
  briefSave: (p: In<typeof briefsMod.briefSave>) => briefsMod.briefSave({ ws: p?.ws, ...(p?.id !== undefined && { id: p.id }), title: p?.title, blocks: p?.blocks, markdown: p?.markdown, rev: p?.rev }),
  briefCheck: (p: In<typeof briefsMod.briefCheck>) => {
    const agent = core.agentCaller((p as Params).from)
    if (agent && ['script', 'args', 'check', 'block'].some(k => k in p)) throw new Error("an agent can't set or change what proves a spec's item: it's the user's") // A37
    return briefsMod.briefCheck({ ws: p?.ws || agent, id: p?.id, item: p?.item, done: p?.done, agent: !!agent })
  }, // laki spec done: an agent's in its own workspace (agentNo)
  briefCheckSet: (p: In<typeof briefsMod.briefCheckSet>) => briefsMod.briefCheckSet(p), // A37
  briefSent: (p: In<typeof briefsMod.briefSent>) => briefsMod.briefSent({ ws: p?.ws, id: p?.id, tab: p?.tab }),
  briefUpload: (p: In<typeof briefsMod.briefUpload>) => briefsMod.briefUpload({ ws: p?.ws, id: p?.id, name: p?.name, data: p?.data }),
  briefFile: (p: In<typeof briefsMod.briefFile>) => briefsMod.briefFile({ ws: p?.ws, id: p?.id, path: p?.path }),
  briefRm: (p: In<typeof briefsMod.briefRm>) => briefsMod.briefRm({ ws: p?.ws, id: p?.id }),
  devCapture: (p: { target?: unknown; state?: unknown; from?: unknown }) => devCapture(p), // laki dev capture: a screen fixture (from source only; devCapture.ts)
  botAdd: (p: In<typeof botsMod.botAdd>) => botsMod.botAdd({ name: p?.name, about: p?.about, instructions: p?.instructions, group: p?.group, icon: p?.icon, color: p?.color, face: p?.face, projects: p?.projects, cap: p?.cap, backend: p?.backend, preset: p?.preset, model: p?.model, level: p?.level, prompts: p?.prompts }), // Bots (Labs; bots.ts)
  botSet: ({ from: _, ...p }: In<typeof botsMod.botSet>) => botsMod.botSet(p),
  botRm: (p: In<typeof botsMod.botRm>) => (b => (aiForget(botsMod.botChat(b.id)), b.threads?.forEach(x => aiForget(botsMod.botChat(b.id, x.id))), botsMod.botRm({ id: b.id })))(botsMod.findBot(p?.id)), botTrashList: () => botTrashList(), botRestore: ({ from: _, ...p }: In<typeof botRestore>) => botRestore(p), // its ask stopped, its chat forgotten, then its folder kept 30 days (A191)
  // an agent's (laki bot ask in its tab): its workspace's request, never the user's word (aiAsk's origin)
  botRouteMove: (p: In<typeof botRoute.botRouteMove>) => botRoute.botRouteMove(p), // A26: a routed message's Send elsewhere (the user's)
  botAsk: (p: { id?: string; text?: string; images?: string[]; queue?: boolean; from?: unknown; thread?: string; target?: string; byClient?: string; wait?: boolean }, c) =>
    (b => (ws => (at => (ws || p?.byClient || (botsMod.botHeard(b.id, at.chat), core.promptKeep(p?.text, { ...at, bot: b.id, label: b.name, project: b.projects?.[0] })), p?.byClient && clientBots.clientAsked(p.byClient, b.id), botsMod.askSoon(p?.wait === false, ok => aiAsk({ ...at, text: p?.text, images: p?.images, queue: (p?.queue || p?.wait === false) && !p?.byClient, ...(typeof p?.target === 'string' && { target: p.target }), ...(ws ? { origin: `the agent of workspace ${(w => (w ? wsShown(w) : ws))(core.state.workspaces.find(x => x.id === ws))}` } : p?.byClient && { origin: `${clientsMod.clientName(p.byClient)}'s request`, client: p.byClient }) }, aiRpcOf(c), undefined, ok))))(botsMod.botAskChat(b, p?.thread, ws)))(core.agentCaller(p?.from)))(botsMod.findBot(p?.id)), // its tools as yours (or the phone's), kept to its projects (call's botScope); X12: a trusted client's, never your word, its answer to its webhook
  botPlan: (p: Parameters<typeof botBatch.botPlan>[0]) => botBatch.botPlan(p), // W8: laki_bot_plan: a Map-Reduce batch, its card to run it
  botBatchStart: (p: Parameters<typeof botBatch.botBatchStart>[0]) => botBatch.botBatchStart(p), // the card's Run plan (the window's too)
  botBatchCancel: (p: Parameters<typeof botBatch.botBatchCancel>[0]) => botBatch.botBatchCancel(p),
  botBatchStep: (p: Parameters<typeof botBatch.botBatchStep>[0]) => botBatch.botBatchStep(p), // A19: its Batches row's profile, model, effort
  botBatchRead: (p: Parameters<typeof botBatch.botBatchRead>[0]) => botBatch.botBatchRead(p), botBatchRetry: (p: Parameters<typeof botBatch.botBatchRetry>[0]) => botBatch.botBatchRetry(p), // held: its failed steps again, or reduce: on with the rest
  botAnswer: (p: { id?: string; ask?: string; n?: number; thread?: string; byClient?: string }, c) => (b => aiAnswer({ id: String(p?.ask ?? ''), n: Number(p?.n), chat: botsMod.botAskChat(b, p?.thread).chat, ...(p?.byClient && (clientBots.clientAsked(p.byClient, b.id), { origin: `${clientsMod.clientName(p.byClient)}'s answer`, client: p.byClient })) }, aiRpcOf(c)))(botsMod.findBot(p?.id)), // X12: a client's answer to a bot's plain question (never a card); yours: aiAnswer's
  botKeepWaiting: (p: In<typeof botsMod.botKeepWaiting>) => botsMod.botKeepWaiting(p), // A134
  botShowNow: (p: In<typeof botsMod.botShowNow>) => botsMod.botShowNow(p), // R58: its updates now, over its open question
  botFollow: (p: In<typeof botsMod.botFollow>) => botsMod.botFollow({ id: String(p?.id ?? ''), ws: String(p?.ws ?? ''), on: p?.on === true }), botKeepWs: (p: In<typeof botsMod.botKeepWs>) => botsMod.botKeepWs({ id: String(p?.id ?? ''), ws: String(p?.ws ?? ''), note: p?.note }), botKeepOff: (p: In<typeof botsMod.botKeepOff>) => botsMod.botKeepOff({ ws: String(p?.ws ?? '') }), // the Work tab's Stop following, Follow again; W54: Give to bot…, Take back
  botRemember: (p: { text?: string; bot?: string }) => botsMod.botRemember(p), botAllow: (p: In<typeof aiAllow>) => aiAllow(p), // laki_bot_remember: a bot's chat's only (call() gives its bot); laki_bot_allow: Never ask, its own chat's, on only from the user's own message
  botThread: (p: In<typeof botsMod.botThread>) => botsMod.botThread(p), // F9: a side thread's new, rename, close, open (the window's)
  // a bot's own tools (botWork.ts: check-ins, tasks, its workspaces, another bot, routines, folders, artifacts, laki_bot_run; call() gives its bot), and the window's (a delete or move at the user's Yes, its Artifacts tab); its vault (botVault.ts)
  ...botWork.botWorkApi,
  botTurns: (p: In<typeof botTurns>) => botTurns(p), botTurn: (p: In<typeof botTurn>) => botTurn(p), // F45: a bot's turns as recorded (botTurns.ts), read only
  preShip: (p: In<typeof preShip>) => preShip(p), // X31: Ship's Quick check, on this Mac's own model
  botToolTest: (p: In<typeof botToolTest>) => botToolTest(p), // U36: Settings › Tools' Test
  botExport: (p: In<typeof botKit.botExport>) => botKit.botExport(p), // K1, K2, K8: botKit.ts
  botImport: (p: In<typeof botKit.botImport>) => botKit.botImport(p),
  botCopy: (p: In<typeof botKit.botCopy>) => botKit.botCopy(p),
  botSearch: (p: In<typeof botKit.botSearch>) => botKit.botSearch(p),
  botFileAdd: (p: In<typeof botKit.botFileAdd>) => botKit.botFileAdd(p), // L9, L10: botKit.ts
  botDisk: (p: In<typeof botKit.botDisk>) => botKit.botDisk(p),
  ...vaultMod.vaultApi, ...leftoverApi, ...reviewsMod.reviewsApi, ...landApi, ...fixtureApi, // fixtureApi: a workflow's fixtures (workflow.ts)
  keySweep: () => (left => (core.changed(), { left }))(keySweep()), // keySweep: Settings › Security's Try again
  botCost: (p: { id: string }) => botWork.botCostNow(p.id), botSpendBy: (p: { id: string }) => botSpendBy(p), // Settings › Limits: today's and this month's; A194: 7 days by why each turn ran
  aiMerge: (p: In<typeof aiMerge>) => aiMerge(p), // laki_pr_merge: Laki merges (the status bar's Merge), at the user's own word or one card
  aiShip: (p: In<typeof aiShip>) => aiShip(p), // laki_ship: Laki ships, the same way
  aiRelay: (p: In<typeof aiRelay>) => aiRelay(p), // laki_send's user: the user's own words, verbatim, into an agent's prompt; or a Send card
  botTell: (p: In<typeof botsMod.botTell>) => botsMod.botTell(p), // laki_tell_bot, laki bot tell: an agent's tab's own
  desktopAdd: (p: In<typeof desktopsMod.desktopAdd>) => desktopsMod.desktopAdd({ name: p?.name }), // Desktops (Labs; desktops.ts)
  desktopSet: (p: In<typeof desktopsMod.desktopSet>) => desktopsMod.desktopSet({ id: p?.id, name: p?.name }),
  desktopRm: (p: In<typeof desktopsMod.desktopRm>) => desktopsMod.desktopRm({ id: p?.id, ...(p?.to !== undefined && { to: p.to }) }),
  projectDesktop: (p: In<typeof desktopsMod.projectDesktop>) => desktopsMod.projectDesktop({ id: p?.id, desktop: p?.desktop }),
  projectRm: async (p: { id: string; from?: unknown; caller?: unknown }) => (await rmAsk(p, `remove the project ${core.findProject(String(p.id ?? '')).name}`, 'Its workspaces list, notes and settings in Laki go; the folder stays.'), core.projectRm(p.id)),
  projectArchive: (p: { project: string; on?: boolean }) => core.projectArchive({ project: p.project, on: p.on !== false }),
  updateIdle: (p: In<typeof core.updateWhenIdle>) => core.updateWhenIdle({ on: p.on, caller: p.caller }),
  agentModels: (p: In<typeof agentModels>) => agentModels({ agent: p.agent, preset: p.preset, refresh: p.refresh === true }).then(l => l.map(m => (ctx => (ctx ? { ...m, ctx } : m))(ctxSaid(m.id)))), // refresh: asked now (A16)
  projectSet: (p: Parameters<typeof core.projectSet>[1] & { id: string; from?: unknown; mcpRules?: unknown }) => {
    if (p.mcpRules !== undefined) (mcpRulesSet(core.findProject(p.id), p.mcpRules), core.save(), core.changed(), toolGateFlag()) // C16: its MCP rules (rpcGates: the Mac's only); claude's PreToolUse waits on them
    if (p.mcpRules !== undefined && Object.keys(p).every(k => k === 'id' || k === 'mcpRules' || k === 'from')) return { ok: true }
    return inTurn(() => withSecrets(() => (x => ({ projects: p.config ? [{ id: x.id, config: x.config }] : [] }))(core.projectOk(p.id, p)), () => (was => (x => (x.ghAccount !== was && void prMod.scanPRs(false, undefined, 'refresh') /* C52 */, x))(core.projectSet(p.id, p)))(core.findProject(p.id).ghAccount))) // S26: checked whole, then its secret env values wrapped before its save (envKeys.ts)
  },
  memoryAdd: (p: In<typeof core.memoryAdd> & { from?: { tab?: string } }) => core.memoryAdd({ ...p, tab: p.from?.tab ?? p.tab }), // an agent's (auto-memory), or --mine (yours: agentNo); by: the tab found by its process
  memoryRm: (p: In<typeof core.memoryRm>) => core.memoryRm(p), // an agent's only
  projectFile: (p: { id: string }) => core.projectFileConfig(p.id),
  projectTrust: (p: In<typeof core.projectTrust>) => core.projectTrust(p),
  branches: async (p: { project: string; of?: string; base?: string }) => (async r => ({ ...r, stray: r.main ? await baseSyncMod.strays(core.findProject(p.project), r.main).catch(() => undefined) : undefined }))(await core.branches(p.project, p.of, p.base)), // stray: commits only on the local main (#5)
  baseSync: ({ from: _, ...p }: In<typeof baseSyncMod.baseSync>) => baseSyncMod.baseSync(p), // #5: New workspace's Sync, and its Undo
  csMachines: (p: In<typeof hostsMod.csMachines>) => hostsMod.csMachines(p),
  wsNew: (p: In<typeof core.wsNew> & { on?: unknown }) => stackNew(p, q => core.wsNew(yours(core.byCaller(q)))), // on: stacked on that workspace's branch (stack.ts)
  flowDraft: (p: In<typeof wsFlowDraft>) => wsFlowDraft(p), // Save as a workflow: a draft from a workspace's run, not saved
  wsRestack: (p: In<typeof wsRestack>) => wsRestack(p), // a stacked one's Move onto <base>, once its parent's PR merged
  stackMove: (p: In<typeof stackMove>) => stackMove(p), // Move stack (n): it and the ones stacked on it, a level at a time
  stackFold: (p: In<typeof stackFold>) => stackFold(p), // C7: Fold the stack into this workspace (dry: the list to confirm)
  wsSplitApply: (p: In<typeof wsSplitApply>) => wsSplitApply(p, q => stackNew(q, core.wsNew)), // X9b: laki split --apply, Ship's Split into stack…
  quickNew: (p: In<typeof core.quickNew>) => core.quickNew(p),
  wsRm: async (p: { id: string; dropArtifacts?: boolean; allowLose?: boolean; from?: unknown; caller?: unknown }) => (await wsRmAsk(p), core.alone(core.findWs(String(p.id ?? '')), async () => (trashed => core.wsRm(p.id, { dropArtifacts: p.dropArtifacts === true }).then(r => (turnsTidy(), trashed || r.detached || r.left ? { ok: true, ...(trashed && { trashed }), ...r } : undefined), e => Promise.resolve(trashed && untrash(String(p.id))).then(() => Promise.reject(e))))(await trashKeep(core.findWs(String(p.id ?? '')), { allowLose: p.allowLose === true && !core.agentCaller(p.from) })))), // trashKeep (wsTrash.ts): first, its files still there (git couldn't keep them: refused, nothing deleted, unless allowLose: the user's); { trashed }: the toast's Undo; the delete failed: out of the trash again // turnsTidy: its kept turns' refs (F1); dropArtifacts (C5): its artifacts not kept
  wsPeek: (p: { id: string }) => core.wsPeek(p.id), // what Delete would take with it (the app's question)
  raceFrom: (p: In<typeof raceFrom>) => raceFrom(p), overlapCheck: (p: { ws?: unknown; from?: unknown; byClient?: unknown }) => filesMod.overlapCheck(String(p.ws ?? '')).then(cs => (me => (me || p.byClient ? cs.filter(c => !c.ws || c.ws === me || !(w => w && phoneMod.hidden(w))(core.state.workspaces.find(w => w.id === c.ws))) : cs))(core.agentCaller(p.from))), // the workspace menu's Check overlaps: each edit other worktrees (or its base) make too; an agent's or a client's, less Recording mode's private ones
  wsStat: (p: In<typeof filesMod.wsStat>) => filesMod.wsStat(p), wsOverview: (p: In<typeof filesMod.wsOverview>) => filesMod.wsOverview(p), // F279: every session's branch, after one fetch a repository; a row's hover card: its diff's size now
  splitPlan: (p: In<typeof filesMod.splitPlan>) => filesMod.splitPlan(p), // X9: laki split --dry: its diff as layers, a plan only
  wsToProject: (p: In<typeof core.wsToProject>) => core.wsToProject(p), // No project's: its folder a project
  wsArchive: (p: Parameters<typeof core.wsArchive>[1] & { id: string }) => core.wsArchive(p.id, { ifClean: !!p.ifClean || !!core.agentCaller(p.from), force: p.force === true, allowLose: p.allowLose === true, from: p.from }), // R1: an agent's only with nothing uncommitted; allowLose: the user's (below, rpcGates agentNo); // { held }: a gate said no (force: yours only)
  doctor: () => core.doctor().then(d => (s => (s.length ? { ...d, synced: s } : d))(syncedProjects())), health: (p: { from?: unknown }) => (notAgent(p, "read what needs attention in Settings"), health()), ghAccounts: (p: { from?: unknown }) => (notAgent(p, 'read which GitHub accounts gh has'), ghAccounts()), // F63; C52
  diagnostics: (p: { from?: unknown }) => (notAgent(p, 'read the diagnostics (they hold the logs)'), core.diagnostics()), // R6: laki doctor --bundle, Copy diagnostics
  agentContext: (p: In<typeof agentContext>) => (notAgent(p, "read what an agent sees (the user's rule files and MCP servers)"), agentContext(p)), // F6: Settings › Agents & profiles' What it sees, Info's
  agentContextOpen: (p: In<typeof agentContextOpen>) => (notAgent(p, 'open a rule file in the editor'), agentContextOpen(p)), skillCompare: (p: In<typeof skillCompare>) => (notAgent(p, "read what an agent sees (the user's skills)"), skillCompare(p)),
  hookTick: (p: { now?: number }) => (hideTick(p?.now), core.hookTick(p?.now)), // tests move the clock
  wsHide: (p: In<typeof wsHide>) => wsHide(p), // C8: out of the sidebar for some hours or until it asks
  wsShow: (p: In<typeof wsShow>) => wsShow(p),
  hooksSeen: () => core.hooksSeen(), // Settings › Agents & profiles: each agent's last hook
  // C17: Ollama's pull, in the background, its progress as localPull events (Settings' line); unload frees its memory
  localPull: (p: { model: string }) => {
    if (!MODEL_NAME.test(String(p?.model ?? ''))) throw new Error("a model's name, as Ollama spells it (llama3.1:8b)")
    void localPull(String(p?.model ?? ''), x => broadcastApps({ ev: 'localPull', model: p.model, ...x })).then(() => broadcastApps({ ev: 'localPull', model: p.model, done: true }), (e: Error) => broadcastApps({ ev: 'localPull', model: p.model, error: e.message }))
    return {}
  },
  localUnload: (p: { model: string }) => localUnload(String(p?.model ?? '')).then(() => ({})),
  localModels: () => localModels(), // C6: Settings › Agents & profiles' Local models: Ollama's and LM Studio's on 127.0.0.1
  wsFan: (p: In<typeof core.wsFan>) => core.wsFan(yours(core.byCaller(p))),
  // F15: your answer counted toward a rule's suggestion (askStreak.ts): the ask as it was before it's answered
  answer: async (p: In<typeof core.answer>) => {
    unansweredHeard(p?.tab) // answered: not a question it moved past (unanswered.ts)
    const t = core.state.tabs.find(x => x.id === p?.tab)
    const perm = t && core.rt.get(t.id)?.perm
    const r = await core.answer(p)
    core.touched(p?.tab, p?.from)
    askStreak.answered(t?.workspace, perm, r.picked)
    return r
  },
  unread: (p: { tab: string }) => core.unread(p.tab),
  seen: (p: { tab: string }) => core.seen(p.tab), // the Needs you list's Seen: its ● cleared, as a look does
  show: (p: In<typeof core.show> & { from?: Who }) => core.show({ ...p, from: p.from, tab: p.from?.tab ?? p.tab }), // laki show: a card under the caller's own tab (its process's, when it's in one)
  showDone: (p: { tab?: string }) => core.showDone(String(p.tab ?? '')), // its ✕
  suggest: (p: In<typeof suggest>) => suggest(p), // #5: laki suggest: an agent's suggested task, a card under its tab (daemon/suggest.ts)
  branchCard: (p: In<typeof prMod.branchCard>) => prMod.branchCard(p), // #8: the Branch changed card's Keep or Switch back
  wsFollowup: (p: In<typeof followupMod.wsFollowup>) => followupMod.wsFollowup(p), // #3: a merged PR's workspace on a fresh branch
  limitGoOn: (p: In<typeof limitGoOn>) => limitGoOn(p), // X49: at its plan limit, its work goes on with the paired agent in a tab here
  council: (p: In<typeof council>) => council(p),
  mcpCheck: (p: In<typeof mcpCheck>) => mcpCheck(p), // A58: the MCP servers to confirm before New workspace starts its agent
  mcpConfirm: (p: In<typeof mcpConfirm>) => mcpConfirm(p), // A56: New workspace's Council: two other profiles read the plan, read-only
  flakyClear: (p: In<typeof flakeClear>) => flakeClear(p), // F33: Settings › Project's flaky tests: Clear one (name, file), or all
  flakyFix: (p: In<typeof flakeSuggestNow>) => flakeSuggestNow(p), // F33: its Fix task, before the third time
  suggestAnswer: (p: In<typeof suggestAnswer>) => suggestAnswer(p), // its card's Start, Dismiss, and Edit first's workspace made (started): yours
  browse: (p: In<typeof core.browse>) => gatedBrowse(p), // #8: a risky step asks first (browserGate.ts)
  browserLend: (p: In<typeof browserLend>) => browserLend(p), // Lend to agent: a Browsers tab driven by a workspace's laki browser (main's browser-lend)
  browserGateLog: () => gateLog(), // #8: Settings › Browsers' recent decisions
  browserImport: ({ from, by: _, ...p }: In<typeof core.browserImport> & { from?: unknown }) => core.browserImport({ ...p, by: (ws => ws && wsShown(core.state.workspaces.find(w => w.id === ws) ?? { id: ws }))(core.agentCaller(from)) }), // #2: laki browser import (the app asks you first; an agent's: its workspace named)
  timer: (p: In<typeof core.timer>) => core.timer(p),
  browseDone: (p: In<typeof core.browseDone>) => core.browseDone(p), browserFlowSave: (p: In<typeof core.browserFlowSave>) => core.browserFlowSave(p), // A7: Record in Take over's flow
  wsRestore: async (p: { id: string; from?: unknown; caller?: string }) => (await restoreAsk(p), core.wsRestore(p.id).then(core.wsOut)), // an agent's: a worker's it started, else asked
  wsFork: (p: { id: string; files?: 'now' | 'commit' }) => core.wsFork(p.id, p.files === 'commit' ? 'commit' : 'now'),
  tabNew: async ({ caller, from, run: _run, hops: _hops, cwd: _cwd, cwdOf, byBot: ofBot, follow, close, ...p }: Parameters<typeof core.addTab>[1] & { close?: unknown; ws: string; follow?: Follower; caller?: Who; from?: unknown; run?: unknown; hops?: unknown; cwdOf?: unknown; byBot?: unknown; beside?: string | null; edge?: Parameters<typeof core.layoutPlace>[2]; agent?: unknown; reuse?: boolean }) => { // run, hops: a workflow run's (core.Cause), never an RPC's; cwd: only cwdOf's shell's
    await agentCliMod.probesReady()
    const by = core.agentCaller(caller) ?? core.saidFrom(from) // as wsNew's (byCaller)
    // an agent's: no command of its own, but a plain one (an orchestrator's dev server, laki new --tab) once you allow it
    // what addTab would refuse (no such workspace, a preset, a model…): before any question
    const at = core.findWs(String(p.ws ?? ''))
    if (at.archived) throw new Error(`${at.name ?? at.id} is archived: restore it first`)
    const spec = core.tabSpec(at, p)
    await core.modelKnown(spec.preset, spec.kind === 'agent' ? spec.model || spec.pr?.model?.trim() : undefined, at, p.preset)
    const cwd = cwdOf === undefined ? undefined : await core.shellCwd(p.ws, cwdOf)
    if (by && p.cmd?.trim() && (!p.preset || p.preset === 'custom')) await cmdAsk(caller ?? {}, by, at.id, p.cmd)
    else if (by) core.agentNoCmd(p)
    if (p.prompt) await crossAsk({ ws: p.ws, from: caller }, 'send', null, p.prompt) // a prompt into another workspace: asked, as a send is
    // #7: an agent in a suspended workspace: its Resume first (Docker, Postgres up), as a woken one's; a failed one, said
    if (spec.kind === 'agent') await resourcesMod.resumeFirst(at).then(fail => fail && core.wsLog(at, `its Resume script failed (${fail}): the new agent starts anyway`))
    // A18: --reuse: an idle or asleep agent tab that fits, sent the prompt (woken) instead of a new one
    const parent = core.agentTab(caller) ?? core.agentTab(from)
    const byBot = typeof ofBot === 'string' ? ofBot : undefined // A41: main.ts' own word, never the caller's
    const fit = p.reuse && spec.kind === 'agent' && spec.preset ? resourcesMod.helperFit(at.id, { preset: spec.preset, name: p.name, model: p.model, effort: p.effort, perm: spec.perm, sandbox: spec.sandbox, parent: parent?.id, bot: byBot }) : undefined
    if (fit) {
      if (byBot && close === true) fit.closeRead = true
      if (p.prompt) core.send({ target: fit.id, text: p.prompt, whenIdle: true, follow })
      else resourcesMod.wake(fit.id)
      return { ...fit, reused: true }
    }
    // its tab.new: the agent's (MCP's from alone: its preset unknown; MCP outside Laki and Laki AI say so themselves)
    const t = core.addTab(p.ws, { ...p, cwd, agent: core.callerAgent(caller) ?? (by ? 'agent' : core.agentIn(p.agent)), account: leadAccount(parent, spec.preset) /* R379 */, ...(spec.kind === 'shell' && (by || byBot) && { openedBy: parent?.profile ?? parent?.preset ?? '' /* S116 */ }), ...(parent?.workspace === at.id && spec.kind === 'agent' && { parentTab: parent.id }), ...(spec.kind === 'agent' && (parent?.workspace === at.id || byBot) && { helper: true }) }) // U20: a helper
    if (spec.kind === 'agent' && byBot) (t.byBot = byBot), close === true && (t.closeRead = true), core.save() // A41
    if (spec.kind === 'agent') followNew(t, follow, p.prompt)
    if (spec.kind === 'agent' && !by && !byBot && !p.prompt) void handoff(at, t) // X40: another's uncommitted work here: a draft of it
    core.layoutPlace(t, p.beside, p.edge) // beside a pane, or the one you're on (settings.splitNew)
    if (t.parentTab) resourcesMod.helperTidy(t.parentTab)
    return t
  },
  // A17: laki consult: one question to another agent, its answer back, no tab (consult.ts); another workspace's asks you first
  tabConsult: async ({ caller, from, gone, ...p }: In<typeof consultMod.tabConsult> & { caller?: Who; from?: unknown; gone?: Promise<void> }) => {
    const parent = core.agentTab(caller) ?? core.agentTab(from)
    await crossAsk({ ws: String(p.ws ?? ''), from: caller ?? from }, 'send', null, String(p.prompt ?? ''), `a consult of ${String(p.preset || 'claude')}`)
    const stop = new AbortController()
    void gone?.then(() => stop.abort()) // its caller gone: the agent's process with it
    return consultMod.tabConsult({ ...p, ...(parent && { parentTab: parent.id }), signal: stop.signal })
  },
  consultList: (p: In<typeof consultMod.consultList>) => consultMod.consultList(p), // Info's Consultations, the ones at work first, then newest first
  consultProgress: (p: In<typeof consultMod.consultProgress>) => consultMod.consultProgress(p), // X38: laki consult's line, by its key
  consultStop: (p: In<typeof consultMod.consultStop>) => consultMod.consultStop(p), // X38: Info's Stop
  layoutSet: (p: In<typeof core.layoutSet>) => core.layoutSet(p),
  layoutMove: (p: In<typeof core.layoutMove>) => core.layoutMove(p),
  tabFocus: (p: In<typeof core.tabFocus>) => core.tabFocus(p),
  fileShow: (p: In<typeof core.fileShow> & { from?: Who }) => core.fileShow(p), // laki open <file>[:line], laki://ws/<id>/file: a workspace's file in the app's preview (an agent's: its own)
  uiDo: (p: In<typeof core.uiDo>) => core.uiDo(p), // Q13: Laki AI's laki_ui: the app's window shows a tab, a page, full screen, a panel, or closes a page
  todoAdd: (p: In<typeof scheduleMod.todoAdd>) => scheduleMod.todoAdd(p), todoSet: (p: In<typeof scheduleMod.todoSet>) => scheduleMod.todoSet(p), // U186
  todoRm: (p: In<typeof scheduleMod.todoRm>) => scheduleMod.todoRm(p),
  memoryCompact: (p: In<typeof memoryCompact>) => memoryCompact(p),
  memoryCompactLog: (p: In<typeof memoryCompactLog>) => memoryCompactLog(p),
  memoryTick: (p: { now?: number }) => memoryTick(p.now), // tests move the clock
  cliState: () => core.cliState(),
  cliInstall: () => core.cliInstall(),
  // laki doctor --fix: the safe repairs, a line each (none: nothing needed one): Laki's skills and its laki command
  // written again where outdated (ours only, as at a start), stale worktree links relinked. Never an agent's settings
  doctorFix: async () => [...refreshSkills(), ...(core.cliRefresh() ? ["wrote the laki command again: an update had moved the app's paths"] : []), ...(await repairBare()), ...(await repairWorktrees())],
  cliRemove: () => core.cliRemove(),
  reminderAdd: (p: In<typeof scheduleMod.reminderAdd>) => scheduleMod.reminderAdd(p),
  reminderSet: (p: In<typeof scheduleMod.reminderSet>) => scheduleMod.reminderSet(p),
  reminderRm: (p: In<typeof scheduleMod.reminderRm>) => scheduleMod.reminderRm(p),
  reminderTick: (p: { now?: number }) => scheduleMod.reminderTick(p.now), // tests move the clock
  tabClose: async (p: { id: string }) => {
    const t = core.findTab(String(p.id ?? ''))
    core.closeTab(t.id, { cwd: await core.shellCwd(t.workspace, t.id) }) // kept for ⇧⌘T, a shell with its folder
    if (await core.termGone(t.workspace).catch(() => false)) turnsTidy() // its kept turns' refs, as wsRm's; the tab is closed either way
  },
  tabReopen: (p: In<typeof core.tabReopen>) => core.tabReopen(p),
  reviewNotesGet: (p: In<typeof core.reviewNotesGet>) => core.reviewNotesGet(p), // R10: the Review tab's unsent comments, per workspace
  reviewNotesSet: (p: In<typeof core.reviewNotesSet>) => core.reviewNotesSet(p),
  wsLead: (p: In<typeof leadMod.wsLead>) => leadMod.wsLead(p), // a workspace handed to an agent tab as its worker ({ ws, lead }), or let go (lead: null)
  botsDailyNow: () => botsDailyNow(), stashPut: (p: In<typeof stashMod.stashPut>) => stashMod.stashPut(p), stashTake: (p: In<typeof stashMod.stashTake>) => stashMod.stashTake(p), stashRm: (p: In<typeof stashMod.stashRm>) => stashMod.stashRm(p), draftList: (p: In<typeof draftsMod.draftList>) => draftsMod.draftList(p), // every unsent draft (⌘K's Drafts, laki drafts): its live workspaces' tabs, or one workspace's
  draftSend: (p: In<typeof draftsMod.draftSend>) => draftsMod.draftSend(p), // those tabs' drafts sent (queued behind a running turn), each said
  draftRm: (p: In<typeof draftsMod.draftRm>) => draftsMod.draftRm(p), // those tabs' drafts deleted
  tabDraft: (p: In<typeof core.tabDraft>) => core.tabDraft(p), // { tab, text? }: the Reader's unsent text
  failDismiss: (p: In<typeof core.failDismiss>) => core.failDismiss(p), // { tab }: the Reader's and Needs you's Dismiss
  tabSnooze: (p: In<typeof core.tabSnooze>) => core.tabSnooze(p), // { tab, until? }: Needs you's ✕ (none: until it asks something new) and Snooze (a time); null: back now
  projectNetAllow: (p: In<typeof core.projectNetAllow>) => core.projectNetAllow(p), // { project, host, rm? }: a sandboxed agent's network list here (the card's Allow this domain)
  unanswered: (p: In<typeof unanswered>) => unanswered(p), // Needs you › Unanswered: { id, answer } | { id, dismiss } | { project, days } (unanswered.ts)
  folderMove: (p: In<typeof folderMove>) => folderMove(p), // { project, path? } | { ws, path }: a project's folder moved (the view's gone): Change folder, Check again; a worktree's (folderMove.ts)
  wsRepair: (p: In<typeof core.wsRepair>) => core.wsRepair(p), // { ws, how: recreate | relink | forget }: T13, a broken worktree (the view's broken)
  tabBell: (p: In<typeof core.tabBell>) => core.tabBell(p), // { id (a tab or a target) | ws, on }: T16's one-time bell (the user's, a phone's too)
  tabBoxOnce: (p: In<typeof tabBoxOnce>) => tabBoxOnce(p), // C2: its ask to run one command outside the sandbox, allowed once
  tabUnbox: (p: In<typeof tabUnboxed>) => tabUnboxed(p), // { tab }: a command its sandbox stopped (the view's boxed): restarted once without it, its chat resumed
  secretsRestart: (p: In<typeof core.secretsRestart>) => core.secretsRestart({ tab: String(p?.tab ?? '') }), // a tab started before the Keychain gave a secret its env has (the view's staleSecrets)
  gateRestart: (p: In<typeof core.gateRestart>) => core.gateRestart({ tab: p.tab }), // S8: claude tabs started before a tool gate was on, the idle ones again (resumed)
  tabMode: (p: In<typeof core.tabMode>) => core.tabMode(p), // { tab, mode }: a running claude's permission mode, ⇧⇥ pressed for it
  hookList: () => hookList(), // Settings › Webhooks (inbound.ts)
  hookAdd: (p: In<typeof hookAdd>) => hookAdd(p),
  hookRm: (p: In<typeof hookRm>) => hookRm(p),
  hookSecret: (p: In<typeof hookSecret>) => hookSecret(p),
  hookExpose: (p: In<typeof hookExpose>) => hookExpose(p),
  tabSet: ({ from, ...p }: In<typeof core.tabSet> & { from?: unknown }) => { if (from && p.starred !== undefined) throw new Error("only the user stars a tab (Needs you's star)"); return core.tabSet(p) }, // from: whoCalls' (an agent names its own tab only: agentNo); U67: a star the user's
  settingsSet: ({ from: _, ...p }: { [K in keyof Settings]?: unknown } & { from?: unknown }) => inTurn(() => withSecrets(() => ({ settings: core.settingsOk(outProxyOk(p) as Settings) }), () => core.settingsSet(outProxyOk(p) as Settings))), // p: a patch by Settings' names, its values as sent (null clears one; the cap as text): core.settingsSet checks them // from: whoCalls', not a setting; S26: checked whole (the policy too), then its secret env values wrapped before its save (envKeys.ts)
  storageInfo: () => core.storageInfo(), // Settings › General › Storage: its folder and size
  storageTidy: (p: { now?: number }) => core.storageTidy(p.now), // tests move the clock
  presetSave: async (p: In<typeof core.presetSave>) => (await presetAsk(p), core.presetSave(p)), // laki preset: one profile; an agent's asked in the app first
  openIn: ({ from: _, ...p }: In<typeof core.openIn>) => core.openIn(p), // from: whoCalls' (agentNo: no file of an agent's opened by its default app)
  apps: () => core.apps(),
  termShells: (p: In<typeof core.termShells>) => core.termShells(p), // Settings › Terminal › Shell: the shells to pick from, the login one; check: one path checked (settingsSet's own check)
  wsSet: async (p: In<typeof core.wsSet>) => core.wsOut(core.wsSet(await renameAsk(p))),
  reorder: (p: In<typeof core.reorder>) => core.reorder(p),
  imageSave: (p: In<typeof core.imageSave>) => core.imageSave(p),
  bgSet: (p: In<typeof bgSet>) => bgSet(p), // Settings › Appearance › Background image
  bgGet: () => bgGet(),
  fileSave: (p: In<typeof core.fileSave>) => core.fileSave(p),
  prFix: (p: In<typeof prMod.prFix>) => prMod.prFix(p), // { ws, what, job? }: job: only that check's
  conflictRead: (p: In<typeof conflictRead>) => conflictRead(p), // F17: a paused merge's conflicts by hand (conflicts.ts)
  conflictApply: (p: In<typeof conflictApply>) => conflictApply(p),
  conflictReopen: (p: In<typeof conflictReopen>) => conflictReopen(p),
  conflictAsk: (p: In<typeof conflictAsk>) => conflictAsk(p),
  gitLock: (p: In<typeof gitLock>) => gitLock(p), gitUnlock: (p: In<typeof gitUnlock>) => gitUnlock(p), wsUpdate: async (p: In<typeof prMod.wsUpdate> & { byBot?: unknown; byChat?: unknown }) => botWork.updateGiven(p) ?? prMod.wsUpdate(p), // F8 { ws, how?: 'rebase' | 'resolve' | 'continue' | 'abort' }: its base merged in (or its agent told to), or rebased onto; a paused rebase, merge, cherry-pick or revert to its agent, continued or aborted; an agent: its own workspace's only
  prLog: (p: In<typeof prMod.prLog>) => prMod.prLog(p), // { ws, job }: a failing check's log, its steps named (Info's Log)
  prArtifacts: (p: In<typeof prArtifacts>) => prArtifacts(p), // { ws }: its PR's head commit's reports on GitHub (side panel's Artifacts, laki pr --artifacts)
  logs: (p: In<typeof core.logs>) => core.logs(p), // development mode's: ws:<id> or widget:<id> (an agent's: its own workspace's, agentNo)
  scriptLogs: () => scriptLogs(), // development mode's setup and teardown runs, the last 30 workspaces' (yours: AGENT_NO)
  progress: (p: In<typeof core.progress>) => core.progress(p),
  botAgentAnswer: (p: In<typeof botAgentAnswer>) => botAgentAnswer(p), // A67: a bot's laki_answer
  permCeiling: (p: In<typeof agentWaits.permCeiling>) => agentWaits.permCeiling(p), // A85: the window's (main.ts' !app refusal)
  glancePut: (p: In<typeof glancePut>) => glancePut(p), glanceList: (p: In<typeof glanceList>) => glanceList(p), glanceRemove: (p: In<typeof glanceRemove>) => glanceRemove(p), glanceMark: (p: In<typeof glanceMark>) => glanceMark(p), historyFind: (p: In<typeof historyFind>) => historyFind(p), inbox: (p: In<typeof inbox>) => inbox(p), shared: (p: In<typeof shared>) => shared(p), mailList: (p: In<typeof mailList>) => mailList(p), // A78: Info's Team mail // A66: an agent's mail, a workspace's shared facts (mailbox.ts)
  askWait: (p: In<typeof askWait>) => askWait(p), askNow: (p: In<typeof askNow>) => askNow(p), // A65: laki ask's who-waits-on-whom and its one-tab look
  threadDraft: (p: In<typeof threadMod.threadDraft>) => threadMod.threadDraft(p), threadDrafts: (p: In<typeof threadMod.threadDrafts>) => threadMod.threadDrafts(p), threadDraftSet: (p: In<typeof threadMod.threadDraftSet>) => threadMod.threadDraftSet(p), threadDraftsSend: (p: In<typeof threadMod.threadDraftsSend>) => threadMod.threadDraftsSend(p), reviewNote: (p: In<typeof reviewNote>) => reviewNote(p), reviewAgentNotes: (p: In<typeof reviewAgentNotes>) => reviewAgentNotes(p), reviewNoteHide: (p: In<typeof reviewNoteHide>) => reviewNoteHide(p), // F47: an agent's notes on its diff's lines
  tabHandover: (p: In<typeof tabHandover>) => tabHandover(p), // a tab's Continue in Codex / Claude Code
  turnDiff: (p: In<typeof turnDiff>) => (turnsSeen(p), turnDiff(p)), // Changes' This turn
  turnTold: (p: In<typeof turnTold>) => turnTold(p), // B9: a finished turn's changes and riskiest line, for what's read out
  wakeOn: (p: In<typeof wakeOn>) => wakeOn(p), // A36: laki wait-on --until, its strip's ×
  riskKeep: (p: In<typeof riskKeep>) => riskKeep(p), // U50: a turn Risk Hold holds: kept
  turnUndo: async (p: In<typeof turnUndo>) => (r => (core.streakReset(core.state.tabs.find(x => x.id === p?.tab)?.workspace ?? '', 'a turn undone'), r))(await turnUndo(p)), // the Reader's card's Undo
  turnList: (p: In<typeof turnList>) => (turnsSeen(p), turnList(p)), // F1: a workspace's kept turns (the strip under a tab, Changes' picker)
  turnRewind: async (p: In<typeof turnRewind>) => (r => (core.streakReset(p?.ws ?? core.state.tabs.find(x => x.id === p?.tab)?.workspace ?? '', 'a rewind'), r))(await turnRewind(p)), // its files as before turn n
  turnFork: (p: In<typeof turnFork>) => turnFork(p), // a new workspace on turn n's files
  contextExcise: (p: In<typeof contextExcise>) => contextExcise(p), // a Claude chat's heavy tool outputs; ids: forked without them, in a new tab
  sideAsk: (p: In<typeof sideAsk>) => (core.promptKeep(p?.text, { chat: `side:${p?.tab}`, ws: core.state.tabs.find(t => t.id === p?.tab)?.workspace }), sideAsk(p)), // Side chat: a question about an agent's work beside it (its chat forked); U18: in your prompts, its own
  sideState: (p: In<typeof sideState>) => sideState(p),
  sideNew: (p: In<typeof sideNew>) => sideNew(p),
  alertShow: (p: In<typeof alertShow>) => alertShow(p), // laki alert: a card on screen; with choices, resolves as you pick (alerts.ts)
  noticeShow: (p: In<typeof alertShow>) => alertShow(p, 'notice'), // laki notice: the same card inside Laki's window, kept until answered or closed
  alertAnswer: (p: In<typeof alertAnswer>) => alertAnswer(p),
  popupShow: (p: In<typeof popupShow>) => popupShow(p), // A20: laki_popup: a report over Laki's window or in its corner; with choices, resolves as you pick
  popupAnswer: (p: In<typeof popupAnswer>) => popupAnswer(p), // its buttons and ×; a form's values, a page's value
  phoneSend: (p: In<typeof phoneSend>) => phoneSend(p), // laki phone send: an agent's file to the phone (phoneFile.ts)
  popupFile: (p: In<typeof popupFile>) => popupFile(p), // F34: a file it shows, read for the window
  showsRecent: () => showsRecent(), // U60: ⌘K › Recently shown: the last 20
  showAgain: (p: In<typeof showAgain>) => showAgain(p), // and one of them, to look at only
  secretAsk: (p: In<typeof secretAsk>) => secretAsk(p), // laki secret: resolves as you answer (secrets.ts)
  secretGive: (p: In<typeof secretGive>) => secretGive(p),
  elicitAnswer: (p: In<typeof elicitAnswer>) => elicitAnswer(p), // #1: an MCP server's card answered
  wsTools: (p: In<typeof wsTools>) => wsTools(p), // #6: a workspace's MCP servers and skills
  projectSkills: (p: In<typeof projectSkills>) => projectSkills(p), // a project's skills off for its new workspaces
  secretForget: (p: In<typeof secretForget>) => secretForget(p), // Settings' kept secrets: Remove (the user's)
  secretKeep: (p: In<typeof secretKeep>) => secretKeep(p), // a prompt box's Pass as a secret: the value into a 0600 file, its path back (the user's, a phone's)
  secretsTidy: (p: { now?: number }) => secretsTidy(p.now), // tests move the clock
  stateCopyTick: (p: { now?: number }) => backupToday(p.now), // tests'
  prAttach: (p: In<typeof prMod.prAttach>) => prMod.prAttach(p), // the app's Attach PR, related's Make primary: { ws, pr: a URL or number }
  prNever: (p: In<typeof prMod.prNever>) => prMod.prNever(p), prDetach: (p: In<typeof prMod.prDetach>) => prMod.prDetach(p), // { ws }: its linked PR to related (not its own)
  phoneTick: () => phoneMod.phoneTick(), // answers from the phone now (tests: not every 5 s)
  prList: (p: In<typeof prMod.prList>) => prMod.prList(p), prRead: (p: In<typeof prRead>) => prRead(p), /* A353 */ // Laki AI's laki_prs: a project's open PRs
  prRefresh: (p?: { ws?: string }) => (p?.ws ? prMod.prScanWs(String(p.ws)) : prMod.scanPRs(false, undefined, 'refresh')), // every PR again now (the status bar's Refresh): one scan at a time, so autoPR never sends twice; { ws }: the one you picked, now
  webhookTest: ({ from: _, ...p }: In<typeof phoneMod.webhookTest>) => (webhookOk(p.url), phoneMod.webhookTest(p)), // S5: yours only (AGENT_NO), and not your network's
  telegramSet: ({ from: _, ...p }: In<typeof tgMod.telegramSet>) => tgMod.telegramSet(p), // Settings › Telegram: the bot's token (getMe), its level and switches, Unpair; yours only (AGENT_NO, REMOTE_NO, no client's)
  telegramPair: () => tgMod.telegramPair(), // a one-time code for 10 minutes: its t.me link, for your window's QR only
  slackSet: ({ from: _, ...p }: In<typeof slackMod.slackSet>) => slackMod.slackSet(p), // X9: Settings › Telegram › Slack: its tokens (auth.test), Progress, off, Unpair, Forget
  serverAdd: ({ from: _, ...p }: In<typeof serversMod.serverAdd>) => serversMod.serverAdd(p), // X10: another Laki by its remote access link (and PIN), read only
  serverRm: (p: In<typeof serversMod.serverRm>) => serversMod.serverRm(p),
  botRoomSet: ({ from: _, ...p }: In<typeof roomsMod.botRoomSet>) => roomsMod.botRoomSet(p), botRoomSay: ({ from: _, ...p }: In<typeof roomsMod.botRoomSay>) => roomsMod.botRoomSay(p), botRoomAgain: ({ from: _, ...p }: In<typeof roomsMod.botRoomAgain>) => roomsMod.botRoomAgain(p), botRoomStop: ({ from: _, ...p }: In<typeof roomsMod.botRoomStop>) => roomsMod.botRoomStop(p), // X11: a bot group's Room: its topics and fallback; your message, routed
  slackPair: () => slackMod.slackPair(), // X9: a one-time code for 10 minutes, its caller's only (a DM "pair <code>")
  telegramTest: () => phoneMod.telegramTest(), slackTest: () => phoneMod.slackTest(), // Send test, to the paired chat; M40: Slack's, a DM to each paired
  telegramLog: (p: In<typeof tgMod.telegramLog>) => tgMod.telegramLog(p), // what was done from Telegram, newest first (its own log, as remoteLog's)
  uiReset: () => core.uiReset(),
  portKill: (p: In<typeof resourcesMod.portKill>) => resourcesMod.portKill(p),
  meme: () => meme(),
  promptQuestions: (p: In<typeof promptQuestions>) => promptQuestions(p), // Ask me first (the New workspace page): the user's and their phone's
  speakSum: (p: In<typeof speakSum>) => speakSum(p), // Q15: the talk pill's conversation: a long answer in a sentence, by Laki AI
  promptImprove: (p: In<typeof promptImprove>) => promptImprove(p), // ✨ Improve my prompt (a prompt box): the user's and their phone's
  askExplain: (p: In<typeof askExplain>) => askExplain(p), // the ? on an ask's card: what its command does, by Laki AI; the user's and their phone's
  promptBlame: (p: In<typeof promptBlame>) => promptBlame(p), // a diff hunk's Prompt?: which of your messages asked for it, by Laki AI; the user's and their phone's
  reviewSteps: (p: In<typeof reviewSteps>) => reviewSteps(p), // R13: the Review tab's Walk through, by Laki AI; the user's and their phone's
  artifactHosts: (p: In<typeof artifactHosts>) => artifactHosts(p), // S18: what a report's page loads that its CSP blocks
  artifactAllow: (p: In<typeof artifactAllow>) => artifactAllow(p), // S18: Allow for this report
  aiAsk: ({ from, laki: _, origin: _o, sender: _s, ...p }: In<typeof aiAsk> & { from?: Who }, c) => (core.agentCaller(from) ? aiAsk(byAgent(from!, p), asAgent(from!)) : (core.promptKeep(p.text, chatCtx(p.chat)), aiAsk(p, aiRpcOf(c)))), // a remote ask's tools: the phone's gates (REMOTE_NO, D7's level), a queued one's too (its own rpc) // Laki's own AI (yours: its text in your prompts' history): its tools call this API here; from: whoCalls'
  aiUnqueue: (p: In<typeof aiUnqueue>) => aiUnqueue(p), // a message sent while it answered, taken back before it goes
  aiRewind: (p: In<typeof aiRewind>) => aiRewind(p), // U19: Edit from here, Delete: the chat cut from one of your messages
  aiState: ({ from, ...p }: In<typeof aiState> & { from?: Who }) => (core.agentCaller(from) ? { ...aiState({ chat: agentChat(String(from?.tab)) }), calls: [], totals: aiTotals([]) } : aiState(p)), // an agent's: its own chat (S2), not yours, your calls or what they cost; chat: a spec's or brainstorm's (planChat), else the AI page's
  aiShot: ({ from, ...p }: In<typeof aiShot> & { from?: Who }) => aiShot(core.agentCaller(from) ? { ...p, chat: agentChat(String(from?.tab)) } : p), // the skill's laki_screenshot: the screen, an app's window or the simulator, only while Laki AI works; an agent's call: its own chat's, never yours
  aiOpenApp: ({ from, ...p }: In<typeof aiOpenApp> & { from?: Who }) => aiOpenApp(core.agentCaller(from) ? { ...p, chat: agentChat(String(from?.tab)) } : p), // laki_open_app: an app on the Mac, a web address
  aiHelp: (p: In<typeof aiHelp>) => aiHelp(p), // laki_help: Laki's guide, the parts a question is about
  aiQuestion: (p: In<typeof aiQuestion>) => swapAsk(p, aiQuestion), // the skill's laki_ask and laki_remove: a question with buttons, only while an ask works
  aiPermission: (p: In<typeof widgetPermission> & In<typeof aiPermission>) => (p.ext ? widgetPermission(p) : aiPermission(p, 'claude')), // laki mcp's laki_permission (claude -p's permission prompt): Allow / Deny in the chat (an extension's: the app's dialog), waited for
  aiAnswer: (p: In<typeof aiAnswer>, c) => (botsMod.botIdOf(p?.chat ?? '') && !giveUpCard(p.chat!, p.id) && botsMod.botHeard(botsMod.botIdOf(p.chat!)!, p.chat), aiAnswer(p, aiRpcOf(c))), // a bot's: your answer is your message (botHeard) // the AI page's buttons: a removal is done here, on Yes
  aiNew: ({ from, ...p }: In<typeof aiNew> & { from?: Who }) => aiNew(core.agentCaller(from) ? { chat: agentChat(String(from?.tab)) } : p), // an agent's: its own chat; the AI page's: the chat it ends kept among the earlier ones (aiChats)
  aiChats: () => aiChats(),
  aiEarlier: (p: In<typeof aiEarlier>) => aiEarlier(p), // A138: what this chat dropped past its newest 600 lines
  aiOpen: (p: In<typeof aiOpen>) => aiOpen(p),
  aiChatRm: (p: In<typeof aiChatRm>) => aiChatRm(p),
  aiImage: (p: In<typeof aiImage>) => aiImage(p), // a message's pasted image as a data URL
  aiMedia: (p: In<typeof botWork.aiMedia>) => botWork.aiMedia(p), // V22: a picture or video an answer points at, its chat's roots only
  aiStop: ({ from, ...p }: In<typeof aiStop> & { from?: Who }) => aiStop(core.agentCaller(from) ? { chat: agentChat(String(from?.tab)) } : { chat: p.chat }), // quit: shutdown's alone
  aiContinue: (p: In<typeof aiContinue>) => aiContinue(p), // an ended chat (a spec's, unused 12 hours) taken up again
  aiTick: (p: { now?: number }) => aiTick(p.now), // tests move the clock
  aiKey: (p: In<typeof aiKey>) => aiKey(p),
  botToken: (p: In<typeof botsMod.botToken>) => botsMod.botToken(p), // a bot's sandboxed claude's sign-in (claudeSignIn.ts)
  aiEndpointKey: (p: In<typeof aiEndpointKey>) => aiEndpointKey(p),
  aiEndpointTest: () => aiEndpointTest(),
  aiBackends: () => aiBackends(),
  aiBackendTest: (p: In<typeof aiBackendTest>) => aiBackendTest(p),
  voiceWords: (p: In<typeof voiceWords>) => voiceWords(p), // #V9: the phrases Laki Speech expects (main's talk key)
  voiceSuggest: () => voiceSuggest(), // #V9: Settings › Voice's Suggest: words for Your words
  voiceLocalFind: () => voiceLocalFind(), // Settings › Voice › Local: the Whisper found here, its model, or what's missing (voiceLocal.ts)
  voiceText: (p: In<typeof voiceText>) => voiceText(p), // Settings › Voice's cloud: { audio: WAV in base64 } → { text }
  voiceLiveChunk: (p: In<typeof voiceLiveChunk>) => voiceLiveChunk(p), // B5: Cloud live: a piece of what you say → its words; end: the one under way called off
  voiceSpend: () => voiceSpend(), // B5: Settings › Voice: the last 30 days' minutes and dollars
  voiceModels: () => voiceModels(), // Q11: OpenRouter's speech-to-text models and prices now (its public list), kept an hour
  send: async (p: Parameters<typeof core.send>[0] & { re?: unknown; mode?: string; from?: unknown; by?: string; byBot?: string; byClient?: string; model?: unknown; effort?: unknown; keep?: unknown; attached?: unknown; runs?: unknown /* A106: meant for the agent typed in that shell */ }) => {
    stringOnly(p.text, 'text')
    if (p.from) p.text = agentWords(p.text) // #6
    const to = core.resolveTarget(p.target)
    const by = core.tracked(to) || core.shellAgents.has(to.id) ? core.agentTab(p.from) : undefined // S63: another agent's message: signed with who sent it, its words fenced (queued as signed too), never the user's; R81: into a terminal of its own workspace, as typed (a command), no mail
    const mail = by ? mailPut(to.id, by, p.text, p.re) : undefined // A66: its id (and what it answers) in its head, kept for laki_inbox once it went
    const mid = mail?.id
    if (by) p.text = fromAgent(by.alias ? `@${by.alias}` : by.name, (w => (w ? wsShown(w) : by.workspace))(core.state.workspaces.find(x => x.id === by.workspace)), p.text, mid, typeof p.re === 'string' ? p.re : undefined)
    const mode = p.mode as (typeof core.SEND_MODES)[number] | undefined // #4: laki send --queue/--steer/--interrupt; soon (R165): none of them said
    if (mode !== undefined && !core.SEND_MODES.includes(mode)) throw new Error(`mode: ${core.SEND_MODES.join(', ')}`)
    agentSend(p)
    await crossAsk(p, 'send')
    if (!p.byBot || core.resolveTarget(p.target).byBot !== p.byBot) core.touched(p.target, p.from) // A41: not by its own bot
    if (p.attached !== undefined && !p.from) core.filesSent(core.resolveTarget(p.target).id, p.attached) // C12: the pictures Laki's box kept, its next turn's (not files: a bot's, call()'s)
    if (p.enter !== false && (p.runs === true || core.shellAgents.has(to.id)) && !(await core.shellAgentNow(to))) throw new Error(`${to.name}'s agent has ended: nothing was sent (its shell would run it)`); const go = () => (mode ? core.sendMode(p, mode) : core.send(p))
    return (r => (mail?.keep(), p.byClient && clientAsked(p.byClient, to.id, p.text), mid && r && typeof r === 'object' ? { ...r, id: mid } : r))(await (p.model !== undefined || p.effort !== undefined ? sendWith(p, go) : go())) // U66: another model or effort for it; A66: its id
  },
  prompts: () => core.promptList(), // your prompts, newest first: the prompt boxes' history
  chatList: (p: In<typeof chatList>) => chatList(p), // Import chats: Claude Code's and Codex's sessions in the project's folders, outside Laki
  chatImport: (p: In<typeof chatImport>) => chatImport(p),
  queueClear: async (p: { target: string; from?: unknown }) => (await crossAsk(p, 'send', p.target, ''), core.clearQueue(p.target)),
  queueSet: async (p: In<typeof core.queueSet>) => (await crossAsk(p, 'send', p.tab, Array.isArray(p.queue) ? p.queue.join('\n\n') : ''), core.queueSet(p)), // the queue strip's edit, reorder, remove
  stopAll: (p: { tab?: unknown; count?: unknown; from?: unknown; by?: unknown; byBot?: unknown } = {}) => core.stopAll(typeof p?.tab === 'string' ? p.tab : undefined, typeof p?.count === 'number' ? p.count : undefined, stopBy(p)), // U8: every agent turn under way gets Esc; tab: that one's only (Q12's laki_stop); count (M20): the phone's, Telegram's, Slack's typed number; yours only (FROM, AGENT_NO)
  queueResume: async (p: { tab: string; from?: unknown }) => (await crossAsk(p, 'send', p.tab, ''), core.queueResume(p.tab)), // a queue Stop all held
  dndSet: (p: In<typeof core.dndSet>) => core.dndSet(p), // U8: Do not disturb { minutes | until | off }; yours only
  guardAdd: (p: In<typeof guardAdd>) => guardAdd(p), // X32: a rule for the night, in words
  guardRm: (p: In<typeof guardRm>) => guardRm(p),
  queueNow: async (p: { tab: string; from?: unknown }) => (await crossAsk(p, 'send', p.tab, ''), core.queueNow(p.tab, stopBy(p))), // its Send now: the turn stopped, the first one typed
  queueSendAll: async (p: { tab: string; from?: unknown }) => (await crossAsk(p, 'send', p.tab, ''), core.queueSendAll(p.tab)), // its Send all: every one into the running turn, together
  hook: ({ key: _, ...p }: In<typeof core.hook> & { key?: unknown }) => core.hook(p), // hookWho's first
  worktreeList: (p: { project: string }) => core.worktreeList(p.project),
  worktreeImport: (p: In<typeof core.worktreeImport>) => core.worktreeImport(p),
  diff: (p: { ws: string; uncommitted?: boolean; since?: string | boolean; tab?: string; noSpace?: boolean; path?: string; have?: string }) => (turnsSeen(p), p.since === true ? reviewDiff(p) : filesMod.diff(p.ws, p.uncommitted === true, typeof p.since === 'string' ? p.since : undefined, p.noSpace === true, p.path, p.have)), // have: the sig of the one it has: { same } while nothing moved (R153); path: that file's alone (U1: Review's Load diff); noSpace: Hide whitespace (-w), the text only // uncommitted: against HEAD (Changes' and Review's Uncommitted); since true: from your last review's mark (R11), a sha: only what changed after that commit of the branch (Changes' Since)
  reviewMark: (p: In<typeof reviewMark>) => reviewMark(p), // R11: Since I reviewed's mark, the user's
  baseBranches: (p: { ws: string }) => filesMod.baseBranches(p.ws), // Changes' base menu
  wsBase: (p: In<typeof filesMod.wsBase>) => filesMod.wsBase(p),
  stopGo: (p: In<typeof stopGo>) => stopGo(p), dayMore: (p: In<typeof dayMore>) => dayMore(p), wsCapRaise: (p: In<typeof wsCapRaise>) => wsCapRaise(p), // Needs you's Raise +$n and Continue on a workspace over its cap or today's (cap.ts)
  files: (p: { ws: string; project?: string; ignored?: boolean; under?: string; lines?: string }) => filesMod.files(p.ws, p.project, { ignored: p.ignored === true, ...(typeof p.under === 'string' && { under: p.under }), ...(typeof p.lines === 'string' && { lines: p.lines }) }),
  fileNew: (p: In<typeof filesMod.fileNew>) => filesMod.fileNew(p), fileMove: (p: In<typeof fileMove>) => fileMove(p), fileCopy: (p: In<typeof fileCopy>) => fileCopy(p), fileRm: (p: In<typeof fileRm>) => fileRm(p), wsRecap: (p: In<typeof wsRecap>) => wsRecap(p),
  fileRead: (p: In<typeof filesMod.fileRead>) => filesMod.fileRead(p),
  toolPic: (p: In<typeof toolPic>) => toolPic(p), // C11: a picture its agent read or took, for the Reader's tool line (showFile.ts)
  coverage: (p: In<typeof filesMod.coverage>) => filesMod.coverage(p), // F24
  fileSearch: (p: In<typeof filesMod.fileSearch>) => filesMod.fileSearch(p), // the finder's Text: git grep in the worktree
  fileSearchAll: (p: In<typeof filesMod.fileSearchAll>) => filesMod.fileSearchAll(p), // the finder's All in the project: each workspace's, grouped
  dbRead: (p: In<typeof filesMod.dbRead>) => filesMod.dbRead(p), // #1: a SQLite database's tables, a table's rows, a read-only query (db.ts)
  mcpShareLogs: (p: In<typeof mcpShareLogs>) => mcpShareLogs(p), // a shared MCP server's stderr, masked (Settings' Logs)
  mcpShareStats: (p: In<typeof mcpShareStats>) => mcpShareStats(p), // the shared MCP servers' status: running, calls, errors, mean time (Settings')
  mcpShareRestart: (p: In<typeof mcpShareRestart>) => mcpShareRestart(p), // a shared MCP server stopped and started again (Settings' Restart)
  mcpImport: (p: In<typeof mcpImport>) => mcpImport(p), // #6: the agents' own MCP servers, listed, then the picked ones copied into Settings' (sees.ts)
  sourceGuess: (p: In<typeof filesMod.sourceGuess>) => filesMod.sourceGuess(p), // F5: the Preview's picked element's likely files
  tabPath: (p: { tab: string; path: string }) => filesMod.tabPath(String(p.tab ?? ''), String(p.path ?? '')).then(path => ({ path })), // a terminal's relative path ⌘-clicked: where it is (the shell's folder now, up)
  imageRead: (p: In<typeof filesMod.imageRead>) => filesMod.imageRead(p), // a terminal link's picture anywhere on this Mac (its hover card)
  artifactList: (p: { ws: string }) => artifactsMod.artifactList(p.ws),
  artMark: (p: In<typeof artMarkMod.artMark>) => artMarkMod.artMark(p), botArtMark: (p: In<typeof artMarkMod.botArtMark>) => artMarkMod.botArtMark(p), artifactsFor: (p: In<typeof artifactsMod.artifactsFor>) => artifactsMod.artifactsFor(p), // F171: important or not; A24: laki_artifacts' list (an agent's, a bot's: no chats/, scratch/ or hidden one)
  artifactRm: (p: In<typeof artifactRm>) => artifactRm(p), artifactBack: (p: In<typeof artifactBack>) => artifactBack(p), artifactRead: (p: In<typeof artifactsMod.artifactRead>) => artifactsMod.artifactRead(p), // A24: its text
  botKeep: (p: In<typeof botWork.botKeep>) => botWork.botKeep(p), // A24: a bot's copy of a workspace's artifact
  linkPin: (p: In<typeof artifactsMod.linkPin>) => artifactsMod.linkPin(p), // a link pinned to a workspace's Links (the Reader's pin, its ⋯'s Pin a link…), or unpinned
  linkRm: (p: { ws: string; url?: string; from?: unknown }) => (notAgent(p, "take a kept link off (the user's, in the gallery)"), artifactsMod.linkRm(p.ws, String(p.url ?? ''))), // a kept link taken off (the gallery's right click)
  fileWrite: (p: In<typeof filesMod.fileWrite>) => filesMod.fileWrite(p),
  hunkUndo: async (p: In<typeof filesMod.hunkUndo>) => (r => (core.streakReset(p?.ws, 'a revert'), r))(await filesMod.hunkUndo(p)), // Changes' Revert: a hunk or lines of it, a whole file; hunkRedo is its Undo
  fileUndo: async (p: In<typeof filesMod.fileUndo>) => (r => (core.streakReset(p?.ws, 'a revert'), r))(await filesMod.fileUndo(p)),
  hunkRedo: (p: In<typeof filesMod.hunkRedo>) => filesMod.hunkRedo(p),
  skills: () => skills(),
  skillsDid: () => skillsDid ?? null, // the installed skills this version's start updated (Settings › Agent skill)
  skillAudit: () => skillAudit(), // Settings' skills audit: read only
  agentCommands: (p: In<typeof agentCommands>) => agentCommands(p), // the prompt boxes' / menu
  skillSet: (p: In<typeof skillSet>) => skillSet(p),
  prComment: (p: In<typeof prMod.prComment>) => prMod.prComment(p),
  prReview: (p: In<typeof prMod.prReview>) => prMod.prReview(p).then(r => (r.moved || reviewsMod.reviewSent(p.ws), r)),
  issueList: (p: In<typeof prMod.issueList>) => prMod.issueList(p),
  mergeText: (p: { ws: string }) => prMod.mergeBox(p.ws), prAct: (p: In<typeof prMod.prAct>) => prMod.prAct({ ws: p.ws, act: p.act, text: p.text, who: p.who, method: p.method, deleteBranch: p.deleteBranch, head: p.head, force: p.force === true, from: p.from }).then(r => (p.act === 'approve' && reviewsMod.reviewSent(p.ws), r)),
  mergeQueueStart: (p: In<typeof prMod.mergeQueueStart>) => prMod.mergeQueueStart({ wss: p.wss }), // the user's only (gates.ts AGENT_NO): each PR's project allows merging, its merge gates apply
  mergeQueueStop: (p: In<typeof prMod.mergeQueueStop>) => prMod.mergeQueueStop({ project: p.project }),
  usageDays: async () => (usageScan(true), void hostScan(), (async u => ({ ...u, ai: await aiUsage(Date.now() - u.keep * 864e5) }))(metersMod.usageDays())), // the Usage page: tokens and $ by day, agent, model and workspace (every chat on this Mac: the machine scan, kept as it is now, a new one when due), and Laki AI's by what made each call
  commits: (p: { ws: string }) => filesMod.commits(p.ws), // the side panel's Commits: what the branch adds, each pushed or not
  commitDiff: (p: { ws: string; sha: string }) => filesMod.commitDiff(p.ws, p.sha),
  copiedUpdate: (p: In<typeof copiedUpdate>) => copiedUpdate(p), // { ws, files? } | { project }: copied files the checkout changed, copied again (copied.ts)
  envMissing: (p: In<typeof envAct>) => envAct(p), // F119: { ws, act: add, skip or copy, file, key, value? }: a key the workspace's .env lacks (yours: the value goes to its file only)
  copiedKeys: (p: In<typeof copiedKeys>) => copiedKeys(p), // { ws, file }: an .env's keys that differ, by name
  prRerun: (p: In<typeof prMod.prRerun>) => prMod.prRerun({ ws: p.ws, ...(typeof p.check === 'string' && { check: p.check }) }), // { ws, check? }: a failed check's run again (none: every failed one)
  prDraft: (p: In<typeof prMod.prDraft>) => prMod.prDraft({ ws: p.ws, draft: p.draft === true }), // { ws, draft }: Convert to draft / Ready for review
  prLabels: (p: { ws: string }) => prMod.prLabels(p.ws),
  ghCard: (p: In<typeof prMod.ghCard>) => prMod.ghCard(p), // a GitHub PR's or issue's card: a link hovered in a terminal
  prLabel: (p: In<typeof prMod.prLabel>) => prMod.prLabel(p),
  prThreads: (p: { ws: string; all?: boolean }) => prMod.prThreads(p.ws, p.all === true), // all: everyone's comments (the full review's)
  prTalk: (p: { ws: string }) => prMod.prTalk(p.ws), // the PR's conversation and review summaries, everyone's
  prSay: (p: In<typeof prMod.prSay>) => prMod.prSay(p), // a comment on the PR's conversation, as you (the full review's GitHub tab)
  prThreadReply: (p: In<typeof prMod.prThreadReply>) => prMod.prThreadReply(p), // a reply on a review thread, as you (the side panel's GitHub tab)
  issueView: ({ from: _, ...p }: In<typeof prMod.issueView> & { from?: unknown }) => prMod.issueView(p), // #1: the side panel's Issue tab: the issue (or PR) it was started from
  issueComment: ({ from: _, ...p }: In<typeof prMod.issueComment> & { from?: unknown }) => prMod.issueComment(p), // …and a comment on it, as you
  // #8: a workspace's canvas (canvas.ts): its frames, put, removed, moved, kept as an artifact, exported, a frame's picture
  canvasRead: ({ from: _, ...p }: In<typeof canvasMod.canvasRead>) => canvasMod.canvasRead(p),
  canvasPut: ({ from: _, ...p }: In<typeof canvasMod.canvasPut>) => canvasMod.canvasPut(p),
  canvasRm: ({ from: _, ...p }: In<typeof canvasMod.canvasRm>) => canvasMod.canvasRm(p),
  canvasMove: ({ from: _, ...p }: In<typeof canvasMod.canvasMove>) => canvasMod.canvasMove(p),
  canvasKeep: ({ from: _, ...p }: In<typeof canvasMod.canvasKeep>) => canvasMod.canvasKeep(p),
  canvasExport: ({ from: _, ...p }: In<typeof canvasMod.canvasExport>) => canvasMod.canvasExport(p),
  canvasShot: ({ from: _, ...p }: In<typeof canvasMod.canvasShot>) => canvasMod.canvasShot(p),
  canvasComments: ({ from: _, ...p }: In<typeof canvasMod.canvasComments>) => canvasMod.canvasComments(p), canvasPins: ({ from: _, ...p }: In<typeof canvasMod.canvasPins>) => canvasMod.canvasPins(p), // F48: the user's pins, read; the panel's Comment mode
  prThreadResolve: (p: In<typeof prMod.prThreadResolve>) => prMod.prThreadResolve(p), // resolve or unresolve one, a reply first when given
  blame: (p: In<typeof filesMod.blame>) => filesMod.blame(p), // the full review's: a file's lines' commits, old (the base's) or new (the worktree's)
  fileWeb: (p: In<typeof filesMod.fileWeb>) => filesMod.fileWeb(p), // a file's page on origin's site, at the base or the branch
  prDiff: (p: { ws: string }) => prMod.prDiff(p.ws),
  prFile: (p: { ws: string; path: string; head?: string }) => prMod.prFile(p.ws, p.path, p.head), // a file at the PR's head (U2: the PR diff's own, head): the full review's expand arrows on PR #n
  prFiles: (p: { ws: string }) => prMod.prFiles(p.ws),
  prViewed: (p: In<typeof prMod.prViewed>) => prMod.prViewed(p),
  runPort: (p: In<typeof runPort>) => runPort(p), run: (p: In<typeof runAsked>) => runAsked(p), // F87: its port held: who, nothing started; // an agent's: its tab.new the agent's
  device: async (p: In<typeof device>) => device({ ...p, win: await windowAsk(p), ws: core.agentCaller((p as Params).from), tab: String(fromTab((p as Params).from) ?? '') }), // win: the window asked about, set here only; ws: an agent's picture in its own workspace's images/ (wrapBox.ts) // laki screen's: the iOS Simulator and apps' windows; an agent's look at a window asks you first
  sim: (p: In<typeof sim>) => sim(p), // the side panel's Simulator: iOS Simulators and Android (adb) devices
  cloudflared: (p: { ws?: string }) => remoteMod.cloudflared(p),
  modelStats: (p: In<typeof metersMod.modelStats>) => metersMod.modelStats(p), // A19: laki_model_stats (Usage › Models' numbers)
  aiCredits: () => aiCredits(), // Usage's OpenRouter part: credits left, the key's spend
  usage: (p: { now?: number } = {}) => Promise.all([usage(core.state.settings?.usage, usageWho(), p?.now, metersMod.statusLimits), quotaUsage(core.state.settings?.quotaSources, quotaToken, p?.now)]).then(([a, b]) => withForecast([...a, ...b], p?.now)), // claude's status line's, while fresh; a quota source's accounts after; left: each window's minutes to 100% (forecast.ts)
  quotaSourceSet: (p: In<typeof quotaSourceSet>) => quotaSourceSet(p), // Settings › Usage › Add a quota source: its token to the Keychain
  quotaSourceRm: (p: In<typeof quotaSourceRm>) => quotaSourceRm(p),
  // laki limits, laki_limits: usage's own cache and back-off (no request the status bar's ring wouldn't make), only the
  // agents the managed policy allows. Recording mode: no account names, unless the caller's workspace isn't a private one
  limits: async (p: { agent?: unknown; from?: { ws?: unknown; tab?: unknown } } = {}) => {
    const only = policy()?.agents
    const list = await usage(core.state.settings?.usage, usageWho().filter(w => (!p?.agent || w.agent === p.agent) && (!only || only.includes(w.agent))), undefined, metersMod.statusLimits)
    const ws = core.state.workspaces.find(w => w.id === core.agentCaller(p?.from))
    return core.state.settings?.recording && (!ws || phoneMod.hidden(ws)) ? list.map(u => ({ ...u, name: undefined, account: undefined })) : list
  },
  // #1 Use reset: one of an account's plan-limit resets (Codex's), on Laki's own card first whoever asks (accounts.ts)
  usageReset: (p: In<typeof usageReset>) => (only => (only && !only.includes(String(p?.agent)) ? Promise.reject(new Error(`your organization's policy doesn't allow ${String(p?.agent)}`)) : usageReset(p)))(policy()?.agents),
  accounts: () => accountViews().then(l => (process.platform === 'darwin' ? l.map(v => (v.agent === 'claude' ? { ...v, boxToken: boxTokenSaved(v.id), boxTokenAt: tokenSavedAt(v.id), boxSign: boxAccountState(v.id) } : v)) : l)),
  accountToken: (p: In<typeof claudeToken>) => claudeToken({ account: String(p.account ?? ''), token: p.token }).then(r => (core.changed(), r)), // R60: a claude account's setup-token: a consult's sandbox, a bot's
  accountTokenTest: (p: In<typeof consultMod.tokenTest>) => consultMod.tokenTest(p), // S50: its Test: one word from claude in a consult's sandbox
  accountAdd: (p: In<typeof accountAdd>) => accountAdd(p),
  accountSet: (p: In<typeof accountSet>) => accountSet(p),
  accountRm: (p: In<typeof accountRm>) => accountRm(p),
  accountLogin: (p: In<typeof core.accountLogin>) => core.accountLogin(p),
  agentUpdate: (p: In<typeof agentCliMod.agentUpdate>) => agentCliMod.agentUpdate(p), // A9: Settings' Versions (and the new-workspace page's warning on a model too new for claude): its update in a tab
  agentVersions: (p: In<typeof agentCliMod.agentVersions>) => agentCliMod.agentVersions(p),
  keptList: () => artifactsMod.keptList(), // C5: Artifacts of deleted workspaces
  artifactPick: (p: In<typeof artifactsMod.artifactPick>) => artifactsMod.artifactPick(p), // the prompt box's Artifacts…: every artifact's path on this Mac, its workspace's first
  keptRm: (p: In<typeof artifactsMod.keptRm>) => artifactsMod.keptRm(p),
  signIn: (p: In<typeof signIn>) => signIn({ tab: p.tab, act: p.act }),
  mcpSignIn: (p: In<typeof mcpSignIn>) => mcpSignIn({ tab: p.tab, name: p.name, act: p.act, agent: p.agent }), // an MCP server's band: Sign in (the agent's own login), Sign out (C37: its own logout), Dismiss
  mcpRelay: (p: In<typeof mcpRelay>) => mcpRelay(p), // #8: a host tab's sign-in link clicked: its callback caught here for the host
  keptOpen: (p: In<typeof artifactsMod.keptOpen>) => artifactsMod.keptOpen(p),
  dataBackup: (p: In<typeof backupMod.dataBackup>) => backupMod.dataBackup(p).then(r => (r.file && backupMod.weeklyOffer(r), r)), // laki backup: the user's data in a .tgz (dataBackup.ts); the weekly one offered once after
  stateRescue: (p: In<typeof backupMod.stateRescue>) => backupMod.stateRescue(p, () => shutdown()), // R6: what the last stop couldn't save: put back (the daemon restarts) or discarded
  dataRestore: (p: In<typeof backupMod.dataRestore>) => backupMod.dataRestore(p, () => shutdown()), beforeCopies: () => beforeCopies(), beforeMissed: () => (beforeMissed() ?? null), restoreDrop: () => backupMod.restoreDrop(), workRestore: (p: In<typeof workMod.workRestore>) => workMod.workRestore(p), workStart: (p: In<typeof workMod.workStart>) => workMod.workStart(p), // laki restore: dryRun says what changes; else staged, moved in as the daemon restarts
  // Settings › General › Sync, laki sync: settings, workflows and extensions through a private git repo (settingsSync.ts)
  syncStatus: (p: In<typeof syncMod.syncStatus>) => syncMod.syncStatus(p),
  syncSetup: (p: In<typeof syncMod.syncSetup>) => syncMod.syncSetup(p),
  syncRun: (p: In<typeof syncMod.syncRun>) => syncMod.syncRun(p),
  syncResolve: (p: In<typeof syncMod.syncResolve>) => syncMod.syncResolve(p),
  syncStop: () => syncMod.syncStop(), syncBack: (p: In<typeof syncMod.syncBack>) => syncMod.syncBack(p), // F97
  uninstall: (p: In<typeof uninstallMod.uninstall>) => uninstallMod.uninstall(p, () => shutdown()), // B3: Uninstall Laki's rows; run: removed (stop: the daemon too, now)
  cutOffGo: (p: In<typeof cutOffGo>) => cutOffGo(p), makingDo: (p: In<typeof makingDo>) => makingDo(p), wakeDismiss: (p: In<typeof wakeDismiss>) => wakeDismiss(p), // R303: the turns a restart cut off, Continue or Dismiss; { tab }: the Continue-after-sleep offer gone (its Continue or Dismiss)
  contextParts: (p: In<typeof contextParts>) => contextParts(p), // { tab }: what fills a claude tab's context (the context meter's What fills it)
  skillOpen: (p: In<typeof metersMod.skillOpen>) => metersMod.skillOpen(p), // B7: a skill a tab's chat loaded, its SKILL.md in the editor // A9: each agent CLI's version, the newest, how it updates
  tabAccount: (p: In<typeof core.tabAccount>) => core.tabAccount(p, true), accountMove: (p: In<typeof core.accountMove>) => core.accountMove(p),
  resources: () => resourcesMod.resources(),
  shareStart: (p: In<typeof remoteMod.shareStart>) => remoteMod.shareStart(p), // a tab's read-only page, for anyone with its link
  shareStop: (p: { tab: string }) => remoteMod.stopShares({ tab: core.resolveTarget(String(p.tab ?? '')).id }),
  // Resources' Stop for what the daemon runs (resources' others): Laki AI's ask, a tunnel, remote access, an extension's stream or agent
  resourceStop: (p: { key: string }) => {
    const k = String(p.key ?? '')
    const t = k.match(/^tunnel:(.+):(\d+)$/)
    if (k === 'ai') return aiStop()
    if (k === 'remote') return remoteMod.remoteStop()
    if (k === 'share') return remoteMod.stopShares()
    if (k === 'tunnel:named') return remoteMod.stopTunnels(undefined, true) // the permanent tunnels' one cloudflared: all of them
    if (k.startsWith('stream:')) return widgetStreamStop(k.slice(7))
    if (k.startsWith('term:')) return termStop(k.slice(5)) // K1: an extension's terminal
    if (k.startsWith('agent:')) return stopAgents(k.slice(6)) // an extension's agent runs
    if (t) return remoteMod.tunnelStop({ ws: t[1], port: Number(t[2]) })
    throw new Error(`nothing to stop called ${k}`)
  },
  sleepTick: (p: { now?: number }) => resourcesMod.sleepTick(p?.now), sleepIdle: () => resourcesMod.sleepIdle(), // tests move the clock; F277: Sleep all idle
  spareTick: (p: { peek?: unknown } = {}) => (!process.env.LAKI_TEST_PARENT ? undefined : p?.peek ? { making: core.spareBusy() } : core.spareTick()), // tests': the tick now, or how many are being made
  archiveIdleTick: (p: { now?: number }) => prMod.archiveIdleTick(process.env.LAKI_TEST_PARENT ? p?.now : undefined), // tests move the clock; nobody else: a far-off now would archive every clean worktree
  longTurnTick: (p: { now?: number }) => longTurnTick(p?.now), // tests move the clock
  longStop: (p: In<typeof longStop>) => longStop(p), // { tab }: a long turn's notification's Stop
  tabSleep: (p: { tab: string; from?: unknown }) => resourcesMod.sleepNow(p.tab), // A18: an agent's own helpers only (rpcGates agentNo)
  load: () => resourcesMod.loadNow(), // #1: laki load: the Mac's memory pressure and load now, a level while either is up
  machineFree: (p: { disk?: boolean } = {}) => resourcesMod.machineFree(p), // the status bar's free memory and disk (a Terminals workspace's)
  tabWake: (p: { tab: string }) => resourcesMod.wake(p.tab), // a pane already on it: a look doesn't attach again
  tunnelStart: async (p: In<typeof remoteMod.tunnelStart>) => (await exposeAsk(p), remoteMod.tunnelStart(p)), // S7: an agent's asks you, unless the project says who
  tunnelStop: (p: In<typeof remoteMod.tunnelStop>) => remoteMod.tunnelStop(p),
  tunnelCheck: (p: In<typeof remoteMod.tunnelCheck>) => remoteMod.tunnelCheck(p), // Settings › Tunnels: is the named tunnel ready
  ship: (p: Parameters<typeof shipMod.ship>[2] & { ws: string; message: string }) => shipMod.ship(p.ws, p.message, { force: p.force === true, from: p.from, ...((p.allowSecrets === true || Array.isArray(p.allowSecrets)) && { allowSecrets: p.allowSecrets === true || p.allowSecrets.map(String) }), ...((p.allowHooks === true || p.allowHooks === 'skip') && { allowHooks: p.allowHooks }), ...(Array.isArray(p.files) && { files: p.files.map(String) }), ...(p.hunks !== undefined && { hunks: p.hunks }), ...(typeof p.title === 'string' && { title: p.title }), ...(typeof p.body === 'string' && { body: p.body }), draft: p.draft === true, ...(typeof p.base === 'string' && { base: p.base }), ...(Array.isArray(p.reviewers) && { reviewers: p.reviewers.map(String) }), ...(typeof p.mode === 'string' && { mode: p.mode }), ...(typeof p.proof === 'boolean' && { proof: p.proof }), ...(p.walk === true && { walk: true }), ...(p.close === false && { close: false }) }),
  shipDraft: (p: { ws: string }) => shipMod.shipDraft(p.ws),
  shipBody: (p: In<typeof shipMod.shipBody>) => shipMod.shipBody(p), // Update description: a draft against the PR's body, or put on it
  shipDraftAi: (p: In<typeof shipDraftAi>) => shipDraftAi(p), // the Ship sheet's ✨ Draft from diff
  screen: async (p: { target: string; lines?: number; by?: string; all?: boolean; reply?: boolean; full?: boolean; offset?: number; from?: unknown }) => (await crossAsk(p, 'screen'), p.reply === true ? screenReply(p.target, p.lines, p.by, { full: p.full === true, ...(Number.isFinite(p.offset) && { offset: Number(p.offset) }) }) : core.screen(p.target, p.lines, p.by, p.all === true)), // reply: its whole last answer (reply.ts)
  input: async (p: { tab: string; data: string; from?: unknown }, c) => (stringOnly(p.data, 'data'), await crossAsk(p, 'send', p.tab, p.data), unansweredHeard(p.tab), escBy(p), typed(p, String(p.tab), p.data), warmTyped(p.tab), typeof p.data === 'string' && !p.data.includes('\x1b') && core.touched(p.tab, p.from), core.input(p.tab, p.data, c)),
  resize: (p: { tab: string; cols: number; rows: number }, c) => core.resize(p.tab, p.cols, p.rows, c),
  view: (p: Parameters<typeof core.setView>[1], c) => c && (core.setView(c, p), looked(c, p), alertsSeen(c), !c.remote && p?.focused && core.envAgain()), // the Keychain unlocked meanwhile: what it didn't give at start
  detach: (p: { tab: string }, c) => c && core.sessions.get(p.tab)?.detach(c),
  watchLimits: (p: { now?: number }) => core.watchLimits(p.now), // tests move the clock
  scheduleSet: ({ from, madeBy: _, ...p }: In<typeof scheduleMod.scheduleSet>) => {
    if (core.agentCaller(from) && scheduleMod.botTask(p)) throw new Error("an agent can't make or change a task that asks a bot or reports to one: the user does")
    return scheduleMod.scheduleSet(core.agentCaller(from) ? { ...p, on: false, ...(!p.id && { madeBy: core.agentTab(from)?.id }) } : p)
  }, // an agent's: off, until you turn it on (M5); a new one's maker (#5 Report to's default), never the caller's to say
  scheduleRm: async (p: { id: string; dependents?: 'off'; from?: unknown }) => (await rmAsk(p, `remove the scheduled task ${String(p.id ?? '')}`, 'It runs no more.'), scheduleMod.scheduleRm(p.id, p.dependents)),
  scheduleTestCheck: (p: In<typeof scheduleMod.scheduleTestCheck>) => scheduleMod.scheduleTestCheck(p), // W18: Schedules' Test check
  scheduleHooks: (p: In<typeof scheduleMod.scheduleHooks>) => scheduleMod.scheduleHooks(p), // X50: the hooks its workspace runs, read (never run), for the form's table
  scheduleTestOnlyIf: (p: In<typeof scheduleMod.scheduleTestOnlyIf>) => scheduleMod.scheduleTestOnlyIf(p), // W3: Schedules' Test now (gates.ts: the user's)
  scheduleTrust: (p: In<typeof scheduleMod.scheduleTrust>) => scheduleMod.scheduleTrust(p), // its check's changed files looked at, then trusted (the user's)
  scheduleRun: (p: { id: string; from?: unknown }) => (notAgent(p, 'run a scheduled task now'), scheduleMod.scheduleRun(p.id)),
  scheduleCopy: (p: { id: string }) => scheduleMod.scheduleCopy(p?.id), // Duplicate: off, … (copy), no runs
  scheduleSkip: (p: In<typeof scheduleMod.scheduleSkip>) => scheduleMod.scheduleSkip({ id: String(p?.id ?? ''), ...(p?.off === true && { off: true }) }), // Skip next run (off: undo)
  scheduleTick: (p: { now?: number }) => scheduleMod.scheduleTick(p.now), // tests move the clock
  eventTick: (p: { now?: number }) => scheduleMod.eventTick(p.now), // T4: tasks on events
  scheduleFail: (p: In<typeof scheduleMod.scheduleFail>) => scheduleMod.scheduleFail(p), scheduleRelease: (p: In<typeof scheduleMod.scheduleRelease>) => (notAgent(p, "start a fork's held run (the user does: Run it)"), scheduleMod.scheduleRelease(p)),
  replyOwed: (p: In<typeof scheduleMod.replyOwed>) => scheduleMod.replyOwed(p), pendingTick: (p: { now?: number }) => scheduleMod.pendingTick(p.now),
  remoteStart: (p: In<typeof remoteMod.remoteStart>) => remoteMod.remoteStart(p),
  stateOwn: () => core.view(), // S3: the whole view, its secrets too (laki remote's link, a profile's env): yours only; state's is masked
  remoteStop: () => remoteMod.remoteStop(),
  remoteCheck: () => remoteMod.remoteCheck(), // D8: Settings' Check: its address reached from outside now (Tailscale: tailscale status)
  presence: (p: In<typeof phoneMod.presenceSet> & { slept?: unknown }) => (scheduleMod.awayCheck(p), flowSlept(p.slept), wakeMark(p.slept), phoneMod.presenceSet(p)), // #1: the app's powerMonitor: idle seconds and the lock, for holding phone pushes at the Mac (phone.ts); a wake's slept (when it slept): away and back's tasks (schedule.ts awayCheck)
  screenLock: (p: In<typeof remoteMod.screenLock>) => remoteMod.screenLock(p), // D9: the app's powerMonitor: the Mac locked (true) or unlocked; remote access follows it (settings.remoteWhen)
  remoteLog: (p: { n?: number }) => activityList(Math.min(1000, Math.max(1, Number(p?.n) || 200))), // D9: what was done remotely, newest first
  agentLog: (p: { ws: string }) => agentLogOf(core.findWs(String(p?.ws ?? '')).id), // what its agents did through Laki, newest first (agentLog.ts)
  // safe mode's banner (safe.ts): without, a suspect turned off first (an extension, a workflow, a task); then all of
  // it starts again now: due tasks, later starts, extensions' fetches (workflows: flowTick's next)
  safeOff: (p: { without?: { kind?: unknown; id?: unknown; source?: unknown; project?: unknown }; now?: number }) => {
    const w = p?.without
    if (w && typeof w.id === 'string') {
      if (!['extension', 'task', 'workflow'].includes(String(w.kind))) throw new Error(`no suspect ${String(w.kind)}`)
      try {
        if (w.kind === 'extension') widgetSet({ id: w.id, on: false })
        else if (w.kind === 'task') scheduleMod.scheduleSet({ id: w.id, on: false })
        else flowPause({ id: w.id, source: w.source as never, project: typeof w.project === 'string' ? w.project : undefined, on: false }, 'turned off in safe mode')
      } catch (e) {
        if (!/^no (widget|scheduled task|workflow) /.test((e as Error).message)) throw e // gone since: nothing to turn off
      }
    }
    if (!safeLeave()) return { on: false }
    core.changed()
    void scheduleMod.scheduleTick(p.now).then(() => scheduleMod.pendingTick(p.now)).catch(e => log('safeOff', e))
    widgetTick()
    return { on: false }
  },
  agentCalls: () => agentCalls(), // what agents call: the last 7 days per method (calls, refused, errors, the last error), the tools none of whose methods they called (toolDays.ts); the user's
  prCosts: (p: In<typeof metersMod.prCosts>) => metersMod.prCosts(p), // Usage's cost per merged PR, for days
  wsSpend: (p: In<typeof metersMod.wsSpend>) => metersMod.wsSpend(p), // where a workspace's tokens went (shared/spend.ts): the user's; an agent's for its own workspace (agentNo)
  ownWork: () => ownWork(), // Settings › Resources › Laki's own work: the programs it started, this hour and the last (toolStop.ts)
  diskUsage: (p: { again?: unknown; from?: unknown } = {}) => resourcesMod.diskUsage({ again: p?.again === true }), // Settings › Resources › Disk, laki doctor --disk (kept 10 minutes)
  diskTidy: (p: In<typeof resourcesMod.diskTidy>) => resourcesMod.diskTidy(p ?? {}), // its four ways to make room (build: #2); dry: what would go
  branchTidy: ({ from: _, ...p }: In<typeof branchTidy> & { from?: unknown }) => branchTidy(p), // Settings › Resources › Disk: Laki's merged branches with no workspace; dry: the list
  gitTidy: ({ from: _, ...p }: In<typeof gitTidyMod.gitTidy>) => gitTidyMod.gitTidy({ project: p.project, asked: true }), // B8: Tidy now (the Disk page): the user's
  gitTidyTick: (p: { now?: number }) => gitTidyMod.gitTidyTick(process.env.LAKI_TEST_PARENT ? p?.now : undefined), // weekly per project; tests move the clock
  ticketMint: (p: In<typeof ticketMint>) => ticketMint(p), // Touch ID's (shared/confirm.ts): main's own process only, after the prompt (call())
  remotePair: () => remoteMod.remotePair(), // D3: Add a device
  remoteDeviceRm: (p: In<typeof remoteMod.remoteDeviceRm>) => remoteMod.remoteDeviceRm(p), // Revoke, Revoke all, Forget devices
  remoteDeviceSet: (p: In<typeof remoteMod.remoteDeviceSet>) => remoteMod.remoteDeviceSet(p), // D7: a device's Answer only
  // D6: a paired device's passkey (its page's only: c.device), set up just after pairing, then the unlock of each of
  // its pages (a challenge, then the signature or the PIN), which opens that connection (unlocked)
  passkeyOptions: (_p: { from?: unknown }, c) => remoteMod.passkeyOptions(devOf(c)),
  passkeyRegister: (p: Parameters<typeof remoteMod.passkeyRegister>[1], c) => remoteMod.passkeyRegister(devOf(c), p),
  passkeyChallenge: (_p: { from?: unknown }, c) => remoteMod.passkeyChallenge(devOf(c)),
  passkeyUnlock: (p: Parameters<typeof remoteMod.passkeyUnlock>[1], c) => remoteMod.passkeyUnlock(devOf(c), p) && unlocked(c!),
  passkeyPin: (p: { pin?: unknown } | undefined, c) => remoteMod.passkeyPin(devOf(c), p?.pin, { ip: c?.ip }) && unlocked(c!), // ip: its wrong ones' address, as /pin's (D5)
  pushSub: (p: { sub?: unknown; off?: unknown }, c) => pushSub(sockDevice(c), p ?? {}), // M4: this device's Web Push, sealed (pwa.tsx)
  remoteTick: (p: { now?: number }) => remoteMod.remoteTick(p.now), // tests move the clock
  archivedTidy: (p: { now?: number }) => archiveMod.archivedTidy(p.now), // tests move the clock
  archivedKeep: (p: In<typeof archiveMod.archivedKeep>) => archiveMod.archivedKeep(p), // R8: the notice's Keep: archivedDays again from now
  laterAdd: (p: In<typeof laterMod.laterAdd>) => laterMod.laterAdd(p), // Send later (⌘L): kept here, sent by laterTick
  laterSet: (p: In<typeof laterMod.laterSet>) => laterMod.laterSet(p),
  laterRm: (p: In<typeof laterMod.laterRm>) => laterMod.laterRm(p),
  csKeep: (p: In<typeof archiveMod.csKeep>) => archiveMod.csKeep(p), // Needs you: an archived codespace started and stopped, GitHub's retention over again
  shareTick: (p: { now?: number }) => remoteMod.shareTick(p.now),
  tunnelTick: (p: { now?: number }) => remoteMod.tunnelTick(p.now), // tests move the clock
  widgetRender: (p: In<typeof widgetRender>) => widgetRender(p), widgetFace: (p: In<typeof widgetFace>) => widgetFace(p), widgetContext: (p: In<typeof widgetContext>) => widgetContext(p), // F126
  widgetSet: (p: In<typeof widgetSet>) => widgetSet(p),
  widgetLogs: (p: In<typeof widgetLogs>) => widgetLogs(p), // the Logs tab (every 2 s, from its cursor), laki widget logs, MCP's laki_extension_logs
  widgetLog: (p: In<typeof widgetLog>) => widgetLog(p), // laki widget log, a JS page's laki.log: nothing while its log is off
  widgetLogClear: async (p: In<typeof widgetLogClear> & { from?: unknown }) => (await rmAsk(p, `clear the extension ${String(p.id ?? '').slice(0, 80)}'s log`, "Its log goes: it can't be brought back."), widgetLogClear(p)), // the Logs tab's Clear; an agent's asks you
  widgetFull: (p: In<typeof widgetFull>) => widgetFull(p), // S10: a file the turn-on sheet cut, whole (Turn on waits for it)
  widgetWhat: (p: { id: string }) => widgetWhat(String(p.id)), // what turning one on runs, in words, and its files' hash (widgetSet's seen): laki widget what, the turn-on sheet
  widgetRun: (p: In<typeof widgetRun>) => widgetRun(p),
  widgetRm: async (p: In<typeof widgetRm>) => (await rmAsk(p, `delete the extension ${String(p.id ?? '').slice(0, 80)}`, 'It goes to the trash (laki widget trash): it can be restored from there.'), (r => (aiForget(`widget:${p.id}`), r))(await widgetRm(p))), // Settings' Delete: to the trash (Undo: widgetRestore); never MCP's nor Laki AI's; its studio chat with it, once it's gone
  widgetRestore: (p: In<typeof widgetRestore>) => widgetRestore(p), // Undo of a delete, laki widget restore
  widgetTrash: () => widgetTrash(), // laki widget trash
  widgetUndo: ({ from, ...p }: In<typeof widgetUndo>) => widgetUndo({ ...p, agent: !!core.agentCaller(from) }), // the studio's Undo and Undo to here
  widgetInstall: (p: In<typeof widgetInstall>) => widgetInstall(p), widgetUpdate: (p: In<typeof widgetUpdate>) => widgetUpdate(p), widgetExport: (p: In<typeof widgetExport>) => widgetExport(p), widgetRemix: (p: In<typeof widgetRemix>) => widgetRemix(p), // F300; Remix: a copy of any one, yours, Laki AI may change it
  widgetSlug: (p: In<typeof widgetSlug>) => widgetSlug(p), // the studio's first ask: a new one's id
  studioChats: () => studioChats(), // the studio's chats, newest first: the app shows where you left off
  studioChatRm: (p: In<typeof studioChatRm>) => studioChatRm(p),
  widgetAction: (p: In<typeof widgetAction>) => widgetAction(p),
  widgetReload: () => widgetReload(),
  widgetFiles: (p: In<typeof widgetFiles>) => widgetFiles(p),
  widgetFileSave: (p: In<typeof widgetFileSave>) => widgetFileSave(p),
  widgetWrite: ({ from, by, chat, ...p }: In<typeof widgetWrite> & { by?: string; chat?: string }) => widgetWrite({ ...p, agent: by !== 'ai' || !!core.agentCaller(from), page: by === 'ai' && chat === `widget:${p.id}`, who: writerOf(by, chat, from) }), // Laki AI's (aiRpc's by and chat) and MCP's: a new one saved off; agent: any other writer (an agent's tab, an MCP client outside Laki); page: Laki AI in its page's chat, the user's
  widgetTick: (p: { now?: number }) => widgetTick(p.now), // tests move the clock
  factsTick: () => factsTick(), // tests: workspace facts read now
  widgetTrashTidy: (p: { now?: number }) => widgetTrashTidy(p.now), // tests move the clock
  widgetPush: (p: In<typeof widgetPush>) => widgetPush(p),
  widgetEmit: async (p: In<typeof widgetEmit>) => (await crossAsk(p, 'emit'), widgetEmit(p)), // laki widget emit, MCP's laki_extension_emit: custom.<name>; an agent's into another workspace asks first (#3)
  widgetEvents: () => widgetEvents(), // laki widget events: the last 50, what each reached
  widgetTools: (p: { ws?: string }) => widgetTools({ ws: p.ws }), // ws: the caller's workspace (a repo's only in its project's)
  widgetToolCall: (p: In<typeof widgetToolCall>) => widgetToolCall(p),
  widgetToolAnswer: (p: In<typeof widgetToolAnswer>) => widgetToolAnswer(p),
  widgetGrantRm: (p: In<typeof widgetGrantRm>) => widgetGrantRm(p), gateStop: (p: In<typeof gateStop>) => gateStop(p), // F127
  widgetRuns: (p: In<typeof widgetRuns>) => widgetRuns(p), // the inspector's Runs, Env, fixtures; laki widget dev's lines
  widgetTerm: (p: In<typeof widgetTerm>) => widgetTerm(p), // K1: a term element's live terminal, started as a window shows it
  widgetStore: (p: In<typeof widgetStore>) => widgetStore(p), // M1: an extension's own store: a JS page's laki.store, laki widget store
  widgetAnnotations: (p: In<typeof widgetAnnotations>) => widgetAnnotations(p), // P6: a workspace's notes on diff lines from its on extensions
  widgetMock: (p: In<typeof widgetMock>) => widgetMock(p), // the inspector's sample data: by hand or a fixture, off
  widgetDev: (p: In<typeof widgetDev>) => widgetDev(p), // laki widget dev: link, unlink, list
  widgetNew: (p: In<typeof widgetNew>) => widgetNew(p), // laki widget new, Settings › Extensions › New ▾: a starter, yours, on
  widgetFromTerm: (p: In<typeof widgetFromTerm>) => widgetFromTerm(p), // C1: a shell tab's Make a tile from this command: yours, off
  widgetCheck: (p: In<typeof widgetCheck>) => widgetCheck(p), // laki widget check, the inspector's Check (run: its fetch once), MCP's (never runs)
  // T14: notes' params typed (each its function's): rpc('noteGet', { idd }) fails the typecheck
  noteList: (p: In<typeof noteList>) => noteList(p), // notes: notes.ts
  noteGet: (p: In<typeof noteGet>) => noteGet(p),
  noteNew: (p: In<typeof noteNew>) => noteNew(p),
  noteSave: (p: In<typeof noteSave>) => noteSave(p),
  noteRm: async (p: In<typeof noteRm>) => (core.agentCaller(p.from) && (await rmAsk(p, 'delete a note of yours', `${String((() => { try { return noteGet(p)?.title } catch {} })() || p.id || '').slice(0, 120)}: it goes to the trash for 30 days.`)), noteRm(p)), // S5: an agent's asks you
  noteRestore: (p: In<typeof noteRestore>) => noteRestore(p), // the newest of it in the trash, back (Notes' Undo)
  noteUpload: (p: In<typeof noteUpload>) => noteUpload(p),
  noteFile: (p: In<typeof noteFile>) => noteFile(p),
  todoListGet: () => todoListGet(), // To-dos: notes.ts
  todoListSave: (p: In<typeof todoListSave>) => todoListSave(p),
  planList: (p: In<typeof planList>) => planList(p), // specs and brainstorms: plans.ts
  planNew: (p: In<typeof planNew>) => planNew(p), planPromote: (p: In<typeof planPromote>) => planPromote(p), // F69
  planCopy: (p: In<typeof planCopy>) => (r => ({ ...r, ...(r.kind === 'spec' && { prompt: specPrompt(r) }) }))(planCopy(p)), // A23: a page into a project's specs (a bot's own, or the window's)
  planGet: (p: In<typeof planGet>) => planGet(p),
  planSave: async (p: In<typeof planSave> & { from?: unknown }) => (await rmAsk(p, `overwrite the ${p.kind === 'brainstorm' ? 'brainstorm' : 'spec'} ${String(p.slug ?? '').slice(0, 80)}`, "Its README.md is written over with what the agent sends, and laki plan edit's undo goes."), planSave(p)), // the editor's save; an agent's asks you (laki plan write and edit are its own)
  planFile: (p: In<typeof planFile>) => planFile(p), planFilePath: (p: In<typeof planFilePath>) => planFilePath(p),
  planUpload: (p: In<typeof planUpload>) => planUpload(p),
  planWrite: (p: In<typeof planWrite>) => planWrite(p), // MCP's and Laki AI's laki_plan_write: never the editor's own files
  planEdit: (p: In<typeof planEdit>) => planEdit(p), // laki_plan_edit: the spec or brief itself, undone by planUndo
  planUndo: (p: In<typeof planUndo>) => planUndo(p),
  planFileRm: async (p: In<typeof planFileRm>) => {
    await rmAsk(p, `delete ${String(p.path ?? '').slice(0, 80)} from the ${p.kind === 'brainstorm' ? 'brainstorm' : 'spec'} ${String(p.slug ?? '').slice(0, 80)}`, "The file goes: it can't be brought back.") // S5: an agent's asks you
    planFileRm(p)
  },
  planRm: async (p: In<typeof planRm> & { name?: string }) => {
    await rmAsk(p, `delete the ${p.kind === 'brainstorm' ? 'brainstorm' : 'spec'} ${String(p.slug ?? p.name ?? '').slice(0, 80)}`, "Its folder and its chat go: it can't be brought back.") // S5: an agent's asks you
    const chat = planChat({ ...p, project: core.findProject(p.project).id }) // chats are by the project's id
    planRm(p) // the app's Delete, after its confirm: never MCP's nor Laki AI's; its chat goes too
    aiForget(chat)
  },
  chatRead: (p: In<typeof chatWithApps>) => chatWithApps(p), // Reader view: meters.ts, with its MCP Apps (mcpApps.ts)
  chatSearch: (p: In<typeof metersMod.chatSearch>) => metersMod.chatSearch(p), // Search chats: every chat Laki knows (meters.ts)
  omniSearch: (p: In<typeof omniSearch>) => omniSearch(p), // ⌥⌘F's All: chats, notes, specs, live diffs (omni.ts)
  // laki events (widgetEvents.ts eventsWait): Laki's events as extensions get them, long-polled (wait: 25 s at most). An
  // agent's tab: its own workspace's only; Recording mode: no private workspace's (anyone's); remote access: none
  events: (p: { from?: unknown; ws?: unknown; type?: unknown; after?: number; wait?: unknown } | undefined) => {
    const own = core.agentCaller(p?.from)
    const veil = !!core.state.settings?.recording
    const hid = (id?: string) => (w => !!w && (!!w.private || !!core.state.projects.find(x => x.id === w.project)?.private))(id ? core.state.workspaces.find(x => x.id === id) : undefined)
    const list = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean) : typeof v === 'string' && v ? v.split(',').map(s => s.trim()).filter(Boolean) : undefined)
    const ws = list(p?.ws)?.map(r => core.findWs(r).id)
    return eventsWait({ after: Number.isInteger(p?.after) ? p?.after : undefined, ws, type: list(p?.type), wait: Math.max(0, Math.min(25, Number(p?.wait) || 0)) * 1000, ok: id => (own ? id === own : true) && !(veil && hid(id)) })
  },
  // laki mcp's subscribed resources (core.ts viewWait): a number that moves as the view may have, long-polled (wait: 25 s
  // at most); then it reads the view as it may (state)
  viewTick: (p: { after?: number; wait?: number; on?: string }) => core.viewWait(Number.isInteger(p?.after) ? p.after! : -1, Math.max(0, Math.min(25, Number(p?.wait) || 0)) * 1000, p?.on === 'tools' ? 'tools' : 'view'),
  mcpAppCall: (p: In<typeof mcpAppCall>) => mcpAppCall(p), // an MCP App's own tool call, once you allowed it
  chatStep: (p: In<typeof metersMod.chatStep>) => metersMod.chatStep(p), bgOutput: (p: In<typeof metersMod.bgOutput>) => metersMod.bgOutput(p), // the Reader's chips: a background task's output
  checkAgain: (p: In<typeof checkAgain>) => checkAgain(p), tryStronger: (p: In<typeof tryStronger>) => tryStronger(p), // Done means checked: verify.ts; A231
  secondOpinion: (p: In<typeof runSecondOpinion>) => runSecondOpinion(p), // another agent's read-only review of a diff: verify.ts
  opinionLast: (p: In<typeof opinionLast>) => opinionLast(p), // the workspace's last one, kept, and whether its diff changed since; sent: mark findings sent
  goalSet: ({ from: _, ...p }: In<typeof goalSet>) => goalSet(p), // A1b: a goal Laki runs for an agent with no /goal (verify.ts); the user's
  goalClear: ({ from: _, ...p }: In<typeof goalClear>) => goalClear(p),
  proofShot: (p: In<typeof proofShot>) => proofShot(p), // the Proof card's screenshot: the app's Preview
  testProve: (p: In<typeof testProve>) => testProve(p), // F112
  checkOne: (p: In<typeof checkOne>) => checkOne(p), // F122: { ws, tests: [{ name, file }] }: tests its last check found failing, each alone
  checkStop: (p: In<typeof checkStop>) => checkStop(p),
  flowList: (p: In<typeof flowList>) => flowList(p), // workflows: workflow.ts
  flowSave: ({ caller, ...p }: In<typeof flowSave> & { caller?: { ws?: unknown; tab?: unknown } }) => flowSave(core.agentCaller(caller) ? { ...p, by: 'agent' } : p), // an agent's tab: marked, never trusted
  flowTrust: ({ caller, ...p }: In<typeof flowTrust> & { caller?: { ws?: unknown; tab?: unknown } }) => { // the editor's Allow: a project's workflow as the sheet showed it; never an agent's (it'd let its own file run)
    if (core.agentCaller(caller)) throw new Error("an agent can't trust a workflow: it's the user's (ask them)")
    return flowTrust(p)
  },
  flowPause: ({ caller, ...p }: In<typeof flowPause> & { caller?: { ws?: unknown; tab?: unknown } }) => { // Turn on again (or pause): the user's; an agent's would let a failing one start itself again
    if (core.agentCaller(caller)) throw new Error("an agent can't pause or turn on a workflow: it's the user's (ask them)")
    return flowPause(p)
  },
  flowRm: ({ caller, ...p }: In<typeof flowRm> & { caller?: { ws?: unknown; tab?: unknown } }) => flowRm(core.agentCaller(caller) ? { ...p, by: 'agent' } : p), // the app's Delete: to the trash, a toast's Undo is flowRestore; an agent's: back as an agent's
  flowRestore: ({ caller, ...p }: In<typeof flowRestore> & { caller?: { ws?: unknown; tab?: unknown } }) => flowRestore(core.agentCaller(caller) ? { ...p, by: 'agent' } : p), // an agent's: marked its own, as its save is
  flowTrash: () => flowTrash(), // laki flow trash
  flowTrashTidy: (p: { now?: number }) => flowTrashTidy(p.now), // tests move the clock
  wsTrashList: () => wsTrashList(), // Settings › Resources › Deleted workspaces
  wsFilesBack: (p: In<typeof core.wsFilesBack>) => core.wsFilesBack(p), // R115: files a Restore couldn't put back, tried again; dismiss: its card goes
  wsTrashRestore: (p: In<typeof wsTrashRestore>) => wsTrashRestore(p), // its Restore, the delete toast's Undo
  wsTrashRm: (p: In<typeof wsTrashRm>) => wsTrashRm(p), // its Delete, Delete all
  wsTrashTidy: (p: { now?: number }) => wsTrashTidy(p.now), // tests move the clock
  // test/helpers.ts shared(): one daemon for a test file, each test's world as it started (state.json's: no projects,
  // workspaces, tabs, schedules; its settings). ponytail: what modules keep in memory (alerts, scans' caches) stays
  prScans: (p: In<typeof prMod.scansEnded>) => prMod.scansEnded(p), testReset: async () => {
    if (!BORN) throw new Error("a test's daemon only")
    for (const t of [...core.state.tabs])
      try {
        core.closeTab(t.id)
      } catch (e) { log(`testReset ${t.id}: ${(e as Error).message}`) }
    for (const w of core.state.workspaces.filter(w => w.kind === 'worktree')) await core.wsRm(w.id).catch(e => log(`testReset ${w.id}: ${(e as Error).message}`))
    for (const k of Object.keys(core.state)) delete (core.state as Record<string, unknown>)[k]
    Object.assign(core.state, structuredClone(BORN)), freshDrop('')
    core.save()
    core.changed()
  },
  saveRetry: () => ({ files: filesRetry() /* R192 */, saved: core.saveNow(), ...(core.saveErrNow() && { error: core.saveErrNow() }), ...(core.diskFullNow() && { diskFull: core.diskFullNow() }) }), // the window's Retry save: state.json now
  saveBurst: async (p: { n?: number; same?: boolean }) => { // a test's: n saves in a row (same: nothing changed), the writes they made (stateSave.ts' debounce), the thread's longest hold meanwhile
    if (!inRig()) throw new Error("a test's daemon only")
    const was = saveWrites()
    if (!p.same) Object.assign(core.state, { burst: performance.now() })
    for (let i = 0; i < Math.min(Number(p.n) || 100, 10_000); i++) core.save()
    let held = 0
    for (let t = performance.now(), end = t + SAVE_MS * 3; t < end; ) await new Promise(r => setTimeout(r, 2)), (held = Math.max(held, performance.now() - t)), (t = performance.now())
    return { writes: saveWrites() - was, held }
  },
  flowHistory: (p: In<typeof flowHistory>) => flowHistory(p), // the editor's History…: its versions, or one's text (at)
  flowRevert: ({ caller, ...p }: In<typeof flowRevert> & { caller?: { ws?: unknown; tab?: unknown } }) => flowRevert(core.agentCaller(caller) ? { ...p, by: 'agent' } : p), // #14: an agent's is its save: marked, never trusted
  flowStart: ({ caller, ...p }: In<typeof flowStart> & { caller?: { ws?: unknown; tab?: unknown } }) => flowStart(core.agentCaller(caller) ? { ...p, by: 'agent', editor: false } : p), // the CLI in an agent's tab is an agent's start
  flowEvent: ({ caller, ...p }: In<typeof flowEvent> & { caller?: { ws?: unknown; tab?: unknown } }) => flowEvent(core.agentCaller(caller) ? { ...p, by: 'agent', editor: false, agent: core.callerAgent(caller) } : p), // tried as if on an event: an agent's try is an agent's event
  flowStop: async (p: In<typeof flowStop> & { from?: unknown }) => (await runAsk(p, 'stop'), flowStop(p)),
  flowHold: (p: In<typeof flowHold>) => (p?.on === false && notAgent(p, 'resume a workflow run the user paused'), flowHold(p)), // Pause after this block (on: true), Resume (on: false): the user's
  flowFirst: (p: In<typeof flowFirst>) => (notAgent(p, 'move a workflow run ahead of the queue'), flowFirst(p)), // Run First: a queued run goes next
  flowAnswer: (p: In<typeof flowAnswer>) => (notAgent(p, "answer a workflow's question"), flowAnswer(p)),
  flowPreAnswer: (p: In<typeof flowPreAnswer>) => (notAgent(p, "answer a workflow's question"), flowPreAnswer(p)), // X41: the next ask's, early (a bubble's Next)
  flowTest: (p: In<typeof flowTest>) => flowTest(p), // the inspector's Test: one AI call, decision or webhook, alone
  flowGet: (p: In<typeof flowGet>) => flowGet(p),
  flowTrace: (p: In<typeof flowTrace>) => flowTrace(p),
  flowTrustDiff: (p: In<typeof flowTrustDiff>) => flowTrustDiff(p), // the trust sheet: what you allowed and what's there now; the user's
  flowForget: async (p: In<typeof flowForget> & { from?: unknown }) => (await runAsk(p, 'delete'), flowForget(p)),
  flowTick: (p: { now?: number; slept?: number }) => flowTick(p.now, p.slept), // tests move the clock (W24: and sleep)
  flowExport: (p: In<typeof flowExport>) => flowExport(p), // W10: a workflow as a clean file to share: its text, what changed, the inputs
  flowImport: (p: In<typeof flowImport>) => flowImport(p), // W10: read one: its inputs, what it would do; nothing saved or run
  flowImportSave: (p: In<typeof flowImportSave>) => flowImportSave(p), // W10: saved as yours with its inputs, turned off
  flowWaitEnd: (p: In<typeof flowWaitEnd>) => flowWaitEnd(p), // W9: a run waiting for a time: Continue now, or Cancel (stops it); the user's
  flowStep: (p: In<typeof flowStep>) => flowStep(p), // a parked run's Step: one block, then parked again; the user's
  flowBreak: (p: In<typeof flowBreak>) => flowBreak(p), // a live run's breakpoint on or off (the canvas's dot); the user's
  flowVarSet: (p: In<typeof flowVarSet>) => flowVarSet(p), // a parked run's variable, changed before it goes on; the user's
  termAnswer: (p: In<typeof termAnswer>) => termAnswer(p), // S1: Allow this terminal / Deny, from the app's window only (call's check)
  termList: () => core.termList(), // S1: the terminals allowed (Settings › Security › Terminals), the app's window only
  termRevoke: (p: { key?: string }) => (r => (log(`a terminal revoked: ${String(p?.key).split(':')[0]}`), termSocks.get(String(p?.key))?.forEach(w => w.close(4403, 'this terminal was revoked')), r))(core.termRevoke(p?.key)), // its next call asks again; its WebSockets closed
  clientAdd: (p: Parameters<typeof clientAsk>[1]) => clientAsk('add', p), // T1: a trusted client, once you say yes in Laki's window
  clientRotate: (p: Parameters<typeof clientAsk>[1]) => clientAsk('rotate', p), // a new token (its scopes too), asked the same way
  clientRm: (p: { id: string; from?: unknown }) => (c => (log(`trusted client ${c.label}: revoked`), clientLogMod.clientLogDrop(c.id), clientBots.clientGone(c.id), c))(clientsMod.clientRm(p.id)), // at once: no ask, it only takes away
  clientList: () => clientsMod.clientList().map(c => ({ ...c, use: clientUseOf(c), today: clientLogMod.callsToday(c.id) })),
  remoteKeep: (p: { now?: unknown } = {}) => remoteMod.remoteKeep(typeof p?.now === 'number' ? p.now : undefined), // T10: its idle clock starts over (the window's line, the push's Keep)
  clientLog: (p: { id?: string; refused?: boolean }) => ({ lines: p.id ? clientLogMod.clientLogOf(clientsMod.clientFind(p.id).id, p.refused === true).slice(0, 2000) : [], unknown: clientLogMod.unknownTokens() }), // T12: { id, refused? }: what it did, newest first; calls with a token nobody has today // T9, T11: last call, calls, days left, unused; its limits and what it uses of them now
  clientAnswer: (p: In<typeof clientAnswer>) => clientAnswer(p), // the window's Allow / Deny (call's check: the app's token only)
  remoteQuickAnswer: (p: In<typeof remoteQuickAnswer>) => remoteQuickAnswer(p), // a quick tunnel's page: the window's Allow / Deny (quickAsk; the app's token only)
  kcWrapper: (p: { on?: boolean }, c) => (typeof p?.on === 'boolean' && wrapperSet(c, p.on), { on: wrapping(), keychain: keychainOn() }), // keychain.ts: this window wraps the Keychain's values (main's safeStorage), or no longer (the app's token only); none said: only whether this daemon keeps them there (the window asks main only then)
  kcWrapped: (p: { req?: string; value?: unknown; error?: unknown }) => void (w => w && (typeof p?.value === 'string' ? w.ok(p.value) : w.no(new Error(String(p?.error ?? 'refused')))))(wraps.get(String(p?.req))), // its answer to a kcWrap
  clientWho: (p: { byClient?: string }) => (p.byClient ? clientsMod.clientWho(p.byClient) : null), // laki mcp's: the calling client's scopes (call() sets byClient)
  shutdown: (p: { keep?: unknown; back?: unknown /* R257: Go back's */; from?: unknown } = {}) => void setTimeout(() => shutdown(p?.keep === true, p?.back === true), 50), // keep: R6, the pty host's terminals go on (laki stop --keep)
} satisfies Record<string, Handler>
export type Api = typeof api
const table: Record<string, Handler> = api // a name looked up at run time


// M5: a local client's caller by its process (core.tabOfPeer), for the methods that ask who: what the CLI and laki mcp
// say (from, caller: $LAKI_TAB) only names a tab; a process in a tab is that tab's, an agent's whatever its env says.
// Every local connection, its Origin or not (any tab can read daemon.json's token and say Origin: app://laki), but remote
// access's page (its own token, REMOTE_NO) and the app's (its own token, S1: never looked up). Looked up once per connection as a method first needs it (a WebSocket's
// as it opens), a hook's only without its key (hookWho); nothing found, or the client gone before the answer (its port may be another
// process's by then), is refused: it fails closed. S1: so is one in no tab with no terminal of its own (setsid and a
// double fork out of its tab, launchctl submit): only the app's token (appToken), a terminal of yours or the daemon's
// own children are you (core.tabOfPeer); an agent tab's token is that agent whatever its tree (S12: LAKI_TAB_TOKEN).
// FROM, CALLER and OPEN (gates.ts GATES' who): from is the caller ({ ws, tab }), caller is; OPEN: anyone's, as it is
const peers = new WeakMap<Socket, ReturnType<typeof core.peerWho>>() // per connection: a CLI call's, laki mcp's, the app's
const trees = new WeakMap<Socket, Promise<void>>() // per connection: its tab's agent looked for (core.treeAgent)
const local = new WeakMap<core.Conn, Socket>() // a WebSocket client but remote access's: its socket
const own = new WeakMap<core.Conn, () => boolean>() // S3: a connection known to be yours (not an agent's process, not remote access's)
const apps = new WeakSet<core.Conn>(); lateHooks.window = () => [...core.clients].some(c => apps.has(c)) // S1: a WebSocket with the app's token: the app's window
const peerOf = (sock: Socket) => {
  let t = peers.get(sock)
  if (!t) {
    const p = (t = core.peerWho(sock.remotePort ?? 0))
    peers.set(sock, p)
    p.catch(() => peers.get(sock) === p && peers.delete(sock)) // not found: asked again at the next call, not refused for good
  }
  return t
}
// S12: who a connection is: the tab its process is found in; with an agent tab's token (known), that tab when its
// process is in no tab or can't be found (a detached child's, a launchd job's: the point of the token), but a process
// found in another tab is that one's (a token read out of another tab's environment names its reader, not its owner)
// why a socket's caller couldn't be told (callerOf), for its refusal and daemon.log: WHO, or otherLaki's
const whyNot = new WeakMap<Socket, string>()
const whySaid = new Set<string>()
const refuseWho = (sock: Socket, method: string) => {
  const why = whyNot.get(sock) ?? core.WHO
  if (why === core.WHO) whoLine(method, sock.remotePort)
  else if (!whySaid.has(why)) log(`${method} refused: ${why} (port ${sock.remotePort}): said once`), whySaid.add(why)
  return new Error(why)
}
// WHO said once per method (its first refusal's line as ever, with its port), then how many more once a minute while
// there are some, as refused WebSockets are (wsGuard.ts refusedWs): it was a third of a real daemon.log's lines. A
// method with none in a minute is said again next time. by: '' or a client's 'client <label>: '. LAKI_WHO_LOG_MS: tests'
const whoRefused = new Map<string, { by: string; method: string; more: number }>()
let whoStop: (() => void) | undefined
function whoLine(method: string, port: number | undefined, by = '') {
  const r = whoRefused.get(by + method)
  if (!r) log(`${by}${method} refused: ${core.WHO} (port ${port})`)
  whoRefused.set(by + method, { by, method, more: r ? r.more + 1 : 0 })
  whoStop ??= ticks.register('refusedWho', Number(process.env.LAKI_WHO_LOG_MS) || 60_000, () => {
    const lines = new Map<string, { methods: string[]; n: number }>()
    for (const [k, x] of whoRefused) {
      if (!x.more) {
        whoRefused.delete(k)
        continue
      }
      const l = lines.get(x.by) ?? { methods: [], n: 0 }
      l.methods.push(x.method)
      l.n += x.more
      lines.set(x.by, l)
      x.more = 0
    }
    for (const [by, l] of lines) log(`${by}${l.methods.join(', ')} refused: ${l.n} more in the last minute (couldn't tell who's calling)`)
    if (!whoRefused.size) whoStop?.(), (whoStop = undefined)
  })
}
// a window of another Laki than the one the daemon runs from (a build opened over the installed one's daemon, or the
// other way round): said so, with what to do, where WHO alone was a puzzle. Its "who's calling" stays: App's Restart
// and main's update read it. ponytail: macOS's bundles only (an AppImage's path says no app)
async function otherLaki(pid?: number) {
  if (!pid || process.platform !== 'darwin') return
  const exe = (await core.run('/bin/ps', ['-o', 'comm=', '-p', String(pid)]).catch(() => ({ stdout: '' }))).stdout.trim()
  const app = (x: string) => /^(.*?\.app)\/Contents\//.exec(x)?.[1]
  const theirs = app(exe)
  const ours = app(process.execPath)
  if (!theirs || theirs === ours || !existsSync(join(theirs, 'Contents', 'Resources', 'app', 'out', 'main', 'daemon.js'))) return
  return `couldn't tell who's calling: this window is another Laki (${theirs}) than the one Laki's daemon runs from (${ours ?? process.execPath}). Restart the daemon from this window to use it, or quit this one and open that`
}
const callerOf = async (sock: Socket, known?: Tab) => {
  const who = await peerOf(sock).catch(async (e: Error & { pid?: number }) => (whyNot.set(sock, (await otherLaki(e.pid)) ?? e.message), null))
  const peer = who && who.tab
  if (!known && who?.term) await termAsk(who.term) // S1: a terminal of its own: yours once you allowed it
  return known ? (peer && peer.id !== known.id ? peer : known) : peer
}
// S1: a process in no tab with a terminal of its own may be an agent that left its tab and gave itself a pty (script,
// expect, a tmux server): its first call that asks who waits (60 s at most) for Allow this terminal in Laki's window,
// once per terminal (core.termOk: its tty and its session's leader). Calls made together share the one ask; the app's
// windows alone see it and answer (termAnswer, the app's token). No window: refused at once, saying why
const TERM_WAIT = () => Number(process.env.LAKI_TERM_WAIT) || 60_000
const termSocks = new Map<string, Set<{ close: (code: number, why: string) => void }>>() // a terminal's WebSockets, by its key: closed as it's revoked
const termAsks = new Map<string, { msg: { ev: 'termAsk'; req: string }; done: Promise<boolean>; answer: (allow: boolean) => void }>() // by the terminal's key
const NO_TERM = "this terminal isn't allowed to act as you yet"
async function termAsk(term: core.Term) {
  if (core.termOk(term)) return core.termSeen(term) // its last call (Settings › Security › Terminals; 12 hours without one: asked again)
  let a = termAsks.get(term.key)
  if (!a) {
    const windows = [...core.clients].filter(c => apps.has(c))
    if (!windows.length) throw new Error(`${NO_TERM}, and Laki's window isn't open to allow it: open Laki, then try again`)
    const msg = { ev: 'termAsk' as const, req: randomBytes(8).toString('hex'), tty: term.tty, cmd: term.cmd, chain: term.chain }
    let answer = (_: boolean) => {}
    const done = new Promise<boolean>(ok => {
      const timer = setTimeout(() => ok(false), TERM_WAIT())
      answer = allow => (clearTimeout(timer), ok(allow))
    }).then(allow => {
      termAsks.delete(term.key)
      if (allow) core.termAllow(term)
      for (const c of core.clients) if (apps.has(c)) c.send({ ev: 'termDone', req: msg.req })
      return allow
    })
    termAsks.set(term.key, (a = { msg, done, answer }))
    for (const c of windows) c.send(msg)
    log(`a terminal asks to act as you: ${term.tty} (${term.chain.join(' < ')})`)
  }
  if (!(await a.done)) throw new Error(`${NO_TERM}: Allow it in Laki's window (it asked there), then try again`)
}
const termAsksTo = (c: core.Conn) => apps.has(c) && (termAsks.forEach(a => c.send(a.msg)), clientAsks.forEach(a => c.send(a.msg)), quickAsks.forEach(a => c.send(a.msg)), clientExpiring(c), lateAsksTo(c, id => core.tabStatus(id) === 'waiting')) // a window that opened meanwhile

// T1: a trusted client (clients.ts) made, or rotated with its scopes, only once you say yes in Laki's window: clientAsk to
// the app's windows alone, answered by clientAnswer with the app's token (call() checks it, as termAnswer's), else no in
// TERM_WAIT. Asked from your own terminal (S1's: allowed) or the app; never from a tab (an agent's is AGENT_NO, and a
// shell tab's typing may be an agent's: #1), a client's token (not a scope: clientNo) or remote access (REMOTE_NO). No
// window: refused at once. Settings › Trusted clients lists them (SettingsClients.tsx), with rotate and revoke
const clientAsks = new Map<string, { msg: { ev: 'clientAsk'; req: string }; answer: (allow: boolean, never?: boolean, bind?: boolean) => void }>()
async function clientAsk(what: 'add' | 'rotate', p: { from?: { tab?: unknown }; id?: unknown; label?: unknown; scopes?: unknown; projects?: unknown; expires?: unknown; limits?: unknown; bind?: unknown; webhook?: unknown }) {
  if (p.from?.tab) throw new Error("a trusted client is added from your own terminal, not from a Laki tab (an agent may be typing there)")
  const was = what === 'rotate' ? clientsMod.clientFind(p.id) : undefined
  const label = was?.label ?? clientsMod.labelOf(p.label)
  const scopes = was && p.scopes === undefined ? was.scopes : clientsMod.scopesOf(p.scopes)
  // only these projects (ids, names or paths; all: every one again), else the ones it had; shown on the card
  const said = p.projects === undefined || p.projects === null || p.projects === '' ? undefined : (Array.isArray(p.projects) ? p.projects : String(p.projects).split(',')).map(x => String(x).trim()).filter(Boolean)
  const projects = said ? (said.length === 1 && said[0] === 'all' ? undefined : [...new Set(said.map(x => core.findProject(x).id))]) : was?.projects
  if (!was && clientsMod.clientList().some(c => c.label.toLowerCase() === label.toLowerCase())) throw new Error(`${label} is a client already: laki client rotate gives it a new token`)
  // T9: its token lasts 90 days (or --expires), from now; never only if you pick that on the card. T11: its limits (a
  // rotate keeps the ones it had unless it names new ones)
  const asked = clientsMod.expiresOf(p.expires)
  const limits = clientsMod.limitsOf(p.limits, was ? clientsMod.limitsFor(was) : clientsMod.LIMITS)
  const hook = clientBots.hookUrlOf(p.webhook) // X12: its https webhook (null: none any more); a rotate keeps it, with a new secret
  const webhook = hook === undefined ? was?.webhook : (hook ?? undefined)
  const windows = [...core.clients].filter(c => apps.has(c))
  if (!windows.length) throw new Error(`Laki's window isn't open to allow ${label}: open Laki, then try again`)
  const msg = { ev: 'clientAsk' as const, req: randomBytes(8).toString('hex'), what, label, scopes: scopes.map(s => `${s}: ${clientsMod.SCOPES[s]}`), ...(projects && { projects: projects.map(id => core.state.projects.find(x => x.id === id)?.name ?? id) }), days: asked === 'never' ? clientsMod.EXPIRE_DAYS : asked, ...(asked === 'never' && { never: true }), limits: `${limits.wsPerHour} workspaces an hour, ${limits.agentsAtOnce} agents at once, ${limits.sendsPerMinute} messages a minute`, file: clientsMod.tokenPath(was?.id ?? clientsMod.clientIdFor(label)), ...(p.bind === true && { bind: true }), ...(was?.bound && { bound: was.bound.name, ...(was.bound.script && { script: was.bound.script }), ...(clientsMod.SHARED.test(basename(was.bound.path)) && { sharedInterpreter: true }) }), ...(was?.lastScript && { lastScript: was.lastScript }), ...(webhook && { webhook }) } // a rotate: the program it's bound to, a shared interpreter's script (shown only)
  log(`trusted client ${label}: ${what} asked in the window (${scopes.join(', ') || 'reads only'})`)
  let never = false
  let bind = p.bind === true // T13: --bind, or the card's Allow, bound
  const allow = await new Promise<boolean>(ok => {
    const timer = setTimeout(() => ok(false), TERM_WAIT())
    clientAsks.set(msg.req, { msg, answer: (a, n, b) => (clearTimeout(timer), (never = !!n && asked === 'never'), (bind ||= !!b), ok(a)) })
    for (const c of windows) c.send(msg)
  })
  clientAsks.delete(msg.req)
  for (const c of core.clients) if (apps.has(c)) c.send({ ev: 'clientDone', req: msg.req })
  if (!allow) throw new Error(`${label} wasn't ${what === 'add' ? 'added' : 'given a new token'}: not allowed in Laki's window`)
  if (was && !clientsMod.clientList().some(c => c.id === was.id)) throw new Error(`${label} was revoked while its new token waited for Allow: laki client add makes it again`)
  const made = clientsMod.clientMint(label, scopes, was?.id, projects, { expires: never ? 'never' : asked === 'never' ? clientsMod.EXPIRE_DAYS : asked, limits, bind, webhook: webhook ?? null })
  clientBots.hookSecretSet(made.id, !!webhook)
  log(`trusted client ${label}: ${what === 'add' ? 'added' : 'rotated'} (${scopes.join(', ') || 'reads only'}${projects ? `; projects ${projects.join(', ')}` : ''}${webhook ? '; a webhook' : ''})`)
  return { ...made, ...(webhook && { webhookSecret: clientBots.hookFile(made.id) }) } // X12: the secret's file (0600), never the secret
}
// a quick tunnel's new page (remoteMod.quickHeld: no worker pins its code, which comes through the tunnel each load):
// nothing of Laki's to it and its calls refused until a window of the app allows it, the code on both the same, in
// QUICK_WAIT; denied or unanswered: closed (no window: a window that opens meanwhile gets the card, termAsksTo).
// remoteQuickAnswer: the app's token only (call() checks it)
const QUICK_WAIT = 60_000
const QUICK_WAITS = 'waiting for an Allow on your Mac (Laki asks there)'
const quickAsks = new Map<string, { msg: { ev: 'remoteQuickAsk'; req: string; code: string; from: string }; answer: (allow: boolean) => void }>()
function quickAsk(c: core.Conn, ws: import('ws').WebSocket, code: string, from: string) {
  const msg = { ev: 'remoteQuickAsk' as const, req: randomBytes(8).toString('hex'), code, from }
  const done = (allow: boolean) => {
    if (!quickAsks.delete(msg.req)) return
    clearTimeout(timer)
    for (const w of core.clients) if (apps.has(w)) w.send({ ev: 'remoteQuickDone', req: msg.req })
    log(`remote access: a quick tunnel's page (${from}) ${allow && ws.readyState === ws.OPEN ? 'allowed' : 'not allowed'} on the Mac`)
    if (!allow || ws.readyState !== ws.OPEN) return void ws.close(4401, 'not allowed on the Mac')
    remoteMod.quickAllow()
    c.held = false
    unlocked(c)
  }
  const timer = setTimeout(() => done(false), QUICK_WAIT)
  quickAsks.set(msg.req, { msg, answer: done })
  ws.once('close', () => done(false))
  for (const w of core.clients) if (apps.has(w)) w.send(msg)
}
const remoteQuickAnswer = (p: { req?: unknown; allow?: unknown }) => void quickAsks.get(String(p?.req))?.answer(p?.allow === true)
const clientAnswer = (p: { req?: unknown; allow?: unknown; never?: unknown; bind?: unknown }) => void clientAsks.get(String(p?.req))?.answer(p?.allow === true, p?.never === true, p?.bind === true) // never: the card's Allow, never expires (only offered when --expires never asked)
// T1: a trusted client's call: the tab its process runs in when it's in one (S12's rule: a token read out of a file
// names its reader, not its owner), for what asks who; else the client, within its scopes (clientNo), as itself: what
// its env says (from, caller) is dropped, byClient (its id) set; call() drops any byClient an RPC says. A process that
// can't be found is refused (WHO). Each call that changed something or was refused: a line in daemon.log
const clientPeers = new WeakMap<Socket, Promise<Tab | undefined>>()
async function clientCalls(sock: Socket, method: string, p: unknown, c: clientsMod.Client) {
  if (c.bind || c.bound) await clientBound(sock, method, p, c) // T13: first, whatever it calls: a process in a tab with it is another program too
  if (takesFrom(method) || CALLER.has(method)) {
    if (!clientPeers.has(sock)) clientPeers.set(sock, core.peerTab(sock.remotePort ?? 0)) // once per connection (laki mcp keeps one), as peerOf
    const tab = await clientPeers.get(sock)!.catch(() => (clientPeers.delete(sock), null))
    if (tab === null || sock.readableEnded || sock.destroyed) {
      whoLine(method, sock.remotePort, `client ${c.label}: `)
      throw new Error(core.WHO)
    }
    if (tab) {
      log(`client ${c.label}'s token from a process in ${tab.id}: that tab's call`)
      return whoCalls(sock, method, p)
    }
  }
  const o: Record<string, unknown> = { ...(p && typeof p === 'object' ? p : {}), from: undefined, caller: undefined, byClient: c.id }
  try {
    if (clientsMod.expired(c)) throw new Error(`${c.label}'s token expired on ${new Date(clientsMod.expiryOf(c)!).toDateString()}: laki client rotate ${c.id} gives it a new one`)
    clientsMod.clientUsed(c.id)
    clientNo(method, o, c)
  } catch (e) {
    clientLine(method, o, e)
    throw e
  }
  return o
}
// T13: a bound client's call: the program it comes from (its process by its socket, once per connection) is the one
// its token is bound to, else refused, a line in its log and one notice per program in Laki's window: Revoke, or Allow
// this program (it's bound to that one then; the Mac's choices, not remote access's). A caller that can't be placed:
// refused (fails closed)
const clientProgs = new WeakMap<Socket, Promise<clientsMod.Prog | undefined>>()
const boundTold = new Set<string>() // client id and program: its notice sent
const ownExe = (() => { try { return realpathSync(process.execPath) } catch { return process.execPath } })() // Laki's helper (or node): its CLI's calls are their starter's
async function clientBound(sock: Socket, method: string, p: unknown, c: clientsMod.Client) {
  if (!clientProgs.has(sock)) clientProgs.set(sock, core.peerPid(sock.remotePort ?? 0).then(pid => clientsMod.progBehind(pid, ownExe)).catch(() => undefined)) // through laki mcp: the program that started it
  const prog = await clientProgs.get(sock)!
  const why = prog ? clientsMod.bindCheck(c, prog) : `${c.label}'s token is bound to its program, and Laki can't tell which program this call came from: refused`
  if (!why) return void (prog && clientsMod.clientSaw(c.id, prog)) // its script (a shared interpreter's), shown in Settings: a call let through only
  clientLine(method, { ...(p && typeof p === 'object' ? p : {}), byClient: c.id }, new Error(why))
  if (prog) boundNotice(c, prog)
  throw new Error(why)
}
function boundNotice(c: clientsMod.Client, prog: clientsMod.Prog) {
  const k = `${c.id}\n${prog.path}\n${prog.team ?? ''}`
  if (boundTold.has(k)) return
  boundTold.add(k)
  const name = clientsMod.progName(prog.path)
  const shared = clientsMod.SHARED.test(basename(prog.path)) // node, python…: Allow binds the interpreter, not its script
  const text = `A call with ${c.label}'s token came from ${name}${prog.script ? ` running ${prog.script}` : ''} (${prog.path}${prog.team ? `, team ${prog.team}` : ''}), not ${c.bound?.name ?? 'its program'}: refused. Revoke its token if you didn't give it to ${name}.${shared ? ` ${name} runs many programs: Allow this program lets any script ${name} runs use the token, not just this one.` : ''}`
  void Promise.resolve(alertShow({ title: `${c.label}: another program`, text, choices: BOUND_PICKS }, 'notice', 'Laki', undefined, BOUND_PICKS))
    .then(a => {
      boundTold.delete(k) // answered or gone: its next refusal tells again
      const choice = (a as { choice?: string }).choice
      if (!clientsMod.clientList().some(x => x.id === c.id)) return
      if (choice === 'Revoke') clientsMod.clientRm(c.id), clientLogMod.clientLogDrop(c.id), clientBots.clientGone(c.id), log(`trusted client ${c.label}: revoked (another program used its token)`)
      else if (choice === 'Allow this program') clientsMod.clientBindTo(c.id, prog), log(`trusted client ${c.label}: bound to ${name} now`)
    })
    .catch(() => boundTold.delete(k))
}
// T1: what a trusted client may call: the reads (CLIENT_READ) and its scopes' methods (CLIENT_SCOPE). Without cmd: agents
// only (no command, terminal, command profile or none; no terminal's screen or send, no ! line, no keys without Enter);
// without yolo: no agent that never asks, by the mode it names or its profile's (as an agent's own laki new: agentNoCmd),
// none outside its sandbox, no message into one running so (a prompt there is as strong as a command). No gate overridden
// (force) and no secret check skipped. What asks you in the app still does: a handler's own asks, Touch ID
type ClientCall = { tab?: unknown; kind?: unknown; preset?: unknown; presets?: unknown; cmd?: unknown; perm?: unknown; sandbox?: unknown; target?: unknown; enter?: unknown; text?: unknown; force?: unknown; allowSecrets?: unknown; allowHooks?: unknown; codespace?: unknown; forkOf?: unknown; resume?: unknown; id?: unknown; ws?: unknown; project?: unknown }
// T1: a trusted client's call is held by the rules agents already pass, a scope lifting one named refusal: the method
// (gates.ts clientMethod: the reads, its scopes' methods), Recording mode (hiddenNo), then without cmd a command of its
// own (core.ownCmd), a terminal's screen or send, keys without Enter, editing keys or a ! line (bangNo, boxNo's);
// without yolo an agent that never asks (core.startsAskless, as an agent's laki new; per preset for a race) or outside
// its sandbox, or a send into one running so (a prompt there is as strong as a command). Never force or allowSecrets
// (core.gated's "never overrides a gate"), nor a codespace (billed). An ask's answer is core.send's own rule (agentSend
// sets agent for a client); what asks you in the app still does
function clientNo(method: string, p: ClientCall, c: clientsMod.Client) {
  const has = (s: string) => (c.scopes as string[]).includes(s)
  const no = (what: string, scope?: string) => {
    throw new Error(`${c.label} can't ${what}: ${scope ? `that takes the ${scope} scope (it has ${c.scopes.join(', ') || 'reads only'}): laki client rotate ${c.id} --scopes …` : 'no trusted client can (do it in Laki)'}`)
  }
  const m = clientMethod(method, c.scopes)
  if (m) no(`call ${method}`, m.scope)
  clientHidden(method, p)
  clientProject(method, p, c); if (method === 'askNow') return clientAskNo(c.id, p)
  if (p.force === true || (p.allowSecrets !== undefined && p.allowSecrets !== false) || p.allowHooks !== undefined) no('override a gate, the secret check or the hook check') // any method's, by the parameter: one that gains a force later too
  if (method === 'wsNew' || method === 'wsFan' || method === 'tabNew') {
    if (p.codespace !== undefined) no('start a cloud workspace (a codespace, billed to you)')
    // a chat by its id (claude's --resume, --fork-session) may be another project's or a hidden one's; no tab says whose
    if (p.forkOf !== undefined || p.resume !== undefined) no('fork or resume a chat by its id (it may be any project\'s)')
    const tab = method === 'tabNew'
    for (const preset of method === 'wsFan' && Array.isArray(p.presets) ? p.presets : [p.preset]) {
      const q = { preset: typeof preset === 'string' && preset ? preset : tab ? 'shell' : undefined, cmd: typeof p.cmd === 'string' ? p.cmd : undefined, perm: typeof p.perm === 'string' ? p.perm : undefined } // a tab with none: a shell (tabSpec's)
      if (!has('cmd') && core.ownCmd(q)) no('start a command of its own (--cmd, or a command profile)', 'cmd')
      if (!has('yolo') && (core.startsAskless({ ...q, sandbox: p.sandbox === false ? false : undefined }) || p.sandbox === false)) no(`start an agent ${core.askless()} or outside its sandbox`, 'yolo')
    }
  }
  if (method === 'send' || method === 'screen') {
    const t = core.resolveTarget(String(p.target ?? ''))
    if (!has('cmd') && !core.tracked(t)) no(`${method === 'send' ? 'send to' : 'read'} ${t.name}, a terminal`, 'cmd')
    if (method === 'send' && !has('cmd')) (why => why && no(why, 'cmd'))(p.enter === false ? 'send keys without Enter' : bangNo(String(p.text ?? ''), t.name))
    if (method === 'send' && !has('yolo') && core.tabNeverAsks(t)) no(`send to ${t.name}: it runs in a mode that never asks`, 'yolo')
  }
  clientLimit(method, p, c)
}
// T11: a client's limits (clients.ts Limits), after its scopes: workspaces and agent tabs it starts in a sliding hour
// (wsNew, wsFan: each fanned agent, tabNew with an agent), its agents running or waiting at once (its workspaces' agent
// tabs, read from the state: right after a restart too), its messages in a sliding minute. Counted as a call is let
// through (one that then fails still counts). A refusal says which limit and when it frees; daemon.log once a minute per
// client, the window one quiet line the first time in an hour. Reads aren't limited
const clientUse = new Map<string, { ws: number[]; sends: number[]; logged?: number; told?: number }>()
const SEND_MS = (inRig() && Number(process.env.LAKI_CLIENT_SEND_MS)) || 60_000 // a test's daemon: a shorter minute
function clientLimit(method: string, p: ClientCall, c: clientsMod.Client) {
  const lim = clientsMod.limitsFor(c)
  const now = Date.now()
  const u = clientUse.get(c.id) ?? { ws: [], sends: [] }
  clientUse.set(c.id, u)
  u.ws = u.ws.filter(at => now - at < 3600_000)
  u.sends = u.sends.filter(at => now - at < SEND_MS)
  const at = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', ...(ms - now < 120_000 && { second: '2-digit' }), hourCycle: 'h23' })
  const over = (text: string) => {
    if (now - (u.logged ?? 0) >= 60_000) (u.logged = now), log(`client ${c.label}: ${method} refused: ${text}`)
    if (now - (u.told ?? 0) >= 3600_000) (u.told = now), broadcastApps({ ev: 'clientQuiet', text: `${c.label} hit a limit: ${text}` })
    throw new Error(`${c.label} reached its limit of ${text}`)
  }
  if (method === 'send') {
    if (u.sends.length >= lim.sendsPerMinute) over(`${lim.sendsPerMinute} messages a minute: next at ${at(u.sends[0] + SEND_MS)}`)
    u.sends.push(now)
    return
  }
  const agents = method === 'wsFan' && Array.isArray(p.presets) ? p.presets.length : method === 'tabNew' ? ((name, pr) => (pr ? pr.agent !== 'command' : isAgent(name)) ? 1 : 0)(String(p.preset ?? ''), core.presetNamed(String(p.preset ?? ''))) /* an agent's own name starts it too (tabSpec) */ : method === 'wsNew' ? (p.preset === 'none' || p.preset === 'shell' ? 0 : 1) : 0
  if (!agents && method !== 'wsNew') return
  const count = Math.max(1, agents)
  if (count > lim.wsPerHour) over(`${lim.wsPerHour} workspaces an hour (this one asks for ${count})`)
  if (u.ws.length + count > lim.wsPerHour) over(`${lim.wsPerHour} workspaces an hour${count > 1 ? ` (this one asks for ${count})` : ''}: next at ${at(u.ws[u.ws.length + count - lim.wsPerHour - 1] + 3600_000)}`)
  const mine = new Set(core.state.workspaces.filter(w => w.client === c.label && !w.archived).map(w => w.id))
  const live = core.state.tabs.filter(t => mine.has(t.workspace) && t.kind === 'agent' && ['running', 'waiting'].includes(core.tabStatus(t.id))).length
  if (agents && live + agents > lim.agentsAtOnce) over(`${lim.agentsAtOnce} agents at once (${live} running or waiting${agents > 1 ? `, this one asks for ${agents}` : ''}): one frees as an agent's turn ends or its workspace is archived`)
  for (let i = 0; i < count; i++) u.ws.push(now)
}
const broadcastApps = (m: object) => { for (const c of core.clients) if (apps.has(c)) c.send(m) }
// what a client uses of its limits now: workspaces in the last hour, agents running or waiting, messages in the last minute
function clientUseOf(c: { id: string; label: string }) {
  const now = Date.now()
  const u = clientUse.get(c.id)
  const mine = new Set(core.state.workspaces.filter(w => w.client === c.label && !w.archived).map(w => w.id))
  return { wsHour: u?.ws.filter(at => now - at < 3600_000).length ?? 0, agents: core.state.tabs.filter(t => mine.has(t.workspace) && t.kind === 'agent' && ['running', 'waiting'].includes(core.tabStatus(t.id))).length, sendsMinute: u?.sends.filter(at => now - at < SEND_MS).length ?? 0 }
}
// T9: a client whose token ends within 7 days, F88: a claude account's setup-token: one quiet line in the window, once a day each (as a window connects)
const expiryTold = new Map<string, number>()
function clientExpiring(c: core.Conn) {
  const now = Date.now()
  for (const x of [...clientsMod.clientList().map(y => ({ id: y.id, left: y.daysLeft, whose: `${y.label}'s token`, to: `laki client rotate ${y.id}` })), ...tokensEnding(7).map(y => ({ id: `claude ${y.id}`, left: y.left, whose: y.whose, to: 'claude setup-token in a terminal' }))])
    if (x.left !== undefined && x.left <= 7 && now - (expiryTold.get(x.id) ?? 0) >= 86400_000) {
      expiryTold.set(x.id, now)
      c.send({ ev: 'clientQuiet', text: `${x.whose} ${x.left ? `ends in ${x.left} day${x.left === 1 ? '' : 's'}` : 'has ended'}: ${x.to}` })
    }
}
// T1: what a client's call names, by the parameter its method reads (gates.ts CLIENT_WS): a project, or a workspace
// (a send's or screen's target's: its tab's) and the words a missing one gets
const quiet = <T,>(f: () => T) => { try { return f() } catch { return undefined } }
function clientNamed(method: string, p: ClientCall): { project?: Project; ws?: Workspace; gone?: string } {
  const key = CLIENT_WS[method]
  if (key === 'project') return { project: quiet(() => core.findProject(String(p.project ?? ''))), gone: `no project ${String(p.project ?? '')}` }
  if (key === 'target' || key === 'tab') {
    const ref = String(p[key] ?? '')
    const ws = core.state.workspaces.find(w => w.id === quiet(() => core.resolveTarget(ref))?.workspace)
    return { ws, gone: ref.startsWith('@') ? `no agent is named ${ref} (laki agents lists the names)` : `no workspace ${ref.split('/')[0]}` }
  }
  if (key === 'id' || key === 'ws') return { ws: quiet(() => core.findWs(String(p[key] ?? ''))), gone: `no workspace ${String(p[key] ?? '')}` }
  return {}
}
// T1: a client kept to some projects: a call into another (a new workspace's project, the workspace or tab it names)
// is refused; its state lists only its own (onlyProjects)
function clientProject(method: string, p: ClientCall, c: clientsMod.Client) {
  if (!c.projects) return
  const n = clientNamed(method, p)
  const proj = n.project?.id ?? n.ws?.project
  if (proj && !c.projects.includes(proj)) {
    const name = (id: string) => core.state.projects.find(x => x.id === id)?.name ?? id
    throw new Error(`${c.label} works in ${c.projects.map(name).join(', ')} only, not ${name(proj)}: laki client rotate ${c.id} --projects …`)
  }
}
// T1: Recording mode for a client: hiddenNo (no workspace of its own) on the workspace its call names, a private project
// for a new one, in a missing one's words; state is recorded() already
function clientHidden(method: string, p: ClientCall) {
  if (!core.state.settings?.recording) return
  const n = clientNamed(method, p)
  if (n.project?.private || (n.ws && phoneMod.hidden(n.ws))) throw new Error(n.gone)
}
function clientLine(method: string, p: Record<string, unknown>, e?: unknown) {
  // T12: its own log (clientLog.ts): the workspace, tab or project it named (the parameter its method reads), never text
  const key = CLIENT_WS[method]
  const target = key ? (v => (typeof v === 'string' && v ? v.slice(0, 120) : undefined))(p[key]) : undefined
  clientLogMod.clientDid(String(p.byClient), { method, ...(target && { target }), ok: e === undefined, ...(e !== undefined && { why: core.firstLine(e).slice(0, 200) }) }, CLIENT_READ.has(method))
  if (e === undefined && CLIENT_READ.has(method)) return // reads aren't in daemon.log (as agentLog's)
  log(`client ${clientsMod.clientName(p.byClient)}: ${method}${(w => (w ? ` (${w})` : ''))(agentWhat(p))}${e === undefined ? '' : ` refused: ${core.firstLine(e)}`}`)
}
// keychain.ts' wrapping, by an app window that can (kcWrapper: main's safeStorage, a Developer ID build): a kcWrap
// event each over its socket, answered by kcWrapped; WRAP_WAIT (3 s) at most, else keychain.ts keeps the value plain, or
// unread. The value goes to the window and back only (its socket is the app's, on 127.0.0.1); never logged
const wrappers = new Set<core.Conn>()
const wraps = new Map<string, { ok: (v: string) => void; no: (e: Error) => void }>()
const WRAP_WAIT = () => Number(process.env.LAKI_WRAP_WAIT_MS) || 3000
function wrapVia(op: 'wrap' | 'unwrap', value: string) {
  const c = [...wrappers].find(w => core.clients.has(w))
  if (!c) return Promise.reject(new Error('no app window'))
  const req = randomBytes(8).toString('hex')
  return new Promise<string>((ok, no) => {
    const done = () => (clearTimeout(timer), wraps.delete(req))
    const timer = setTimeout(() => (done(), no(new Error('the app took too long'))), WRAP_WAIT())
    wraps.set(req, { ok: v => (done(), ok(v)), no: e => (done(), no(e)) })
    c.send({ ev: 'kcWrap', req, op, value })
  })
}
function wrapperSet(c: core.Conn | undefined, on: boolean) {
  if (c) on ? wrappers.add(c) : wrappers.delete(c)
  for (const w of wrappers) if (!core.clients.has(w)) wrappers.delete(w)
  setWrapper(wrappers.size ? wrapVia : undefined)
}
// the app's answer (its token only: call() checks before anyone is looked up)
const termAnswer = (p: Params) => void [...termAsks.values()].find(a => a.msg.req === p?.req)?.answer(p?.allow === true)
// the CLI's own question while its call waits (not a method of api: it reads the socket, as appPair does)
const termHeld = async (sock: Socket) => (who => !!who?.term && termAsks.has(who.term.key))(await core.peerWho(sock.remotePort ?? 0).catch(() => undefined))
// Laki AI asked by an agent (laki ai from its tab) acts as that agent, not as you: each call it makes carries the
// agent's from (caller), as whoCalls gives the agent's own, and passes agentNo; so the asks (rm, another workspace's
// tabs) and the refusals are the ones the agent's own call gets. Its message says who asked, and never waits in the
// queue (a queued one runs with the rpc of the ask before it: yours)
// Laki AI's tools as their asker calls: the Mac's (a window, the CLI) one rpc, each remote access socket its own (its
// gates), the same one each time, so a message queued behind another's ask runs with its own sender's (ai.ts drain)
// and one sender's in a row stay one ask
const localAi = (method: string, params: unknown) => call(method, botWork.aiMade(params)) as Promise<any>
Object.assign(unsavedWire, { log: core.log, changed: core.changed }) // R192
aiHooks.local = localAi // ai.ts: the queue it keeps across a restart runs with it
aiHooks.tgControl = () => tgMod.levelAtLeast('control') // a message from Telegram at Control is the user's own word
botsMod.botsWire(aiWake) // Bots' wake-ups: core's hooks, now that every module is loaded
botBatch.batchesWire() // W8: its batches back, their workers' turn ends heard
agentWaits.waitCardsWire() // A83: a bot's or helper's agent waiting on you: a card on screen
core.envHooks.back = mcpShareEnvAgain // the Keychain gave a secret now: shared MCP servers started without it, again
aiResume() // what you'd sent to the AI page's chat before a restart goes now
botRoute.routeResume() // A26: the "Where does this go?" cards left open: their 10 minutes go on
setImmediate(() => botsMod.botsCatchUp()) // Bots: where their workspaces stand, what the restart dropped (a tick after the tabs' restore)
const remoteAi = new WeakMap<core.Conn, typeof localAi>()
const aiRpcOf = (c?: core.Conn) => (!c?.remote ? localAi : (remoteAi.get(c) ?? (r => (remoteAi.set(c, r), r))((method: string, params: unknown) => call(method, botWork.aiMade(params), c) as Promise<any>)))
const asAgent = (from: Params) => (method: string, params: Params) => {
  method = oldName(method)
  const me = { ws: from.ws, tab: from.tab }
  const o = params && typeof params === 'object' ? params : {}
  const p = takesFrom(method) ? { ...o, from: { ...(o.from && typeof o.from === 'object' ? o.from : {}), ...me } } : CALLER.has(method) ? { ...o, caller: me } : o
  try {
    agentNo(method, p)
  } catch (e) {
    agentLine(method, p, e)
    throw e
  }
  return call(method, p) as Promise<any>
}
function byAgent<T extends { text?: string; queue?: boolean }>(from: Params, p: T): T {
  const tab = core.state.tabs.find(t => t.id === from.tab)
  const ws = core.state.workspaces.find(w => w.id === tab?.workspace)
  return { ...p, chat: agentChat(String(from.tab)), queue: false, text: `[Asked by the agent ${tab?.name ?? 'in a tab'} in the workspace ${ws?.name ?? ws?.id ?? '?'}, not by the user: act with that agent's rights]\n${p.text ?? ''}` }
}
async function whoCalls<P>(sock: Socket, method: string, p: P, known?: Tab, app = false): Promise<P | Params> {
  const from = takesFrom(method)
  if (!from && !CALLER.has(method)) return p
  if (app) return p // S1: the app's token: yours, no lookup; a from it says only makes it stricter
  const tab = await callerOf(sock, known)
  if (tab === null || sock.readableEnded || sock.destroyed) throw refuseWho(sock, method) // a legit caller refused shows in daemon.log
  const o: Params = p && typeof p === 'object' ? { ...p } : {}
  const said = from ? o.from : o.caller // a process in no tab: what its env says (the CLI's caller())
  // #14: a shell tab's agent, whatever runs in front; once per connection, as its peer (a window's keys are calls)
  if (!trees.has(sock)) trees.set(sock, core.treeAgent(tab || core.state.tabs.find(t => t.id === fromTab(said))))
  await trees.get(sock)
  if (!tab) return p
  const me = { ws: tab.workspace, tab: tab.id }
  return from ? { ...o, from: { ...(o.from && typeof o.from === 'object' ? o.from : {}), ...me } } : { ...o, caller: me }
}
// M5: the user's alone, from an agent's tab (by its process): answering an ask (an extension's, Laki AI's, an agent's
// menu: its own included), an extension's files, a PR review or comment (gh posts it as you), remote access, memory's compaction (N11: it goes to a model), the settings remote access can't change either, and keys
// into a tab whose agent asks something (they'd answer it). N15: a project's trust and its config (setup, teardown, run,
// env, actions, PR switches: what runs in every new workspace, outside the agent's mode) and the memory list every
// agent starts with (an agent adds learned ones through memoryAdd, never the user's: --mine); its notes, name, groups
// and looks stay an agent's to change, and projectTrust's read (no hash). prThreads' all and prTalk: everyone's
// comments, for you to read; an agent gets only trusted reviewers' (autoPR's rule). laki stop: every session ends; the
// Done check's Check again and Stop: its scripts and its verdict are the user's. ponytail: an agent with a shell can still
// kill the daemon by daemon.json's pid; per-tab tokens and a user of its own are the real fix
// every refusal by name reads a from (or caller) the daemon filled in: one missing from FROM would be the caller's to say,
// and an agent that leaves it out gets through. Checked as the daemon loads, so every test run fails on it
for (const k of Object.keys(AGENT_NO)) if (!FROM.has(k) && !CALLER.has(k)) throw new Error(`AGENT_NO's ${k} isn't in FROM or CALLER: an agent could leave its from out (src/daemon/gates.ts GATES' who)`)
// and every one a branch decides by whose it is (AGENT_OWN: an agent's own workspace's, or a worker's): its caller filled
// in too, never one the agent says (a read of another workspace with no from would pass as yours)
for (const k of AGENT_OWN) if (!FROM.has(k) && !CALLER.has(k)) throw new Error(`AGENT_OWN's ${k} isn't in FROM or CALLER: an agent could leave its from out and pass as the user (src/daemon/gates.ts GATES' who)`)
// each method is an agent's to call (AGENT_OK), the user's (AGENT_NO) or decided by a branch of agentNo's or boxNo's
// (AGENT_OWN), and remote access's at Full (REMOTE_OK) or not (REMOTE_NO): one class each, none left out (gates.ts)
const classed = (what: string, sets: [string, Iterable<string>][]) => {
  const names = sets.map(([n]) => n).join(', ')
  for (const k of Object.keys(api)) {
    const inside = sets.filter(([, s]) => (s instanceof Set ? s.has(k) : [...s].includes(k))).map(([n]) => n)
    if (inside.length !== 1) throw new Error(`api's ${k} is in ${inside.length ? inside.join(' and ') : `none of ${names}`}: classify it for ${what} (src/daemon/gates.ts)`)
  }
  for (const [n, s] of sets) for (const k of s) if (!Object.hasOwn(api, k)) throw new Error(`${n}'s ${k} isn't a method of api`)
}
classed('agents', [['AGENT_OK', AGENT_OK], ['AGENT_NO', new Set(Object.keys(AGENT_NO))], ['AGENT_OWN', AGENT_OWN]])
classed('remote access', [['REMOTE_OK', REMOTE_OK], ['REMOTE_NO', REMOTE_NO]])
// T1: every method a client may call says which parameter names its workspace (gates.ts CLIENT_WS): one added to a scope later can't go unchecked
for (const k of [...CLIENT_READ, ...Object.values(CLIENT_SCOPE).flat()]) if (!Object.hasOwn(CLIENT_WS, k)) throw new Error(`a trusted client's ${k} isn't in CLIENT_WS: say which parameter names its workspace (src/daemon/gates.ts)`)

// D7: remote access's answer level (a device's, else the session's: remote.ts levelOf), an allowlist as S5's for agents:
// reading (the view, screens, diffs, chats, turns, files), answering (asks, Laki AI's questions, alerts, a workflow's
// ask, a secret asked for), a message to an agent tab, Laki AI, a new agent (never a command, a mode that never asks or
// no sandbox), a workspace's name, color and pins, timers and reminders: gates.ts GATES' remote 'answer'. ANSWER: true,
// as it is; a function (ANSWER_SAYS): why not, or ''. Every method of api is in ANSWER or ANSWER_NO, checked as the
// daemon loads: a new one is classified, never allowed by default. Laki AI's tools for a remote ask go through the same
// gates (aiAsk's rpc with its Conn)
const ANSWER: Record<string, true | ((p: Params) => string)> = Object.fromEntries([...ANSWER_OK].map(k => [k, Object.hasOwn(ANSWER_SAYS, k) ? ANSWER_SAYS[k] : true]))
for (const k of Object.keys(ANSWER_SAYS)) if (!ANSWER_OK.has(k)) throw new Error(`ANSWER_SAYS' ${k} isn't at the answer level (gates.ts GATES' remote): its check would never run`)
for (const k of Object.keys(api)) if (Object.hasOwn(ANSWER, k) === ANSWER_NO.has(k)) throw new Error(`api's ${k} is ${ANSWER_NO.has(k) ? 'in ANSWER and ANSWER_NO' : 'in neither ANSWER nor ANSWER_NO'}: classify it for remote access's answer level (D7: src/daemon/gates.ts GATES' remote)`)
for (const k of [...Object.keys(ANSWER), ...ANSWER_NO]) if (!Object.hasOwn(api, k)) throw new Error(`ANSWER's or ANSWER_NO's ${k} isn't a method of api`)
// Telegram's (telegram.ts tgHooks.call): only TELEGRAM_OK's methods, at the level each needs, with ANSWER's checks of
// what a call says (an agent tab's whole message, never a ! line; no say), then as the user's own call
for (const k of Object.keys(TELEGRAM_OK)) if (!Object.hasOwn(api, k)) throw new Error(`TELEGRAM_OK's ${k} isn't a method of api`)
// #5 Report to Laki AI: a scheduled run's report in its chat (queued behind an answer under way), said to be the
// report and acted on with the rights of the run's agent, not yours (asAgent); once that tab is gone (an empty run's
// workspace archived) each call is refused: a gone tab's call would be no agent's, so the user's
// Bots' scheduled tasks (schedule.ts askBot, reportTo 'bot:<id>')
planHooks.reset = scheduleMod.planReset; monthHooks.before = botWork.monthBefore; dayHooks.lifted = () => void setImmediate(botsMod.botsWake); roomsMod.roomsStart(); Object.assign(botsMod.joinHooks, { asks: cmdWaits, batch: botBatch.batchPart, run: runPart, cmd: cmdPart }); endHooks.cmd = cmdEnded // A144, A116
 Object.assign(botsMod.askHooks, { began: scheduleMod.botRunBegan, waits: scheduleMod.botRunWaits, ended: scheduleMod.botRunEnded }) // R103: a routine's ask kept over a restart
Object.assign(scheduleMod.botHooks, {
  may: (id: string) => { if (botsMod.botsPaused()) return 'bots are paused'; try { const b = botsMod.findBot(id); const q = restTill(b, clockNow()); if (q) return `${b.snooze && b.snooze > clockNow() ? 'snoozed' : 'its quiet hours'}, till ${q}`; b.cap === 0 ? botsMod.botMay(b) : botsMod.botOn(b) } catch (e) { return (e as Error).message } }, held: botsMod.runHeld, // K5; A131: past its spend its ask waits, not refused
  ask: async (id, ...rest) => (await planLook(botsMod.findBot(id)), botsMod.botRun(id, ...rest)), // A131: its plan's limit as it is now
  stop: botsMod.runStop, picks: botsMod.runPicks, waits: id => aiWake.waits(botsMod.botChat(id)), // W66: that run's ask alone; W113
  report: botsMod.botReport, say: botsMod.botSay, // W7: say: a line of its own (its routine's events past their most)
  tick: botWork.botsTick,
  tidy: botWork.botTidy, locked: vaultMod.vaultLocked, // W5, W119
} satisfies typeof scheduleMod.botHooks)
scheduleMod.reportHooks.ai = (from, text) => {
  const rpc = asAgent(from)
  return aiAsk({ text: `[Not the user's words: a scheduled task's report, to act on with the rights of its run's agent]\n${text}`, queue: true }, (m, p) => (core.agentTab(from) ? rpc(m, p) : Promise.reject(new Error("the scheduled run's agent tab is gone: its report's rights went with it"))))
}
tgMod.tgHooks.ai = ({ bot, ...p }, rpc) => (tgRpcs.add(rpc), bot ? (botsMod.botHeard(bot), aiAsk({ ...p, chat: botsMod.botChat(bot), queue: true /* M46 */ }, rpc)) : aiAsk(p, rpc)), Object.assign(tgMod.tgHooks, { unqueue: (bot, done) => aiUnqueueBy(botsMod.botChat(bot), done) } satisfies Partial<typeof tgMod.tgHooks>) // Laki AI from the chat: its tools through rpc, telegram.ts' act (this gate); its backend Settings › AI › From Telegram's
tgMod.tgHooks.aiPick = ({ bot, ...p }, rpc) => (tgRpcs.add(rpc), aiAnswer({ ...p, ...(bot && { chat: botsMod.botChat(bot) }) }, rpc)) as Promise<{ text?: string }> // a tap on its laki_ask's button: a plain question's pick, its next answer
// its open laki_ask: the AI page's chat's last message, a plain question not answered yet (one Laki acts on: the Mac's)
tgMod.tgHooks.aiAsked = bot => (m => (m?.ask && m.ask.picked === undefined && !m.ask.act && !m.ask.perm ? { ...(bot && { chat: botsMod.botChat(bot) }), auto: m.ask.auto, id: m.ask.id, text: m.text, options: m.ask.options, questions: m.ask.questions } : undefined))(aiState(bot ? { chat: botsMod.botChat(bot) } : {}).chat.at(-1))
tgMod.tgHooks.askNow = (chat, id) => botAskNow(chat, id)?.ask; tgMod.tgHooks.botsView = () => botsMod.botsView() ?? []
// what a Telegram call may say beyond its method: one tab's Stop, never every turn; prAct's merge, never another act or force
const TG_SAYS: Record<string, (p: Params) => string> = {
  stopAll: p => ((typeof p?.tab === 'string' && p.tab) || typeof p?.count === 'number' ? '' : 'every turn at once (/stopall with how many run)'), // M20: every one only with its count typed back
  prAct: p => (p?.act === 'merge' && p.force !== true && p.deleteBranch === undefined && p.text === undefined ? '' : `${String(p?.act)}: only a merge`),
  aiQuestion: p => (p?.act ? 'a question Laki acts on (archive, delete, run, an extension): ask it on the Mac' : ''),
}
tgMod.tgHooks.call = (method, p) => {
  const need = Object.hasOwn(TELEGRAM_OK, method) ? TELEGRAM_OK[method] : undefined
  if (!need || !tgMod.levelAtLeast(need)) return Promise.reject(new Error(`not from Telegram (${method}): do it on the Mac`))
  const ok = Object.hasOwn(TG_SAYS, method) ? TG_SAYS[method] : Object.hasOwn(ANSWER, method) ? ANSWER[method] : true
  const why = ok === true ? '' : ok(p)
  if (why) return Promise.reject(new Error(`not from Telegram: ${why}`))
  return call(method, p)
}
// X9: Slack's (slack.ts slackHooks.call): Telegram's gate at Answer, whatever Telegram's own level; a tap, its ask's
slackMod.slackHooks.call = (method, p) => {
  // M20: every turn stopped, only with the count typed back (slack.ts stop all <n>): the one Control act Slack has
  if (method === 'stopAll' && typeof p.count === 'number' && p.tab === undefined) return call(method, { count: p.count })
  if (!SLACK_OK.has(method) || method === 'stopAll') return Promise.reject(new Error(`not from Slack (${method}): do it on the Mac`))
  const ok = Object.hasOwn(TG_SAYS, method) ? TG_SAYS[method] : Object.hasOwn(ANSWER, method) ? ANSWER[method] : true
  const why = ok === true ? '' : ok(p)
  return why ? Promise.reject(new Error(`not from Slack: ${why}`)) : call(method, p)
}
slackMod.slackHooks.tool = (bot, since) => { try { return aiState({ chat: botsMod.botChat(bot) }).chat.findLast(m => m.role === 'tool' && !m.laki && (m.at ?? 0) >= since)?.text.split(/\s/, 1)[0] } catch { return undefined } } // C15: its live line in Slack: the newest tool its turn called since, not a Laki line; a bot deleted meanwhile: none
// M28: a bot asked from Telegram or Slack: its later Done and routine lines go back there (bots.ts botOut)
tgMod.tgHooks.via = (bot, thread) => botsMod.botVia(bot, { to: 'telegram', ...(thread && { thread }) })
slackMod.slackHooks.via = (bot, channel, ts) => botsMod.botVia(bot, { to: 'slack', channel, ...(ts && { ts }) })
Object.assign(botsMod.viaHooks, { telegram: tgMod.tgBotLine, slack: slackMod.slackBotLine })
slackMod.slackHooks.ai = ({ bot, ...p }, rpc) => (botsMod.botHeard(bot), aiAsk({ ...p, chat: botsMod.botChat(bot), queue: true, origin: slackMod.SLACK_SAYS }, rpc)), Object.assign(slackMod.slackHooks, { aiPick: (p, rpc) => (botsMod.botHeard(botsMod.botIdOf(p.chat)!), aiAnswer({ ...p, origin: slackMod.SLACK_SAYS }, rpc) as ReturnType<typeof aiAsk>), asked: (chat, id) => (m => m?.ask && { ...m.ask, text: m.text, plain: !m.ask.act && !m.ask.perm && !m.ask.inbox })(botAskNow(chat, id)) } satisfies Partial<typeof slackMod.slackHooks>) // M44: a plain question's pick alone (aiAnswer refuses an act's); its chat gone: none
slackMod.slackHooks.tap = (nonce, n) => phoneMod.takeTap({ nonce, n }, false, true)
core.turnEnds.add(lendTurnEnd) // S61: a Browsers tab lent for a turn goes back as it ends
stuckHooks.limit = (t, reset) => phoneMod.limitPhone(t, reset) // X49: a plan limit to the phone, with Continue on the paired agent
phoneMod.limitGo.fn = tab => limitGoOn({ tab })
phoneMod.limitGo.pair = t => limitPair(t)?.name
core.turnEnds.add(turnBack) // U66, C27: a model or effort for one turn: the one before typed again
// M12, M14: a reply in a card's thread: a held turn's Keep, or an ask's no with its words (Slack's gate, as its every call's)
slackMod.slackHooks.card = (channel, ts) => {
  const a = phoneMod.askOfSlack(channel, ts)
  if (!a) return
  return async text => {
    const t = text.trim()
    if (a.held !== undefined) return phoneMod.HELD_SAYS.test(t) ? ((await phoneMod.takeTap({ nonce: a.nonce, n: /^undo/i.test(t) ? 2 : 1 }, false, true)) ?? "It isn't held any more") : `Keep, or nothing: ${phoneMod.UNDO_SAYS}.`
    const no = phoneMod.noOf(a, t)
    if (!no) return 'Its buttons answer it. Any other words here say no, and why.'
    await slackMod.slackHooks.call!('answer', { tab: a.tab, n: no.n, label: no.label, say: t })
    phoneMod.pickedFor(a.tab!, `Picked: ${no.label}`)
    return 'Said no, with your words.'
  }
}
slackMod.slackHooks.botsView = () => botsMod.botsView() ?? []
const answerNo = (method: string, p: Params) => {
  const ok = Object.hasOwn(ANSWER, method) ? ANSWER[method] : undefined
  const why = ok === undefined ? method : ok === true ? '' : ok(p)
  if (why) throw new Error(`answer only from here (${why === method ? method : `${method}: ${why}`}): do that on the Mac itself, or give this device full access there (Settings › Remote access)`)
}
// S5: deny unless allowed: every method says who may call it (FROM, CALLER) or that anyone may (OPEN)
for (const k of Object.keys(api)) if (!FROM.has(k) && !CALLER.has(k) && !OPEN.has(k)) throw new Error(`api's ${k} isn't in FROM, CALLER or OPEN: classify it (src/daemon/gates.ts GATES' who)`)
// M5: an agent's send or screen into another workspace's tab: asked in the app first, as an extension's tool is (Always:
// from that workspace into that one, until Laki restarts). ponytail: kept in memory
const crossOk = new Set<string>()
// an agent's stop or delete of a workflow run: its own workspace's (or a worker's it started) as it is; any other (another
// workspace's, one queued with none yet) asks you, as a removal does. A hidden workspace's run is none (flowGet's words)
async function runAsk(p: Params, what: 'stop' | 'delete') {
  const me = core.agentCaller(p.from)
  if (!me) return
  const r = flowGet({ id: String(p.id ?? '') })
  const ws = core.state.workspaces.find(w => w.id === (r.ws ?? r.pick))
  try {
    if (ws && ownWs(me, ws, '')) return
  } catch { throw new Error(`no workflow run ${r.id}`) }
  await rmAsk(p, `${what} the workflow run ${r.id} (${String(r.flow.name ?? r.workflow).slice(0, 80)})`, what === 'stop' ? 'Its agents stay as they are, in their tabs.' : 'It goes off the list; its workspace and tabs stay.')
}
// an agent's restore of an archived workspace: its tabs start again as they were (their profiles, terminals, its .env
// copied back), so the user says yes first, unless it's a worker it started itself. Recording mode's hidden one is none
async function restoreAsk(p: Params) {
  const me = core.agentCaller(p.from)
  if (!me) return
  const ref = String(p.id ?? '')
  const ws = core.findWs(ref)
  hiddenNo(me, ws, ref)
  if (ws.from === me || !ws.archived) return
  await rmAsk(p, `restore the workspace ${ws.name ?? ws.id}`, 'Its tabs start again as they were archived: its agents in their own modes, its terminals too.')
}
// A64: a workspace's family: its lead (the one that started it, else itself) and every workspace that lead started
const familyOf = (ws: string) => (lead => new Set([lead, ...core.state.workspaces.filter(w => w.from === lead && !w.archived).map(w => w.id)]))(core.state.workspaces.find(w => w.id === ws)?.from ?? ws)
async function crossAsk(p: Params, kind: 'send' | 'screen' | 'emit', target: unknown = p.target, text: unknown = p.text, label?: string) {
  const by = core.agentCaller(p.from)
  if (!by) return
  const name = (id: string) => core.state.workspaces.find(w => w.id === id)?.name ?? id
  const tab = kind === 'emit' || target === null ? undefined : core.resolveTarget(String(target ?? '')) // null: a new tab (tabNew's prompt)
  const to = tab ? tab.workspace : wsRef(String(p.ws ?? ''))
  // Recording mode: a private workspace's screen or terminal is none to an agent of another (no question, so its name
  // never shows), in a missing one's words
  if (kind !== 'emit' && to) hiddenNo(by, core.state.workspaces.find(w => w.id === to), String(target ?? p.ws ?? '').split('/')[0])
  // its own, or one it started (a worker: laki new from its tab, from), whose prompt it wrote anyway: no question
  if (!to || to === by || (kind !== 'emit' && core.state.workspaces.find(w => w.id === to)?.from === by) || crossOk.has(`${kind}:${by}>${to}`)) return
  // A64: a family (a lead and the workers it started, each of them) messages within it unasked, unless its project says ask
  if (kind === 'send' && familyOf(by).has(to) && core.state.projects.find(x => x.id === core.state.workspaces.find(w => w.id === to)?.project)?.teamMessages !== 'ask') return
  const what = label ?? (tab ? tab.name : kind === 'emit' ? `custom.${String(p.name ?? '').replace(/^custom\./, '')}` : 'a new agent tab')
  if (!core.clients.size) throw new Error(`${name(to)} is another workspace: the user allows that in Laki's window, and it isn't open`)
  const agent = core.state.tabs.find(t => t.id === fromTab(p.from))?.name ?? 'An agent'
  const said = kind === 'send' ? String(text ?? '') : kind === 'emit' ? JSON.stringify(p.data ?? {}) : undefined
  const how = await answered({ ev: 'toolAsk', req: randomBytes(8).toString('hex'), cross: kind, agent, from: name(by), to: name(to), target: what, text: said && said.length > 2000 ? `${said.slice(0, 2000)}\n… and ${said.length - 2000} more characters` : said, ws: by, tab: fromTab(p.from) })
  if (how === 'always') crossOk.add(`${kind}:${by}>${to}`)
  else if (how !== 'once') throw new Error(`${tab ? `${tab.name} is in ${name(to)}` : `${what} is for ${name(to)}`}, another workspace: ${how === 'deny' ? 'the user said no' : 'no answer from the user'}`)
}

// a tab's state (laki hook) comes from that tab's agent: with its start's key (LAKI_HOOK, core's spawnTab), else from a
// process of that tab or of none (yours: laki hook typed, a test's). Another tab's process, or a key that isn't this
// start's, is refused: it would end that agent's turn (its queue delivered, a workflow's block ended with words it chose,
// the Done check), run the tool gates on input it chose and fire tool.call. A hook is looked up only without its key
// (whoCalls never does: one per tool call). ponytail: the key is in the agent's env, which a process of yours can
// read; per-tab users are the real fix
async function hookWho(sock: Socket, p: Params, known?: Tab, app = false) {
  if (p.key !== undefined) {
    if (core.hookOk(String(p.tab ?? ''), p.key)) return
    throw new Error("not this tab's start: a tab's state comes from its own agent")
  }
  if (app) return
  const tab = await callerOf(sock, known)
  if (tab === null || sock.readableEnded || sock.destroyed) throw new Error(whyNot.get(sock) ?? core.WHO)
  if (tab && tab.id !== p.tab) {
    log(`hook refused: ${tab.id} reported ${String(p.tab).slice(0, 40)}'s state`)
    throw new Error("a tab's state comes from its own agent")
  }
}

// the ticks' now (storageTidy, archivedTidy, scheduleTick…): a test's daemon only (dir.ts' inRig); any other caller's
// clock is the Mac's, else a date years ahead deletes every storage folder's files at once
const TEST_CLOCK = inRig() && process.env.LAKI_TEST_CLOCK !== '0' // 0: a test's daemon that takes none (api.test's)

// D9: remote access's activity log (remoteLog.ts): every remote call but READS' (gates.ts GATES' read), after it went
// through: D7's answer level's reads (and the passkey's steps: remote.ts logs an unlock itself); what a full-level page
// does beyond ANSWER is a change. A line names the workspace and tab and what was done: a message's or prompt's first 80
// characters, never a secret's value; a terminal's keys once a minute per tab ('input')
for (const k of READS) if (!Object.hasOwn(ANSWER, k)) throw new Error(`READS' ${k} isn't one of ANSWER's (D7): D9 logs what it doesn't call a read`)

// Touch ID (shared/confirm.ts): main mints a ticket once the prompt passed (ticketMint: the app's token from main's own
// process, appPeer; a test's daemon: the rig's), the renderer's call carries it as touchTicket. With settings.touchId on,
// a CONFIRM call without a live one for that action is refused, whoever makes it: the CLI, a phone, an agent, the app's
// own token. A ticket is used once (tried for another action, it's gone too) and lives TICKET_MS; touchTicket is taken
// off every call before its handler
const tickets = new Map<string, { what: ConfirmWhat; until: number }>()
function ticketMint(p: { what?: unknown; now?: unknown }) {
  if (!confirmKnown(p.what)) throw new Error(`a ticket for what? ${Object.keys(CONFIRM).join(', ')}`)
  const now = Date.now()
  for (const [k, t] of tickets) if (t.until < now) tickets.delete(k)
  const ticket = randomBytes(24).toString('hex')
  tickets.set(ticket, { what: p.what, until: (typeof p.now === 'number' ? p.now : now) + TICKET_MS })
  return { ticket }
}
function ticketNo(method: string, params: unknown) {
  if (!params || typeof params !== 'object') return params
  const { touchTicket, ...p } = params as Record<string, unknown>
  if (!core.state.settings?.touchId) return 'touchTicket' in params ? p : params
  const what = confirmOf(method, p, { touchId: true, presets: core.presets(), agent: core.state.settings?.agent, telegram: core.state.telegram?.level, allowHeadless: core.state.settings?.allowHeadless })
  if (!what) return 'touchTicket' in params ? p : params
  const t = typeof touchTicket === 'string' ? tickets.get(touchTicket) : undefined
  if (typeof touchTicket === 'string') tickets.delete(touchTicket)
  if (!t || t.what !== what || t.until < Date.now()) throw new Error(`to ${CONFIRM[what]}, Laki asks for Touch ID first (Settings › General): do it in Laki's window`)
  return p
}

// agentLog.ts: an agent's tab's call (its from, else its caller: whoCalls' own) that changed something (not one of READS,
// nor its own hooks, its events or an attach), or was refused, with why. agentWhat: the call's names and ids only, a
// value of AGENT_WHAT's keys that is a short plain string or a number; never a prompt, a message, a file's text or env
const AGENT_QUIET = new Set(['hook', 'events', 'attach'])
const AGENT_WHAT = ['ws', 'id', 'tab', 'target', 'project', 'preset', 'name', 'act', 'kind', 'mode', 'path', 'file', 'branch', 'base', 'pr', 'script', 'widget', 'action', 'event', 'flow', 'port']
type Who = { ws?: unknown; tab?: unknown }
const agentWhat = (p: Record<string, unknown>) =>
  AGENT_WHAT.flatMap(k => (v => ((typeof v === 'string' && v && v.length <= 120 && !/[\n\r\0]/.test(v)) || (typeof v === 'number' && Number.isFinite(v)) ? [`${k} ${v}`] : []))(p[k])).join(', ') || undefined
const agentKeys = new Map<string, number>() // input: once a minute per tab, as remote access's log
function agentLine(method: string, params: unknown, e?: unknown) {
  try {
    const p = (params && typeof params === 'object' ? params : {}) as Record<string, unknown> & { from?: Who; caller?: Who }
    const by = core.agentCaller(p.from) ? p.from : core.agentCaller(p.caller) ? p.caller : undefined
    if (!by || (e === undefined && (READS.has(method) || AGENT_QUIET.has(method)))) return
    const tab = String(by.tab)
    if (method === 'input' && e === undefined) {
      if (Date.now() - (agentKeys.get(tab) ?? 0) < 60_000) return
      agentKeys.set(tab, Date.now())
    }
    agentDid({ at: Date.now(), tab, ws: core.agentCaller(by)!, method, what: agentWhat(p), ...(e !== undefined && { refused: core.firstLine(e).slice(0, 200) }) })
  } catch {}
}

// toolDays.ts: a call by an agent (its tab's token, S12: known; else the from or caller whoCalls found), counted; its
// hooks aside (Laki's, not the agent's choice). Sync and in a try: nothing awaited, never a call's failure
function toolTally(method: string, params: unknown, known: Tab | undefined, how: 'ok' | 'refused' | 'error', e?: unknown) {
  try {
    if (method === 'hook') return
    const p = (params && typeof params === 'object' ? params : {}) as { from?: unknown; caller?: unknown }
    if (core.agentTab(known && { tab: known.id }) || core.agentCaller(p.from) || core.agentCaller(p.caller)) toolCount(method, how, e)
  } catch {}
}
// known: the agent's tab a call's token is of (S12, /rpc only); app: the call came with the app's token (S1)
// a blocked event loop (a hung daemon: main pings it, the window says so): a tick more than 2 s late is one line in the
// log, with how late and the API methods running or begun in the last two looks (the one that blocked is among them: a
// sync stretch ends before the look, and the look can run before the ticker's late tick, which it then sees one look
// later), at most once a minute. A ticker of its own, not monitorEventLoopDelay: that histogram's reset() forgets its
// last tick too, so a look run after a block but before the histogram's late tick lost the block for good. A late tick
// counts only when the process burned CPU for a tenth of the gap or more (a busy Mac gives a sync stretch's thread only a
// part of a core: half the gap lost real blocks; a Mac asleep or a SIGSTOP burns none: 177 lines a night were sleep).
// ponytail: under a tenth of a core isn't counted, nor a sync child's wait (execFileSync: the login shell, the keychain,
// widgetTrust's git), which burns none of ours; getrusage's children's time would tell it from sleep, node has no call
const running: string[] = []
let begun = new Set<string>()
let begunBefore = new Set<string>()
const TICK = Math.min(500, Math.max(50, Math.floor((Number(process.env.LAKI_LOOP_REPORT_MS) || 2000) / 4)))
const cpuNow = () => (u => u.user + u.system)(process.cpuUsage()) // µs
let tickAt = performance.now()
let cpuAt = cpuNow()
let worst = 0
setInterval(() => {
  const now = performance.now()
  const cpu = cpuNow()
  if ((cpu - cpuAt) / 1000 >= (now - tickAt) / 10) worst = Math.max(worst, now - tickAt - TICK)
  tickAt = now
  cpuAt = cpu
}, TICK).unref()
let lateSaid = 0
setInterval(() => {
  const ms = worst
  worst = 0
  const who = [...new Set([...running, ...begun, ...begunBefore])].slice(0, 6)
  begunBefore = begun
  begun = new Set()
  if (ms <= 2000 || Date.now() - lateSaid < 60_000) return
  lateSaid = Date.now()
  log(`the event loop was blocked for ${(ms / 1000).toFixed(1)} s (API methods running then: ${who.join(', ') || 'none'})`)
}, Number(process.env.LAKI_LOOP_REPORT_MS) || 2000).unref() // tests' shorter
// a remote page's outbox (renderer outbox.ts): a send, an answer or a wsNew it may send again after a lost reply carries its own
// id (cid); the last CIDS of each device (else of the connection; /rpc's: rpc) are kept with their call: a repeat gets
// its answer and isn't done again. A call that failed is forgotten (its retry runs)
const CIDS = 100
const cids = new Map<string, Map<string, Promise<unknown>>>()
async function once(c: core.Conn | undefined, cid: string, run: () => Promise<unknown>) {
  const who = c?.device ?? (c ? (c.remote ? `conn ${c.id}` : 'app') : 'rpc') // the Mac's windows: one, so a send replayed on the socket after a reconnect is applied once
  const kept = cids.get(who) ?? (cids.set(who, new Map()), cids.get(who)!)
  const was = kept.get(cid)
  if (was) return was
  const p = run()
  kept.set(cid, p)
  if (kept.size > CIDS) kept.delete(kept.keys().next().value!)
  p.catch(() => kept.get(cid) === p && kept.delete(cid))
  return p
}
// the busy calls that only touch the view's own state (an agent's hooks, keys, what you looked at, a pane's size): their
// save waits its SAVE_MS with the rest (stateSave.ts); any other call's answer comes once what it changed is written
const SAVE_LATER = new Set(['hook', 'input', 'resize', 'seen', 'unread', 'tabFocus', 'layoutSet', 'layoutMove', 'progress', 'view', 'detach', 'ping', 'presence', 'chatRead', 'chatStep', 'widgetLogs', 'diff', 'termHeld', 'widgetRender', 'widgetContext', 'widgetRuns', 'usage', 'usageDays', 'resources', 'alerts', 'aiState'])
async function call(method: string, params: any, c?: core.Conn, remote = !!c?.remote, sock = c && local.get(c), known?: Tab, app = !!c && apps.has(c), client?: clientsMod.Client, ai = botWork.isAiMade(params)) {
  method = oldName(method) // note.list → noteList, before every check keyed by the name: an alias passes the same ones
  if (params && typeof params === 'object' && 'byClient' in params) params = { ...params, byClient: undefined } // T1: the daemon's to say (clientCalls)
  const h = Object.hasOwn(table, method) ? table[method] : undefined
  if (!h) throw new Error(`unknown method ${method}`)
  if (!TEST_CLOCK && params && typeof params === 'object' && 'now' in params) params = { ...params, now: undefined }
  if (method === 'settingsSet' && params && typeof params === 'object') params = unmasked(params, core.state.settings ?? {}) // S3: the masks a masked view's Settings sends back are the values it has
  if (remote && remoteNo(method, params)) throw new Error(`not over remote access: do that on the Mac itself (${method})`)
  if (remote && remoteMod.levelOf(c?.device) === 'answer') answerNo(method, params) // D7
  if ((method === 'termAnswer' || method === 'termList' || method === 'termRevoke') && !app) throw new Error("only Laki's window allows a terminal") // before whoCalls: an unapproved terminal's would ask about itself
  if (method === 'widgetToolAnswer' && (params as { allow?: unknown } | undefined)?.allow === 'project' && !app) throw new Error("only Laki's window allows a tool for a whole project"); if (method === 'clientAnswer' && !app) throw new Error("only Laki's window allows a trusted client") // T1: as termAnswer's
  if (method === 'remoteQuickAnswer' && !app) throw new Error("only Laki's window allows a remote access page") // quickAsk
  if ((method === 'kcWrapper' || method === 'kcWrapped') && !app) throw new Error("only Laki's window wraps the Keychain's values") // its token only
  if (method === 'botSet' && !app && params && typeof params === 'object' && (['level', 'readOnly', 'folders', 'allow', 'never', 'acts', 'allowTools', 'net', 'inbox', 'alerts', 'tools'].some(k => k in params) || (params as { queue?: unknown }).queue === true)) throw new Error("only Laki's window sets a bot's level, folders, sites, inbox, alerts, tools, its task queue, Never ask and what it merges, ships and archives: its Settings")
  if ((method === 'aiAnswer' || method === 'secretKeep') && params && typeof params === 'object') params = { ...params, window: app } // laki_bot_new's card: made at the window's Yes only (ai.ts); C57: a 1Password reference
  if ((method === 'botProcOut' || method === 'botToolTest') && !app) throw new Error(`only Laki's window ${method === 'botProcOut' ? "reads a bot's command's output: its Activity" : "tests a bot's tools: its Settings › Tools"}`)
  if (method === 'preShip' && !app) throw new Error("only Laki's window runs Ship's Quick check")
  if (!app && params && typeof params === 'object' && agentWaits.permWrites(method, params)) throw new Error("only Laki's window sets the permission ceiling or a stored mode (a bot's, a scheduled task's, an action's, a group's) and a project's MCP tool rules") // A85, S81
  if (/^botVault(Set|Rm|Log)$/.test(method) && !app) throw new Error("only Laki's window changes a bot's vault or reads its log: its Settings › Vault") // 4.2: no agent, bot, CLI or remote access
  if (client && sock) params = await clientCalls(sock, method, params, client)
  else if (sock) params = await whoCalls(sock, method, params, known, app)
  await core.foldersLook(); let r // R363: a far project's facts, a second or two at most
  let ran = false // its method began: a throw after is its error, before it a gate's refusal (toolDays.ts)
  try {
    if (sock) agentNo(method, params ?? {})
    // a bot's tool call (tools.ts aiRpc's bot): kept to its projects, what it starts marked its own (bots.ts); an agent's
    // or a client's bot is dropped (none of theirs to claim)
    const who = params && typeof params === 'object' && !client && !core.agentCaller(params.from) ? botWork.botOfCall(params, ai, !remote && !!sock) : undefined
    const bot = who?.id
    if (params && typeof params === 'object' && ('bot' in params || 'botKey' in params || 'botChat' in params)) params = (({ bot: _, botKey: _k, botChat: _c, ...rest }) => rest)(params)
    // 3.2: a bot's own pages (plans.ts' `bot:<id>`): its own chat's (no project: its own), or the window's; nobody else's
    if (bot && /^plan/.test(method) && method !== 'planCopy' && params && typeof params === 'object' && !params.project) params = { ...params, project: `bot:${bot}` }
    if (bot && method === 'planCopy' && params && typeof params === 'object') params = { ...params, page: { ...(params.page && typeof params.page === 'object' ? params.page : {}), project: `bot:${bot}` } } // A23: a bot copies a page of its own only
    if (params && typeof params === 'object' && typeof params.project === 'string' && params.project.startsWith('bot:') && (bot ? params.project !== `bot:${bot}` : !app && (remote || !!client || !!core.agentCaller(params.from)))) throw new Error("a bot's own pages: only its own chat, or yours (Laki's window, your terminal)")
    if (bot) botsMod.botScope(method, { ...params, bot })
    if (bot && method !== 'botHttp' && vaultMod.HAS_REF.test(JSON.stringify(params ?? ''))) throw new Error("a vault secret goes only into laki_bot_http's request, to its sites: never to another bot, a message, a file or a page") // 4.2
    if ((method === 'wsNew' || method === 'tabNew') && params && typeof params === 'object' && (bot || core.agentCaller(params.from) || core.agentCaller(params.caller))) (perm => perm && (params = { ...params, perm }))(agentWaits.agentPerm(params, bot, method === 'wsNew' ? core.agentTab(params.caller)?.id : undefined /* #6: only wsNew takes its lead's mode */)) // A83: a codex a bot or an agent starts; A85: a bot's own mode
    if (bot && (method === 'wsNew' || method === 'tabNew' || method === 'wsFan') && params && typeof params === 'object' && (method === 'wsFan' && Array.isArray(params.presets) ? params.presets.map((preset: unknown) => ({ ...params, preset })) : [params]).some(agentWaits.botAskless)) throw new Error(`a bot can't start an agent ${core.askless()}: the user starts it`) // A85: the ceiling holds for a bot's own starts too
    if (BOT_OWN.has(method)) params = { ...params, bot, ...(who && { botChat: who.chat }) } // its own: the bot whose chat calls (none: refused); F16: and its chat
    if (method === 'flowStart' && params && typeof params === 'object') params = { ...params, fromBot: bot, fromChat: bot && who?.chat } // W9: a bot's run wakes it, A97: in the thread that started it (none: nobody's, whatever it said)
    if (method === 'phoneSend' && params && typeof params === 'object') params = { ...params, chat: bot && (who?.chat || botsMod.botChat(bot)) } // A49: whose file it is, main's own word
    let task: string | undefined // A117: a bot's task its new workspace is for: checked before it's made, never core's
    if ((method === 'wsNew' || method === 'wsFan') && params && typeof params === 'object' && 'task' in params) (task = bot && botWork.taskFor(bot, params.task)), (params = { ...params, task: undefined })
    if (/^(wsNew|wsFan|tabNew)$/.test(method) && params && typeof params === 'object' && 'files' in params) params = { ...params, files: undefined, ...(bot && { prompt: botWork.botNewFiles(bot, method, params) }) } // F85: a bot's, as laki_send's; anyone else's: dropped
    let wants: ReturnType<typeof typedAsk>['schema'] // A118
    if (/^(wsNew|wsFan|tabNew|send)$/.test(method) && params && typeof params === 'object') ({ params, schema: wants } = typedAsk(bot, method, params))
    if (bot && method === 'wsNew' && typeof params?.prompt === 'string' && params.prompt.trim()) params = { ...params, prompt: params.prompt + botsMod.taskLine(bot, who?.chat) } // W55
    else if (bot && method === 'send' && typeof params?.text === 'string') params = { ...params, text: params.text + botsMod.boardLine(bot, params.target) } // A115
    if ((method === 'tabNew' || method === 'quickNew' || method === 'send' || method === 'stopAll' || method === 'shared' || method === 'wsUpdate') && params && typeof params === 'object') params = { ...params, byBot: bot, ...((method === 'shared' || method === 'wsUpdate') && { byChat: bot && who?.chat }) } // shared: S67, its fact the bot's, never 'you' // U20: a bot's tab is a helper, A41: its message no touch of yours (anyone else's byBot: dropped)
    // R56: whose the message is, told of its turn's end (anyone else's: dropped); laki_ask_agent's (no mode) has its answer as the tool's result already
    if ((method === 'send' || method === 'tabNew') && params && typeof params === 'object') params = { ...params, follow: bot && (method === 'tabNew' || params.mode) ? botsMod.followerOf(bot, who?.chat) : undefined }
    if (/^glance(Put|List|Remove)$/.test(method)) params = { ...params, byBot: bot, byAi: ai && !bot } /* F283: whose card, main's own word */; else if (bot && method === 'tabClose') followsOff(bot, String(params?.id ?? '')), botsMod.joinLeave(bot, t => t.id === params?.id) // its own close: nothing to tell it
    if (method === 'send' && params && typeof params === 'object' && 'files' in params) params = { ...params, files: undefined, ...(bot && { text: `${params.text ?? ''}${botWork.botSendFiles(bot, params.target, params.files)}` }) } // a bot's files, copied where an agent reads them; anyone else's: dropped
    if ((bot || ai) && method === 'scheduleSet' && params?.check !== undefined) throw new Error("only the user sets or drops a scheduled task's check: its script runs as them") // W18
    if ((bot || ai || client) && method === 'wsArchive' && params?.allowLose) throw new Error("only the user archives a workspace whose uncommitted files git can't keep (its menu in the sidebar)") // R109
    if (bot && method === 'scheduleSet' && scheduleMod.botTask(params ?? {})) throw new Error("a bot can't make or change a task that asks a bot or reports to one: the user does") // nor schedule itself
    if (method === 'scheduleSet' && params && typeof params === 'object') params = { ...params, fromBot: bot ?? (app && !ai && params.preset !== undefined && !core.agentCaller(params.from) ? null : undefined) } // S77: main's own word: whose task it is
    if (method === 'ticketMint' && !(app && sock && (inRig() || (process.platform === 'darwin' && (await core.appPeer(sock.remotePort ?? 0)))))) throw new Error("only Laki's app makes a Touch ID ticket, as it asks for Touch ID")
    params = ticketNo(method, params)
    if (sock && method === 'hook') await hookWho(sock, params ?? {}, known, app)
    // alerts.ts: a card that waits goes with its caller (its socket closed: a tool's timeout, a killed CLI); gone is
    // the daemon's alone, never a caller's
    let left: (() => void) | undefined, claimed: (() => void) | undefined // A195: a bot's start on an issue
    if (method === 'alertShow' || method === 'noticeShow' || method === 'popupShow' || method === 'tabConsult' || method === 'dataRestore') params = { ...(params && typeof params === 'object' ? params : {}), gone: sock && !sock.destroyed ? new Promise<void>(r => (sock.once('close', r), (left = () => sock.off('close', r)))) : undefined }
    if (bot && method === 'wsNew' && params && typeof params === 'object') ({ params, free: claimed } = await issueClaim(bot, params))
    running.push(method), begun.add(method)
    try {
      if (process.env.LAKI_TEST_BUSY === method) for (const end = Date.now() + 3000; Date.now() < end; ); // a test's blocked event loop (restart.test.ts)
      const cid = (method === 'send' || method === 'answer' || method === 'wsNew') && typeof params?.cid === 'string' && params.cid ? params.cid.slice(0, 64) : undefined
      ran = true
      r = cid ? await once(c, cid, async () => h(params ?? {}, c)) : await h(params ?? {}, c)
      if (bot && wants) typedOn(bot, method, params, r, wants)
      if (bot) r = botWork.botCalled(bot, method, params, r, who?.chat, task) // what it started is its own; a send goes in its Activity
      if (bot) r = botsMod.botReads(bot, method, r); if (method === 'state') r = picked(r as View, params?.pick); if (bot || ai || client || known /* an agent's tab: an open method has no from */ || core.agentCaller(params?.from)) r = heldMaskDeep(r) /* S116 */ // A75: its reads cut to its projects, Recording mode's private ones out
    } finally {
      running.splice(running.lastIndexOf(method), 1)
      left?.(), claimed?.()
    }
  } catch (e) {
    agentLine(method, params, e)
    toolTally(method, params, known, ran ? 'error' : 'refused', e)
    if (params?.byClient) clientLine(method, params, e)
    throw e
  }
  if (!SAVE_LATER.has(method)) await core.saveFlush() // what it changed is on disk as it answers (stateSave.ts: never throws; one that couldn't is said in the view, and tried again)
  agentLine(method, params)
  toolTally(method, params, known, 'ok')
  if (params?.byClient) clientLine(method, params)
  if (remote && !READS.has(method)) (line => line && activity({ device: deviceName(c?.device), method, line }))(remoteLine(method, params ?? {})) // D9
  // S3: the settings these answer with, whole only to you (your window, your own CLI call): an agent's, remote access's
  // and Laki AI's get them as the view has them; a project's (projectSet, projectAdd…) too
  if (r && typeof r === 'object' && (method === 'settingsSet' || method === 'presetSave' || method.startsWith('project')) && !(c ? own.get(c)?.() : sock && !remote && !core.agentCaller(params?.from)))
    return method === 'settingsSet' ? maskSettings(r as Settings) : method === 'presetSave' ? maskSettings({ presets: r as Settings['presets'] }).presets : maskProject(r)
  return remote ? farAnswer(method, params, r) : r // F284
}

// a request's body, up to max bytes. undefined: the client went away mid-body ('aborted', ECONNRESET), which would
// otherwise reject the handler (unhandledRejection: the trouble bar, safeCrash); nobody reads a reply then
const BODY_MS = 300_000 // a body's time to come whole (server.requestTimeout's, which is off: R61)
async function readBody(req: IncomingMessage, max: number): Promise<Buffer | 'too big' | undefined> {
  const chunks: Buffer[] = []
  let size = 0
  const late = setTimeout(() => req.destroy(), BODY_MS)
  try {
    for await (const chunk of req) {
      chunks.push(chunk)
      if ((size += chunk.length) > max) return 'too big'
    }
  } catch {
    return undefined
  } finally {
    clearTimeout(late)
  }
  return req.complete ? Buffer.concat(chunks) : undefined
}

const server = createServer(async (req, res) => {
  const reply = (code: number, body: unknown) => {
    const text = JSON.stringify(body) // before the head: a body that won't serialize becomes an error reply
    res.writeHead(code, { 'content-type': 'application/json' })
    res.end(text)
  }
  if (!hostOk(req.headers.host)) return reply(421, { error: 'host not allowed' })
  // #5: a shared MCP server (mcpShare.ts): an agent's MCP client, its tab's key in the path; never a page's (no Origin)
  if (req.url?.startsWith('/mcp/')) return req.headers.origin ? reply(403, { error: 'origin not allowed' }) : void mcpShareHttp(req, res, new URL(req.url, 'http://x').pathname).catch(e => !res.headersSent && reply(500, { error: (e as Error).message }))
  if (req.method === 'GET') {
    const u = new URL(req.url ?? '/', 'http://x')
    const w = /^\/widget\/([\w.-]+)$/.exec(u.pathname) // a JS widget's page: its own key, its own CSP
    const plan = u.pathname.startsWith('/plan/') // a brainstorm's prototype: the same
    if (u.pathname.startsWith('/mcp-app/')) return void mcpPage(u.pathname, u.searchParams).then(r => (res.writeHead(r.code, r.headers), res.end(r.body))) // an MCP App's page (mcpApps.ts): its own key, its own CSP
    if (u.pathname.startsWith('/artifact/') || u.pathname.startsWith('/worktree/')) return artifactPage(u.pathname, req.headers.origin, req.headers.host, res, u.searchParams, req.headers.host === `127.0.0.1:${port}` || req.headers.host === `localhost:${port}`) // an artifact in the app's viewer: the key in its path
    if (u.pathname === '/img') return imgPage(u.searchParams, res) // an extension's picture for the app window: the view's key
    if (u.pathname.startsWith('/bot-page/')) return (r => (res.writeHead(r.code, r.headers), res.end(r.body)))(botWork.botPageHttp(u.pathname, u.searchParams)) // X18: a bot's page, its key in the path, the CSP of a prototype
    if (PWA.has(u.pathname)) return pwaPage(u.pathname, res) // M4: the page as an app, while remote access runs
    if (!w && !plan) return page(u.pathname, res) // no secrets: any origin
    const r = w ? widgetPage(w[1], u.searchParams) : planPage(u.pathname, u.searchParams)
    res.writeHead(r.code, r.headers)
    return res.end(r.body)
  }
  if (!originOk(req.headers.origin)) return reply(403, { error: 'origin not allowed' })
  // remote access's PIN (remoteMod.remotePin): from its page only, with the link's key in the body
  if (req.method === 'POST' && req.url === '/pin') {
    if (!req.headers.origin || req.headers.origin !== remoteMod.remoteOrigin()) return reply(403, { error: 'origin not allowed' })
    const raw = await readBody(req, 4096)
    if (!raw) return void res.destroy()
    if (raw === 'too big') return reply(413, { error: 'too big' })
    const body = String(raw)
    try {
      // D3: a paired device's cookie; D5: the address the tunnel says it came from (ipOf)
      const { cookie, ...out } = remoteMod.remotePin(JSON.parse(body) ?? {}, { cookie: req.headers.cookie, ua: String(req.headers['user-agent'] ?? '').slice(0, 400), ip: ipOf(req) })
      if (cookie) res.setHeader('set-cookie', cookie) // HttpOnly: the page never reads it
      return reply(200, out)
    } catch (e) { return reply(200, { error: (e as Error).message }) }
  }
  // M4: a paired device's notification's taps (/tap: nonce:n:sig, as ntfy's), and its Web Push from a page before
  // pushSub (/push: pushSub's params in clear): from the page's origin, with the device's cookie (remoteMod.deviceOf: a
  // stable address, not expired). A tap works on a locked page's device (a notification's button on the phone's lock
  // screen), only one that gets the pushes (its subscription kept); /push never on a locked one (D6, as /rpc)
  if (req.method === 'POST' && (req.url === '/push' || req.url === '/tap')) {
    if (!req.headers.origin || req.headers.origin !== remoteMod.remoteOrigin()) return reply(403, { error: 'origin not allowed' })
    const id = remoteMod.deviceOf(req.headers.cookie)
    if (!id) return reply(401, { error: 'not a paired device' })
    if (req.url === '/push' && remoteMod.deviceLocks(id)) return reply(423, { error: 'this device unlocks on its page first (a passkey)' })
    if (req.url === '/tap' && !remoteMod.devicePushes(id)) return reply(403, { error: 'this device gets no notifications' })
    const raw = await readBody(req, 8192)
    if (!raw) return void res.destroy()
    if (raw === 'too big') return reply(413, { error: 'too big' })
    const body = String(raw)
    if (req.url === '/tap') return phoneMod.tapIn(body).then(() => reply(200, { ok: true }), e => reply(400, { error: (e as Error).message }))
    try {
      return reply(200, pushSub(id, JSON.parse(body || '{}') ?? {}))
    } catch (e) { return reply(400, { error: (e as Error).message }) }
  }
  if (req.method !== 'POST' || req.url !== '/rpc') return reply(404, { error: 'not found' })
  // S12: a tab's own token (LAKI_TAB_TOKEN, this start's: core's spawnTab) is as good as ours, and an agent tab's says
  // who calls: that tab, whatever its process tree became (setsid, a double fork, launchctl) and whatever its env says.
  // A shell tab's only lets the call in: who typed there is looked up as before (an agent's ps reads its env). Never
  // from remote access's page, and not on the WebSocket (the app's)
  const bearer = req.headers.authorization?.replace(/^Bearer /, '')
  const far = !!req.headers.origin && req.headers.origin === remoteMod.remoteOrigin()
  const mine = far ? undefined : core.tabOfToken(bearer)
  // T1: a trusted client's token (clients.ts): /rpc only, never remote access's page; one revoked or unknown says so
  const client = far || mine ? undefined : clientsMod.clientOf(bearer)
  if (!far && !mine && !client && clientsMod.isClientToken(bearer)) {
    // T12: counted, with its caller once the peer lookup says; never the token
    clientLogMod.unknownToken()
    void core.peerWho(req.socket.remotePort ?? 0).then(w => clientLogMod.unknownBy(w.tab ? `a Laki tab (${w.tab.id})` : w.term?.cmd), () => {})
    return reply(401, { error: clientsMod.CLIENT_GONE })
  }
  const device = far && !tokenOk(bearer, req.headers.origin) ? remoteMod.deviceOf(req.headers.cookie) : undefined // D3: a paired device's cookie, from its origin only
  if (device && remoteMod.deviceLocks(device)) return reply(423, { error: 'this device unlocks on its page first (a passkey)' }) // D6: no call outside an unlocked page's socket
  if (!mine && !client && !device && !tokenOk(bearer, req.headers.origin)) return reply(401, { error: 'bad token' })
  if (far && !device && remoteMod.quickHeld()) return reply(423, { error: QUICK_WAITS }) // a quick tunnel's page: its socket's Allow on the Mac first (quickAsk)
  const app = isApp(bearer, req.headers.origin)
  // S14: remote access's /rpc is sealed: a salt of the page's own in x-laki-e2e (never one seen in the last 10 minutes),
  // its body a frame (e2e.ts), the answer one too. A clear call: refused (426). An address whose sealed calls keep
  // failing is refused a while (429: sealedFailed)
  const who = far ? farWho(req) : ''
  if (far && (failsOf(who)?.n ?? 0) >= FAILS_MAX) return reply(429, { error: 'too many failed calls: try again in a minute' })
  const salt = far ? saltOf(req.headers['x-laki-e2e']) : undefined
  if (far && !salt) return req.headers['x-laki-e2e'] ? (sealedFailed(who), reply(400, { error: 'a salt seen before: a replay' })) : reply(426, { error: OLD_PAGE })
  if (salt) res.once('close', () => saltsBusy.delete(salt.h)) // reserved while its body streams and opens: kept by then (saltKeep), or free again
  const raw = await readBody(req, 16 << 20)
  if (!raw) return void res.destroy()
  if (raw === 'too big') return reply(413, { error: 'too big' })
  let body = String(raw)
  let sealedCh: e2e.Channel | undefined
  if (salt) {
    const f = e2e.first(remoteMod.e2eSecrets(req.headers.cookie), salt.b, raw)
    if (!f) return sealedFailed(who), reply(400, { error: 'not sealed with its key' })
    sealedCh = f.ch
    body = String(f.plain)
  }
  const sealedAt = sealedCh ? Number((() => { try { return JSON.parse(body)?.at } catch { return NaN } })()) : 0
  const reply2 = (code: number, o: object) => (sealedCh ? (res.writeHead(code, { 'content-type': 'application/octet-stream' }), res.end(sealedCh.seal(JSON.stringify(o)))) : reply(code, o))
  if (sealedCh && !(Math.abs(Date.now() - sealedAt) <= SEALED_AGE)) return sealedFailed(who), reply2(400, { error: "a sealed call from more than 5 minutes ago: a replay, or this Mac's clock is off" })
  if (far) remoteMod.remoteSeen() // T10: a device used it
  const unkept = salt && saltKeep(salt.h)
  if (unkept) return reply2(503, { error: unkept })
  try {
    const { method, params } = JSON.parse(body)
    // S1: the app's token for the app's own process, with daemon.json's: a daemon it didn't start (appPeer checks it)
    if (method === 'termHeld') return reply(200, { result: !far && (await termHeld(req.socket)) }) // S1: the CLI's own, while its call waits for Allow this terminal
    if (method === 'appPair') return reply(200, !far && !mine && !client && !app && (await core.appPeer(req.socket.remotePort ?? 0)) ? { result: { token: appToken } } : { error: "only Laki's app gets its token" })
    // remote access's: a Conn of its own (no socket to look up), its device's for D7's level
    reply2(200, { result: (await (far ? call(method, params, { id: 0, remote: true, ...(device && { device }), send: () => {} }) : call(method, params, undefined, false, req.socket, mine?.kind === 'agent' ? mine : undefined, app, client))) ?? null })
  } catch (e) { reply2(200, { error: (e as Error).message }) }
})
// R61: no limit of node's on a whole request (a consult's answer takes 10 minutes): its headers still have 30 s, its body
// BODY_MS, and a handler its caller's own time
server.requestTimeout = 0
server.headersTimeout = 30_000
const wss = new WebSocketServer({ noServer: true, maxPayload: 34 << 20 }) // an attached 25 MB file (fileSave), in base64. ponytail: /rpc stays at 16 MB: the app's own go over the socket
let clientSeq = 0
server.on('upgrade', (req: IncomingMessage, socket, head) => {
  const url = new URL(req.url ?? '', 'http://x')
  // S11: remote access's page sends its token in its first message, never in the URL (a proxy's or Cloudflare's log
  // would keep it); so does the app's window (API 263: { auth } first, within 5 s), and a node client may send
  // Authorization: Bearer. A ?token= (before 263) is refused, whatever it holds, closed saying why
  const far = !!req.headers.origin && req.headers.origin === remoteMod.remoteOrigin()
  let tok = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1]
  if (url.pathname !== '/ws' || !hostOk(req.headers.host) || !originOk(req.headers.origin) || (!far && tok !== undefined && !tokenOk(tok, req.headers.origin))) {
    refusedWs(`${req.socket.remoteAddress ?? '?'} ${req.headers.origin ?? '(no origin)'}`)
    socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n')
    return
  }
  if (url.searchParams.has('token')) {
    refusedWs(`${req.socket.remoteAddress ?? '?'} ${req.headers.origin ?? '(no origin)'} (a token in the URL)`)
    return wss.handleUpgrade(req, socket, head, ws => ws.close(4400, 'a token in the URL is refused: send { auth } first'))
  }
  wss.handleUpgrade(req, socket, head, ws => {
    if (!far && tok !== undefined) return opened(ws)
    if (!far) {
      const late = setTimeout(() => (refusedWs(`${req.socket.remoteAddress ?? '?'} ${req.headers.origin ?? '(no origin)'} (no auth message)`), ws.close(4401, 'no auth')), 5000)
      return void ws.once('message', (raw, binary) => {
        clearTimeout(late)
        let said: unknown
        try {
          said = !binary && Buffer.isBuffer(raw) && raw.length <= 4096 && JSON.parse(String(raw))?.auth // { auth } only: a big one isn't decoded or parsed
        } catch {}
        if (typeof said === 'string' && tokenOk(said, req.headers.origin)) return (tok = said), opened(ws)
        refusedWs(`${req.socket.remoteAddress ?? '?'} ${req.headers.origin ?? '(no origin)'} (a bad auth message)`)
        ws.close(4401, 'bad token')
      })
    }
    // S14: its salt in clear, then its first message within 5 s, sealed (e2e.ts): { auth: <its token> }; a clear one
    // (a page from before S14) or one no secret opens closes it, nothing else sent
    const salt = e2e.salt()
    ws.send(JSON.stringify({ e2e: 1, salt: salt.toString('base64') }))
    const late = setTimeout(() => ws.close(4401, 'no auth'), 5000)
    ws.once('message', (raw, binary) => {
      clearTimeout(late)
      if (!binary) return ws.close(4426, OLD_PAGE)
      // its first frame: the page's own 16 bytes of salt, then the sealed auth; the key from both salts, so neither side's
      // old session can be played to the other
      const frame = Buffer.isBuffer(raw) ? raw : Buffer.concat(raw as Buffer[])
      const f = frame.length > 16 ? e2e.first(remoteMod.e2eSecrets(req.headers.cookie), Buffer.concat([salt, frame.subarray(0, 16)]), frame.subarray(16)) : undefined
      let said: unknown
      try {
        said = f && JSON.parse(String(f.plain))?.auth
      } catch {}
      if (f && typeof said === 'string' && tokenOk(said, req.headers.origin)) return opened(ws, undefined, f.ch, remoteMod.quickHeld() ? { code: confirmCode(createHash('sha256').update(salt).update(frame.subarray(0, 16)).digest()), from: remoteMod.deviceName(req.headers['user-agent']) } : undefined)
      const device = f && remoteMod.deviceOf(req.headers.cookie) // D3: a paired device: its cookie, with the Origin checked above
      if (device) return opened(ws, device, f.ch)
      refusedWs(`${req.socket.remoteAddress ?? '?'} ${req.headers.origin} (${f ? 'a bad auth message' : 'not sealed with its key'})`)
      ws.close(4401, f ? 'bad token' : 'bad key')
    })
  })
  function opened(ws: import('ws').WebSocket, device?: string, ch?: e2e.Channel, hold?: { code: string; from: string }, peer?: { tab?: Tab; term?: core.Term }) {
    // S1, S12: a local socket that isn't the app's window: whose process first, nothing sent or kept until it's known (its
    // early calls held, then run). Not found (setsid, a double fork, a launchd job: no tab, no terminal): closed 4401, as
    // /rpc fails closed; an agent tab's: closed 4403 (its CLI and hooks use /rpc, never the window's stream)
    if (!far && !peer && !isApp(tok, req.headers.origin)) {
      const early: [import('ws').RawData, boolean][] = []
      const keep = (raw: import('ws').RawData, binary: boolean) => void early.push([raw, binary])
      ws.on('message', keep)
      const at = `${req.socket.remoteAddress ?? '?'} ${req.headers.origin ?? '(no origin)'}`
      return void peerOf(req.socket).then(
        p => {
          if (ws.readyState !== ws.OPEN) return ws.off('message', keep)
          if (p.tab && core.agentCaller({ ws: p.tab.workspace, tab: p.tab.id })) return ws.off('message', keep), refusedWs(`${at} (an agent's tab)`), ws.close(4403, "an agent's tab: call /rpc")
          const go = () => {
            ws.off('message', keep)
            if (ws.readyState !== ws.OPEN) return
            opened(ws, device, ch, hold, p)
            for (const [raw, binary] of early) ws.emit('message', raw, binary)
          }
          // S1: a terminal of its own gets nothing (no view, no events) until you allow it, as its /rpc calls wait
          if (!p.tab && p.term && !core.termOk(p.term)) return void termAsk(p.term).then(go, (e: Error) => (ws.off('message', keep), refusedWs(`${at} (a terminal not allowed)`), ws.close(4403, e.message.slice(0, 120))))
          go()
        },
        (e: Error & { pid?: number }) => void otherLaki(e.pid).then(other => (ws.off('message', keep), refusedWs(`${at} (${other ?? core.WHO})`), ws.close(4401, core.WHO))), // R8: another Laki's window: its bundle's path
      )
    }
    if (device) devSocks.set(ws, device), ws.once('close', () => devSocks.delete(ws))
    if (far) farSocks.add(ws), ws.once('close', () => farSocks.delete(ws))
    const locked = !!device && remoteMod.deviceLocks(device) // D6: its page unlocks first (a passkey, or the PIN)
    const app = isApp(tok, req.headers.origin) // S1: the app's window: yours, never looked up
    // S7: its process is in an agent's tab, couldn't be found, or it's remote access's page (a phone is on camera too): in
    // Recording mode its state has no private workspace. Until its process is known, in that mode: as an agent's
    let agent = !app && (far || !!core.state.settings?.recording)
    let known = far || app // a local one's is known before it's kept (peer)
    let mine = app // S3: its process is known and in no agent's tab (your window, your own listener): the view's secrets go to it
    let wsTerm: core.Term | undefined // S1: a terminal of its own: the secrets only while it's allowed (Revoke, 12 hours idle: masked from the next state on)
    const mineNow = () => mine && (!wsTerm || core.termOk(wsTerm))
    // S7 for a terminal no longer allowed (12 hours idle): Recording mode's filter as an agent's. Asked only in that mode
    const asAgent = () => agent || (!!wsTerm && !core.termOk(wsTerm))
    const c: core.Conn = {
      id: ++clientSeq,
      ...(url.searchParams.get('patch') === '1' && { patch: itemsKnown(url.searchParams.get('items')) }), // P2: the renderer's (api.ts): states as patches; R140: and the lists it takes by item
      remote: far,
      ...(device && { device, at: Date.now(), ip: ipOf(req) }),
      ...((locked || hold) && { locked: true, asked: new Set() }),
      ...(hold && { held: true }), // a quick tunnel's page: nothing but its wait until the Mac allows it (quickAsk)
      send: msg => {
        if (ws.readyState !== ws.OPEN) return
        if (c.locked && !lockOk(c, msg)) return // D6: locked, nothing of Laki's but how to unlock and its calls' answers
        // a stalled client (asleep, hung): drop it rather than buffer without bound; it reconnects and
        // re-attaches from a snapshot
        if (ws.bufferedAmount > 32 << 20) return ws.terminate()
        const isState = typeof msg === 'string' ? msg.startsWith('{"ev":"state"') : (msg as { ev?: unknown })?.ev === 'state'
        // S7: in Recording mode a private workspace's events (its turns, asks, notices, output) as its state: none
        if (!isState && core.state.settings?.recording && asAgent() && isHiddenEvent(typeof msg === 'string' ? JSON.parse(msg) : msg, core.state)) return
        if (isState && !known) return
        if (isState) {
          const m = (typeof msg === 'string' ? JSON.parse(msg) : msg) as { ev: 'state'; view: View; snap?: Sent; json?: string }
          const yours = mineNow() // a state only: termOk per message would run on every byte of a screen
          const hide = agent || (!!wsTerm && !yours) // a terminal not allowed (any more): Recording mode's view as an agent's
          const needsMask = !yours || (hide && !!core.state.settings?.recording)
          const view = needsMask
            ? (v => (far && v.remote ? { ...v, remote: { ...v.remote, level: remoteMod.levelOf(c.device) } } : v))((v => (yours ? v : masked(v)))(hide ? recorded(m.view) : m.view))
            : m.view
          if (c.patch) {
            // P2: what changed since its last, as this client sees it (masked or not); the whole view first (hello)
            const d = viewDiff(c.sent, view as unknown as Record<string, unknown>, needsMask ? undefined : m.snap, c.patch)
            c.sent = d.sent
            if (!d.msg) return
            msg = d.msg
          } else msg = needsMask ? { ev: 'state', view } : (m.json ??= JSON.stringify({ ev: 'state', view }))
        }
        const text = typeof msg === 'string' ? msg : JSON.stringify(far ? farEvent(msg) : msg) // F284
        ws.send(ch ? ch.seal(text) : text) // S14: remote access's, sealed
      },
    }
    // looked up as it opens: the app's first keys don't wait. In Recording mode the first state waits for it (S7)
    if (app) apps.add(c)
    if (!c.remote) local.set(c, req.socket)
    if (peer) (agent = false), (mine = true), (wsTerm = peer.term), (known = true) // S1: known before it's kept (above); a terminal not allowed yet: no secrets
    if (wsTerm) (k => (termSocks.set(k, (termSocks.get(k) ?? new Set()).add(ws)), ws.once('close', () => termSocks.get(k)?.delete(ws))))(wsTerm.key) // termRevoke closes it
    own.set(c, () => mineNow())
    core.clients.add(c)
    // the first state: whose it is is known by now (S3: yours has the secrets, and it draws it once)
    const first = () => ((known = true), core.clients.has(c) && (c.held ? c.send({ ev: 'awaitingMacApproval' }) : c.locked ? lockedSay(c) : (core.hello(c), offer(c))))
    first()
    const dk = device && ch ? remoteMod.deviceKeyNew(req.headers.cookie) : undefined // S14: a paired device's own key, given inside its sealed socket (its next visits have no link)
    if (dk) ws.send(ch!.seal(JSON.stringify({ ev: 'e2e-device', key: dk.toString('base64') }))) // past a locked page's filter: it can't come in again without it
    if (device && ch && remoteMod.pwaOn()) (p => p && ws.send(ch.seal(JSON.stringify({ ev: 'pins', ...p }))))(pinsNow()) // #P1: the page's files' hashes, sealed only (a quick tunnel: no worker to pin them)
    if (!c.remote) core.envAgain()
    if (!c.locked) widgetAsks(c), noticesTo(c), termAsksTo(c) // an extension's asks still waiting: this window shows them too; and the notices up (D6: a locked page's once it unlocks)
    if (core.clients.size === 1) widgetTick(undefined, 'open'), scheduleMod.reminderTick(), widgetEvent('app.open') // the app is back: what fell due meanwhile
    if (hold) quickAsk(c, ws, hold.code, hold.from)
    ws.on('message', async (raw, binary) => {
      let m: { id?: number; method: string; params?: any }
      try {
        m = JSON.parse(ch ? String(ch.open(binary ? (raw as Buffer) : Buffer.alloc(0))) : String(raw)) // S14: a frame that isn't sealed, a wrong tag or a counter seen: the socket closes
        if (ch) remoteMod.remoteSeen() // T10: a device's frame
      } catch (e) {
        if (ch) ws.close(4400, (e as Error).message.slice(0, 100))
        return
      }
      if (c.held) return void (m.id !== undefined && (c.asked?.add(m.id), c.send({ id: m.id, error: QUICK_WAITS }))) // quickAsk: not one call till the Mac allows it
      if (m.method === 'pinBad') return void (c.device && ch && pinBad(c.device, m.params?.bad)) // #P1: its worker's report, a paired device's sealed socket only (no api method: nothing else may say it); a locked page's too (it can't unlock past the warning)
      // D6: a paired device's page: its last call kept; a passkey one's locked again after its idle minutes, and while
      // locked only the unlock calls (even with remote access stopped meanwhile); one whose lock is gone for good opens
      if (c.device) {
        const now = Date.now()
        if (c.locked && remoteMod.lockGone(c.device)) unlocked(c)
        else if (!c.locked && remoteMod.deviceLocks(c.device) && remoteMod.idleMs() > 0 && now - (c.at ?? now) > remoteMod.idleMs()) lock(c)
        if (c.locked && m.id !== undefined) c.asked?.add(m.id)
        if (c.locked && !UNLOCK.has(m.method)) return m.id !== undefined && c.send({ id: m.id, error: 'locked: unlock with Face ID, Touch ID or the PIN' })
        c.at = now
      }
      if (m.method === 'attach') {
        const sock = local.get(c)
        // S7: in Recording mode a private workspace's terminal is none to a socket whose view hides it (a phone's, an
        // agent's): no stream, no snapshot, no wake, the error a missing one gets (nothing tells it's there)
        if (core.state.settings?.recording && asAgent() && core.recHidden(core.state.tabs.find(t => t.id === m.params?.tab)?.workspace ?? '')) return c.send({ id: m.id, error: `no session ${m.params?.tab}` })
        // D7: answer only reads a terminal (SECURITY.md): never wakes it (tabWake is Full's), never answers its queries
        const answer = !!c.remote && remoteMod.levelOf(c.device) === 'answer'
        try {
          if (sock) await crossAsk(await whoCalls(sock, 'attach', { target: m.params?.tab }, undefined, apps.has(c)), 'screen') // another workspace's terminal: asked, as a screen read
        } catch (e) { return c.send({ id: m.id, error: (e as Error).message }) }
        try {
          if (!answer) resourcesMod.wake(m.params?.tab) // a look wakes an agent put to sleep
        } catch (e) {
          log('wake', e) // its folder gone: the old screen, which says so
        }
        const s = core.sessions.get(m.params?.tab)
        if (!s) return c.send({ id: m.id, error: `no session ${m.params?.tab}` })
        if (m.params.cols) core.resize(s.tab, m.params.cols, m.params.rows)
        const ro = m.params.ro === true || answer // K1: an extension's terminal shown only: no keys, no replies
        return s.attach(
          c,
          m.params.cols,
          m.params.rows,
          r => c.send(r ? { id: m.id, result: { ...r, responder: !ro, exited: s.exited } } : { id: m.id, error: 'superseded by a newer attach' }),
          ro,
          Number.isInteger(m.params.lines) && m.params.lines > 0 ? m.params.lines : undefined, // E33: a phone's: its newest lines alone
        )
      }
      try {
        const result = await call(m.method, m.params, c)
        if (m.id !== undefined) c.send({ id: m.id, result: result ?? null })
      } catch (e) { if (m.id !== undefined) c.send({ id: m.id, error: (e as Error).message }) }
    })
    ws.on('close', () => {
      core.clients.delete(c), looked(c)
      cids.delete(`conn ${c.id}`)
      if (wrappers.has(c)) wrapperSet(c, false) // the last wrapping window gone: plain from now (keychain.ts)
      for (const s of core.sessions.values()) s.detach(c)
    })
  }
})

const listening = new Promise<void>(r => server.once('listening', () => r()))
void remoteMod
  .reapChildren()
  .catch(e => log('reapChildren', e)) // L14: tunnels a crashed daemon left running
  .then(() => listening) // tunnelsBack skips the daemon's own port: known once it listens
  .then(() => (remoteMod.remoteBack(), remoteMod.tunnelsBack())) // then the ones state.json kept (remote access first: My domain's on the tunnels' connector): after them, so none of theirs is stopped
  .catch(e => log('tunnelsBack', e))
// an install from before hideSecrets: asked once, in Laki's window (a notice kept until answered), to turn it on
if (core.askSecrets.on) {
  const held = envSplit(core.plainEnv(), envAllowOf('claude', core.presetNamed('claude')?.envAllow)).held
  if (held.length)
    void Promise.resolve()
      .then(() => alertShow({ title: 'Secret-looking variables reach your agents', text: `Laki was started with ${held.length} (${held.slice(0, 4).join(', ')}${held.length > 4 ? '…' : ''}), and every agent gets them. Hide them? An agent's own sign-in key and what you set in Settings, a project or a profile still go through.`, choices: ['Hide them', 'Not now'] }, 'notice', 'Laki'))
      .then(a => (a as { choice?: string; timedOut?: boolean }).timedOut || core.settingsSet({ hideSecretsAsked: true, ...((a as { choice?: string }).choice === 'Hide them' && { hideSecrets: true }) }))
      .catch(e => log(`hideSecrets: no notice (${(e as Error).message})`))
}
// R9: an install from before the pty host's default: asked once, as hideSecrets is (its terminals in the daemon meanwhile)
if (core.askPty.on)
  void Promise.resolve()
    .then(() => alertShow({ title: 'Keep terminals alive when Laki restarts?', text: "Your agents' terminals then run in a process of their own: Laki's updates and restarts leave them running, and they come back as they were. New terminals from then on.", choices: ['Turn on', 'Not now'] }, 'notice', 'Laki'))
    .then(a => (a as { timedOut?: boolean }).timedOut || core.settingsSet({ ptyHostAsked: true, ...((a as { choice?: string }).choice === 'Turn on' && { ptyHost: true }) }))
    .catch(e => log(`ptyHost: no notice (${(e as Error).message})`))
void Promise.resolve().then(backupMod.restoreSaid).then(makingSaid).then(() => beforeLate(file => backupMod.dataBackup({ file }))).then(backupMod.missedSaid) // R47, R188, R364
// T10: remote access about to turn itself off: a push with Keep and a line in the window; off: a notice with Turn on again
remoteMod.remoteHooks.warn = text => (phoneMod.phoneRemoteIdle(text), broadcastApps({ ev: 'remoteIdle', text }))
remoteMod.remoteHooks.off = (text, again) =>
  void Promise.resolve()
    .then(() => alertShow({ title: 'Remote access is off', text: `${text}. Your devices stay paired.`, choices: ['Turn on again', 'OK'] }, 'notice', 'Laki'))
    .then(a => (a as { choice?: string }).choice === 'Turn on again' && again())
    .catch(e => log(`remote access: ${(e as Error).message}`))
phoneMod.remoteKeepHook.fn = () => void remoteMod.remoteKeep()
phoneMod.remotePage.fn = () => (v => (v?.url && !v.open ? v.url : undefined))(remoteMod.remoteView()) // a workflow ask's More: the origin alone
// R8: an archived workspace deleted within a day: a notice in Laki's window (kept until answered), Keep postpones it
Object.assign(resourcesMod.turnsOf, { kept: turnsKept, drop: turnsDrop }) // Disk's kept turns (resources.ts turnsOf: no import of turns.ts there)
archiveMod.soonSay.fn = ws => {
  const what = ws.soon?.what ?? []
  const text = `It was archived ${core.state.settings?.archivedDays} days ago and goes tomorrow${what.length ? `: ${what.join(' and ')} go to the trash` : ' (its branch stays)'}.`
  void Promise.resolve()
    .then(() => alertShow({ title: `${ws.name ?? ws.id} will be deleted`, text, choices: ['Keep', 'OK'], to: ws.id }, 'notice', 'Laki'))
    .then(a => (a as { choice?: string }).choice === 'Keep' && archiveMod.archivedKeep({ ws: ws.id }))
    .catch(e => log(`${ws.id}: no notice (${(e as Error).message})`))
}
await Promise.race([core.termStart().catch(() => {}), new Promise(r => setTimeout(r, 3000))]) // S1: the terminal that started this daemon is yours from the start (ps slow: not waited past 3 s)
server.listen(Number(process.env.LAKI_PORT || 0), '127.0.0.1', () => {
  const addr = server.address()
  port = typeof addr === 'object' && addr ? addr.port : 0
  const info = join(dir, 'daemon.json')
  writeAtomic(info, JSON.stringify({ port, token, pid: process.pid }), 0o600) // a CLI reading it meanwhile sees the old or the new, never half
  if (appPipe)
    try {
      if (fstatSync(3).isSocket() || fstatSync(3).isFIFO()) writeSync(3, `${appToken}\n`) // S1: to the app that started us
      closeSync(3)
    } catch {}
  log(`laki daemon on 127.0.0.1:${port} (pid ${process.pid}, data ${dir})`)
  // writeAtomic's 0600 default (0.86): Laki's own files an older daemon left at the umask's 0644, narrowed once, quietly
  for (const f of ['usage-days.json', 'skill-loads.json', 'tool-days.json', 'usage-today.json', 'usage-scan-v1.json', 'usage-hosts-v1.json', 'browser-gate.json', 'starts.json', ...(() => { try { return readdirSync(join(dir, 'widget-data'), { recursive: true }).map(n => join('widget-data', String(n))).filter(n => n.endsWith('.json')) } catch { return [] } })()])
    try {
      const st = lstatSync(join(dir, f)) // a link's target or a folder: left as is
      if (st.isFile() && st.mode & 0o077) chmodSync(join(dir, f), 0o600)
    } catch {}
  remoteMod.setDaemonPort(port)
  void tgMod.tgStart() // Settings › Telegram: its bot's name once, the long poll while it's paired
  slackMod.slackStart() // X9: its socket while someone's paired
  serversMod.serversStart() // X10
  // H4.5: idle, nobody looking: no client connected, or no agent running and either no window shown or the Mac away (its
  // screen locked or no input for 10 minutes, by the app's presence: phone.ts) with no remote page shown (a phone looking
  // keeps it awake, as a window does). A presence older than 2 minutes says nothing (a headless daemon, a browser only).
  // Not in the rig, where tests call with no window: LAKI_IDLE=1 tests it
  const away = () => {
    const p = phoneMod.presenceNow()
    const age = p ? Date.now() - p.at : Infinity
    return age < 120_000 && (p!.locked || p!.idle + age / 1000 >= 600)
  }
  if (!inRig() || process.env.LAKI_IDLE === '1')
    ticks.setIdle(() => {
      if (!core.clients.size) return true
      if (core.state.tabs.some(t => core.rt.get(t.id)?.status === 'running')) return false
      const shown = [...core.clients].filter(c => c.view?.shown !== false)
      return !shown.length || (away() && !shown.some(c => c.remote))
    })
  ticks.register('snoozeTick', Number(process.env.LAKI_SNOOZE_MS) || 60000, () => (core.snoozeTick(), lendTick()), { idle: 'keep' }) // Needs you's snoozes, back on time; S61: a lent Browsers tab past its 30 minutes
  ticks.register('laterTick', Number(process.env.LAKI_LATER_MS) || 30_000, () => laterMod.laterTick(), { idle: 'keep' }) // Send later's due messages (later.ts)
  ticks.register('scanPorts', Number(process.env.LAKI_PORT_SCAN_MS || 5000), resourcesMod.scanPorts, { idle: 'slow' })
  const prMs = Number(process.env.LAKI_PR_SCAN_MS) // tests' pace; else each minute, scanning every settings.prScan minutes
  ticks.register('prTick', prMs || 60000, () => (prMs ? prMod.scanPRs(process.env.LAKI_PR_BG === '1', undefined, 'timer') : prMod.prTick()), { idle: 'slow' }) // LAKI_PR_BG: tests of the timer's own (bg) scans
  ticks.register('diskTick', Number(process.env.LAKI_DISK_TICK_MS) || 30_000, () => (void ((core.diskFullNow() || core.saveErrNow()) && core.save()), filesRetry()), { idle: 'keep' }) // R4: a full disk (or any failed write): the state written once it works
  ticks.register('mcpAuthTick', Number(process.env.LAKI_MCP_AUTH_MS) || 20_000, () => mcpAuthTick(), { idle: 'slow' }) // an MCP server that needs a sign-in, read off a claude or codex tab's screen (mcpAuth.ts)
  ticks.register('loadTick', Number(process.env.LAKI_LOAD_MS) || 30_000, () => resourcesMod.loadTick(), { idle: 'slow' }) // #1: short on memory or overloaded
  ticks.register('simSweep', Number(process.env.LAKI_SIM_SWEEP_MS) || 60_000, () => simSweep(), { idle: 'keep' }) // #6: devices nobody uses, to sleep (while nobody looks above all)
  ticks.register('buildTick', Number(process.env.LAKI_BUILD_TICK_MS) || 3_600_000, () => buildMod.buildTick(), { idle: 'keep' }) // #2: build output of idle workspaces, daily with settings.buildClean on
  ticks.register('diskLowTick', Number(process.env.LAKI_DISK_LOW_MS) || 5 * 60_000, () => resourcesMod.diskLowTick(), { idle: 'slow' }), ticks.register('batteryTick', Number(process.env.LAKI_BATTERY_MS) || 5 * 60_000, () => batteryTick(), { idle: 'keep' }) // before it's full: a notice once a low spell (tests' shorter); F90
  ticks.register('dndTick', 20_000, () => core.dndTick(), { idle: 'keep' }) // U8: Do not disturb ends on time, its digest shown
  ticks.register('logTick', 1_800_000, () => void rotateLog(join(dir, 'daemon.log'), true), { idle: 'keep', unref: true }) // R3: past 10 MB while it runs too (copied to .1, then cut: stdout stays open on it), not only at its start
  ticks.register('ghHour', Number(process.env.LAKI_GH_HOUR_MS) || 3_600_000, core.ghHour) // Laki's own gh calls, an hour's, in its log (tests: LAKI_GH_HOUR_MS)
  ticks.register('screensSave', screensMod.SCREEN_EVERY(), () => screensMod.screensSave(), { idle: 'slow' }) // #S1: shell tabs' screens whose output changed, kept for a restart
  ticks.register('backupTick', Number(process.env.LAKI_BACKUP_MS) || 3_600_000, () => void backupMod.backupTick(), { idle: 'keep' }) // #B2: the weekly backup, when it's due (tests: LAKI_BACKUP_MS, both the tick and the week)
  ticks.register('sweepRunning', Number(process.env.LAKI_SWEEP_MS) || 2000, core.sweepRunning, { idle: 'slow' }) // tests' shorter
  ticks.register('turnBackTick', 2000, () => turnBackTick()) // R144: a model or effort for one turn that its end missed
  ticks.register('unansweredTick', 2000, () => unansweredTick()) // questions an agent moved past, for Needs you › Unanswered (only projects with it on)
  ticks.register('hookTick', 30000, () => core.hookTick(), { idle: 'slow' }) // hooks not heard: a tab's strip says so
  ticks.register('wsHide', 2000, () => hideTick(), { idle: 'keep' }) // C8: a hidden workspace back once its time passed or a tab of it asks
  ticks.register('warmCompact', 20000, () => warmTick()) // C4: a big idle Claude chat compacted before its cache goes cold (settings.warmCompact)
  ticks.register('shellTick', 2000, () => core.shellTick(), { idle: 'pause' }), ticks.register('plainTick', 2000, () => plainTick()) // U378: a terminal that asks [y/N]
  ticks.register('shellCwds', Number(process.env.LAKI_SHELL_CWDS_MS) || 60_000, shellsMod.shellCwds, { idle: 'pause' }) // a crash's next start: each shell in its folder (none moves while you're away)
  ticks.register('sleepTick', 60000, () => resourcesMod.sleepTick())
  ticks.register('wakeTick', Number(process.env.LAKI_WAKE_MS) || 5000, () => wakeTick()) // A36
  ticks.register('longTurnTick', 60000, () => longTurnTick())
  ticks.register('ticketTick', Number(process.env.LAKI_TICKET_TICK_MS || 30000), () => ticketTick(), { idle: 'slow' }) // linked tickets: each due workspace's script
  ticks.register('policyTick', 300000, policyTick), ticks.register('health', 86_400_000, () => void health(), { idle: 'keep' }), setTimeout(() => void health(), 60_000).unref() // F63: once it's up (not in its start's rush), then daily
  ticks.register('scanStats', Number(process.env.LAKI_STAT_SCAN_MS || 10000), () => filesMod.scanStats(), { idle: 'slow' })
  ticks.register('scanOverlaps', Number(process.env.LAKI_OVERLAP_MS || 15000), filesMod.scanOverlaps, { idle: 'slow' }) // Collision radar
  ticks.register('meterTick', Number(process.env.LAKI_METER_MS || 10000), () => (metersMod.meterTick(), capTick()), { idle: 'slow' }) // claude's and codex's transcripts: the tabs' context and usage
  reviewsMod.reviewsWire(), landWire(), silentWire(core.changed), ticks.register('silentTick', SILENT_TICK, () => silentTick({ ...aiWake, push: phoneMod.botPhone })) // A134
  ticks.register('watchLimits', 30000, () => core.watchLimits())
  ticks.register('copied', Number(process.env.LAKI_COPIED_MS || 60_000), copiedTick, { unref: true }) // copied files the checkout changed (copied.ts; the env: tests')
  ticks.register('usageScan', Number(process.env.LAKI_SCAN_MS || 15 * 60_000), () => (usageScan(), void hostScan()), { unref: true }) // every agent chat on this Mac (settings.usageAll), and on its SSH hosts (hourly)
  ticks.register('remoteTick', 15000, () => (remoteMod.remoteTick(), idleLock()))
  ticks.register('shareTick', 15000, () => remoteMod.shareTick())
  ticks.register('tunnelTick', 15000, () => remoteMod.tunnelTick())
  ticks.register('scheduleTick', 30000, () => (flowSlept(napTick(Date.now())), scheduleMod.scheduleTick())) // W113: a sleep just over is known first
  ticks.register('eventTick', Number(process.env.LAKI_EVENT_TICK_MS || 180000), () => scheduleMod.eventTick(), { idle: 'slow' }) // T4: GitHub's events for tasks on them
  ticks.register('outboxTick', Number(process.env.LAKI_OUTBOX_MS) || 5000, () => outboxTick(), { idle: 'keep' }), ticks.register('pendingTick', 30000, () => scheduleMod.pendingTick())
  ticks.register('reminderTick', 30000, () => scheduleMod.reminderTick())
  ticks.register('memoryTick', 1800000, () => memoryTick())
  ticks.register('archiveIdleTick', 1800000, () => prMod.archiveIdleTick())
  ticks.register('gitTidyTick', 3600000, () => gitTidyMod.gitTidyTick()) // B8: a project's git, weekly
  core.gitTidyMod.loose = gitTidyMod.gitLoose
  ticks.register('spareTick', 600000, () => core.spareTick()) // F7: each project's spare worktree made, kept at the checkout's commit, or removed with the setting
  ticks.register('widgetTick', 30000, () => widgetTick(), { idle: 'slow' })
  ticks.register('factsTick', Number(process.env.LAKI_FACTS_MS) || 10000, () => factsTick(), { idle: 'pause' }) // workspace facts read again (tests' faster)
  ticks.register('flowTick', 5000, () => flowTick())
  ticks.register('aiTick', 600000, () => aiTick()) // a spec's or brainstorm's chat unused 12 hours ends
  ticks.register('agentVersionsTick', 6 * 3600e3, () => void agentCliMod.agentVersionsTick(), { idle: 'slow' }) // A9: the agent CLIs' newest (a dot on Settings)
  setTimeout(() => void agentCliMod.agentVersionsTick(), 60e3).unref()
  inboundStart() // issue.labeled's poll, the webhook server (inbound.ts)
  ticks.register('tidy', 3600000, () => (core.imagesTidy(), core.storageTidy(), archiveMod.archivedTidy(), widgetTrashTidy(), flowTrashTidy(), void wsTrashTidy(), noteTrashTidy(), checkTidy(), secretsTidy(), turnsTidy(), void proveTidy(), void baseTidy(), metersMod.statusTidy(), backupToday())) // pasted images past settings.imageDays, storage folders' files past storageDays, archived workspaces past archivedDays, deleted extensions past 30 days
  setTimeout(() => (archiveMod.archivedTidy(), widgetTrashTidy(), flowTrashTidy(), void wsTrashTidy(), noteTrashTidy(), checkTidy(), void scheduleMod.pendingTick(), core.state.settings?.bgRefresh !== false && !safeOn() && prMod.scanPRs(false, undefined, 'start').catch(() => {})), 2000)
  // a test's daemon (the rig's LAKI_TEST_PARENT: its test process, which the CLI's autostart passes on too) goes with
  // it, so a test run killed midway leaves none behind
  const parent = Number(process.env.LAKI_TEST_PARENT)
  if (parent)
    ticks.register('testParent', Number(process.env.LAKI_PARENT_MS) || 2000, () => {
      try {
        process.kill(parent, 0)
      } catch {
        shutdown() // ESRCH: gone; EPERM: its pid is another user's process now
      }
    })
})

// keep (R6): the pty host's terminals aren't ended: the next daemon takes them back (core.ptyAdopt). back: Go back's (R257). R384:
// once: a second stop (Go back's SIGTERM after its call wasn't answered, ⌃C twice) only says back, and one that keeps no terminals ends them still; 20 s: one step of it stuck or threw
let shutting = false, shutBack = false
function shutdown(keep: unknown = false, back: unknown = false) {
  if (((shutBack ||= back === true || backAsked()), shutting)) return void (keep !== true && ptyGone().catch(() => {}))
  ;(shutting = true), setTimeout(() => process.exit(1), 20_000).unref()
  const kept = keep === true && ptyOn() // SIGINT's name otherwise
  log(kept ? 'shutting down, the terminals kept' : 'shutting down')
  ticks.stopAll(), hookStop()
  remoteMod.tunnelsDown() // kept in state.json: they come back with the next daemon
  remoteMod.stopShares()
  mcpShareStop(true) // #5: the shared MCP servers' processes
  voiceWarmStop() // B3: Local Whisper's warm whisper-server
  slackMod.slackStop(), serversMod.serversStop() // X9, X10
  usageScanStop(), metersMod.daysWrite() // the machine scan: what it applied saved, the ledger first; the Usage page's days, written a moment after each read
  remoteMod.remoteDown() // kept in state.json too (D2)
  flowStopAll() // a run block's command
  asksStop(), scheduleMod.gatherFlush(), core.flightsStop() // M47; events held for one message: into their tabs' queues; R177
  aiStop({ quit: true }) // its claude -p or codex would go on, and their laki mcp start a daemon again; what waits is kept for the next start
  hostsMod.stopHosts()
  widgetsStop() // dev mode's watchers
  core.queued.clear() // a restart's tabs not started yet: none starts now (each keeps its `again` for the next start)
  try {
    shellsMod.keepShells() // what the shells run, for the next start
  } catch (e) {
    log('keeping shells', e) // the stop goes on
  }
  toolDaysSave() // what agents called, kept as it stops (toolDays.ts)
  safeStop() // a clean stop: no crash (safe.ts)
  try {
    screensMod.screensSave(true) // #S1: each shell tab's screen, for the next start
  } catch (e) { log('keeping screens', e) }
  const ends: Promise<unknown>[] = [] // what the exit waits for (stopGrace): the terminals' ends, the host's frames written out, the last log lines
  for (const s of core.sessions.values()) if (!kept || !(s.pty instanceof HostPty)) (s.exited || ends.push(new Promise(r => s.pty.onExit(r))), s.kill())
  if (botWork.procsLive()) ends.push(botWork.procsStopAll(stopGrace(1) - 100)) // R29: bots' background commands, SIGKILL past it
  ends.push(...resourcesMod.groupsEnd()) // the MCP servers told to stop above (mcpShareStop, aiStop's bridges)
  const grace = stopGrace(ends.length)
  ends.push(kept ? ptySent() : ptyGone().catch(() => {})) // a stop ends the terminals, the host's too: one still being connected to as well (dialed, told to quit)
  core.sessions.clear() // their exits aren't ones to act on (onExit)
  try {
    core.saveStop() // what's waiting written now, nothing after: a restore's staged state.json moves in as it ends (backupMod.apply)
  } catch (e) { log('state not saved', e) }
  filesRescue() // R192
  rmSync(join(dir, 'daemon.json'), { force: true })
  const restoring = backupMod.restoring() // the lock kept until it's moved in: a daemon started meanwhile stops at once
  if (!restoring && lockNow()?.pid === process.pid) rmSync(lockPath, { force: true }) // ours only: another daemon's (one that took it) stays
  server.close()
  for (const o of [process.stdout, process.stderr]) ends.push(new Promise(r => o.write('', r)))
  void Promise.race([Promise.all(ends), new Promise(r => setTimeout(r, grace))]).then(() => (uninstallMod.wipe(), backupMod.apply(shutBack), restoring && rmSync(lockPath, { force: true }), process.exit(0))) // B3: the data folder too, when Uninstall Laki said so; a restore's data moved in
}
process.on('SIGTERM', () => shutdown(!allAsked())) // R176: a stray one leaves the pty host's terminals running; conn.ts stopAllMark (Quit Laki Completely, laki serve's) ends them too
process.on('SIGINT', shutdown)
if (inRig()) process.on('SIGUSR2', () => ptyClose(true)) // a test's daemon only (test/ptyhost.test.ts): its pty host connection dropped, as a bad frame drops it
// a stdout or stderr whose reader is gone (a test's rig ended, laki serve | head): its lines dropped. Unheard, the EPIPE is an
// uncaught error whose log line fails again: a loop at 100% CPU that never lets the daemon end
for (const s of [process.stdout, process.stderr]) s.on('error', () => {})
// R6: counted, in the view's trouble: the app's bar. Not saved at once: the state may be half changed (its next save writes it)
const crashed = () => safeCrash() && (log(`safe mode on: ${CRASH_N} uncaught errors in 5 minutes`), core.changed())
process.on('uncaughtException', e => (log('uncaught', e), core.troubled(e), crashed()))
process.on('unhandledRejection', e => (log('unhandled', e), core.troubled(e), crashed()))
