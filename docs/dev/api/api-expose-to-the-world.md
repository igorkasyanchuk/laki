- expose to the world: `cloudflared` (its version, none when missing; the default emails; with `ws`, its project's
  `expose`: what the popup starts from; `named`: settings.tunnel's, when set), `tunnelStart`
  (`ws`, `port` (never the daemon's own), `mails`, `hours`: resolves with the URL; `host`: a permanent one, refused from an agent), `tunnelStop`,
  `tunnelCheck` (Settings › Tunnels: cloudflared, `cert.pem`, the named tunnel in `tunnel list`, its credentials file
  beside the certificate or in `~/.cloudflared`; `name`, `domain`: the form's as typed, Settings saving 300 ms later);
- worktree actions: `diff` (git's text but its last newline: a hunk to revert must match; `since` a sha: from that commit of the branch instead, Changes' Since; `from`: the merge base, or
  `HEAD` when it has none with its base: deleted), `baseBranches` and `wsBase` (Changes' base: a worktree's local and
  origin's branches, `gone`; a new `Workspace.base`, local else `origin/<b>`, its own branch refused, agent-refused),
  `run`, `ship` (U5, the Ship sheet's, all optional: `files`, the paths to commit, each `inside` and one of
  `treeOf`'s changes against HEAD (no renames), the commit's tree HEAD's with only those taken from it, the rest left
  uncommitted; `title`/`body` gh's `--title`/`--body` (glab's `--description`) instead of `--fill`; `draft`; `base`,
  the PR's (said: always passed); `reviewers`, logins or org/team, `--reviewer`; `mode` `commit` or `push` stops the
  script there; `allowSecrets`: below), `shipBody` (Update description: scans.md), `shipDraft` (the sheet's start: `treeOf`'s files with +/−, `ahead` of the base, `secrets`: the secret check's finds over every uncommitted file, a `title` from the
  name, else the first prompt's words, a `body` from the first prompt and the agent's last answer, no model asked;
  agent-refused: it quotes the chat; `owners`: ship.ts `ownersFor`, the CODEOWNERS owners of the PR's paths, its commits
  on the base and what it would commit, by the first of `CODEOWNERS_AT` at HEAD (shared/codeowners.ts, `test/codeowners.test.ts`),
  without gh's login (`ghLogin`); GitLab's none: its file has sections and groups glab's `--reviewer` doesn't take; the
  sheet's Reviewers start with them, chips to take out). An agent's `pr` ship (`agentCaller`) asks them all when it names
  no `reviewers`, and is refused one outside them (`test/ship-owners.test.ts`). The secret check (ship.ts `shipSecrets`, share.ts `findSecrets`: the masking's
  `SECRETS`, each with its kind) runs on the lines a push would publish: each commit of the branch that neither its base
  nor `origin/<branch>` has (`rev-list --no-merges`, 200 at most, oldest first; a key added, then taken out, is still in
  its history; a root commit against the empty tree; a merge's own lines aren't read; a rev-list that fails stops the
  ship), then HEAD to the tree it commits (`diff-tree -p -U0`); a find in a commit carries `commit` (its short hash), the
  sheet says it, the CLI too, and Untick isn't offered for it. A deleted file, a lockfile or a binary one skipped; a text
  file over 1 MB isn't read but named, as are the commits past the 200 newest (`shipDraft`'s `unscanned`, the sheet's
  line, the workspace's log on a ship). The push sends that commit (`<sha>:refs/heads/<branch>`, then its upstream set),
  never what HEAD is by then; signed when `commit.gpgsign` is on (commit-tree's `-S`: it doesn't read that setting). The commit is exactly the tree checked, on the HEAD read before it (`LAKI_PARENT`): `commit-tree`, then
  `update-ref HEAD <new> <parent>` (the branch moved meanwhile: nothing committed, ship again), never `git commit` on the
  worktree's index (the agent's, still writing); pre-commit, prepare-commit-msg, commit-msg and post-commit run as git
  commit runs them, pre-commit on a private index holding that tree (one that changes it stops the ship); the
  worktree's index is then reset to the new HEAD (`test/daemon.test.ts`). Thousands of paths never make one argument list past
  the OS's limit (E2BIG): `ls-tree` and `diff-tree` take them in parts (`chunked`: 500 paths or 100 KB), `treePick`'s
  `update-index` reads them on its stdin (`-z --index-info`; a host's in parts of argv). A find stops `ship` before the commit with
  `{ secrets: [{ file, line, kind, masked, hash }] }` (masked: `sk_l••••`, never the match; hash: sha-256 of the
  workspace's id and the match); `allowSecrets` passes it: `true` (`laki ship --allow-secrets`) once, or the hashes the
  sheet's *Not a secret* named, kept in `Workspace.secretOk` (200 at most; `wsOut` leaves them out of the view).
  `agentNo` refuses `allowSecrets` from an agent, as `ship` does itself; a workflow's Ship block fails with the list
  as its output. A PR's body ends with the last Done check's section (shared/proof.ts `proofMd`: `## Checked by Laki`,
  a line per script with pass or fail and its time, the second opinion's verdict, `touches:` for what the turn touched;
  no output, paths or words; masked by share.ts `redact`; core.ts `proofOf`), after the body given or the template's
  (none and no template: shipWords' body, the sheet's, so not `--fill`), when the proof's `tree` is the one shipped;
  `proof: true` (`laki ship --proof`) adds it also when stale, as *Checked before the latest changes*; `proof: false`
  (`--no-proof`) never; a body with the heading already gets none. `shipDraft` gives `proof` (`yes` or `stale`) and
  `checked`, the section, which the sheet puts at the body's end to edit (*Add what Laki checked*, on when `yes`) and
  ships with `proof: false`. `walk: true` (`laki ship --walk`, the sheet's *Add reading order*, off unless ticked, kept
  per project in `laki.shipWalk`) adds the Review tab's kept Walk through (ai.ts `reviewSteps` `kept`: no model call)
  as shared/walk.ts `walkMd`'s *How to read this*, masked by `redact`, after the proof; only one of this diff that
  `walkFresh` calls current (no more than a quarter of its hunks in Everything else); `shipDraft` gives it as `walk`
  (none: no box). The daemon writes it: the call carries a flag, never the text. A repo with a PR template (core.ts `prTemplate`: the first of shared/prTemplate.ts'
  `PR_TEMPLATES`, GitLab's `MR_TEMPLATES`, a regular file inside the worktree through `inside`, its first 20 KB; on a
  host one that isn't a link) gets `fillTemplate`'s body: its HTML comments gone, the answer and the task under its first
  heading like a description (What, Summary, Description, Changes), else before its first heading, its checklists as
  they are; `ship` with no `body` in `pr` mode (`laki ship` without `--body`) uses it too, a `body` given wins; Changes'
  Revert (not a `git: false` project): `hunkUndo` (`path`, `hunk`: the @@ line and its body as `diff` gave it, refused
  as "changed since you looked" when the diff read again hasn't it, or the file runs into the 4 MB cut; `lines`:
  indexes into its body; a forward patch from the worktree to the base, `git apply --check` then `git apply`: a temp
  file here, stdin over `sshIn` on a host; a new file taken whole goes, a deleted one comes back whole only),
  `fileUndo` (`path`: its status from `--name-status -M`, untracked as A; its content first kept by `hash-object -w`;
  `git restore --source=<base> --worktree`, an A removed, an R's old path restored and the new removed), `hunkRedo`
  (`id`: `git apply -R`, or the blobs written back; `undos`, the last 20 per workspace, kept in `<data>/undos/<ws>.json` too, 0700/0600, read on first use, rewritten on a
  push or a use, gone with the workspace (`dropWs`' `undoDrop`), a patch over 2 MB in memory only; not in the backup); nothing staged;
  the side panel's: `files` (also a prompt box's @; T17: an agent lists its own workspace's only, never a project's; S16 below), `fileNew`, `imageRead` (a picture anywhere on this Mac by its full path, for a terminal link's hover card: an image's extension and bytes, 10 MB; not over remote access), `tabPath { tab, path }` (files.ts: a relative path ⌘-clicked in a terminal, from the shell's folder now (lsof) up, then the workspace's: `{ path }`, none when it's nowhere or on a host; an agent's never, AGENT_NO), `fileSearch { ws, q, case?, word?, regex? }` (the finder's Text: `git grep -n -I --untracked`, what git ignores out; `fileSearchAll` (`project`, the same options: each of its workspaces that isn't archived through `fileSearch`, `SEARCH_ALL` 2,000 matches in all; `{ groups: [{ ws, name, files: [{ path, hits, changed? }], total, cut }], skipped: [{ name, why }], cut }`, `changed`: the file differs from that workspace's base, `git diff --name-only <base>` and its untracked ones; an SSH host's workspace, or one that failed, in `skipped`; a bad regex is the error; AGENT_NO and FROM: an agent searches its own); a plain folder's `grep -rnI` without SKIP_DIRS (never git there: noNested); `-F` unless regex (`-E`), `-i` unless case, `-w`; the first 500 matches `{ files: { path, hits: { line, text } }[], total, cut }`, a line cut at 300; 15 s), `fileRead` (text up to 512 KB, an image as a data URL, or binary: size only; `lossy`: not UTF-8; `base`: an image as `git show <diffBase>:<path>`, for Changes' before), `fileWrite` (`text`, `was`: the text the edit started from, refused as "changed since you opened it" when the file isn't that any more, unless `force`; only a whole UTF-8 text file; written in place, its mode kept; on a host, `cat >` over `sshIn`), `prThreadReply { ws, thread, body }` and `prThreadResolve { ws, thread, resolved?, body? }` (#1: gh's GraphQL `addPullRequestReviewThreadReply`, `resolveReviewThread` / `unresolveReviewThread` by the thread's node id; a body first as a reply; GitHub's only; the user's: AGENT_NO), `prThreads` (each thread's `id`, `startLine`, `side`: LEFT when a range starts on the old file's, `hunk`: its first
  comment's `diffHunk`; comments hidden on GitHub left out, `prTalk`'s too), `prComment` (`path`,
  `line`, `side` LEFT/RIGHT, `body`: `gh api …/pulls/<n>/comments` at the PR's head commit; a 422 is "not in the
  PR's diff"), `prAct` (`act` nudge (#3): the review asked again of the PR's `asked` (`gh pr edit --remove-reviewer`, then `--add-reviewer`: GitHub asks no one already asked again; the add tried twice; `{ asked }`; none: refused; never an agent's); approve, close, merge or revert, each only where the project's `prAllows` says (`config.pr`:
  approve, close, merge, revert on unless false, `land` off unless true; the daemon refuses, the app hides); merge: `method`
  squash/merge/rebase, saved as the project's `mergeMethod`, revert: a MERGED one only, `prRevert`: GitHub's `revertPullRequest` through `gh api graphql` (the PR's id by `gh pr view --json id`), GitLab's `glabRevert` (a `revert-<sha>` branch, `commits/<sha>/revert`, `glab mr create`), `{ pr: { number, url, title } }` back; `deleteBranch`: `merge()`, `gh pr merge --<method>
  [--delete-branch] -R <host/owner/repo> -- <url>`: `-R` keeps gh off the worktree's git (no checkout, no local branch
  deleted), then a scan a second later), `prRerun` (`ws`, `check?`: Re-run, scans.md's PRs), `prLog` (`ws`, `job`: a GitHub Actions job id, `shared/types.ts` `jobOf` from a
  check's link; refused without a PR): `failedLog`, `gh run view --job <id> --log-failed`'s last 80 lines, colors and
  gh's job, step and time out, a `▸ <step>` line where each step starts (`steps`; prFix's own has none), gh's failure
  as `gh couldn't read the log: <its first line>`; Info's and Review's *Log* on a failing check with a job (`Checks`
  `onLog`, App's `ciLog` dialog: panels.tsx `CiLog`, read again each time it opens; *Send to the agent* is `prFix`
  `job`: that check's section only, `that check isn't failing … now` once it isn't), `prAttach` (`ws`, `pr`: a URL or number; the app's *Attach a PR…*, the status bar's *+ PR*, the right
  panel's Info: a git workspace on a branch, no PR found, and related's *Make it this workspace's PR*): `prHead`, then `prUrl`,
  and `prLinked` when its head isn't the workspace's branch, the one before (`prUrl`, else the branch's) to `related`; a scan follows), `prDetach`
  (`ws`: a linked `prUrl` to `related`, the PR ⋯'s *Not this workspace's PR*, the workspace menu's *PR #n ›* (App's `prSub`: `prMenu`, the status bar PR's right click) › *Detach PR*, `laki pr .
  --detach`; its branch's own too, kept off as `prOff`: the scan leaves it out until `prAttach`), `prDiff` (`gh pr diff` by the PR's URL, in `diff`'s shape: `diffFiles` reads each file's status and
  lines; Changes' *PR #n*), `prFiles` (GraphQL: the PR's node id and each file's `viewerViewedState`, VIEWED, UNVIEWED,
  DISMISSED; owner and repo from the PR's URL) and `prViewed` (`path`, `viewed`, `id`: `markFileAsViewed` /
  `unmarkFileAsViewed`; Changes' Viewed boxes, in both views, a ticked file folded and dimmed, *n/m viewed*), `prLabels` (the PR's repo's, `gh label list -R`, kept a minute per repo; a color only as GitHub's 6 hex digits: `labelOf`) and `prLabel` (`label`, `on`: `gh pr edit --add-label=` / `--remove-label=` `-R` by the PR's URL, shown at once, then a scan; a name with a comma refused: gh splits there): `PRSection`'s tag button (`LabelApi`), a PR's `labels` from the scan (`PR_FIELDS`), `prAct` (`act` approve or close: `gh pr review --approve` / `gh pr close` by the PR's URL, after the
  app's confirm; an open PR only), `imageSave` (the preview's screenshots too), `fileSave` (below; an agent's: its own folder or `_global`), `openIn` with a `file` (paths must stay inside the
  workspace: `inside`, links followed, by `realpath`);
- widgets (below): `widgetRender` (`id`, `full`: the filled HTML, a JS widget's as a whole page; null: no such
  view; `sample`: filled with widget.json's `sample` and `sampleConfig` over its settings, `at` two minutes ago,
  `sample: true`), `widgetSet` (`on`, `size`, `every`, `view`, `config`: each setting as text, made what its kind takes;
  `name`: written in widget.json (`rename`: 60 characters, empty drops it; not a repo's nor one file's; the history's
  `snapshot` first, then `scanWidgets`, nothing fetched), `WidgetCard`'s name field;
  `ai`: the Extension page's chat sets it before each ask, one of the user's in `widgetHome()` (else refused) gets the
  store's `aiMay` (an hour), which lets `widgetWrite` rewrite it; `agent`, or `from` an agent's tab: MCP's and Laki AI's
  `laki_extension_set`, `laki widget set` (`place`, `size`, `every`, `view`, `hide`, plain settings as `key=value`):
  never `on: true`, `net: true`, `source`, `ai`, a secret setting or one a source or an AI action's prompt reads (`steering`: its `{{config.x}}`); a place it doesn't know is refused), `widgetRun` (fetch now; it and `widgetAction` refuse an off one: one Laki AI wrote runs nothing, a preview's clicks and scripts neither, until it's turned on; Widgets.tsx' `act` likewise
refuses an off one's `open`, `copy` and `say` with a toast), `widgetRm` (Settings' trash can, no `ask`: App's toast with Undo, `widgetRestore`; the folder (a link: only it, `readlinkSync` kept), its
  store, instances, history, chat and secrets moved to `<data>/widget-trash/<id>-<ms>/` (`move`: rename, `cpSync` on EXDEV; `trash.json`: id, name, from, link, file, at), its grants gone; never a repo's (`repoSays`) nor your home, the data dir or `widgetHome()` itself; not MCP's nor Laki AI's), `widgetRestore` (`trash`: back where it was, a link made again, on or off as it was, `from` an agent off, its grants dropped and a `note`; refused when its id or its path is taken), `widgetTrash` (newest first; `widgetTrashTidy` at start and hourly: past `TRASH_DAYS` 30 or `TRASH_MAX` 20; the CLI's `laki widget trash|restore`), `widgetAction` (`action`, `arg`), `widgetReload`, `widgetFiles` (a widget's own files as text, 20 at most) and `widgetWrite` (`id`, `files`: Laki AI's and MCP's `laki_extension_write`; only `<data>/widgets/<id>`, never another root's id, the user's own there (no `by: 'ai'` nor `aiMay`) nor through a link, files left out kept; a new one saved off, one that was on stays on (Laki AI from its own page's chat, `page`: `aiRpc`'s `by: 'ai'` and `chat` `widget:<id>`, whatever changed; any other writer, `agent` (an agent's tab, gates.ts' `FROM`, or an MCP client outside Laki) or Laki AI in another chat, only while `widgetTrust.ts` `runsOf` is the same, else off and its `net` dropped: its manifest's commands, prompts, handlers and settings, every file but widget.html without a script, fixtures and Markdown; `widgetUndo` likewise) with the store's `by: 'ai'` (a user's own keeps `aiMay` for its hour), the view's `byAi`: its fetch is a model's shell command, so the user turns it on), `widgetTick` (`now`: tests move the
  clock; one asked for while it fetches runs once more after: `again`); `widgetNew` (`kind`, `name`, `dir`: a starter, on; `from` an agent: off, nothing run, a `note`),
  `widgetCheck` (`id` or `dir`, `run`: its fetch once; below); `openIn` `widget` (its folder); `GET /widget/<id>?key=…`: a JS widget's page;
- the agent skill (Settings): `skills` (each with `skill`, laki, laki-widget, laki-specs (`specsSkill`: `laki plan`, shared/plans.ts' `BRAINSTORM_METHOD`) or laki-orchestrate (the coordinator's protocol over `laki new`, `screen`, `send`: skill.ts
  `orchestrateGuide`, also claude's `/laki:orchestrate`, only you start it, `ORCH_CMDS` unasked, and opencode's `/laki-orchestrate`: `<data>/opencode/command/`, its `OPENCODE_CONFIG_DIR`), and `mcp`: the agent's `mcp add` command, shown, never run; for
  opencode, whose `mcp add` only asks questions, the JSON for `mcpIn`, its config file), `skillSet` with an `agent`
  (claude, codex, gemini, grok, opencode: `skill.ts` `AGENTS`, each one's home and `mcp add`), `on` and `skill`
  (`SKILLS`: laki, the default, or laki-widget: the widget creator's guide, its own folder and launcher, no MCP; it says
  extension and widget are one thing); `refreshSkills` at the daemon's start writes an installed skill that's out of date again (only one whose launcher has this data dir's `LAKI_HOME`); an outdated one whose launcher has another's is `foreign`; App's `oldSkills` (the others outdated, `skills` as it connects and on the window's focus, a minute apart; Settings' rows too) is a bar under the tab bar (`.stale-bar.soft`: *Update*, `skillSet` each; *Not now*: until the app starts again), Settings' *Update all*, a foreign row's *Use this one*;
- scheduled tasks: `scheduleSet` (makes one, or changes one by `id`: name, project, preset, ws, prompt, when, on;
  `archived`: true archives it (`archived` its time, no `next`, never due), false restores it (its `next` again if on),
  no checks, as off and a group;
  a new one without ws or preset gets `new`, or `local` without git, and the default agent), `scheduleRm`,
  `scheduleRun` (now), `scheduleCopy` (`id`: its settings, `SCHEDULE_IN`, under a new id, named *… (copy)*, off, no
  runs; an agent's refused), `scheduleSkip` (`id`, `off?`: Skip next run, its `skip` the due time it had; scheduleTick logs
  that run *skipped (you asked)*, a minute either way, never caught up; one on an event or after a task refused; `off`: Undo
  skip), `scheduleTick` (`now`: tests move the clock), `eventTick` (T4, `now`), `scheduleRelease` (`run`:
  a held one, yours only); the CLI's `laki schedule`; T9: `scheduleSet`'s `after` (`{ task, when: 'done' | 'any',
  perDay? }`, or `when: "after <name>"`; not with `trigger` or times; `null` clears it) and `ws: 'parent'`; `scheduleRm`'s
  and archive's `dependents: 'off'` (the tasks after it turned off; without it a task others run after is refused);
- goals (A1b, verify.ts): `goalSet` (`tab`, an agent with no /goal of its own; `text`, `check`: format, lint or test,
  a script the project has; `maxTurns` 1 to 100, unset 12; `maxUsd`; `resume: true` sends a stopped one again, its
  turns kept), `goalClear` (`tab`); both the user's (AGENT_NO), remote access may clear, not set. The view's `tab.goal`
  with `own`, `check`, `turns`, `maxTurns`, `spent`, `maxUsd`, `why`; its ends are `check` events (passed, over; a
  failure sent back: failed, never notified);
- git tidy (B8, gitTidy.ts): `gitTidy` (`project`: *Tidy now*; the user's only, never remote; skipped with why, or
  throws what failed), `gitTidyTick` (`now`: tests'); `settings.gitTidy` (unset: on; not an agent's); the Disk page's
  `projects[].git` (`bytes`, `loose`, `packs`, `tidied`); the doctor's `loose`;
- resources and sleep (Settings › Resources): `resources` (one `ps -axo pid,ppid,rss,%cpu,command`: `app`, the app
  bundle's processes by `--type`, none on plain node, which the renderer names by main's `procs` IPC (each pid's
  holder: the window, a JS widget's or the video's frame (`framesInSubtree`: JS widgets share one process, one site),
  the preview's webview, a Browsers page (`Browser: <host>`, stop `browsers`: App unloads the pages not selected,
  `browsed`) or its sign-in window, an agent browser, the bubbles, the editor; the total splits out shell tabs and
  browsers) with a Stop each: main's `proc-stop` (the
  bubbles' windows destroyed until `floats` changes state, `parked`; an agent browser closed) or the page's own
  `laki-stop` event (the video closed, a widget unloaded until a click, the preview unloaded until
  *Load it again*); `daemon` with its heap; `tabs`, each live session's process
  tree, the program first; RSS in KB; `others`: what else the daemon runs, each child with what's under it, named by `own`
  (Laki AI's agent, a tunnel, remote access, an SSH host's master, a widget's fetch, an extension's agent; the rest, short git/gh/lsof, in `app` by name), `resourceStop`
  (main.ts: `ai`, `remote`, `share`, `tunnel:<ws>:<port>`, `tunnel:named`, `stream:<id>`, `agent:<id>`) for a row's Stop); `tabSleep` (now: `cantSleep`'s rules: claude or codex with a `resumeId`, idle, no queue or limit, not on a host),
  `tabWake`, `sleepTick` (`now`: tests move the clock; every 60 s);
- development mode (`settings.devMode`): `logs` (`key`: `ws:<id>` or `widget:<id>`): `core.ts` `devLog`'s lines, the
  last 500 per key in memory, a line among the last 6 again counted (`n`) and moved to the end, all let go when dev mode
  goes off; a line may be a function, called only in dev mode; PR scans, the PR switches' choices and why
  not (`autoPR`, `prFix`, `tellAgent`), queue deliveries, tabs' status changes (`turn`), widgets' fetches and actions;
- an agent's estimate: `progress` (`tab`, `pct` 0-100, `note`; `laki progress`, MCP's `laki_progress`): it returns what
  it stored (clamped, rounded), and the tab's view has it until the turn ends (`view` drops it on idle or exit, however
  the turn ended); `settings.progress` puts `LAKI_PROGRESS=1` in agents' env (`lakiEnv`) and
  claude and codex on this Mac are told at every start (`agentCmd`'s `PROGRESS_NOTE`: `--append-system-prompt`, `-c
  developer_instructions`), and claude's settings allow its `progress` command; A2: their skill's description no longer
  names `$LAKI_PROGRESS` (skill.ts `START_TOLD`: it would load the whole skill into every session), agy's, grok's and
  opencode's still does (nothing tells them at their start), and the skill's own section stays for any that loads it;
- Laki AI (below): `aiAsk` (from an agent: main.ts `byAgent` marks the text as the agent's and takes it out of the queue, `asAgent` runs each tool call through `agentNo` with the agent's `from`, in a chat of that tab's own (ai.ts `agentChat`, `ai-agent-<tab>.json`: never your chat's history; `aiState`, `aiNew`, `aiStop` from an agent are that chat's; your chats' `aiChats`, `aiOpen`, `aiChatRm`, `aiUnqueue`, `aiContinue`, `studioChatRm` and `voiceText` refused); claude -p's and codex exec's `laki mcp` gets that tab's `LAKI_TAB_TOKEN` (`asTab`), so its calls are the agent's too; `text`, `images`: paths `imageSave` gave; resolves with the answer), `aiState` (the
  conversation, `busy`, `ended`, `key`: one is saved, the last 100 calls,
  `totals`), `aiNew`, `aiStop` (none: any chat's ask), `aiKey` (`key`; empty removes it); each takes `chat` (a spec's or
  brainstorm's, `planChat`; none: the AI page's), and `aiContinue` (an ended chat taken up again), `aiTick` (`now`: tests
  move the clock; every 10 minutes); the AI page's earlier chats: `aiChats`, `aiOpen` (`id`), `aiChatRm` (`id`); `aiImage`
  (`path`: a message's pasted image, `imageOk`'s only, as a data URL);
- Laki AI's skill: `prList` (`project`, `who` mine/others/all: `gh pr list --state open` in the project, `ghLogin`
  for mine, each with the workspace that has it by `prUrl` or branch; several GitHub remotes (pr.ts `ghRepos`: `git
  remote -v`, a repo once whatever its URL or case, origin's first): `--repo` each (`eachRepo`: one gh can't read left
  out unless all are), each PR with its `repo`, by branch only when its head is origin's; `issueList` the same, its
  GraphQL's `-f owner= -f name=` per repo), `aiQuestion` (`text`, `options` 2-6 with `looks` (each a UI kit `ui` over its `data`, `size`: Ai.tsx draws the option so, Widgets.tsx' `KitBody`; ai.ts `lookOf`, 16 KB), or `act`:
  `AI_ACTS` memory/schedule/tab/todo, a removal, run (`text`: a command for a shell tab, `runIn`'s words, Yes runs it), or widget, turning an extension on (`laki_extension_on`; its words say
  what it runs, `widgetTrust.ts` `widgetWhat`: its command or prompt as a code block, the events that run its actions; a
  Yes only while it still says the same and its `filesHash` is the act's `hash`, else the question again as it reads
  now; one that's on is refused), with `id`, `project`, `label`: Yes / No; only while
  `busy`; a chat message with `ask`), `aiShot` (`of`: an app's name, `simulator` or `screen`), `aiOpenApp` (`app`, `url`) and `aiHelp` (`question`) are the skill's `laki_screenshot`, `laki_open_app` and `laki_help` (the first two only while Laki AI works on an ask), `aiAnswer` (`id`, `n`, `only`: the ticked ids of an `act` with `items`; the AI page's buttons; a pick is the next `aiAsk`, an
  `act`'s Yes is `remove` here, `runAct`, or `widgetSet` `on` with `seen` (the user's, no `agent`), never the AI's own);
- specs and brainstorms (`settings.specs`, `specsOn`; below): `planList` (`project`?), `planNew` (`project`, `kind` spec
  or brainstorm, `title`, `text`), `planGet`, `planSave` (`title`, `blocks`, `markdown`), `planFile` (`path`: text, or an
  image as a data URL), `planUpload` (`name`, `data` base64: `files/…`), `planWrite` (`path`, `text`: MCP's and Laki AI's,
  never README.md or spec.json), `planEdit` (`edits` `[{ find, replace }]` each there once, or `text`, `title`: README.md itself,
  what it was kept as `.undo.json`), `planUndo`, `planFileRm` (`path`; an agent's asks you), `planRm` (the app's, after `ask`); `planSave`'s `seen` (README.md's `readmeAt` as the editor had it: a newer one refuses the save) and `keepUndo`; each takes `project`, `kind`, `slug`; off, each says so;
- voice (`voiceOn`: `settings.voice.on` unless false; off: the mic is macOS dictation, no hold Fn, and `voiceText`
  refuses; Settings › Voice, always there: picking an Engine clears an old `on: false`): `voiceText` (`audio`: WAV in base64, 24 MB of it at most; the AI's key,
  `<data>/ai-key`): OpenRouter's `POST /audio/transcriptions` with `voice.model` (unset: `VOICE_MODEL`,
  microsoft/mai-transcribe-2), returns `{ text }` after `voice.fixes` (Word fixes: types.ts `voiceFix`, `heard → meant`
  lines, `VOICE_FIXES` at most, whole words in any case, the longest first; `fixed`: what changed, for the bar); a 429 or 5xx is tried again after `VOICE_AGAIN` (1 s, 2.5 s;
  `LAKI_VOICE_AGAIN`: tests' shorter waits), then refused with OpenRouter's message and the provider's `raw`; nothing kept. `LAKI_AI_API` is tests' fake, as for Laki AI.
  **Project words** (#V1, `voice.vocab` unless false; shared/vocab.ts): ai.ts `voiceVocab` builds at most 100 terms
  from the app window's focused workspace first (its name, branch, tabs, and the base names of `git diff --name-only -z
  <base>`), then the other live workspaces, the projects and the profiles; none Recording mode hides (phone.ts
  `hidden`, a private project's). Sent as the request's top-level `prompt` (OpenRouter's STT docs list one, context
  such as vocabulary that a provider may ignore; a newer page lists only `language`, so a 400 that names the prompt is
  tried once without it), then `vocabFix` after the Word fixes: a term with a hyphen, underscore, dot or camelCase has
  a spoken form (`spokenOf`), and that exact run of whole words becomes the term; `swaps { term, heard }[]` for the
  voice bar (voice.ts: underlined, a click puts `heard` back as a typed edit in the field it went into; not a terminal's).
  `voiceModels` (Q11, OPEN, no params): OpenRouter's public `GET /models?output_modalities=transcription` (no key sent),
  each `{ id, name, price }` (types.ts `voicePrice`: per second said an hour's, MAI's per hour as given, by the token
  $/M in / out; no price or an odd id: left out), kept an hour (`STT_KEEP`); Settings › Voice's Model shows them, its
  own list's prices as of `PRICED` until they come (or when OpenRouter can't be reached). The
  renderer's `voice.ts`: engine `device` (unset) is macOS dictation as before; `cloud` records (`getUserMedia`,
  `MediaRecorder`, decoded to 16 kHz mono, `text.ts` `wavOf`) from the prompt's mic or while Fn is held (its capture
  listeners from the module's load, before App's keys, `stopImmediatePropagation`; the mic opens after `HOLD_MS`, so a tap
  or Fn + a key never opens it; another key while held or Esc drops it, Esc while it's written down too; under
  `SHORT_MS`: *Too short*; on macOS Chromium drops Fn's own key events, a flagsChanged of keyCode 63, so main's `fnWatch`
  runs osascript's JXA with an NSEvent global monitor of flagsChanged in NSApp's run loop (no poll: idle, no CPU; no
  Accessibility or Input Monitoring, which only keys need), saying each change of Fn (1) and Right Option alone (2, Q15's
  Push to talk: `floats.hold`, `holdFlag`; the masks and every decision of a hold are `shared/hold.ts`' `flagsOf` and
  `holdStep`, pure: `test/hold.test.ts`), while Laki is the front app (`front`, or `fnFocus`: a page that asked has the
  focus, the AI or new-workspace window over another app) and a page asked (`fn-watch`), or all the time while Push to
  talk is on (killed as Laki quits), and sends the focused one `fn` down or up: voice.ts' `fnDown`, never with another key held (`down`);
  Q6: Fn's rules are `talk.ts` `fnStep`, pure (`test/talk.test.ts`): hold, a double tap's lock (`TAP2_MS`, each press
  under `HOLD_MS`; `settings.voice.lock`), the next press's stop, a key, a blur, a recording ended elsewhere (`end`), and `other`: a recording
  the mic button or a screenshot started (`voiceStart` `'free'`; the bar: *Fn or the mic*) stops at a press, as a locked one;
  ⌥Fn (`alt`) opens the history),
  then types the text where the focus was (`execCommand('insertText')`: a field, a
  contenteditable, xterm's textarea; a terminal or an input gets one line, no control characters), else copies it, as
  it does for a terminal whose agent shows a menu (`ask`: its keys would pick an option); `VoiceBar` (PromptInput.tsx)
  says what it's doing in the app and the new-workspace and AI windows (`html.away` doesn't pause it); Q6: its level
  (`meter`: an AnalyserNode, `levelOf`, every 80 ms; under `FLAT` for `QUIET_MS`: `quietSay` with the track's label;
  the talk pill's the same), `locked`, `ends` (`WARN_MS` before the cap: a countdown), `undo` after a field's insert
  (`execCommand('undo')`), and the history (`hist`: 10 transcripts in the window's memory, `settings.voice.history`,
  emptied by Recording mode; `VoiceHistory`: Insert, Copy, Send to… an agent's tab). Settings › Voice's
  Hold Fn group shows on a Mac only. `voice.silence` (*Stop after silence*, seconds: talk.ts `SILENCES`, `silenceEnd` in
  `meter`: the recording stopped as the cap does, typed and never sent, or dropped when nothing was heard). Settings'
  *Test the microphone* (`MicTest`): voice.ts `micTest` (up to `TEST_MS`, the same meter), an `<audio>` of the blob,
  `heardText` (`voiceText`) for the cloud. ⏎ ends a `free` or locked recording in the field it listens for (`now.enter`: not a
  terminal; `'send'` for a `data-voice-send` box: `voiceStop`'s `force` sends it there whatever `voice.send` says, and
  PromptInput draws *Stop and send* in place of its Send, `voiceIn`); `insert` falls back to `fieldNow` (the focused field,
  no terminal, else a prompt box on screen; typed, never sent) when its target is gone. `voice.send` (*Send as you stop talking*, cloud, off unless true: `voiceSends`):
  `insert` sends it too: an idle `agent` tab's terminal through `send` `agent: true` (refused, it began asking meanwhile: copied, never typed there), a box
  with `data-voice-send` (PromptInput with `onSubmit`, Send later's) a synthetic ⌘⏎ keydown 50 ms after the
  `insertText` (its React state has the text by then); never a shell, another field, under `SHORT_MS`, or a stop of the `MAX_MS` cap's or the window's blur (`voiceStop`'s `only`: typed, not sent);
- the project's scripts besides run (`RUN_SCRIPTS`: test, lint, format, deploy; `ProjectConfig`, `.laki.json`,
  Settings' `ScriptsField`): `run` `script` (`runDev`: `replaceTab` kind `script`, named as it; it stays when it ends,
  a tab's `script` says which (`replaceTab` replaces that one, renamed or not); Enter runs it again, like a dev tab, but a deploy only through Run ▾'s `ask`; `running` while it's alive; not kept over a restart), the view's `scripts` (the ones set: Run ▾'s, ⌘K's;
  App's `runScript`, Deploy after `ask`);
- `sim` (`daemon/device.ts`, `SIM_OPS`; the side panel's Simulator, SidePanel.tsx `DeviceTab`: two frames on their way;
  an Android frame `screencap -j`, a JPEG sized by `jpegSize`, `-p` from then on for a device without it, `noJpeg`; an AVD started
  `-no-window` unless `settings.emuWindow`; a device floated, main's `sim-floating`, leaves the tab, `away`: *Show it*,
  *Bring it back*): `list` (booted iOS
  Simulators by `simctl`, on a Mac, and `adb devices -l`'s ready ones (an emulator named by its AVD, `emu avd name`: the name then OK, within 5 s, else its model), `ios:<udid>` / `android:<serial>`; `why`: what
  keeps a kind out), `frame` (simctl's JPEG or adb's `screencap -p`, through `sips` to a JPEG at most `FRAME_MAX` tall on
  a Mac; the panel asks for the next as one comes, `SIM_GAP` apart, none while hidden: `visibilitychange` starts them again), `shot` (`imageSave`'s path, for
  the prompt), `tap`/`swipe` (`x`, `y`, `x2`, `y2`: fractions of the picture; iOS points by `simPoints` (simctl's `getenv` `SIMULATOR_MAINSCREEN_*`: pixels over scale; idb's `describe-all` names no app on iOS 27's home screen),
  `iosPts`, Android pixels by the last frame's PNG header, `droidPx`), `type` (adb's `input text` single-quoted for the
  device's sh, spaces `%s`; a literal `%s` cut into calls of their own, the `%` ending one and the `s` starting the next:
  shared/types.ts `droidTexts`), `key` (`IOS_KEYS`, `DROID_KEYS`: back and apps Android's, the arrows HID codes or DPAD); an iOS `shot` in points, as laki screen's;
  `devices` (Settings › Simulators' `SimDevices`: `simDevices`, every `SimDev`: simctl's available devices of iOS
  runtimes and each AVD (`avdsOf`, `avd:<name>`, `on` when an `emulator-*`'s `emu avd name` is it), running first, then
  the newest iOS), `start`/`stop` (`power`: `simctl boot`/`shutdown` (an already-so error is none); an AVD's `emulator
  -avd` spawned detached, `adb emu kill`; the page asks `devices` again 2 s after each answer until it says so,
  `GOING_MAX`);
  `check` (Settings › Simulators, `SimSection`: `SimCheck`s, each `ok`, `says`, a `fix` command (a `›` menu path: no
  Copy) and `warn` (works without it, or none running): iOS `xcode` (`xcode-select -p` an app's, not the Command Line
  Tools), `simctl` (`list runtimes`: the license), `runtime`, `booted`, `idb` (and `idb_companion`); Android `adb`,
  `emulator` (`-list-avds`), `device` (`droidDevices`, shared with `list`)). adb and the emulator are `sdkTool`'s: PATH,
  else `$ANDROID_HOME`, `$ANDROID_SDK_ROOT`, Android Studio's folder. The tab shows with `settings.simulator` (off
  unless true; SidePanel's `sim`), a project's `config.simulator` over it (the app's only, kept by `projectSet`; ProjectSection's
  *Simulator* select, `global.simulator` for its words), its empty state's *Start a device…* and the tablet button are
  `PanelApi.setup`. `DeviceTab`: `list` again 5 s after the last; the device picked per workspace (`laki.sims`; none:
  `laki.sim`, the last anywhere); the screen (`tabIndex` 0) takes keys while focused (`onKey`: `SIM_KEYS`, a
  character typed, a paste; ⌘ and ⌃ the app's, Esc blurs; `queue`/`drain` one call at a time, letters meanwhile as one,
  a held key's repeats dropped while one's on its way); `PanelApi.float` (preload's `floatSim`, main's `sim-float`:
  `simWins`, one `panelWin` per device, `?window=sim&device=&ws=`, NewWindow.tsx `SimWindow`: `DeviceTab` `only`, its
  camera `send` `enter: false` to the workspace's live agent). ponytail: frames polled, a drag one swipe;
  a stream (serve-sim, idb/axe video-stream, scrcpy) next;
  Sleep (#6, `simSweep`, a 60 s tick, `LAKI_SIM_SWEEP_MS`): a device Laki drove or woke (`used`: any device op, `touch`)
  and nobody watched for `settings.simSleep` minutes (15; 5 under warn, 1 under critical memory pressure) is shut down
  and marked `asleep` (the list keeps it, `SimDev.asleep`); any op on it wakes it (`wake`: boot, then wait) and says
  *Asleep · waking it up…*. A `start` of yours keeps the running ones within `settings.simBudget` percent of the Mac's
  memory (`room`: 2.2 GB an iOS device, 4 GB an emulator; the idlest put to sleep first, else refused naming the ones
  running; with none, it starts alone over the budget). A device booted outside Laki (`namedBy`: ps) is never put to sleep.
- `device` (`daemon/device.ts`; the CLI's `laki screen <op>`, MCP's `laki_device`; `DEVICE_OPS`): shot (the booted
  simulator, `xcrun simctl io <udid> screenshot`, or `app`'s frontmost window: CoreGraphics' window list through JXA
  (`osascript -l JavaScript`), `screencapture -x -o -l <id>`), scaled by `sips` to its size in points (an app window's
  bounds; the simulator's from `simPoints`, else at most `SHOT_MAX` across), saved by `imageSave`, its path
  back; windows; tap, swipe, type, describe through `idb ui … --udid <booted> --` (on PATH: the user's install, as
  cloudflared; Settings › Agent skill says, `doctor`'s `idb`). FROM, AGENT_OWN: an agent's windows or app shot is asked
  in the app first (main.ts `windowAsk`, `cross: 'window'`: once, Always for that app from that workspace until a restart,
  Deny; Always only for a word that is the app's name, a title's match asks every time); the shot then takes the window
  asked about by its id (`windowFor(app, win)`: `win` set by main.ts after the ask, never the caller's; closed: an error), refused in Recording mode and from a sandboxed agent (`boxNo`); with something private in Recording mode Laki's
  own windows lose their title and give no shot to anyone (`hiding`, `veiled`). `sim`: FROM, AGENT_OWN, an agent's never
  a phone on USB (`android:` not `emulator-<n>`: agentNo);
- clean-up: `archivedTidy` (hourly and at start: archived workspaces past `settings.archivedDays` dropped as `wsRm`
  would, their branch kept; `archivedAt` set by `wsArchive`, one archived before it counts from the first look). R8:
  a day before it's due, `ws.soon { at, what }` and the view's `archivedSoon [{ id, name, what }]`, with a notice in the
  window (main.ts `soonSay`: Keep / OK, origin *message from Laki*; Keep calls `archivedKeep { ws }`, archivedDays again
  from now, the user's only: `AGENT_NO`, `ANSWER_NO`). An archived cloud workspace's codespace a week before GitHub deletes
  it: `csSoon`, Needs you's row, `csKeep { ws }` (start and stop: its retention over again; docs/dev/remote.md). `hasSaved(ws)`: its kept uncommitted files (files.ts
  `archiveHas`, `refs/laki/archived/<ws>`) and a storage folder with files in it; one with either goes a day after its
  notice at the earliest, those to the trash first (`trashSaved`: `<name>-<ms>/changes.patch`, `git diff --binary`
  against the commit it was archived on, `git apply` takes it, and the storage folder moved in by conn.ts `move`; macOS
  `~/.Trash`, Linux `<data>/trash`, swept after 30 days); a trash that fails keeps the workspace);
  `settings.bgRefresh === false`: no `prTick`, `prSoon` or branch-move scans (only `prRefresh`); `settings.copyIgnored` /
  `copyUntracked`: `copyIncludes` takes every ignored (`--exclude-standard`) / untracked file too, copied awaited (a
  relative link into the repo made again as a link: node_modules/.bin's, pnpm's);
- the agents' CLIs (A9, agentCli.ts): `agentVersions` (`fresh`: npm's newest now; each one's `AgentCli`), `agentUpdate`
  (`agent`: its update in a `script` tab of `update agents`; the user's only, not remote);
- plan limits: `usage`; `aiCredits` (Laki AI's OpenRouter: `AiCredits`, its `/key` and `/credits` each on its own,
  kept 5 minutes (a failure 1, a new key: asked again), `low` under $1 or 10% left; null without a key; an agent's
  refused); remote access: `remoteStart` (`hours`, `mail`, `pin`, `open`, `via`, `funnel`, `host`: My domain;
  resolves once there's a link), `remoteStop`, `remoteTick` (`now`: tests move the clock), `remoteCheck` (D8: the self-check now, its `RemoteCheck`), `screenLock` (D9: `locked`, main's powerMonitor; the app's only), `remoteLog` (D9: the activity log, `n` newest first; the app's only), `remotePair` (Add a device: a
  new link for 10 minutes), `remoteDeviceRm` (`id`, or `all`: Revoke, Forget devices; the app's only, never remote's), `remoteDeviceSet`
  (`id`, `level`: `answer` or `full`, D7's Answer only; the app's only);
- terminals: `screen` (`all`: the whole terminal, the scrollback too, each wrapped line joined, `Session.allText`: a
  tab's *Copy contents*, App's `copyTab`), `input`, `resize`, `view`, `detach`;
