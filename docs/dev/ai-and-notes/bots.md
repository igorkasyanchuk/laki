### Bots (Labs)

Named assistants the user gives tasks to by name (*Helper, fix the login form in web and api*): each starts workspaces,
messages their agents and follows the work. Off unless `settings.bots` is true (Settings › General › *Pages*, beside
New Window; in `AGENT_SETTINGS_NO`), and only with Laki AI on (`shared/types.ts` `botsOn`): off, nothing of them shows
and every ask is refused; their data stays.

**A bot is a Laki AI chat** (`daemon/bots.ts`, `ai.ts`). `State.bots` holds each `Bot` (`id`, `name`, `icon` (an emoji),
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

- `botAdd { name, about?, instructions?, icon?, color?, group?, projects?, backend?, preset?, model? }`: refused while
  Bots are off; a name taken gets ` 2`.
- `botSet { id, … }`: every field checked first, all or nothing (`patch`): a color of `TAB_COLORS`, a backend of four,
  an effort of `EFFORTS`, projects that exist, a spend a day of 0.01 to 1000 dollars (null: none), the Memory list as
  edited (`memoryOf`: a learned item sent without `auto` drops `auto` and `by`: Keep it as yours; none is made a learned
  one), `instructions` (`AI_CONTEXT_MAX`; `botSystem` puts it after About as the user's rules), `group` (40, `''`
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
OpenRouter's loop and through `laki mcp` (`LAKI_AI_CHAT`) alike. `main.ts` `call` takes it off before the handler: an
agent's or a trusted client's is dropped (none of theirs to claim); else `botScope(method, params)` finds what the call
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
failed or passed, a review, merged, closed). Only for a workspace with `fromBot`, its bot there and on, Bots on: an event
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
says it in a notification (`botAsks.ts`); Stop (`botStop`: `botQuiet`) drops its events and stops following all of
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
confirm). **Settings** (Back to chat): General (`IconPick`: ui.tsx `iconItems` in a menu; name, color, group (a
datalist of the groups, or a new name), About, Instructions, its scheduled tasks, On), Runs with (`BackendPick`,
model, effort), Limits (Projects, Spend a day with today's). The rail (`Chrome.tsx` `botPins`, after the specs' pins,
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
