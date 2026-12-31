### Messages between agents

A66: mail and shared facts (daemon/mailbox.ts). An agent's `send` to an agent tab (`core.tracked`, or one a shell hosts: `shellAgents`; R81: into a terminal
of its own workspace it goes as typed, a command, no mail and no signed head) gets an id (`mailPut`: `m` and 8 hex; A78: the newest
500 kept in `<data>/mail.json` (0600, writeAtomic, DATA_SECRETS), each redacted and 64 KB at most, with its recipient's
and sender's workspace, so a reply by `re` works after a restart; core's `dropWs` drops a removed workspace's (`mailDrop`);
the window's Info › *Team mail* reads `mailList {ws}` (API 392, cap `mail.list`; agents refused; Recording mode: a
private workspace's none), loaded again on the `mail` event), named in its signed head (fence.ts `fromAgent`: *(message <id>, re
<id>)*, `agentSaid` reads both: the Reader's *answers <id>*) and in `send`'s result (`sentLine`: *sent (message <id>)*).
`send`'s `re` answers one the sender got, else it's refused. A289: `inbox` gives the unread 20 and 32 KB at a time (`more`), marking only those read; `show` one by its id, `before` an older page of `all`. `inbox` (laki_inbox): the caller tab's unread, marked read
as listed (`all`: its 20 newest; `id`: one, for a reply's sender). R342: one the user takes out of the tab's queue before it's typed in
(`clearQueue`, `queueSet`: `followQueue`'s `followHooks.taken`, by the ids in the signed heads, `saidIds`) is `gone` (`mailTaken`): not unread,
in `all` with `cancelled`, *Cancelled* in Team mail; moved, edited or merged it stays, put back (Undo) it's mail again; laki_inbox's `re` and `text` send the reply. `shared`
(laki_shared; agent `own`: its own workspace's or a worker's, rpcGates' `OWN_READS`): a board in Laki's data folder,
`<data>/shared/<ws>.json` (0600; S67: not the storage folder, which its agent writes, where a forged author of *you*
would pass as the user's; a bot's set is *bot <name>*; one there from before is moved once, its *you* now *unknown*; read `O_NOFOLLOW`, 64 KB at most
before it's parsed; core's `dropWs` removes it), list, get, set, rm; 64 keys, 64 KB; `version` moves with each change, a set or rm given an
older one is refused (*stale*); each change a `shared` event, Info's *Shared facts* loads it again (`CAP_SINCE.shared`).
A334: each fact keeps who wrote it (`tab`: the daemon's own word, never shown) and at which version (`v`); an agent's or a bot's set or rm
over one it neither wrote nor read since (`reads`: its list, its get of that key, in memory) is refused, with who, when and the value,
unless `replace` or `version` says it knows; yours never is. `ifFree` answers `taken` (`mine`, `gone`: its author's tab or bot is no more).
W55: `scope: 'task'` is a bot task's board: `<data>/shared/~<bot>~<thread>.json` (`''` for the main chat; no workspace id
starts with `~`), the same limits, versions and marks. `taskOf` says whose on every call: an agent's by its workspace's
`followOf` (`keptBy`, the bot you gave it to, first, else `fromBot`, the one that started it: given to B, `--task` is B's board; none: refused; with `ws` or `task` said: refused), a bot's by the chat its turn is in (`byChat`, main.ts' word),
the window's by `task { bot, thread }` (API 427, `CAP_SINCE['shared.task']`, Bots.tsx `TaskFacts`: read, Delete). A bot that only messaged its agent changes nothing. Each fact
keeps its author's workspace (`ws`): named in its fence, and hidden from the others while Recording mode hides it, whose
own agents are refused meanwhile. bots.ts `taskLine` ends a wsNew prompt with a line on it when another live workspace of
the task is there. Gone with the bot or the thread (`taskDrop`), or 30 days after its last workspace (A335: `taskLeft` in core's `dropWs` puts `quietAt` in the file; `boardsTidy`, hourly in `storageTidy`: its bot told on day 27 with the keys' names (a closed thread's in the main chat, which can't read that board: it's told to ask you), a get, set or list of a bot's or an agent's starts the days again, a workspace that joins stops them, a bot that can't hear (off, paused, resting, over its spend, at its plan's limit) waits, and one told over a day past its date is told again; past 50 a bot's quietest go first; the window's `boards`, `clear`, `unclear`); a backup and the
sandbox's deny take the whole `shared` folder, these too.
F76: `laki inbox [--all]`, `laki inbox reply <id> <text>` and `laki shared [list|get|set|rm] [--version n] [--ws]` (Pi has no
MCP) make the same calls with `from: caller()`; the workspace: `--ws`, `$LAKI_WORKSPACE`, else the folder's (`wsHere`).
S67: what the tools hand an agent of another's words is fenced as data (tools.ts `outside`): laki_inbox's each `text`
(`mailSaid`, laki inbox's too), laki_shared's each `value` (`factsSaid`; the CLI's when the daemon says `toAgent`; the user's said as such), laki_memory's `learned`; ids, senders, re and version stay plain.

A65: `laki ask` (shared/tools.ts `askAgent`) keeps an agent's open ask in the daemon (askWaits.ts `askWait`: asker tab →
target tab, until its end or its minutes; one that would close a cycle, B asking A while A waits on B, is refused
before anything is sent), reads its target alone (`askNow`: status, last answer, queue, its question) each time the
view moves (`viewTick`'s long poll, not the whole view every second), and returns at once when the target waits for
the user: *(<target> is waiting for the user: <its question>; your question is queued for it…)*.

A64: a `send` between workspaces of one family (main.ts `familyOf`: a lead, the one a workspace's `from` names, else
itself, and every unarchived workspace it started) needs no card (`crossAsk` returns after `hiddenNo`, so Recording
mode still hides a private one); another family's still asks. A project's *Messages between agents* switch off
(`Project.teamMessages: 'ask'`, projectSet's `teamMessages`, `family` unsets it) makes a family ask too, a lead's own
to its worker excepted (never asked, as before). Only `send`: a screen or an event across still asks.

S63: a `send` whose caller is an agent's tab (core's `agentTab(from)`: the daemon's own reading of who calls, never a
`from` it typed) is rewritten before it's typed or queued (main.ts `send`): shared/fence.ts `fromAgent`, *[Laki] From
agent <its tab, @alias first> in <its workspace>, not from the user:* and its words fenced, so the agent that gets it
never takes it for the user's. The queue (`tab.queue`) keeps it signed. The Reader shows such a message (`agentSaid`) as
the sender's: *From <tab> in <workspace>* over its words. laki ask's `askAgent` finds its own question in a queue signed
or not. The user's own sends, a bot's (`byBot`) and a trusted client's go as they are.

R165: with no mode said an agent's message goes into the running turn of an agent that takes one (`soon`, [interrupts.md](interrupts.md)),
else it's queued; the answer says *joined its running turn*, or queued and why. `mode: "queue"` waits for the turn's end.

A106: `laki_send` takes `targets` too (12 at most): each found from one `laki_state` read before anything is typed
(shared/tools.ts `agentIn`: a workspace's one live agent; several are named for the model to pick, none is said), then a
`send` each to its tab id with `agent: true`, never a shell nor a new tab; the ones that got nothing first in the answer.
`laki_run` is for commands: a workspace with an agent is refused (`runMany`), so its text never reaches a shell, by a card
or by a bot's Never ask me; an agent's tab id still gets it as a message. What's meant for an agent typed in a shell
(`runs`, or the scan's `shellAgents`) is looked at again as it's sent (core.ts `shellAgentNow`, a `ps`): ended, it's
refused, or its shell would run it. `laki_new_workspace` answers with `agent_tab`. `test/bot-send.test.ts`.

**Whose answer an ask gets** (R155): `askNow` with the ask's own `text` (and `after`, when it was sent) says `went`: typed
in, with the tab's last answer by then (queue.ts `wentIn`: the last 20 messages typed into it, in memory), or `null`: not.
Out of its queue and never typed in (taken out, changed there): the ask ends with an error, never with the answer of the
turn under way; typed in: the answer that isn't the one before it. Moved in the queue, it's the same one.

**One agent named twice** (A124): laki_send's `targets` and laki_run's `tabs` are resolved first; two names of one tab (its
workspace, `<ws>/<tab>`, its @name) are one `send`, its answer said for each (tools.ts `once`).

F110 (`history.ts` `historyFind`): an agent's search of its project's past chats, by `Project.chatHistory` (`projectSet`, the user's, on
the Mac: `AGENT_PROJECT_NO`, `remoteNo`). The project is the caller tab's (`agentTab(from)`). `chatSearch`'s second argument (never an
RPC's) keeps it to that project, leaves the caller's chat out, redacts before it matches and cuts, and neither stops your search nor
is stopped by one. `pastSaid` (shared/tools.ts) fences each hit for MCP and the CLI. `HISTORY_NOTE` is told at an agent's start only
while it's on.

A285: each open ask is an edge of its own (`waits`: asker → id → target and its end), so a second one hides none; `askWait { on: true }`
gives the id, `{ on: false, id }` ends that one (none, an older laki: all of the tab's), and the look for a cycle walks every live edge.
A284: `askFor` is `askAgent` with a `state` when what came isn't the agent's word (`queued`, `started`, `silent`, `limit`): `laki ask
--schema` never checks one nor follows it up (exit 2). A287: `waitState` is laki wait's rule: asking the user, then stuck, then running (at
work, or idle with a queue); `Waited.queued` is what stands behind a question, `waitSaid` laki_wait's line.
