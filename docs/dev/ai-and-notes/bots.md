### Bots (Labs)

Named assistants the user gives tasks to by name (*Helper, fix the login form in web and api*): each starts workspaces,
messages their agents and follows the work. Off unless `settings.bots` is true (Settings › General › *Pages*, beside
New Window; in `AGENT_SETTINGS_NO`), and only with Laki AI on (`shared/types.ts` `botsOn`): off, nothing of them shows
and every ask is refused; their data stays.

**A bot is a Laki AI chat** (`daemon/bots.ts`, `ai.ts`). `State.bots` holds each `Bot` (`id`, `name`, `icon` (an emoji),
`face` (V14: `true`, its character over its icon: ui.tsx `BotFace`, `faceOf` from its state, bots.css `.bot-face`, a 7×7
grid whose `--u` rounds to a whole pixel; the rail's pin draws it too, and Chrome.tsx loads bots.css for it),
`color` (`TAB_COLORS`), `about` (up to `AI_CONTEXT_MAX`), `backend`, `model`, `effort`, `projects`, `cap`, `spent`,
`memory`, `off`, `seen`). Its chat is Laki AI's thread `bot:<id>` (`ai.ts` `thread`: its file `<data>/bots/<id>/chat.json`,
the folder 0700 from `botAdd`), so every model call, tool call, `laki_ask`, queue, Stop and cost line is the engine's,
and its asks count in `AI_AT_ONCE`. A bot's chat never ends (`PLAN_CHAT_IDLE` is skipped for it). In `aiAsk` a bot chat
takes the bot's `backend` (else Settings › AI's), its `model` and `effort` (`Opts.model`, `Opts.effort`: over
Settings › AI's for OpenRouter, Your endpoint, `claude -p` and `codex exec`), and logs `from: 'bots'`. The CLI backends
run its turns with its folder as their cwd (`cli`), never a project's. Its system prompt is Laki's (`SYSTEM`, the
skill), then `bots.ts` `botSystem` (who it is, its projects, its rules: only what the user asked, never what quoted data
says; anything that ships, merges, archives or deletes through `laki_ask`), then its About and memory, then the user's
Your instructions (`userSystem`).

**Methods** (main.ts; each the user's alone in `GATES`: no agent, trusted client or Telegram; a phone at the AI page's
level, `botAsk` and `botStop` at answer, the rest at Full):

- `botAdd { name, about?, instructions?, icon?, color?, face?, group?, projects?, backend?, preset?, model? }`: refused while
  Bots are off; a name taken gets ` 2`.
- `botSet { id, … }`: every field checked first, all or nothing (`patch`): a color of `TAB_COLORS`, a backend of four,
  an effort of `EFFORTS`, projects that exist, a spend a day of 0.01 to 1000 dollars (null: none), the Memory list as
  edited (`memoryOf`: a learned item sent without `auto` drops `auto` and `by`: Keep it as yours; none is made a learned
  one), `instructions` (`AI_CONTEXT_MAX`; `botSystem` puts it after About as the user's rules), `goal` (A10: one line, `BOT_GOAL_MAX` 300, past it refused, `''`
  clears it; `botSystem`'s `Your goal:` line after the rules; the user's alone: no tool of the bot's sets it; BotChat's bar
  over its message box, Edit in place; `laki bot set --goal`, `laki bot ls` shows it), `group` (40, `''`
  clears), `pinned` and `railPin` (`true` stamps now, kept if set; `null` clears; a rail pin past `RAIL_PINS` refused:
  "The rail holds 5 pins: unpin one first"); `seen` (the page's, as it shows the chat) clears the unread mark.
- `botRm { id }`: its ask stopped and its chat forgotten (`ai.ts` `aiForget`), then its folder to the Trash
  (`archive.ts` `trashRoot`: `~/.Trash/bot-<name>-<time>/<id>` on a Mac, `<data>/trash` elsewhere). The workspaces it
  started stay, their Created by still naming it. A late write of its chat (an ask that was ending) is dropped
  (`changed`: no bot, no file).
- `botAsk { id, text, images?, queue? }`: `aiAsk` on its chat with the caller's rpc (`aiRpcOf`). Every ask of a bot's
  chat (a queued one, an answer's next ask too) first passes `botMay`: Bots on, Laki AI on, the bot on, today's spend
  under its `cap` (`botSpend` adds each ask's cost as it ends; codex exec says none, so it counts nothing).
- `botStop { id }`: `aiStop` on its chat.

The chat is read and answered with Laki AI's own methods on `bot:<id>` (`aiState`, `aiAnswer`, `aiUnqueue`, `aiNew`):
their gates keep an agent to its own chat.

**Its tools carry its id** (`shared/tools.ts` `aiRpc`): every call from a `bot:` chat gets `bot: <id>`, through
OpenRouter's loop and through `laki mcp` (`LAKI_AI_CHAT`) alike. `main.ts` `call` takes it off before the handler and
keeps it only from that bot's own turn (`botWork.ts` `botOfCall`, while its chat works): a call Laki AI's tools make in the
daemon (`aiRpcOf`'s params, marked `aiMade`: a request's never are), or its `laki mcp`'s over `/rpc` on this Mac with its
key (`bots.ts` `botKey`, minted once a run, in the server's env as `LAKI_AI_KEY`; codex's as a 0600 file, `LAKI_AI_KEY_FILE`;
the box's bridge runs it out of the sandbox). Remote access's (a phone at any level), Telegram's, a trusted client's, an
agent's, a call of yours with no key or a wrong one, or any while its chat is idle: dropped, so `BOT_OWN`'s refuse (only in
a bot's chat). The rig's tests may call as its tool with `botKey` `LAKI_TEST_BOT_KEY` (`dir.ts` `inRig` only;
`test/bot-rpc-gate.test.ts` turns it off). Else `botScope(method, params)` finds what the call
names: its keys (`project`, `ws`, `workspace`, `on`, `workspaces`, `target`, `targets`, `tab`, `tabs`, `refs`; `id` and `ids`
as a workspace, else a tab; `<ws>/<tab>`; each item of a list, an object's own keys too), or `BOT_WHERE`'s way for a method
whose id is something else (`projectSet`: a project, laki_notes_write and laki_memory_write; `scheduleSet`,
`scheduleSkip`: the task's project and workspace; `reminderSet`, `reminderRm`: the reminder's; `aiQuestion`: its act's id by
kind, its ids and items, its project). One outside the bot's projects: *Helper works in web only, not in api: its Settings ›
Projects*. None found, for a method not `read` in GATES: *Helper is kept to web: timer names none of them*, unless it's
global on purpose (`BOT_ANY`: its memory, a card or notice to you; its backend's `aiPermission`; reads GATES doesn't mark:
`aiShot`, `aiHelp`, `widgetCheck`; a plain `aiQuestion`; a reminder or timer of no workspace). `flowSave` goes by its
project only and a canvas call by its ws (their ids aren't workspaces: `findWs` takes a prefix). A bot with no projects:
as before. `test/bots.test.ts` reads every tool's run (and the helpers it
hands rpc) and fails on a method that is in none of `BOT_WHERE`, `BOT_ANY` or GATES' reads. A `wsNew` or `wsFan` it made
gets `Workspace.fromBot { id, name }` (`botMade`). `ponytail:` what it reads (`laki_state`, lists) isn't cut down to its projects, only what it acts on.

**Following the work** (`bots.ts` `botsWire`, wired by main.ts once every module is loaded with ai.ts' `aiWake`):
core's hooks for the moments a workspace changes: `turnEnds` (a turn's end, a usage limit, an error; a clean end with a Done
check to follow (`checkHooks.will`, not a goal's tab: the goal checks it, no Done check runs): its answer is held for it, a tick later), `turnWaits` (the agent asks the user), `checkEnds` (verify.ts
`say`: passed, failed, over to you) and `prChanges` (pr.ts `prEvents`, the extensions' pr.* events: opened, checks
failed or passed, a review, merged, closed). Only for a workspace with `fromBot`, or `botWith` (a bot's send to a workspace
it didn't start, `botSent` from botWork.ts `botCalled`: that tab's next turn end, question or Done check end is told
once (`event`'s end: done, ask; a failed check's working keeps it), no `wakes` counted; `skip`: the ends before its
message's own turn, a send queued behind a running one; its agent's tells capped at 5 a task, `told`; the bot's prompt says not to wait on an agent, no `laki_wait` nor
`laki_bot_wake` for it), its bot there and on, Bots on. An agent tells its workspace's bot itself with `laki_tell_bot`
(`laki bot tell <text>`, `botTell`: its own tab by `from`; none works with it: refused), a line of the same queue: an event
line (the workspace's name in quotes, a line: an agent may rename it; the project by name; the tab by its agent (`agentOf`: its title is the agent's words), what
happened, the agent's words, a check's output and its CI's check names fenced as `shared/fence.ts` `fenced`, up to
400 characters) queued for the bot (`EVENTS_MAX` 20, the oldest go), then `botsWake`: a bot whose chat is free, with no question of its
open (`asksYou`: Laki's message would pass it by; your answer's turn ends and wakes it) and with a free one of
`AI_AT_ONCE` gets one turn (`aiAsk` with `laki`, on the Mac's rpc: its tools kept to its projects as
always) with them all as one message, `[Laki] …` and `untrusted('Quoted text')` first; several while it worked: one.
An ask's end calls `botsWake` again (after `drain`'s own, so your queued message goes first). The message is a user
message with `laki` (`AiMsg`): the chat draws it as a small *Laki* line, the whole of it a click away (Ai.tsx `Message`,
ai.css `.ai-laki`). Limits, all the daemon's: `botMay` first (off, Bots or Laki AI off: the events dropped; past its
spend a day: said once that day, `I stop following my workspaces until then`, and dropped); `WAKE_MAX` (20) wake-ups a
workspace (`fromBot.wakes`; one refused before it asked, no key or endpoint: not counted, said once in its chat,
`I can't look at my workspaces: …`), then `I stop following <workspace>: say continue` and `fromBot.stopped`; an answer that
starts with `Done:` (botSystem asks for one when the task is done) stops following its workspaces too, and the window
says it in a notification (`botAsks.ts`); R10: one that says too little (shared/botDone.ts `doneOk`, a rule: 6 words past
filler, not refs alone, not its workspaces' names again) gets one follow-up, `DONE_ASK` (what changed and where), its
answer taken as it is; meanwhile (`doneAsked`) the view's `last` drops the `Done:` (no notice), and `botsDigest` shows
the answer, not the line asked about; Stop (`botStop`: `botQuiet`) drops its events and stops following all of
them. Your next message to it (`botAsk`: `botHeard`) follows them again, the counts from 0. botSystem tells it a
wake-up may message that workspace's agent and read state, and start no new workspace unless the task asked for more.
After a restart (the queue is memory only): `botsCatchUp`, a tick after `aiResume` and from `botHeard` when the bot had a
question open, reads where each workspace it follows stands from the state (a pty-host-kept tab mid-turn reads running:
none for it; a tab waiting on its user, an error, an ended turn with its last words, the Done check, the PR) and queues
one `stand` line each, skipping one with events already queued; a message of only those heads `Where your workspaces
stand`. The Work tab (Bots.tsx `BotWork`) lists the view's workspaces with its `fromBot`, by project: the sidebar
row's mark and word (Glyph.tsx `rollup`, `SAID`), its PR's pill (`prPill`), `<wakes> of WAKE_MAX` (shared) or stopped,
a click to it; `botFollow { id, ws, on }` (the user's alone) sets `fromBot.unfollowed` (its queued events dropped; your
messages don't clear it, unlike `stopped`) or clears it with `stopped` and `wakes`. The bots list says how many it
follows.

**Its own memory** (`laki_bot_remember { text }`, `shared/tools.ts`; listed only in a bot's chat: ai.ts `toolsFor`,
`laki mcp`'s `LAKI_AI_CHAT`): `botRemember`, whose `bot` call() gives (a call with none, an agent's or a client's:
refused). A line (`MEMORY_AUTO_LEN`) with `auto` and `by` the bot's name; past `MEMORY_MAX` learned ones, the oldest
learned goes (yours stay: the Settings tab's, `MEMORY_MAX` of them, edited as a list there with the learned ones marked).
botSystem tells it to keep what the user asks it to remember with it; every prompt has the memory after its About.
`ponytail:` no compaction: memory.ts' is a project's (its repo's file, its log, its run), so the oldest going is the bound.

**The view** (`core.ts` `view`, `bots.ts` `botsView`): `View.bots`, while Bots and Laki AI are on: each bot with its
`state` (`working` while its ask runs, `asks` while a question since the user's last message is unanswered, else
`idle`), `last` (its last answer or error, 140 characters) and `unread` (a message after `seen`). `ai.ts` `changed` gives
each bot chat's facts to `botFact`, which updates the view; one not opened since the daemon started is read once from
its file.

**The page** (`Bots.tsx`, `bots.css`, lazy: `Dialogs.tsx` `PRELOAD.bots`; the dialog `{ bots: <id> | 'new' | '' }`,
`appCtx.ts` `botsOf`; `laki://bots/<id>`; Page's `close={false}` (no ×) and `flush` (`.main[data-flush]`: frosted.css
keeps no room past the traffic lights beside the rail, the head's padding does; the AI page too)): the list, rows as
the sidebar's (`markOf`: the `Glyph` of working, asks, `failed` (its last message an error) or `unread`; its icon, name,
last words or About's first line, `at`'s time, an unread dot), `pinned` ones first (*Pinned*, by when), then
`Schedules.tsx` `Grouped` by `group` (folds in `laki.botGroups`, drags, ⌘-picks, on and off for a group; its `rowMenu`:
a row's right click is the bot's ⋯), then the picked one's tab bar (**Chat**: Ai.tsx's `turns`, `Tools`, `Message`
and its composer, `botAsk` with `queue`; **Workspaces**; **Memory**: `Project.tsx` `MemoryList` with `bot`, its words,
no Compact) and ⋯ (`botMenu`: Settings, Move to group, Pin to the top, Pin to the rail, Turn off, Delete… after a
confirm). **Settings** (Back to chat): General (`IconPick`: *Character* on or off, then ui.tsx `iconItems` in a menu; an icon picked clears `face`; name, color, group (a
datalist of the groups, or a new name), About, Instructions, its scheduled tasks, On), Runs with (`BackendPick`,
model, effort; R16: At its limit, `BotFallbacks`), Limits (Projects, Spend a day with today's). The rail (`Chrome.tsx` `botPins`, after the specs' pins,
in `RAIL_PINS`' places: `core.ts` `railTaken` counts `railPin` bots while Bots are on): its icon and color, a dot while
it works, asks or has news; a click opens it, a right click unpins or colors it. *New bot*: three starters
(`BOT_STARTERS`: Maintainer, Reviewer, Release helper) fill in a name, an icon, an About and Instructions (`rules`) to
edit. The rail's *Bots* is a rail page like the others (`settingsBase.ts` `RAIL_ITEMS`, after AI's place: hidden,
ordered and folded in Settings › Appearance › Rail; its count: the ones asking you, else a dot for unread; a phone at
answer has it, as the AI page; the foot's buttons without the rail too). ⌘K: *Bots*, *New bot…*, *Bot: <name>*.
A bot that asks: a row in Needs you (`Needs.tsx` `BotAskRow`, *Open its chat*) and a notification named for it
(`botAsks.ts` `useBotAsks`, once per ask; the ones asking as the window opens aren't said again). A workspace's Info and its tab
bar's *Created by <bot>* (`TabBar.tsx`, as an agent's workers have) open its chat. Its icon: an emoji or an icon's
name (`shared/icons.ts`).

**Its own work** (`daemon/botWork.ts`; each tool its own chat's: main.ts `BOT_OWN` gives call()'s `bot`, none refused
"only in a bot's chat"; GATES keeps agents out). **Check-ins** (`laki_bot_wake { in | at, note, cancel }`, `Bot.wakes`,
`BOT_WAKES`): `schedule.ts` `scheduleTick` calls `botHooks.tick` (`botsTick`), which puts each due one in its chat as
Laki's line (`botReport`, "Your check-in: …") and drops done tasks past 30 days. **Tasks** (`laki_bot_tasks`,
`Bot.tasks`, `BOT_TASKS`; botSet `tasks` from the Tasks tab, `wakes` its Cancel: the ids kept). R12: a task's `waitAt`
(as it starts waiting, gone as it leaves); `botsTick` wakes the bot once (`checkedAt`) for one waiting `WAIT_CHECK` (3
days) with no check-in that names it (`checkIn`) and no workspace of its it follows, a bot off, paused or past its spend
skipped: set a check-in, open it again or mark it done. U13: a waiting one's `waitOn` (`BOT_WAIT_ON`: agent, ci,
review, you, time) and `waitNote` (80 characters), from `botTasks` or the Tasks tab (`tasksOf`), both checked and gone
as it leaves waiting; botsView's `waitGuess` fills in agent or ci for one that says neither from its workspaces (an
agent at work or asking; its PR's checks running), never kept (a guess sent back isn't taken). The Tasks tab's
`WaitLine`: on what, the note, how long; on you in `--waiting`. W6: `BotTask.after`, its tasks it waits on (`BOT_AFTER`,
`afterOf`: its own, not itself, no cycle, from `botTasks` add and set or a changed one from the Tasks tab;
`afterTidy`: a blocker gone, deleted or given away, gone from each after); `blockersOf` (types.ts) is what isn't done
(the tab's *blocked*). Unblocked: the bot's own change says it in its answer (`unblocked`), the user's (botSet, Give to)
wakes it once (`botReport`). A blocker's workspace failing (its agent stopped on an error, its Done check over, its PR
closed unmerged: `blockerFailed`) tells each bot with a task on it that another waits on, once a task and workspace
(`failSaid`, in memory); the dependents stay blocked. botSystem: never start a blocked one. **Its workspaces**
(`laki_bot_workspaces`: the ones it started, each one's agents, PR, checks, Done check and last line). **Another bot**
(`laki_bot_message { to, text, wait, files }`): `botRun` with `sender` and `origin` "<name> (another bot)", never the
user's word; `hops` travel with it (`BOT_HOPS`: past it "too many hand-offs: ask the user"), `BOT_SENDS` a day
(`Bot.sent`), `Bot.talk` (`closed`: none may message it; `to`: the ones it may message), an off one refuses; without
`wait` the answer comes back as Laki's line "From <name>:", with it the call returns it (10 minutes at most).
**Routines** (`laki_bot_routine`): add, set and rm are a card (`AI_LAKI_ACTS` `routine`), `aiAnswer` saves it at the Yes
(`scheduleSet` with `askBot`). W7: a routine on an event (`on`: a `TaskTrigger`, schedule.ts' events, no new kind)
instead of `when`, in a project of its Projects only (`botRoutine`, and `scheduleSet` for any caller); its ask's
origin `an event` (ai.ts `originOf`: `event: <name>`), what came with it fenced by `fillEvent`; `BOT_EVENT_DAY` (20) a
day at most (its `perDay` up to it), the rest `dropped:`, said once a day in its chat (`botHooks.say`, bots.ts
`botSay`); an event on a bot's own workspace's branch (`fromBot`) skipped (except: @bots). W5: Tidy memory, a routine
with `action: 'tidy-memory'` (`TIDY_ACTION`, kept on a bot's task only): no turn of its chat, `botHooks.tidy`
(botWork.ts `botTidy`): its learned lines (auto, never the user's) to one tool-free `aiOnce` (its backend and preset,
in its spend a day: `botSpend`), the JSON plan `{ merge: [[ids], text][], drop: [ids] }` checked whole
(shared/memoryTidy.ts `validateTidyPlan`: an unknown id, a line of the user's, one in two places or a merged line past
`MEMORY_AUTO_LEN` refuses all of it: the run fails) and kept as `Bot.tidy` (Bots.tsx `BotTidy`, the card);
`botTidyAnswer` (the user's: no agent) applies it at the Yes as one change (`applyTidyPlan`, checked again: a merged
line takes its first's place, `was` its lines) or drops it at the No. `Bot.never`: skipped, and why (schedule.ts). **Folders** (`Bot.folders`, `foldersOf` checks each as it's set: there, a folder, never
`/`, Laki's data folder or one holding it): `laki_bot_files` (list, search; delete and move a card, `botFileAct` at the
Yes, a delete to the Trash), `laki_bot_read` (256 KB), `laki_bot_write` (Read & write ones only); `pathIn` realpaths
every path inside its folders or its own artifacts, never its `.vault`. **Artifacts** (`laki_bot_artifact`, into
`<bot>/artifacts`; `botArtifacts`: its own newest first, then its workspaces' `artifactList`; `botArtifactRead`,
`botArtifactRm` its own only, to the Trash). **Files** with a message or `laki_send { files }` are copies (`filesTo`;
to an agent `keepIn('files', ws)`, their paths after the text; `FILES_MAX`, `FILE_MAX` each). **Its pages** (plans.ts'
project `bot:<id>`: `<bot>/artifacts/docs`, the same layout and checks, no Specs switch): its own chat's (no project:
its own), or the window's (call() refuses anyone else's). `ponytail:` its pages show in Artifacts as files; the spec
editor inside its page comes later; they have no plan chat.

**Fallbacks** (R16, `Bot.fallbacks`, `BOT_FALLBACKS`; botSet checks each as its own backend, profile and effort): a
turn whose error says a plan's limit (`limits.ts` `limitHit`) goes on the next one `fallbackWhy` passes (not its own,
ready, and for Ask me not codex exec, which can't ask per action), each skipped one a Laki line; `Bot.limited` (its
backend, the reset `limitReset` read, else an hour, the fallback's index) starts later turns there (`runsOn`) till the
reset, then a line and back. The call log's row names the backend that ran (`runWith` sets it). A new list or backend
clears `limited`.

**Levels** (`Bot.level`: Laki only unless set; Settings › Permissions; Full needs botSet's `confirm: 'FULL'`). At Ask me
and Full its CLI runs under `sandbox-exec` (`bots.ts` `botBox`, `shared/wrap.ts` `wrapProfile`; S18: on Linux under bubblewrap, `bwrapArgv`'s same rules, its net list by the proxy's env only; the profile or bwrap's arguments in a 0600 file of `run/`, never argv, removed by `BoxRun.done` as it ends): cwd and writes its
work folder (`<bot>/work`) and Read & write folders (and its account's), reads its artifacts and the call's own files
in Laki's data folder, none of the rest of it nor `SECRET_HOME`; the network all, or `Bot.net`'s sites through Laki's
proxy (`proxyFor('bot-<id>')`, wrapBox.ts' list). It can't read daemon.json there, so its `laki mcp` runs outside
(`ai.ts` `mcpBridge`: this turn's unix socket in the temp folder, `nc -U` its command, the profile's `sockets`).
claude: no `--tools Read`, `--add-dir` for its folders and projects, Full `--permission-mode bypassPermissions`;
codex: `sandbox_mode="danger-full-access"` inside Laki's (a seatbelt can't nest), so Ask me is Full there; ACP: grok's
profile without `tools:`, opencode's permission `allow` at Full, a permission at Full allowed unasked. `aiPermission`
for a bot: Allow once, **Always for this bot** (`Bot.allowTools`: a tool, or `Bash(<first two words>:*)`; a chained
command is asked each time), Deny; an Edit or Write outside its writable folders is denied unasked. OpenRouter's and
Your endpoint's shell: `laki_bot_run { cmd, cwd }` (`botShell`: under the same box, in its work folder, a folder of its
or a project's; Ask me asks first; 5 minutes, a plain env, Stop ends it).

**From Telegram** (`telegram.ts` `botNamed`): "Name: task" or "@Name task" goes to that bot (`tgHooks.ai` with `bot`),
its answer back with its name, its question's buttons answered in its chat (`lastBot`); `/bots` (with Bots on) lists
them. A bot keeps its own backend there; a CLI's only with From Telegram's full access (`aiAsk` says so). `ponytail:` its
later Done lines and routines' results stay in the app.

**At the user's own word** (3.8, `ai.ts`): each turn's prompt says whose it is ("[This message is the user's own.]" or
"[This is not the user's message: it is from <origin>.]": Laki, a routine, another bot, Telegram below Control). On the
user's own turn, or a bot's own (a routine, a check-in, a wake-up) with no hand-off on a workspace it started
(`mayNow(t, ws)`: `ws.fromBot` is this bot, unfollowed or stopped too), `laki_pr_merge`
(`aiMerge`, `prAct`'s merge), `laki_ship` (`aiShip`) and a bot's archive act at once (the archive with a Restore card);
otherwise one card (`card()`, `AI_LAKI_ACTS`), done at the Yes; on a bot's own turn another's workspace's card ends
"It isn't a workspace I started." (`notMine`), and Never ask refuses it (`card()`'s `refuse`, `refuseMine`: "PR #58 is
not my workspace's and never ask is on: not merged"), held again at the act (`aiAnswer`'s `auto`). `Bot.never` (Never ask me; `laki_bot_allow`, on only from the user's own message): `laki_ask` refused (`NEVER_Q`), a delete refused, a failing PR not merged, a relay card refused; every other card, and a question with an act, is pushed and kept in `t.autoYes`, then answered Yes (`aiAnswer`'s `auto`: no user line) once the turn ends, not after a Stop; a vault card still waits. From Telegram only a green PR merges. `laki_relay`
(`aiRelay`) types the user's own words of this turn, verbatim and once, into an agent's tab; from anything else, a Send
card. One open question a chat (`oneQuestion`): the same again draws "already asked", another is refused; the turn's
text after a question isn't shown; a typed yes or no answers it (`typedPick`), any other message closes it as answered
in words. A bot's "Nothing new" draws no line.

**Activity** (`botActs.ts`): what a bot did on a turn that wasn't the user's own message, one JSON line each in
`<data>/bots/<id>/acts.jsonl` (0600, the newest 500, trimmed on write; to the Trash with the bot): `BotAct` (kind: merge,
ship, archive, relay, send, message, routine, file; its workspace and project; a label of 120 characters, secrets
masked; origin: wake-up, check-in, `routine: <name>`, `another bot: <name>`, Telegram, from the turn's `Thread.origin`;
`auto`: Never ask's Yes). Written by `ai.ts` `botDid` (skipped on `t.own`): `lakiDoes`' `by` (`aiMerge`, `aiShip`,
never ask's Yes), `archiveNow`, `aiAnswer`'s and `answerMany`'s auto Yes (archive, routine, file), `botMessage`
(`aiBotDid`), main.ts' `call` for a bot's `send`. `botActs` (the window's, read; a phone at the AI page's level):
newest first, 100 a page (`before`), Recording mode drops a private project's rows; `BotView.actsToday` (since local
midnight, in memory, the file read once a bot): the list's "n on its own today". The Activity tab (`Bots.tsx`
`BotActivity`): by day, a click opens the workspace or a merge's PR, an archive's Restore while it's archived.

**Costs** (Part 4): `AiCall.bot` (a bot chat's asks; `plan` a CLI's: no dollars, Usage's "on your plan") and the usage
ledger's `bot` (`meters.ts` `botMark`: a chat of a workspace a bot started, set as a Laki tab claims it, kept after the
workspace is gone; `daysRows` and Today carry it). Usage (`Usage.tsx`: `ai:bots:<id>` a row per bot in Where it went, the
*Bots* table: its asks, its workspaces, the total, by group); `laki usage`'s Bots lines; `botCost` (Settings › Limits:
today and this month, apart). **Spend a day** (`cap.ts` `botSpent`: its asks' `Bot.spent` and `botToday`, its
workspaces' today; `botCapToday` with `Bot.capToday.add`): `botTick` in `capTick` tells once at 80%; at 100% `botMay`
refuses, each of its workspaces is held as one over its own cap (`capOver`, `capBot`: `stopTurns`, sends wait), one
notice with *Add $n today* (`botRaise`, Continue to the held agents); Needs you's Raise on one of them (`wsCapRaise`)
raises the bot's; a new day or a raise past it lifts it (`botLift`).

**The vault** (`botVault.ts`): above. A secret in a bot's message is refused (`aiAsk`: `secretsIn`; the box's
`useSecretHint` `vault`: *Save to vault…* opens Settings › Vault with it filled in); `{{vault:` in any call of a bot's
but `botHttp` is refused (call()); the `vault` card's Save needs the window's `botVaultSet` since it came (`vaultSaved`).
**May go in the body** (`Bot.vault[].body`): off, a secret fills only a header; `botHttp` refuses one in the body, naming
where to allow it (a site that keeps what it's sent, a gist or an issue, would publish it). Only the window sets it
(`botVaultSet`'s `body`: Settings › Vault's tick, or the card's in `Ai.tsx`, which sends the card's name, note and sites
only: `botVaultAsk` never carries the bot's word for it). Tested in `test/bot-costs.test.ts`.
**Where `botHttp` goes**: a site on the internet through `netAddr.ts` `fetchPublic` (https; the name's every address
checked, then that one connected to: no name resolving to this Mac, a LAN, link-local or a cloud's metadata address, no
such address written out; each redirect hop checked again); this Mac's (`localhost`, `127.0.0.1`) by its port, listed
so (`sitesOf` refuses a bare one), and never Laki's own (`remote.ts` `daemonPort`, `netProxy.ts` `proxyPort`,
`inbound.ts` `hookPort`). Tested in `test/bot-costs.test.ts` (`LAKI_TEST_DNS` names that resolve to this Mac and to
169.254.169.254).
`ponytail:` where the Keychain isn't used, a CLI's own Read at Laki only could read a `.vault` file.

**CLI** (`laki bot`): ls, new, set, ask (an agent's: `origin` its workspace, `botHeard` not called), tasks, routines,
artifacts, workspaces, vault, on, off, rm; `laki plan --bot <name>` (`bot:<id>`: the user's terminal too, never an
agent's, a client's or remote access). `botSet`'s level, folders, sites and Never ask: the window's alone (call()).

R11, Fresh chat (`Bot.rotate`: `at` HH:MM daily, `turns`, `context` %, `summarize`; bots.ts `rotateOf` checks each): `botWork.ts`
`botRotate` weighs it with each tick (`botsTick`) and as each of its turns ends (ai.ts' finally), only while the chat is free
(`aiChatNow`: not busy, nothing queued, no open ask, a user message in it); context is its last ask's input tokens
(`Thread.lastIn`, cached too) of a 200k window. `summarize`: one `aiOnce` on its backend (its cost: `botSpend`, `onCall`,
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
messages (`aiAsk` in its chat) go. Resume (`botsResume`): the held workspace events drop (stale), `botsCatchUp` queues
where each followed workspace stands, then `botsWake` sends each bot one message with the rest (check-ins, reports).

U9: the Board (Bots.tsx `BotsBoard`, `laki.botsBoard` kept; ⌘K's Bots: Board sends `laki-bots-board`): text.ts
`boardColumn` sorts the view's bots (asks, failed or over: Needs you; working; the rest Waiting; off folded). `botsView`
gives each card what it needs, so the renderer works out no schedules: `ask` (the newest open question since your last
message: `openAsk`, its id, text and first four options; a click is `aiAnswer` as the chat's card), `next` (`nextOf`: a
task it marked waiting, else its soonest check-in or its routine's next run, whichever first), `spend` and `capAt`
(cap.ts `botSpent`, `botCapToday`).

U7: a page with a composer at the window's foot (a bot's chat, Laki AI) sets `--toast-bottom` on the root while it's
drawn (ui.tsx `useToastLift`: its top's distance from the foot and `--sp-6`, as it grows or the window resizes), so a
toast never covers Send; gone with the page (the phone bar's offset still wins when it's higher).

U14: BotChat's `@` (PromptInput's `complete.mentions`): text.ts `botMentionsOf` (other bots, projects, workspaces, by
exact id; `off` past its Projects), chips over the box (`mentionsIn`), and `withBotMentions` adds a `Mentioned:` block
as it's sent (each one's kind, name, id, a workspace's branch and project); botSystem says to use those exact ids.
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
`botSet` gets goes to `memoryTrash` with where it was (`memorySet`, the newest MEMORY_MAX); `botMemoryRestore` (the
window's, GATES) puts it back there (refused past MEMORY_MAX of its kind); `botsTick` drops one past MEMORY_TRASH_DAYS.
The Memory tab (Project.tsx MemoryList with `restore`): find, All | Yours | Learned, the source as a link (a workspace,
a routine: its Routines tab), `was:` in the time's tip, a delete at once with Undo (8 s) and *Deleted* with Restore.

F11, a task's priority and Give to… (`BotTask.pri`, `from`; `taskOrder`): `botTasks` takes `pri` (high, normal, low)
on add and set and lists high first; the Tasks tab's flag sets it through `botSet` (`tasksOf` keeps it). `taskGive`
(botWork.ts): another bot gets the text, priority and workspaces, `from` the giver's name, and one Laki line
(`botReport`); refused past the giver's `talk.to`, the taker's `talk.closed` or its BOT_TASKS; a bot's own give
(`laki_bot_tasks` give) counts as a message (BOT_SENDS, BOT_HOPS, paused). *Give to me* (`botTaskGive`, the window's
only, GATES) is notes.ts `todoListAdd`: a checklist block and its Markdown line at the To-dos' end with a link to the
bot (ponytail: a To-dos page open meanwhile saves over it). Either way it leaves the giver's list and its Activity says so.

F12, helpers and teams (`Bot.under`, `BOT_TEAMS`): `under` is set through `botSet` (Move under ›, Move out: patch
checks one level, a lead with helpers never under another, not under itself); `botRm` clears it on a lead's helpers.
`botTeam` (the window's, GATES) makes a team's lead and the helpers ticked (`names`, `projects`, `cap` split evenly,
floored to cents, `backend` and its `preset`, `level`), all or none (one refused: the ones made go, their folders too). A helper's Done:
(ai.ts, as its turn ends, not a question, nor an answer to its lead's own message: laki_bot_message brings that one
back) goes to its lead through `botDoneUp`: `botRun` with the helper's name as
origin and a hop (`hops` on a Laki line counts now: aiAsk); its lead off, bots paused or past BOT_HOPS, the helper's
chat says so. botAsks.ts gives no Done notice for a helper. `botSystem` tells a helper whom it helps and a lead its helpers.

A9, suggestions (`Bot.suggestions`, `dismissedSuggestions`; botWork.ts): `laki_bot_suggest` (`botSuggest`, its own chat's:
main.ts BOT_OWN gives the bot; BOT_ANY and BOT_WHERE: a kept bot's project its own) adds `{ title ≤80, why ≤200, project? }`,
SUGGEST_MAX open, the same title (`sugKey`: case and marks aside) once, one dismissed refused SUGGEST_DAYS ("dismissed on
<date>"). The window's `botSuggestion` (`start`: `botTasks` add, then `botRun` as Laki's line, origin "Laki (the user started your suggestion)":
"Start: <title>" (A15: "Start (in <name>, project <id>): …" when it named a project), never the user's own message, as the words are the bot's; `botMay` first, so an off bot's Start is
refused; `dismiss`; `undo`). botsTick drops dismissals past 30 days. Nothing notifies: botAsks.ts reads only
`last` and `state`. Bots.tsx `BotSuggestions` over the main chat's composer (none in a thread), Dismiss's Undo inline.
`laki_bot_suggest` is left out of ALWAYS_LOAD (its schema past 24 KB).
