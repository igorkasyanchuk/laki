# Bots: waiting on several at once, results by schema

## One wake for several tabs (A42)

`laki_bot_wake` with `tabs` (8 at most, agents' tabs in the bot's projects) and `by` (a day at most, the default): `joinSet` puts a
`BotJoin` on `Bot.joins` (5 at most; state.json), and follows each tab it follows no other way. bots.ts `event` gives each event its
`calm` (a turn that ended as it should, a Done check passed, a PR opened, passed, reviewed or merged): one of a join's tab (a PR's: its
workspace) is kept with `hold`, in events.json as any, its `to` the chat the join was asked in. `joinEnd` counts the tab (`done`,
or `lost`: an error, a close, a stop: those, an ask and a limit go at once). W60: not while the bot's own message still
waits in that tab's queue (`toCome`): the turn before it (yours) is told as ever, the join goes on to that message's turn. The last tab, `by` (`joinTick`, botsTick's) or *Wake now*
(`botShowNow { id, join }`): `joinOver` lets them go under one line of Laki's, so the bot takes one turn for them all.
`joinHear` hears an end nothing told (first in `botsCatchUp`, a restart's; in `joinTick`, a tab a minute idle: the bot was Off, or
a quiet screen ended its turn with no hook); its own close of a tab (`joinLeave`) and `cancel` drop it quietly.
The strip over its box is Bots.tsx `BotJoins`.

A85: a batch step's `perm` (auto, acceptEdits, plan) is taken only within the permission ceiling; none: its bot's `perm` (the window's), else a codex's default; under a lowered ceiling, lowered at its start.

A116: `tabs` takes `bot:<name>` (one with a message of its unanswered, or work it owes it: `asksOf`), `batch:<id>` and `run:<id>`
of its own too, kept in `BotJoin.also` (`joinPart`; `joinHooks`: batchPart, runPart, wired in main.ts). Their reports come through
`botReport`'s `of`: a clean end, or an answer whose work goes on, is held; a failure goes at once. `joinAlso` (joinTick) ends
one nobody told of; a batch held for the user is told as it's held (`joinLook`). Let go, they take the longest chain's `hops`: one wake.

## A worker's result as JSON (A118)

`schema` on `laki_new_workspace`, `laki_new_tab` and `laki_send`, a bot's only (`botTyped.ts`; main.ts calls `typedAsk` before anything
starts, `typedOn` after). The ask is in the prompt, so every agent gets it; the schema stays on the tab (`Tab.wants`, never in the
view) with the wait its message made. At that turn's clean end, after its Done check, `typedEnd`: a match is in the event whole, through
`redact` and the fence, up to 8 KB, else a file in the workspace's storage (`data/result-….json`); no match: asked once more in the same
tab, the event held; then told with what didn't. A failed turn, a stop, a close and your own message to that tab drop it.

## A proposed batch, corrected (W73)

`botBatchStep` takes `prompt` (`edited`), `out` and `alone` beside a step's profile, model and effort, only while it's proposed: never its
reduce or its last map step out. `botBatchStart` refuses a step that goes on from one left out (`lacks`), unless it's `alone`: that one
leaves its `after`. A step out is `skipped`, in no limit's count; the reduce's prompt names what has no result. The open card follows
(`planText`, `aiCardEdit`: Run 5 of 6 steps); a newer plan says the edits are gone (`BotBatch.edited`).

A scheduled run whose bot asks you (W114, `test/schedule-bot.test.ts`): `botEnded` gets the turn's `asks`, so the run is `waiting` (its question's first line in `said`, nothing told: the question's own
notification is; the time limit looks at `running` ones alone; `afterEnded` skips a wait). `runPicks` keeps a `picking` ask with `run` and `picks` in the bot's asks.json (`pickKept`, as `pickWait`'s; `asksBack` takes it
up after a restart) and waits on `botPicked`: its answer ends the run as any (`askHooks.ended`), its question gone (`gone`: a fresh chat, the bot deleted) stops it, *never answered*, no failure of the task's.
The row's *Answer* opens the bot's chat. ponytail: `cost` is the asking turn's alone.
