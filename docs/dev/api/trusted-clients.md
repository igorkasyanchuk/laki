### Trusted clients (T1)

S1 refuses a caller in no tab with no terminal (`core.WHO`): an app's MCP server, a launchd job. A trusted client is
such an app with a capability of its own: a token that names it and says what it may do, where the peer check can't.

- **The store.** `src/daemon/clients.ts` (no core import): `clients.json` (0600) holds each client's `id`, `label`,
  `scopes` and the SHA-256 of its token; the token (`lakic_` and 32 random bytes in hex) is written once to
  `clients/<id>.token` (0600, the folder 0700). `clientOf` hashes the bearer and compares in constant time
  (`timingSafeEqual`); `clientMint` makes or rotates (same id, the old hash replaced), `clientRm` revokes (entry and
  file gone). Every call reads the list in memory: a revoke holds at once.
- **Bound** (T13). `clientAdd`'s `bind` (or `clientAnswer`'s, the card's *Allow, bound to its program*) mints it with
  `bind: true`; main.ts' `clientBound`, first in `clientCalls`, finds the caller's pid (`core.peerPid`, once per
  connection) and `progOf` it (lsof's first `txt`, `/proc/<pid>/exe` on Linux; `codesign -dv`'s TeamIdentifier, cached
  by path and mtime). `bindCheck`: the first program binds it (`bound { path, team?, name }`), then path and team must
  match, else refused (`clientLine`: one line in its log) and one notice per program (`alertShow` with Revoke and Allow
  this program, the Mac's choices: `remoteNo` refuses them over remote access). No program found: refused. A rotate keeps
  its program; `--bind` binds it anew. A shared interpreter (`SHARED`: node, python…, bun, deno, ruby, sh, bash, zsh)
  gets `script` too (`scriptFrom`: its first argument that isn't a flag, from `/proc/<pid>/cmdline` or `ps -o args=`;
  inline code none), shown only, never compared: on the notice (with a warning that Allow binds the interpreter), the
  rotate card and Settings (`bound.script`, `lastScript`: `clientSaw`, each bound call's; `sharedInterpreter` in the
  list).
- **Who mints.** `clientAdd` and `clientRotate` (`FROM`, `AGENT_NO`, `REMOTE_NO`, `ANSWER_NO`) refuse a `from` with a
  tab (whoCalls': any tab, a shell's too: an agent may type there), then `clientAsk`: the event `clientAsk { req, what,
  label, scopes, file }` to the app's windows only (as `termAsk`), held `TERM_WAIT`; `clientAnswer` (the app's token only,
  checked in `call` before anyone is looked up, as `termAnswer`) answers it, then `clientDone`. No window: refused at once.
  A client's own token can't call them (no scope has them), nor a tab's token (whoCalls finds the tab), nor remote
  access. App.tsx shows it on the tool ask's card (no Allow on the notification). `clientRm` asks nothing (it only takes
  away); `clientList` is yours (`AGENT_NO`). A rotate whose client was revoked while it waited is refused at Allow;
  `clientFind` refuses a name that is one client's id and another's name. Settings › Security › Trusted clients (SettingsClients.tsx) lists them, with Rotate, Revoke and its log.
