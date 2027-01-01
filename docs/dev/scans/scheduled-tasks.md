### Scheduled tasks

A82: an agent's task keeps `model` and `effort` (`scheduleSet` checks them with core's `modelCheck` for its preset's agent;
'' or null: its own; a bot's, a workflow's or an extension's: none), given to each run's `wsNew` or `addTab`; an action's
(`RunAction.model`, `effort`) likewise for laki_run_action's new tab; `wsFan`'s `efforts` (per agent or preset) beside
one `effort`, a level one lacks dropped for it with a log line.

`schedule.ts` `scheduleSet`, `scheduleTick` (every 30 s), `runSchedule`; the rule comes from `shared/when.ts` `parseWhen`
(a line of English to days of the week and minutes after midnight, in the Mac's time zone; `once` for
`once`/`tomorrow`; a cron expression when the words don't read, `@…` always: `parseCron`, kept whole as the rule's
`cron` (its fields as sets, `anyDay`/`anyWeekday` for cron's day-of-month OR day-of-week), `nextRun` day by day for 5
years at most, `describe` in words, `minutesOn` the Calendar's day), kept with the text so "tomorrow" means the day it was saved; `nextRun` gives `next`; `stamp` fills `{{DD-MM-YY}}`-style
dates (only braces of date tokens, any of them in any order; `MM` right after an hour is the minutes) in the name and
prompt with the run's time; `fillTemplate` stamps a template's text the same way before its vars (a typed prompt isn't),
and App's `runAction` an action's. A task with `widget` (`action`: one of its actions, the prompt its `$WIDGET_ARG`; none: a fetch; `widgetUseCheck` as it's
saved, a per-workspace one needs one of the project's workspaces; not with `workflow`) is `widgets.ts` `widgetUse`: an
on one only (off: a failed run), a fetch awaited (one already fetching: that one), an action's toast/modal broadcast as
`widget-say`. A task with `workflow` (and `source`) starts that workflow instead
(`flowHooks.start`/`find`, which workflow.ts sets: no import cycle) with the prompt as its task, trigger
`schedule <id>`, skipped while its last run is live. A run (ws) makes a new workspace
(`new`: `wsNew` with the preset, the prompt and the task's `base`: gone, `wsNew` refuses it, a failed run that says so;
only on origin, `origin/<b>`; `wsTitle` names it, with the id's random tail when another workspace has that name; the task's `schedule` id marks
it: the sidebar's clock),
or a new session in the project's own folder (`local-new`: `wsNew` `local` + `another`, a local workspace beside the one
it has, so each run is a sidebar row), or uses that folder (`local`: its local workspace, made by the first run), the
same workspace (`same`: the first run's is `new`'s, kept as the task's `sameWs`; `sameOf` gone or archived, the next run
makes another; another `ws` or project drops it) or a workspace (its id); in those last three, the prompt goes to the
workspace's running agent of that preset (`send` whenIdle), the first whose mode (core's `modeNow`), model and effort are
what the task names (`unlike`, W44; one it leaves empty matches any; a mode above the ceiling none), else a new tab with it,
the run saying what differed; `fresh` (Start fresh: only where a
workspace is shared) always a new tab (`Tab.schedule`: its task), and `freshTidy` first closes this task's older ones past
`keepTabs` (unset: `KEEP_TABS`, 3, the new one counted; 0: all), the oldest first, but never one you typed in, messaged
or answered (core's `touched`: `Tab.userTouched`), one at work or asking, or one with a queue. Every run, or a missed one (more
than `MISSED_AFTER`, 30 minutes, late), goes to `state.runs` (200, `trimRuns`: past it the oldest skips go first, each task's newest 5, held ones and those running or waiting for you stay, 250 at most;
the view has 50; no condition or count reads it: W52, `Schedule.agentAt` and `today`, written as the run is logged). A tick moves
every due task on before it runs any, so a slow worktree isn't started twice. Removing a project removes its tasks; a
gone or archived workspace is a failed run.

On its tab: panels.tsx `SchedStrip`, a pane foot strip on a workspace's agent tabs (Body.tsx), for its tasks
(`wsTasks`: not archived, `ws` or `sameWs` that workspace, or `local` for the project's local one): *2 scheduled · next
8:00* (`next` the soonest of those on; all off: *Paused*); a click is a menu, each task's `next` beside its name, *Run
now* (`scheduleRun`), *Pause* / *Resume* (`scheduleSet` `{ id, on }`), *Edit…* (the page's dialog `{ schedules, edit }`:
`SchedulesPage` `edit`, that task's form). App's `paneDeps` has their JSON, so the foot draws again when one changes.

Whether a run began (R173, `daemon/runCheck.ts`, `shared/runStart.ts`): a run given to a tab or a bot has `start`:
`sentAt`, and `is`, set from facts alone. `turnStarts` in its tab (not while its message is `unsent`) or its bot's ask
beginning sets `beganAt`: *working*. Five minutes on (`startTick`, from `scheduleTick`; `LAKI_START_CHECK_MS` in tests, and
by the clock, not the tick's `now`) one that hasn't begun is *queued* (its message waits, its agent asks you or waits for its
workspace's setup script, its bot may not: `botHooks.may`; looked at again every 10 minutes, and five more once that's over), *delivered* when its agent says no turns, else *lost*. A bot's ask
is kept in asks.json till it begins (R103), so it's never lost; a message from bot to bot too (its state is the step that
sent it: U169). A bot says a run isn't needed by `laki_bot_tasks` op `skip` (why, on: release, pr, workspace, check, time),
never by its words: `botEnded` then logs *skipped*, not done, and `holds` looks whether that's still so, on the next tick
and once 5 minutes after (a release: `gh api …/releases/tags/v…` of package.json's `build.publish` repo, else the project's; can't
tell: it stands, and says so). Lost, or skipped over something that's over: one second start with the same run ID
(`again`: written and saved, then done, so a restart in between makes no third), only when the first try left nothing: no
turn began, or its steps since (`stepsSince`, `leftNothing`) are all reads and it has no row in its Activity; an unknown
tool counts as something. Through the same doors: `botHooks.may` shut, it waits; `startPerm`; safe mode has none. A lost
run's words go to the same tab again (a new one there when its agent ended), never a second workspace. A run you started
(`asked`) or whose tab you closed is only shown. Not begun then either, or a first try that did something: one notice with
*Start now* and *Leave it* (`told`).

**A run whose tab can't finish it** (R178): `runTabGone` (schedule.ts; core's `runHooks.gone`) ends each run under way of those tabs with why,
its report, what follows it (`afterEnded`) and its place given (`lineNext`): stopped as its workspace is archived or deleted or its
tab closed, failed as its agent's process ends mid-turn (3 s later: the turn's own end may be on its way), is started again mid-turn (`spawnTab`) or its pty host dies. As the
daemon starts (`runsBack`): failed when its tab came back as a new process; not one whose terminal lived (`adopted`), whose prompt still
waits in its tab's queue, that goes on after a limit, or whose finished turn Risk Hold holds (it ends as you keep it). `ScheduleRun.given` (when,
and a hash of its message as it stands in the queue: events' one message, a new tab's prompt typed in later too) is on the run, so a
turn that was under way before a restart is never taken for the queued run's.

How a run ended (T1): a run that started an agent is `state: 'running'`; `runOutcomes` (main.ts, as the daemon starts, before
`hookSpool`, so a turn that ended with no daemon to hear it ends its run too; not as the module loads, load-order.test) adds to core's `turnEnds` (1.5 s later: its usage meter is read by then) and
`turnWaits`; `runEnded` finds the run of that tab (`runOfTab`: its first day, `OUTCOME_MS`; never one whose message still
waited, in its window or the tab's queue, as that turn ended, `unsent` (of several with the same prompt, the newest ones wait), nor
one given to the tab since, `given`: the queue types it in before the 1.5 s are over, and it would end with the answer of the turn
before) and sets `state` (done,
waiting, failed: an API error or a limit), `endedAt`, `said` (the answer's or question's first line, 200), `pr`
(`prOf`), `tokens` and `cost` (`meterView`, with costs on), `diff` (`wsStat`), all at once. Each end again (resumed)
updates it. A turn Laki goes on with itself (W48: `turnEnds`' `limit`, or `again`: `continueOnError`) isn't an end: the run
stays `running` with `goesOn: { why, at, on? }` (`on`: it has begun), no report, no failure counted, none of the tasks after
it started, no place at once taken, its tab and workspace never tidied away; the next turn's end clears it and settles the
run. Its tab closed, or nothing begun 10 minutes past `at` (`GOES_LATE`): failed (`goesOnTick`, each tick, so through a
restart), and what waits on *any* starts then. It went on and you stopped it (an Esc ends no turn): *stopped* a day past
`at`, nothing told or started. A run with one is looked at past its first day (`recent`: a weekly limit).
The row: *Waiting for the plan limit, goes on at 14:00*. A workflow's run (`flow`: its id) ends by workflow.ts' `finish` calling `scheduleFlowEnded`; an extension's
is `done` or `failed` at once. `ranTold`: extensions' `schedule.done` (`task`, `state`, `said`, `pr`, `diff`, `cost`) on
each, and as the state changes, by the task's `notify` (unset `needs`: waiting or failed; `always`: done too; `never`)
a `scheduled` event (App: a notification and a toast, Open goes to its tab) and `flowPhone(…, 'Scheduled')` (not for
a wait: its tab pushes that itself). ponytail: a waiting run's notification may come twice (its tab's and the task's).
Report to (#5, `reportTo`: `me`, `ai`, `maker` or an agent tab's id, resolved from a name by `resolveTarget` as it's
saved; unset: `maker` when `madeBy`, else `me`): `madeBy` is set by main.ts' `scheduleSet` for a new task an agent's
call made (`agentTab(from)`), never taken from the caller, and kept as it was on an edit. `reportRun` (from `ranTold`,
as the state changes, with the answer's whole text; and as a start fails, not a skip) sends `[A report from the
scheduled task "…" (its run …, in …): it is done. PR … · n files +a -d · $c]` and the answer (redacted, 4,000) by core's
`send` with `whenIdle` (queued after its turn; asleep: woken) to the tab, not the run's own; `ai`: `reportHooks.ai`
(main.ts: `aiAsk` queued, by `asAgent` of the run's tab: its rights, not yours). Done with an answer that starts
`Nothing to report` (QUIET): nothing. Its tab gone (or its workspace archived), Laki AI off, or the send refused: a
`scheduled` event to you, *Its report came to you: why*. Tested in `test/schedule-report.test.ts`.

Bots (`askBot`, API 304, cap `schedule.bot`; Bots on): a task asks a bot instead of an agent, a workflow or an
extension (one of them; `botOf` takes a name or an id, keeps the id; preset `''`, ws `new`, no base, fresh, noSetup,
onlyIf; no project: the bot's first one, else the first, only for the page's grouping). Not `bot`: main.ts call()
reads a call's `bot` as a bot's own tool call. `runSchedule` skips it, saying why (`botHooks.may`: bots.ts `botMay`,
Bots off, it's off, its spend a day; *its bot is gone*), never an error loop; else `botHooks.ask` (bots.ts `botRun`:
queued by bot, `botsWake` starts it before its events once its chat is free, `botHeard` as your message would) with
`[Laki] Scheduled: <name>` then the prompt, `laki` (aiWake). The run (`bot`, `askAt` as its ask begins) ends in
`botEnded` with the answer's first line, or failed with why; maxMinutes counts from `askAt` and stops its ask (that run's alone, `runStop`: W66)
(`botHooks.stop`: aiStop). A98: its ask is no word of yours: the bot's
wake-up counts and what it stopped following stay as they are. `reportTo` `bot:<id>` (a name resolved; not its own bot): `botHooks.report` (bots.ts
`botReport`: one event line of no workspace's, fenced, in the next `[Laki] What happened`); gone or off: to you.
A deleted bot's tasks: off, `pausedWhy` *its bot is gone*, `pausedField` `askBot` (Fix opens Run with). An agent's
(`scheduleSet`) or a bot's (call()) scheduleSet with either, given or on the task as it is (`botTask`), is refused.
The bot's Settings list its tasks (`laki://schedules?edit=<id>`). Tested in `test/schedule-bot.test.ts`.

Skip next run (`scheduleSkip`, API 291): `skip` is the task's next due time as asked (not for one on an event or after
another task); `scheduleTick` takes that due run out first (a minute either way, `SKIP_SLACK`): logged *skipped (you
asked)*, never `missed` nor caught up, its next time as usual (the Mac asleep past the one after too: that one is
missed or caught up as any). A due run later than it (its time changed) drops the stale skip and runs; `laki_schedule_set`
sends a skip after its other changes, so a new time is the one skipped. The Scheduled page's ⏭ and ↶, its *(Wed skipped)*, the Calendar's struck occurrence; Laki AI's
`laki_schedule_set`'s `skip`.

A run the Mac slept through (T2): `missed` (a due time over `MISSED_AFTER` late): a task that `catches` (`missed`, unset:
`catchup` for a rule of at most 2 times a day, else `skip`) gets `catchup: { due, until }`: the latest occurrence before
now, until `catchUntil` (minutes after midnight, that day's after the due time) or its next time; past it, or a `skip`
task: a `missed:` run is logged. `catchTick` (each tick, after the due ones) runs the oldest one waiting
(`runSchedule`'s `late`: *after wake (due 02:00): …*), one a tick, so several 30 s apart; one past its `until` is
logged missed. A task that runs once is off since it came due: `going` still takes its catch-up (W47), and one missed for
good is told as a failed run is (`missedLate`: the `scheduled` event and the phone). `lowBattery` (pmset: discharging under 20%) holds it a tick; never in tests. ponytail: no per-task
override of the battery rule yet.

A run condition (T3, `onlyIf`, an agent's task only: a workflow or an extension decides for itself; Run now skips it):
`onlyIfCheck` before anything starts: `commits` (the base, else `branches().main`, fetched; its head against
`lastHead`, kept when a run starts an agent), `prs` (`gh pr list` once: `failing` checks, `review` REVIEW_REQUIRED and not
a draft, `any`), `issues` (`gh issue list`, a `label`: created since the task's last run that started an agent, `agentAt`), `cmd`
(`/bin/sh -c` in the project's folder, 60 s: exit 0 runs; not a project on another machine, nor one whose
`.laki.json` waits for trust (`cfgWait`): a failed run). A no is a run with `skipped`, `ok`, `what: skipped: …`, no
workspace; the run's `{{check}}` in its prompt is the command's first line, the PRs' or issues' numbers, the head.
W3: `scheduleTestOnlyIf { id?, project, onlyIf, preset?, base? }` (Schedules' *Test now*: the form's condition, saved
or not) runs `onlyIfCheck` on a copy and returns `{ ok, check, why? }`: no run, no agent, the task as it was; the
user's alone (gates.ts: no agent, no phone).
main.ts refuses `onlyIf.cmd` from an agent (`agentNo`), and remote access can't `scheduleSet` at all. `limit` (`window`
`5h` or `week`, `left` 1–99 %): the preset's account's window (`limitWindow`: `5-hour` or a quota source's `Session`; the
plain `Weekly` before a model's own; past its reset, 0 used) through T6's `usageOf`; an agent not in `LIMIT_AGENTS` or
no such window: it runs, `{{check}}` the % left. Too little: `wait`, its reset, when that's before `deadline` (else a
skip): `again` (`why: 'limit'`) and a run `retry`, `what: waiting for the plan limit, until HH:MM`, ok, not a failure;
the reset's run checks again and never waits twice (`o.again`: a skip then). ponytail: checked at the reset only (a
window's use only grows until then). `test/schedule-events.test.ts`.

On an event (T4, `trigger`: `ci.failed`, `pr.opened`, `pr.review`, `issue.opened`, `push`, `comment`, `webhook`; `branch`, `label`, `by`
others|me, `gap` minutes, unset 30, `perDay`, unset 10; an agent's task only): no times (`when` '', an empty `rule`,
no `next`). `webhook` (`hook`: one of `settings.inHooks` by name, `hookEvent` optional; any project, not only a GitHub
one) isn't read: inbound.ts' `onRequest`, past the signature, replay (`replayed`, a check only), safe mode (503) and rate (429) checks, remembers the delivery (`keep`, R362: only one it takes, with no await between the check and it) and calls `scheduleHook`, which runs
each task on that hook (a project's hook: that project's tasks only; its event, when named) through `onEvent` (gap, runs
a day) with its body (`HOOK_BODY` 8,000 characters) as `TaskEventIn.body`, fenced by `fillEvent` under `untrusted`
(`{{event.body}}`: "(its body, below)"); `eventTick` leaves those tasks out. `eventTick` (3 minutes, slow while idle; `LAKI_EVENT_TICK_MS`; skipped while `quotaLow`, the PR scans'
rule) reads each GitHub project once per kind a tick (an SSH host's too: `inbound.ts` `repoOf`, its origin read there and
kept an hour, then gh from this Mac by that repo, `onRepo`: `-R o/r` or the API path's `{owner}/{repo}` filled, `cwd` the
home folder; `git ls-remote` and the run's workspace there; `replyOn` the same way), its tasks sharing the answer (`ask`'s memo): `gh run
list --branch` (completed failures past `marks.run`, the newest id with none older still going, 50 runs back at most, and the newest 20 by `seen` alone: an old one run again; a `pull_request` run on the branch is a fork's), `gh pr list` (opened: a
number past `marks.pr`; reviewed: each PR's `reviews` past `marks.reviews`, as one event, the PRs by `updatedAt` back to `marks.reviewAt`; `branch`: the PR's base), `gh
issue list` (past `marks.issue`, `--label`), `git ls-remote origin` (`push`: the head past `marks.head`); `by` asks `gh
api user` once; `comment` (`logins`, `word`, `reply`): `gh api repos/{owner}/{repo}/issues/comments` (issue and PR
comments alike; past `marks.comment`, a created_at) and `…/pulls/comments` (review comments on a diff's lines, past
`marks.reviewComment`), each `?since=<mark>&sort=created&direction=asc&per_page=100&page=n`, `COMMENT_PAGES` (5) at most a
tick (more: the mark is the last read, the next tick goes on); no mark: the newest 100, only for the mark ('': none
yet, all are new next time); review comments gh can't read (a token without pull requests) are logged, the issue
comments read as before. W118 (`eventLists.ts` `backTo`): the three lists ask for 30, then 60 and 150 only while the
oldest row is past the mark; more: a skipped row says so; events go to `onEvent` the oldest first; each whose first line is `/laki` (and `word`:
`commentSays`) by `gh api user`'s login or one of `logins`, then `gh pr view` (its title, branch and
`isCrossRepository`: unread, held as a fork's) or `gh issue view` (its title) for it; `TaskEventIn.body` is the rest of
the comment, `pr` set on a PR; a review comment's id is `review:<id>`, with `path` and `hunk` (its `diff_hunk`'s last
`HUNK_MAX` characters), fenced by `fillEvent` under their own lines. Its run on a PR goes to the workspace linked to it, else a new one on its branch (wsNew
`pr`), for `ws` new or same; `reply` sets the run's `reply` (the number), and `runEnded`'s first `done` posts its agent's
last answer there (`replyOn`: `gh api …/issues/<n>/comments -f body=`, `redact`ed, 4,000 characters), once. main.ts'
`agentNo` refuses an agent's `scheduleSet` that lists a login the task didn't have. A task's first read only sets `marks` and `seen`; a task on a project that isn't on GitHub (a host's: read at the tick) is
refused. `onEvent`: once per id (`seen`, the last 50), the runs today first (held ones count: `perDay`), then a fork's
is a `held` run (no workspace, a `scheduled` event once a gap at most; kept past the log's cap and the view's 50;
`scheduleRelease`, the page's *Run it*, starts it in its place: yours only), then the gap since `ranAt` (W51: a run that started something, not a skip or one put off; one starting now, `starts`, is within it; W112 below: it waits; on hold: logged skips, their event kept as a day limit's: `heldOn`; W65: so is one its bot may not take, `botHooks.may`, released or not, a fork's still marked so; the row's tag: runs.ts `heldSays`), then `runSchedule`'s `event`: its words before
what it did (`r.event`), `fillEvent` (shared/fence.ts: `{{event.url}}`, `.number`, `.branch` inline when plain, the
title fenced under `untrusted`'s line, never inline; none named: *What started it: …* appended) and a PR's event's
workspace linked to it (wsNew `linked`, guessed); no other PR is guessed from the prompt (wsNew `outside`: the title may name any). ponytail: an incoming webhook doesn't feed them yet; an SSH host's
project isn't read.

Away and back (#1, `trigger.event` `away` or `back`, in `HEARD`: any project an agent works in, never read from GitHub;
`away` minutes, 10 unset, `wait` back's 0 to 5): `awayCheck` (main.ts' `presence`, with phone.ts' `presenceSet`; main's
menu.ts sends it every 15 s, on lock and unlock, and on `resume` with `slept`, the `suspend` time). Away: locked, a wake's
sleep, or `idle` past `AWAY_IDLE` (60 s), from its last input (now − idle, the earliest seen); back: unlocked with input
in that minute, and after a wake input since it (`woke`), else a wake nobody touched would count. An away task runs once
an away (`ran`) when it has lasted its minutes; a back task when the away it ended was that long, `wait` minutes after
(the 15 s ticks; an away again first: none). The event goes through `onEvent` (its gap and runs a day); `TaskEventIn.away`
fills `{{away.minutes}}`, `.since` (HH:MM), `.reason` (fence.ts `fillAway`; Run now: empty). W1: the away, the back,
the last wake and each task's run are kept in `state.awayState` as they change (`awayKeep`; read back at the first
presence after a start, `awayLoad`, dropped when kept over a day ago), so a restart neither forgets an away under way
nor runs its tasks again. Tested in `test/schedule-away.test.ts`.

A run's workspaces (T5, `ws: new` only): after a run starts, `keepTidy` archives the task's run workspaces past `keep`
(unset 5, 0 all), oldest first, only when nothing is lost: wsArchive's `ifClean` (R1), no open PR, not pinned, no
agent running or waiting; one tidy at a time per task (`tidying`); the rest are counted in `kept` (the row's *2 older runs kept: they have work*). `emptyGone`
(unset: on): a run whose agent ended `done` with no diff against its base, nothing uncommitted and no PR (its stat read
fresh: `wsStat`'s `fresh`) is archived then, and its log entry says so. Archive only: the branch and Restore stay.

A failed run (T6, `settle`, not Run now's): a transient one (`TRANSIENT`: the network, a fetch, a lock, busy) gets
`again: { at: +5 min }` (`defer`, W49 below) and `retry` on its entry, run by `scheduleTick` (*tried again: …*) once: a second failure
counts. At its agent's plan limit (`limitOf`: claude's, codex's usage at or past `usageAt`, `resetOf`'s reset) a run
waits for the reset (`again`, why `limit`: *its plan limit reset: …*) if that's before its `deadline` (its next time,
that day's `catchUntil`), else *skipped: plan limit*. `fails` counts failed runs in a row (a failed start, an agent that
ended on an error, a workflow run that failed; a wait, a plan limit's end, a skip and Run now don't; `done` resets it); at 3 the task is off
with `pausedWhy` and `pausedField` (`fieldOf`: base, ws, preset, widget, workflow), a `scheduled` event and a phone push
once. The page shows it on top with *Fix*: its form, at that field. An edit that leaves it on clears them.

Its own PRs open at most (R70, `Schedule.openPr`, 1 to 50; unset: no cap): `runSchedule` counts the workspaces its runs
made (`Workspace.schedule`; its workflow runs' own worktrees: `flowTask`, set as the run begins, W46: `schedule` is what tidy and
keep read) whose PR the scan last saw `OPEN` (`prOf`: no gh call of its own), and at `openPr` or more
the run is a skip (`ok`, `skipped`, *skipped: 2 of its PRs open (1 at most), waiting for review*), never a failure, so
`fails` doesn't count it; Run now runs anyway. A workspace it didn't make never counts. `test/schedule.test.ts`.
Events while a run is put off (W49): the limit, a retry and locked secrets all go through `defer`, which keeps `at` and
`why` on the task's `again` and puts the event in line there (`again.events`, by the run whose row logged it, redacted and
cut as a day limit's: `keptEvent`; an older state's one `again.event` is read too: `waitingOn`), 20 at most
(`EVENTS_WAIT`): past it the event stays on its own row, `held` (*line full*, *Run it*). Its time come, `againGo` starts the
oldest, then the rest one by one while a place is free (`why: 'line'`; `lineTick` goes on with them as a run ends and after
a restart; an event that comes meanwhile goes behind them). An event leaves the line only as its run is logged. The runs a
day count the events waiting and the runs they started, never the rows that put them off (`retry`). Edited, off or
archived: *skipped: 3 waiting events dropped (edited)* in the log (`dropWaiting`). The view has no event of the line.

An event inside its task's gap (W112, `test/schedule-events.test.ts`): `gapEnd` (from `ranAt`; one starting now: a gap from
now), then the same line, `why: 'gap'`, its row *waits: …, starts at 10:30* (`retry`: its place times the gap). `gapGo` at
that time starts the oldest and puts the rest a gap on (a run since, yours: a gap from it; one that only skipped: the next at
the next tick). With a plan limit, a retry or locked secrets to wait for, their `why` and time stay and it joins their line.
`trigger.soon: 'hold'`, and `away` and `back` always (their moment is over by then): held on its row, as W51 had it. The view has the rows
that wait (`again.runs`): *Run now* and *Drop* there (`scheduleRelease`, `drop`).

A start under way (W111, `daemon/scheduleCut.ts`, `test/schedule-cut.test.ts`): `starting` on the task, a mark per start
(when it was due, since when, its words, its event redacted and cut), set in the save that takes what started it (its time,
its place in line, its catch-up, `afterRun`, a retry, each event of a read before the first of them starts) and gone in the one its run is
logged in, or put in line, missed or skipped (`startDone`; `runSchedule`'s end). A mark another daemon left (`startsLeft`,
the first `scheduleTick`): a workspace of the task made since then that no run of its log has (`NewWs.schedule`: marked from
its first save), or its extension's action begun (`ran`, on disk before it runs): one failed row, *cut
off by a restart while it was starting*, its event `held` for *Run it*, the tasks waiting on it told (`afterEnded`); its workflow's run goes on (`flowResume`), so its row is that run's, `running` till `scheduleFlowEnded`; else it starts again as a due one does (over 30
minutes since its start: `missed`), its event through `onEvent`'s guards, once: `again`, and a second cut is its row. One of a line (`waited`) goes on from there, a gap's put back as its first. Off or archived:
the marks go; an edit keeps them. The view has none.

A run's time limit and the runs going at once (T8, `timeTick` and `lineTick`, each `scheduleTick` before the due
ones): an agent run's `spent` is its agent's working time, sampled (`sample`, at `clock`) only while its tab is
`running` (a wait for you isn't counted; a step over `STEP`, 2 min, is the Mac asleep, not counted either). Past its
task's `maxMinutes` (unset: `settings.scheduleMaxMinutes`, else 60; 0 none, never an agent's to set: `agentNo`, as both
settings are `AGENT_SETTINGS_NO`; not a workflow's, which has its budget, nor an extension's) its turn gets Esc, as Stop does (the chat stays: a prompt goes on in it). One that waits
for you isn't Esc'd (Esc would answer it): its run is stopped with `escLater` (R127), its card says so (the tab's
`limitUp`), and `escTick` Escs it at the next tick after you answer; the mark goes with that turn (its end, or the next
one's start: your own prompt is never cut), the run is `stopped`, *time limit 45 min* its `said`, told as a failure is (`ranTold`'s `limit`: Tell me's
needs too), and `runEnded` leaves a stopped run as it is. A bot's run has no tab to sample: since `askAt`, less the Mac's sleep
(`awake`) and what it waited for your answer (`askWait`, `botHooks.waits` at each tick; W113). `settings.scheduleAtOnce` (unset 2; 0 no cap; a bad value: the
default, `count`) caps the runs going (`holds`: running, in its first day, its tab still there and not idle after it
was seen working, an Esc by hand; a workflow's until it ends; `begun`: starts under way); a due one over it waits
(`queued`, its due time, the page's *waits its turn*), oldest first, started by `lineTick` (each tick, and `lineNext`
as a run ends: `runEnded` but a wait, `scheduleFlowEnded`, a time limit) with *waited its turn (due 02:00): …*. One
still waiting at its task's next time: a *skipped: queue* entry at its due time, and the new one waits instead. Off or
archived: its place goes. Run now, a retry and a catch-up don't wait; an extension's fetch isn't counted. The form's
clock chip sets the task's limit and, below it, every task's and how many at once (`SchedulesApi.settings`).

Needs retry's ✕ (U111) keeps that run's id in this window (`laki.noRetry`, the last 100): its task's next failure shows.
Needs retry (C26, renderer/runs.ts `needsRetry`, over the runs the view has): over the Runs list, a row for each task whose
newest run (a skip and a held one passed over) failed (`ok` false, `state` failed) or was missed (`missed:`), with why and
*Retry* (`scheduleRun`); a gone or archived task's isn't there. The head counts failed and missed runs apart, and a run's row says which (V87, `runClass`: `missed`, *Missed: …*, a
clock in the waiting color; `failed` for the rest that went wrong).

A run's spend limit (C25, `maxUsd`, over 0 to 1000; dropped for a workflow, an extension and a bot's; unset: none):
`overUsd`, looked at where the time limit is (`timeTick`) and stopping the same way, *spend limit $2* its `said` and `cost`
what the run spent. The spend is its tab's cost (`goalCost`: a model with no price at a guess, A88; subagents too) less
`cost0`, what it was as the run's own turn began: taken as it starts, again while its prompt waits behind another turn, and as
its first turn starts (`costBegins`, core's `turnStarts`). No cost known after 2 minutes at work (an agent whose usage Laki
doesn't read, both meters off): its row says the limit can't be checked (`noCost`), and it isn't stopped. An agent may lower
a task's, never raise or clear it (rpcGates.ts).

After another task (T9, `after: { task, when, perDay }`, instead of times or an event: `when` '', an empty `rule`, no
`next`; `afterOf` as it's saved: the task there, not itself, in its project, not archived, no loop (the chain above it,
walked), `CHAIN_MAX` 5 with the chain below it (`below`); `when: "after <name>"` is when.ts' `parseAfter`, the name or id
found among the project's tasks). `afterEnded(r)` as a run ends: `runEnded` (done, failed: not a wait), `timeTick`'s
stopped, `scheduleFlowEnded`, an extension's run, a failed start with no retry waiting (`settle`'s `again` is not an
end); each task after it that's on (`done`: only a run that ended done; `any`: however) once per run (`afterRun`, the
run's id, set before it starts: a resumed turn's end again doesn't start it twice), `afterGo`: `perDay` (unset
`EVENT_DAY`, 10) by its runs today with `after`, a skipped one logged; then the queue (`full`, `inLine`, one waiting
skipped as the queue's are) or `runSchedule` with *after Nightly deps (done):* before what it did. Only if, its plan
limit, its time limit, retries: as any run. `ws: 'parent'` (after only, an agent's task): `parentWs`, the workspace of
the run in `afterRun`, its agent there told (`send` whenIdle), as a workspace it shares. Deleting or archiving a task
others run after throws unless `dependents: 'off'` (the page asks; the CLI's `--force`): `orphans` turns them off with
`pausedWhy` and `pausedField: 'after'` (Fix, at its chip). The page shows them under that task (`under`, a step in:
`.sched-deps`), *after done* / *after any*; the Calendar on that chain's first timed task's days (`afterOccurrences`,
`untimed`).

Spread (`settings.scheduleSpread`, minutes; unset or 0: off; AGENT_SETTINGS_NO): schedule.ts `spreadOf` groups the
on tasks by their next due minute (not an extension's fetch, not one marked `important`) and starts the k-th of n
`floor(k·N/n)` minutes on, in the list's order (state.schedules'), the first on its minute. `scheduleTick` reads it
before the due ones move on and puts a later one in line (`inLine`, `notBefore` its start; `lineTick` starts it then,
*spread or staggered (due 09:00)*, still under `scheduleAtOnce`); the view's `schedulesView` adds `starts` to each spread task, the
page's *9:00, starts 9:04 (spread)*. `Schedule.important` (scheduleSet, a boolean): never spread. A new task's
suggested times (Schedules.tsx `EXAMPLES`, `SAMPLES`) take one random minute per window. Tested in
`test/schedule.test.ts` (*spread*).

Events together (runSchedule's live-tab branch, `gatherTo`): a run on an event (`o.event`) for an agent tab that reports
its turns goes into that tab's `gathered` entry instead of `send`: the first starts a `GATHER_MS` timer (3 s;
`LAKI_GATHER_MS` in tests), the ones in it join, then `eventsText` makes one message (one event: its prompt as it is;
more: `n events: <words>; …`, then each under `## i. <words>`) sent `whenIdle`. Queued (working, asking), its text is kept
on the entry, and later events replace that queue item with the longer message (still in the queue: `lastIndexOf`; an
edit of it by hand or its delivery ends that). R33: the text holds 15 events in whole and 24 KB at most (the first whatever
its size; none cut), the rest by their words (`…and n more events: …`). The runs of one message share a `gatherId` (the
first one's id, on the run in state.json): `runEnded` ends those still under way with the run it found, in the same
save, told once; each other task among them counts it (`goodRun`, `failedRun`) and starts what runs after it, once
however many of its runs were in it (`oneEach`). One that reaches its time limit stops its `siblings` with it: the turn
was theirs too. `gathered` itself is in memory: after a restart a queued message takes no more. A
failed send fails every run of it, one failure a task. Tested in `test/inbound.test.ts` (*events that come together*, *R33*).

A zone of its own (`tz`, an IANA name; unset: the Mac's): `parseWhen(text, now, tz)` keeps it on the rule (`Rule.tz`) and
`nextRun`, `cronNext`, `minutesOn` and `describe` read days and clocks there (when.ts `dayOf`, `momentsOf`, over
`Intl.DateTimeFormat`): a time its clocks skip in spring runs just after, one they have twice runs once. `zoneOf` takes a
city's words (*new york*), `bothClocks` says both places' times (the row, the form's next three). `{{DD-MM}}` dates stay
the Mac's. CLI `--tz`, `laki_schedule_add` and `laki_schedule_set`'s `tz`.

Check first (`check`, cap `schedule.check`, API 370): a command in the project's folder (`shCheck`: `/bin/sh -c`, 60 s, its
output cut at `CHECK_OUT`, 20,000), for an agent's, a workflow's (W18) or a bot's task on this Mac, never an extension's, after Only if, the plan limit and locked
secrets, before a workspace is made; ▷ (Run now) runs it too. Exit 78, or 0 with nothing printed: *skipped: its check
found nothing to do*; another exit: a failed run with its last lines; else `{{check.output}}` in the prompt
(`fillCheck`: fenced, marked as the command's own output, not the user's words; a prompt without it gets nothing: the form's
*Add it* puts it in).
The run keeps `check` (`code`, `out`, `CHECK_KEPT` 1,000), the log's *Check*. `checkTrust`: the sha-256 of each script in
the project the command names (`namedIn`, `wordsIn`: quoted words whole, under the folders it names too; a data file, `DATA`, only when a
shell or an interpreter is given it), set as you save it; one that differs as it's due (`checkMoved`) turns the task
off (`turnedOff`, *Look at it…*), and `scheduleTrust { id }` gives the command and files to read, `{ id, hash }` (what you
read) trusts them and turns it on. Yours only: an agent's `scheduleSet` can't give or drop `check` (rpcGates.ts), nor call
`scheduleTrust`. ponytail: what a script runs in turn isn't watched. W18: a workflow's run gets the output as
`{{check_output}}` too (`flowStart`'s `check`; outsideVar: a command's output, fenced in a prompt), a bot's ask the filled prompt; a skip starts
no run and wakes no bot. *Test check* is `scheduleTestCheck { project, check, id? }` (`would`: run, skip, fail; `code`, `out`, `err`,
`why`; the user's alone, cap `schedule.testCheck`; `scheduleTestOnlyIf` with `check` is the same, for older windows): `CheckFirst.tsx`. Laki AI's
and a bot's calls can't give `check` either (main.ts `call`).
X50, the hooks a run meets: the form's *Where* has `HookTable` (Schedules.tsx, cap `schedule.hooks`): `scheduleHooks
{ project, ws? }` (schedule.ts) reads an existing workspace's own settings files, else its project's checkout's (a new
one is made from it): hookWhy's list (shared/hookMap.ts `hookFiles`, `.claude/settings(.local).json`) and Codex's
`.codex/hooks.json`, never the home's or `~/.claude/plugins`; a file that links out of the folder, or over 512 KB, isn't
read; a remote one's: none. `hookMap` parses each hook's event and command (`redact`ed), `holds` (a Stop or SubagentStop
that says block, a decision or exit 2, or a prompt or agent hook) and `net` (pip install, curl, wget, npm i). Nothing
runs. The table opens the first time a project shows that set (`hooksSeen.<project>`), a line after.
`test/schedule.test.ts`, `test/schedule-runs.test.ts`.

U71, the list's keyboard (Schedules.tsx `Grouped`, the Workflows page's too): a row is a `role="option"` with `tabIndex`
0 and `aria-selected` in a multiselect listbox; Space picks it (as ⌘-click), ⇧F10 or the Menu key sends it a
`contextmenu` at its corner, so its menu (*Move to group* for the picked ones) opens as a right click's.

A85: a task's `perm` is the window's alone (not laki_schedule_add's), under `settings.agentPermMax`: lowered to it at its next run, said in the log.

S77: the profile's mode too (schedule.ts `startPerm`, agentWaits.ts `runPerm`): a run whose task's or profile's mode is above the ceiling starts in the ceiling's, passed always ('' for Ask: the agent's own asking, never the profile's mode); a profile whose flags still go above it (`startsAskless`: flags win, `permOfArgs`) starts nothing, a failed run with why. No ceiling: a task of yours as it is. A bot's `scheduleSet` of an agent that never asks is refused, new or changed; `Schedule.fromBot` (main.ts' word; you naming its agent in the window clears it) keeps its runs to the same.
- W123: `scheduleFail` (schedule.ts; `laki schedule fail`, `laki_run_failed`): a run's own agent, from its tab while the run is under way, says it couldn't do its task. The line (redacted, 200 characters) is the run's
  `failing`; `runEnded` takes a turn that ended well with it as failed, `said` that line: `failedRun` counts it, `ranTold` tells it, `afterEnded` starts only the tasks that go on either way.
