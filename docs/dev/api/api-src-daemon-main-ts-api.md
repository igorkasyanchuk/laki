### API

`src/daemon/main.ts` `api`: the same methods over HTTP and WebSocket. The token goes as `Authorization: Bearer` (`/rpc`; a node client's socket too) or in a socket's first message (`{ auth }`: the app's window, remote access's page), never in the URL: a `/ws?token=` is closed 4400 (`a token in the URL is refused`). A POST's body (`/rpc`, 16 MB; `/pin`, 4 KB; `/push` and `/tap`, 8 KB) is read by `readBody`: a client gone midway gets its request dropped (no reply, no log line), never an unhandled rejection (the trouble bar, safe mode's count). `API` (`src/shared/types.ts`) is in
every view as `api`; a running daemon below the renderer's (it outlives app updates), or from an older build (the view's `built`:
electron.vite.config.ts' `__BUILT__`, the build's time, in the daemon and the renderer alike; none from source), gets a yellow bar at the
top of the main area, *Restart Laki's daemon* (`StaleDaemon` in `ui.tsx`, `.stale-bar`; one click: `shutdown`, then main starts the new one; a daemon another Laki started refuses this app's `shutdown` (core's `WHO`), so main's `daemon-restart` IPC sends daemon.json's pid a SIGTERM (the pty host's terminals kept: `stopDaemon`), only when `ps` shows it's Laki's `out/main/daemon.js`, and starts one from this bundle; a failure is said on the bar). One that won't take this window at all (another Laki's: its pairing refused, conn.ts `pairRefused`, "only Laki's app gets its token") never gives it a view, so main's `conn` says `refused` and the window opens no socket: the splash shows the same bar, its why that refusal, and asks again every 3 s.

Namespaces and caps (`src/shared/caps.ts`, the plan: `docs/rpc-namespaces.md`): `RPC_NAMES` maps a namespaced name to
the flat one the `api` table keeps (`note.list` → `noteList`; Notes only so far). `call()` resolves it first
(`oldName`), before `whoCalls`, `agentNo`, `remoteNo` and `hookWho`, so an alias passes every check its old name does.
`CAPS` (in every view as `caps`, and from `ping { caps: true }`: `{ pong, api, caps, version, build, from }`: E43, the commit it was built from and the app or checkout it runs from; a plain `ping` stays `'pong'`)
names the behaviors the renderer gates on and an `ns:<namespace>` per namespace; `hasCap(view, cap)` reads them, and for
a daemon without caps (before 150) the API number `CAP_SINCE` gives. The renderer's `api.call` sends a namespaced name
only when the last view's caps list its namespace, else the old one; the CLI's `rpc` (conn.ts) sends it, and on
`unknown method <it>` once more by the old name, by that one from then on. Achievements match by the old name.