- **Its log (T12).** `clientLog.ts`: every call of a client's, from `clientLine` (main.ts): when, the method, the target
  its method names (`CLIENT_WS`' parameter: a workspace, `ws/tab` or a project id), ok or the refusal's first line;
  never a message's text, a prompt or a screen. A read (`CLIENT_READ`) folds into one line per method and target per 5
  minutes, with `n`. The newest 2,000 per client in `<data>/client-log/<id>.jsonl` (0600; appended, rewritten whole
  when cut back or after a fold, at most every 5 s); gone with `clientRm`. A `lakic_` token nobody has: `unknownToken`
  (today's count, the last time, its caller once `peerWho` says), never the token. `clientLog { id?, refused? }`
  (`FROM`, `AGENT_NO`, `REMOTE_NO`, `ANSWER_NO`, no client's: the user's) gives `lines` (newest first) and `unknown`;
  `clientList` adds `today` (calls today). `laki client log <name> [--refused]`. Settings › Security's *Show its
  workspaces* is the sidebar's filter `Find.client` (its unarchived workspaces picked: the picked rows' bar archives them).
- **Recipes.** `src/shared/clientRecipes.ts` (pure): `RECIPES` by id (`mcp`, `raycast`, `launchd`, `shortcuts`, `script`),
  each a title, its `scopes` (create and send at most; `script` none) and `make({ tokenFile, lakiBin, name, home? })` →
  `{ files?, snippet, steps }`, paths shell-quoted (`shq`) or XML-escaped, the token's file only. The CLI's `--for` (an
  unknown id: `recipeOf` names them) sends the recipe's scopes to `clientAdd` when `--scopes` isn't given, then prints
  `recipeText` with `laki` as found on PATH; `laki client show <name> --for <id>` reads `clientList`'s `file`; `--write
  <dir>` saves the files there (nothing else is written). Settings › Security's *Copy config for…* builds the same with
  `cliState`'s launcher (`test/clients.test.ts`).
- **Expiry, use, limits (T9, T11).** A token lasts `EXPIRE_DAYS` (90) from its making or rotate (`clientAdd`/`clientRotate`'s
  `expires`: `30d`, a number of days, or `never`, which the card then offers as *Allow, never expires*: only that pick
  makes it so; `clientAnswer`'s `never`). One past its `expires` (a record from before: `at` + 90 days) is refused in
  `clientCalls` before anything else, naming `laki client rotate`. Each call sets `lastAt` and `calls` (`clientUsed`:
  in memory, clients.json written once a minute at most). `limits` (`Limits`: `wsPerHour` 10, `agentsAtOnce` 3,
  `sendsPerMinute` 50; `--limits ws=…,agents=…,send=…` at add or rotate, a rotate keeping its own unless named; the
  card says them) are `clientLimit`'s, after the scopes in `clientNo`: `wsNew`, `wsFan` (each fanned agent) and an
  agent's `tabNew` against a sliding hour and against its agents running or waiting in its own unarchived workspaces
  (`ws.client`, read from the state each time, so a restart keeps it), `send` against a sliding minute
  (`LAKI_CLIENT_SEND_MS` in a test's daemon); counted as a call is let through. A refusal names the limit and when it
  frees; daemon.log once a minute per client, and `clientQuiet` (a toast in the window) the first time in an hour. Reads
  aren't limited. `clientList` adds `daysLeft`, `expiresAt`, `unused` (no call in 30 days), `limits` and `use`; a token
  ending within 7 days is a `clientQuiet` line once a day as a window connects.
- **The CLI.** `src/shared/conn.ts` reads `LAKI_CLIENT_TOKEN_FILE` (wins) or `LAKI_CLIENT_TOKEN` once and deletes both
  from its env (and the daemon and the app's main from theirs), so nothing Laki starts inherits them. `asClient()`: none
  with `LAKI_TAB_TOKEN` (the tab wins; a note on stderr once) or in the app's main (`appMode`). A 401 with it throws the
  daemon's `CLIENT_GONE`, never retried with daemon.json's token; `alive()` takes `CLIENT_GONE` as running, so
  `ensureDaemon` starts no second daemon for a revoked client; an unreadable file throws before any call.
- **The daemon.** `/rpc` only (never the WebSocket, never remote access's Origin): `clientOf(bearer)`; a `lakic_` token
  it doesn't know is a 401 with `CLIENT_GONE`. `call(…, client)` drops any `byClient` an RPC says, then
  `clientCalls`: for `FROM`/`CALLER` methods `core.peerTab` (peerInfo's tab; throws only when the process can't be
  found: `WHO`); a process in a tab is that tab's call (`whoCalls` as any other: S12's rule, a token read out of a file
  names its reader); else the client: `from` and `caller` dropped, `byClient` its id, and `clientNo`.
- **Scopes, on the agents' rules** (`clientNo`). A client's call is held by what an agent's already is, a scope lifting
  one named refusal, so a rule is written once and a method safe for agents is safe for clients. First the method:
  gates.ts' `clientMethod(method, scopes)` (pure; `test/client-gates.test.ts` runs it over every method in `test:fast`):
  the reads (`CLIENT_READ`: `ping`, `state`, `clientWho`, `screen`, `diff`, `wsStat`, `wsPeek`), else its scopes'
  (`CLIENT_SCOPE`: `create` `wsNew` `wsFan` `tabNew`, `send` `send`, `cmd` `run`, `remove` `wsArchive` `wsRm`, `ship`
  `ship` `prAct`; never an `AGENT_NO` method, `shipDraft` included), else no. Then what the call says:
  - without `cmd`: a command of its own (`core.ownCmd`: `--cmd`, `custom`, a command profile; a shell tab is fine, it
    can't be typed into), a terminal's screen or send, keys without Enter, and `bangNo` (boxNo's own: editing keys and
    other controls, C1's too, which `noKeys` strips before typing, then a `!` line);
  - without `yolo`: an agent that never asks (`core.startsAskless`: its pick, else its profile's mode or flags; per
    preset for `wsFan`), `sandbox: false`, a send into a tab whose agent never asks (`core.tabNeverAsks`: its start's
    mode or a switch to Bypass since);
  - never: `force` or `allowSecrets` on any method (by the parameter, as `core.gated`'s "never overrides a gate"),
    `codespace` (billed), `forkOf` or `resume` (a chat by its id, claude's `--resume`: any project's, a hidden one's too;
    no tab says whose).
  - An ask is never a client's to answer: `agentSend` sets `agent` on a client's send to an agent tab, so `core.send`
    refuses one that asks (unless `whenIdle`) as it types; into a terminal (`cmd`) not while its agent asks
    (`core.asking`). A client's `steer` and `vars` are dropped. A refusal names the scope it takes.
- **What a call names.** gates.ts' `CLIENT_WS`: per client method, the parameter its handler reads for its workspace
  (`id` for `wsPeek`, `wsArchive`, `wsRm`; `ws` for the rest; a send's or screen's `target`; `wsNew`'s and `wsFan`'s
  `project`), so `--projects` and Recording mode check the workspace acted on (a `ws` beside an `id` is no decoy);
  `clientNamed` resolves only that one. main.ts throws as it loads when a client method isn't in it.
- **Projects.** `--projects` (`clientAsk`'s `projects`: ids, names or paths through `findProject`; `all` clears; a
  rotate keeps them unless said) keeps a client to those: `clientProject` refuses a call whose project (a new
  workspace's, the named workspace's or target tab's) isn't one, and `state` goes through types.ts' `onlyProjects`
  (`viewWithout`, recorded()'s, plus scheduled tasks, runs and archived projects). Listed on the Allow card.
- **Recording mode.** `state` is `recorded()` for a client (`byClient`); `clientHidden` runs `hiddenNo` (turnsSeen's
  rule, with no workspace of its own) on the workspace a call names (a send's or screen's target, its `ws` or `id`) and
  refuses a private project for a new workspace, in a missing one's words.
- **Identity.** `wsNew` keeps `ws.client` (its label then): Created by in the status bar and Info, `laki ls`; its prompt
  and its sends aren't your prompt history (`yours`, `agentSend`). `clientLine`: daemon.log gets `client <label>:
  <method> (<agentWhat>)` for each call that changed something or was refused (reads aren't logged, as agentLog).
- **laki mcp.** For a client (`asClient`), `tools/list` and `tools/call` keep to `CLIENT_TOOLS` (`laki_state`,
  `laki_screen`, `laki_wait`, `laki_diff`, `laki_memory`, `laki_schedules`; `laki_new_workspace`, `laki_new_tab` with
  create; `laki_send`, `laki_ask_agent` with send), each with the scope it takes and every method its run calls
  (`test/client-gates.test.ts` holds them to `CLIENT_READ` / `CLIENT_SCOPE` and to the run in shared/tools.ts: a tool
  that goes through `kit()` isn't one). Its scopes (`clientWho`) are kept `LAKI_SCOPES_MS` (30 s, `scopesCache`), asked
  again by the watch's look (every 5 s while a daemon runs) once that's gone, and at once after a refusal by scope or a
  call to a tool it didn't list; an answer that differs sends `notifications/tools/list_changed` (a daemon that was
  down at the start: create and send until it answers). No `laki_more`, no extension tools. Not `laki_find` or
  `laki_script` (Laki AI's own set), nor `laki_limits`, `laki_prs` (their methods aren't a client's).
- **Tests.** `test/clients.test.ts`: the store (hash only, modes, rotate and revoke); a detached process (setsid, no
  tab env) refused with no token, then `laki new` with a group, template and preset, Created by, the log line,
  refusals by scope, laki mcp's list and calls, a token in an agent's tab and the CLI in a shell tab (the tab wins),
  rotate, revoke (no second daemon), an unreadable file, no window; a table per scope (allowed with it, refused without
  it), `--projects`, an ask never answered (an agent tab's, and with `cmd` a terminal's whose agent asks: a stand-in
  claude with its cursor hidden, as the real one's menu), control keys, `force`, Recording mode by id (every method that
  names a workspace or a tab, a private project), a revoked rotate.
  `test/client-gates.test.ts` (no daemon): `clientMethod` over every method.
- **Bots (X12, `daemon/clientBots.ts`).** Scopes `bot` (botAsk) and `botAnswer` (aiAnswer's plain question: a card is
  refused, `origin` set). A client's botAsk passes `origin` (`<name>'s request`: never the user's word) and `client` to
  aiAsk, which calls `clientBotTurn` when a bot turn ends: the requester gets `answer`, every listener a question (`ask`)
  and `Done:` (`done`, which drops it). Listeners (`outHears`) and each delivery are kept in `<data>/outbox.json` (R361, outbox.ts) until it's there or a day is over. `--webhook` (clientAsk's `webhook`:
  `hookUrlOf`, https, no userinfo; `http://127.0.0.1` only in the rig with `LAKI_TEST_WEBHOOK_LOCAL=1`) is kept on the
  client; its secret (32 random bytes) through keychain.ts (`client-webhook-<id>`) and once in `<id>.webhook` (0600) for
  the app; never in clients.json. A delivery: the body scrubbed (botVault `scrub`, then S31: share.ts `redact`, any secret's shape), signed `sha256=hmac(secret, ts + '.'
  + body)`, through `fetchPublic`, tried again for a day by outbox.ts (`LAKI_OUTBOX_MS` in the rig: its first wait), daemon.log the status or the error only.
  `clientGone` (revoke, the bound revoke) drops its listeners, aborts what's in flight and removes the secret.
  `test/clients-bot-webhook.test.ts`.
- **Not built.** A Settings page; a per-client rate limit; a client's own asks (a client is you within its scopes,
  so an agent's cross-workspace asks don't apply to it).

**Its question's answer** (A281): `askNow` is a client method of the `send` scope (`ws: 'tab'`), for a question it sent alone: askWaits.ts keeps each
client's last 50 (`clientAsked`, as the send went; in memory, so after a restart it's told not to send it again), `clientAskNo` refuses any other text or tab, and the queue it
reads is that message's. askFor signs it with the client's label (`clientWho`), never *the user*.

A290: a client's `laki mcp` offers only the resources it can read: `wsMay` (cli/mcp.ts) asks `clientMay` for the tool that reads
that kind (`laki://ws/<id>/diff` and `/plan`: `laki_diff`; `/shared`: `laki_shared`, no client's today), in `resources/list`, the
templates, a read and a subscribe (refused as *not one of this client's reads*, before any call to the daemon), as `fileMay` for specs and artifacts.
