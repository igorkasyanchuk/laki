### Bots: the vault, its own tools, the CLI, follows

Split from [bots.md](bots.md) (its size).

**The vault** (`botVault.ts`): above. A secret in a bot's message is refused (`aiAsk`: `secretsIn`; the box's
`useSecretHint` `vault`: *Save to vault…* opens Settings › Vault with it filled in); `{{vault:` in any call of a bot's
but `botHttp` is refused (call()); the `vault` card's Save needs the window's `botVaultSet` since it came (`vaultSaved`).
**May go in the body** (`Bot.vault[].body`): off, a secret fills only a header; `botHttp` refuses one in the body, naming
where to allow it (a site that keeps what it's sent, a gist or an issue, would publish it). Only the window sets it
(`botVaultSet`'s `body`: Settings › Vault's tick, or the card's in `Ai.tsx`, which sends the card's name, note and sites
only: `botVaultAsk` never carries the bot's word for it). S76: `botHttp` keeps the values `fill` put in this request
(A94: its Stop and its Activity's origin are the turn's that asked, a thread's or a lane's too, read once as it starts; a line that can't be written never makes a sent request an error; `filled`, in memory for the call) and masks them as well as the vault's current ones (`all`) in the URL, the
Content-Type, the body, its Activity line and any error; `botVaultSet` refuses a value under 4 characters (`scrubOne`
skips those). Tested in `test/bot-costs.test.ts`.
**Its own tools** (A13, `botTools.ts`): `Bot.tools` (`BOT_TOOLS`; a name, `url` or `cmd` and `args`, `token`: a vault
secret's name), set by `botSet` from the window only (`toolsOf` checks them whole; a secret typed in one is refused).
`boxOf` (so at Ask me and Full, on a CLI) makes a bridge each (`toolBridges`, `mcpBridge`): the CLI's config, codex's
`-c` or ACP's `mcpServers` hold a socket and a nonce's file, no command, address or token. A command runs from the daemon
in `box.wrap(…, { tool: true })` (no agent's config or account), its env `env.ts` `keptEnv`'s few names and `pass`'s
(S39: never the daemon's, `mcpBridge` `cleanEnv`; none whose value is a secret), its token in it; an address is called by the daemon (`httpMcp`: Streamable HTTP; https, or this Mac's by port, never Laki's
own; no redirect), the token a Bearer header only where the secret's `sites` say so (`siteFor`), scrubbed from what comes
back. One that can't start is left out of that turn, with a Laki line.
*Test* (U36: `botToolTest { id, name }`, the window's alone) makes that one bridge the same way, asks `initialize` and
`tools/list` (10 s, 100 names at most) and closes it: the tools, or why not, with the end of its stderr, scrubbed. A turn at
work keeps its proxy password (`botBox`'s `beside`). Tested in `test/bot-powers.test.ts` (A13).
`fromProject: { project, server }` (A32) instead of a `url` or `cmd`: a project's own MCP server, kept as that link and
read from `Project.config.mcp` at each turn and Test (`linked`): checked as a typed one is (`toolsOf`), in the bot's
sandbox, its plain env with it; refused when `Bot.projects` hasn't that project, the server is gone, or its env holds a
secret the tool's `token` doesn't stand in for. `toolsOf` lets a link already there stay while it's out of reach.
`BotTool.toolPolicy` (A29; the window's alone, as `tools`): each of a server's tools `allow`, `ask` or `off`, `toolGate`
between its CLI and the server (mcpBridge.ts' `gate`), read at each message: off is filtered from `tools/list` and
refused, ask (and one it doesn't name) waits on `aiPermission`'s card (`by: 'gate'`: no Always), at any level and on
codex too, which can't ask by itself. claude's own ask of it is let by (`by: 'claude'`). None: as the level has it, each
byte as it came, but a list with hidden characters (C55). The Tools tab sets it after a Test (`readOnlyHint` is a hint there, never a permission).
**Where `botHttp` goes**: a site on the internet through `netAddr.ts` `fetchPublic` (https; the name's every address
checked, then that one connected to: no name resolving to this Mac, a LAN, link-local or a cloud's metadata address, no
such address written out; each redirect hop checked again); this Mac's (`localhost`, `127.0.0.1`) by its port, listed
so (`sitesOf` refuses a bare one), and never Laki's own (`remote.ts` `daemonPort`, `netProxy.ts` `proxyPort`,
`inbound.ts` `hookPort`). Tested in `test/bot-costs.test.ts` (`LAKI_TEST_DNS` names that resolve to this Mac and to
169.254.169.254).
`ponytail:` where the Keychain isn't used, a CLI's own Read at Laki only could read a `.vault` file.

**CLI** (`laki bot`): ls, new, set, ask (an agent's: `origin` its workspace, `botHeard` not called), tasks, routines,
artifacts, workspaces, vault, on, off, rm, stop (`botStop`); F74: ask `-` (stdin), `--thread` (an open one by id or exact title;
an agent's refused, `botAskChat`) and `--no-wait` (`botAsk`'s `wait: false`: queued if it's busy, answered as `aiAsk` takes it,
`askSoon`; what fails after is said in the chat); tasks `add` and `done` (`botTask`, one task, never the list: `botSet`'s
tasks would take back the bot's own change; your tick is never held), `give` (`botTaskGive`); `laki plan --bot <name>` (`bot:<id>`: the user's terminal too, never an
agent's, a client's or remote access). `botSet`'s level, folders, sites and Never ask: the window's alone (call()).

Later additions (R11 on: fresh chats, done, Workspaces at once, Pause all, threads, teams, suggestions…): [bots-more.md](bots-more.md).

**Follows** (R56, `botFollow.ts`, `Tab.follows`: `BotFollow { id, bot, name, thread?, state, msg?, at }`): a bot's `send`,
`tabNew` (opened or reused) or queued message makes one on that tab, for the chat or thread it came from: `queued` (its
message waits, known by a hash, `msg`; an edit keeps it), `armed` (typed: the next turn end, question, Done check end,
exit, close, Esc or stuck notice is its), `told` (its event is queued, not read yet). One event, however the turn ended: by a hook, by
its screen, asleep and woken. A queued message removed by you is told. Gone once a turn of the bot read the event
(`followsRead`), it was stopped, or it closed the tab itself (`followsOff`). `Workspace.botWith` (older) becomes one as
it loads.

A103: an Esc of Laki's own says why (`followWhy`, set by cap.ts `stop`: which spend cap, what was spent of it), once, for 15 s and
till a turn starts, as `working`: the wait stands; `laki_bot_workspaces` says `cap: over` meanwhile.
What it hasn't read (R57) and behind a question (R58): [bots-more.md](bots-more.md).

**What a chat works on** (A107: `Bot.focus`, `BotThread.focus`; `shared/botFocus.ts` pure, `daemon/botFocus.ts`,
`test/bot-focus.test.ts`): one target `{ kind, ref, title, items }`, kept with the bot (a fresh chat, a restart), its
own for each thread. `laki_bot_focus` (`botFocus`, one of BOT_OWN): *set*, *add*, *clear* and an item *dropped* only in
the user's own turn (`aiTurn(chat).own`: a page's, an agent's or an event's words never move it); *mark done* needs
`proof`, words the daemon finds in the result: the file or spec read then, else what the bot opened itself this turn
(`focusSaw`, by the turn's signal: `botHttp`, `browse`, `artifactRead`…, never `state` or a screen, an agent's words are
there) and only from that target (A125, `ofTarget`: the workspace read, the page's address, a PR's page or its workspace). A target is inside the bot's projects and folders (S83: `keptTo`, `pathIn`), looked at again as an item is marked
done. A PR said as #12 is kept by its URL (two projects may each have one). `cleanLink` drops a link's user info and token-like values; `secretsIn` refuses a secret. Each result has
`brief`, what an agent is given. `botSystem(b, chat)` has it with the rules (`focusSays`, fenced). As a turn ends
(ai.ts, before its answer is said) `focusTurn` keeps a thing the user asked for that the model forgot (`addsItem`: cue
words) and gives a Done: with everything checked its address and count. `against` (bots.ts) is what stands against a
Done: its workspaces (A68), then `focusFact`; a wake-up's and, since, the user's own turn's (`botTurnEnd`) are held by
one follow-up (`holdDone`), and the messenger chat gets the Done: that passed, not the held one. `routeSure` sends a
message that names a target, or a short follow-up that fits one, there with no model; one that fits several is the
not-sure card (the latest, with Never ask me). Its line over the box: Bots.tsx `BotFocusLine`, ✕ is `botThread`'s
`unfocus`.

**A PR that conflicts** (W53): pr.ts `prEvents` tells `prChanges` `pr.conflict` once a head (`Seen.conflictHead`; UNKNOWN,
as after a push, changes nothing; the first scan after a restart only notes it; not while the workspace's own Fix
conflicts, `autoMerge`, sends it to its agent): a bot's alone, no extension's event. bots.ts says it as work still open;
`doneFacts` holds a Done: by it after failing checks; `laki_bot_workspaces` and `laki_state` have `conflict: true`.

**What else holds a Done:** (R179): `standsOf` (bots.ts) also says a PR closed unmerged, a failed setup script, a failed turn, a
plan limit, a spend cap, an agent not started and messages not read yet, and the bot's batches not ended in that chat; a
task's tick (`notDone`) is weighed by the same facts. An ask that isn't yours (a routine, an event, another bot's message, a
workflow's block) is asked about once more in the same ask (`doneHeld`, in `botsWake`) and its second answer is what the
asker gets; still so (`BotSaid.against`): a run ends failed with the fact, never counted to turn its task off, another bot
reads it under the answer, a workflow's log has it. A Stop ends it; the chat taken meanwhile: the first answer, with the fact.
`laki_update_branch` and `laki update <ws>` call `wsUpdate` with `fetch` (the remote's base first; `already`: nothing
new; `lock`: the lock files that came with the base, F89, named by `updatedLine` and the window's *Run setup* notice), a bot's only for a workspace it started (`botScope`).

**What you attach to a bot's message** (R163, `botAttach.ts` `botAttached`, called at one place, ai.ts `aiAsk`, before the
message is queued or said): the box's attachments (`images`, a picture or any file) and Telegram's and Slack's (their path
on a line of the words) are copied into the bot's `artifacts/from/you/<day>/` (0600, 10 a message, FILE_MAX each, `createIn`),
and the turn and the chat have the copies' paths; a picture goes to the model too. Your own message only: an agent's, a
client's or another bot's brings none (a bot's `laki_bot_message` `files` are copied by `filesTo`, the pictures among them
to the other's model). A sandboxed bot reads its artifacts, never `images/_global` or `files/_global`; claude's
`--add-dir` and the sandbox's read list have the turn's own pictures, not the whole `<data>/images`. Refused, nothing said:
a link, a path outside Laki's pastes, one tidied since. The copies stay as the bot's other artifacts do.

**What a bot does now** (U167): each tool call of a bot's turn, as it starts and ends (ai.ts: OpenRouter's `runTool`,
claude's `tool_use` and `tool_result`, codex's `mcp_tool_call`, an ACP agent's `tool_call_update` by its status), is a
record in `daemon/botDoing.ts`: `{ key, ws?, thread?, at, end?, failed? }`, in memory only, the last 3 finished kept a bot
(`BotView.doing`). The rule: a closed list (`shared/botDoing.ts`), never a cleanup. A tool not in it, or another MCP
server's, gives no record; arguments only choose between fixed keys; `ws` is an id the daemon found among the bot's own
projects; no text, path, URL, command, question or result is stored, logged or sent, and the model's words are never read
for it. The window turns a key into words, with the workspace's name or PR number from its own view (masked, 60 letters;
hidden by Recording mode: no name). `botLine` is the one place that picks what a row says. A turn's end drops a call with
no end; an ACP agent that never says one has it dropped at its next words or call. Slack's live line is its own.

**The history of its steps** (U169): every call of a bot's turn, in U167's list or not, is also a record on its own tool
line in the chat (`AiMsg.step`), so it is stored, sent and moved with the chat; no file or RPC of its own. `botDoing.ts`
calls `botSteps.ts` at the same three moments. A step holds keys, ids, numbers and times only (2 KB at most, `fit`): its
key (`other` for a tool not in the list: *Used another tool*), a hash of the call's id, how it ended (`ok`, `failed` with a
reason from a closed list picked by the error's shape, `stopped`, `unknown`), facts from Laki's state (the workspace, its
PR, the diff's numbers, a command's exit code) and how many arguments aren't shown. One exception, on purpose (F284,
`stepSay`): `say`, from Bash's `description` (never its `command`) and Read's, Write's and Edit's file name, one line of
100 characters, paths cut to their last name, nothing where `redact` changes a thing; off with `ai.stepSay` false. A far
client (`chatFar.ts`: `aiState`, `aiEarlier`, `botChats`, the `ai` event over remote access) gets a bot's tool lines by the tool's
name alone, and no `say` or `trace`. A step with no end is `unknown`, never
done: *no result reported* for an ACP agent that says none, *not known: Laki restarted* for one a restart cut (`stepsBack`).
The work it gave (`to`): the ids in the result, kept only where the state says they're this bot's (a workspace's `fromBot`,
a tab's `byBot` or `follows`, its batch, its run); none in the result: the one new workspace or tab of its own, else
*Started, not linked*. Live from the view till its end is written, once, on the step that gave it: `turnEnds` (not a
limit's or an error Laki goes on from), `followHooks.over` (closed, stopped), `checkEnds`, a bot's answer, a batch's or a
run's end; a message still in the agent's queue keeps its step open. `BotSteps.tsx` draws it; another bot's steps open
under its step, three deep, never the same bot twice on a path.

**A task given to another bot** (A110, botWork.ts `taskGive`, bots.ts `botHandWs`) takes along who follows its workspaces:
`ws.keptBy` is the new bot (`by`: the bot that handed it on, not you), the giver's events, messages' turns and joins there
are dropped (`keepDrop`, Take back's too), its spec (in a project the new one may use), `waitOn` and `waitNote` are copied
(`after` isn't). Only a workspace the giver follows now goes, not one archived, hidden by Recording mode, or out of the
other's projects, and none to a bot that is off (it hears nothing); a bot's own give never passes on one you gave it (`keptBy` with no `by`); your click does. Those come
back as `stayed: [{ ws, name?, why }]`. The new bot gets one message: the task, each workspace with where it stands. No
right moves: merge, ship and archive read `fromBot` (ai.ts `mine`).

**A batch's step after another on the same files** (W57, botBatch.ts): `after` (validateBatch's: overlapping
`writeScope`s) has it start from that one's files. As a step someone goes after is done, its worktree is kept as a commit
(`snapNow`: stepTree.ts `treeCommit`, uncommitted and new files in it, its branch not moved; `snap`, `snapBase`); `start` makes
the next one's workspace from it (`baseOf`) and puts HEAD on the commit under it and `ws.base` back (`treeUnder`, as
turnFork), so its diff and Ship are what they'd be had it made them itself; `before` then counts those files as there
already, never its own. Two before it that don't build on one another: `treeMerge` (`git merge-tree`); a conflict fails
the step with the files' names. A failed one before it: not started, the batch held, Retry runs both; one left out (you
took it away, Reduce with the rest): left out too. An SSH host's project: from the branch, as before, said on the step.

**Whose inbox a file told goes to** (A25, S87): `botTell` picks who hears it once: the workspace's owner, else the bot that
waits on that tab (none does: on the workspace's others); the words go to all of them, the files to the owner, else to
the one; two that wait and no owner: refused before anything is copied. Its answer names both (`told`, `inbox`).

**Only its projects** (S86): `botIn` (botLive.ts) is in every lookup of who hears a workspace (bots.ts `ownerOf`,
`followsIn`, so events, standing lines, catch-ups; phone.ts `botQuiet`; the Workspaces tab; a task's board). `botSet` with
other projects drops what's outside them now: `keptBy`, its waiting events, waits and joins there; `fromBot` stays, as
history, and its rights with it (ai.ts `mine`). It's told once, by name.

**A late Done:** (R156): a wake holds the follow it went out for (`sameOf`, by the object: Give to bot and Follow again make
a new one), so an answer to an event of the assignment before neither stops the one you gave since nor gives it a wake back.

**A step's prompt after a restart** (R157): `retype` types a prompt no turn was heard of again (R76), but not one still in its
tab's queue (`promptTyped`: it waits there for the agent): that one goes, once, in its place, and `began` is set as its turn starts.
R180 (`stepBack`, for each running step as `batchesWire` loads them): its terminal lived (core's `adopted`): nothing is typed, and a turn that
ended with no daemon to hear it ends the step now; its tab came back as a new process: claude's and cursor's never begun is typed again (an
ended tab started once first), one whose turn had begun and any other agent's fail, `its agent ended in a restart`, for Retry (not one asked for
its result again, still in the queue, nor one whose finished turn Risk Hold holds: that ends as you keep it); a check cut runs again, on a tab asleep or
ended too (it reads the worktree). A result asked for again (`typed`) behind a message of yours: that one's end isn't its answer.

**A workspace you gave it** (A114, `keptBy`), while given: `laki_update_branch` there (botWork.ts `updateGiven`, before
pr.ts' `wsUpdate`) goes at once at your own message, else as a card (`AiAct` `update`; never ask refuses it, as a merge),
and a conflict's line says which of the two it may do (`event`'s text as a function of its reader); its storage folder is
in the bot's Artifacts, *(given)*, and its chat's pictures (`storesOf`, `mediaRoots`; Recording mode's private ones aren't); its
agent's `scope: task` board is that bot's (mailbox.ts `taskOf`, by `followOf`). Its questions, merge, ship and archive are as they were.

**A task's new workspace** (A117): `laki_new_workspace`'s `task` (a bot's; anyone else's is dropped, core never sees it):
main.ts asks `taskFor` before it's made (unknown or done: refused, nothing made), `botCalled` then `taskMade`: each workspace
goes in the task's `ws`, an open one becomes `waiting` on `agent` (with no agent in it: as it was). Not said, and one task
the same turn added or set (`turnTasks`) has no workspace: the answer's `note` asks, never a guess.

**Its own limits** (A119, shared/botLive.ts `botRoom`): `laki_bot_workspaces` (`botWorkspaces` with `room`; without it the array
other callers read) has `today` (its dollars, `~` with a guess, of its Spend a day), `atWork` (of Workspaces at once) and
`tight` (80% of the dollars, none free). A wake-up's text says it only as `tight`, once a day for each of the two, again after a wake-up that failed (`roomLine`);
its system prompt never has the numbers (they'd break the prompt cache each turn).

**A step tried again** (W63): `botBatchRetry` keeps `tried` on it (how many failed, the last one's `why`, up to 10 files past
its plan, its workspace) beside `retryReset`, still a pure reset; `promptOf` ends with it (`triedSaid`: the try's number, that
fenced as data, "say so and stop"; a PR only that names isn't guessed as its workspace's: wsNew `outside`), a reduce's and a restart's `retype` too; the view's `lastTry` is the row's *Last try*.

**Whose Done check it was** (W68, checkTurn.ts): `checkEnds` passes the turn a check began for; bots.ts (`lasts`) and botBatch.ts
(`checkFor`, in memory: after a restart any check ends the step) leave one alone when a newer turn of that tab ended meanwhile (its own
check, queued by verify.ts' `again`, tells it: as the one before ended, passed or over, when that turn changed nothing (`ends`), and at once when the
project has no check any more). A failed one is told as it was: the newer turn's check isn't run then.

**A PR by its number** (A353, `prRead.ts`, `laki_prs`' `number` with `project`): a bot's commands can't use `gh`: the sandbox hides `~/.config/gh` and the
Keychain (`shared/wrap.ts`), on purpose. The daemon asks instead, with two reads (`gh pr view`, the threads' GraphQL query) and the base branch's check runs (`checkRuns`), so no
token reaches the bot. `botScope` keeps it to the bot's projects by `project`; the answer is redacted and fenced. Comment, label and rerun stay `laki_pr`'s, which ask first. Tested in `test/bot-gh.test.ts`.

**Read-only commands without asking** (A355, `Bot.readOnly`, off by default, set in Laki's window alone; Settings › Permissions at Ask me): `botShell` skips Ask me's card for a command `shared/readOnlyCmd.ts` knows in
full: words of plain characters or whole quotes, `|` between commands of its list, each flag by name; anything else is a no and gets the card. `readsOnly` then takes each path's real one: inside the bot's folders and
projects, no `.env`, git's folder or secret's file (`secretPath`, `showDenied`). It runs in the same sandbox with the system's `PATH` and a bare environment, never in the background, its output through `redact`, a line in
Activity each time. A program is added there only when it can't write, run another one, print the environment or wait for ever (so no git, find, awk, sed). A CLI's own Bash tool (claude's) asks as before.
`resources` has `top`, the Mac's busiest processes by name (`laki_health`'s `mac`). Tested in `test/bot-readonly.test.ts`.

A341: `vaultHeard` (after `botHttp`'s last answer): the secrets that request carried, refused there (401; 403 the second in a row, counted in memory; never a 404, nor a 403 that says it's a rate limit): `refused` on the entry, cleared by a 2xx there or
a new value (one typed since the request left isn't judged by it). `vaultRows`: health.ts' rows, that and `ends` within 14 days; their `link` opens `laki://bots/<id>?tab=vault`.