Touch ID (`shared/confirm.ts`, `settings.touchId`, Settings › General, a Mac with Touch ID and the `touch.id` cap):
`CONFIRM` names the actions (remote access started, a device paired, a Telegram chat paired (`telegramPair`), Telegram's
level raised to control (`telegramControl`: `telegramSet`'s `level: 'control'` while `cur.telegram`, its level now, isn't), Bypass permissions on a running tab, `tabMode`, or
a profile that didn't have it, `presetSave` or Settings' whole list, `bypassNew`: a workspace, tab, race or scheduled task that starts
with an agent that never asks, `wsNew`, `tabNew` and `wsFan` by the call's `perm` or its profile's (`tabNew`'s `kind:
'agent'`: its preset the agent, no profile), `scheduleSet` by its profile, the default agent when it names none (`cur.agent`), a webhook's secret shown, `uiReset`, the setting
turned off; `touchIdOn` asks as it goes on, with nothing for the daemon to hold), `confirmOf(method, params, cur)` which
one a call is. The renderer never decides: `api.ts`' `call` asks main (`confirm` IPC, guards.ts `confirmAsk`: the app
window's own page, a known action), main prompts with that action's words (`systemPreferences.promptTouchID`) and calls
`ticketMint` itself (`what`; the app's token from main's own process, `appPeer`, macOS; a test's daemon: the rig's;
AGENT_NO, REMOTE_NO, ANSWER_NO), and the call carries the ticket as `touchTicket`. main.ts `ticketNo`, in `call()` after
`agentNo`: with the setting on, a `CONFIRM` call without a live ticket for that action (30 s, used once, gone once tried)
is refused, by whoever (the CLI, a phone, an agent, the app's token): *to … , Laki asks for Touch ID first*;
`touchTicket` is taken off every call's params. `touchId` is in `AGENT_SETTINGS_NO` and `REMOTE_KEYS`.

What its agents did (`agentLog.ts`): `call()` (and `asAgent`, Laki AI asked by an agent) records an agent's tab's call
(its `from`, else its `caller`: whoCalls' own) once it went through, unless it is one of `READS` or `AGENT_QUIET`
(`hook`, `events`, `attach`; `input` once a minute per tab), and every one refused (`agentNo`'s, the handler's error):
`{ at, tab, ws, method, what, refused }`, `what` from `agentWhat` (the values of `AGENT_WHAT`'s keys that are a short
plain string or a number: ids, names, a path, a mode; never a prompt, a message, a file's text or env). Per workspace:
the newest 500 in memory and in `<data>/agent-log/<ws>.jsonl` (0600; rewritten to them once it holds 100 more),
removed with the workspace (`dropWs`). `agentLog` (`ws`: newest first; AGENT_NO, a phone's too: REMOTE_OK and ANSWER)
reads it: the Info tab's *What its agents did*, `laki agent log`.

What agents call (`toolDays.ts`): `call()`'s `toolTally`, for a caller classed as an agent only (its tab's token, S12's
`known`, else the `from` or `caller` whoCalls found: `agentTab`; `hook` aside), counts `{ calls, refused, errors }` per
method and day: refused when the call threw before its method ran (`ran`: agentNo's, ticketNo's, hookWho's), an error
when its method threw; the method's last error, its first line through `redact`, 120 characters (never the params).
Sync, in memory, in a try (no await on the call's path; it never fails a call); `<data>/tool-days.json` (`TOOL_KEEP` 30
days) written at most once a minute (`LAKI_TOOL_SAVE_MS`: tests') and at `shutdown` (`toolDaysSave`); in backups
(`BACKUP_KEEP`). `agentCalls` (AGENT_NO; REMOTE_OK and ANSWER, as `agentLog`): the last 7 days summed per method, the
most failing share ((refused + errors) / calls) first, then the most called, each with its `last` error; `unused`: the
tools of `shared/tools.ts` none of whose methods were called (`toolMethods`: each tool's run handed an rpc that notes
the names and never answers; ponytail: what it calls before its first await). Settings › Agents & profiles › *What
agents call* (SettingsAgents.tsx `AgentCalls`). Tested in `test/tool-days.test.ts`.

- safe mode (`safe.ts`): `<data>/starts.json` (writeAtomic) keeps the last 5 starts, each `{ at, alive?, clean?,
  suspects? }`: `safeStart` (right after the lock) adds this one, `alive` after a minute (`LAKI_SAFE_ALIVE_MS`: tests'),
  `clean` at `shutdown` (`safeStop`: a quit, Settings' restart, an update's, a restore's; the hung bar's SIGKILL is a
  death), `suspects` at an uncaught error (`safeCrash`: what `safeSeen` saw in the 10 s before: an extension's fetch
  (widgetRun) or handler (widgetEvents' handle), a running workflow run (flowTick), a task's run (runSchedule)). The
  last 3 all neither alive nor clean: `safe { since, suspects }`, kept in the file until the user leaves it (a restart
  doesn't end it), in the view as `safe`. A daemon that lives on: the `CRASH_N`th (3) uncaught error with a suspect
  within 5 minutes turns it on then (`safeCrash` true: main.ts logs it and sends the view); leaving starts the count over.
  An uncaught error no longer saves the state at once (it may be half changed): its next save writes it. While safe, these return at once: `widgetRun`, `widgetTick`, `factsTick`,
  `widgetEvent`'s handlers and workflow starts (the event is still logged), `scheduleTick`, `eventTick`, `pendingTick`,
  `scheduleHook` (a webhook's tasks), `afterEnded` (a task after another's run),
  `flowTick` and `flowResume` (`resumeLater`: flowTick resumes once it's off), `scanPorts` (after `syncBranches` and
  the artifacts), `prTick`, `scanPRs`, `gitTidyTick`. Extensions' gates still run (they hold Ship and Merge). A test's
  daemon (`inRig`) is exempt unless `LAKI_SAFE_TEST=1`. `safeOff { without?, now? }` (AGENT_NO, REMOTE_NO, ANSWER_NO):
  `without` turned off first (`widgetSet` on false, `scheduleSet` on false, or `flowPause`), then safe cleared and
  `scheduleTick`, `pendingTick`, `widgetTick` run now. MainArea.tsx's banner: *Turn on without* and the name, per
  suspect, *Turn everything on* (Laki's window only: over remote access it says to turn it on from the Mac). Tested in
  `test/safe.test.ts`.
- Bots (Labs, API 301; `docs/dev/ai-and-notes/bots.md`): `botAdd { name, about?, icon?, color?, projects? }`,
  `botSet { id, … }` (all or nothing), `botRm { id }` (its folder to the Trash), `botAsk { id, text, images?, queue? }`
  (Laki AI's `aiAsk` on its chat `bot:<id>`), `botStop { id }`, `botFollow { id, ws, on }` (API 303: the Work tab's Stop
  following, Follow again), `botKeepWs { id, ws, note? }` and `botKeepOff { ws }` (API 426: Give to bot…, Take back): the user's alone (an agent, a trusted client, Telegram:
  refused; a phone: `botAsk`, `botStop` at answer). A tool call's `bot` (`shared/tools.ts`, a bot's chat) is taken off
  before the handler and kept only from that bot's own turn (`botWork.ts` `botOfCall`: Laki AI's tools in the daemon,
  or its `laki mcp`'s with its key; never remote access's, a client's or an agent's), then `bots.ts` `botScope` keeps it to the bot's projects, and
  a workspace its `wsNew` or `wsFan` makes gets `fromBot`. `botRemember { text }` is a bot's own tool's
  (`laki_bot_remember`): call() gives it the calling bot, none refused. Tested in `test/bots.test.ts`.
- `GET /bot-page/<key>/<bot>/<path>` (X18, `botWork.ts` `botPageHttp`): a bot's HTML page (an `.html` of its artifacts)
  for the app's sandboxed frame. Like `/plan/` and `/widget/` it is a GET with no Origin check: the key in its path is
  enough because it opens one thing only (that bot's own pages, realpath'd inside its artifacts, never `.vault`, never a
  link out, `.html` only, 2 MB), the key is that bot's alone (`urlKey('bot-page:<id>')`: an HMAC of the daemon's secret,
  never derivable from the URL of another), only `botPage` gives it (the window's: no agent, client or phone), and what
  it serves can reach nothing (the CSP `sandbox allow-scripts; default-src 'none'`, no connect-src). Bots off: 404.

A24: `artifactsFor({ ws, kind? })` (laki_artifacts' list: files newest first, 200 at most, `kind` an extension; links)
and `artifactRead({ ws, path })` (one's text, `ART_READ`; F71: a .docx, .xlsx or .pptx as Markdown, `extracted`, officeText.ts; F94: a .pdf on a Mac, a heading a page, pdf.ts `pdfText`; a binary: its kind and
size, and why one of those can't be read) in artifacts.ts, both in
rpcGates' OWN_READS (an agent: its own workspace's or a worker's) and checked by botScope for a bot (its Projects).
`artNo` keeps hidden ones (`.laki-secrets`, the links' file), `chats/` and `scratch/` out of both and of
`artifactList(ws, agent)`; `artFile` resolves a path realpath'd inside the storage folder, never a link. `botKeep({ ws,
path })` (botWork.ts, BOT_OWN, BOT_WHERE by its ws): a copy to `artifacts/from/<ws>/<day>/`. CLI `laki artifacts`.

A23: `planCopy({ page: { project, kind, slug }, to, kind? })`: a page (a bot's) copied into a project's specs; the
result is the new Plan with `prompt` for a spec. `botTasks`' `spec` ("project/slug").

`wsSet` is all or nothing (R129), as `projectSet`'s `projectDraft`: every field is checked (the icon, `browser`, merge
when green, a name that is text, a color of `TAB_COLORS` or none, a later start's prompt of `DRAFT_MAX` at most) before
the first is written. A new field's check goes above that line.

**What a view costs** (F273, `daemon/viewFacts.ts`): `changed()` builds the view at most every 30 ms. What it asks the disk for each
project and workspace (the folder there, `.gitmodules`, core.bare, the repo's memory and notes, a setup's marker) is kept `FRESH` (2 s) by
`fresh(key, ms, read)`; Laki's own writes drop theirs (`freshDrop`: `repoWrite`, a setup's start and end, `repairBare`, Check again), and a view with kept ones in it is followed by one more `FRESH` later (`servedKept`), so a quiet window never stays on an old one. A new disk read per
project or workspace in `view()` goes through it too. `viewTook` times each view (and its snap, with a window on): `laki doctor` says how many
a minute, the median and the p95. One tab's view: `tabView(t, statusOf(t))`, never `view().tabs.find`.
- `state` takes `pick`, the view's keys to send (`{ pick: ['bots'] }`; `api` always comes): cut last in `call()` (types.ts `picked`), once `recorded`, `onlyProjects`, `masked` and a bot's `botReads` have run, as each of them reads other keys (F276). None, an empty or a bad list: the whole view, which an older daemon sends anyway. Typed: `rpc('state', { pick: ['bots'] })` gives `Pick<View, 'bots'>` (api.ts `StatePick`); tools.ts' `part(rpc, 'bots')`. The CLI and the tools that read a few keys say them; `laki ls`, `next`, `doctor` and completion read it all.
