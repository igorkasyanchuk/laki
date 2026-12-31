### Meters

Claude's status line (`settings.statusBridge`, on unless false; Settings › Usage's *Read Claude's status line*;
meters.ts' statusline section): `hookFiles` gives this Mac's claude settings files (and the fast one) `statusLine`
`<data>/statusline.sh` (`statusSh`, `padding: 0`; `--settings` wins over a project's own), `writeHooks` writes the script
(sh, 0755, exits 0; again on `settingsSet` `statusBridge` and `uiReset`). It keeps claude's JSON as
`$LAKI_STATUSLINE_DIR/$LAKI_TAB.json` (a `.tmp` renamed), then runs `$LAKI_STATUSLINE_CMD` (unset first: one that runs
the script again ends) with the same stdin. `lakiEnv` gives a local claude tab both, the setting on or off (`statusLineEnv`;
the dir 0700): `ownStatusLine`, the first `statusLine` `type: command` of the project's own folder's (never a worktree's,
as `.laki.json`: its branch or an agent's edit would pick what runs) `.claude/settings.local.json`, `settings.json`, the
account's folder's, `homeDir('claude')`'s, as the tab starts, none when it names `statusSh`.
`statusOf` (read again only as its mtime moves; `meterRead` and `statusLimits`): `session` (`session_id`), `used`
(`current_usage`'s input + cache writes + reads; null before an answer), `pct`, `max` (`context_window_size`), `limits`
(`rate_limits`' five_hour, seven_day, `resets_at` in seconds, through `claudeWindows`). `meterView` takes a line of this
chat (`session` is its `resumeId`): `max` its window (kept once it's old), `used` while `STATUS_FRESH` (10 minutes;
`pct` × `max` when only that), else the transcript's. `statusGone` at `closeTab`, `statusTidy` hourly (gone tabs').
Tested in `test/statusline.test.ts` (the fake claude runs `statusLine` with `test/fixtures/statusline.json`, its chat's
id, as it starts and at each prompt; what it printed in `FAKE_LOG` as `bin: 'statusline'`). ponytail: not a host's, a
codespace's or codex's; your status line's `padding` and managed settings aren't read.

A claude or codex tab's context and what its chat used (`meters.ts` `meterTick`, every 10 s, `LAKI_METER_MS`: tests'; and
1 s after a turn's end; both settings off: the tick reads none; an archived workspace's tabs skipped): each tab's transcript read on by `tailOf` (a `MeterRun` per tab:
its file, `pos`; another chat's file, a /clear: none until this one's), parsed by `share.ts` `meterOf` (only lines that
name `"usage"`, `token_count` or `turn_context`). With it, the chat's other transcripts (`extraFiles`, each a `Sub`
read on by `readOn`, keyed by path; `r.sum` (`meterSum`) the spend of all of them, the view's usage, today's and the days;
never `used`; `r.side`: the subagents' alone, with the main file's own `isSidechain` lines (`m.side`), the view's
`usage.subs`, C23): claude's subagents, every `*.jsonl` in `<its file without .jsonl>/subagents/`; codex's threads it spawned
(`codexKids`, looked for every 30 s): a rollout whose first line's `session_meta` names a parent (`parent_thread_id`,
under `source.subagent.thread_spawn`) in the chat or one of its threads, in the day folders from the chat's own on, each
file's first line read once (`parents`). None for Laki's copy of a chat. Claude: an answer's lines share a `message.id`, the last one's usage
counts (`msg`, `was`); `used` is its `input_tokens` + `cache_creation_input_tokens` + `cache_read_input_tokens` (not a
sidechain's; `<synthetic>` skipped); the window `WINDOW` (200K), 1M for a `[1m]` model (the tab's or its preset's
`model`, the preset's args; none named: claude's own settings, `claudeBig`: the workspace's `.claude/settings.local.json`,
`settings.json`, then the account's folder's) or once `used` is past it. Codex: `turn_context`'s model, the last `token_count`'s
`last_token_usage.total_tokens` of `model_context_window`, its `total_token_usage` growing (`total`: a smaller one is
counted anew); claude's answer is a line per block, the largest of each part across its lines counts (a subagent's
output grows as it streams: T3 Code's rule, `partsMax`), once. Tokens as parts by model (`Meter.by`, `days`; `types.ts` `Parts`: `in` (input not from the cache), `out`, `w5` and `w1`
(cache writes kept 5 minutes and an hour: claude's `cache_creation.ephemeral_1h_input_tokens`, the rest 5 minutes; no
split said, all), `rd` (reads); `L` past the model's long line, `F` fast mode: `partsOf`, share.ts `usageParts`), priced as
they're read (`meterCost`: the priced cost, the tokens of each model with no price). Prices: yours first (`settings.prices`,
Settings › Usage › Model prices and the Usage page's *Set price* on a *no price for <model>*: `{ in, out, rd?, w5?, w1? }`
USD per million, or `{ as: '<model>' }` priced as that one, three hops at most; `ownPriceOk` checks them in `settingsSet`;
core.ts sets `priceYours.of`; a kept day re-prices at once, its rows keeping parts), then `shared/prices.json`
(`npm run prices`, scripts/prices.ts: LiteLLM's table, the claude-*, gpt-5* and later, grok-*, gemini-*, glm-*, kimi-* and MiniMax-*
chat rows, a first party's own (`xai/`, `zai/`, `moonshot/`, `minimax/` dropped) over a reseller's same id, dated), then
`prices.ts` `PRICE_OWN` over a row field by field (retired claude ids old chats name, Sonnet 4 and 4.5's rates past 200K,
fast mode's 2x on Opus 5.6, 5.5, Opus 5, Opus 4.8, Fable 5.2 and Mythos 5.2); by the exact model id, never a family guess: a
model with no row is unpriced (its guess for the caps: below, A88). `costOf`: a 1-hour write 2x input and a 5-minute one 1.25x unless the row says; a
request whose whole input (cache too) is past the row's `long.above` (Haiku 5.5's 100K, Sonnet 4/4.5's 200K, gpt-5.4,
5.5 and 5.6's 272K) at those rates, every token of it (codex's: its own request's, `last_token_usage.input_tokens`, not
what the totals grew by, which can be several requests: a rollout read from its middle, its first `token_count` read);
fast (claude's `usage.speed` `fast`) times every rate; R166: a model with no fast rate keeps its `F` too, at 1x in a report and 2x in a cap's guess (`guardPrice`), so a kept day is right once the rate is known. Claude's advisor calls (`usage.iterations`' `advisor_message`: the
top-level usage is the executor's alone) each count on their own model at its prices, keyed as the answer's and
`:advisor:<index>`, never in the context. Antigravity's steps keep their parts (field 9's 2 input, 3 output, 4 cache
write, 5 cache read), priced as the API's where its model has a price.

