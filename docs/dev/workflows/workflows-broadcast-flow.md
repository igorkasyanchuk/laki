`broadcast` `flow` (waiting, end with `notify` or a failure, show): App's notification and toast (api.ts reads a
message with `ev` as an event, though it has an `id`: the run's). A tab an agent block sends a
prompt gets `flow` (the run; `flowForget` clears it), and the status bar's `.sb-flow` shows the run of the focused tab, else of the
workspace (`ws.flow`), a click opens it; the run's `openTab` (WorkflowsApi) opens an agent block's tab (`r.tabs[block]`). The renderer's
`Workflows.tsx` (lazy, `workflows.css`; `Page` `esc={false}`: Esc doesn't close it): the index (Scheduled tasks' `.sched-*`:
hero, stats, the workflows' rows, the runs'), then one workflow or run, breadcrumbs back (styles.css' `.crumbs`), `Editor` (`Palette`, its left sidebar: *Blocks*, `picks`' groups as tiles (a click is `addBlock` after the picked block,
else the last; an HTML5 drag, `DRAG`, onto the canvas drops one there, snapped, `Canvas` `onDrop`; W33: hidden on a phone,
where `.wf-add-block`'s *+ Block* over the canvas's corner opens `addItems`, the Enter key's menu, after the picked one), and *{{ }} Variables*
(`VarList`: *This workflow's* through `edit`, *Every workflow's* through `WorkflowsApi.setGlobals`; `VarsBody`: a click copies `{{name}}`, a drag carries it as text into a field); a block's *Add a block after it* is
`blockMenu` over the same `picks`; `Canvas`: `geo`'s bezier arrows, drag snaps to 10; `many` (⇧/⌘-click, a box on the
empty canvas, `band`) moved as one (`from`) and the Editor's `remove` (Delete or ⌫ while the canvas, `tabIndex` 0, has
the keyboard; the right click's *Delete these n*; never the start), ⌘A all, Esc none; U71: the arrows move the picked
blocks (arrange.ts `nudge`: 10 px, ⇧ 50, never past 0), ⏎ opens the palette's kinds (`picks`) as a menu and adds the one
chosen at the view's middle (Canvas works it out from its scroll and zoom); `past` (undoStack.ts, 50 files) is ⌘Z outside a
field, ⌘⇧Z its redo (U74: a new change drops what was undone; the head's two arrows); the head's ⋯ (and a row's on the index): *Make a copy*, *Delete* (no ask: a toast with Undo, `flowRestore`), the head's
*History…* (`HistoryDialog`: `flowHistory`'s list, a version's text, *Put this one back*: `flowRevert`);
`Inspector`, a case's branches as `.wf-branch` cards; File: the Markdown, `FileEdit`: highlight.ts' `highlightWorkflow`
(the keys of `parse`, its `WHOLE` ones' values left whole; plain past `HL_MAX`) in a pre under a clear-text textarea,
`.wf-code` holding both to one box), `StartRun`, `RunView` (the canvas' `Lit`: `taken` arrows, `live`
the one into the working block while it runs (`.wf-e.live` flowing, an `animateMotion` dot), the working block's gear badge
(`.wf-gear`) and shimmer; reduced motion: none; the ask, decisions, state; `RunLog`: the whole log, details folded, a filter; `flowGet` again as the view's
entry moves, every 3 s while the log shows). The CLI's `laki flow`. Tested in `test/workflow.test.ts` (the model, the file, the
blocks), `workflow-runs`, `workflow-where` (the queue, at once, a workspace you have, your tab, an SSH host), `workflow-agents` and
`workflow-events`.
Events from outside (`inbound.ts`): `issue.labeled` (`issueTick`, every `LAKI_ISSUE_TICK_MS` or 60 s, slow while idle,
one read of a project at a time, `reading`: two would start from the same marks and say each event twice; a hung one holds up no other project,
only while `listened` (an extension that's on, or `eventHooks.listens`: a workflow's `on:`) and the GraphQL quota isn't
low (pr.ts `quotaLow`): `gh api -i repos/{o}/{r}/issues/events?per_page=50` with `If-None-Match`, a 304 nothing (an SSH
host's project too: its origin read over SSH once, `hostRepo`, then gh from this Mac; its workflows still don't run there); each
`labeled` event on an issue past the project's `issueMark` (state.json; the first read only sets it), oldest first; W70: a full page that doesn't reach the mark: up to 5 pages, the mark moved once all are read, else each listening workflow's Last events say what wasn't)
and `webhook` (`hookServe`: its own server, below in remote.md). Both are emitted `from: { agent }` ('github',
'webhook'), so `fromEvent` refuses them what an agent's event is; neither has a workspace: `fromEvent` takes the
payload's `project` instead (`pj`; `here` refused), and so do a repo extension's (widgetEvents.ts) and the project's
own workflows. Tested in `test/inbound.test.ts`.

Outside text in prompts (W1): `outsideVar(k, on, blocks)` (shared/workflow.ts) says whose a variable is when it isn't
Laki's: `event.*` of `issue.labeled` (GitHub), `webhook` and `custom.*` (an extension's or an agent's emit), the
agent's own words in Laki's events (`event.last`, `.question`, `.error`, `.why`), a run block's `steps.<id>.output`, a
webhook block's, and any `steps.<id>.log` (a CI log). An agent block's prompt (its action's text too) and an AI call's
prompt and system go through `dataFill` → `fillData`: such a value is a fenced block (shared/fence.ts `fenced`: longer
than any backticks in it) under `untrusted`'s line naming the variable and whose it is, cut at `ANSWER_MAX`; one plain
word (`plain`: a number, a branch, a URL) inline. Not a run's command (`shellFill`'s env), a case's test or a file's
text. Secrets out (W3): `scrub(r, text)` masks every value Laki itself puts in a command's env (Settings' `env`, the
project's, every preset's; 8+ characters, the longest first) as `••••` in what a run keeps and passes on: a run block's
output (before `out:` reads it), an agent's answer (and its `out:`), a request's vars (a webhook's response, a model's
answer), a wait's `steps.<id>.log`, and every log line (`say`). The command still gets the real env and a webhook's
`{{env.NAME}}` still sends it. Each value is matched as it is and in its common carried forms (shared/secrets.ts
`valuesMasked`: base64 unpadded and URL-safe, URL-encoded, hex in either case), with whitespace allowed between its
characters (split over lines, wrapped); the pattern is built once per set of values. What leaves Laki gets every
variable scrubbed again (`outVars`): an AI call's and an AI decision's prompt, a webhook's URL, body and default body,
Ship's prompt (ponytail: a part of a value, other encodings, or base64 of more than it at an offset not a multiple of 3
get through). `hints(wf)`: the editor's (`.wf-hint`, not a problem: it runs), an If or a Case that tests a schema's true-or-false field against yes or no (W16,
`boolTests`: `laki flow check`'s and laki_workflow_write's warnings too), an agent block with perm auto, acceptEdits or
bypassPermissions using one. The run's event is its trigger's (`event <name>`, `try <name>`). Kept: an outside event is
`from: { agent }`, so bypassPermissions and run blocks refuse to start on it (`fromEvent`). `test/workflow-events.test.ts`.

