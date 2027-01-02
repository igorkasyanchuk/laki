# AGENTS.md: test/

What this folder's files are. Read the root [AGENTS.md](../AGENTS.md) first: the commands, the architecture, the invariants, the conventions.

## Notes

  - `test/helpers.ts` `fresh()` gives each test a temp `LAKI_HOME` and `HOME`, its own daemon (the build's, `out/main`:
    npm test, test:one and test:changed build first; a build older than src, or `LAKI_TEST_SRC=1`, runs it from source), and the
    fakes in `test/fakes` first on PATH: `claude`, `codex`, `gh`, `open` (records what it would open), `caffeinate` (records its starts and stops), `pmset` (AC power, or what `$HOME/power` says), a shell `tsh`,
    `ssh` (every host is this machine) and `da-probe` (counts terminal query replies). No network.
    A temp folder of a test's own: `tmp(t, name)` (`test/tmp.ts`), gone after the test, kept and printed when it failed or with
    `LAKI_KEEP_TMP=1`; a direct `mkdtempSync` is held to `test/tmp-baseline.txt`. npm test ends by removing what older runs left (over a day old).
    What started the tests never reaches their git (a terminal's `GIT_CONFIG_PARAMETERS`, `GIT_DIR`, `npm_*`: STARTER_ENV,
    `src/shared/env.ts`): gone from the rig's env, and from process.env as helpers.ts loads and test-run.ts starts. Nor
    does a Laki tab's (`scripts/leave-tab.ts`, `leaveTab` and its `LAKI_HOME`): with `LAKI_TAB` set the CLI starts no daemon.
    About 200 ms a rig: its repo made once per test process (per `.laki.json`) and copied, node's compile cache one per
    test process (`NODE_COMPILE_CACHE`), the daemon's pty host started as it loads (`daemon/ptyEarly.ts`); `LAKI_TEST_PROFILE=1`
    prints its parts (repo, the daemon's token, its first ping).
    Its share: 15% of the files' time (test:report's *Time in fresh()*, 3 Dec 2026: 231 ms a call by the median under
    npm test's load, 140 on a quiet Mac, the daemon's start nearly all of it).
  - `shared()` (helpers.ts): one daemon for a file's tests. `const world = shared()` at the file's top, then `await world(t)`
    where a test had `await fresh(t)`. Before each test after the first: the daemon's `testReset` (main.ts, a rig's daemon
    only: its tabs closed, worktree workspaces deleted, state.json's state as it started), `$HOME` emptied but the data
    folder, a new copy of the repo, an empty `rig.out`. Only for tests that pass fresh no options and never stop or start
    the daemon; what the data folder keeps (extensions, logs) and modules keep in memory (alerts, scans' caches) carries
    over, so a test reading those keeps `fresh(t)` (widget.test's trash test, widget-check's Pull main starter).
    On: hunk, cli-agents, widget-check, widget, pr (5 Dec 2026, one at a time on a quiet Mac: 83 s to 67 s; pr 45 to 38).
  - The fakes echo their arguments and prompts; tests lean on that. `FAKE_SCRIPT=<file>` (only `scripts/demo.ts` sets it,
    for the README's stills) makes claude and codex talk like the real ones instead (`test/fakes/script.cjs`: per
    workspace, tool lines and a summary); the hooks and menus stay the same. No test may depend on it (`test/agents.test.ts`).
  - `test/cloudflared` is a fake that's off PATH: a test links it into `$HOME/bin` (first on PATH) to install it.
  - Never let a test touch the real `~/.laki` (or `~/.laki-electron`), `~/.claude` or `~/.codex`. The rig also
    sets `LAKI_PAGE` to a folder of the test's own, so remote access never serves the build.
  - The rig's daemon has `LAKI_TEST_PARENT`, the test's pid: it shuts down once that process is gone (main.ts, every
    2 s), so a test run killed midway leaves no daemon running (`test/restart.test.ts`).
  - Waits: `until(f, what, ms)` polls (a pass returns at once), `seen(app, e => …)` waits for a daemon event on a
    connected window; both limits are multiplied by `SLOW`: `LAKI_TEST_SLOW=2`, else from the load as the file
    starts (1 to 3); `sleep` is as written. A timeout says what it waited for and the multiplier.
    The PR timer's scans: wait for `prScans`' count (`scans(rig, n)` in pr-background.test.ts), never seconds; its `ahead` moves their clock.
  - A file's tests run one after another, the files 4 at a time, the longest first (scripts/test-order.ts): keep a
    file under a minute of a full run (test:report's medians; `ai`, `pr`, `restart` and `worktrees` about one), else
    split it by topic as `daemon` was (`agents`, `presets`, `restart`, `worktrees`), `api` (`api-remote`,
    `api-workspaces`), `cli` (`cli-tools`), `agents` (`agents-agy`, `agents-more`) and `workflow-runs` (`workflow-where`), or it's
    the run's tail.
- **Trying the UI in a browser**:
  1. `npm run demo -- /tmp/laki-x` builds a temp world (a repo, 3 workspaces, fake agents; `LAKI_DEMO_MANY=30`: 30) and a daemon
     that accepts the dev origin. It prints a URL with the port and token in the hash. To try Expose to the
     world, `ln -s $PWD/test/cloudflared /tmp/laki-x/bin/`.
  2. `npm run dev:web` serves the renderer on :5199; open that URL.
  3. Afterwards stop it: `LAKI_HOME=/tmp/laki-x/data node out/main/cli.js stop`, then stop vite.
- `npm run test:sheet`'s `LAKI_SHEET_WALL=bright|dark` (smoke.ts): a desktop painted under the glass (a capture has none:
  the window's vibrancy isn't in it), to compare a look's glass over a bright and a dark one.
- `npm run test:ui` (`scripts/ui-smoke.ts`): first a short launch of its own on an empty data folder (no state.json, no
  project; its daemon the app's own, `test/fakes` first on PATH; main's `LAKI_SMOKE_FIRST`, `firstRun`): the Welcome
  screen (`first-*.png`). Then a demo world of its own, the built app (`out/`) in Electron with
  `--laki-smoke=<dir>` (main's `uiSmoke`, smoke.ts): Projects, Reader, the Review tab, New workspace, Settings, Board, Schedule,
  AI, Workflows and ⌘K, each opened (its laki:// link, a click, a key), a selector of its own waited for, failed by
  ui.tsx' Boundary (`.boom`), a console error or a control out of place (`sticks`: past the edge of the card it's in, over
  the one beside it, or cut in half by its box; U170: or the window's frame able to scroll, `shifts`; `settings-fit` does every Settings section at 1440 and 1000 px); a screenshot each. A Markdown file's Mermaid charts (E23): the good one a
  picture that decodes, dark and light, the broken one its code and why. A PDF's notes (E26): a box dragged, a note typed, Send ready, not sent (off a Mac skipped, and said: macOS draws the PDF); a
  merged PR's follow-up strip and `/secret`'s dialog; the three are the sheet's pages too. A workspace a bot started is the
  walk's `bots-work`. `LAKI_UI_STEPS='^projects$|art-|mermaid'`: only the
  steps so named, in ~20 s, while you write one (one may need those before it). Then the flows (E3), each done as you would (a right
  click, a menu's item, a dialog's button) and waited for: archive with an uncommitted file (the dialog names it), Undo
  from the toast; the Review tab's Revert this file, Undo; F1's rewind to a kept turn and its undo; Merge on a green PR
  from ⌘K (the fake gh's log has it). It spawns Electron's binary, not `.bin/electron` (a node script: a version
  manager's node shim can't find node under the temp HOME). A step that fails runs once more where it stands (`again` in
  result.json, its first picture `<n>-<step>-first.png`): the output says why it first failed and `flaky: <step>`, or
  `failed twice: <step>`, which fails the walk; so a step must be able to start over. A step that waits for `:focus`,
  `:focus-visible` or a focus event needs `front(true)`: with another app in front no page has them. The whole walk takes
  ~11 min, more on a busy Mac; it's killed as hung after 45 (`MOST_MS`). Its window shows on your screen meanwhile; other windows may cover it (`DRAWS`), a display that's off may not.
- Sleeps in tests: `until`/`seen`/`viewed` (a view sent with a tab's status: changed()'s 30 ms passed) where there's a
  condition. A sleep stays where a test proves nothing more happens (once per head, not its own event, dropped past a
  limit), where it waits out a timer of the code (answer's hold, the SIGKILL check), or makes a race on purpose.
  A code timer a test waits out has an env knob, set per test with `fresh(t, { env })`, the sleep a little past it:
  `LAKI_QUIET_MS`, `LAKI_ANSWER_HOLD_MS`, `LAKI_CODEX_LATER_MS`, `LAKI_FALLBACK_MS` (core.ts), `LAKI_KILL_AFTER_MS`
  (resources.ts), `LAKI_SWEEP_MS`, `LAKI_VIEW_FRESH_MS` (viewFacts.ts), `LAKI_PARENT_MS`, `LAKI_LOOP_REPORT_MS`, `LAKI_WHO_LOG_MS` (main.ts), `LAKI_PR_SKEW_MS` (core.ts agentSaid's clock skew), `LAKI_PR_SOON_MS`, `LAKI_PR_SCAN_MS`, `LAKI_PR_NONE_MS`, `LAKI_PR_UNPUSHED_MS` (pr.ts), `LAKI_GH_HOUR_MS` (main.ts' ghHour), `LAKI_PORT_SCAN_MS`,
  `LAKI_FLOW_RESUME_MS`, `LAKI_RUN_ENDED_MS`, `LAKI_PUSH_WAIT_MS`, `LAKI_CLIENT_LOG_MS`, `LAKI_WIDGET_LOG_MS`,
  `LAKI_REPO_WATCH_MS`, `LAKI_DISK_LOW_MS` (resources.ts' diskLowTick), `LAKI_USED_SAVE_MS` (core.ts `used`: a tab's use on disk), `LAKI_MCP_AUTH_MS` (mcpAuth.ts), `LAKI_PROBE_AGAIN_MS` (agentCli.ts: a CLI's question that failed, asked again), `LAKI_HINT_MS` (the CLI's "Approve this terminal"), `LAKI_PTY_RETRY_MS` (ptyHost.ts' waits, with commas), `LAKI_PTY_ASK_MS` (its 5 s for an answer), `LAKI_TG_GAP_MS`, `LAKI_TG_ALBUM_MS` (tgAlbum.ts), `LAKI_TG_PAIR_MS`, `LAKI_TG_LIMITS` (telegram.ts). A sleep over a second says why.
- The rig's zone: importing `helpers.ts` sets `TZ` (an `Etc/GMT` one, no DST) so local time is about noon whenever the
  tests run; times stay real. `LAKI_TEST_HOUR=0 npm run test:one -- …` tries another hour (a test that counts on the
  hour fails there); your own `TZ=` does nothing to a file that imports it.
- Day-bound tests (runs a day, day sums, a limit's reset "ten minutes ago") take the rig's clock, never this Mac's:
  `fresh(t, { now: localNoon() })` starts the daemon's clock at local noon (shared/clock.ts, `LAKI_NOW`, honored by the
  rig's daemon only) and `rig.now()` reads it, so they pass at 23:55, at 00:05 and on a DST night alike; the ticks'
  `now` param (main.ts `TEST_CLOCK`) still moves a tick on its own. Only schedule.ts, the meters' today and a limit's
  reset read that clock: compare those with `rig.now()`, anything else with `Date.now()`.
  `LAKI_TEST_SLEEPS=<file>`: each sleep's place and ms appended to it (the whole run's: 90 s in 213 calls, from 226 in 246).

## Files

| file | what |
|---|---|
| `test/` | fakes for every agent (`claude`, `codex`, `agy`, `grok`, `opencode`); `daemon` (and by topic: `agents` (each agent's hooks), `presets` (how agents start), `restart`, `worktrees`), `update-resume` (updates in a row and a crash: every agent back in its own chat), `api` (errors, edge cases, daemon start; `api-remote`: tunnels, remote access; `api-workspaces`: workspaces and projects), `shells` (shell tabs, Terminals and Browsers), `pr` (PR feedback), `pr-background` (the scans' GitHub quota, a merged or idle workspace archived), `gitlab` (MRs through `fakes/glab`), `cli`, `cli-tools` (laki mcp, wait, doctor, events, completion), `cli-agents` (the CLI from an agent's tab), `agent-gates` (what an agent's call may not do: removes ask, its own workspace's files and tabs, no merge, the user's settings, Recording mode), `workflow`, `workflow-runs`, `workflow-agents`, `workflow-events`, `workflow-pause` (Pause after this block, Resume), `workflow-blocks` (parallel blocks, a workflow run as a block), `workflow-simulate` (W7: a simulated run, its answers, a replay), `remotes` (a fork's GitHub remotes: issues and PRs of each), `e2e`, `snapshot`, `limits`, `layout`, `qr`, `highlight`, `template` (text.ts; theme ids and looks), `ask` (waiting menus), `perm-secrets` (X1: an ask with a secret in it), `markdown`, `contrast` (every theme's text, hints and button labels: WCAG ratios), `actions` (Run ▾'s), `usage` (plan limits, a fake server), `schedule` (`when.ts`, scheduled tasks), `links` (laki:// links), `push` (phone pushes), `fun` (memes, a fake server), `telegram` (Settings › Telegram against a fake Bot API), `ssh` (projects over SSH, `fakes/ssh`), `widget` (templates, widgets, the two that come with Laki), `resources` (memory by tab, sleep and wake), `ai` (Laki AI's backends, key, log), `bot-follow` (what a bot waits on and hears: a tab asleep, reused, read by its screen, a restart, the model down, a question open), `bots` (Bots: made and set, kept to their projects, an ask on the fake OpenRouter, the view, its spend a day, off, deleted to the Trash; wake-ups: one per event, merged while busy, none for another workspace, the cap, Done:, 20 a workspace, Stop; laki_bot_remember: in its next prompt, the oldest learned one going), `plans` (specs and brainstorms, their MCP tools), `help` (laki_help's guide search), `meter` (context and usage from fake transcripts, prices), `statusline` (Claude's status line kept, yours run after, its context and limits), `keys` (Settings › Keys' resolution, matching, clashes, ⌘K commands), `perm-mode` (a running claude's permission mode), `turn-alerts` (a long turn, Continue after an API error), `glyph-fx` (a status mark's one-shot effect), `goals` (a goal Laki runs for gemini: reached, failed at its turns, paused by yours), `radar` (Collision radar), `check` (Done check, the Proof card), `plan` (the agent's plan, live), `next-step` (One next step), `reader` (Reader view, its chips, MCP Apps, laki-ui), `drafts` (the Reader box's unsent text carried to New session's or Trim and fork's tab), `fallback` (Auto fallback at a plan limit, a model too new for the installed claude), `alerts` (laki alert: the card, its choices, closed), `program` (OSC 7501), `browser-budget` (hidden pages over a memory budget), `turn-history` (kept turns: across a restart, a turn's diff, rewind and its undo, a workspace from a turn, refs gone with the workspace; Since I reviewed), `review-notes` (the full review's comments kept in the daemon), `docs` (the numbers the docs state, checked against the code), `upgrade` (a new app on an old daemon), `ptyhost` (the pty host's protocol, versions, a daemon killed and started again), `ptyhost-upgrade` (an older host started again on this protocol once its last terminal ends), `agent-cmd` (an agent's command line: what stays off argv), `a11y` (every `<button>` in the renderer has a name: text, `aria-label`, `title` or an `<img alt>`), `css` (no restyle of the whole window: no `*` under a `:has()`, BlockNote's suggested edits out), `acp` (an ACP agent tab with `fakes/acp-agent`), `cursor` (cursor-agent: its hooks read, its models, its approval menu, a tab of it with `fakes/cursor-agent`: Laki's plugin, Esc, an error, a restart's resume), `clients` (trusted clients: a detached process with a client token, its scopes, Recording mode, laki mcp's tools, revoke), `client-gates` (which methods a client's scopes allow, over every method: no daemon), `gates-snapshot` (every access set gates.ts makes from GATES, pinned in `fixtures/gates-snapshot.json`; `UPDATE_SNAPSHOT=1` writes it again), `sheet` (Excel workbooks as tables), `env-keys` (secret env values in the Keychain through `fakes/keychain-security`, an old state.json migrated), `walk` (the Review tab's Walk through: hunks, the answer's check, the fold, `reviewSteps` with a fake OpenRouter: helpers.ts `openrouter`, ai.test.ts' too), `view-share` (the renderer's structural sharing), `ai-credits` (OpenRouter's credits and spend in Usage), `schedule-copy` (a scheduled task's Duplicate), `schedule-skip` (its Skip next run), `schedule-away` (on away and back: presence, a wake, `{{away.*}}`), `schedule-report` (Report to: a tab, Nothing to report, its maker, gone: to you), `schedule-bot` (a task that asks a bot: its chat at its time, its answer the result, skipped past its spend a day, the user's alone, a report to a bot, its bot gone: off), `build-out` (build output of idle workspaces: ignored, links, recent, busy, DerivedData), `browse-leave` (the agent browser's `--leave`), `own-work` (Laki's own work: the run counter, ownWork), `desktops` (Desktops: the pure part, each one's status, the daemon's methods), `screens` (no daemon: each captured screen in `fixtures/screens` read as its state by shared/screens.ts, a neutral one as none; `newerThanTested`), `briefs` (Brief: the message, the daemon's methods), `ask-steps` (several questions at once: answered, the current one, a skip, Change, Submit; the fake claude's `quizzes`), `loop` and `loop-daemon` (an agent failing the same command), `osc52` (a program's copy to the clipboard), `swipe` (rows' swipes), `tool-days` (what agents call), `safe` (safe mode after young deaths), `split` (laki split --dry's planner: layers by imports), `can` (laki can's groups), `load-order` (every daemon module imported first, each in a process of its own: none reads another's const or let as it loads), and edge cases for branch coverage: `units-more` (pure functions), `cli-more` (CLI, MCP, HTTP), `services-more` (usage, memes, widgets), `core-a` and `core-b` (core.ts by halves; their own `ssh`, `ps`, `lsof`, `cloudflared` stand-ins in the rig's `$HOME/bin`) tests; `release-run` (npm run release:laki: the real release.sh in a toy repo, killed and gone on with; macOS only; not in test:fast); `helpers.ts`; `flows.ts` (the workflows' tests' shared files); `fakes/`; `cloudflared` |
| `test/onePdf.ts` | a small PDF made by hand: pdf.test.ts', and the demo world's artifact |
| `test/office.ts` | the smallest Word document, Excel workbook and PowerPoint deck, and one locked (zip.ts) |
| `test/stateDiff.ts` | E46: what one state.json lost to another, by path (`lost`): state-compat.test.ts |
| `test/wake-on.test.ts` | A36: `laki wait-on --until` (wakeOn.ts) |
| `test/web-pics.test.ts` | an answer's web pictures wait for a click (renderer webPics.ts) |
| `test/save-stop.test.ts` | R384: a stop between two writes of state.json writes the one due |
| `test/show-file.test.ts` | S51: what an agent, a bot and Laki AI may put on the screen (daemon/showFile.ts) |
| `test/show.test.ts` | laki_show (daemon/showWhat.ts): files by a name, candidates, compare, the CLI, a bot's and Laki AI's, a form's typed answer |
| `test/show-page.test.ts` | F35: an agent's live page: its sandbox, the bridge only with `?show=1`, whose answer counts (shared/showBridge.ts) |
| `test/show-queue.test.ts` | U56: agents' windows in turn, none that asks dropped (shared/showQueue.ts) |
| `test/agent-switches.test.ts` | Max subagents at once, Codex's background compaction, Show thinking (the Reader's read and everyone else's), `laki tab --session` |
| `test/resume.test.ts` | shared/resume.ts: each agent's resume command |
| `test/creator.test.ts` | U127: the status bar's Created by (shared/types.ts `madeBy`): the open tab's maker, else its workspace's |
| `test/term-links.test.ts` | U126: renderer termLinks.ts: the rail's pick, a web address' click |
| `test/page-auto.test.ts` | U128: renderer pageAuto.ts: which page previews run by themselves |
| `test/bot-settings.test.ts` | U130: a bot's Settings: each field in one card, named, none lost, saved over the same RPC |
| `test/cloud-folder.test.ts` | R381: a project in a folder a cloud service syncs: asked first, said, listed by laki doctor |
| `test/bot-events.test.ts` | R391: a bot's queue of events past its most: a join's held results stay, the rest are cut and counted |
| `test/bot-owes-done.test.ts` | R383: what a bot owes the one that asked ends as its result reaches it; an archive after that says nothing |
| `test/conn-start.test.ts` | F269: conn.ts loads no undici: the hook's and the CLI's start |
| `test/first-load.test.ts` | F272: the window's first load reaches no price table and no bot starters |
| `test/view-facts.test.ts` | F273: the view's kept disk facts, dropped by Laki's own writes; doctor's cost of a view |
| `test/git-lock.test.ts` | F280: a lock git left behind: left over, held, outside the git folder, a link (no daemon) |
| `test/lan.test.ts` | M54: the local network's door on a loopback stand-in (`LAKI_LAN_IP`): no PIN, wrong ones, the right one, Host, Origin, plain http, Stop, a restart |
| `test/fork-setup.test.ts` | S111: a fork's PR held through a restart, a trust, a restore, the trash, a workspace off it; Run setup…'s look and run; your own repository's as ever |
| `test/branches.test.ts` | F279: the overview (one fetch, filters, an agent's own only), an update of many (merged, asked, skipped with why; none woken or pushed) |
| `test/bot-auto.test.ts` | A184: a bot's question that answers itself: once, over a restart, not the user's turn; an answer, Wait for me, Pause all |
| `test/stop-why.test.ts` | R367: spend caps off till set; a stopped turn says which cap or who; Continue; no bare Esc in the daemon |
| `test/issue-taken.test.ts` | A195: a bot's second start on an issue: refused, `why`, two at once, another repo's number, an open PR |
