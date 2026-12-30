### Workflows: parallel, for-each and call blocks

Parallel blocks (`parallel: all|any`, `children`: `PAR_MIN`-`PAR_MAX` of `PAR_KINDS`, run, llm, webhook, agent and bot, written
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
An agent block's `consult: yes` (W35, top level or in either group): `consultSend`, one `tabConsult` (consult.ts:
read only, no tab, no turn of the run's, kept in Consultations) under the block's signal, `answer`, `json`, `out:` as a
turn's and its cost the run's; `check` refuses beside it what is a tab's (perm, fast, subagents, session, use) and an
agent not in `CONSULT_AGENTS`.
For-each blocks (`each: <items>`, `as:` (unset: item), `max: N` (`limit`: `EACH_MAX` 10 unset, `EACH_CAP` 50 at most;
`max: N → id` stays the visits' limit), `continue: yes` (`goOn`), its body as `children`, indented as a parallel's, run
in order): `check` refuses no items, a max past 50, an `as:` that's taken (`EACH_TAKEN`), no body or more than
`EACH_BODY`, a kind not in `EACH_KINDS` (agent, llm, bot, run, webhook, action, save, extension, call: never another each), a way
out of a body block's own, and an outward action in it (`OUTWARD`) without `confirm: each` (`confirmEach`; never with `ask
first: no`) or in a workflow that isn't trusted (`calls.untrusted`). A call in it (W20) runs its workflow per item: `down`
follows it as any call (a loop, `CALL_DEPTH`) and, however deep, refuses a for-each in it and an outward action without
`confirm: each` on the call; its blocks are inlined once (`inlined`), `callIn` enters them anew for each item; they see the item
through `with:` alone (`varsOf`), and its `json` and `out:` names come back as that item's. The engine: `eachIn` fills the items (`fill`; shared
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

**A webhook's idempotency-key** (W50, `orderKey`): sha256 of the run, the block, its entries (`r.nth`: never reset, as `visits` is by a
call or *Give it more*; a parallel child's: its block's) and the for-each's item, 32 hex, on all but GET; `hookSend` sets it once for its
tries, a block's own header wins. `flowResume` says when a restart sends one again. The inspector's Test sends none.
`test/workflow-blocks.test.ts`.

A command a restart cut (W115, `daemon/flowCmd.ts`, `test/workflow-blocks.test.ts`): each command under way has its mark on the run, `cmds[<block>]` (when, the line, pid and `ps` start time, its host), set as it's spawned (`command`,
`cmdSend`: a parallel's), gone as it closes or is stopped (`cmdOver`, in `kill0`); `flowStopAll` leaves them, with how long each ran and its last output line (`cmdsKeep`). `flowResume` asks `cutLook` before it enters
the block again: a marked command whose block has neither `retry:` nor `after a restart: again`, or whose process is alive still (a crash; `cmdAlive`: the pid with the same start time), makes the run `stuck` with `cut`, its
ids: *Run it again* (alive: *End it and run again*), *It’s done, go on*, *Stop the run* (`cutAnswer`; in a parallel, done goes to `par` and the others go on, its agents in the chats they had: `resumed`, kept while it asks). The rest run again, said in the log. An SSH host's group is there: the
question says it may still run. ponytail: a crash within `SAVE_MS` of a command's start leaves no mark.

W120: `FlowRun.subject` (shared/flowSubject.ts): the PR (or merge request) or issue a run is about: `flowStart`'s `subject` (an address;
Run again and Run from here give the old run's), else its `pr.*` or `issue.*` event's, else its workspace's PR, its `prUrl`, its issue
(the workspace it runs in, or the event's), read from the address alone (`subjectOf`), its title cut to 200 characters. In the view with
the run: WorkflowRuns.tsx' tag and filter (`subjectMatch`), the Issue tab's line (PanelApis.tsx `runsFor`: `sameSubject`).
