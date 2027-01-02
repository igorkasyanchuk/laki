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

A356: a shell's tab (or a script's, a dev server's) in `tabs` is its command: `BotJoin.also`'s `cmd:<tab>` (`joinShell.ts` `cmdPart`,
wired in main.ts). `cmdEnded` hears it end from `scriptEnd.ts` (`endHooks`): the tab's name, the exit code its OSC 133 marks said (none:
unknown) and how long it ran, never its output. An exit code but 0 goes at once, as a failure. What nothing told (a full-screen program's end, a
Laki restart) `joinTick` finds: idle in two looks 5 s apart. Nothing running as it's asked: said at once (`met`), after a fresh look at the shells
(`cmdFresh`). `when: release run` (`botWhen.ts` kind `run`): a release from Laki (`runLook.ts` reads its `run.json`, every tick, only
while a bot waits; its own projects' checkout only): one line at each stage, at each question to you, and at the end, then it's gone. The last
one told is `BotWakeAt.seen`, so a restart repeats none.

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

A346: a check-in's time come (`botsTick`) is one look more (`whenLast`, past the round's count; none while gh rests), then so, *Not yet* with the look's time, or that Laki couldn't look and the last fact it saw; looks that can't for an hour (`seen.blind`, `LAKI_BOT_BLIND_MS`) are told once (`blindTold`), again after one that could; Tasks says *can't look since* with why (masked).

A184 (`askAuto.ts`): `laki_ask`'s `default` and `by` (a bot's plain question alone) are kept as `AiAsk.auto { n, at }` in the chat's
file. `autoTick` (botsTick, a minute) at its time marks the option picked and tells the bot by `botReport`, so the turn is Laki's:
`t.own` stays false, and merge, ship and archive of what it didn't start ask as on its own turn. Off, paused, quiet or past its
spend: `auto.held` says why, and it goes once none holds it. An answer, typed words, a newer question or `botAskWait` drop it.
A347: that time gone by in a nap (flowSleep.ts) or before this daemon started: `at` moves ten minutes on (`LAKI_ASK_GRACE_MS`), and again while those pass unseen too (a Mac that wakes for a minute at night; `slept`: `mac`, `laki`; the card says which); what holds it (off, paused, quiet, spend) comes first.
M55: away from the Mac too (`autoPhone`, shared/askAuto.ts): a push has the line (`Push.by`) and Wait for me as its last option (`Push.wait`;
phone.ts `takeTap`: `botAskHooks.wait`), a question in Telegram (`askOut`, `asksUp`) or Slack (`askCard`) the same, its tap `botAskWait`
through their gate (`telegram: 'answer'`). Each keeps its message in step: `prune` (`byNow`, `tgAsksLook`) as the view changes, Slack's
`asksGone` every 2 s. Webhooks can't be edited: ntfy's third button is Wait for me when there are more than 3.

A340 (`test/bot-peers.test.ts`): `laki_bot_message` with wait: `botWork.ts` `waiting` holds each turn that waits (its chat, the bot it waits for), gone as
its answer, its 10 minutes or its Stop ends it. One whose answerer waits, through any others, for this chat (`waitsOnMe`; a bot that's no router has one turn at once, so any chat of its counts) isn't waited
for: the message is sent all the same, the tool says so at once, and its Activity line too. In memory alone: no turn waits over a restart.

## Its own card taken back (A357)

One open question a chat (`oneQuestion`). A card that waits (an archive's, asked in a turn of its own) no longer holds up the next: `laki_ask` with `replace: true` puts
this question in its place, `withdraw: true` takes it back alone, then `laki_ship`, `laki_pr_merge` or `laki_archive` puts up its own (`askOver.ts` `swapAsk`).
The old one keeps its text in the chat with `AiAsk.over` and a `picked` that says it, so `aiAnswer` refuses its id everywhere (the window, Telegram, Slack). Never a tool's
permission, a card in the Inbox, one Laki put up itself (follow on, a queued task, a cap's raise, a batch held), or one answered. A scheduled run (W114)
or another bot that waits on a card replaced in a later turn waits for the new one's answer (`botPicked`). A new question that can't be asked leaves the old one as it was.

A342 (`taskDue.ts`): `BotTask.due` (`parseAt`; '' clears), `dueSet` when it was set, `dueTold` once its bot heard (`dueTick` in `botsTick`: a day before, 2 hours when set inside the day, half the way inside two
hours; `botReport` refused as it's off: told late at the next tick that takes it). Overdue is worked out (`overdue`), never kept, and joins A196's row (`stuckOf`, `BotStuck.due`, `stuckSays`). `byTask` is every list's order.

## What the digest says a bot spent (A368)

`botsDigest` (U12, bots-more.md) and the daily message (M52) add `botsSpentSince` (the call log) and meters.ts `botsWsSpentSince`, the usage ledger's rows of
the chats marked with that bot. The ledger keeps days (`dayOf`'s keys have no zeros: compared by time), so the day `since` falls in counts whole and the row has `guess`
(*~$18.64*), as for a model with no price. Money alone makes no row.

## What a bot owes the one that asked, once it heard (R383)

`Bot.owes` (A109, bots.md) ends as the asker gets the result, whichever way it comes: `owedHeard` is called where a bot's words
reach another (`answerSaid`, `botMessage`'s message and waited answer, `owedSay`, `botDoneUp`). A *Done:* on any line drops the
debts it's about, unless `doneFacts` says something against that workspace; then, or with a line that says it merged, they're marked
`heard`; other words ("Started") change nothing. About: the turn's
workspaces, one named (its name, its PR's number), one archived since, or the only one owed. `owesTick` says nothing of an archived
workspace whose PR merged and that was heard of, says *is merged and its workspace archived* of one that wasn't, and waits while a turn
of the bot runs: the archive may be that turn's last step.
