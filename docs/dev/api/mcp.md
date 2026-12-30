### MCP

`src/cli/mcp.ts`, `laki mcp`: JSON-RPC 2.0 over stdio, a message per line (`initialize` echoes the client's
protocol version; `tools/list`, `tools/call`, `ping`, `resources/list`, `resources/templates/list`, `resources/read`,
`prompts/list`, `prompts/get`; notifications get no answer, other methods -32601; `notifications/cancelled` aborts
that request's daemon calls, through conn.ts `rpc`'s signal (a laki_alert's card goes with its socket), and sends it no
answer). Each listed tool carries a `title` and MCP's
annotations (`readOnlyHint`, `destructiveHint`, `openWorldHint`, all said: shared/tools.ts `mcpHints` of a `Tool`'s required
`title`, `does` and `world`); an extension's tool is never read only, destructive by MCP's default, open world. A tool
marked `does: 'read'` calls only gates.ts `READ_METHODS` (test/read-tools.test.ts reads each one's `run`: a write there fails it).
`laki_state` (A60, tools.ts `state`, `stateLines`): `project` and `ws` (an id or a name), `status` (running, waiting,
idle, exited: only tabs so, and the workspaces with one) narrow it; MCP's answer (Laki AI's claude and codex too) is
the JSON as ever; `full: false` (Laki AI on OpenRouter or an endpoint by default: ai.ts `toolsFor`, whose results are
cut at `TOOL_TEXT`) gives a line a workspace with its tabs inline (name, id, agent, status, the last answer's first 120
characters, fenced), the newest at work first, as many as fit `STATE_FIT` (3,800), then *shown n of m*; `full: true`
the JSON, its `max` 20,000 so it isn't cut at 4,000.
`tools/call` (`toolCall`): a read tool's object answer (`laki_state`, `laki_wait`) is `structuredContent` too, beside
the same JSON as text (a text answer, `laki_diff`'s, text only); `laki_wait`, `laki_browser`, `laki_ask` and (A74, `SLOW`, an old name by `toolNow`'s) `laki_ask_agent`, `laki_ask_bot` (A291: `botAsk` with the CLI's rules, listed in an agent's tab alone, `tabOnly`; its answer fenced),
`laki_consult`, `laki_alert`, `laki_show` and `laki_secret` called with `_meta.progressToken` send `notifications/progress` (that token, progress 1, 2, …) every `PROGRESS_MS` (5 s;
`LAKI_MCP_PROGRESS_MS` tests') until the answer, never after it (test/mcp.test.ts).
Elicitation (`elicit`): a client whose `initialize` declares `capabilities.elicitation`, outside a Laki tab (no
`LAKI_TAB`; not Laki AI's or an extension's permission server), gets an `elicitation/create` (one sentence naming the
object: `elicitWhat`; a schema of one boolean, `allow`) before a `does: 'delete'` tool runs (its `asks` narrows it:
laki_reminder's rm, laki_notes_write's replace, laki_memory_write's change); the daemon is called only on accept;
decline, cancel or no answer in `LAKI_ELICIT_MS` (120 s; then `notifications/cancelled` for it) is an error result,
nothing done. A client's answer is a message with that id and no method. A convenience, not a gate: the daemon's own
gates and asks are the same after a yes (test/mcp-elicit.test.ts). Resources: `laki://ws/<id>/diff` (the
`laki_diff` tool's `diff`, cut at 200 KB with a note), `laki://ws/<id>/plan` (its tabs' plans from `state` as a Markdown
checklist, `planMd`), `laki://ws/<id>/shared` (A66: its board of facts, the `laki_shared` tool's list, as Markdown; A72: listed beside diff and plan, where the workspace has a board: not an SSH host's, Terminals or Browsers), `laki://project/<id>/memory` (the `laki_memory` tool's): listed for `$LAKI_WORKSPACE`'s own in a tab,
every live one otherwise (a trusted client's `state` keeps to its projects); read through those same calls, so their gates
hold (Recording mode's `hiddenNo`: `diff` is in `RECORDED` with `turnList` and `turnDiff`). A28:
`laki://project/<id>/spec/<slug>` (a spec's README.md, else a brainstorm's of that slug, through `planList` and `planFile`)
and `laki://ws/<id>/artifact/<name>` (a text file of its storage folder, its path escaped, through `artifactRead`: `..`,
a link, `.laki-secrets`, a binary and one past 256 KB refused), the newest 100 of each listed, completed by `{slug}` and
`{name}` (`context.arguments.id`: of that one); never a trusted client's (no scope has them). Subscribed to: their times
by a look every `LAKI_MCP_WATCH_MS` while one is (`pollFiles`), one update for any saves between two. Prompts: `templatesFor`
(Settings' and the caller's project's), `promptArgs` (prompt, then each `{{name}}` that isn't a date), `prompts/get` fills
with `templated` as the new-workspace page does, one user message; read-only (`test/cli-more.test.ts`). Live (`watch`,
`test/mcp.test.ts`): `capabilities.resources.subscribe`; `resources/subscribe` and `unsubscribe` take a workspace's diff,
plan or shared facts (memory refused); while one is subscribed, `follow` long-polls `viewTick` (never starts a daemon) and, as its
`seq` moves, `look` reads the view (one that couldn't, the daemon too busy for the ping's 1.5 s, is taken again after `WATCH_MS`, `watch`'s too: the `seq` moves once, and `follow`'s first answer after a daemon that didn't is looked at as well; 250 ms at least between looks; a daemon without `viewTick`: a look every
`LAKI_MCP_WATCH_MS`, 5 s, as before) and sends `notifications/resources/updated` when one's mark changed (the plan's `planMd`, the shared board's `version` (A72: mailbox.ts' set or rm calls `changed()`, so `viewTick` moves), the diff's `stat` but conflicts, with its `fp`: a mark of the diff's content, so an edit
that keeps its numbers is told too) and `notifications/tools/list_changed` when `extNames(extTools())` did (since
the client's last `tools/list`): A5, `watch` long-polls `viewTick` `on: 'tools'` (core.ts: a number that moves only as
widgetTools.ts `toolsKey` does), a look as it moves, a trusted client's scopes as each 20 s wait ends; no daemon, or one
without `viewTick`: a look every `LAKI_MCP_WATCH_MS` (5 s). `listChanged` advertised for every client but a trusted one
(no extension tools). `completion/complete` (A5, `completions: {}`): a template's `{id}` (the workspaces and projects
`resources/list` has), a prompt's `project`, `workspace`, `branch` and `base` from the view (the caller's first), by
the typed start, 100 at most. Each tool is
one or two `rpc` calls (`shared/tools.ts` `tools(rpc)`: Laki AI passes the daemon's own); none deletes, archives or ships.
`laki_wait` (A5) is `laki wait`'s `waitTabs` (`state` every 3 s until no named agent tab runs or has a queue), capped at
4.5 minutes a call, under a client's MCP_TOOL_TIMEOUT (5): `timedOut` and *still running* past it. The CLI's own (A4):
usage.ts `FLAGS`, each command's options read off its USAGE lines (`EXTRA` in main.ts for a few it doesn't list), and
`TEXT_AFTER`, where a free-text command's words start; `laki version` (A9: shared/version.ts' `VERSION`, the build's
`__VERSION__` or package.json beside the source; `ping { caps: true }`'s `version` for the daemon's) and `laki doctor`
(`doctor`'s fields as ✓ ● ✗ lines with a fix each: `types.ts` `doctorRows`, `doctorText`). R6: `laki doctor --bundle [--out f]`
(`diagnostics`, core.ts; FROM, refused for an agent's caller (`notAgent`), REMOTE_NO and ANSWER_NO): the version, build,
API, OS, node and Electron, `doctorText`, R9's daemon.log of the last 24 hours by shape (`doctor`'s `logs`: shared/logSummary.ts `summarizeLog` over its tail, on demand: placeholders for numbers, addresses, ports, ids and paths, "N more in the last minute" folded in, the top 5, 100 or more ● and a doctor row; `laki doctor` prints them too), each agent's `--version`, counts, the Labs on, `tailOf` daemon.log and app.log's
last 200 lines, all through `diagRedact` (shared/secrets.ts, `laki logs`' too: the home folder as ~, `SECRETS`' shapes, 48+ hex characters, `NAME=value`,
what's before a URL's @, JSON's prompt/text/message…, `--prompt`, an alert's words). Help's head, About and ⌘K's *Copy
diagnostics* (panels.tsx `CopyDiagnostics`) copy it. The daemon's uncaughtException and unhandledRejection (main.ts)
count in `troubled`: the view's `trouble { n, last, at }`, the app's bar (Copy diagnostics, Restart the daemon: `shutdown
{ keep: true }`, ×: until the next one). A hung daemon: its event loop watched by a 100 ms ticker of its own (main.ts, every 2 s; not `monitorEventLoopDelay`, whose `reset()` lost a block it hadn't ticked for yet:
a tick more than 2 s late is one log line with how long and the API methods running or begun meanwhile, `running` and
`begun` around `call()`, at most once a minute; `LAKI_TEST_BUSY=<method>` makes that method spin 3 s, restart.test.ts);
the app's main pings it every 5 s while a window is open (2 s to answer, any answer counts), conn.ts' `pingStep`: 3 misses
in a row send the window `daemon-hung` (each miss after; the next answer clears it), its bar *The daemon isn't
answering* with Restart the daemon (main's `daemon-restart` with `hung`: SIGTERM, then SIGKILL after 5 s; *your
terminals stay* only with the pty host on and running) and Wait (hidden until it answers and stops again). No restart of
its own, nothing in headless mode. Its `state` (also `laki ls --json`, which the skill has agents
run) leaves out settings, projects' config, queued prompts and remote access's link: an agent's transcript keeps them. stdout is the protocol's, so the daemon starts at the first
tool call (`ensureDaemon`), never before. The caller (M5): main.ts' `whoCalls`, for every local client, its Origin or not (`/rpc`'s
`req.socket`, a WebSocket's `local`; not remote access's page, whose Origin takes only its own token: `tokenOk`) and the
`FROM` or `CALLER` methods, asks `core.tabOfPeer` (the socket's other end by `lsof -iTCP@127.0.0.1:<port>`, its parents by
`ps`; on Linux `peer.ts`' `procPeer` and `procParent` over /proc; to a live session's PTY, else (#14: a double fork) the tab whose PTY is its terminal, `ps -o tty=`, one call; then a shell tab's `treeAgent`: every process under it by one `ps -Ao`, an agent among them makes it an agent's, with no window too; once per connection, `peerOf`, as
a method first needs it, a WebSocket's as it opens; `/usr/sbin/lsof` and `/bin/ps` by path: a daemon with no PATH; the
app's window comes with the app's token and isn't looked up (S1, below); the daemon's own process, `laki serve`'s, and
its children are yours) and puts that tab in `from`
or `caller` over what the env said (`wsNew` and `wsFan`, both `CALLER`: `byCaller`'s `from` is the found agent's workspace,
else a non-blank one the RPC says (`saidFrom`, `tabNew`'s too), else none; N14: `from: ''` skipped `agentNoCmd`, `cloudCheck`
and the agent's mark; `wsFan` checks each preset's `agentNoCmd` before any worktree); a process in no tab with a terminal
of its own: the env's (yours); one in no tab with no terminal (S1), none at all, or the client gone
before the answer: refused, `core.WHO` (fails closed; daemon.log says which). `scheduleSet` from an agent saves it off,
`scheduleRun` and `flowAnswer` refuse one (`notAgent`), `agentNo` refuses `AGENT_NO`'s (`widgetToolAnswer`, `aiAnswer`,
`answer`, `widgetFileSave`, `remoteStart`, `memoryCompact`, `prReview`, `prComment`: gh posts them as you; `prAct` approve, close and merge too (S3: a merge puts code in the base unread; `wsSet`'s `autoFix`, `autoReview`, `autoMerge`, `autoLand` are the user's as well); `shutdown`, `laki stop`; `checkAgain`, `checkStop`; each one in `FROM` or `CALLER`, checked as the daemon loads, and `notAgent` reads `from` or `caller`: a `from` the RPC says alone was an agent's to leave out), `projectTrust` with a `hash`, `projectSet` with `config` or
`memory` and `memoryAdd` `auto: false` (`--mine`) (N15: what runs in every new workspace, and the list every agent starts
with; an agent adds learned ones, `by` its found tab), `settingsSet` changing a `REMOTE_KEYS` setting and `input` into a tab that
asks something (`core.asking`); a sandboxed agent's (`boxNo`, `core.boxedCaller`: its tab's `sandboxed`) `tabNew`, `wsNew`
and `wsFan` start sandboxed (`sandbox: true`; `false` refused, an agent with none refused by `modelCheck`), and a shell tab
or workspace, `run`, a `send` or `input` into anything but an agent's tab, and a `!` line (claude's and codex's command
mode) are refused; and `send`/`screen`, `input` (as a send), `tabNew` with a `prompt` (as a send, `target` *a new agent tab*) and a WebSocket's `attach` (as a screen) into
another workspace's tab ask, and `widgetEmit` with another workspace's `ws` (`emit`: its `target` the event, `text`
its data) (`crossAsk`: widgetTools.ts' `answered`, a `toolAsk` with `cross`, `from`, `to`, `target`, `text`;
App's dialog and notification; `always`: `crossOk`, in memory; a send or screen of a workspace whose `from` is the
caller's (a worker it started: laki-orchestrate's) doesn't ask: it wrote that prompt anyway). `state` gives each project's `groups` (its seps' names) and `groupTemplates`
(a group's prompt template by the group's name), and each workspace's
`group` (the sep above it, `rowsOf`); `laki_new_workspace` `group` (a name, any case, or an id: `groupOf`, refused
when there's none of it) is `wsNew` `place`, its template the one used when none is given (one still in `kit`'s
templates), and Laki AI's `SYSTEM` has it pick the group that fits (`shared/tools.ts` `groupRule`: by what the names
mean, a general one last, none when none plainly fits; the laki skill's `laki new --group` too). Each workspace's
`related` and `from` too; `laki_new_workspace` `link` is `wsNew`'s, and `tools(rpc, from)`'s `from` (the CLI's
`$LAKI_WORKSPACE`; the daemon drops its own at start, so Laki AI's have none) its `from`. Tested in `test/cli.test.ts`.

More of `agentNo` (teardown S1–S11, `test/agent-gates.test.ts`): `input`'s `data` and `send`'s `text` must be strings for
every caller (`text()`: the gates read `String(x)`, node-pty writes an array as bytes); `wsRm`, `projectRm` and
`scheduleRm` from an agent ask in the app (`rmAsk`: a `toolAsk` with `cross: 'remove'`, once only; a worker the agent
started itself is its own to delete; no window: refused); `fileWrite`, `fileNew`, `fileUndo`, `hunkUndo`, `hunkRedo`
(`FILE_EDITS`) only in the agent's own workspace and never under `.git`; `tabClose` only its own workspace's tabs;
`tabSet` only its own tab; `shareStart` never; `openIn` with a `file` in its default app or a browser (`BROWSERS`,
`fileApp`; S7) never (a page it wrote would run outside Laki); `tunnelStart` asks in the app (`exposeAsk`: a `toolAsk`
with `cross: 'expose'`, who and how long shown, once only) unless the project has an `expose`, which remote.ts'
`exposeRule` holds every caller to. A sandboxed agent (`boxNo`) is refused the file edits and the removes outright. An agent's
`projectSet` and `wsSet` are allow-lists too (E27, `AGENT_PROJECT_OK`, `AGENT_WS_OK`; a field in no list is refused, and
`test/settings-gates.test.ts` fails on it). `settingsSet` is an allow-list (`agentSettingsNo`): it may change only gates.ts' `AGENT_SETTINGS_OK`, how Laki looks and
is laid out (theme, fonts, accent, corners, density, glass, icons, the sidebar's and the rail's rows and buttons, where
the tabs are, the status bar, saved layouts, the Reader's switch); any other key that differs from the saved one is
refused through `notAgent` (so it's in the workspace's agent log), one sent back unchanged goes through, and a key
nobody listed is refused too. `AGENT_SETTINGS_NO` names the rest of the Settings type, each the user's on purpose (Global
memory, `flowVars`, `storageDir`, `worktrees`, notifications, `voice`, `ai`, `readerTools`, `keys`, `cmdKeys`, the global
answer keys: `allowOn`, `allowKey`, `denyOn`, `denyKey`, `talkOn`, `talkKey`, in `REMOTE_KEYS` too; scheduled runs'
limits, `labs`, `workflows`, `turnsKept`…); `test/settings-gates.test.ts` (no daemon) fails on a Settings key in
neither, and `test/docs.test.ts` holds SECURITY.md's paragraph to them. The call's own keys (`from`, `caller`,
`byClient`, `now`, `touchTicket`, `cid`: `CALL_KEYS`) are no setting. Recording mode (S7): `state` from an agent,
Laki AI's (`aiRpc`) and the state a WebSocket of an agent's process or remote access's page gets go through types.ts'
`recorded` (no private workspace, its tabs, nor a private project), the other events such a socket would get go
through `isHiddenEvent` (one naming a private workspace by its `ws`, `tab`, `project` or a notice's `to`: not sent;
main.ts `opened()`'s `send`), and `turnList` and `turnDiff` refuse an agent a
private workspace that isn't its own (`turnsSeen`); `whoCalls` looks the caller of those three (`RECORDED`) up only
while that mode hides something.
