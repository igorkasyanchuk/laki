// The daemon's periodic loops, in one place (H4: one scheduler). register(name, ms, fn, { idle }) runs fn every ms; a
// throw or a rejection is logged under its name and never stops it. idle (H4.5): what it does while nobody looks
// (main.ts' setIdle: no client connected, or no agent running and no window shown, or no agent running and the Mac away:
// its screen locked or untouched 10 minutes, by the app's presence, with no remote page shown): 'pause' skips it, 'slow' runs every
// SLOW-th tick, 'keep' (a deadline, or cheap and rare) runs as ever. Back at full speed on the next tick once someone looks.
// No core import: out of core's import cycle (test/load-order.test.ts).
//
// The loops (main.ts unless said; period; idle; what it does):
//   shellTick      2 s    pause  what each shell tab runs in front (ps)
//   plainTick      2 s    keep   terminals whose program asks yes or no, or a password (shellWaits.ts)
//   sweepRunning   2 s    slow   tabs stuck as running with no output
//   unansweredTick 2 s    keep   questions an agent moved past, kept (unanswered.ts; projects with it on)
//   testParent     2 s    keep   a test's daemon goes with its test process (the rig only)
//   scanPorts      5 s    slow   listening ports by workspace (lsof), branches followed (syncBranches)
//   flowTick       5 s    keep   workflow runs' waits (workflow.ts)
//   wakeTick       5 s    keep   agents waiting to be woken (wakeOn.ts)
//   phoneTick      5 s    keep   phone taps, only while an ask waits for one (phone.ts)
//   scanStats      10 s   slow   each workspace's diff size (git)
//   factsTick      10 s   pause  extensions' workspace facts
//   meterTick      10 s   slow   agents' transcripts: context and usage (meters.ts)
//   scanOverlaps   15 s   slow   Collision radar (git diff -U0)
//   remoteTick     15 s   keep   remote access's end
//   shareTick      15 s   keep   shared tabs' ends
//   tunnelTick     15 s   keep   tunnels' ends
//   hookTick       30 s   slow   agents' hooks not heard
//   ticketTick     30 s   slow   linked tickets' scripts, each when due
//   silentTick     30 s   keep   bots' turns with nothing from their agent (botSilent.ts)
//   watchLimits    30 s   keep   plan limits' resets
//   scheduleTick   30 s   keep   scheduled tasks due
//   eventTick      3 min  slow   scheduled tasks on events: GitHub's CI runs, PRs, issues, a branch's head (schedule.ts)
//   pendingTick    30 s   keep   workspaces' later starts due
//   outboxTick     5 s    keep   answers GitHub or a client webhook has not taken yet (outbox.ts)
//   reminderTick   30 s   keep   reminders due
//   diskTick       30 s   keep   the state saved again after a full disk (core.ts save), only while it's full
//   mcpAuthTick    20 s   slow   claude's and codex's screens: an MCP server that needs a sign-in (mcpAuth.ts)
//   buildTick      1 h    keep   build output of idle workspaces cleared, daily with settings.buildClean on (buildOut.ts)
//   diskLowTick    5 min  slow   a worktree's volume under settings.diskLow GB: a notice once a low spell (resources.ts)
//   batteryTick    5 min  keep   the Mac's battery while an agent works: a notice and a push once it's low (battery.ts)
//   simSweep       1 min  keep   devices nobody used through Laki for a while, to sleep; nothing to do: no call (device.ts)
//   widgetTick     30 s   slow   extensions' fetches, each when due
//   issueTick      60 s   slow   issue.labeled: GitHub's issue events, while something listens (inbound.ts)
//   landTick       60 s   slow   the base's checks after a PR Laki merged, while one is watched (landWatch.ts)
//   reviewsTick    60 s   slow   PRs that ask for your review, every 5 minutes (reviewsFor.ts)
//   prTick         60 s   slow   PR scans (gh), each workspace every settings.prScan minutes
//   sleepTick      60 s   keep   idle tabs put to sleep (U354: 5 minutes means 5 with nobody at the Mac too; nothing due: no lsof)
//   longTurnTick   60 s   keep   turns running too long say so (turns.ts, settings.longTurn)
//   mcpAppSweep    60 s   keep   idle MCP App connections closed (mcpApps.ts)
//   mcpShareIdle   60 s   keep   shared MCP servers with no call in 30 minutes stopped (mcpShare.ts)
//   refusedWs      60 s   keep   refused WebSockets counted, only while there are some
//   refusedWho     60 s   keep   calls refused as "couldn't tell who's calling" counted, only while there are some
//   policyTick     5 min  keep   the managed policy read again
//   aiTick         10 min keep   Laki AI's unused spec chats ended
//   memoryTick     30 min keep   memory's compaction, when due
//   logTick        30 min keep   daemon.log past 10 MB copied to daemon.log.1, then cut (conn.ts rotateLog)
//   archiveIdleTick 30 min keep  worktrees nobody touched archived (pr.ts, settings.archiveIdle)
//   spareTick      10 min keep   each project's spare worktree made or brought to the checkout's commit (settings.spareWorktree), removed without it
//   ghHour         1 h    keep   Laki's own gh calls in its log
//   tidy           1 h    keep   old pasted images, storage files, archived workspaces, trash
//   stashTidy      1 h    slow   drafts put aside whose workspace or bot is gone (stash.ts)
//   agentVersionsTick 6 h slow   the agent CLIs' newest versions, npm's registry (agentCli.ts: a dot on Settings)
//   snoozeTick     60 s   keep   Needs you's snoozes back on time; a lent Browsers tab past its 30 minutes
//   laterTick      30 s   keep   Send later: its due messages (later.ts)
//   loadTick       30 s   slow   this Mac short on memory or overloaded (resources.ts)
//   dndTick        20 s   keep   Do not disturb's end, its digest shown
//   screensSave    5 min  slow   shell tabs' screens whose output changed, kept for a restart (screens.ts)
//   backupTick     1 h    keep   the weekly backup, when it's due (backup.ts)
//   turnBackTick   2 s    keep   a model or effort picked for one turn, back after it
//   wsHide         2 s    keep   a hidden workspace back once its time passed or a tab of it asks
//   warmCompact    20 s   keep   a big idle Claude chat compacted before its cache goes cold (warmCompact.ts)
//   shellCwds      60 s   pause  each shell's folder, for a crash's next start (shells.ts)
//   health         24 h   keep   the daemon's own health check, and once a minute after its start
//   copied         60 s   keep   copied files the checkout changed (copied.ts), keys an .env lacks (envMissing.ts)
//   usageScan      15 min keep   every agent chat on this Mac, and on its SSH hosts hourly (usageScan.ts)
//   gitTidyTick    1 h    keep   each project's git, tidied weekly (gitTidy.ts)
//   botBatches     5 s    keep   bots' batches of tasks (botBatch.ts)
//   saltsCompact   10 min keep   the workspaces' salts file, compacted (wsGuard.ts)
// Not here: one-shot waits (core.ts whenPrompt, workflow.ts esc), each a few seconds.
export type Idle = 'pause' | 'slow' | 'keep'
type Loop = { name: string; ms: number; idle: Idle; timer: NodeJS.Timeout; n: number }
export const loops: Loop[] = []
export const SLOW = 5
let idleNow = () => false
export const setIdle = (f: () => boolean) => void (idleNow = f)
const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a)

// unref: it doesn't keep the process alive (a module's own sweep). Returns its stop
export function register(name: string, ms: number, fn: () => unknown, o: { idle?: Idle; unref?: boolean } = {}) {
  const run = () => {
    if (l.idle !== 'keep' && idleNow()) {
      if (l.idle === 'pause' || l.n++ % SLOW) return
    } else l.n = 0
    try {
      Promise.resolve(fn()).catch(e => log(name, e))
    } catch (e) {
      log(name, e)
    }
  }
  const l: Loop = { name, ms, idle: o.idle ?? 'keep', timer: setInterval(run, ms), n: 0 }
  if (o.unref) l.timer.unref()
  loops.push(l)
  return () => {
    clearInterval(l.timer)
    const i = loops.indexOf(l)
    if (i >= 0) loops.splice(i, 1)
  }
}

export const stopAll = () => {
  for (const l of loops.splice(0)) clearInterval(l.timer)
}
