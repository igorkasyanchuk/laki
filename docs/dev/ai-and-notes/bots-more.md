### Bots, later additions (Labs)

The first part: [bots.md](bots.md).

**What it hasn't read** (R57, bots.ts `Ev`, `pending`): `<bot>/events.json` (0600, the words masked as in its chat), written before a wake and
emptied of an event once a turn read it (`evDone`). A wake that failed (no model, the network) leaves nothing in the chat and tries again
after 1, 5 and 15 minutes (`RETRY`, `LAKI_BOT_RETRY_MS`), then says so. R75: its events then go, the waits they ended are armed
again, and one line stays (`evLost`: how many didn't reach it); it goes on the next wake of any bot that works (`lostNow`) or
after 30 minutes (`LOST_MS`), with where its workspaces stand then (`botsCatchUp`). Past its day's spend it waits for the next day
(`botsNewDay`). A usage limit or an error Laki sends *continue* for is told as still working, its end once it's real.

**Behind a question** (R58): only cards that wait on your answer hold its events (types.ts `askHolds`: not a to-do's, a
memory's, a tab's or an archive's), and only in that chat. `BotView.waits { n, titles }` draws *N updates waiting: … ·
Show now* over the composer; `botShowNow { id }` (GATES: the user's) lets one wake through, the question left open.

R11, Fresh chat (`Bot.rotate`: `at` HH:MM daily, `turns`, `context` %, `summarize`; bots.ts `rotateOf` checks each): `botWork.ts`
`botRotate` weighs it with each tick (`botsTick`) and as each of its turns ends (ai.ts' finally), only while the chat is free
(`aiChatNow`: not busy, nothing queued, no open ask, a user message in it); context is its last ask's input tokens
(`Thread.lastIn`, cached too) of its model's window (`ctxOf`: the model that answered, `Thread.lastModel`; ctxWindow.ts). `summarize`: one `aiOnce` on its backend (its cost: `botSpend`, `onCall`,
now also for OpenRouter's) of at most 200 words, kept by `botRemember` as one learned line (1,600 characters). Then
`aiRotate` writes the chat to `<bot>/chats/<ISO>.json` (0600) and starts a fresh one with its line *A fresh chat (why).
Open tasks: n.*; `rotatedAt` on the bot. Previous chats: `botChats { id, name? }` (the list, or one), `botChatRm`
(GATES: the user's; a name matches `CHATS_RE`, never a path).

R13: a bot's own done (`botTasks` op `done`, or `set` to `done`) waits while the task's work isn't over (`notDone`: an
agent of its `ws` at work or asking, their PR `OPEN` as the daemon last read it, a check-in whose note names the task's
id or text); `force` with a `why` of 20 characters marks it anyway, kept in its Activity (`kind: 'task'`). The Tasks
tab's tick (`botSet tasks`) is never held.

R14: Workspaces at once (`Bot.wip`, 1 to 10, `BOT_WIP` 3 when unset; Settings › Limits): `botScope` refuses a bot's
`wsNew` (one more) or `wsFan` (one per preset) once its own workspaces (`fromBot`, not archived) with an agent at work
or asking (`botWorking`) would pass it: "n of max are working", never queued (a check-in waits for one). The user's own
workspaces never count. `botsView`'s `working` is the Work tab's "n of max working".

R15: Pause all (`botsPause` in botWork.ts, `settings.botsPaused`; `settingsSet` keeps the value it has, so a settings
page's old copy never changes it): `botsWake` holds everything (its workspaces' events, check-ins, reports, `botRun`'s
asks), `botsView`'s `held` counts them (the banner); `botHooks.may` (main.ts) skips a scheduled task's ask with "bots are
paused", `botMessage` refuses another bot's, Telegram's `aiNo` says so; `botsTick` weighs no Fresh chat. Your own
messages (`aiAsk` in its chat) go. Resume (`botsResume`): the held workspace events drop (stale; not what an agent told it itself, `Ev.said`), `botsCatchUp` queues
where each followed workspace stands, then `botsWake` sends each bot one message with the rest (check-ins, reports).

U9: the Board (Bots.tsx `BotsBoard`, its dialog's `board`, a place for back and forward as each bot is; `laki.botsBoard`, `laki.botLast` kept: appCtx.ts `botsAt` and text.ts
`botsPlace` say which one `{ bots: '' }` is): text.ts
`boardColumn` sorts the view's bots (asks, failed or over: Needs you; working; the rest Waiting; off folded). `botsView`
gives each card what it needs, so the renderer works out no schedules: `ask` (the newest open question since your last
message: `openAsk`, its id, text and first four options; a click is `aiAnswer` as the chat's card), `next` (`nextOf`: a
task it marked waiting, else its soonest check-in or its routine's next run, whichever first), `spend` and `capAt`
(cap.ts `botSpent`, `botCapToday`).
U163: a card's chips (`BotChips`): the workspaces it works in, three at most, each with its PR, then the view's `refs`
(botLive.ts `botRefs` on its last answer, read once a message: links, PRs, issues, its own artifacts by name; fenced code
and secret-looking text left out). Its × closes the card in this window only (botCards.ts, `laki.botsBoardClosed`: the
answer and question it had), so a new one brings it back; *Show closed* has the rest.

U7: a page with a composer at the window's foot (a bot's chat, Laki AI) sets `--toast-bottom` on the root while it's
drawn (ui.tsx `useToastLift`: its top's distance from the foot and `--sp-6`, as it grows or the window resizes), so a
toast never covers Send; gone with the page (the phone bar's offset still wins when it's higher).

U14: BotChat's `@` (PromptInput's `complete.mentions`): text.ts `botMentionsOf` (other bots, projects, workspaces, by
exact id; `off` past its Projects), chips over the box (`mentionsIn`), and `withBotMentions` adds a `Mentioned:` block
as it's sent (each one's kind, name, id, a workspace's branch and project); botSystem says to use those exact ids.
U21: a mention's `token` is a handle (`mentionSlug`: its name's letters and digits in any script, lowercase, joined by
`-`; taken: its id when that reads as words, else name and the id's first 4), `id` the exact one; `mentionsIn` takes a
handle, an id or a name typed as one (`slugOf`), case aside. `triggerAt(v, caret, ms)` keeps an `@` open past a space
while its words match a name (the tail after the line's last `@`, 60 characters at most, no regex backtracking);
`completions`' mention rows (`mentionRows`): grouped Bots, Projects, Workspaces (`group`, a `.pi-group` head), names
starting with the words first, 4 a kind before the rest fill 12, `off` as a `.pi-off` pill. Laki AI's box takes the same
list (PromptInput.tsx `aiCompleteOf`) and Ai.tsx sends `withBotMentions`. Tested in `test/bots.test.ts` (U21).
U10: BotChat docks its open questions over the composer (`asking`: `askOpen` and `openAsks`, newest first, a pager past
one): the first line, its options (`pick`, as the card's; a vault ask's none, Open only) and Open, which scrolls to the
card (Ai.tsx Message's `data-ask`). Hidden while the bot works; gone as each is answered.

U12: While you were away. ui.tsx keeps `laki.awayFrom` as the window loses focus or hides (kept across a quit) and, back
after 4 hours or more, `laki.digestSince`; the Bots page asks `botsDigest({ since })` (botWork.ts; typed, read only,
gates' `botsDigest`) and draws its card only when a bot did something (Dismiss clears `laki.digestSince`; ⌘K's What
did my bots do: `laki.digestAsk`, the last 24 hours, said even when empty). No model: botActs.ts `actsSince` (merged,
shipped, archived, the rest), the chat's `Done:` lines and error turns since (`botMsgs`), ai.ts `botsSpentSince` (the
call log's dollars, a plan's none), and `botsView`'s Needs you count.

Sign-in in the sandbox (claudeSignIn.ts): at Ask me and Full a bot's CLI runs under sandbox-exec (botBox), whose profile
denies `~/Library/Keychains` (wrap.ts SECRET_HOME), so `security` there finds no default keychain. Claude Code keeps its
sign-in in the login Keychain: in the sandbox it read its stale fallback file instead (`~/.claude/.credentials.json`:
"OAuth token revoked"), and saving a refreshed one opened macOS's "Keychain Not Found". Opening the Keychain to the
sandbox would let its shell read every item `security` made (gh's token…), so the bot signs in with a token of its own:
`claude setup-token`'s, pasted in its chat's card, Runs with or Permissions (BotTabs.tsx `BotSignIn`, `botToken`), kept
per claude account as Laki AI's key is (keychain.ts keyWriteSafe), given only in the env as `CLAUDE_CODE_OAUTH_TOKEN` (it outranks /login's;
never argv, a log or the view). Its env's own way (`CLAUDE_AUTH_ENV`: an API key, a gateway, a cloud) needs none. None:
`cli` refuses before it starts (`BOX_SIGN_IN`), the view's `claudeToken: 'needed'` shows the card, and `fallbackWhy`
skips such a claude. One saved but still wrapped (a Developer ID build, no window yet to unwrap it) counts as set and says
to open Laki (`BOX_LOCKED`). At Ask me its commands don't get the token (`CLAUDE_CODE_SUBPROCESS_ENV_SCRUB`). S19: claude itself never gets it either: `claudeProxy.ts` gives the turn a sentinel as `CLAUDE_CODE_OAUTH_TOKEN` and its 127.0.0.1 proxy as `ANTHROPIC_BASE_URL`, which swaps the token in for api.anthropic.com only and forgets the sentinel as claude ends; at Full (no scrub: it would force claude's default mode) its commands see only that sentinel. A base URL of the user's own: the token as before. `signInHelp` says claude's own sign-in errors with what to do
by how it signed in (`signInWay`: its token, a new one; its env's key, check it; else /login).
The New bot form picks Runs with (`BackendPick`: ready or why not) and Laki only or Ask me before it's made.

F9, side threads (`Bot.threads`, `BotThread`; bots.ts `botThread`: new, rename, close, open; the window's only, GATES):
a thread is a chat of its own, `bot:<id>:t<n>` (`BOT_CHAT`, `botThreadOf`), its file `<bot>/threads/t<n>.json`
(`botChatFile(id, thread)`), loaded and saved by ai.ts like the main one (`botOf` knows it only while it's in
`b.threads`); `botAsk`'s `thread` picks it (`botAskChat`: an open one, else refused). Its first message carries the main
chat's message it was started from (`quote`, fenced, the model's only: ai.ts `said`). `n` and `at` follow each save
(`botThreadSaid`, the chip's count without tool lines). 5 open (`THREADS_OPEN`); 30 kept with the closed ones, the oldest
closed one's file gone past that; one quiet for 7 days closes as `botsView` is made (`threadsTidy`). One chat of a bot at
work at once: `aiWake.active(id)` is the busy one, `botNow(id)` is it (else the main chat) for its tools' cards, asks,
Activity lines and `botOfCall`'s turn check; a message to another of its chats meanwhile waits in that chat's
queue (A15: the box sends `queue`; `Queued.at`), and as a turn of the bot's ends with none of its own waiting, aiAsk's
finally drains the bot's other chat whose oldest is oldest (drain puts it back while the bot works elsewhere); one sent
without `queue` (`laki bot ask`) is refused as before. `botMade` stores the thread a workspace was started from (`fromBot.thread`); `wokenChat` sends
a wake-up there while it's open, when every event in it is that thread's (a mix: the main chat, whole). `botsWake` and
scheduled asks wait while any of its chats works. `botRm` forgets each thread's chat; its folder (threads too) goes to
the Trash. Fresh chat (R11) is the main chat's only.

F10, its memory's trail (`Memory.from`, `MemoryFrom`, `Memory.was`, `Bot.memoryTrash`): `botRemember` takes the source
of the turn it's in (`aiWake.memo`: ai.ts' `Thread.memo`, set as aiAsk starts: its `memo` param, else the chat: `label`
whose, `ref` a thread): a workspace's wake-up (botsWake: the first workspace among its events, id and name), a routine
(schedule.ts askBot: its id and name). An edit keeps the text before (`memoryOf`'s `was`). A line gone from the list
`botSet` gets, or pushed out past MEMORY_MAX, goes to `memoryTrash` with where it was (`memoryGone`, the newest 200); `botMemoryRestore` (the
window's, GATES) puts it back there (refused past MEMORY_MAX of its kind); `botsTick` drops one past MEMORY_TRASH_DAYS.
The Memory tab (Project.tsx MemoryList with `restore`): find, All | Yours | Learned, the source as a link (a workspace,
a routine: its Tasks tab), `was:` in the time's tip, a delete at once with Undo (8 s) and *Deleted* with Restore.

F11, a task's priority and Give to… (`BotTask.pri`, `from`; `taskOrder`): `botTasks` takes `pri` (high, normal, low)
on add and set and lists high first; the Tasks tab's flag sets it through `botSet` (`tasksOf` keeps it). `taskGive`
(botWork.ts): another bot gets the text, priority and workspaces, `from` the giver's name, and one Laki line
(`botReport`); refused while it waits on an open task (`giveHeld`, W43), past the giver's `talk.to`, the taker's `talk.closed` or its BOT_TASKS; a bot's own give
(`laki_bot_tasks` give) counts as a message (BOT_SENDS, BOT_HOPS, paused; A84: its line carries `hops`, so the turn it wakes goes on from there; events of other hops wait for a turn of their own; the window's give starts at 0). *Give to me* (`botTaskGive`, the window's
only, GATES) is notes.ts `todoListAdd`: a checklist block and its Markdown line at the To-dos' end with a link to the
bot (ponytail: a To-dos page open meanwhile saves over it). Either way it leaves the giver's list and its Activity says so.

F12, helpers and teams (`Bot.under`, `BOT_TEAMS`): `under` is set through `botSet` (Move under ›, Move out: patch
checks one level, a lead with helpers never under another, not under itself); `botRm` clears it on a lead's helpers.
`botTeam` (the window's, GATES) makes a team's lead and the helpers ticked (`names`, `projects`, `cap` split evenly,
floored to cents, `backend` and its `preset`, `level`), all or none (one refused: the ones made go, their folders too). A helper's Done:
(ai.ts, as its turn ends, not a question, nor an answer to its lead's own message: laki_bot_message brings that one
back) goes to its lead through `botDoneUp`: `botRun` with the helper's name as
origin and a hop (`hops` on a Laki line counts now: aiAsk); its lead off, bots paused or past BOT_HOPS, the helper's
chat says so. A112: only once accepted (`doneUp`: `against` finds nothing, the workspaces Laki's own follow-up is about weighed too, `againAbout`; its DONE_ASK answered): from `botTurnEnd`, or from
`botsWake` for a wake-up's turn; one held back (`holdDone`) goes when it's said again and is so. botAsks.ts gives no Done notice for a helper. `botSystem` tells a helper whom it helps and a lead its helpers.

A9, suggestions (`Bot.suggestions`, `dismissedSuggestions`; botWork.ts): `laki_bot_suggest` (`botSuggest`, its own chat's:
main.ts BOT_OWN gives the bot; BOT_ANY and BOT_WHERE: a kept bot's project its own) adds `{ title ≤80, why ≤200, project? }`,
SUGGEST_MAX open, the same title (`sugKey`: case and marks aside) once, one dismissed refused SUGGEST_DAYS ("dismissed on
<date>"). The window's `botSuggestion` (`start`: `botTasks` add, then `botRun` as Laki's line, origin "Laki (the user started your suggestion)":
"Start: <title>" (A15: "Start (in <name>, project <id>): …" when it named a project), never the user's own message, as the words are the bot's; `botMay` first, so an off bot's Start is
refused; `dismiss`; `undo`). botsTick drops dismissals past 30 days. Nothing notifies: botAsks.ts reads only
`last` and `state`. Bots.tsx `BotSuggestions` over the main chat's composer (none in a thread), Dismiss's Undo inline.
`laki_bot_suggest` is left out of ALWAYS_LOAD (its schema past 24 KB).

W9: a bot's workflow runs (`run.fromBot`) wake it at a question and at the end through `botReport`; `laki_workflow_runs`
reads and controls a run (BOT_WHERE: `flowStop`, `flowHold` by the run's project); a workflow's Bot block asks a bot through
`botRun` as `the workflow "<name>"'s request`. Details: [workflows (2 of 2)](../workflows/workflows-broadcast-flow.md).

W8: batches (`daemon/botBatch.ts`, `laki_bot_plan`, its own: BOT_OWN, BOT_WHERE by its project). `validateBatch` (pure):
its map steps `m1…` (read only unless `writeScope`; one whose scope `overlaps` an earlier one's gets that one in `after`),
one reduce `r` (a default one when none). `botPlan` keeps it as `proposed` in `<botDir>/batches.json` (0600; a newer
plan cancels an older proposed one) and puts a card (act `batch`, text its id) in the bot's chat: *Run plan*,
*Run sequentially*, *Cancel* (ai.ts `aiAnswer` hands the pick to `batchPick`, which
goes through the caller's rpc (S85): an answer-only phone can only cancel, *Allow the changes* is the Mac's, and a refused
pick leaves the card open; `shared/batchCard.ts` hides what a window may not pick). `pump`: map steps while it has room
(W58: bots.ts `botStarts`, one rule with `botWip`: `Bot.wip` less its workspaces at work and every batch's running steps, none under Pause all, off or past its spend a day; none at work then: `waits` says why, in its row; looked at again by the sweep and `batchHooks.free`: Resume, botSet, a cap lifted; 1 when sequential; `after` done), each a workspace of the bot's (`wsNew`, `botMade` then `unfollowed`: the
batch tells it once) with its prompt and where its result goes (R30: `$LAKI_STORAGE_FOLDER/batch-<id>-<step>.md`, which a
wrapped tab can write; `wrote` reads it, a plain file only, 1 MB at most, and keeps it in
`<botDir>/batches/<id>/map-<n>.md`, the folder 0700);
`turnEnds` ends a step by its tab (its last answer into its file when it wrote none; a failed turn fails it). W56: with a
Done check to follow (`checkHooks.will`) the step keeps running, `checkingAt` and the answer (`last`) saved, till
`checkEnds` (`onCheckEnd`): passed or skipped ends it (its scope and schema looked at then), failed leaves it to its agent,
over fails it; a restart mid-check runs it again (`checkHooks.again`, once its tab is idle), or ends it when the project has none any more. None left:
a failed one holds it (`aiCardNow`: a card with no turn, *Retry failed*, *Reduce with n*, *Cancel*: `<id>:held`), else
`reducing` is saved, then its reduce starts with a manifest of the done steps' files (copies in its own storage folder,
`batch-<id>/inputs/<step>.md`). Its end: `done` (or `failed`: F55's
*Retry reduce*, `botBatchRetry`, runs it alone again while every done map's file is there) and `botReport`. `batchesWire` (main.ts) loads every bot's on start: a running step whose tab is gone fails, then `pump`
(R99: the lost and the never-begun lists taken from the saved state first, and `pump` held while it recovers (`wiring`),
so a step it would start meanwhile, no tab yet, is never failed as lost and its workspace never stopped); a
`reducing` one waits for its tab. The view: `BotView.batches` (`setBatchesOf`), drawn by BotTabs.tsx `BotBatches` over
the chat's box. RPCs: `botPlan`, `botBatchStart`, `botBatchCancel`, `botBatchRetry` (agents no, remote no).
R76: a step fails when its worker can't go on: stuck.ts `stuckHooks.step` (`stepStuck`: its process ended mid-turn,
or nothing from it for `SILENT_MS`, its turn stopped; `stuckScan` watches a step's tab though no lead or bot follows it),
or past the batch's `maxMinutes` (1 to 1440, unset 60: `overWhy` in the sweep, a wait on the user counts; R83: minutes
of work, `stepActive`: never while it waits at its plan limit, and less that wait, `limitMark`'s `paused`, and the Mac's
sleep, flowSleep.ts' `sleptIn`; W58: a workspace over a spend cap (`capOver`) is paused as well; the batch's line says *n paused (limit)*). `turnStarts`
marks a step `began`; after a restart one running that never began gets its prompt typed again once it's idle (`retype`,
`promptOf`; once: `began` set then).
R31: `botBatchCancel` stops each running step's turn as its Stop does (Esc in its tab: `stopTab`, core's `input`;
one still starting is stopped once `start` has its tab), marks it `stopped` with its `end`, and says how many stopped
and which workspaces stay (a Laki line; the card's *Cancel* says it as its pick's answer); `ended1` hears no end of a
cancelled batch, so a late turn end never starts its reduce.
A89: a running step's question comes to its bot though its workspace is unfollowed (`turnWaits` in `batchesWire`, bots.ts
`botStepAsk`): one event naming the batch, the step, the workspace and the tab, the question and its choices fenced; once
a wait (`Runtime.waitAt`), dropped in `botsWake` when that wait is over before the bot reads it. `laki_answer` takes that
workspace (it's the bot's: `fromBot.id`). One it can't answer, or a bot that's off: not muted (phone.ts `botQuiet`).
A90: a bot's workspaces are muted for you (phone.ts `botQuiet`) only while it can hear them: `hearHooks.hears`, bots.ts
`botHears`: on, bots not paused, no snooze or quiet hours (`restTill`), under its Spend a day. An ask its mute kept from
the phone (`quietAsks`: its words and the wait's start) goes out once when it stops hearing while that wait still stands
(`prune`, with each view); A87: a question (AskUserQuestion) whose menu isn't read in `MENU_MS` (5 s) is one it can't
answer: the same; Do not disturb and your own mute as ever; heard again, muted again, no second push.
A30: a step's `schema` (JSON Schema, an object or its text; `schemaProblems` refuses one that can't be checked): its
prompt asks for that JSON, `typed` checks its file, else its last answer (`schemaCheck`, as a workflow block's: X22), and
sends it what was wrong once (`fixed`); again wrong, it failed with why (*Retry failed* starts it anew). Its reduce finds
the ones that matched in `inputs/results.json` too, `[{ step, data }]`.
R30: `readOnly` is kept as the plan says it (with a `writeScope`, or false with none: refused; a map step with neither is
read only, a reduce isn't); `writeScope` is folders, files or globs with commas (`inScope`). As a step's turn ends
`stepDone` asks git what its worktree changed (uncommitted, untracked, committed since its base; less `was`, what was
there before its agent: its setup's): a file of a read-only step's, or outside the scope, fails the step with the files
said (`outside`) and holds the batch, its reduce's too (`<id>:reduce`: *Run it again*, *Allow the changes*, *Cancel*);
`botBatchRetry` `allow` takes the result as it is. `aiCardDone` closes the card decided from its row.
`test/bot-batch.test.ts`.

A26: Dispatch (`daemon/botRoute.ts`). `Bot.router` (Entry point) and `Bot.routes` (Dispatch rules, `ROUTES_MAX`):
ai.ts `aiAsk`, for a router's main chat and the user's own message only (no origin, sender, laki, nor an answer to
its open question), calls `dispatch` before its turn. `routeSure` (no model): the box's `target` thread, a Mentioned:
workspace (`mentionedWs`) whose `fromBot.thread` is open, or no thread open (here). Else `aiOnce` (`fast`, `json`, the
bot's backend), `ROUTE_MS` at most (the message in the chat before, `AiMsg.routing` (R43): a daemon that starts with one answers it
here, once, `routeResume`; the chat held busy meanwhile: what's sent waits, `drain` one at a time for a
router's main chat), its cost the bot's spend; `routePrompt` fences the threads (their workspaces' states and last
lines), projects and bots it may offer (`mayOffer`) as data; `routeParse` keeps to those ids. Here: the turn as
before, no chip. Else `go`: `AiMsg.route` on the user's line, and (thread, new: `botThread` from it) the text asked in
that thread as the user's own, queued; a bot: an offer only. Not sure: `waitFor`'s card (act `route`, `ids` its rank;
`WAIT_MS` then here; a restart goes on with what's left of it, `routeResume`), `routePick` from `aiAnswer`. Stopped
while the model is asked (`dispatch` gives `stopped`): the line stays in the chat with *stopped*, no turn. `botRouteMove` (the chip's Send elsewhere, the user's): `place`
takes it out of the old thread, then asks it in the new place (here: asked first, `askHere`: the line moves to the end
of the main chat as its ask is taken; refused, it stays where it went, with `AiMsg.unsent`, why, and *Retry*). ai.ts'
`drain` keeps what it takes out of a queue in the chat's file (`going`) until its ask is in the chat. U31:
`withdraw` takes its queued copy back, stops its turn, and marks it and all up to the user's next message there
`AiMsg.withdrawn`: no API model's history has them (`heard`, in ai.ts' `earlier`), a CLI's session is dropped
(`contextReset`; the next ask tells a new one the rest, aiSeen.ts `retold`). Sent there joined with another message it can't be
taken out: `seenByModel`, and Laki's line says it. The workspaces started between it and that next message: their
agents ended (`halt`), followed no more (`botFollow`), and a card in the old thread, act `archive` with them as items
(*Archive them*, *Keep*: `answerMany`, as `laki_remove`'s); `botRouteMove` gives them as `stopped`. ai.ts' `routeInner` is its way into
a chat (read at call time: the two import each other). BotTabs.tsx `RouteChip`. `test/bot-route.test.ts`.

F16: Lanes. A router's (Entry point's) main-chat turn that starts work (bots.ts `botMade`: the turn's chat, `botNow`, is
its main one) makes a lane (`laneFor`): a thread (`newThread`, `BotThread.lane`) titled by the first workspace's project
and name, `from` and `quote` the message that turn answers (`wake.msgs`); the same turn's later workspaces join it
(`turnLane`: by that message's time, in memory). A lane's workspaces are those whose `fromBot.thread` is its id. Each
start is a Laki line in it (`wake.note`: `AiMsg.laki`, no turn). Not in `THREADS_OPEN`; open lanes held to Workspaces at
once (`Bot.wip`): past it, the main chat's as before. `wokenChat` per event: its workspace's open thread, else the main
chat; `botsWake` sends the oldest event's chat with the others of that chat, the rest after its turn. The main chat
hears a lane only as Laki's lines (`AiMsg.lane`, the chip under it opens the lane): its turn's Done: or ask
(`botLaneEnd`, from ai.ts `aiAsk`) and Laki stopping following one of its workspaces (`WAKE_MAX`). `threadsTidy`
closes a lane quiet for `LANE_QUIET` (a day) whose workspaces are archived or gone, or their PRs merged or closed. A
helper under a lead takes no Entry point (botSet, both ways). botSystem's two lines for a router. `test/bot-lanes.test.ts`.
At once: a turn's tool calls carry their chat (tools.ts aiRpc's `botChat`); its laki mcp's key is that chat's
(`botKey(chat)`, gone as its turn ends: `botKeyDrop`), so `botOfCall` gives `{ id, chat }` and refuses a key shown for
another chat or bot. main.ts hands BOT_OWN methods `botChat`; each `botNow(id)` that meant "the chat this call is from"
is `turnChat(id, botChat)` now (botVaultAsk, botHttp, botPlan's card, botTasks' origin and give, botMessage, botFiles'
and botRoutine's cards, botShell, botCalled, botRemember's memo, botMade); `botNow` stays for "a chat at work" (a
call that names none). `turnMay`: a router's chats each take a turn (`BOT_TURNS` 3 at most, never
the last free one of `AI_AT_ONCE`; ponytail: a count, not a budget); any other bot, one at once as before. Stop in the
main chat (`aiStop`, `botStop`) stops all its turns; a lane's, that lane's (A99: `botStop`'s `thread`: `botQuiet` drops the
events, joins and `follows` of that thread and stops following its workspaces alone, till a message there: `BotThread.stopped`). No lock between lanes (ponytail: two lanes
may touch one file; their workspaces are their own).

A25: Inbox. `Bot.inbox` (the window's alone: main.ts' botSet check with level, folders…). bots.ts `botTell` takes
`files`: botWork.ts `inboxTake` checks every one before a copy (inside the workspace's storage folder, realpath'd, not a
link, a file, not under `.laki-secrets`, `chats` or `scratch`, `FILE_MAX`; `INBOX_FILES` a tell; `INBOX_MAX` the
workspace's folder, by `sizeOf`), then copies them 0600 into `artifacts/inbox/<name>-<id>/<day>/` (0700; a taken name
-2, -3; `inboxOf` finds the folder by id) and the bot hears one fenced line after the agent's words (`event` to that
bot). `pathIn` refuses a write under `inbox/`, `botArtifact` the name `inbox`. `botArtifacts` marks inbox files
(`inbox`: its folder); `botInboxKeep` moves one to its artifacts; Delete is `botArtifactRm`. `test/bot-inbox.test.ts`.

A23: plans.ts `planCopy({ page, to, kind? })` (`page`, not `from`: from is who calls): a page's folder copied to
`to`'s specs under a fresh slug, README.md, spec.json, files/ and outputs, never a hidden file (`.chat.json`,
`.undo.json`, `.history`), a link or a `.tmp`; `UPLOAD_MAX` a file, `COPY_MAX` in all, checked before a copy. GATES: the
window, your terminal or a bot's own chat (main.ts sets a bot's `page.project` to its own `bot:<id>`; BOT_WHERE checks
`to` against its Projects); never an agent, a client or remote access. Its result has a spec's `prompt` (specPrompt).
laki_plan_new's `from` calls it. `BotTask.spec` (laki_bot_tasks `spec: project/slug`, `specRef` checks it's there; the
window may only take it off) and the view's `specShown` (`planBrief`: title, ticked items). Specs.tsx' SpecsApi
`toProject` draws *Move to project…* on a bot's page.

A22: the Artifacts tab's Pages, over its files (`BotPages`' `children`: `BotArtifacts`; one open shows alone): BotTabs.tsx `BotPages` lists planList({ project:
'bot:<id>' }) and opens one in Specs.tsx' `BotPlanView` (PlanView, lazy: the Specs chunk loads as one opens) with a
SpecsApi of its own (no AI, no Start, no templates; `toProject`: Move to project…). PlanView hides Start, the brainstorm
button and its chat for a `bot:` ref (`ownBot`). `PageChips` under a tool group: a laki_plan_new / write / edit of its
own page (no project, or `bot:`). BotArtifacts leaves `docs/` out. plans.ts `planPage` takes the
encoded ref (`bot%3A<id>`) and resolves it with `idOf`, as planGet made its key. `test/bot-page.test.ts`; test:ui's
`bots-pages`.

V19, the list's foot (Bots.tsx `ctls`, bots.css `.bots-foot`): the list (`.bots-list`) is a column whose `.bots-scroll`
scrolls (its `ScrollEdge`) over a pinned foot in the sidebar's look: at work / on, *N need you* (opens the first that
asks), today's spend (`BotView.spend` summed; a click: laki://usage), then List | Board and Pause all (its held count a
badge). The head keeps only Bots and ⋯, but shows the same controls on Board (no list) and, through `.bots-head-ctl`,
in a narrow window (`.narrow .ai-chats` hides the list). With the wide status bar all of it is there instead, at the
bar's start, on List and Board alike: StatusBar.tsx's `usePageSlot` (an empty `.sb-group.sb-page` capsule the page
portals into while open, `:empty` not drawn; bots.css' `.status .sb-page` sizes it to the bar), no foot and nothing in
the head; the bar off or a phone's: as above.

## Previews in plain words (U22)

`shared/island.ts` `plainLine(md, max = 160)` (on `plainLines`) is every one-line preview of an answer: a bot's `last`,
its `ask.text` and `next.text` (bots.ts `botsView`, `nextOf`), botWork.ts' workspace `last`, the sidebar's Cards line
and hover peek, the Bots list's and Board's line, a done turn's Mac notification (useDaemon.ts) and its phone push
(phone.ts: its lines through `plainLines`, the last one and the last that asks). Headings, quotes, list bullets and task
boxes, emphasis (never a snake_case word's `_`), code ticks, a table's pipes and its `|---|` row go; a link or an image
is its words (an empty one its host and path), a bare `laki://` link goes; a fenced block's lines go when there is prose
around it (only code: its first line); whitespace collapses and the line is cut with `…`. What's stored is never
touched: chat.json, the Reader and the chats keep the Markdown. Tested in `test/island.test.ts` (U22) and
`test/bots.test.ts`.

K1–K10, the bot kit (API 363, cap `bot.kit`):

- K1, K2: `daemon/botKit.ts`. `botExport { id, memory? }` gives a `BotFile` (`{ laki: 'bot', v: 1, bot, projects?,
  routines?, memory? }`, types.ts): its `KEYS` (name, look, about, instructions, goal, group, backend, profile, model,
  effort, wake-up model, spend, workspaces at once, Fresh chat, entry point, inbox, alerts, quick prompts, quiet hours,
  notifications), its projects and routines' projects by name (a routine's trigger and action too), your memory lines
  only with `memory`. Never its level, Never ask me, folders, sites, vault, fallbacks (accounts), talk or team; a file's
  projects, routines and memory each a list, or refused. `botImport { file, name? }` (an object or its
  JSON) builds the bot with bots.ts `botFrom` (patch: every field checked as botSet checks it, all or nothing; a name
  taken: *Name 2*), drops a profile this Mac lacks and projects it doesn't have (`missed`), and makes its routines
  (20 at most) with scheduleSet `on: false` (`skipped`: each refused one and why; `routines`: how many were made).
  `botCopy { id }`: export with memory, then import (Duplicate); the window says what either left out (`leftOut`). The window: ⋯ › Duplicate, Export… (a `.laki-bot.json` download), New bot › Import
  a file…; `laki bot export|import|copy`. Gates: the user's alone (agent no).
- K3: five more `BOT_STARTERS`, each starter with two `prompts`; botAdd takes `prompts`.
- K4: `Bot.prompts` (BOT_PROMPTS, 8; a label of 40, a text of 4,000; no label: its first words). BotChat's
  `.bot-prompts` chips over the box: a click is botAsk `queue: true` (its thread's in a thread), ⌥-click fills the box.
  Settings › General: BotTabs.tsx `BotPromptsEdit` (askText; *Label: text* splits).
- K5: `Bot.quiet { from, to }` (HH:MM, local; from > to wraps midnight; the same refused). types.ts `quietTill(q, t)`
  (pure): its end while quiet. bots.ts `botsWake` holds its `pending` events (workspace news, check-ins, reports) while
  quiet; its `asks` (botRun: other bots, workflows, a room, a suggestion's Start) go. main.ts `botHooks.may` skips a
  routine with *its quiet hours, till HH:MM*. botWork.ts `botsTick` calls botsWake each tick while any bot has quiet
  hours, so what waited goes as they end. The view's `quietTill` says *Quiet now*.
- K6: `Bot.notify`: unset (questions and Done), `'asks'`, `'off'`; botAsks.ts reads it (the window's notifications
  only; the chat and Board are the same).
- K7: `Bot.wakeModel`: ai.ts aiAsk's model is it on a turn with `origin` or `laki` (not the user's, not a
  Telegram/Slack message of yours); a fallback (`on`) keeps its own.
- K8: `botSearch { id, q }` (2 letters at least, any case): chat.json, threads/*.json and chats/*.json (Previous
  chats, read async a file at a time), your messages and its answers, the newest 50, 60 characters before and 100
  after (a case-blind regex on the text itself). BotTabs.tsx `BotFind`
  under the bar (the search button): a thread's hit opens it, the chat's scrolls to the k-th message with the words
  from the end and marks it (`.bot-hit`, 2 s); U80: a previous chat's opens that chat (`botChats` with its `name`) read
  only in a Modal (`PrevChat`), its k-th message with the words scrolled to and marked.
- K9: *Remember this* under a message (Bots.tsx `remember`): askText prefilled, then botSet `memoryAdd`: the line
  added as yours to the list as the daemon has it (a line learned while the box was open stays).
- K10: ⌘K *Ask a bot…* (Palette.tsx `askBot`): askPick (one bot on: that one), askText, botAsk `queue: true`, a toast
  with Open; in a workspace *Ask a bot about <it>…* prefixes its name and id.

`test/bot-kit.test.ts`.

L1–L10, bot files (API 364, cap `bot.files`):

- L1–L3: the CLI (cli/main.ts `case 'bot'`): `memory <name> [add <line>]` (`b.memory`, botSet `memoryAdd`), `chat
  <name> [--last n]` (aiState of `bot:<id>`, yours and its answers), `search <name> <words>` (botSearch), `cost <name>`
  (botCost), and `set`'s `--quiet a-b|off`, `--notify`, `--wake-model id|off` ('' clears), `--cap usd|off`, `--snooze
  2h|30m|off` (now + that). The flags are bot's only (the parser's `args[0] === 'bot'` line).
- L4: the view's `spentDay` (cap.ts `botSpent`, over 0) and `capDay` (`botCapToday`); Bots.tsx' `.bot-spend` in its
  bar, a bar of spentDay/capDay, `.over` red.
- L5: ⋯ *Save chat as Markdown* (Bots.tsx `chatMd`, `saveBot(…, md)`): aiState's chat, yours and its answers.
- L6: *Save as quick prompt* under your message: askText, then botSet `promptAdd`, appended to the list the daemon
  has, then `patch`'s prompts checks (8 at most). BotTabs.tsx `promptOf` splits `Label: text` for both.
- L7: Snooze (`Bot.snooze`, epoch ms, a week at most; null or 0 ends it, and botSet runs botsWake as it ends): types.ts `restTill` is quiet hours' `quietTill`
  or the snooze's time (another day: its weekday too); everywhere quiet hours hold (botsWake's pending,
  `botHooks.may`: "snoozed, till …", the view's `quietTill`), and botsTick drops a past one (the flip wakes it). ⋯
  Snooze / Wake it; the list's row and the bar's `.bot-rest` chip (snoozed: a click wakes it, quiet: its Settings).
- L8, L9: `botFileAdd { id, name, data }` (botKit.ts): base64, FILE_MAX, into `artifacts/from/you/<day>/<name>`
  (a taken name -2, -3; the name's unsafe characters to -), 0600. The Artifacts tab's *Add files…* and a drop on it
  (one at a time, `b64`; R78: text.ts `addEach`, each on its own: `<n> added · <m> failed: <names>`, the list loaded if
  any went); `laki bot artifacts <name> add <file>…`.
  botSystem names the folder; botRead (laki_bot_read) of a folder in its own artifacts lists its files. botKeep
  never names a workspace's folder `you` (its id instead).
- L10: `botDisk { id }` (botKit.ts, async: a work folder may be a clone): bytes of its chat, threads, previous chats, artifacts (less the inbox), inbox,
  work folder and the rest, links not followed. BotTabs.tsx `BotStorage` in Settings › Limits: a bar, the rows,
  *Delete previous chats* (botChats, botChatRm each), *Show in Finder*.

`test/bot-kit.test.ts` (bot files).

### Its own helper tabs (A41)

`Tab.byBot` (main.ts tabNew: the dispatcher's word for whose call it is, a caller's own dropped) marks an agent tab a bot opened.
`helperFit` for a bot takes only those, not one you touched (`userTouched`; its own `send` is no touch: `byBot` there too) or promoted.
`helperSpare` (resources.ts): one it may close unasked: idle, nothing queued, drafted, held or at work in its background, and no
bot still waiting on it but with its end told. `laki_remove` (ai.ts `aiQuestion`) of only such tabs closes them at once
(botActs.ts `helperClose`, kept as a tab you closed), any other is the card; the Activity row (`BotAct` `tab`, `closed`: its ClosedTab's
`at`) has *Reopen* while it's kept. `laki_new_tab`'s `close` sets `closeRead`: the same close once the bot's wake with its result was
answered (bots.ts, after `evDone`).
U82: an Activity row opens the agent tab it names (`BotAct.tab`, `wsLink(ws, tab)`) while that tab is there, else its
workspace; chips over the list (text.ts `ACT_CHIPS`, `actIn`: All, Answers, PRs, Requests, Tasks) narrow what's loaded by kind.

### One wake for several tabs (A42)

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