Events (`eventHooks.flows`, after the setting): `heard` keeps each project's newest payload of each event (`HEARD_MAX` 200, the oldest go), `lastEvents`
each workflow's last `FLOW_HEARD` (5) outcomes (`FlowHeard`: at, event, ws, run or why; the item's `events`, its settings'
*Last 5 events*), the newest `EVENTS_KEPT` (50) of them all kept in `<data>/workflow-events.json` (0600, each why
`redact`ed: `eventsKeep`, at each `note` and a workflow's delete) and read back as the daemon starts (`note`, and `refused`'s skip, bump `flowFiles.heard`: the view's `flowHeard`, the page's). `fromEvent(wf, name, payload, ws, o)`, one path for a real
event and a try: the project's file read again, no workspace, problems, `byAgent` and `untrusted` (both unless `editor`;
a real one's untrusted calls `refused`), hops, paused (not a try's), an agent's event, its own run, `only when:`, one
live run per workspace, `here`'s live workspace; its start (`trigger` `event <name>` or `try <name>`, `evWs`, `hops`,
`agent`) or why. `flowEvent` (`event`, else its `on:`, `custom.*`'s `custom.test`; `payload` (an object, 64 KB), else
the last one heard (`use: 'sample'` skips it), else `sampleOf` (`SAMPLE_EVENTS`, core's fields on a made-up PR and
workspace), `ws`: the workspace you picked as its `ws` (`eventWs`)): `from`, `last`, `payload`, `vars`, each `when`
test's `ok`, `start`, `why`; `go` starts it (`dry`, `inputs`: its Start's, as Run's sheet and `--set` give them), `run` its id. main.ts makes an agent's CLI `by: 'agent'`, `editor`
false and its `agent`; `flowStart` takes `editor` with `event` past an untrusted one. StartRun's *As if on an event*
(`Tried`), the CLI's `--event [<name>] [--event-json <file|->]`.
Budget (`budget: 60 min, $5`, `budgetOf`/`budgetText`, either part; a bad one a parse problem, `check` a bad object):
`flowStart` `budget` (a string, '' none) over the file's (an agent's: the file's or tighter, never none or more), the
run's `budget` and `flow.budget` (its first: *Give it more* sets it to half of that more than it used, `flowAnswer`); `spent` is its working time, `sample` (at `enter`, each `flowTick` and `finish`) adding
what passed while `running` since `clock` (not waiting, paused or queued; ponytail: a few seconds off per change);
`spend` (none for a dry run) past `budget.ms` or `costNow` past `budget.usd`: `budgetAsk`, a stuck with *Give it <half>
more* and *Stop the run*, at `enter` and in `flowTick` (only what stops and runs again: a command, a checks wait, a
retry's wait; an AI call, a webhook or ship: the next block asks; an agent's turn: below). The sums (`turnCost`, `costNow`,
`budgetNow`, `chatSpent`) are flowCost.ts'. `cost`:
`Got.cost` (llm, decide) through `sent`, and agents' turns (W2): `metered` as `agent()` sends (`r.meter`: the block, its
tab, `since`, `from`: meters.ts' `chatCost`, the tab's meter read on, the cost meters' `costOf` prices; 0 for a new chat;
none for a fork or a chat not found yet: `chatCostBefore`, its lines older than `since`, read once), `counted` as the
block is left (`leave`, `finish`, a next `metered`): what the chat grew by into `r.cost` and `steps.<id>.cost`, a log
line; none to read (gemini, grok, opencode, a host's, an unpriced model) names its agent in `r.uncounted` (RunView's
*Cost*: `+ agents not counted: …`; shared `unmetered`, `hints`' line for a $ budget). `costNow` adds the turn under
way: `flowTick` asks mid turn (`budgetAsk` with `{ tab, used }`: the turn goes on, `turnEnds` still takes it, *Give it
more* back to its `agent` wait, *Stop the run* Escs it), and at twice `budget.usd` Escs the turn (`capped`: *Give it
more* then enters the block anew). The renderer's *Cost* and `StatChips` say *at API prices* (`PRICED`). RunView's `Meter`s (turns, time, cost), StartRun's and the settings' Budget;
the CLI's `--budget`, MCP's `budget`.
Simulate (W7, `simStart`, `flowStart`'s `simulate: { from?, answers? }`): a run with `sim` (`FlowSim`), its trigger
`simulate`, no workspace, `pick`, budget or queue; no trust, `byAgent` or model check (nothing of it runs, a case's
`js:` included). `work` hands every block but an end to `simWork` (a microtask a step, `SIM_STEPS` 500 at most, then
`stuck`): its visit `n`, `simWhat` (an agent's prompt as `agent()` builds it, `$ <command>`, a request's method and URL,
an AI call's prompt, an ask's question, a save's file; the newest `SIM_SENT` in `sim.sent`, each `SIM_WHAT` long, and a
log line with it), then its way: the only one (`exitsOf` less `max`), else `answers[block]` (`simAnswers`: each
checked against its ways; a list: one per visit, the last for the rest), else `from`'s run's nth decision of that block
among those ways (a retry, a max, a stop or a confirm's yes aren't ways), else `ask` `sim` with its ways and Stop the
run (`flowAnswer`: `leave` with `you`). `leave`, max, retries (at once: no wait), Pause and the ends are the engine's
own. Out of: `going` (at once, the queue), `tally`, `spend`, `ask`'s broadcast and `flowAsk`, and `finish`'s
`flow.ended`, broadcast, push, `scheduleFlowEnded` and `tidy`; core's `goingNow` (When done) too. The editor's
*Simulate* (`StartRun` `sim`: the workflow's runs to replay, *Its ways*), RunView's *simulated* and *Would send* tab
(by block and visit), the index row's *(simulated)*; Run's sheet's *Simulate* too, and `flowStart`'s `dryRun` (the
CLI's `--dry-run`) is `simulate: {}`. What each would be sent is `scrub`bed and `redact`ed. A decision's `usd` is its
span's cost: RunView's badge under each block (its visits' time and cost; *simulated*). The CLI's `--simulate [--from <run>] [--answer block=exit…]`
waits until it ends or asks, prints the path and what each would be sent; exit 0 at done. `test/workflow-simulate.test.ts`.
Its ways worked out (`simDecide`, after the answers and the run replayed, before asking): a choice or a case whose
every tested value is known (a Start input, the task, an event's field: `simStart` adds `eventVars(o.event)`, a variable
a block before set) takes the way a run would (`held`, a matches test in the worker), its why `evaluated: <var> is
<value>: <test>`; a `js:` branch or an unknown value is still yours to pick. The trace (`simTrace`, shared/workflow.ts:
`visited` in order, each with its `exit`, `branchReason` (the decision's why), `resolvedInputs` (that visit's `sim.sent`)
and `you`; `skipped`: the top-level blocks never come to, `cur`'s end counting as come to): `flowTrace` for a caller,
RunView's own from `flowGet` (each block's badge `→ <exit>` · *evaluated* or *you picked*; ended, the skipped ones faded,
`data-skipped`). Fixtures (`fixtureApi`): events saved as `.laki/workflows/fixtures/<name>.json` in the project's
checkout (git shares them); `flowFixtures` lists them (100 at most, each with the event it says), `flowEvent`'s
`fixture` reads one as its payload (`fixtureRead`: a name only, `FIX_NAME`; `repoRead`: a plain file in plain folders,
every folder on the way checked, so a link anywhere is refused; 64 KB; a JSON object; its `ws` dropped (the one you
picked instead), its `project` the fixture's own), `flowFixtureSave` writes the project's newest `heard` payload of an
event (`redactDeep`: every string `redact`ed; `repoWrite`). Run's sheet: *A fixture* and its picker, *Save the last one
as a fixture* (named `<event>-<date>-<time>`), and in Simulate the event too (`flowEvent` `go` with `simulate`). RunView's
*Compare with…* (the workflow's other ended runs): `RunDiff`, status, time, cost, turns and blocks side by side, then
each block whose ways differ. `test/workflow.test.ts` (dry-run trace).
W4: fixtures as regression tests. shared/workflow.ts `simPath` (pure: a workflow and the vars a fixture gives,
`fixtureVars`: its fields less `expect`, the workflow's vars) walks it as a run would (visits, max) with nothing run:
a block's one way or its one good way (an agent's next, a command's ok); a choice or a case by `simWay` (Simulate's
own, daemon `simDecide` passes `held` for a matches test in the worker); anything else marked `<id>?` and ended there.
`flowFixtureExpect` (Simulate's *Save as expected*, on a run whose `sim.fixture` says where it came from) writes
`expect: { workflow, path }` into the fixture; `flowEvent` strips `expect` from the event. CLI `fixturesCheck`
(`laki flow check --fixtures [folder]`, no daemon): each fixture with an `expect`, `pathDiff` on a change, exit 1; ones
without are skipped and counted. `test/workflow-fixtures.test.ts`.
An SSH host's workspace runs a run block there (`onHost`: ssh on the host's connection, `sh -s` with hosts.ts
`hostScript` on its stdin: its folder, the project's env and the run's values exported, quoted as data; not this Mac's
env). A host whose connection went is connected first (`hostFirst`: `hostUp` once, the log's *connecting to <host>*);
one that can't be is the run's pause, *<host> isn't reachable (why): Try again once it is* with Try again and Stop the
run (`stuck`). The script's first line says its process group there (`__LAKI_PGID__<n>`, `ps -o pgid=`; out of the
output: `linesOf`), and Stop, a timeout or a parallel's end ends that group over the host's connection (`kill`: `kill -s
TERM -- -<n>`, then KILL 3 s later, by `sh -s` there), then the ssh here. A save block's `from` is this Mac's only.
`test/inbound.test.ts`, `test/workflow-where.test.ts` (fakes/ssh's `FAKE_SSH_SESSION`: the command in a group of its own).
ponytail: no fetch/for-each/judge blocks or schedules yet; a run command on a host that leaves its group (setsid, a daemon) runs on after Stop; a resume that fails after
`RESUMED` went (core drops the chat within `RESUME_FAIL`) is a closed tab, the block's error way.

*While running* (W71, the head's `while running: wait | restart`, `Workflow.busy`; unset: skipped, as ever): `fromEvent` gives the live run
(`busy`) and `busyTook` keeps the newest event for its workspace (`flowWaits.ts`, in place of an older one) or, for restart, stops that
run first (its agent's turn too: Esc), unless it `acted` (a ship, a merge, a webhook that isn't GET, a bot, an extension or a called workflow's block entered). As a
run ends, and at each `flowTick` (a restart meanwhile), `waitsLook` hands what waited to `fromEvent` anew: the file as it is, its trust,
its tests, a pause. In a run's own workspace a tab's or an agent's event is still its own; any other is one hop more, so HOPS_MAX ends a loop.

Save as a workflow (a workspace's menu, once one of its agents finished a turn; `flow.draft` cap): `flowDraft { ws }`
(daemon/flowDraft.ts: its first agent tab's first prompt, profile and mode, the project's Done check scripts, a PR and
whether its checks ran) through shared/flowDraft.ts' builder, shaped as Feature to PR (an input `task`, the agent, one
run of the scripts joined with `&&` and `retry: 2`, Open a PR, Wait for CI, a Stopped end; a Done end when the agent is
the last); `runs in: worktree`, `when done: archive` once it shipped, else keep; no `on:` trigger. The text comes back,
never saved: Workflows.tsx opens it as the `draft` place, an editor whose item has no text yet and whose draft is the
text (so Save is on), under an id of yours not taken; Save writes it through `flowSave`, Delete drops the draft. An
agent's: its own workspace's only (main.ts' `OWN_READS`). Tested in test/flow-draft.test.ts, `laki flow check` too.

W9: workflows and bots. **A bot's run**: main.ts' `call` sets `flowStart`'s `fromBot` to the calling bot (none for anyone
else, whatever the params said); `flowStart` keeps `run.fromBot` (`{ id, name, wakes }`), `begin` marks the workspace it
makes with `botMade`, and `toBot` sends its end (`finish`) and each question (`ask`, a decision it isn't sure of, its
agent's own ask) to the bot through `bots.ts` `botReport` (a line from Laki, the question fenced; Bots off, the bot off,
Pause all and its spend a day hold it), `WAKE_MAX` a run. The run row says *by <bot>*. **laki_workflow_runs**
(`shared/tools.ts`, group flows): `flowGet`'s status, block, question and `steps.*` (400 characters each), `act` stop
(`flowStop`), pause and resume (`flowHold`); `BOT_WHERE` keeps `flowStop` and `flowHold` to a run of the bot's projects;
`flowAnswer` stays the user's. **The Bot block** (`kind: 'bot'`, `bot:` a name or id, its text the ask, `out:` as an
agent's, `timeout:`; no `retry:`; W35: in a parallel and a for-each too, stopped with the group's one signal): `botSend` fills its text
with `dataFill` (the run's values fenced as data), checks `botMay` and `botsPaused`, then `bots.ts` `botRun` with the
origin `the workflow "<name>"'s request` and the block's `signal`; `aiAsk` now returns its turn's `cost`, the run's too.
Stopped, or past its `timeout:`, the signal takes its ask back (W10, `botRun`): one still waiting in the bot's line never
goes, one it's answering is stopped with a line in its chat (*Stopped by the workflow "<name>"*), and what the user asked it goes on. An event an agent sent
never starts one (`flowEvent`'s refusal names a bot). The palette shows it with Bots on (`view.bots`).
`test/workflow-bots.test.ts`.
W61: a turn that ends by asking you (`laki_ask`, a card) is no answer yet: ai.ts gives it as `asks`, bots.ts `botPicked` waits for the
turn after your pick (or typed words, or what the card did), the block's timeout not counted, a stop ending it; `botAnswers` tells a
bot that messaged another so, then the answer; a room says the question.

**A wait's time zone** (W17): `Workflow.tz` (`time zone: Europe/Kyiv` in the head line, any name `zoneOf` knows; check() refuses another) and
`FlowRun.tz`, set as a run starts: its schedule's `tz` (`flowStart`'s), else the file's; Run again keeps a schedule's. `waitEnd` takes it: `until` through
when.ts `parseAt(…, tz)`, `hours` through `hoursEdge` (the working hours by that zone's clock; a DST day as schedules have it). The wait
(`kind: 'timer'`) keeps `tz`; its log line, card and row say both clocks when they differ (`bothClocks`). The inspector shows *Time zone of its waits* for a
workflow with such a wait. `test/workflow-blocks.test.ts`.

**A call's answer taken along** (W19): `carryFromRun` (W13) held a call block's `steps.<id>.json` to the call block alone, unchanged when only the
workflow it calls did. Now it finds the block inside that gave it (`jsonFrom`, jsonOf's own pick: the one that left last by the old run's decisions;
a call in a call, the one at its end) and checks the answer against that block's schema as the files are now; the block or its schema gone, another
workflow called: dropped, *not carried over: <call> schema changed*. `test/workflow-runs.test.ts`.

**A call on the run's canvas** (W21): shared `callSteps(r)` gives each call block's steps (`FlowRun.inner`, a call's in it by `<call>/<call>`): the last way
each went in the call's last time through, *running* or *asks you* where the run is, *skipped* once the call is over without it. The canvas's call block
says `<workflow> · N steps`; opened (`Lit.steps`, `WorkflowsCall.tsx` `CallSteps`), a row a step, the blocks below moved down by them (`STEP_H`); a click picks
it (its decisions and State), its dot is a breakpoint by its full id (`flowBreak`, `flowStart`'s `breakpoints`: `enter` checks the block's own id, so a
nested one parks as any). `simTrace`'s `skippedIn` has those the calls it came to never reached, beside `skipped`'s top-level ones. A called workflow's
failure is 80 characters on the call's way, whole in the log's detail (`back`, `leave`'s `detail`). `test/workflow-blocks.test.ts`.


**A command past its timeout** leaves as *fail* whatever code it ends with (W40): a run block's (`command`) and a parallel
child's (`cmdSend`), `steps.<id>.code` the real one; tests make a minute shorter with `LAKI_FLOW_MIN_MS`.

**A stuck step passed over** (W37): `flowStepOverride { id, exit, output? }`, the user's alone (gates.ts), for a run that
waits as `stuck`: `exit` one of the block's own ways, `output` its answer (a command's or a webhook's output; a schema's
JSON, checked), its `out:` names read from it; a stalled agent's turn is stopped first (`esc`); the decision is yours
(`you`) in the log. The run page's *Pass this step over*.

**Show you with files or a form** (W36): a popup block with `files:` (comma-separated, `{{vars}}` filled, then split:
`filesOf`), `compare: yes` or `form:` (a flat JSON Schema, kept as the block's `schema`; `check` through `formProblem`,
askForm.ts) goes through `showYou`: alerts.ts `popupShow` as Laki's own (no rate, not kept in alerts.json) with `forWs`, so
showWhat.ts checks its files as the run's workspace's own agent's; one it may not show, none or several by that name:
the run asks you. No form: it goes on at once (no window open: said in the log). A form: the run waits as `stuck` with
`form` (*Show it again*, *Stop the run*), holding no slot; the window's values are `steps.<id>.json` and its fields
(`formKept`: yours, so `outsideVar` doesn't fence them); closed, timed out or a restart: it waits on, told
as with no window open (its `waiting` event and `flowAsk`'s push: W67; a restart: neither). Its controller in
`calls` closes the window with the run (`kill0`). Only words: `{ ev: 'flow', kind: 'show' }` as before. Simulated: the
form's defaults. `test/workflow.test.ts`.

**Blocks copied** (U306, shared/flowCopy.ts, pure): `copyBlocks` (as drawn, never the start) and `pasteBlocks` (free ids through `renameBlock`, so exits, sessions and `{{steps.<id>…}}` between them follow; a way to another block goes; past `MAX_BLOCKS` it throws why).
The Editor's `put` is the one edit behind ⌘V, ⌘D and *Duplicate*; `clipboard` is the window's, the file's text goes to the system's.
