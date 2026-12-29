### Sleep

`resources.ts` `sleepTick`: an idle agent tab whose chat its next start resumes (`resumable`: claude, codex, grok, opencode, pi, cursor and an ACP one by their id, agy by its id or as its workspace's only agy tab, `agy -c`; `sleepy`: `cantSleep` says nothing, no attached client, idle
`settings.sleepAfter` minutes (unset: `SLEEP_AFTER`, 480; 0: never; A198: `MERGED_SLEEP`, 30, once its workspace's PR merged, never past `sleepAfter`) by `idleAt` (set in `view` like `runAt`; not the last output: a TUI may redraw); not on a host, not in a workspace with a PR switch on, none of the workspace's
listening ports (`procs`) in its tree) is put to sleep: `asleep` (in memory) and `Session.end`, which SIGHUPs the job
(SIGKILL 5 s later if it's still there) but keeps the screen, the clients and a note instead of the exit line; `onExit`
leaves it be. R26: `Session.kill` (a closed tab) does the same (`escalate`, `LAKI_KILL_MS` in the rig), its clients told at
once, nothing written to its mirror after, which it lets go once (`disposeTerm`: at the exit, else a second later). Its view is `idle`, `asleep: true` (the tab bar dims it, its tooltip says so); `onExit` ignores a session no longer in `sessions` (replaced or dropped). `wake` (an attach in `main.ts`, any `input` but xterm's own focus and mouse reports (`REPORTS`; the key is
dropped), `send`, `tabWake`) is `spawnTab` `resume`, status running (so `send` queues; `sweepRunning` ends it once
quiet and delivers), the ● kept. Enter's restart of an ended agent with a queue sets running too, for the same delivery. `agentOf` and scheduled
runs count an asleep tab as live. A replaced session's `kill` sends its clients `exit` with code -1, which `Term.tsx`
takes as "attach again" (a wake, Enter on an ended agent).

R196: an ended program's mirror is let go too, asleep or not (session.ts `freeze`): a minute after its end and the last
read of it (`freezeMs`, `LAKI_FREEZE_MS` in tests) its snapshot stays as text with its last 60 lines and the turn's
lines, the terminal goes (12 bytes a cell: 5,000 full lines are 9.6 MB). `Session.term` is a getter: an attach at its
size and `screenText` take the text; anything else (a search, Copy contents, a resize, `output`) has the terminal made
again from the snapshot, which wraps anew at another size. A shell whose commands are marked keeps its mirror.

F277, sooner for memory (`sleepTick`): `spare` is what never sleeps by itself (as above, and `typedLeft`: words typed in its box and
not sent, `halfTyped`, unless its box is seen empty); `spareSoon` leaves out a background command however long it runs and a draft in the
Reader's box. By `spareSoon`: `LOW_SLEEP` (10) minutes while `memLevel()` is up (not with `sleepAfter` 0) or `settings.lowMemory`
is on (a merged one at once); past `liveMax()` agents up (Low memory mode), and at a critical level, the longest unused first,
idle a minute or more: at a critical one each is followed by `PRESS_MS` and a fresh `loadTick`. `restoreAll` leaves asleep those unused for
`sleepMins()`. `sleepIdle` (the user's): every one `spareSoon` allows, with no port open. Never SIGSTOP: it frees no memory.
A chat resumed is read by its model again: past its cache's life (5 minutes or an hour) it would be all the same.

#7 Suspend and Resume (`resources.ts` `suspendSync`): once every agent of a worktree workspace is asleep, its project's
`suspend` script runs there (`wsScript`: its env, two minutes at most, development mode's log); `ws.suspended` is saved,
and `resume` runs as one is up again (a wake, or a restart's tab started by a look: sleepTick checks). One at a time per
workspace (`wsQ`). Not on SSH hosts or codespaces. A woken agent of a suspended workspace with a Resume script waits for
it (`wake`: `waking` counts it up for `suspendSync`, which queues Resume; a gray line says so in its pane; `awaitResume`, then
`spawnTab`): its services are up before it runs a command. A Resume that fails or passes its two minutes is logged and the
agent starts all the same; a message sent meanwhile is queued (core's `send`) and goes once it's up: after `spawnTab`
(whose resumed tab is idle) it's running again, as the other wake's, so sweepRunning types the queue once its screen
settles (before, only the last turn's end's 800 ms `deliver` could, when it happened to come after the spawn).

R59 (`resources.ts` `stillNeeded`): never asleep, by `sleepTick` or the helpers' tidy (`helperTidy`), while a bot hasn't
read what it waits on there (`Tab.follows`, a day at most) or the chat's background command runs (meters' `background`,
`BG_MS`, 20 minutes past the turn's end at most). And an agent read by its screen that is idle goes back to running when its
title or screen says it works (`sweepRunning`: `BUSY`, output within `QUIET`, 2 s past its end).