The ledger (meters.ts `ledger`): `<data>/usage-days.json` is the only one, by chat (its session id: claude's transcript
name, codex's `session_meta` id, OpenCode's, agy's and Grok's own; a tab's `resumeId` is that same id for each). Each
answer an agent's API call was billed for counts once: its key (`answerKey`: claude's message id and request id, else
the line's uuid; codex's `token_count` payload, totals and limits, copied as they were; Grok's turn end and model, agy's
conversation and step row, OpenCode's message id: agentUsage.ts; sha-256, 11 characters) is owned by the first chat to
report it (`owners`, kept as each chat's `keys` by day, gone with the day) and its parts are added to that chat's day
and model as it's claimed (`rowAdd`); a forked or resumed chat's copied lines add nothing there, its context still its
own. A tab's file also by its first file (`keyFile`: a spawned codex thread's copy of its parent's turns). Every reader
goes through it: a tab's live read (`ownsOf` in meterOf, `otherRead`'s records) and the machine scan (below); a reader
only reads and hands records (share.ts `UseRec`: chat, key, day, model, parts or `own`, cwd). `grow`: an answer claimed in
the last 10 minutes (`GROW_MS`) and its parts so far, kept in the file: a later line of it adds what grew (over a
restart too); ponytail: one whose lines are further apart counts its earlier ones. `pre` (`LEDGER_V` 2): what 0.68.0
kept that no key backs (rows from before parts, Grok's, agy's and OpenCode's totals), moved aside as the file loads and
shown as it is until the chat is read again (its first record): the recount replaces it outright; a chat whose
transcript is gone keeps it, and a deleted transcript never loses its rows or keys. `skip`: chats Laki's own runs made
(`usageSkip`: Laki AI's claude -p and codex exec chats, their session or thread id; aiOnce's claude runs
`--no-session-persistence`, never resumed): its call log counts them. `usageWs`: a side chat's fork (turns.ts) is its
tab's workspace's.

The machine scan (`usageScan.ts`, `settings.usageAll` on unless false: Settings › Usage › *Count every agent chat on this
Mac*; off: Laki's own tabs only; nothing leaves the Mac): every agent chat on this Mac changed in the last `USAGE_KEEP`
days, read in a worker (`usageScanWorker.ts`, its own build entry beside agyWorker, 512 MB heap, ended at 10 minutes:
what it posted stands) that only reads and parses, its records applied here through `ledger` (no ws: a chat no tab
claimed keeps the folder it ran in, `dir`, its newest line's `cwd`, realpath'd). Claude's `projects/*/<session>.jsonl`
and `<session>/subagents/*.jsonl` under `homeDir('claude')` (CLAUDE_CONFIG_DIR) and each account's folder, Codex's
`sessions/**/rollout-*.jsonl` under `homeDir('codex')` (CODEX_HOME) and each account's (a folder whose `projects` or
`sessions` resolves to one already read: once), a spawned thread's chat its root's (`session_meta`'s
`parent_thread_id`, up; rollouts in name order), Grok's `~/.grok/sessions/<cwd, encoded>/<id>/usage.json` whole,
agy's every `conversations/<id>.db` (its folder from `cache/last_conversations.json`) and OpenCode's `opencode.db` (`ocDb`,
`ocRead` without a session: every one, each under the one it hangs from, its `directory`), only the rows past the last
counted. The oldest first (birth time): a chat before its forks, whose copies are its; read 4 at a time, a batch's
records posted in that order, not as each file's read ends (a chat with a long line once came after its fork's, which
then kept the answers it copied). When: the Usage page's
`usageDays` (the last scan ended over 5 minutes ago, `LAKI_SCAN_AGAIN_MS`: tests', or Laki's project and worktree
folders changed since), answered at once with what's kept, `changed()` as it ends; and every 15 minutes (`usageScan`
tick, `LAKI_SCAN_MS`). Each file's `{ size, mtime, ctime, ino, pos }` (and a codex rollout's running totals and model at
`pos`, its `session_meta` id and parent; the chat and folder last read) in `<data>/usage-scan-v1.json` (the version in
the name: an older Laki never writes a newer one's), saved every 30 s and as the daemon stops (`usageScanStop`; the
ledger first, so the state is never past what it kept): a quit mid-scan picks up where it stopped. Unchanged: skipped;
the same inode and bigger: read on from `pos`; any other change (same size and a new mtime, a new inode, smaller): read
again from 0, the ledger's keys counting nothing twice; a DB: its rows past `pos` (a rowid). 4 files at a time, paced to
32 MB/s on average (Orca's `UsageScanReadBudget`: a debt past 5 s forgiven, under 50 ms not waited: a small scan never
waits), 1 MB reads of whole lines (one buffer a file; a longer line: a bigger read, past 128 MB skipped; 8 MB reads took
the process to 510 MB at its peak, 1 MB to 345 MB, the same CPU).
SSH hosts' (`hostScan`, the same switch): each host a project is on whose connection is already up (hosts.ts `live`:
none is made for this), at most once an hour (`LAKI_HOST_SCAN_MS`: tests'), one host at a time, its worker ended at 5
minutes; asked with the machine scan (`usageDays`, the tick), the next host due chained as one ends. The worker gets
`host` and `ssh` (`sshOpts(host)` and the host: the host's ControlMaster) and its home's `.claude` and `.codex`: one
`sh -s` there lists the transcripts changed in the days kept (`find -H … -mtime`, then GNU's `stat -c`, else BSD's
`stat -f`: inode, size, mtime), and each changed one is read from `pos` by `tail -c +N | head -c` an 8 MB window at a
time (`hostSrc`, the script on stdin, paths quoted), parsed here as this Mac's; only records go to the main thread, the
text is never kept or logged. Their `cwd` is `host:path`; the files' state by host in `<data>/usage-hosts-v1.json`
(`{ v, hosts: { <host>: { at, files } } }`, saved as one ends and as the daemon stops). A failed read is tried at the
host's next scan; a host that's down keeps the numbers it gave. Claude and Codex only there (Pi's, Grok's and the
DBs need more than sh). The ledger keeps a chat on the machine that claimed it first (`machineOf` of its folder): a
host's scan never moves this Mac's chat, nor this Mac's a host's; its answers count once either way (the keys).
`usageDays`' rows carry `host` (the chat's workspace's, else its folder's; meters.ts `hostOf`, share.ts `daysRows`),
and `whereOf` names a host's chat by its project or worktree there (`host:path`), else *Outside Laki · <host> · …*.

Cost per merged PR (`prCosts { first, last }`, API 251, the Usage page's): a workspace's whole cost is its rows in the
ledger (every kept day: `usageDays`' rows by `ws`), its agent the one that cost it the most (else its first agent tab's).
Merged: `ws.mergedAt` (the PR scan sets it once from gh's `mergedAt`, else when it first saw MERGED; an archive's
`merged` falls back to `archivedAt`) in those days, with `took` (made to merged). Not merged: archived (`archivedAt`)
or deleted then. A deleted one is `state.wsGone` (`wsGoneAdd`, dropWs's: its name, project, made, deleted, archived (archivedTidy's:
closed then, as archived), merged, first agent; kept `USAGE_KEEP` days; one put back is skipped). `cost` is left out when not known: a deleted one with no rows,
or one made before the ledger's first day with none (`part`: made before then, its first days not counted). ponytail: a
PR that merges after its workspace is archived isn't seen (the scan follows live ones), and one deleted before `wsGone`
was kept isn't listed. The user's only (AGENT_NO: every workspace's name and cost); Recording mode: a private one unnamed.

Models (`usageDays`' `models`, API 286; shared/scores.ts): `outcomeAdd` keeps a Done check's end (verify.ts: passed,
`retries` the failures sent back before it; over, once as it goes over; never a Check again's) and a merge (pr.ts, as
`mergedAt` is set: `outcomeMerged`, its workspace's whole cost when every row is priced) in the ledger file's `outcomes`,
by project, agent and model (`modelOf`: the chat's last answer's, else the tab's or its profile's pick), the newest 5,000,
`USAGE_KEEP` days. `scoreDays` sums them by day; a project shows by its name now (recording mode: a private one
unnamed). ponytail: a merge's agent and model are its first agent tab's.

Measured on this Mac (M-series, 2026-11-28; 447 files, 1.3 GB of Claude transcripts, Antigravity's 59 MB and OpenCode's
7 MB; read only: `npm run usage:check -- --scan`, and an isolated daemon of this build with the chats linked in): the
first scan 42 s in the daemon (37 s in the worker alone: the 32 MB/s pacing), 11.5 s of CPU, the worker's heap at most
61 MB, the process 345 MB at its peak; a later scan with nothing changed 0.04 to 0.1 s and as much CPU. Its ledger
against `npm run usage:check`'s recount, 131 Claude chats: 0.001% apart in tokens, 0.035% in cost (the 0.68.0 ledger it
started from: 3.2% under, a 67 MB transcript of which 0.68.0's tab read kept only the last 32 MB, `SHARE_READ`). Claude
Code's `get_usage` (`-- --limits`, claude 2.1.332): 2.7 s to its answer, 1.8 s of CPU, its process 266 MB.

`npm run usage:check` (scripts/usage-check.ts; not in check, test or dmg; it only reads): every Claude and Codex chat
in the ledger recounted from its transcripts (the scan's state names each file's chat; else where its agent keeps
them) with `meterOf` and the ledger's owners (one nobody owns: this chat's), over the days it keeps; kept against
recount per chat and in all, failing past 1% in all or for a chat of 10K tokens or more; rows from before parts listed,
not failed; `--scan` and `--limits` time the scan and get_usage, `--no-check` the timings alone. Laki's own claude -p chats: the
ledger's `skip` (above). Where each chat shows: a Laki tab's under its workspace (`ws`), as before; any other (`ws` '') by its folder (`dir`):
meters.ts `whereOf`, the Laki project or worktree with the longest folder that holds it (both resolved; a folder gone
since: its nearest one still there, the rest as said) names it (`<project> · <workspace>`, Recording mode: a private one
unnamed), else *Outside Laki · <its last two folders>*, none said *Unknown folder*: `usageDays`' rows' `where`. The
Usage page (UsagePage.tsx) filters In Laki (Laki's tabs and Laki AI), Outside Laki and All (the default), and by agent; it
reads again as a scan ends (`View.usageScan`: `at`, `running`). Today counts every chat; `todayView`'s `out` is the
outside ones' (the popup's *Outside Laki* row, *Today*'s tip: In Laki and Outside apart); its workspaces Laki's. A
workspace's cap, a goal's and a workflow's budget still count only Laki's tabs (`meterView`). Tested in
`test/usage-scan.test.ts` (the worker's `scan` alone, and the rig: a tab's chat, its fork, a resume, a codex thread
once; where each shows; usageAll off). `meterView`: `TabView.context` `{ used, max }`, `usage`
`{ tokens, cost? }`, `skills` (B7: share.ts `skillsIn`, the lines that name `Skill`, `SKILL.md` or *Base directory for
this skill*: claude's Skill calls (`input.skill`), the message that loads one (its folder; a `/skill` typed has only
that), a Read of a SKILL.md; codex's shell calls that read one; the main chat's, by name in the order loaded, 50 at
most). The status bar's `.sb-ctx` is a button: its menu lists them, a pick calls `skillOpen` (`tab`, `name`: the
folder said, else the workspace's `.claude/skills/<name>` or `.codex/skills/<name>`, else the agent's own; its SKILL.md
in the editor; the user's only). share.ts `toolLine` names a Skill call's skill (the Reader's `.rd-skill` chip). Today's (`dayOf`, by each line's `timestamp`, this Mac's day: the day's parts)
per chat in `<data>/usage-today.json` (`spent`: `day`, `chats` by resume id with its workspace, its name then, `tokens` and
`models` (each a `Row`, the ledger's of today: `todayFlush` copies a chat's as the ledger moves it; one kept before parts
under `''` until the chat's read again), `nameOf`: none for a private one, so a removed one is still named, `gone` in
StatusBar's Today), the view's `today`
(`todayView`: tokens, cost, the 5 workspaces that used most, `unpriced`: the models with no price and their tokens, the
popup's *no price for <model>* lines). The Usage page's days: the ledger (`kept`: by chat its workspace,
agent, `days` (day, model: a `Row`), `keys`, `pre`), written 2 s after a read (`daysLater`, once for a tick's tabs; `daysWrite`
as the daemon stops), 90 days kept. A `Row` (share.ts): `{ p }` parts, priced now; `{ tokens, cost, own }` an agent's own
count (Grok's and OpenCode's price; agy's no cost: no price); `{ tokens, cost }` one kept before parts (old: its cost then).
`usageDays` (`daysRows`): a row per day, agent, model and workspace with `priced` (false: no price), `old`, `read` and
`input` (the cache's share: UsagePage.tsx *From cache*). `test/meter.test.ts`: the prices, a 1-hour write, fast mode, long
prompts, the fixtures' models all priced (`test/fixtures/transcripts`), a re-price of a kept day (`PRICE_OWN` changed), a
subagent and a spawned codex thread (`test/fixtures/transcripts`), a fork's copy once over a restart.
**No price is never free (A88)**: `prices.ts` `guardPrice(model)` is `priceOf`, else the dearest row of its family by name
(opus, sonnet, haiku, fable, gpt, grok, gemini), else of the table. `meterCost`'s `guess`, `usage.costGuess`,
`todayView`'s `costGuess`, `botToday`'s and a run's `costGuess` carry those dollars beside the cost, never in it; every
cap and budget (a workspace's, the daily, a bot's Spend a day, the burn cap, a goal's and a workflow's `$`) compares both
summed and shows it as `~$`. A closed tab's unpriced tokens stay as parts (`Workspace.noneClosed`; R166: a fast answer's second half as dollars), so a price set later
(`settings.prices`) replaces the guess everywhere at once. `priceTick`: one notice a model, ever (`State.priceTold`), with
*Set price*. The Usage page and Today keep listing the model as unpriced.
A workspace's spend cap (`daemon/cap.ts`; `Workspace.cap` as `Cap` `{ usd?, tokens? }`, `{}` none; unset: its first agent
tab's profile's `cap`, else its project's, else `Settings.cap`, the default (Settings › Notifications): `capOf`; `capParse`: a number or `$5`, `2M tokens`; `wsNew`'s and `laki new`'s
`cap`, `wsSet`'s, `projectSet`'s, `presetSave`'s): `capView` sums its agent tabs' `meterView` usage (their subagents' and spawned threads' too), dollars of a priced
chat and tokens of an unpriced one, `unpriced` the models with no price (the tip's *no price for …: estimated*: `capSpent`) (the view's `spend`: `share`, the larger part spent; `measured` false when nothing it
has counts against it: *not measured*). `capTick` after each `meterTick`: at 80% one notice (`capTold`, reset as the cap
changes), at 100% `capOver`, a push (`flowPhone`) and one notice with *Add $5 again* (the cap doubled), *Leave it
stopped*, *Remove the cap* (`alertShow`'s `mac`: those two refused to remote access at Answer only, main.ts' ANSWER
`alertAnswer`); each running agent turn gets Stop's Esc once as its tool call ends (claude's PostToolUse, `Runtime.inTool`
from its PreToolUse, `capToolEnd`; another agent's, or a call past 60 s, at the tick). While over, `send` queues what it's
given (`over: true`) and `deliver` holds the queue; `capSet` under the cap lets them go (`queueResume`). An agent may set a
lower cap only (`capRaises`, main.ts' `agentNo`), never a project's or profile's, nor `cap` or `dayCap` in settings
(`AGENT_SETTINGS_NO`). The daily cap (`Settings.dayCap`, dollars; `capSettings` checks both as `settingsSet` saves):
`dayTick` in `capTick` (and as each call of Laki's own is logged) sums today's spend of every agent (meters.ts `todayView`) and of Laki's
own calls (A333: aiDay.ts, from ai.ts `logCall`, by bots, Laki AI, workflows and checks; at a start today's lines of the call log are read once, and
until then new calls can trip the cap but nothing is lifted; the log finishing triggers another check); `View.day` has the parts; past it (plus `State.capDay.add`) it
marks `State.capDay.over`, a notice with *Add $<cap> today* and a push, and each workspace with a turn running gets
`capOver` with `capDay` and its turns stopped; `capOver()` is true for every workspace while it lasts, so sends queue.
A new chat's first prompt waits the same way (R8, cap.ts `promptWaits` from core.ts `spawnTab`: over a workspace's cap or today's, it goes first in
the tab's queue and the agent starts without it; a scheduled task's run says *waits: over today's spend cap*, a workflow
block's line says its prompt waits, and its timeout still counts); `capSet`, `dayEnd` and a raise type it in (`queueResume`).
What Laki starts by itself waits as well (A333): a bot's asks are held (`holdNow`), its wake-ups' events kept (`botsWake`), a workflow's block that
asks a model waits as `wait.kind` `day`, paused (flowDay.ts; one of a parallel's in place, `dayKid`), and goes on in `flowTick`; `aiAsk` refuses
your own (`dayMay`), its words end with what `dayMore { usd }` (API 489, the user's alone) adds. An agent block's tab counts as an agent, a consult as a call.
A new day, the cap gone or raised past today's spend lifts it (`dayLift`, `dayRaise`). X48, the burn cap
(`Settings.burnCap`, dollars; unset or 0: off, R367: every spend cap is off till the user sets it): `burnTick` in `capTick` keeps a record each time a workspace's spend
today moves (`todayView().ws`), and each call of Laki's own (`aiTaken`: a bot's in its bot's scope, as `bot:<id>`), and `burnOf` sums the last 10 minutes (`BURN_MS`). W69: kept over a restart in
`state.burn` (`burnKeep`; `burnLoad` before the first `burnOver`), paused scopes too, its notice said once. `burnPause`: past the cap with the
records of workspaces whose turn has ended, or past twice it with a running turn's too (that turn shows in `View.burn.flying`
and the menu bar's first line, App.tsx `trayItems`, but alone pauses nothing below twice); then `burnOver()` makes
`capOver()` true everywhere (sends queue), each workspace with a running turn gets `capOver` with `capBurn` and its turns
stopped as their tool call ends (`stopTurns`), one push and a notice with *Go on* (`burnLift(true)`: its records
forgotten). Under the cap again it lifts on its own; kept in memory, so a restart lifts it and clears its `capBurn` marks.
`test/pr-costs.test.ts`. `wsCapRaise { ws, usd, go? }`
(API 264): Needs you's *Raise $5 and continue* on an agent card of a workspace over a dollar cap, the user's alone
(gates.ts: agent no, remote Full): adds to today's when that's over, else to the workspace's own (`capSet`), then with
`go`, once under, sends Continue to each tab that cap stopped (`held`, by the `capOver` it was for); remote access at Answer only can't set
one (`WS_SET`, `NEW_KEYS`). A workflow's budget holds in its runs too: whichever ends first stops it. A closed
tab's cost stays in the sum and the cost warning's: `Workspace.spentClosed`, added in core.ts `closeTab` (the daemon's,
no call sets it), its `ClosedTab.spent` taken off again when ⇧⌘T resumes its chat (its meter counts it then); an
unpriced chat's tokens leave it. ponytail: a host's tabs aren't metered. `test/meter.test.ts`, `test/agent-gates.test.ts`. Grok's, Antigravity's and OpenCode's tabs (`agentUsage.ts`, from `meterTick`'s `otherRead`: this Mac's, read only) hand
the ledger their records under their own chat ids (`agentDays`, a record per turn, step or message, its key its own): Grok's `~/.grok/sessions/<folder>/<id>/usage.json` (each turn's
`endedAt`, per model `totalTokens` and `costUsdTicks`, 1e-10 USD, its own price; the folder `encodeURIComponent` of the
worktree, else any holding the id), agy's `~/.gemini/antigravity-cli/conversations/<id>.db` (its id, else
`cache/last_conversations.json`'s for the worktree; cloned to a temp folder with its WAL (`COPYFILE_FICLONE`: on APFS no
bytes copied, elsewhere node's copy), read with node's own sqlite, at most every 30 s per tab and only the `steps` rows
past the last one with usage that tab counted (`agyRead`'s `last`, kept in `seen`; a
row with no usage yet, a step under way, is read again; the table's rowid going below it is another conversation: read
whole); a DB and its WAL past 32 MB (`AGY_BIG`) are read in a worker (`agyWorker.ts`, its own build entry: 512 MB heap,
ended at 20 s; its records as it answers), past 256 MB not at all: `steps`' metadata, field 1 its time, field 9 its usage, 2+3+4+5 input, output, cache writes
and reads; `gen_metadata`'s 1.3 → 1.19 the model's name; tokens only). OpenCode's: its own `opencode.db` (the `data`
folder `opencode debug paths` names, `ocDb`: asked once, again every 10 minutes while it hasn't said; else
`XDG_DATA_HOME` or `~/.local/share`, then `opencode`; `OPENCODE_DB` when set; else the newest `opencode-<channel>.db`),
cloned with its WAL as agy's (`withClone`), every 30 s at most (`AGY_EVERY`, `LAKI_AGY_EVERY_MS`: tests'): `ocRead`, the
tab's session (its `resumeId`) and each under it (`session.parent_id`, recursive: its subagents), each assistant message's
`data` (`modelID`; `tokens` input, output, reasoning, cache read and write; `cost`, OpenCode's own, USD), by its time and
model, only the rows past the last counted (a message still answering, no `time.completed`, read again, for an hour from
its start: one older was cut off, its opencode killed, and counts as it is; the newest rowid
below it: another database, read whole); past 32 MB in the worker too (`agyWorker.ts`' `session`). Tested in
`test/meter.test.ts` (a fixture DB). ponytail: agy's field numbers are read off its files (Nov 2026), OpenCode's schema
off this Mac's (2026-11-27, OpenCode 1.19.5); their plan limits: Plan limits, above; and
a limit notice on their screen (core's `checkLimit` for every agent but claude: limits.ts' `lineRe` takes Grok's *You
hit your weekly limit*). The renderer (`settings.contextMeter`, `settings.costs`,
on unless false, Settings › Appearance; `contextMeter` `line` (unset, true), `ring` or `status`, App's `ctxLook`): TabBar.tsx' `TabList` `.tab-ctx` (its place: one rule in styles.css, a 2px line
along the tab's bottom edge; a split's fullest), or Usage.tsx' `Ring` there, and tooltip lines, the status bar's `.sb-ctx` (the focused tab's,
`.usage-bar`), `UsageButton`'s `today` (*Today*, *≈ API price*); `Usage.tsx` `level` (amber past 70, red past 90),
`ctxText`, `usageText`. Tested in `test/meter.test.ts`.
U241: scopes (`burnScope`): a workspace is in its bot's own cap (`Bot.burnCap`), else its project's (`Project.burnCap`), else the global one ('');
each is summed and paused apart (`burnAt` by scope), `burnOver(ws)` asks its own. A record keeps its workspace (`of`): deleted since, it's still
its bot's or project's spend. What a pause held (`burnHeld`) goes as it lets go, or as its scope changes (its cap taken away). A view kept to
some projects (`viewWithout`) has the burn with no names. Both are the user's alone (AGENT_PROJECT_NO; botSet). `topOf`: who
spent it, a bot's workspaces together, three at most, a private one unnamed in Recording mode: the notice's, the push's, `whichCap`'s and
View.burn's words. `burnTick(now, rows)`: rows are a test's (test/burn-scope.test.ts).

Where it went (`wsSpend { ws }`, API 197, cap `ws.spend`): `meters.ts` reads each claude and codex tab's transcript of the
workspace whole (its last 64 MB, `SPEND_READ`) and its subagents' and spawned threads' (`extraFiles`), kept by file and size
(`spendKept`, 200 files; a codex request's id its `token_count` payload, so a thread's copy of its parent's counts once), as `shared/spend.ts`
`spendEntries` (claude: your messages, each `tool_use` and its `tool_result` classed by tool: Read a file by its path from
the worktree, Bash a command by `cmdHead`, Grep/Glob/Web* searches, `mcp__<server>__…`, an answer's `usage` by its id, the
last one counting; codex: `user_message`, `function_call`/`_output` (a `sed -n`, `cat`, `head` of a file: that file's read;
`rg`/`find`: a search), `token_count`'s totals as the meter counts them) and one `spendBreakdown`: input total and output
total from the usage (`exact`), the system prompt and rules (the first request less its message, times the requests), the
conversation carried into each later turn (its first request less its message and the system's, times its requests), the
rest spread over what entered the context by size (4 characters a token); no usage: sizes alone. Files and commands past
the 8 biggest fold into one line each. Hints, fixed rules: a file read 3+ times over 15% of file reads, a command over 25%
of the input, the carried conversation over 50% past 5 turns. The user's, a phone's (REMOTE_OK, ANSWER), an agent's for
its own workspace only (`AGENT_OWN`, `agentNo`). `laki spend <ws> [--json]`; Info's *Where it went* and the Proof card's
*Where its tokens went* (`Spend.tsx` `SpendSection`, read on a click).

Cache went cold (C4, API 282): `meterOf` keeps a chat's last answer as `m.last` `{ at, model, hour? }` (claude: an
answer's line with usage, not a subagent's; hour: its usage wrote `cache_creation.ephemeral_1h_input_tokens`; codex: a
`token_count` with `last_token_usage`, its `turn_context` model), the view's `context.last`. `cached` (C23): cache reads
over its whole input, 0 to 1, none where its usage has no such field; the status bar's context tip says it. F66: `cacheLeft` (by `coldCache`) is what it has left in its last 10 minutes, on a
waiting card in Needs you (Needs.tsx `CacheLeft`, on the list's own clock, `onClock`; `coldHint` off: none). Before it, the daemon knew
an answer's time only as `tab.usedAt` (moved by every hook, kept out of the view) and `needAt` (since when it needs
you). shared/prices.ts `coldCache` (pure): over `COLD_MIN` (50k) tokens and past 5 minutes (an hour with `hour`):
`{ tokens, cost? }`, cost a 5-minute or hour write (claude) or full input (codex) less a cached read, at `partsOf`'s
rates (a long prompt's too); unpriced: tokens only. Reader.tsx `ColdLine` under its box (checked each 30 s, not while
it runs, `settings.coldHint` off: none): *Trim and fork* (`ReaderApi.coldTrim`: contextExcise, Spend.tsx `Trim` in a
sheet), *New session* (`freshSession`: `tabHandover` `fresh`).
Compact before the cache goes cold (C4, `settings.warmCompact`, off unless true; Settings › Notifications): warmCompact.ts
`warmTick` (main.ts ticks, 20 s) sends a claude tab `/compact` once per `context.last.at` when `warmDecide` (pure) says
so: idle, its box's draft empty, no client key in the last minute (main.ts input's `warmTyped`), warm now and cold within
`WARM_AHEAD` (2 minutes) by `coldCache`; R87: never one that can't run it now (`held`: over its spend cap, `capOver`,
at its plan limit, something in its queue, its workspace archived; nothing logged), where it would run later on a cold cache. Never codex (async compaction). The view's `warmed` (meterView, `warmedOf`):
that time, till a turn starts a minute past it; the Reader shows *Compacted at … to keep the cache warm* instead of
ColdLine. Said in daemon.log.

Turn time (`wsSpend`'s `time`, API 281, cap `spend.time`; `tab`: that tab's transcript alone, `last`: its last turn): the
same entries carry each line's `timestamp`: a `span` per turn (your message to its last line, the turn before's pushed
before the next message's `user` entry, so `last` slices from that), a `call` per tool call (its line to its result's;
a Bash-like one, `shellCmd`: claude's Bash, codex's shell/exec_command, with its `cmdHead`; a subagent's own lines:
none, its Task call holds them). `timeBreakdown`: the spans' sum, the named commands' runs and seconds (8 biggest), the
rest one, a hint when one command is over half. Calls at once each count whole (ponytail: they can sum past the turn);
codex writes a call's output line as it ends (ponytail: a batch at once may share the last one's time). The Reader turn
card's folded *Time* line (`ReaderApi.turnTime`, read as the card shows), `laki spend <ws> --time`.

Context Surgery (`contextExcise { tab, ids? }`, `excise.ts`, API 243, cap `context.excise`): a Claude tab's chat file
(`chatFile`; not Laki's kept copy, which Claude Code can't resume). No ids: `heavyOf`, its tool outputs of 2 KB and up,
biggest first (15), each its `tool_use_id`, tool and what it was called on (a path, a command); the window shows ≈ a
4th of the bytes as tokens. ids: `exciseClaudeJsonl` writes `<new uuid>.jsonl` beside it (`wx`, 0600; the chat itself only
read, a line at a time), each line as it was but its `sessionId` and a picked `tool_result`'s content (and the line's
`toolUseResult`) as one stub line, `uuid`/`parentUuid` untouched; a line that isn't JSON as it was; none picked found: the
fork goes and it says so. Then `addTab` resumes it in the same workspace with the tab's profile, account, model and
switches, named `<name> (trimmed)`; the tab you were in goes on as it was. The user's and a phone's (AGENT_NO,
REMOTE_OK). Info's *Where it went* lists them under *Heavy tool outputs* (`Spend.tsx` `Trim`), *Trim and fork*.

**What fills it** (`daemon/contextParts.ts`, the context meter's menu, Claude Code tabs): read when asked, never polled.
The transcript's last 8 MB (`meterFile`: the meter's file, or `transcriptOf` before the meter read one), from its last
`compact_boundary` on. Claude's own figures when the chat ran `/context` since then (`contextSaid`: its
`<local-command-stdout>` lines, `Name: 2.9k tokens (1.5%)`; Free left to the bar), with when it said so; else estimated
(`partsOf`): the first answer's input less your first message (the system prompt, tools, MCP tools, memory files),
pictures at 1,600 tokens each, then skills (the Skill tool's calls and the SKILL.md text it put in) against the rest of
the conversation by characters, scaled so the parts add up to the tokens the meter says are in use. `Usage.tsx`
`ctxItems` draws one bar of marks and a row per part. Gate: the user's (an agent's call refused).

**Continue after the Mac wakes** (`daemon/wakeOffer.ts`): presence's `slept` (main's powerMonitor resume) marks each
tracked agent tab at work then (its stretch, its transcript's mtime). `sweepRunning`'s `wakeScan`: its transcript written
again, its turn's end or a new one, a stop: unmarked; else quiet `WAKE_QUIET` (2 min; `LAKI_WAKE_QUIET_MS`) while the
model is the quiet one (R71 `waitsOn` over the transcript's last 64 KB: a tool of this Mac's, Bash and the like or codex's
shell, called with no result yet is `tool`, and no offer is made, since Continue would cut its command off; checked
again each sweep, and its result landing moves the file's time, which unmarks it), or a retry seen at once: `TabView.woke`, the Reader's strip (*Continue*: `wakeDismiss`, then `send` in interrupt mode with
"Continue"; *Dismiss*: `wakeDismiss`). Once per turn; nothing sent by Laki.

R367, who stopped a turn (`stopWhy.ts`): every Esc the daemon sends goes through `stopTurn(tab, why, { sent?, cap? })`, which puts
`Tab.stopped` (`TabStop`: who and why, read after "Stopped by") on the tab first; `test/stop-why.test.ts` fails on a bare one. An
agent's own Esc into another's terminal is `escBy`. `capHit(w)` (cap.ts) says which cap, `spent`, `max` and its setting's link
(`StopCap`), `whichCap` the same for a waiting bot. `stopScan` (core's sweep, `turnStarts`) takes it off as the next turn begins;
`sent` (stopped to be sent a message) keeps it through that turn. `StopStrip.tsx` draws it; `stopGo { tab, go? }` (API 498, the
user's alone) is its Continue (`capMore`: as much again, past what's spent, then *Continue* to that tab) and its ×; Remove limit
clears the setting by its own call first. A month's cap of a bot has no Continue: today's raise wouldn't lift it.

A354, a cap holds and doesn't cut: past a cap `stopTurns` and `capToolEnd` stop a turn only when `cuts` says so: `settings.capStop` (off unless true), a bot's Spend a day or
month (`capBot`: as its own turns, A348), or a turn begun after `capOver` (`runAt`, or the kept `turnFrom` after a restart: typed in a terminal; a `/goal`'s next turn, `goalHold`). Any other ends first; sends wait as before (`capOver()`), and go as the
cap lifts (`unburn`, `dayEnd`, `capSet`: `queueResume`). `capHold(t)` (the view's `TabView.capHold`, API 513): the cap that holds a tab at work or with a queue, `capHit`'s words;
`StopStrip.tsx` `HoldStrip` draws it, *Raise the limit* is `stopGo { go }` with nothing sent. Tested in `test/cap-hold.test.ts`. ponytail: one long turn may go well past a cap.
