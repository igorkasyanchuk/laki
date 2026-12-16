### Workflows

On unless `settings.workflows` is false (`shared/types.ts` `flowsOn`, Settings › General › *Pages*; kept by `uiReset`,
`SETTINGS_KEPT`; off: no rail button, foot button or ⌘K item, the view has no `flows`, every `flow*` method refuses,
and no run starts on an event or a schedule). `shared/workflow.ts`: the model (`BLOCKS`, each kind's
`EXITS`, a choice's and an ask's options as exits, `max` per block), the file (`parse`/`toFile`: `# Name`, a
description, `runs in: · session: · at once: · turns: · perm: · on:` (`on`: an event, `eventOk`, that starts a run; `perm`: its agent blocks' permission mode), a `## id` per block, its first kind key, `> ` text, `- label →
id`, `next:`/`ok:`… lines, `max: 3 → id`, `at: x,y`), `check` (no start, an exit to no block, nothing leads to a block,
no way out, a loop with no `max` and no ask: Tarjan's; a case's `caseProblems`), `fill` (`{{name}}`), `choice` (*If / else*, `if:` the same
key: one test, two options) and `case` (`branchOf`/`branchLabel`: each option's label is its test, `[var] contains|matches|equals
"text"` or `else`, last and needed; `holds`, shared with the daemon's `valueOf`: the first that holds is the exit; the daemon's `held` runs `matches` in `js`'
worker, `flowEvalWorker.ts` kind `regex`, 200 ms there: a Promise then, so a `case`, a `choice` and an `only when:` with one
answer when it does, the others at once), `MAX_BLOCKS` (100: past it `check` says so), `WORKFLOW_FORMAT` (MCP's words), `FlowRun` and `flowView` (the view's light copy). `daemon/workflow.ts`: the
sources (yours `<data>/workflows/<id>.md`, a project's `.laki/workflows/<id>.md`, not a host's; and `builtin`, the templates
in the repo's `workflows/` (packaged, `build.files`; `BUILTIN` found like widgets.ts'), listed last: `fileOf` refuses them,
so `flowSave`, `flowRm`, `flowHistory`/`flowRevert` do, `flowStart` and `scheduleSet` too, the listener's list leaves them out,
never `untrusted`; the index's *Start from a template* cards (only while you have none: New ▾ has them), the read-only editor's *Use this…*: `UseTemplate`, a
`flowSave` copy, its `on:` dropped when *Start on events* is off; App's `flowItems` leave them out), and the
engine. A run (`state.flows`: live ones and the last 100 ended) copies its workflow (`flow`: pinned), makes its
workspace (`wsNew` `preset: 'none'`: a worktree named by the task, its `flow` the run's id; or `local`, the folder's
own) unless it was given one: `flowStart` `ws` (id or name; `project` then the workspace's; `picked`: live, not a
Terminals' or Browsers' (an SSH host's is: its project keeps no workflows of its own, `usable`, but runs yours and
starts on its events), no run going there, checked again in `begin` for a queued one) is the run's `pick`,
no `ws.flow` mark (that means made by the run), whatever `runs in:` says; `runs in: here` refuses to start without
one. The status bar's `.sb-flow` also finds a live run by `r.ws`. App's `flowItems` (`flowList` as `flowFiles`
moves): a workspace's ⋯ › *Run workflow ›* (`flowMenu`) and ⌘K's *Run workflow: <name>* open the page's StartRun
with it fixed (dialog `start`, `FlowStartAt`, its `at` the ask's time: Workflows.tsx `startsShown`, so Back or
Forward to that place shows the page or the run, never the sheet again); StartRun's own *Workspace* for a `here` one
without. *Agent tab* (StartRun: the workspace's live agent tabs whose agent has blocks in the run's session, `tabAgent`):
`flowStart` `tab` (never `by: 'agent'`; its workspace is the run's `ws` when none is given), `yourTab` checks it and
sets `tabs['run:<preset>']` to it for each such preset, so `agent()` sends the prompt there (`send`, after its turn).
Start's `input`: `task` (needed), `task?` (taken if given), `none` (StartRun shows no Task box). `flowStart`
`again` (an ended run's id: `rerun`, its workflow's file as it is now, its project, task, inputs from its
`inputs.*` vars that the Start still has, dry or not, its workspace when the file says `runs in: here`; trigger
`again <id>`) and `from` (`{ run, block }`: its workspace, live and not archived, as `pick`; the block in the file
now; its `vars`, `visits`, `tabs` and `resume` copied; `first`, the block `begin` enters, a visit; the worktree's
`ws.flow` moves to it), both `of` the old run, said in the first log line: RunView's *Run again*, a block's right
click *Run from here*, the index row's ⋯, `laki flow again <run> [--from <block>]`. `flowRm` moves the file to
`<data>/workflow-trash/<id>-<ms>/workflow.md` with `trash.json` (id, source, project, name, path, at, byAgent: an agent's, or one an agent deleted); `flowTrash` lists
them newest first, `flowRestore` (`trash`) puts one back where it was (refused when a file of its id is there now; an agent's `caller`: marked its own; `flowRevert`'s and `flowRm`'s too, in `CALLER`),
`flowTrashTidy` (hourly and at start) drops them past 30 days or 20, and with each its history unless its file is back or another of it is still there. `flowSave` keeps the file it replaces first
(`keepOld`: `<data>/workflow-history/yours-<id>` or `project-<project>-<id>`, `<ms>.md`, not when it's the same text,
the last 20); `flowHistory` lists them (`at`, `size`, `first`) or gives one's `text` (`at`), `flowRevert` saves one
through `flowSave` (so the one it replaces is kept too; no `at`: refused). The CLI's `laki flow trash` and `restore`. `finish` then `tidy`: `when done:` (`DONES`; the head's `done`, unset: archive for
`runs in: worktree`, else keep) archives, on `done` only, the worktree the run made (`ws.flow === r.id`) through
`wsArchive` `ifClean` and `by: 'workflow'`; `{ dirty }`, `{ held }`, a failed or stopped run, `keep` and a workspace it
didn't make (`here`, `ws`, the project's folder) and a dry run's stay, a log line each; `tidying` keeps `picked` off one being archived (gates may take a while) (`<name> stays: …` / `archived`); the editor's
*When a run is done*. `laki flow check [file.md… | folder]` (`flowCheck`, before `ensureDaemon`:
no daemon): `parse` and `check` per file (a folder's `*.md`; none given: `./.laki/workflows`), `✓`/`✗ <name>  <file>`
and each problem, `--json` `{file, name, problems}[]`, exit 1 on any; a `use:` slug and a preset aren't known offline. Then `enter`/`work`/`leave` per block: each exit a `decide` (block, exit, why, ms, `you`), each step a `say` (the
log, 1000 entries, each a line and its detail after a newline: the prompt, the answer, the output). Agent blocks: `session` run (`tabs['run:<preset>']`), new, or another block's tab; `send` `whenIdle` to a
live one (`queued`: while the prompt is in the tab's queue, a turn's end is an earlier turn's), else `addTab` with the prompt (a shared session: the last run's live tab
in the same workspace, else `forkOf` its `resume`); a tab that just started waits until drawn (`Session.born`, quiet
500 ms; a run block waits for the setup script, `settingUp`); `use`: an agent action by its slug, else its name
(`findAction` over Settings' and the project's own `config.actions`, the app's as Run ▾ has them; not a shell's), its
text stamped and first, the block's after. An agent block's `perm` and `fast` (`permOf`: its own, else the head's `perm`,
none for an agent without modes; neither: its profile's, as any tab's) go to `addTab`, which keeps them on the tab for restarts and resumes; `flowStart` runs
core's `modelCheck` on each agent block with its preset's agent (`agentOf`) before any workspace; `check` (offline)
names an unknown mode, a mode or fast mode an agent id lacks, and blocks sharing a tab (`tabKey`: session run of one
agent, or `session: <block>`) in different modes; a shared session's last tab in another mode is forked, not reused.
`bypassIn` (its `profile`: a block's profile's `perm` counts, and its `args` when they set the mode; `shared/types.ts`
`neverAsks`, the one rule (core's `agentNoCmd` and the editor's hint too): bypass permissions by a mode or `bypassArgs`, or
codex's approvals off, `-a never`, `approval_policy=never`, its Accept edits; never env): `flowStart` `by: 'agent'` (MCP's; the CLI's `caller` from an agent's tab, main.ts: `agentCaller`) and an agent's event refuse a workflow with a bypassPermissions block; StartRun
names them in red, a dry run's log too. Core's `turnEnds` (in `turn()`'s idle/done/failed) ends the block 900 ms later (after core's
`deliver`): this turn's answer as `steps.<id>.answer`, a
`failed` turn the error exit, a usage limit `paused` (`wait.kind` limit) until `watchLimits`'s continue ends a turn. Run
blocks: `$SHELL -lc` in the workspace with its env (`PORT`, `LAKI_WORKSPACE`, `LAKI_FLOW`, `LAKI_STORAGE_FOLDER`,
`CI=1`), each `{{var}}` an env reference (`shared/workflow.ts` `shellFill`: bare `"$LAKI_V_n"`, in double quotes `$LAKI_V_n""`; in single quotes a `check` problem), its own process group (`kill`), `timeout` (10 min); output's last 80 lines. Actions:
`ship` (its tab's `onExit`), `prAct`, `runDev`, `wsArchive`; outward ones (`OUTWARD`) `ask` `confirm` first unless
`ask first: no`, a dry run says them. Extension blocks (`extension`: an id): `widgetUse` (reason `workflow`, the run's workspace for a scoped one), its data as
`steps.<id>.data` and each top field `steps.<id>.<field>` (`ANSWER_MAX` each), an off one or a failed fetch the error exit. Save blocks (`keep`): text, `from` (a file or folder of the workspace, realpath inside it, `cpSync`) or `link` (http(s): `linkAdd`, its `file` the
title), into `storageOf`. AI call blocks (`llm`): `ai.ts`' `aiComplete` (one OpenRouter `/chat/completions`, no tools, 5 minutes at most with
`aiDecide` (`waitOf`, `LAKI_AI_WAIT_MS`: tests'), memory's compaction too, `model` or
Settings' OpenRouter model, logged in `ai-calls.jsonl` as `<workflow> · <block>`), the answer `steps.<id>.answer`.
Webhook blocks (`hook`): `fill` the URL (https; http only to 127.0.0.1, localhost, [::1]) and `header:` lines with the run's variables and `env.NAME` (Settings'
and the project's env; the log masks them, shows the URL without its query), the body `from` a workspace file (realpath
inside it, 10 MB, `Blob`), the text (a JSON template's values escaped), else `task` and `steps.*` as JSON; `steps.<id>.status`,
`.output` (`readCapped`: `ANSWER_MAX` read, the rest let go), ok on 2xx (a 3xx is the answer: `redirect: 'manual'`); 429, 5xx and network errors again (`TRIES` 3, after `Retry-After` up to 30 s, else 2 s, 6 s).
All three via `request` (`calls`: an `AbortController` per run, `kill0` aborts, `timeout` 2 min) and `sent` (a `Send`'s
`Got`: exit, vars, outs). An llm with `out:` asks for `response_format` json; `system`, `temperature` go along.
Decision blocks (`decide`): `aiDecide` (POST `<api without /v1>/alpha/decisions`, `apiQuestions`: yes/no is the API's
`noul`); the state is the text through `jsonFill` (a bare `{{var}}` raw when it's JSON, else a JSON string; in quotes
escaped), parsed when it's JSON, empty: the block before's answer; each answer `steps.<id>.<q>` (`yes`/`no`, the label,
a score's level index with `.level`), `.p`/`.confidence`, `steps.<id>.answers` the JSON; under `sure` (`SURE` 0.7; 0.5…0.99)
`''` and `unsure` waits (`wait.kind` decide, one question at a time; `flowAnswer` sets it and `.you`). Case branches:
`NUM_TESTS` compare numbers (`''` never holds), `js` runs `node:vm` (200 ms; `vars`, `num`, `json`; not a sandbox: a
workflow runs commands anyway, and runs only once saved) in the eval worker, one question at a time (`jsQ`, first come
first asked: a `js:` or a `matches` regex): past `JS_KILL` (400 ms) or out of memory only that one fails, the worker is
terminated and the next question gets a new one (`test/workflow-runs.test.ts`). Popup blocks (`popup`): title and body filled (body capped
`SHOWN_MAX`), kept in `r.shown` (last 20, not in `flowView`), `broadcast` `flow` `show` with `modal` (unless `modal: no`),
`popover` and `notify`: App's `ShownDialog` (`Shown.tsx`: HTML in a sandboxed frame without scripts, else Markdown), a
queue of 10, and `ShownPops` (cards at the bottom right, the newest 3, under dialogs; HTML as its words). An end's
`modal`/`popover` (off unless yes) go with its `end` broadcast (`finish`'s `shows`), its window kept in `r.shown` too. `flowTest` (Test it) runs an
llm, decide or webhook block alone with typed vars: exit, why, vars, missing, unsure, log. A decide's `route: <question>`
(`routesOf`: yes/no, a choice's labels, a score's level index) makes its exit that answer (`decideSend`, `routeOf` after
you settle one), each answer's block an option `- <answer> → id` (only those with one written), plus `error`. An llm's
`json` (unset: `!!out`) is `response_format`; an agent's `json` adds `jsonAsk` (unless `out:` asks already) and its
answer becomes `lastJson` of it (none: its words, said). An end's text is its notification (`fill`, else the block's name);
`phone` on an end or popup with `notify` also `flowPhone` (core: `pushTo` Settings' phone webhook, event `done`).
Your own variables: a workflow's `vars` (`var NAME: value` lines in its head, `VAR_NAME`) over `settings.flowVars`
(global, `SETTINGS_KEPT`), `varsFill` as `vars.NAME` under everything else in `varsOf` (and `flowTest`, its `own`).
`flowVars` lists a workflow's variables (yours, the run's, each block's) for the editor sidebar's Variables; `renameBlock` changes an id
and every exit, route, session, `of` and `{{steps.<id>.…}}` (the inspector's ID field). `flowSave`/`flowRm` bump
core's `flowFiles.at` (the view's `flowFiles`): the list refreshes, an open workflow not edited (or written by an agent)
takes the file. `workflowAsk` is *New workflow* ▾ › *With Laki AI…*'s ask (laki_ask questions first; the index keeps
the list's keys then, `awaiting`, and opens the first new one as it's written); the Editor sets api.ts'
`pageNow.workflow` (its id, source, unsaved changes, the file), App's `whereNow` sends it with the floating chat's asks.
`schema:` (X22; `SCHEMA_KINDS`: agent, llm, bot; one line of JSON, `schemaOf`; `check` refuses one `schemaProblems` names,
over `SCHEMA_MAX`, or with a keyword Laki doesn't check, `UNREAD`): the answer must be JSON that matches. An llm's and a
bot's go through `askJson` (daemon/flowSchema.ts `typedSend`; an llm's second ask has the first and its answer, a bot's
names the answer it's about; each call's cost counts, the first's too when the second throws). An agent's prompt ends with `schemaAsk` (`answerAsk`: schema, else `out:`, else `json:`), its turn's
end is checked by `agentAnswer`, and the follow-up is a turn more in the same tab (`fixTurn`, `r.fixing` so a restart or
an ask between doesn't give it a third; in a parallel `agentSend`'s own). Then `keepVars`: `steps.<id>.answer` and
`.json` the JSON, `.json.<field>` each field (`jsonFields`: nested objects' by dots, a list as JSON, 100 at most), `''` for
one the schema names and the answer left out, an earlier visit's gone; no answer at all (a timeout, a refused request, *Skip it*: `noFields`, from `leave` too) or both
wrong: the fields `''`; both wrong: `error`, every mismatch in the log (`unmatched`). Over `ANSWER_MAX` is a mismatch, never cut JSON. `out:` beside it reads the same answer (what a
call or a for-each gives back). A `pattern` runs in node's vm, 100 ms, 500 ms for a check's patterns in all, then it's an error;
a check stops at 100 mismatches. `leave` masks why a block was left (it quotes the answer) as the log is.
The inspector's `SchemaFields` (starters `SCHEMA_STARTERS`, the variables from `schemaFields`, also in `flowVars`).
`out:` (`OUT_KINDS`: agent, llm, bot, run, webhook; names `OUT_NAME`, not `OUT_TAKEN`): an agent's or llm's prompt gets
`outAsk`, its result (answer, output, response) `outsOf` (the last ```json block, all of it, else the last `{…}` that
parses; non-strings as JSON, a missing name `''` and said) into `steps.<id>.<name>`. An agent's ask (core's `turnWaits`, beside `turnEnds`,
called with `turn()`'s waiting case 800 ms on, `askOf`'s options or none): a run waiting on that tab's turn (not one
queued behind yours) is `waiting` with `{ kind: 'agent-ask', tab, question, options, ns, used }`, the agent's choices
then Stop the run; no `flow` broadcast (core's notification is the one). `flowAnswer` (async) calls core's `answer`
with `n` and `label` (a changed menu throws, the wait stays), then the wait goes back to `agent`; `flowTick` does the same
when `tabStatus` isn't waiting (answered in the tab); `turnEnds` takes its turn's end (No); `flowResume` re-enters it
like a running one (`asks`). RunView's banner: the choices numbered, *Open its tab*, Stop the run.
Agent blocks' clock (`agentTick`, from `flowTick`):
`timeout` (`AGENT_TIMEOUT`, 60 min) counts the wait's `used` plus since `since` (an ask or a stalled stuck carries `used`,
so time it waits for you doesn't count; a limit pauses it), then `esc` (core's `input` Esc, the next step once
`tabStatus` isn't running, 5 s at most) and error. Its clock starts as its prompt is typed in: while that waits in its
tab's queue (behind your turn, over a spend cap) each tick moves `since` on (a parallel block's agent: `agentSend`'s
`go`, a look every 5 s). `STALL` (10 min) of the same screen (`quiet`: its last 40 lines less the `esc to interrupt` line and digits, which
claude and codex tick every second; a change dated by `Session.lastOutput`) while `tabStatus` says running: `nudge` (core's `send`, not
`whenIdle`, `NUDGE`'s words, `nudged`), then a stuck with `STALLED` (Nudge again, Try again: Esc then the block anew,
Skip it: next with an empty answer, Stop the run last) and the wait's `tab`, whose turn's end `turnEnds` still takes.
Retries (`retry` 1-`RETRY_MAX`
on `RETRY_KINDS`, a run block's `retryOn` exit codes): `leave` hands a bad exit with tries left to `retry`, which keeps the count
in `r.tries` (cleared when the block is entered anew, not on a try), decides `retry`, says it, and waits
(`RETRY_WAIT`: 10 s, then 60 s) as `wait` `{ kind: 'retry', until }`: a timer and `flowTick` (tests move the clock) both
call `again` (`until` must match: an earlier timer never takes a later wait), `enter(r, b, true)` (no visit); `flowResume`
leaves the wait to `flowTick`. Past `at once` (`slotted`: live, not queued, and not in a wait of `FREES`: paused
(`hold`), asking you (`ask`, `confirm`, `stuck`, `decide`) or waiting for a time (`timer`), but not one whose `tab`
still runs, as a stalled or over-budget agent's `stuck` (`frees`: `flowTick`'s `next` frees it once the turn ends);
entering one calls `freed`, a `next` on the next tick) `flowStart` saves the run `queued`
(no workspace, `QUEUE_MAX` 20 per workflow, then refused) and returns it; `begin` is the `wsNew` and the start;
`next` (from `finish`, `flowFirst` and `flowTick` in case) begins the first queued one of each workflow with a slot
(`queueOrder`: Run First's `promoted`, the newest first, cleared as it starts; then the oldest), its `at once` the
run's own copy. Back from a wait that freed its slot (`enter`, past the Pause check), a run whose workflow has none free
waits `{ kind: 'slot', block, again }` (status `waiting`, its block not entered: no visit counted); `next` serves those
first, the longest waiting first, before any queued run (`flowStart` queues a new one while one waits so). `flowResume` leaves queued ones (one cut short before its workspace: queued again);
`flowStop`/`flowForget` end one without a workspace; a schedule's run queues (core's skip while one is live stays).
Parallel blocks (`parallel: all|any`, `children`: `PAR_MIN`-`PAR_MAX` of `PAR_KINDS`, run, llm, webhook and agent, written
indented under it as `  ## id` and its lines: `parse`'s `lineOf` takes a child's lines as a block's; `blockFile` writes
them back; ids unique across the workflow, children's included; `check` refuses another kind, a way out of its own and
`retry:`): `parallel()` is one step to the rest of the engine (one `cur`, one decision, one visit). It starts the children
not in `r.par[<block>]` (their exits this visit, saved as each ends; cleared on a new visit, so a restart's `enter(…, true)`
runs only the rest) under one controller in `calls` (`kill0`, a stop and shutdown abort it), each with its own signal and
timeout: a command through `cmdSend` (`spawnIn`, a process group of its own, `linesOf`), an AI call through `llmSend` with
`dataFill`, a webhook through `hookSend` (a dry run's said), an agent through `agentSend`: a new tab of its own in the
run's workspace (`addTab`, `flow` the run, `r.tabs[<child>]`, a turn of `r.turns`; its prompt as an agent block's, with
`dataFill`, `out:` and `json:` asked), its turn's end by `parEnds` (turnEnds, before the runs' own waits) as
`steps.<child>.answer` and its `out:`, its chat's cost the run's (`parCost` counts the turns under way in `costNow`, so a
$ budget past it stops them: `stops`, then the block asks); a stop, its timeout (`AGENT_TIMEOUT`, a clock of its own in
`agentSend`) or a join's end: Esc once it's drawn (`escDrawn`); its tab closed: an error. W4: its tab is also in
`r.parAt[<block>][<child>]` while it works (saved; out as it ends, cleared on a new visit), and the daemon's stop leaves
it be (`closing`: `flowStopAll` ends commands and requests only), so a restart goes on in it as an agent block does:
`flowResume` hands `parallel()` each child's chat (`r.resumed.chats`), the chat that has the prompt is told to finish
(`RESUMED`, no new turn), a new chat in that tab gets the prompt again, only a tab that's gone is made anew. A turn's end
before ours is typed (the tab still drawing, ours in its queue: a busy tab, a spend cap) isn't its answer; ended
before it was typed (a stop, its timeout, the run's end: `finish` for an agent block's too), ours is taken out of
the queue (`unqueue`), never typed later. At its usage
limit it waits in its tab (said in the log; the block and its other children go on): core types continue as the limit
resets (`watchLimits`), that turn's end is its answer, and its timeout starts over from the reset; while every agent
at work in the block waits so (`parLimit`, until its tab runs again) the run's working time stands still (`sample`:
`parLimits`) and its at once: slot is free (`parAsks`), as a run paused at an agent block's limit
(`test/workflow-blocks.test.ts`). Its ask stays in its tab; while every one asks (`parAsks`) the run
frees its at once: slot (`slotted`). `hints` says two agents of one parallel that may both edit (perm not `plan`) and a
child's outside text. Each child's lines go in the log indented, its variables
(`steps.<child>.*`, its `out:`) through `scrub`, its cost into the run's. `all`: the first bad exit leaves `fail` and
aborts the rest, else `ok` once every one is; `any`: the first ok leaves `ok`, all bad `fail`. Simulate takes it as one
block (`simWhat`: each child's); the canvas draws its children in the node (`wf-kids`; a run's `r.par` colors them).
For-each blocks (`each: <items>`, `as:` (unset: item), `max: N` (`limit`: `EACH_MAX` 10 unset, `EACH_CAP` 50 at most;
`max: N → id` stays the visits' limit), `continue: yes` (`goOn`), its body as `children`, indented as a parallel's, run
in order): `check` refuses no items, a max past 50, an `as:` that's taken (`EACH_TAKEN`), no body or more than
`EACH_BODY`, a kind not in `EACH_KINDS` (agent, llm, run, webhook, action, save, extension: never another each), a way
out of a body block's own, and an outward action in it (`OUTWARD`) without `confirm: each` (`confirmEach`; never with `ask
first: no`) or in a workflow that isn't trusted (`calls.untrusted`). The engine: `eachIn` fills the items (`fill`; shared
`itemsOf`: a JSON list, an object as its JSON, else a line each), cuts them to the max (said in the log), keeps
`r.each[<block>]` (`items`, `at`, `failed`: saved, a new visit clears it) and `eachItem` sets the item's variables
(`itemVars`: `<as>`, an object's top fields as `<as>.<field>`; the body's `steps.<kid>.*` from the item before gone) and enters the first body block. Body blocks keep their own
ids (`blockOf` finds them through `hostOf`), so each is an `enter`: Pause after this block, the budget, the turns limit,
retries and a restart's `enter(…, true, true)` (the item it was on, its variables saved in `r.vars`) work as anywhere.
`leave` hands a body block's exit to `eachStep`: the next body block, else the item's outputs (`steps.<id>.items[n].<name>`
for their `out:` names, `.output` the last one's answer or output, `.json*` the last schema's: `jsonOf`), `steps.<id>.count` and `.failed`, then the next item;
a bad exit (its tries over) leaves `fail` there unless `continue: yes`; the last item `ok`. The item is outside text:
`outsideVar` names `<as>` and `<as>.*` of a for-each block in scope, and its `steps.<id>.items[n].*` (a template's
name takes `[n]`), so `dataFill` fences it for an agent or a model, and
`shellFill` makes it an env reference for a command, as other outside values. Simulate takes it as one block (`simWhat`:
the count and the first item, the body's prompts for it). Run from here: the block itself (a body block isn't one of the
file's blocks: refused). The canvas draws it as a frame (`wf-each`) with `{{<as>}}` in its head and the body in order; the
inspector edits its items, name, max, Go on past a failing item and the body.
Call blocks (`call`, the file's `workflow: <id or name>` and `with task: …`/`with NAME: …` lines): the workflow it names
in the caller's own folder (yours run yours, a project's its project's: `callFinder`, shared `filesFinder` by id, else
by `# name`, each parsed and checked alone). `check(wf, calls)` follows them (`item()`'s, the editor's from the page's
list, `laki flow check`'s from the file's folder): one missing, a loop, deeper than `CALL_DEPTH` (3), a task or an input
it needs and isn't given, a trusted one calling one that isn't (a repo's, new or changed), what's wrong with it. As a run
starts (`flowStart`, `simStart`), `inlined` copies each called workflow's blocks into `r.inner` as `<call>/<id>` (nested:
`<call>/<call>/<id>`), ways, sessions and children renamed, an agent with no mode taking its head's; `r.calls[<call>]`
keeps its name, variables and inputs. `blockOf` finds them, so pause, resume, Try again and a stop work inside as anywhere;
`flowStart`'s model checks, bypass and `fromEvent`'s agent refusals see them (`everyBlock`). `callIn` (each visit) clears
the call's earlier visits, variables and children's, fills `with:` from the caller's variables (`dataFill`: outside text
fenced), keeps the task and values in `r.calls`, says it and enters its start. Inside, `varsOf` is the call's (`scopeOf`
of `cur`): its own variables, task and inputs, `steps.<id>.*` its own blocks' (kept as `steps.<call>/<id>.*`); `dataFill`'s
outside blocks and `before` too; `say` indents by depth. A called `end`, or a way of it that leads nowhere, is `back`: its
blocks' `out:` names as `steps.<call>.<name>`, its last JSON as `.json*`, the end's words as `steps.<call>.output`, then the call leaves `ok`
(success) or `fail`. Simulate goes into a call (it isn't a simulated block): `answers` take `<call>/<id>`. The run page
lights the call block while it's inside (`top`), names called blocks by `blockIn`; the canvas's call node links to the
workflow (`CallLink`, the inspector's Open). ponytail: no ask or nested parallel inside a parallel yet; a parallel's agent is
always a tab of its own (no `session:`); a call's
workflow is read as the run starts, so editing it moves no run.
A run's time (`r.spans`, shared `Span`, `SPANS_MAX` 500, saved; `flowView` leaves them out): `enter`'s `spanOpen` starts
one per block entered (a try again, a Try again: a new one, so retries are segments of their own; a restart's resume,
`cut`, goes on in the span it cut), `leave`'s `spanClose` ends it (a called end's in `back`, every open one in `finish`),
with its cost (`costNow` then, less `c0` as it began); `parentOf` (a for-each's `hostOf`, a call's `scopeOf`) and a
parallel's children (each its own span in `parallel`, ended as it ends, with its call's cost) give its block. `touch`'s
`trackWait` splits the waits out as `r.wait` moves: on you (`WAITS_YOU`: an ask, a confirm, a stuck one's, a
simulation's, a model's or an agent's question), on CI (a wait block). Shared `barsOf(run, now)`: a row per block by its
first start, a block's children under it (`depth`), each span a segment from start to end (a running one's: now), its
waits cut out, `from` and `to` fractions of the run's whole time; the totals: all, on you, on CI, the run's cost. The run
page's *Time* tab (Workflows.tsx `RunTime`, a tick a second while it runs): a `<button>` row each (its words in
`aria-label`), the waits in `--waiting`, a segment's `data-tip` its exact times, a click picking its block in Blocks.
Pause after this block (`flowHold` `on: true`, the run page's button, `laki flow pause <run>`): `r.hold` (saved at
once) and nothing else; the block it's on goes on. The next `enter` (a next block, a retry's `again`, Try again, Give it
more) or `leave` with nowhere to go `park`s instead: `sample` first, then `status: 'paused'`, `wait` `{ kind: 'hold' }`
with `cur` the block not entered yet (no visit, nothing of it ran; `again`: a retry's), or `{ kind: 'hold', end }`
before the run's end (finish's words: no `tidy` archive yet). `leave` drops any event while parked. Resume (`on:
false`) clears the wait and sets `clock` before it `enter`s (or `finish`es done), so a second Resume finds no hold; on
a run still pausing it only takes `hold` back. `flowResume` (a restart) leaves a parked run waiting and re-enters a
pausing one's cut-short block with `cut` (`enter`'s 4th argument): it finishes first, then parks. A parked run keeps
its slot. Stop stays Stop: its agents stay in their tabs.
Breakpoints (API 265; the canvas's corner dot on a block, in the editor kept per workflow for its next Start, on a live
run `flowBreak { id, block, on }`): `FlowRun.breakpoints` (from `flowStart`'s `breakpoints`, never an agent's start:
`breaksOf`) and `stepMode`. `enter` parks before such a block as Pause after this block does (`wait.brk`: `breakpoint`
or `step`), not on a restart's `cut`; a Resume sets `r.past` to the block it lets in, so its breakpoint (or a slot wait
after it) doesn't park it again, cleared as it's entered. `flowStep` is a Resume that sets `stepMode` (parked again
before the next block it comes to); Resume clears it (the page's Continue). `flowVarSet { id, key, value }` sets one of
a parked run's `vars` (the next block reads it), logged through `say` with the value `redact`ed (and `scrub`bed, as
every line). All three are the user's alone (gates.ts agent no); an agent's Resume was already refused (main.ts
`flowHold`).
A Start's `inputs` (`FlowInput`: `inputsOf` reads the line, `name[?][:kind][=default]`, `inputText` writes it; `kind` as
written, `INPUT_KINDS` checked by `check`, with duplicates, a choice's default and every `{{inputs.x}}` or `of`/label
`inputs.x` not declared): `flowStart` `inputs` through `inputVals` (defaults, a needed one, a number, a choice; a name it
doesn't have refused) into `r.vars['inputs.<name>']` (an optional one not given: ''), `flowVars` lists them; StartRun a
field each (a branch's from `branches`), the CLI's repeated `--set name=value` (`sets`), MCP's `laki_workflow_run`
`inputs`; W10: a workflow's ⋯ › *Share…* (`flowExport`: `ShareSheet`, its changes, *Save file* as a download, *Copy*) and New › *Import…* (`ImportSheet`: pasted or a file, `flowImport`'s summary and inputs, a project and a profile picked (a project's folder filled from it), `flowImportSave`: yours, paused until *Turn on again*); `scheduleSet` refuses a workflow whose `inputVals()` throws (flowHooks.find gives its blocks), and a `runs in: here` one. W9, a wait for a time (`Block.pause`: `wait: for <length> | until <time> | hours work|off`, or `for:`/`until:`/`hours:` lines, which `check`'s `pauseProblem` refuses past one; shared `waitEnd(pause, now, settings.workHours)`: for through when.ts `parseAt('in …')`, until through `parseAt` (a bare HH:MM as `at HH:MM`: the next one), hours from `WORK_HOURS` or yours, `WAIT_DAYS` at most): `pause` computes its end once and sets `status: 'waiting'`, `wait: { kind: 'timer', until }` (state.json: a restart keeps it); it holds no slot (`next` doesn't count it), no budget (`sample` counts running only), no When done (core's `goingNow`), no ask (the renderer's `asksYou`); `timers` (each `flowTick`, the earliest first; one waiting from before a restart only after `RESUME_AFTER`) leaves by pass; `flowWaitEnd` (`continue`, `cancel`: finish stopped; the user's and a phone's, never an agent's) is the run's row's and page's *Continue now* and *Cancel*; the span's wait `timer` with `until` (`barsOf`: hatched, its end); a simulation leaves by pass, said; the Calendar shows one waiting more than a day at its time. Wait blocks: `flowTick` (5 s) reads `prOf` (core's scan; only one asked for after the block was entered, `looked`: the scan before may miss the push its block before made), a failure on a head
already reported waits for a new one; on a fail `waitTick` sets `output` and `head`, then (`logging`: one per run, no
tick meanwhile) core's `ciLogs` (prFix's loop: each failing check's `## name` and link, `failedLog` of the first 3 with
a job, `fenced` and said to be untrusted; the scan's check `url` is its detailsUrl, so no `gh pr checks`) into
`steps.<id>.log` ('' when none was read; a gh failure said in the run's log), and only then the fail way (a run that
moved on meanwhile drops it). An exit with no block: a bad one `stuck` (*Try again* resets the block's count
and the turns), a good one ends the run. `flowAnswer` (`n`, `text`: `{{answer}}`). An ask's deadline (W8: `wait: 2h · remind: 30 · phone: yes`, `else: <label>` its own line, `WHOLE`; shared `askMinutes`, `ASK_WAIT_MAX` a week, `askWait`; `Block.deadline`, `fallback`, `remind`; `check`'s `deadlineProblems`: else needed and one of its options, remind before it, and nothing the else option leads to before another ask is an `OUTWARD` action): `work` gives the wait `until` (absolute: state.json, a restart keeps it), `fallback`, `remindAt`; `flowTick`'s `askTick` reminds once (`reminded`: a log line, `flow` `waiting` broadcast, `flowAsk` with its choices when the block says `phone`), then past `until` takes the else (`{{answer}}` its label) through `leave` with `no answer in 2h: <label>` and no `you`. Waiting is no working time (the budget's `sample`). RunView's banner: `Countdown` (`leftWords`); the index row: *waits for you · 1h 12m left*; the inspector's *No answer within*, *Then take*, *Remind me before*. `flowForget` deletes a run (a live one finishes stopped first) and its row's mark. `flowResume` at start: each live run
not waiting re-enters its block 8 s later; an agent block's is marked `resumed` (the block, its tab's chat id
as Laki started), and `agent()` sends that chat, when its tab is live with the same `resumeId`, `RESUMED` (*Laki
restarted while you were on this step. Finish it, then stop.*: no new turn) instead of its prompt, else (no chat then,
a new one since, its tab gone) the whole prompt; either way the mark goes and the log says which; with workflows off it waits for `flowTick`
to see them on, and only runs started before the daemon (`boot`) come back. Agents (MCP's `laki_workflow_write`, `by:
'agent'`) mark what they write in `state.flowsByAgent` until the user saves it (Laki AI's, `by: 'ai'` from aiRpc: not
when it changed only the settings of one that runs, `settingsOnly` in shared/workflow.ts: both parsed, keys sorted, equal
but for the name and line under it, budget, turns, at once, when done, group and each block's place, name, timeout,
retries, model, effort, ask's wait and reminder, each's max and Start's inputs; one you saved, or a project's trusted as
it was: trusted again as changed; an agent tab's `caller` is `'agent'` whatever it says); `flowStart` refuses those unless
`editor` (StartRun's, the app's; never with `by: 'agent'`): schedules, events, Run again, Run from here, the CLI and MCP
can't; `flowRm` keeps the mark in `trash.json` (`byAgent`), `flowRestore` puts it back. A project's (`.laki/workflows`,
the repo's) is trusted by its text's sha256 (`state.flowTrust`, by `agentKey`; the text itself, 0600, in
`<data>/flow-trust/<sha256 of the key>.md`, `dir.ts` `flowTrustFile`, in `BACKUP_KEEP` and `DATA_SECRETS`, dropped with
the trust as the workflow is deleted or its project removed: `flowTrustDrop`), set by `flowSave` (not `by: 'agent'`,
main.ts maps an agent's tab to it) and `flowTrust` (`text`: the file as the sheet showed it, else refused; never from `agentCaller`, gates.ts' `CALLER`);
`item`'s `untrusted` otherwise (`changed`: trusted once, another text now): `flowStart` refuses it for `by: 'agent'`, an `event` and a `schedule ` trigger, `eventHooks.flows`
says so in `refused` (reading a project's file again at each event, not the 10 s list); the editor's banner (the `on:`
event it starts on, or that it changed; *Allow…*: the trust sheet, below), the index's *not allowed* / *changed* tag,
StartRun's note. The trust sheet (Workflows.tsx' `trust`): `flowTrustDiff { source, id, project }` gives `was` (the
kept text, only when its hash is still the trusted one; none for one never allowed, or allowed before 218) and `now`;
`trustLines` (shared/workflow.ts, `lineDiff`) marks each changed line in a `run:` or an agent block's `>` prompt or `schema:`
(a parallel's and a for-each's blocks' too) `risky` (the warn color) and counts the command blocks and agents' prompts that changed for the header (*1 command
changed*; no was: *First time: read it all*), drawn by Diff.tsx' `DiffRows`, no model asked; *Allow this workflow* is
`flowTrust` as before (an older daemon: the plain dialog). `flowTrustDiff` is the user's (AGENT_NO: an agent would
shape its change to it), remote access's at the answer level. StartRun's note. `refused(wf, on)` (only at the listener's `untrusted` refusal, with the event's name, and `flowStart`'s
for a `schedule ` trigger, `'schedule'`; never for other reasons, an agent's `flowStart` or a try) counts the skip in
`skipped` (in memory, by `agentKey`; `item` gives an untrusted one's as `WorkflowItem.skipped`, the index's *n events
skipped*; `flowStart` drops it from `r.flow`) and, once per file version (`told`: its `textHash`), broadcasts `flow`
`kind: 'refused'` (`name`, `wf` `{id, source, project}`, `on`, `changed`; no `id`: not a run) and bumps `flowFiles.at`;
`trust()` clears both. App's flow handler: a notification and a toast (*Look…*: the dialog's `wf`, `WorkflowsPage`'s
`at.wf`, its editor; never an Allow there).
Stats (`state.flowStats`, by `agentKey`; `FlowStats` in shared/workflow.ts): `finish`'s `tally` (not a dry run's; a
refusal isn't a run) counts `total`, keeps the last `STATS_RECENT` 50 (`at`, `status`, `ms`, `cost`: `r.cost`, what the
run's AI calls, decisions and agents' turns cost, `Got.cost` from `llmSend`/`decideSend` added up in `sent()`, each
turn's through `counted`) and `fails` in a row (done starts over, stopped leaves it); the `PAUSE_AFTER`th (5) failed one in a row whose
trigger is `event ` or `schedule ` (not `try `) sets `paused` (`why`; `auto`, `name`, `run`: the view's `pausedFlows`,
shared `pausedFlows`, Needs you's card with *View last run* and *Turn back on*), broadcasts `flow` `kind: 'paused'` (`wf`, `text`;
App: a notification, a toast with *Turn on again*), `flowPhone`s and bumps `flowFiles.at`. Paused: the listener refuses
its events (after hops), `flowStart` an `event `/`schedule ` trigger (the schedule's failed run says so); Run, the CLI
and MCP start it. `flowPause` (`on`: clears `paused` and `fails`; refused from an agent, `CALLER`; the CLI's `laki flow
on`), `flowRm` drops its stats. `item`'s `stats` is `statsView` (runs, `ok` of the last 30 days' ended, `ms` a done
run's median, `cost` a run's average when any spent, `fails`, `paused`, `past`: `pastRuns`, the last `PAST_RUNS` 10
ended runs' median and most of `ms` and of `cost`, a run with `unknown` (`r.uncounted`: an agent it couldn't price) left
out of cost and counted; dropped from `r.flow`): the index's chips
(`StatChips`, refreshed as a run ends) and red *Paused*, its ⋯ and the settings' *Turn on again*, `laki flow ls`, MCP's
`laki_workflows`. `PastLine` (the Run dialog, under the editor's chips) says it in a line; a budget under the
median (`budgetFix`: twice it, rounded up to 5 minutes, 10 cents or a dollar past $10) adds a warning and *Set it to…*:
the editor's draft, or from Run that run's field and the file (`flowSave` with `toFile`, a settings-only change: it
keeps running; one an agent wrote, not allowed or with lines Laki can't read: that run only); the index row's
*budget low* tag. `test/flow-past.test.ts`, `test/workflow.test.ts`' stats.
