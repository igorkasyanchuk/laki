### Bots: what they run on, their levels and background commands

**Fallbacks** (R16, `Bot.fallbacks`, `BOT_FALLBACKS`; botSet checks each as its own backend, profile and effort): a
turn whose error says a plan's limit (`limits.ts` `limitHit`) goes on the next one `fallbackWhy` passes (not its own,
ready, and for Ask me not codex exec, which can't ask per action), each skipped one a Laki line; `Bot.limited` (its
backend, the reset `limitReset` read, else an hour, the fallback's index) starts later turns there (`runsOn`) till the
reset, then a line and back. A CLI's session (`resume`, by backend and profile) hears what it missed (A133, `aiSeen.ts`): the
whole chat (`earlier`) when it has none there, else what was said after its last turn on it (`seen`, in the chat's
file), as data before the ask; one that's gone begins again in the same turn, unless a tool ran. The call log's row names the backend that ran (`runWith` sets it). A new list, backend or profile
clears `limited`.

**At its limit, nothing to go on with** (A181): `runWith` leaves `Bot.limited` without `on` (`limitedNext`: the soonest reset of those it
tried; none said: 1, 2, 4, then 6 hours), and `limitOf` (botHold.ts) is the one reason both its events (`botsWake`) and what it's
given (`holdNow`) wait: the failed wake-up is no try (events as they were, its workspace's wake given back, no error line), a
kept ask is held as A131's. Said once a limit (`said`, kept with it): a line in its chat and a notice (*Run on…*, *Try now*). An
answer of its model ends it (`botUnlimited`), your own message asks at once, as do *Try now* (`botShowNow`), another backend or profile and a
fallback added; else the timer at the reset (`limitTimer`, set again as the daemon starts). `limitHit` reads a backend's own prefix
(*codex exec: You've hit…*); `limitReset`, an agent's screen's, doesn't.

**Levels** (`Bot.level`: Laki only unless set; Settings › Permissions; Full needs botSet's `confirm: 'FULL'`). At Ask me
and Full its CLI runs under `sandbox-exec` (`bots.ts` `botBox`, `shared/wrap.ts` `wrapProfile`; S18: on Linux under bubblewrap, `bwrapArgv`'s same rules, its net list by the proxy's env only; the profile or bwrap's arguments in a 0600 file of `run/`, never argv, removed by `BoxRun.done` as it ends): cwd and writes its
work folder (`<bot>/work`) and Read & write folders (and its account's), reads its artifacts and the call's own files
in Laki's data folder, none of the rest of it nor `SECRET_HOME`; the network all, or `Bot.net`'s sites through Laki's
proxy (`proxyFor('bot-<id>')`, wrapBox.ts' list). It can't read daemon.json there, so its `laki mcp` runs outside
(`ai.ts` `mcpBridge`: this turn's unix socket in the temp folder, `nc -U` its command, the profile's `sockets`).
claude: no `--tools Read`, `--add-dir` for its folders and projects, Full `--permission-mode bypassPermissions`;
codex: `sandbox_mode="danger-full-access"` inside Laki's (a seatbelt can't nest), so Ask me is Full there; ACP: grok's
profile without `tools:`, opencode's permission `allow` at Full, a permission at Full allowed unasked. `aiPermission`
for a bot: Allow once, **Always: …** (`Bot.allowTools`, S37, `permCard.ts` `toolKey`, its words on the button
`toolKeyLabel`: a tool; A54, an MCP tool with one of `MCP_ARGS` (repo, owner, project, path, url…) as a short string: `server__tool(<arg>:<pattern>)`, its value up to its last `/` then `*` (*create_pull_request · repo acme/\**), matched by `toolOk` as a glob, another value asked again; `Bash(<program> <subcommand>:*)`; or `Bash(<the command>)`, word for word, for an `EXACT`
program (`rm`, `node`, `curl`…) or an option as the second word; `BashBackground(…)` for one left running, S38; a
chained or redirected one, or one with a secret in it, has no Always and is asked each time; an entry too broad for
that, kept before, is asked again), Deny; an Edit or Write outside its writable folders is denied unasked. OpenRouter's and
Your endpoint's shell: `laki_bot_run { cmd, cwd }` (`botShell`: under the same box, in its work folder, a folder of its
or a project's; Ask me asks first, the card with its folder; a plain env, Stop ends it; A193: past `FG_MS` (280 s from the call, its card's wait in it: a CLI gives up on an MCP call at 5 minutes), the same child joins `procs`, `keep`, answered `running: true`; no room under `PROCS_AT`: stopped, that said; each output's last part, `cut`). `background: true`: its pid back at once,
`ps`, `stop`; R29: a stop of the daemon awaits `procsStopAll` (SIGTERM to each group, SIGKILL past the grace), any other
exit SIGKILLs them; those at work are in `<bot>/procs.json` (0600, with ps' `lstart`), so a daemon killed outright
leaves them and the next takes back each whose pid runs with the same start time (`procsAdopt`, `adopted` in the view;
Stop works), dropping the rest. One that ends by itself is told to its bot in the thread it was started in (A136,
`procTold`: how long, its exit code, its last 2 KB scrubbed; an adopted one's end is looked for each tick, its code
unknown); one stopped by you, by the bot or by a stop of the daemon isn't. Its Activity's *Log* is `botProcOut { id, pid }` (the window's alone; botWork.ts): the last
32 KB it printed, through `modelParse.ts` `printed` (colors and overwritten lines out) and scrubbed, asked again every
2 s while it works. U83: the live strip over its chat box (Bots.tsx `BotLiveStrip`) has a Stop for each command still at
work too (`botProcStop`, as Activity's; a failure said under it).

**Who waits on a turn hears its real end** (R183, botFollow.ts): a workspace archived (`archivedNow`) or deleted (`dropWs`) tells each bot
still waiting on one of its tabs at once, with the first lines of what never went (`followsLeft`: a report of no workspace's, as that one
is gone), and drops the tab's queue, marks and follows, so a restore types nothing old (your own unsent ones are named in the archive's
ask). An interrupt by one bot (`ownEsc` keeps whose) tells the others armed on that turn. `followAnew` gives a new object, so a wake-up
under way never stops what's followed since. `laki ask` over a restart: `Tab.asked` keeps what was typed into its target meanwhile
(hashes, 20), till the last ask on it ends.

**A silent turn** (A134, `botSilent.ts`): nothing from its agent (a line of claude's or codex's, an ACP update) and no tool
at work for 10 minutes: one Laki line in that chat, one push, the view's `silent` (the chat's strip: *Stop and go on*, aiStop;
*Keep waiting*, `botKeepWaiting`: the 10 minutes over again). 20 minutes, and the turn isn't yours (a wake-up, a routine, another
bot's message): ended with `silentWhy` as its error, never `stopped`, so `retrySplit` tries its events again. No silence: a tool
at work for up to 30 minutes, a permission or question that waits on you, the Mac's sleep (`flowSleep.ts` awake).
`LAKI_BOT_SILENT_MS`: the three times, with commas.

Files with a new workspace or tab (F85): `laki_new_workspace { files }` and `laki_new_tab { files }` go through main.ts to `botNewFiles` (botWork.ts):
checked and copied by `filesTo` before anything is made, into `files/<ws>/` for a tab, `files/_global/<time>-<hex>/` for a new workspace (what a
sandboxed agent may read once its first prompt names it: `keptNamed`); the prompt ends with *Files (copies):* and their paths. Not without a
prompt, nor to an SSH host's; an agent's or a client's `files` are dropped.

What you sent over a restart (R181, `aiBack.ts`): a bot's chat and threads keep your `queued` in their files; `aiResume` loads each
with some as the daemon starts, and `botsWake`'s first step sends one at a time, once its bot may work (not paused, off, snoozed, quiet nor
past its spend, a free place); `botsTick` looks again while some waits (a new day, Bots on again). A phone's, Telegram's, Slack's and a scheduled task's report are only counted (`left`) and said in the chat. A bot that asks you for another one:
its asker, the chat and the card are kept in its `asks.json` (`picking`), and `asksBack` waits for the pick again.

A195 (`issueTaken.ts`): before a bot's own `wsNew` (main.ts' call; not `wsFan`, a workflow's or yours) `issueClaim` finds the issue it's
for (`issue`, else the prompt's first link when it's one of that project's) and a live workspace started from it, else an open PR that
closes it (`issueList`, a minute's cache; GitHub not answering: only what's here counts). Refused with where, whose and the PR; a
workspace out of its projects or hidden by Recording mode isn't named. `why` (20 characters or more) lets it, in its Activity. The ref
is claimed until the call ends, so two at once make one.

**Its spend by why** (bots.md's *Turn records*, `botTurns.ts`). A194: the trigger line has `why` (`whyTurn` in ai.ts: who asked, never the words; `BotFrom.checkin` from the event of a check-in), the end line
`quiet` (*Nothing new*, and no call that writes: a tool's `does`, a list or a look of a writing one by its `op`, a CLI's own readers). `botSpendBy`
(the window's, `laki bot cost --by`; no agent's) reads each file's first 1 KB and last 64 KB, kept by name and size: turns and cost by why,
`quiet` of the `wakes`; a record from before by its origin, else *other*.
