# Laki: the full guide

Everything Laki does, how to use it, and where it keeps things. The short version is the [README](../README.md).

A macOS app for running coding agents (Claude Code, Codex, Antigravity, Grok, OpenCode, Pi, Cursor, or any command) side by side, each in its own
git worktree. You get a sidebar of projects and workspaces, tabs per workspace, real terminals you can split
into panes, and live agent status (running, waiting for you, finished). It also has a follow-up queue, a
side panel (files, changes, review), a Run button, dev servers, listening ports, PRs and ship. Agents keep running when you quit the app;
*Laki › Quit Laki Completely* stops them too (they resume next time): it lists what that ends (agents, commands, scripts, bots, workflows) and asks, only when something runs. With terminals in the pty host it also offers *Quit, Keep Terminals Running*.

Electron + a terminal-host daemon (node-pty + @xterm/headless) + React + xterm.js, the same shape as Superset.

Contents:

- [Features](#features)
- [Install](#install)
- [First run](#first-run)
- [Using it](#using-it)
- [Settings](#settings)
- [Project settings](#project-settings)
- [CLI](#cli)
- [Data](#data)
- [Updating](#updating)
- [Managed policy (teams)](#managed-policy-teams)
- [Troubleshooting](#troubleshooting)
- [Known limits](#known-limits)

What Laki is and where it's going: [requirements](../requirements/README.md). How the code works, for agents
changing it: [AGENTS.md](../AGENTS.md).

## Features

- **Workspaces**: one git worktree and branch per task (or the repo or a plain folder itself), with setup and
  teardown scripts (worktrees only: a folder's own workspace never runs them), env, a `$PORT` of its own, and a
  name you can change. Each workspace is kept apart from the others (Settings › a project › *Isolation*): ten ports of
  its own (`$PORT`, `$PORT_1`…`$PORT_9`), a number (`$LAKI_SLOT`), a database suffix (`$LAKI_DB_SUFFIX`, `_ws<n>`) and
  a compose project (`$COMPOSE_PROJECT_NAME`, `<project>-ws<n>`) in every tab, setup, run, Done check and teardown, with
  examples to copy. Laki watches
  `$PORT` alone: a server on any other port isn't found, shown or stopped. Each also has an
  address of its own for its `$PORT`, `http://<workspace>.<project>.localhost:5254` (in every tab as `$LAKI_URL`; the
  Preview and the status bar's globe open it), so two workspaces' sign-ins and storage never mix; the plain
  `localhost:$PORT` still works (Settings › Terminal › *Workspace addresses* turns them off). Files git ignores that a worktree needs (`.env`…) are copied in (`.worktreeinclude`); when the checkout's copy changes later, Info says the workspace's is behind, with *Update* (the project's page: *Update all n*), and one changed in both is overwritten only after you say so (an `.env`'s *Keys* lists the keys that differ, never their values), a key the repo's `.env.example` asks for that the workspace's `.env` lacks is said over the box (*Add…*, masked, or *Not needed*), and a repo's submodules are checked out before setup (Project settings › Worktrees to turn it off).
- **Agents**: Claude Code, Codex, Antigravity (Google's `agy`, Gemini CLI's successor), Grok, OpenCode, Pi, Cursor (`cursor-agent`) or any command, started from presets (args, env). Live status per tab and
  workspace; notifications and a count on the Dock icon and in the menu bar; pushes to your phone; a follow-up queue; resume after a restart; usage limits wait
  and continue; a model and effort per workspace; turn timers (off by default); ⌘J jumps to the next that
  needs you. An agent's numbered choices (a permission prompt, a question) are buttons under the terminal and on its
  notification (and, if you opt in, on a Telegram or ntfy push). *Send a message later* (⌘L, the toolbar's ⋯) types a
  message into an agent, or asks Laki AI, at a time you pick. *Mark as unread* puts a tab's ● back.
- **Race**: one prompt to several agents (claude, codex…), each in its own worktree; *Compare* lays them side by
  side (status, diff size, what each said last, the files it changed) and *Keep this one* archives the rest.
- **GitLab**: a project whose `origin` is on gitlab.com, or on a GitLab of your own that `glab` is signed in to
  (`glab auth login --hostname <host>`), gets its merge request the way a GitHub one gets its PR, through
  [glab](https://gitlab.com/gitlab-org/cli) (`brew install glab`): its state and its pipeline's jobs as checks in the
  status bar and the sidebar (`!12`), Ship (`glab mr create --fill`), merge (squash, rebase or merge; the source branch
  removed unless you keep it), approve, close, draft or ready, issues (`--issue 12`, the `#` list), its discussion
  threads on lines (read, *Reply…*, *Resolve*, as you through glab) and *Let the agent fix › failing CI* (the failing
  jobs and the end of their logs, secrets masked). Not yet: line comments, the full review's GitLab side and the other
  PR switches (review comments, conflicts, merge when green).
- **Issues and PRs**: `laki new <project> --issue <url>` starts a workspace on a GitHub issue (its title and text as
  the prompt; a GitLab project's by its number, through `glab`); `--pr <url>` on a PR's branch, a fork's too. A prompt
  that names a PR (`review https://github.com/o/r/pull/12`) names the workspace after it (`pr-12-<title>`) and links
  it to that PR: its status, author and checks from the start, without checking it out (so no fix/review switches:
  the agent couldn't push to it; `--pr` gives those). The link stays when the agent checks the PR out to review it.
  That's the workspace's **PR**, until its own branch has one: once the agent pushes and opens a PR, that one is its
  PR and the other moves to *related* (a PR you attached or picked stays). A session an agent starts from another one (`/laki:new`) only lists the PRs its
  prompt names as related, so the PR it opens is its PR (`--link <url>`: the PR it's about, as for a review).
- **Terminals**: real PTYs in tmux-style tabs and panes (drag to split), kept by a daemon while the app is
  closed. ⌘F finds with every match in yellow; copy on select; a copy in vim, tmux or over ssh (OSC 52) reaches the
  Mac's clipboard (a shell tab asks once; Settings › Terminal › *Programs may copy to the clipboard*: also agents, or
  never); pasted into another tab with a line break in it, such a copy is shown first (its first 20 lines and the tab
  it came from): *Paste, don't run* (its last line break gone, pasted as one block your shell shows to edit), *Paste
  as is* or *Cancel*; your own copies, a paste back into the same tab and one line never ask; drop files on one to type their paths; font,
  size, line height, weight, cursor and zoom, with a live preview.
- **New workspace prompt**: type, dictate (macOS dictation) or paste/drop screenshots and any other file; the agent
  gets the text and their paths. Prompt templates wrap it (`{{prompt}}`).
- **Several tasks at once**: a prompt that is only a list (a checklist, bullets or numbered, 2 to 10 items) shows
  *Create N workspaces*: a workspace for each item, with the same agent and picks. In ⌘K, `new <project> <prompt>`
  makes one there on ⏎.
- **Plan limits**: a ring in the status bar fills to the 5-hour limit of your Claude, Codex and Antigravity plans (Grok's week too);
  click it for each one (5-hour, weekly, per model) and when it resets, and what the agents used today.
- **Context meter**: a line along each Claude Code and Codex tab's bottom edge (or a ring on it, or nothing there:
  Settings › Layout › *Context meter*), and a bar in the status bar, fill as
  its chat's context does (amber past 70%, red past 90%), so you `/compact` or start fresh in time; its tooltip has
  the tokens the chat used and ≈ what they'd cost at API prices, its subagents' part of that, and how much of the last
  answer's input came from the cache (cheap; near 0% after a break). A click on the status bar's lists the skills the
  chat loaded, in the order it loaded them (a Skill call, a `/skill`, a SKILL.md it read), and one opens its
  SKILL.md in your editor: you see whether the agent used your project's skill or skipped it. The Reader marks the
  step that loaded one (*skill · name*). Its *What fills it* (Claude Code's tabs) breaks the window down: one bar and
  a row per part with its tokens and share: Claude's own `/context` figures when the chat ran it since its last
  compact, else an estimate (marked) from its chat: the system prompt and tools, skills, attachments, the
  conversation, and what's free.
- **No spend cap is on until you set one** (a workspace's, a project's, a profile's, a bot's, 10 minutes', the day's). Past one, a
  turn at work ends first and what comes next waits; its tab says which cap, how much was spent, and *Raise the limit*
  (as much again, and what waits goes) or *Change*. Settings › Notifications › *Stop a turn at its cap* cuts it instead, as a
  bot's Spend a day and month always do; so is a turn begun past the cap (typed in its terminal). One that is cut says so in its tab: *Stopped by your daily spend cap: $31.20 of $30 spent*, with *Continue* (as much again is added
  to it, and the agent goes on), *Remove limit* (it's taken away, and the agent goes on) and *Change* (its setting). Any other
  turn Laki stops says who and why there too: a scheduled task's time limit, a workflow, a bot, Laki AI, another agent's
  message, your *Stop all agents*. Your own Esc in the terminal is only yours. It goes as the next turn begins.
- **Spend cap**: a workspace's menu › *Spend cap…* (or New workspace › More, `laki new --cap 5`; a project's or a
  profile's for every new one): dollars ($5), or tokens (2M tokens) for an agent Laki can't price. At 80% Laki tells
  you; past it, a turn at work ends first, the next one waits, and Laki marks the workspace and asks: *Add $5 again*,
  *Leave it stopped* or *Remove the cap*. What you send meanwhile waits in the queue. Agents can lower a cap, never raise
  it; a workflow's own budget holds too, whichever comes first. With no meter for its agents the cap says *not measured*.
  A tab you close keeps counting: what its chat cost stays in the workspace's spend.
- **Global spend cap** (all agents paused): Settings › Notifications › *Spend cap for 10 minutes* (off until you set one). It counts
  what every agent on this Mac spent in the last 10 minutes, all workspaces together, at API prices. Past it, new turns
  wait everywhere, the ones at work end first, what you send waits, and one notice says who spent
  most: *Go on* lets them run (the 10 minutes count from zero), *Change the cap* opens the setting. A long turn that
  still runs pauses the rest only at twice the cap. It lifts by itself as the last 10 minutes come under it. A project
  (Settings › its name › *Spend cap for 10 minutes*) or a bot (its Settings › Limits) can have its own: then its agents
  count apart, and past it only they stop. *Daily spend cap*, beside it, holds everyone till tomorrow:
  it counts agents, bots, Laki AI and workflows' AI calls together (the line under it says each one's part). Past it agents' next turns
  wait, and what Laki starts by itself waits without failing: a bot's wake-ups and routines, a workflow's AI, decision, Bot and
  consult blocks. Your own message to a bot or Laki AI is refused with why, and *Add $20 today* beside it. Only you set these.
- **Cost warning**: Settings › Notifications › *A workspace costs over $5, then $20* (off until you turn it on; the
  amounts are yours). A workspace whose agents' chats pass the first amount (at API prices, its tabs together) shows its
  cost in the status bar in yellow and a yellow `$` on its row; past the second, red. Laki tells you once at each amount,
  with *Open*; a changed amount tells again, and an amount passed while Laki was closed is never told late. A project can
  have its own amounts or none (Settings › its name › *Cost warning*). Nothing stops: that's the spend cap's job.
- **Resources**: memory and CPU for Laki, each tab (its agent, MCP servers, dev servers), Laki AI, tunnels, remote
  access and SSH connections, in Settings or ⌘K; idle
  agents can sleep to give their memory back, and resume their chat when you look.
- **Clone a repository**: Welcome's *Clone a repository…* (⌘K too) takes a URL (`https://`, `ssh://`, `git@host:…`) or
  `owner/repo`, clones it into `~/code` (or the folder you name) and adds it as a project.
- **New project**: Welcome's *New project…* (⌘K too) takes a name (and optionally where): a folder by that name in
  `~/code` (else beside your last project), `git init` with a README as its first commit, added as a project, its
  new-workspace page open. An empty folder already there is taken; one with files in it is refused.
  A folder that would sit inside another repository is said (and when that one ignores it); it's made all the same.
- **Stop all agents**: ⌘K › *Stop all agents* (File menu too; give it a key in Settings › Keys) names the turns under
  way, asks once and interrupts each (Esc; nothing is closed). A queue it held shows *Resume queue*. So does one
  behind a turn that failed (an API error): what you wrote waits, till you resume it or a turn ends well.
- **This Mac offline**: what you send waits in the tab's queue and a turn the outage broke goes on by itself as the network is
  back; the tab says so. *Send now* in the queue goes anyway. An agent on a model of this Mac's own, or on an SSH host, isn't held.
- **⌘Z** outside a text field, a terminal and a canvas takes back the last thing Laki did for you (an archive, a delete, a card put
  away) for two minutes, as its toast's *Undo* does. A toast stays while the pointer or the keyboard is on it, and while Laki's window is hidden.
- **Recent actions**: ⌘K › *Recent actions* has the last half hour's *Undo* (an archive, a revert, a removed template) and
  the errors whose message you missed, after it went.
- **Drafts**: ⌘K › *Drafts* lists what's typed in each tab's box and not sent (*This workspace* or *All*): its workspace,
  tab, whether its agent is at work, the first line. *Edit* opens its tab, the draft in the box; *Send* sends it (queued
  behind a running turn); *Delete* empties it. Tick several to send or delete them at once, after a confirm naming each.
  *All* has what's left in your bots' boxes (their threads' too) and Laki AI's as well, to edit there or delete.
  `laki drafts` lists the tabs' in a terminal (`--all`: every workspace's), `laki drafts send|delete <tab>…` acts on them.
- **Notifications off in macOS**: with Laki's turned off in System Settings › Notifications, Settings › Notifications
  says *macOS doesn't show Laki's notifications* under its switch, with *Open System Settings*, and a toast says it
  once a run (macOS only).
- **Quiet** (was Do not disturb): the menu bar's menu › *Quiet › For 30 Minutes / For 1 Hour / Until Tomorrow 9:00*, ⌘K ›
  *Quiet for 30 minutes…*, `laki quiet 30m` (no length: Settings › Notifications' default, an hour unless set), a
  phone's *More* › *Quiet*, or Start in Settings › Notifications. After midnight, until 9:00 that morning. No notifications, sounds, cards or phone
  pushes meanwhile; asks still show in Needs you, an important workspace's ask still comes, and `laki alert` still shows.
  The menu bar's mark gets a slash (its tooltip says until when) and the status bar a moon; either ends it early (*End
  Quiet*, `laki quiet off`). As it ends, one notification (*While it was quiet: 2 agents are waiting, 3 finished, 1
  check failed*; a click opens Needs you) and one card list what waits for you, what finished and which PRs moved; a
  row opens its tab, and the card stays until you close it. Nothing happened: neither. Yours only: an agent can't set it.
  `laki quiet on` keeps it on until `laki quiet off` (a week at most). *Follow macOS Focus* (Settings › Notifications, a
  Mac's): there's no way for an app to read the Focus, so a Shortcuts automation does it: a personal automation on a
  Focus *When Turning On* runs `laki quiet on`, another *When Turning Off* runs `laki quiet off` (the block has both
  lines with the command's full path, Copy, and Open Shortcuts).
- **Follow the system**: Settings › Theme & type › Theme › *Follow the system* paints a light theme while macOS is light
  and a dark one while it's dark (pick each); it turns with the system, terminals too.
- **Menus**: Settings › Layout › *Menus* (macOS): *Laki's* or *macOS*: a workspace's and a tab's menu (a right click,
  ⋯) drawn by macOS itself, with its look, keys and VoiceOver; a color is a *Color* submenu. Other menus stay Laki's.
- **Simple row**: Settings › Layout › Sidebar rows › *Simple row* (off by default) makes a workspace's row its name
  and one next-step chip, or the turn's time while its agent works; the other marks show on hover and in its card.
- **Someone pushed to its PR**: commits its PR's branch on GitHub has and the worktree hasn't (another person's, a bot's, a
  suggestion committed there) show as *↓n* on its row and a strip over its agent's box, with whose and what; *Pull*
  (`laki update <ws> --pull`) fast-forwards or merges them in, or asks its agent when they conflict. Never a rebase or a push.
- *Branches behind their base…* (⌘K; the ↓n's menu; the sidebar's filter) lists every session's branch after one fetch a
  repository: how far behind and ahead, the files that would conflict, files not committed. *Update all* does the ticked ones:
  Laki merges the clean ones itself (no agent, no tokens, a sleeping one stays asleep), asks the agent only where the merge
  conflicts, and leaves those whose agent works or waits for you, with files not committed or a merge paused, with why.
  Nothing is pushed. `laki branches [--behind | --conflict | --dirty]` prints the same; `laki update --behind` says what each would
  get, `--yes` does it. An agent sees and updates its own only (MCP's `laki_branches`, `laki_update_branch`).
- **Behind the base**: *↓n* beside the branch in the status bar counts the commits its base has that it hasn't (as
  your clone has the base: no fetch). A click: *Update* merges the base in when that's clean, or hands the conflicts
  to its agent; *Rebase onto …* asks first when the branch has a PR. Laki never pushes it. When merging it in would
  conflict, the conflicts chip (the PR's, or one beside *↓n*) says where, *2 files, 3 places*; its click lists each
  file with its places and kind (content, delete/modify, rename), and one opens it in the Review tab (a lock file:
  regenerate it). The message its agent gets names them too.
  A merge that conflicts only in lock files (package-lock.json, pnpm-lock.yaml, Cargo.lock, uv.lock) needs no agent: Laki
  takes the base's file, has its own tool make it again (no install scripts run) and commits the merge; the message has *Undo*.
  Should that fail, everything goes back and the agent is asked, with why. *Fix merge conflicts* does the same and pushes it.
- A git command that stopped halfway (sleep, a restart, a full disk) leaves a lock file, and Ship, *Update* and commits fail
  on it from then on. Laki names it: left over, *Remove lock and try again* takes it away and goes on; while a git still runs
  in that repository, or under a minute after it was made, Laki says who holds it and leaves it. An agent can't remove one.
- **Conflicts by hand**: when git stopped in the middle of a merge, a rebase, a cherry-pick or a revert, the status
  bar's *⚠ Merging · 2* (or *By hand* on the card over the prompt, or ⌘K) opens each conflicted file: *Mine*, *Theirs*,
  *Both*, *Edit* or *Send this one to agent* for each place, or one whole side (a binary, a file one side deleted). Mine
  is always your branch, in a rebase too. A file with every place picked is saved and `git add`ed, unless it changed
  since you opened it or an agent is at work there; *Continue* finishes once none is left. One saved by mistake: the
  resolved files are listed under the rest, and *Reopen* puts that one's conflict back, with the picks you had made.
- **Labs**: a new install starts with Projects, Board, Schedule, Workflows, My Desk, Notes, the rail's Terminal and Browser, AI and
  Settings. To-dos, Specs, Calendar and the Video, Meme and Timer buttons are one switch away (Settings ›
  General › Pages › *Labs*), or each on its own; ⌘K finds them as *Turn on …*. Achievements start off too (Settings ›
  Achievements). An install from before keeps everything it had.
- **PRs**: the workspace's PR and its CI in the status bar; the ⋯ beside the PR (also its right click and the workspace's
  ⋯ › *PR #n*) has the switches that send failing CI, new review comments or merge conflicts to the agent on their own
  (*Laki does on its own · 1 of 3 on*, a switch on each; the ⋯ is brighter while one is on), for a PR on the workspace's branch;
  the side panel's *Info* (⌘I) with the PR and its checks;
  a workspace archived once its PR merges (off by default).
- **Side panel** (⌥⌘B): the workspace's info (⌘I), its files (search, preview, several open as tabs, new file or folder, changed files marked),
  its changes against the base branch (click a line to comment on the PR or tell the agent), its PR's checks
  and review comments, its PR's *Artifacts* (the reports GitHub keeps on its head commit, an audit or a test summary:
  Markdown drawn, HTML as its source with *Preview* in a sandbox; *Send to agent* puts one in the agent's box as a draft, fenced as data, to read and send; agents read them with `laki pr . --artifacts`), and a browser preview of its dev server (a screenshot, or a picked element's selector,
  HTML, CSS and screenshot, goes to the agent), and a booted iOS Simulator or Android emulator live, to tap and type
  in (Settings › Simulators turns it on). Markdown files preview rendered or raw; an HTML file as its source or a page (no scripts, nothing from other files or the web, with *Open in browser* for those); changed images show before and after. ⌘P finds a file by name.
- **Agent browser**: `laki browser` (and MCP's `laki_browser`) lets an agent open its dev server in a hidden
  browser of the app's, take screenshots, read the page, and do what a person does: click, fill in fields, hover a
  menu open, press a key (Enter, Escape, ⌘K as `Meta+K`), scroll a list, pick from a dropdown, tick a box, drag a
  card onto a column, go back, forward or reload, open a second tab (`tabs new /admin`, `tabs select 2`), and put
  files in a file input (`upload "input[type=file]" shot.png`: up to 20, each in its workspace or its artifacts folder,
  25 MB at most; a drop zone's hidden input too). `laki browser snapshot` lists the page's buttons, links and fields
  a line each with a short ref (`[e7] button "Save"`, a field's state but never its value), and `click --ref e7` (or
  `fill --ref e3 text`, `drag --ref e4 e5`) uses it, no CSS selector to guess; after the page changes, snapshot
  again. `wait "#saved"` (or `--text Saved`, `--url /done`, or nothing: the page done loading; `--for 5`, 15 s at
  most) waits for it: each one given at once, an element only once it's drawn; one that runs out exits 1 and fails its
  batch step; `mock /api/user --status 500 --body '{"error":"down"}'` answers the workspace's own address's
  requests, in tabs opened later too (never another host; `mock --clear` takes them off); `screenshot --full` takes the
  whole page and `screenshot "#total"` one element; `emulate --theme dark` (`light`, `none`) shows its pages in that
  appearance; `measure` lists what overflows its box or the screen
  and tap targets under 24 px (not text cut with an ellipsis, a table that scrolls, a screen reader's only link or a
  link in a line of text). Hover,
  keys and drags are real input, which the page can't tell from yours. Each op says what it caused: the page it moved
  to, popups and links off localhost it refused, the page's console errors, and the lines of text that came and went
  (or *(no changes)*), so the agent needs fewer screenshots. `--expect-url /login` (MCP's `expect_url`) on any op but
  open says which page it's meant for: on any other it's refused and nothing changes. A step that looks
  consequential (a click or Enter that would pay or check out, send or post, delete, or change an account; a form with
  card or password fields) waits for a card: *Allow once*, *Always on this site*, *Deny*. A denial tells the agent not
  to try again and to ask you. Settings › Security › *Agent browser*: ask for risky steps (the default), for every form
  too, or never; the sites always allowed (✕ asks again); the recent decisions. `console` prints the page's console,
  every level, and `network` its requests (method, path, status, time; `--failed`: only 4xx, 5xx and failed loads;
  `--id 14`: one request's headers and bodies), so an agent sees why a form's POST returned 500 instead of guessing.
  Both show the page it's on (`--keep`: since its tab opened, 500 at most); cookies, Authorization headers and a
  body's passwords, tokens and keys show as *[redacted]*.
  - *Live view*: while an agent drives it, a card in the corner of its workspace's terminals shows the page after each
    step, the step (`click "button[type=submit]"`) and how long ago; password and card fields are blurred in it.
    *Take over* opens the page's window for you, and the agent's steps are turned down (*the user has the page*) until
    *Give back* or you close that window. While it's yours, *Record* keeps what you do there (clicks, what you type, a
    select, a checkbox, Enter) as a flow; *Stop*, *Give back* or closing the window saves it to the workspace's storage
    (`flows/<name>.json`, its `laki browser batch < …` command to copy) and tells the agent where it is. Passwords,
    card numbers and anything that looks like a secret are left out: the flow won't run till you fill them (in the
    file, or `$LAKI_SECRET_PASSWORD`…). 10 s after the last step it folds to a pill (*Agent browser · 9 steps*); opened
    by you it stays till you fold it (– or Esc). ◀ ▶ or ← → go through the steps, a click on the picture shows it big (the
    page as it is now, for the last step), its address opens in your browser. × hides it until its next step or in this
    workspace (⌘K › *Show the agent browser's live card here*), or clears the steps. Settings › Security › *Agent browser* › *Live view* turns it off.
- **MCP and links**: `laki mcp` gives any MCP client (Claude Code, Codex…) Laki's tools; `laki://` links open
  a workspace, a tab or a page of the app.
- **Board**: every workspace in a column by what it needs next (Working, Answer, Review, Fix, Merge, Done: the sidebar's rules), and to-dos
  that start a workspace. The Merge column's *Merge in order* merges a project's PRs one after another, each once its
  checks pass; a stack goes parent first, each one moved onto its base once the one below merged, and stops as one.
- **Laki AI** (optional): ask in plain words, or paste a screenshot of PR links, and it works Laki for you: starts
  workspaces, reviews PRs in their own worktrees, sends prompts, tells you what your agents are doing, makes extensions. It runs on
  OpenRouter (your API key), claude -p / codex exec, Grok, Antigravity or OpenCode (on your plan) or your own
  endpoint, and every ask's tokens and cost are logged.
- **Git**: ship (commit, push, open a PR), fork a workspace with its chat, archive and restore.
- **Scripts and ports**: setup, teardown, run, test, lint, format and deploy scripts per project (any number of
  lines); ▷ Run starts the run script in its tab, ■ stops it, Run ▾ runs the others, each in a tab of its own; listening ports you click to open, name (`.laki.json`), stop (✕), or expose to
  the world (a public trycloudflare.com link and its QR code, optionally only for some email addresses).
- **Look**: 104 themes, including Warp-style gradients and 82 that also change shapes, borders and type;
  glass (a see-through window, as see-through as you set, with a color glow); Inter and 25 terminal fonts
  built in (JetBrains Mono, Fira Code, Cascadia Code, Source Code Pro, IBM Plex Mono, Geist Mono, Hack, Iosevka,
  Inconsolata, Roboto Mono, Victor Mono; Omarchy's iA Writer Mono, Cascadia Mono, Noto Sans Mono and DejaVu Sans Mono;
  Ubuntu Mono, Fira Mono, Space Mono, Red Hat Mono, Martian Mono, Commit Mono, Monaspace Neon, Intel One Mono, Maple
  Mono, Anonymous Pro), with Nerd Fonts' icons in every one; tab and
  workspace colors.
- **Remote access**: the whole app in a browser on another computer or your phone, through a Cloudflare
  tunnel that lets in one email address (or, if you type *confirm*, anyone with the link), or through Tailscale for
  your tailnet's devices, for 1 hour to 3 days or until you stop it; a QR code to open it.
  *Continue on phone* (a workspace's ⋯, or the phone button in Review's head) shows a QR code that opens that
  workspace, its tab and side panel (from Review: its Changes) on a phone already signed in to it.
- **Headless**: Laki on a server with no screen (`./Laki.AppImage --headless --tailscale`), used in a browser
  ([headless.md](headless.md)).
- **A tab in its own window**: a tab's right click › *Float in its own window* (⌘K too): its terminal, live, in a small
  window over every app, as big as you drag it; its ✕ puts it back.
- **A bot in its own window**: its ⋯ or right click › *Detach*, or its row dragged out of Laki: its chat, with its cards and box, in a small window over every
  app and Space. It hides while Laki in front shows that chat, comes back where you left it after a restart, and *Open in Laki* or ✕ puts it back.
- **The side panel in its own window**: the window button in the panel's head (or ⌘K's *Move the side panel to its own
  window*): Changes, Files, Review, Preview, the Simulator, Info and your extensions' panel tabs in a window of their own, say the diff on the big
  screen while the agents stay on the laptop. It follows the workspace Laki's window shows; a comment on a line goes
  to that workspace's agent; a file opens in its preview there. A PR's Merge, Fix or a check's log brings Laki's
  window forward for its confirm. It keeps its own tab and where you put it, opens again at the next start if it was
  open at quit, and closing it (or *Back in Laki*) puts the panel back.
- **The iOS Simulator and app windows**: `laki screen shot` gives an agent a screenshot of the booted simulator or any
  app's window (asked in Laki first: once, or Always for that app; none in Recording mode), and with idb it taps, swipes
  and types in the simulator (`laki screen tap`), to check what it built. In an app's window it has just shot it can click
  and type (`laki screen click`, `keys`): Laki asks you first, with the app, the window and what it types (once, or Always
  for that app), and never lets it into a terminal, System Settings, a password manager or Laki itself.
- **A global hotkey**: ⌃⌥⌘L brings Laki forward from any app (Settings › General, and Settings › Keys).
- **Screenshot to Laki AI** (on by default with Laki AI, Settings › General or Keys › Global hotkey): ⌃⌥⌘S from any app,
  or the menu bar's item (its keys beside it), picks a part of the screen; Laki AI's window opens with it attached and the mic listening. Say what
  to do, then send.
- **Quick bar** (off until you turn it on: Settings › General or Keys › Global hotkey, ⌥Space suggested): from any
  app, a one-line bar near the top of the screen. Its chip says where the line goes: a new workspace in the project you
  last made one in, an agent tab that waits or is idle, or Laki AI; Tab (⇧Tab) changes it, or start with `@name ` (an agent's or a project's). A click on it, or ↓
  in the empty box, lists them all: a new workspace in any project, your agents (the ones that wait first), Laki AI; type to filter.
  ⏎ sends and closes it, and you're back in the app you were in; Esc closes it; if the send fails, your text stays.
  The mic (⌘⇧M) and a screenshot of a part of the screen (⌘⇧S) are on it; *More…* opens the whole new-workspace page
  with the text (project, agent, template). The menu bar's and the bubbles' *New task* open it too.
- **Allow / Deny the newest ask** (each off until you turn it on: Settings › General, ⌃⌥⌘Y and ⌃⌥⌘N suggested): from
  any app, answer the agent that began waiting last. A card shows the workspace, the agent and what it answers (the
  tool and the command's first line) for a moment; Esc then stops it. Only a plain permission: a risky command
  (deletes, force pushes), a chained one, a path outside the worktree, a question, a plan, a secret or a private
  workspace's in Recording mode gets a card saying *Open Laki to answer this one*, and nothing is sent. None waiting:
  *Nothing is waiting*.
- **Confirm risky actions with Touch ID** (off until you turn it on: Settings › General, on a Mac with Touch ID): Laki
  asks for your finger before it starts remote access, pairs a device or a Telegram chat, lets Telegram start workspaces, stop turns and merge (*Control*), turns a tab or a profile to Bypass permissions,
  starts a workspace or a tab whose agent never asks, shows a webhook's secret or resets the interface, and before this switch goes off. Then only Laki's window can do
  these: the `laki` command, a phone and agents are told to do it there.
- **Show and tell** (off until you turn it on: Settings › General or Keys › Global hotkey, ⌃⌥⌘T suggested; the menu
  bar's *Show and Tell…* and the bubbles' + have it too): from any app, pick a part of the screen, and the quick bar
  opens with the picture in it and the mic on (Settings › Voice's cloud voice, or macOS dictation when it's on; without
  either, type). Say what to do with it; ⏎ sends both to the bar's target (an agent tab, a new task, Laki AI), E (or ⌘E)
  draws on it first, Esc drops both. Without Screen Recording or Microphone for Laki it says which one and opens its
  pane in System Settings.
- **Keys everywhere**: ⌘ shortcuts, a ⌘K palette, and a letter for every menu item.
- **A break**: the smiley at the start of the status bar shows a random meme from r/memes, r/ProgrammerHumor or r/wholesomememes (not
  one you've seen); *Next* (→, N) for another, a right click to copy, download or open it. Settings › Layout › *Buttons and bars* hides it, the video's and the timers' buttons, and the status bar itself (its buttons then at the sidebar's foot).
- **Timers**: the timer at the start of the status bar starts a countdown, 1 minute to an hour (or any length), as
  many as you like; each shows as a bar at the bottom of the sidebar (⏸ pauses it) and then rings: a sound and a dialog,
  or a notification (Settings › Notifications › *A timer ended*), and pauses, plays or closes the
  video, or runs a command, if you like. Its *Stopwatch* counts up instead: start or pause, reset, close.
- **Extensions** (also called widgets: one and the same): small live pages at the bottom of the sidebar (a grid 4 cells
  across), in the top bar, the status bar or on My Desk, or buttons on the rail and the status bar's start: a count, a
  chart, a table, each fed by a command, a script, a file, a URL or an agent, with a full view a click away (below:
  Extensions). Make them from a starter (Settings › Extensions › *New ▾*), with Laki AI (*New ▾*, or My Desk's *Build
  with AI*) or the *Extension creator* agent skill; *Remix* copies any one to change.
- **A video while you work**: the play button at the start of the status bar asks for a YouTube link (a video, a
  short, a playlist; `t=` starts it there) and plays it there, with YouTube's own controls; ✕ closes it.

## Install

Download the dmg (Apple silicon; for Intel, every tenth minor version has one:
[Laki 0.120.0 for Intel Macs](https://github.com/igorkasyanchuk/laki-releases/releases/tag/v0.120.0)) from
[the latest release](https://github.com/igorkasyanchuk/laki-releases/releases/latest): it's signed and notarized, so
a double-click opens it, and it updates itself (Settings › General › Updates). Drag Laki to Applications. Or with
Homebrew:

```bash
brew install --cask igorkasyanchuk/laki/laki    # Laki.app in /Applications
brew upgrade --cask laki                        # a new version (Laki offers Restart)
brew uninstall --cask laki                      # --zap also removes its settings; ~/.laki stays
```

The tap is [igorkasyanchuk/homebrew-laki](https://github.com/igorkasyanchuk/homebrew-laki); each release updates it.
An upgrade (or a new Laki.app copied over the old) while Laki runs: it notices as its window comes forward and says
*Laki was updated to 0.89.0 · Restart*; Restart opens the new version, your agents keep running. A page that couldn't
load because of it offers the same Restart.
Homebrew installs the app only: the `laki` command comes from Settings › General › *Developer* › *Install the laki
command*. `~/.laki` holds
your workspaces' worktrees and Laki's state, so no uninstall removes it: delete it yourself once nothing in it matters.

To build it yourself, you need:

- macOS on Apple silicon or Intel
- Node 22.12+ (24 recommended) and npm
- git

Optional: `gh` (logged in, for PRs and ship), and the agents you use on your PATH: `claude`, `codex`, `agy`,
`grok`, `opencode`, `pi`. Each one found there is a preset; Claude Code and Codex always are.

```bash
git clone https://github.com/igorkasyanchuk/laki && cd laki
npm install            # if node_modules/electron/dist is missing: node node_modules/electron/install.js
npm run pack
```

The build is for the Mac it runs on (ad-hoc signed, not notarized): `dist/mac-arm64/Laki.app` on Apple silicon, `dist/mac/Laki.app` on
Intel. Open it from there, or copy it to /Applications:

```bash
open "dist/mac-arm64/Laki.app"   # Intel: dist/mac/Laki.app
```

A copy of such a build sent elsewhere (a dmg over Slack, mail, a browser) is quarantined: the first open says Apple could not
verify Laki. Click Done, then System Settings › Privacy & Security › *Open Anyway* (once). Or in Terminal:

```bash
xattr -dr com.apple.quarantine /Applications/Laki.app
```

`npm run pack:x64` builds the Intel app on an Apple silicon Mac (it adds node-pty's Intel binary to
`node_modules`, the one package-lock.json pins, checked; the next `npm install` drops it).

### Linux, and Windows through WSL

[Releases](https://github.com/igorkasyanchuk/laki-releases/releases) for Linux (some are for macOS only) have an AppImage for
x64 (`Laki-<version>-x86_64.AppImage`) and arm64 (`…-arm64.AppImage`), for Ubuntu
22.04 or later, Debian 12 and Fedora 40 ([install.md](install.md#linux)); `npm run pack:linux` builds one in Docker
(`ARCH=x64` for x64), then runs the tests and a smoke test against it. To run it on Ubuntu 24.04, or on Windows in
WSL 2 (its Ubuntu; WSLg shows the window):

```bash
sudo apt install libnss3 libasound2t64 xdg-utils wslu   # wslu: WSL only, links open in Windows' browser
mkdir -p ~/Applications && mv "$(ls -t Laki-*.AppImage | head -1)" ~/Applications/Laki.AppImage   # the newest
chmod +x ~/Applications/Laki.AppImage && ~/Applications/Laki.AppImage
```

In WSL, add `export BROWSER=wslview` to `~/.bashrc` for those links. Everything runs in Linux there: install your agents
and `gh` in WSL and sign in there, and keep projects in its own folders (`~/…`, not `/mnt/c`: git is slow across that
boundary). On Ubuntu 23.10 and later the AppImage starts Laki without Chromium's sandbox (AppArmor allows the user
namespaces it needs only to programs with a profile), and Settings › General › Updates says so; one AppArmor profile for your
AppImage's path turns it on: [install.md](install.md#chromiums-sandbox-on-ubuntu-2310-and-later).
The AppImage's starter is static: no libfuse2 or zlib1g-dev to install (a plain Ubuntu 24.04 arm64 runs it), and with
no FUSE at all `--appimage-extract-and-run` runs it.
In a folder you own, it updates itself (Settings › General › Updates): the release's AppImage is downloaded beside it, checked
against the release's `SHA256SUMS.txt`, and put in under the same name on *Restart to update*, the one before kept as
`<name>.previous` for *Go back*. In a folder you can't write, *Download* opens the release page and you replace it
(your data stays).
Laki's head is the window's title bar there: drag its bars to move the window, double-click their empty room to maximize, its edges resize it, and its own minimize, maximize and close buttons sit at the top right (close quits, as before). Settings › Layout › Window › *Use the system's title bar* puts your desktop's back above it, from the next start.

On a server with no screen, `./Laki-*.AppImage --headless --tailscale` runs Laki for a browser instead of a window:
[headless.md](headless.md).

Not like the Mac: shortcuts written ⌘ are the Super key, and paste in a terminal is Ctrl+Shift+V (Ctrl+V and Ctrl+C go
to the terminal); the window has the system's title bar (Alt shows the menu) and closing it quits Laki (the daemon and
its agents keep running); no menu bar screenshots, timer sounds, *Open in* other apps, `laki open` or laki:// links.

To put the CLI on your PATH as `laki`: Settings › General › *Developer* › *Install the laki command* (a small
launcher in Homebrew's bin, /usr/local/bin or ~/.local/bin; it says when that folder isn't on your PATH), or from the
repo:

```bash
npm link
```

## First run

1. Open the app (maximized the first time; after that where you left it: its size, place, maximized or full
   screen, on that screen if it's still there). It starts its background daemon if one isn't running. With no project yet
   the window is the Welcome page alone (no rail or sidebar until there's a project, no status bar until there's a
   workspace; ⌘, and ⌘K still work),
   and it says what it found:
   git, whether `gh` is signed in (for PRs), whether `cloudflared` is there (optional: its ? says what for, public
   links and remote access), which agents are on your PATH and whether each is signed in. What's ready is one line;
   each thing missing has one button: *Install* or *Sign in* opens a terminal with the command typed (press Return to
   run it); as it finishes, the terminal goes and Welcome checks again, as it does each time you come back to Laki's
   window (an install or a sign-in done elsewhere).
2. *Get started* is a bar at the sidebar's bottom from the first launch (it pulses as a step is done); a click opens
   it, it never opens by itself. Five steps, the loop of a task: add a project, start a task, answer the agent (the
   first answer ticks it), review its changes (Changes or the Review tab on a workspace with a diff), ship a PR or
   archive; each with a button that goes there (Needs you's next, Changes, Ship). *Explore more*, folded under them,
   has the rest and doesn't count: an extension, actions, a prompt template, a terminal or a browser, Cloud
   workspaces, Agents & profiles, remote access, Scheduled tasks, Workflows (while they're on). A theme to pick is at
   its foot. A step ticks itself as you do it, or click its circle to tick it yourself; the five are the first of
   Achievements › Getting started too. ✕ on the bar hides it (*Get started* in ⌘K or the Help menu's *Get Started
   Again…* brings it back); *Don't show again* too.
3. Add a project: **⌘O**, + at the top of the sidebar › *Project folder…*, or drag a folder from Finder onto the
   window. It can be a git repository or any other folder. One that iCloud Drive, Dropbox, Google Drive or OneDrive syncs
   (by its real path) asks first, *Add anyway*: syncing can rename or remove files git needs. `laki project add` says it
   and adds it; `laki doctor` lists such projects. A Desktop or Documents folder iCloud syncs isn't recognized.
4. The new-workspace page opens. Pick an agent (claude, codex, gemini: Antigravity's `agy`, grok, opencode, pi, cursor, shell, or a custom command) and,
   optionally, a first prompt.
   - For a git repository, also pick a base branch (the repo's main one, `main` or `master`, unless you pick
     another; ⌄ lists them all, or type any ref). The workspace gets a worktree in
     `~/.laki/worktrees/<project>/<id>` (or the folder you pick in Settings › *Git & worktrees*, or in the
     project's settings) on branch `laki/<id>`, its setup command runs, then the
     agent starts. Settings › *Git & worktrees* › *Sync the base branch* (off by default) fetches it from origin first:
     *Origin's* (recommended) starts the worktree off `origin/<base>`, your own branch as it is; *Fast-forward mine*
     moves your base branch up to origin's first, when it can. When your local `main` has commits `origin/main`
     hasn't (every worktree off it would carry them), the page says so (*2 commits only on your local main*) with
     *Sync*: they move to a new branch `main-backup` (`-2`, `-3`… when taken) and `main` to `origin/main`, its checkout
     too when it's clean, and a line says where they went, with *Undo* (while `main` is still where Sync left it). Not
     in a shallow clone, nor while `main` is checked out in another worktree or has moved since it was counted; the
     backup branch is never deleted. Turn off the *worktree* switch to work in the repo itself instead.
   - A folder without git always works in the folder itself; it has no branches, diff, PRs or ship.
   - The workspace is named after what it's for: the name you give, else its prompt's words. One started with neither
     takes its agent's first prompt's words (never the folder's name), until you rename it. One named in Cyrillic (or
     another script) shows the name as you wrote it; its folder and branch get it in Latin letters (*Перевірка логіна*:
     `laki/perevirka-lohina`). A pasted picture's path is never part of the name. One started with a screenshot and a
     few words (*fix this*) is named by its agent after what the picture shows, and its branch takes that name too
     while nothing of it is pushed.
   - A name you give it (typed as you make it, or a rename) stays: agents may name a workspace after its task, but not
     one you named, unless you ask them to (`laki rename . "…" --asked`). A Browsers page's title doesn't rename it either.

## Using it

**Sidebar:** projects (a branch icon for a repo, a folder for a plain folder) and their workspaces, one line each
(status, name; GitHub's mark when it has a PR: green open, gray draft, purple merged, red closed; a red ⊗ beside it:
an open PR's checks failing; a yellow ⚠ beside it: merge conflicts with its base; off in Settings › Layout). The
selected workspace's PR is in the status bar.
- An open PR's marks, with GitHub's mark at the row's end: ✓ approved, ✓✓ approved and by you too, 👀 you commented on someone
  else's PR. Settings › Layout › *Sidebar rows* (or a right click › *Show ›*) turns each off; it also puts them by the status circle or after the name instead.
- *Group counts* (the same places, on by default): off hides the number of workspaces after a group's name. Custom CSS
  styles it as `.group-count`.
- *Empty projects* (the same places, on by default): off leaves out a project with no workspace to show (none, all
  archived, or all in Pinned); the selected workspace's project and a filter's hits still show.
- *Fold long projects* (the same places, on by default): a project with more than 10 workspaces shows its first 10,
  plus any that's working, waiting on you or open, each in its place (nothing jumps as one starts or stops), and a
  *Show N more* row for the rest; *Show less* folds it again, remembered per project. A group whose rows all fold away
  hides with them. The filter and ⌘K still find every one.
- *Workers* (the same places, on by default): off, a workspace an orchestrating agent started (`laki new` from its
  tab) takes no row of its own while that tab is open; its lead's row counts them (a people mark and how many, its
  tooltip how many need you, failed or work) and the tab's workers dock reaches each. The open one still shows, a
  worker that asks you still comes up in Needs you, and the filter and ⌘K still find them.
- *Recent* (the folder or clock button at the sidebar's head): every workspace of your projects, whatever its project,
  under *Running*, *Today*, *Yesterday*, *Last 7 days*, *Last 30 days* and *Older* by when its agents last worked or
  asked (else when it was made), newest first, each with its project's name in its color; groups with none are left
  out, and each folds. Needs you and Pinned stay on top. A click goes back to *By project*; the choice is kept.

  | mark | meaning |
  |---|---|
  | <img src="icons/pr-open.svg" width="14" alt="green GitHub mark"> | an open PR |
  | <img src="icons/pr-draft.svg" width="14" alt="gray GitHub mark"> | a draft PR |
  | <img src="icons/pr-merged.svg" width="14" alt="purple GitHub mark"> | merged |
  | <img src="icons/pr-closed.svg" width="14" alt="red GitHub mark"> | closed |
  | <img src="icons/ci-fail.svg" width="14" alt="red crossed circle"> | an open PR's checks failing |
  | <img src="icons/conflict.svg" width="14" alt="yellow warning sign"> | merge conflicts with its base |
  | the author's picture | its PR's author (yours too) |
  | <img src="icons/approved.svg" width="14" alt="check"> | approved |
  | <img src="icons/approved-you.svg" width="14" alt="double check"> | approved, and by you too |
  | 👀 | you commented on, or reviewed with comments, someone else's PR |
- **Needs you**, at the sidebar's top (above Pinned and the projects; hidden when empty, a click on its head folds it):
  every agent waiting for you, the oldest first, then the ones done while you looked away, the newest first. A waiting
  one's card shows what it asks and its options as buttons (a permission prompt with no menu: *Allow* / *Deny*); a
  click answers it there. A done one's shows its answer's first line and diff size, *Changes* (the side panel's
  Changes), *Reply* (or R: a line in the card, ⏎ sends it a message and marks it seen, you stay where you are) and *Seen*
  (clears its ●); it's one line by default (its workspace, its last words, how long ago; *Changes*, *Reply* and
  *Seen* on hover or focus), a click or Space opens it into its card, and a failed Done check, a plan limit, a sandbox's
  stop or an API error stay cards (Settings › Layout › Sidebar › *Finished turns as rows*; a phone always has rows). On a Mac, two fingers across a card or a workspace's row
  pull it: left *Snooze* (an hour), further left *Archive*, right *Seen* (a finished turn's), the row giving a little as
  each arms and its word lit as a pill; each is in its menu too
  (Settings › Layout › Sidebar › *Swipe on rows*; not with Motion: None). Ones done more than 30 minutes ago fold under *Earlier* (a click unfolds them,
  dimmed; *Seen all* clears them). A workflow run that asks you (an *Ask you*, a confirm before something others see, one that
  can't go on) is there first, with its page's buttons and *Open*. Ones finished over a day ago that you never opened fold under *Probably done*,
  counted nowhere. On hover, a card's ✕ takes it out of Needs you and every count (the Dock's, the menu bar's, the
  rail's) until it asks something new or works again (the agent still waits in its tab: an agent that says it waits
  when it doesn't, too), with Undo; its clock snoozes it for an hour, this evening, tomorrow 9:00 or next week: back on
  time, or sooner if it asks something new. The chevron at a card's end shows or hides its detail; anywhere else on it opens the
  tab; with a card focused, 1–9 answer (on the Reader's card too; a choice that allows something for good only lights up, Enter presses it) and Enter opens. *Deny with a note*: the note button beside the choice that says no (or N on the card, ⌥-click or a long press on that choice) opens a line under the choices, with a *Deny* of its own: ⏎ answers no and gives the agent your words, what to do instead (Claude Code's and Codex's own *tell it what to do differently*; else Laki denies first, then sends them into its turn), Esc closes it. Without a note a no is what it was. *Add a note* under the choices (here and in the Reader) does it for any answer: type it, then pick; *Yes, but leave the migration* reaches the agent right after your yes, in the same turn (after it, for an agent that takes nothing mid-turn). *Always* and a choice that lets a secret through take none. A plain *Allow* / *Deny* card, the Reader's ask and the bar under a tab have it too, as do a worker's ask, a plan's, the island, the bubbles, the cards on screen and the menu bar's Inbox; aloud, say *no, because …* to the talk key. A phone kept to *Answer only* has it as well (500 characters); on Telegram reply to the ask with your words, in Slack in its thread. A waiting card's ☆ stars it: starred ones come first (the oldest of them first) until each is answered. ⌘J goes through the same list, and the floating bubbles also
  take older finishes last (no green). Settings › *Needs you* turns it off and sets when a finish counts as older
  (5, 15, 30 or 60 minutes, or never). With two or more permission asks waiting, its head has *Allow all (n)* and
  *Deny all*: Allow all lists each first (the same command in several workspaces on one line, with their names) and
  asks; then each is answered as its card would be, and any that asks something else by then is named. Never in it: a
  question, a secret, a command that deletes, force pushes, rewrites history, runs as root or pipes the web into a
  shell, one cut short, or (unless the tab's sandbox is on) one that touches a path outside the worktree; those stay
  on their cards. ⇧A, with a card focused, is Allow all (Settings › Keys). Several agents of one project asking the same
  thing (the same command or file, the same choices) show as one card: its words once, *×n*, each workspace's name (a
  click opens its tab), each choice *for all n* (answered one tab at a time; one that fails gets its own card back, with
  why), and *Separately* for a card each again (until the group changes). A risky or chained command, a question, a
  plan, a secret and a *don't ask again* choice are never answered for all. Not on a phone.
- **Unanswered**: an agent that asks a question (claude's own questions, a menu with a question over it) and then goes
  on without your answer (it carries on, or its turn ends) leaves it under *Unanswered · n* at Needs you's end, for a
  project whose settings say so (Settings › the project › *Questions an agent moved past*: *Keep unanswered questions*,
  and the days kept, 14 by default). Each shows the question, its workspace and when; a choice, or *Answer…* with your
  own words, goes to that agent as a message (*Earlier you asked: … My answer: …*; queued while it works, as a reply
  is), and ✕ dismisses it. A key or an answer of yours while it asked (an Esc too) means it was heard: nothing is kept.
  The same question moved past again replaces the older one; asked again, it's live in Needs you and leaves the list;
  an archived workspace's go too. Not a permission prompt, a plan to approve or a secret.
- **Auto-answer rules**: *Always allow in this project* on a permission ask's card (the ask bar's *Always allow here*,
  the Reader's) turns its command or path into a rule of the project's, which you can edit first; from then on the
  same ask from any agent there (Claude Code's permission asks) is answered Allow as your click would, no one
  notified. A Bash rule matches a command that starts with its words (`npm test` takes `npm test -- --watch`, not
  `npm testx`) or fits its `*` (`npm run *`); a file rule (Edit, Write, MultiEdit, Read) is a path glob inside the
  worktree (`src/**/*.ts`, `*.md`). Never answered by a rule: a risky command (rm -rf, sudo, a force push…), one chained
  with `;`, `&&` or `|`, a redirect or `$(…)`, a path outside the worktree, a question, a plan or a secret, or anything
  with a secret in it (below). Settings ›
  the project › *Auto-answer rules* lists them with how often each answered, removes and adds them; the Reader says
  *allowed by rule* on the steps they answered, and `daemon.log` has each. Agents and remote access can't change them.
- **A secret in an ask**: when what an agent wants to run, write or send holds something that looks like a key, a
  token or a password, the ask says so over its choices (*Contains a secret: API key (sk_l••••)*), wherever it's
  shown, and the choices that let it through are red. No rule, *Allow N safe*, hotkey or spoken yes answers it: you
  do. One the file had already, or one read from the environment (`$TOKEN`), isn't counted.
- **Always ask for** (Settings › the project): path globs no rule answers for. An edit of a matching file, or a
  command that names one, is always asked, and its card says *Asked because it touches `<glob>`*. A glob without `/`
  matches that name in any folder (`yarn.lock`). Suggestions are offered (migrations, `.github/**`, auth and secrets
  paths, lockfiles), none saved until you add it. Only you change the list, never an agent or a phone.
- **MCP tool rules** (Settings › the project): deny or ask on one argument of an MCP tool, a line each, 50 at most. A
  line is `deny` or `ask`, then the server's name, two underscores, the tool's name and the argument with what it must
  match: `server__tool(arg:glob)`. For example `deny github__create_or_update_file(branch:main)` and
  `ask linear__create_issue(team:ENG*)`. `*` is anything but `/`, `**` anything; a `*` alone isn't taken (it names nothing).
  Only an argument that is text is looked at. *deny* refuses the call: the agent gets a no, you get no card, and
  `daemon.log` has it when Claude Code had asked. *ask* always asks you, where Claude Code wouldn't (a tool you allowed
  before, a mode that never asks) and whatever your auto-answer rules say. When both match, *deny* wins. They reach Claude Code's tabs only: Codex, Cursor and
  the others don't tell Laki which MCP tool they call. A Claude Code tab open since before the project's first rule
  holds only what Claude Code asks about, until it's closed and started again; on an SSH host that's always so; and while Laki's daemon isn't
  answering, a call goes on by Claude Code's own rules. Only you change the list, on your Mac: never an agent, a bot or a phone.
- **Rule suggestions**: allow the same kind of ask 5 times in a row in a project (a command's first words, like `npm
  run`, or a file's folder, like `src/ui/**`) and Laki asks once in its window: *You allowed npm run 5 times here: make
  it a rule?* with *Make it a rule*, *No* and *Don't suggest again*. A Deny of it starts that count over; a failed Done
  check, an Undo of a turn, a rewind or a revert in the project starts every count there over. Never for what no rule
  may take (risky or chained commands, paths outside the worktree, what Always ask for holds); `daemon.log` has each
  suggestion and your answer.
- **Drop on a row**: drag files, an image or selected text onto a workspace's row (or its rail pin) to hand them to its
  agent: the row says *to claude* while you hold it there. Images and files are kept by Laki (25 MB at most) and their
  paths sent, a folder by its path; the agent you were last on there gets them, queued while it works (the message
  says so, with Undo), and a workspace with no agent running starts one with them. Hold ⌥ as you drop to add a line
  first. Terminals', Browsers' and archived rows take none.
- ⌘-click picks a workspace, ⇧-click every one between it and the last picked: a bar over the list then messages them
  (*Message N workspaces*: one box, the same follow-up to each one's agent, without opening each; the *To* row shows each
  with its agent's status and an ✕ to leave it out; a working agent gets it after its turn, or in it as its profile's
  *Send into the running turn* says, an idle one at once; any that fail stay in the dialog with why, the text kept;
  each agent keeps its own model; ⌘⏎ sends), archives them
  (the ones with uncommitted changes asked once; Undo brings them all back), mutes them, moves them to a group or
  deletes them (asked first; Delete or ⌫ does it too, and their artifacts are kept unless you tick *Also delete their
  artifacts*), and dragging one of them moves them all. Delete and Archive ask with a row each: its branch, project,
  PR, agents at work and what it would lose, a box to untick it, a line that sums them up with *Untick risky ones*, and
  for Delete *Archive instead*; Undo brings back the deleted ones kept in Deleted workspaces. Esc or a plain click lets them go.
- A line divides the projects; each one's workspaces hang under it, indented (Settings › Layout › *The sidebar* adds
  a guide line beside them; none by default).
- *Diff size* (Settings › Layout › *Sidebar rows*, or a right click › *Show ›*; off by default) puts each workspace's diff size on its row
  (`+120 −8`: lines added and removed against its base, new files too; checked every 10 seconds). On hover ⋯, its
  menu, slides in at the row's end and its marks move left to make room.
- Rest the mouse on a row for its card beside the sidebar: its branch and `$PORT`, what its agents are doing, the
  agent's last answer (or what it asks), its PR (author, state, checks, review, conflicts, lines added and removed),
  its changes (how many files, new and deleted ones, lines added and removed, what's not committed), ports and marks
  (from a scheduled task, muted, a reminder, a race). Move onto the card to click it:
  *Open*, *PR #n on GitHub* (or the PR's title), ⋯ its menu.
- Archiving asks first, saying what goes (the worktree) and what stays (the branch, its artifacts, and uncommitted
  changes: saved with the archive, back with *Restore*, gone once the archive is deleted; a project over SSH or in
  the cloud loses them); *Undo* is in the message that follows. Several at once (picked rows, the Board's *Archive all*) ask once.
  Changes git can't save (a repository inside with no commit yet, a file it can't read) stop it: nothing goes, and
  *Archive anyway* asks once more before they're lost. An agent or an automatic archive then leaves the workspace alone.
  Its agents' chats are kept too (a copy in its storage folder, 50 MB each at most): when Claude Code or Codex deletes
  its own old sessions, the Reader and Search chats still read them, marked *Kept by Laki*. Restored then, the agent
  can't resume that session: it starts a new one, the old chat shown above its *New session* line.
- Click a project's arrow to fold its workspaces away (its busiest status and their count stay), again to unfold;
  *Collapse all projects* and *Expand all projects* are in ⌘K. (Terminals and Browsers fold on a click anywhere.)
- Click a project's name for its page (also ⋯ › *Open project page*), in tabs: *Notes* (yours, in Markdown; *Edit*,
  saved as you leave), *Scheduled tasks* (its tasks, each with its switch; a click or *New task* goes to the Scheduled
  tasks page), *Memory* (things to keep about it, one each, in Markdown) and *Settings* (the same as Settings' section
  for it). The tab you were on is the one the next opens on.
- **Project memory** has two lists of 100 each. *Yours*: add with ⌘⏎, edit, delete. *Learned by agents*
  (auto-memory): what agents found worth keeping as they worked there (an approach that works, a gotcha, a
  convention), each with when and who added it; past 100 the oldest goes, and the pin keeps one as yours. Claude and
  Codex get both lists at every start in the project (after Settings › *Global memory*), with how to add to them (unless the preset's *Tell it about
  Laki* is off); other agents read them with `laki memory`. Edits reach a session at its next start. *Compact now*
  sends the learned list (never yours) to Laki AI's model: duplicates merged, overlaps joined, stale ones dropped;
  *Log* shows each run's list before and after. Settings › *Global memory* › *On its own* (on unless you turn it off;
  it sends every project's learned list to Laki AI's model) does it every 7 days and as a list fills up, and sets how
  often (or only when full).
- **Notes and memory in the repo**: a switch on the project page's *Notes* and *Memory* tabs, *Keep notes and memory
  in the repo*, keeps them in `.laki/notes.md` (Markdown) and `.laki/memory.md` (one line each, newest first, easy to
  review in a PR) instead of Laki's own folder. Commit them, and teammates and your other Macs get the same notes and
  memory through git, and every agent on the team starts with them. Each Mac turns it on by itself; switching moves
  nothing, and what Laki kept comes back when you turn it off. A worktree's agent reads its own branch's file and adds
  what it learns there, so a memory found on a branch arrives with its merge.
  ```bash
  laki memory [.]                         # this project's memory (in a tab, . is its project)
  laki memory add . "tests need Postgres up: docker compose up db"   # an agent's; --mine: yours (not in an agent's tab)
  laki memory rm . <id>                   # a learned one (yours you delete in the app)
  ```
- ＋ on a project (or a group) offers *New workspace* or *Terminal*: a shell in the project's own folder, a workspace
  of its own (terminal 1, terminal 2…; add tabs to it as to any). A project with no workspaces lists both under it;
  its ⋯ (and a group's) has *New terminal* too. A terminal's menu says *Close terminal* (asked only while something
  runs in it), and it stays off the Board.
- ＋ at the sidebar's top: *Project folder…* (⌘O), *Terminal* or *Browser*. *Terminal* opens a shell in your home
  folder, without a terminal app: a workspace of the *Terminals* project (made by the first one; terminal 1, terminal
  2…). *Browser* opens any website in Laki: a workspace of the *Browsers* project, with back, forward, reload and an
  address bar (a site, a URL, or words to search); the page's title names its row, and it opens on the same page after
  a restart. Sign-ins are kept between runs (its own cookies, apart from the preview's), and a sign-in's popup (Google,
  GitHub) gets a small window of its own. Google accounts sign in too: on Google's sign-in pages the browser says it's
  Firefox, which Google lets in; if Google turns it down anyway, the sign-in opens in your own browser and the page says
  so. A page you opened stays loaded as you move to other workspaces.
  - *Delete browser, keep session* (its ⋯, a right click, or ⌘W) takes the row away and asks nothing. Your session stays:
    the sites you're signed in to and what they stored, shared by all your browsers. Its address, name, color and group
    are kept too: ＋ › *Browser* › *Kept* lists the last 10, a click opens one again, × forgets it. To sign out of a site,
    sign out on the site.
  - A site behind a password (HTTP auth: a staging site, a router, a dev server) asks for a username and password in
    a card over the page (*Wrong username or password* on a retry; a proxy's keeps the default); a page's `prompt()`
    asks in the same kind of card (its message, its default text, *Cancel* and *OK*). Both in the Preview too. The
    password goes to that page's session only: Laki keeps no copy. The agent browser signs in nowhere: `laki browser
    open` on such a page says it needs a sign-in.
  - A page whose certificate this Mac doesn't trust, at an IP address or on this Mac itself (a dev server on https for
    testing on a phone, a router): a card over the page says what's wrong in plain words, who it was issued to and by, its
    dates and its SHA-256 fingerprint to compare. *Trust this time* opens it, its scripts and its live reload too: that
    address, port and certificate only, until Laki quits (another certificate there asks again). *Go back* doesn't. The
    Preview asks the same. A site by its name (`example.com`) with a bad certificate never opens. The agent browser never
    trusts one by itself: the agent hears *needs the user's OK*, and a card asks you (*Trust until Laki quits*, *Deny*).
  - *Import sign-ins from your browser…* (a Browser page's ⋯, or Settings › Security › *Sign-ins*): pick Chrome, Arc,
    Brave, Edge, Safari or Firefox (and its profile), every site or a few (`stripe.com, staging.example.com`), and
    whether they go to the Browsers, the Preview or both; the sites you're signed in to there are signed in here too,
    so you don't log in to staging or an admin page again before an agent tests it. *Lend to agent* (a Browser page's
    toolbar) hands that tab, signed in as you, to one workspace's agent: its `laki browser` steps run on it (pages of its
    own site only; its tabs, size, logs and file uploads stay yours), the risky-step check asks as ever, a row says who
    uses it with *Take back*, and the workspace's log says both. Meanwhile its row in the sidebar has a pointer for its globe
    (hover: whose and till when; *Take back* in its menu too), a thin frame is over the page, and closing it asks first. You pick how long: *For its turn* (it comes back as the
    agent's turn ends), *For 30 minutes* (each step moves that on) or *Until I take it back*; each step it takes there is a
    line in the workspace's log (what it typed never is), and a step that would leave its site ends the lend. Their cookies are copied once,
    never written to a file of Laki's or a log. A Chromium browser keeps their key in your Keychain: macOS asks you
    first. Safari's need Full Disk Access for Laki. Google's sign-ins stay where they are (Google signs out a session
    that moves), and the agent browser keeps none. It ends with a line such as *312 cookies from 41 sites · Google
    sign-ins skipped*, and *Retry* when some failed. `laki browser import --from chrome --profile Work --sites
    stripe.com` does it from a terminal or an agent, once you say yes in Laki's window.
  - A page with unsaved changes that asks to stay: *Back*, *Forward*, *Reload* or a typed address ask *Leave this
    page?* (*Stay* or *Leave*), in the Preview too. The agent browser says the page asked to stay; `laki browser …
    --leave` leaves it anyway.
  - Tabs are rows too: a middle click or ⌘-click on a link (or its right click › *Open Link in New Tab*) adds one
    under *Browsers* in the background, named after the site until you open it; a link that opens a new tab adds one
    and goes there; ⌘T or + in its tab bar opens an empty one, and ⌘W closes the page (its row goes, the next one
    opens; *Undo* in the toast opens its address again), the page in focus or not (not while Settings or another page
    covers it).
  - A right click on a page: open or copy a link, copy an image or text, back, forward, reload, *Inspect Element*; the
    `</>` button opens its developer tools.
  - A trackpad pinch enlarges the page around your fingers, up to 3 times, and two fingers move it; its layout stays as
    it is. The Preview and an HTML artifact's page do too.
  - The camera button takes a screenshot of what's in sight or of the whole page (up to 16,384 pixels tall), copied or
    saved in Downloads (`<site>-<date>-<time>.png`): the toast's *Attach to <workspace>* puts it in the prompt of the workspace
    you were last in (one with an agent running), ready for your words (*Attach to…* picks another one with an agent), beside *Open* and *Reveal in Finder*. The whole page needs its developer tools
    closed.
  - Terminals and Browsers are projects like the others: drag them, fold them, remove them (your home folder stays),
    though the new-workspace page leaves them out and Files lists nothing for them (your home folder). ⌘K has *New
    terminal* and *New browser*. (A *Shells* project from before is renamed *Terminals*.) Their status bar: a terminal's
    shows the Mac's free memory and disk (amber under a tenth of the memory, or under Settings › Resources' disk-low
    mark) (no `$PORT`, no folder, and no ports looked for); a browser has none. Their top bar has only
    ⋯ (no Open in, info, preview, side panel or Run), and Settings and the Board leave them out.
- A shell tab (or the Run tab) running a command (a `git push`, `npm install`, a dev server) has the spinner, on its tab
  and its row, until its prompt is back or for 5 seconds at most: a server, vim or a REPL runs on, and shows idle after. An
  agent you start there (`claude`, `codex`…) shows as an agent tab does instead: idle, working (the spinner, its whole
  turn), asking (◆) or done (●), read off its screen (no notifications: start it in its own tab for those).
- *Meme* (the smiley) at its bottom, beside *Video*: a random meme from r/memes, r/ProgrammerHumor or
  r/wholesomememes, pictures only, for a break (*Next*, → or N; a right click: copy, download, open on
  Reddit; Esc closes it); one you've seen comes again only when nothing new is left. Fetched only when you click:
  Reddit's own, or meme-api.com when Reddit turns the request away.
- *Video* at its bottom: a YouTube video under the projects, as wide as the sidebar (*YouTube* above it: the chevron
  minimizes it to that bar, playing on, and shows it again; the pencil asks for another, ✕ closes it; these are in ⌘K
  too). Hiding the sidebar (⌘B) keeps it playing; it's back, paused, after a restart.
- *Timer* at its bottom starts a countdown (1, 5, 10, 15, 25, 30, 45 minutes, 1 hour, or *Other length, a message or a
  command…*: 25, 1h 30m, 90s, a message if you like (*Go out*: on its bar, and the title of what it says as it ends),
  and its *Then run a command* switch with the command, run as it ends in the workspace in front);
  start as many as you like. Each is a bar at the bottom of the sidebar, like the minimized video, with its time left;
  ⏸ pauses it and ▷ goes on (a paused one stays paused across a restart); its pencil (or a right click) pauses it too,
  adds 5 minutes, adds or changes its message, starts it over with another length and picks what happens as it ends: a sound and Laki's dialog
  (*Again* starts the same timer over), or a macOS notification instead (Settings › Notifications › *A timer ended*: what it shows
  and its sound, Glass unless you pick another or none), and the video paused, played or closed, or a command run (*Run a command…*:
  through your login shell, in a tab of the workspace selected then, not focused; it closes when the command succeeds),
  if you like; ✕ stops it. *Stopwatch* in the same menu counts up from 0:00 in a bar of its own: ▷/⏸ starts and
  pauses it, ↻ resets it, ✕ closes it; it keeps counting across a reload. *Start a
  timer…* and *Stop all timers* are in ⌘K. They're kept when Laki quits; one that ends while it's closed is dropped, its action not run.
- *Remind me…* (a workspace's right click, or ⌘K for the one in front): in 20 minutes, 1 hour, 3 hours, tomorrow at
  9:00, or any length; then a notification about it (a click opens it) and a message with *Open*. Meanwhile it's a bar
  at the bottom of the sidebar (its menu: open it, 15 more minutes, cancel) and a timer mark on the workspace's row. A
  reminder that came due while Laki was closed comes as it opens.
- *Send a message later…* (⌘L, the toolbar's ⋯, a tab's right click, ⌘K; when the workspace has an agent
  or Laki AI is on): pick who gets it (the agent tab in front first, or *Laki AI*), the message (or one of Run ▾'s
  agent actions, a click: *Review the code*) and when: in a length (10m, 2h, 1h 30m; or 15 min, 30 min, 1 h, 2 h) or
  at a time (15:30, 3pm: today, or tomorrow once it's past). The AI page's clock does the same for what's typed
  there. Until then it's a timer bar at the bottom of the sidebar with the message (its whole text on hover), and a strip
  at the foot of the tab it goes to (*Send later to claude*: each one's time left and text); its menu and the strip's
  buttons: *Send now*, *Edit…* (the message, who gets it, the time), *Cancel it*. As it's due the message goes in, or waits in
  the agent's queue while it's busy (Laki AI: asked once it's free), and a notification says so (Laki AI's: once it
  answers). One for an agent goes with Laki's window closed too, and after a restart (within half a minute of its
  time); found over an hour late (the Mac slept, Laki was off), it isn't typed: *Needs you* asks, with *Send now* and *Drop it*;
  its tab closed by then, it stays with *Not sent* and why, for *Try again now* or *Cancel it*. One for Laki AI
  needs the window: due while it was closed, it isn't sent, and a message says so as it opens.
  Instead of a time, *When…*: the workspace's PR's checks pass, it merges, it gets a review, or another workspace is done
  (`laki send <ws> --when checks "…"`; by the clock, `--at "tomorrow 9:00"`: `laki send --later` lists what waits, `laki send --cancel <id>` takes one back). The strip says what that does now. Checks that fail, or a PR closed without merging:
  the message isn't sent, and Needs you says why, with *Go on waiting*, *Send now* and *Drop it*. Nothing in a day: it asks
  whether to wait another.
- The funnel at the top filters the workspaces: words in a name, branch, ticket, tab, project, PR title, author or the PR's number (`14466`
  or `#14466`; ⌘K finds a workspace by it too), and *Needs
  you*, *Working* or *With a PR*; the projects with none hide, groups too. Under them a chip per project: a click keeps
  only that one (again: all), Shift-click (or Shift-⏎) adds or takes out one, a ✓ on each kept; *All projects* clears
  it. ↓ and ↑ go over the matches, ⏎ opens one (none picked: the first) and the filter stays; one found by its ticket
  or a tab says which. ⌘↑ and ⌘↓ go over the matches alone. Esc empties the field, then stops it; the funnel again or
  the × does too (⌘K as well).
- ⋯ on a project opens its menu:
  - *New workspace*;
  - *Collapse* / *Expand*;
  - *Settings* (the project's page at its Settings tab; see Project settings below);
  - *Scheduled tasks…* (the project's tasks and runs; the count of its tasks on the right);
  - *Archive project…*: out of the sidebar, the pickers and ⌘K, its workspaces, worktrees and chats kept (its agents
    sleep, its terminals close; refused while one of its agents works or asks you); Settings › *Archived projects* brings
    it back as it was;
  - *Remove project*;
  - its archived workspaces, which you click to restore.
- Drag the sidebar's right edge to resize it; double-click the edge to reset. With the rail, each kind (Projects,
  Terminals, Browsers) keeps its own width. Edges snap softly to their usual width (the side panel and split panes
  also to a third, a half and two thirds); hold ⌥ while you drag for no snap. ⌘B (or the sidebar icon) hides and shows it.
  A window 641 to 960px wide (Split View) keeps it closed, and ⌘B opens it over the main area, the terminals as wide
  as they were; Esc or a click beside it closes it.
- ⋯ (or a right click) also opens the project in any editor, Finder or terminal app you have.
- Right click a workspace (or its ⋯) for its next step first (not Archive: that's at the bottom), then a color, then
  *Workspace ›*, a submenu of its own settings and copies: *Rename…* (the name it shows; its folder and branch keep the
  id; a double-click on its row does it too), *Rename with AI* (with an agent tab: it names the workspace from its PR's
  title and description, else its task and its pictures, once its turn ends), *Info*, *Copy branch name*, *Copy path*, *Mute
  notifications*, *Remind me…*, *Mark as unread*, *Pin to top* (it moves under *Pinned*, above the projects, until
  *Unpin*), *Pin to the rail* (a button on the rail, below a line, a click away from anywhere; 5 at most: terminals and
  browsers too), *Logs* (development mode) and *Show ›* (what the rows show after their names: the next step, the PR, its
  author's picture, ✓, ✓✓, 👀, conflicts, failing checks, overlaps, the plan, the diff size; also Settings › Layout ›
  *Sidebar rows*). Then *Open in ›*, *Run ›* (the toolbar's Run ▾ for that workspace: its run script, localhost, your
  agent and shell actions), *PR #n ›* (the status bar PR's right-click menu: *Refresh from GitHub*, asks GitHub now, not at the next check; open it, its checks, copy its link or number, merge, approve, close, detach; no PR: *Look for a PR* and *Attach a PR…*), *Attach a PR…* (a
  git workspace on a branch with no PR found: one opened another way, by its URL or number; also the status bar's
  *+ PR* and *Info*'s PR section; a PR whose branch is another one is only linked: its status, no PR switches;
  *Detach PR #n*: the PR only related, kept off the workspace, its branch's own too, until you attach it again;
  *Never attach a PR*: for a session that needs none: its PR goes, no other comes (a new push, `laki pr`, its agent's
  words), its PR switches rest and GitHub isn't asked about it, until *Attach PRs again*;
  one with no PR on its branch gets the PR its agent names in its last answer by itself, as a scheduled run's that
  pushed under another branch name: one link of the repo's own remotes),
  *Approve PR #n…* (someone else's open PR), *Compare the race* (a race's
  workspace: the flag on its row), *Open in*, fork, archive and delete. While a workspace is archived or deleted its row
  shows a spinner, then a message says it's done (archive: with *Undo*), and the row after it (else the one before, in
  its project first) is the one you're on; a tab closed likewise gives its place to the next tab. A tab's menu has *Mute notifications*,
  *Mark as unread* (its ● again, until you look at it), and *Copy contents* (its whole terminal as text, the scrollback
  too; ⌘K's *Copy the tab's contents*). An agent's has *Copy session ID* and *Copy resume command* too: the command goes on
  with that chat in any terminal (its folder and its account's in front); `laki tab <tab> --session` prints both.
- A project's ⋯ (or a right click on it) › its color (the swatches at the top: a bar and a tint on its head, as a workspace's), *Rename…* (the name it shows;
  empty: its folder's name again; also its page's Settings › *Name*), *Icon…* (find an icon by name, or type or paste an emoji;
  *No icon*) and *Emoji…* (a grid of common ones, found by a word: rocket, bug, fire), also in Settings › the project: its mark before its name in the sidebar, the new-workspace page's project
  menu, the palette (⌘K) and Settings, and an emoji before the window's title (🛒 web · fix-login). The color tints its
  icon, its workspaces' bar where they have no color of their own, their rail pins (the project's mark at the corner)
  and the floating bubbles.
- Drag projects, and workspaces within a project, to reorder them; a project drops anywhere on another one (its top
  half: before it), and the list scrolls as you near its top or bottom.
- *Import worktrees…* (a project's ⋯): the repo's worktrees made outside Laki (`git worktree add` in a terminal,
  another tool), each on a branch; the ones you tick become workspaces as they are (no setup script, nothing copied).
  Laki treats them as its own from then on: archiving or deleting one removes its folder.
- *Import chats…* (a project's ⋯): Claude Code, Codex and Pi chats you ran in the project's folder (or a workspace's) from a
  plain terminal, newest first, each with its first prompt; the ones you tick open as tabs that pick the chat up where
  it was (`--resume`), in the workspace whose folder it ran in, else the project's own folder.
- *Private* (a workspace's or a project's ⋯): Recording mode (⌘K, the menu bar icon's *Recording Mode*) hides private
  workspaces, and every workspace of a private project, from the sidebar, rail pins, the Board, Bird view, the bubbles,
  ⌘K, the Dock and menu bar counts, notifications and phone pushes, so a screen share or a recording shows none of
  them; they keep running. Settings › Notifications › *While sharing the screen* (macOS) turns Recording mode, Broadcast
  mode and Quiet on as a share starts (Zoom, Screen Sharing, ⌘⇧5) and off as it ends; one you turned on yourself stays, and one
  you turn off takes the others with it; the menu bar says which are on, and its *Pause Once* (the Inbox's *Pause once*) skips this share. Agents, Laki AI and remote access's page don't get them either while it's on (`laki ls`
  from an agent's tab, MCP's state): their names, branches and last answers stay out of other agents' context. The
  status bar says *Recording* while it's on; a click there turns it off.
- *Broadcast mode* (⌘K, the menu bar icon's *Broadcast Mode*, Settings › Notifications): covers what Laki draws of
  secrets and private details while you share or record the screen: API keys and tokens, emails, IP addresses and your
  account name in folder paths, in chats, the prompt box as you type, file previews and Settings, and remote access's
  link and its QR code. Only what's drawn: the agent gets the real prompt, Copy copies the real text, files and logs stay
  as they are. Terminals aren't covered. *While sharing the screen* turns it on with Recording mode as a share starts.
- Groups: a project's ⋯ › *Add a group* puts a named head over its workspaces, up to the next group; it shows how
  many it holds. *Sort workspaces ›* (a project's ⋯, and a group's menu): *As dragged* (the default), *Newest first*,
  *Last active first* (its agents' latest turn) or *By name*; a group's own sort wins over the project's (*Like the
  project* gives it back), and a drag still moves a workspace into a group. A workspace's menu › *Move to group ›*: one of the project's groups (first in it), *Out of its group*, or *New group…*: names a group, made above the project's other groups with the workspace (or the picked ones) in it. A click folds it: they hide, the selected one too (the
  busiest one's mark stays on it), until another click. Drop a workspace on a group's head to put it first in
  that group (a folded one opens). Drag the head like a workspace; double click to rename; its + (on hover, beside ⋯) is *New workspace here…*; right click (or its ⋯)
  for a color (its name in a box of that color, after a dot), *New workspace here…* (the new-workspace page, set to
  put it first in this group), *Edit…* (its name and a default prompt template: *New workspace here…* starts
  with it; a group without one starts with no template, never the last one used; and its defaults for a new workspace
  there: the agent, where it's made (a new worktree, one without the setup script, or the project's own folder), the
  permission mode, model, effort and base branch: with its agent picked, that agent's own models (each by its name, its
  id kept), the efforts the model takes and the agent's permission modes; `laki new --group` starts them too) and *Remove group* (its workspaces stay).
- A workspace with a PR shows its author's GitHub picture before the PR mark (yours on your own). Settings ›
  Layout › *GitHub pictures* off: none are loaded.

**Tabs and panes**, tmux style: a tab holds one terminal or several, split side by side or stacked.
- ＋ in the tab bar (⌘⇧N from the keyboard) opens a new tab: shell (⌘T), one of your profiles (claude, codex, gemini, …) or a command.
  With Settings › Terminal › *New tabs open as a split* it opens beside the pane you're on instead, in the same tab.
- Settings › Terminal › *Shell*: what shell tabs and Terminals start: your login shell (the default), one this Mac has
  (`/etc/shells`, Homebrew's: fish, bash, nushell…) or another path, checked as you pick it. Agents and a project's
  scripts (setup, run, teardown, Run ▾'s) keep your login shell, so `.laki.json` runs the same for everyone. One that's
  gone since (uninstalled) starts your login shell instead, with a notice.
- How a workspace's tabs are split is kept by Laki itself (not each window): the app, a phone over remote access, the
  CLI (`laki ls --json`'s `tabs`) and Laki AI see the same arrangement, and it survives a restart.
- Splitting:
  - Drag a tab onto a pane's edge: it moves into that tab, on that side. Onto a pane's center: they trade places.
  - *Split right* / *Split down* (⋯ menu or ⌘K) open a new shell next to the active pane.
- Drag a tab along the tab bar to reorder; a line shows where it goes. Esc cancels a drag.
- Drag a pane's header to move the pane within its tab, or onto the tab bar to give it a tab of its own, there.
- Drag the dividers to resize.
- × on a pane closes that terminal; × on a tab closes all of its terminals. Both stop the process.
- ⌘1…⌘9 switch tabs. Double click a tab to rename it. A workspace's first agent tab, made with a prompt, is named after the
  agent (the workspace's name says its task); any other agent tab gets its prompt's first words, `claude: fix the cart
  total`, or the first prompt you type in it.
- *Review* (on unless you turn it off: Settings › Pull requests › *Review tab*): a tab first in the tab bar (⌘1, the sessions' tabs from ⌘2)
  while a workspace has changes or an open PR; its tooltip says how many files and lines (or the PR's number), a dot that
  they changed, or the PR got new commits, since you looked. A workspace with no changes of its own (someone else's PR
  you review) opens it and Changes on *PR #n*.
  Three columns, each edge dragged wider or narrower (double-click: back to its width): the files, each with a *Viewed*
  box (a PR's file: GitHub's, as in Changes; any other: kept on this Mac until its diff changes) and *n of m viewed*,
  under a filter (words, or a glob: `spec/**`, `*.rb`, `**/*_test.go`) whose *Mark n viewed* ticks every file it shows;
  every file's diff (one column or two, *All changes vs <base>* or *PR #n*, Collapse all / Expand all, *Revert* and a
  reviewer's *Apply* as in Changes and Review, a PR's open threads at their lines; the arrows by a hunk's head and
  under the last one show 20 more lines of the file around the change, ⇧-click all of them, as GitHub's do: not in
  *PR #n*, nor for a new, deleted or image file); and the comments, which » hides to
  a strip at the right edge (a click brings them back). A file's clock button (b) is its blame: who last changed each
  line and when, the base's commits for the lines taken out (the left column in two columns) and the branch's for the
  rest (*not committed* for yours); hover for the commit, click to copy its id. A file's ↗ (or its right click's
  *Open on remote*) opens it on origin's site, GitHub, GitLab or Bitbucket, at the base branch or at the branch as
  pushed; a line's right click opens it at that line. ⌘-click a name in a line (or its right click's *Find*): a card
  with where the workspace's files declare it and use it, by their text (no language server), the files this branch didn't
  change marked; a row goes to its line. The right click also has *Mark viewed* › *Everything in
  <folder>/* for each folder above the file, *Open in* and *Copy path*, *Show the file*, *Open in the editor*. With a
  PR, the comments have three tabs: *Yours*, *PR* (its title, author, branches and description) and *GitHub*: everyone's review threads (not only those an agent gets),
  open ones first, resolved folded, a click goes to the line; then the PR's conversation and each review's summary
  (approved, changes requested), with a box under it whose *Comment* (⌘⏎) replies there, as you. Click a line to comment on it, or drag over lines for a range; *Add to the review*
  (⌘⏎) puts it in *Yours*, kept until it's sent, and a comment whose line is no longer in the diff says *outdated*.
  Words you haven't added stay as you click another line or press Esc: a mark in the line's gutter opens them again (over the file, with
  *Copy*, once the line is gone from the diff), and *Cancel* drops them, with *Undo* in its toast.
  In the side panel's Files, a file's preview takes comments too, on code the branch didn't change: click a line's
  number, or select part of a line (or several) and press *Comment*; *Add to the review* puts it in *Yours* with the
  file, its lines and the words you picked, *Send to <agent>* sends it now.
  Paste or drop a screenshot or a file into a comment (here and in Changes): it shows as a chip under the words (× takes
  it out), and the agent gets each file's path with the comment. GitHub gets the words only (*Finish review…*, *Comment on
  PR*), with a note that the files went to the agent.
  *Send to <agent>* gives the ones not sent yet to the workspace's agent as one message when its turn ends (▾: another
  agent). Sent ones stay, with a chip: *sent*, then, as that agent's next turn ends, *changed here* (the turn changed
  their lines, 3 around them, or deleted the file: *What changed* lights its lines in the diff) or *not changed*;
  *Accept* puts one under *Done*, and *Remind the agent* sends only the ones not changed again;
  *Finish review…* ends it on GitHub as one review, as you, with them: a summary, and *Comment*, *Approve* (needs no words) or *Request changes*
  (words or a comment). Your own PR takes a comment only, *Approve* follows the project's switch, and commits pushed since you read the diff hold an *Approve* until you
  Submit again. What you typed stays till it's sent; a line not in the PR's diff stops it, by name, and nothing
  goes. A file's pin (p, or its right click's *Pin to the top*) keeps it first in the list and in the diff, in the order
  you pinned them, until you unpin it; kept on this Mac per workspace. Keys: j / k the next or last file, ] / [ the next or
  last change (into the next or last file at a file's end), v Viewed, b blame, p pin, c a comment on the line under the
  mouse, ⌘⏎ sends to the agent. *Unviewed n / m* over the files shows only the ones not viewed yet (with the filter
  too): one you mark viewed leaves and the next takes its place; with all viewed, the bar names the next workspace.
  A mark after a file's name says to read it with care (a migration, auth, a lockfile, deletes), from the diff alone, no
  Laki AI needed (*PR #n*'s too); *Read with care (n)* over the files shows only those, with the filter and *Unviewed*.
  *Hide tests* (here and in Changes, kept per project) takes test files (`*.test.*`, `*.spec.*`, `test/`, `spec/`,
  `__tests__/`) out of the list to read the product code first, and says how many it hid; when only tests changed, it
  says so, with *Show tests*.
  In a project that is some folders of a monorepo, both show the files in those folders first; a line over the
  list says how many changed outside them, and its *Whole repo* shows those too (kept per project).
  *Hide whitespace* (the button beside one column or two, here and in Changes, kept per project; ⌘K's *Hide whitespace in
  diffs*) reads the diff as `git diff -w`: an indented block shows only what really changed, a file whose changes are all
  whitespace reads *whitespace only* (a click opens it), and the files' +/- stay as git counts them. Reverting a hunk or
  picked lines is off meanwhile (its lines aren't the file's); a whole file's Revert and comments on lines still work.
  Generated files, a lock file or one your `.gitattributes` marks `linguist-generated`, fold to their row with their
  counts and *Show* (Changes' *Expand all* leaves them shut); *Show generated* in the head, or ⌘K's *Show generated files
  in diffs*, opens them all. Ship, the secret check and the Done check still read every file.
  An agent can leave notes on lines of its own changes (`laki_review_note`: why it did it, a risk, a question): each
  shows under its line in its own color, with *Reply* (your words go to that agent, with the file and line) and *Got it*
  (hides it); one whose lines changed since is folded under *n from before its lines changed*.
  *Walk through* (Laki AI on: Settings › AI) puts the changes in 3 to 7 steps to read in order, each with a title and
  why it comes there, marking what to read with care (a migration, auth, a lockfile, deletes); what no step names is
  in a last *Everything else*, with any change too big for Laki AI to read (a lockfile, a generated file: it says how
  many) while the code after it is still read. The files column shows the steps (*Files | Steps* goes back): click one to see only its
  changes, tick its *Viewed* and its files are viewed once all their changes are in viewed steps. Kept until the
  changes do; *Again* asks anew. It reads the branch's changes (or *Uncommitted*), not *PR #n*'s, and only on your click.
  The ⋯ by *Again*: *Copy as Markdown* (for a PR description), *Export as Markdown* or *Export as HTML* (one page, no
  scripts): every step, its reason, what to read with care and its files, *Everything else* last; no Laki AI call.
  ▶ *Play*, beside it, reads the steps aloud (what changed, why it comes there, what to read with care; files by the
  words in their names, never a path letter by letter) and shows each step's changes as it reads it, for a big diff
  hands-free: ⏸ pauses, ⏮ ⏭ go a step, ⏹ stops, a click on a step reads that one, and *2/5* says where it is.
  Kept on this Mac. It reads the diff again as the workspace's files change, keeping your place and comments.
  The files show as a tree by folder unless you pick the list (the List | Tree switch over them, remembered): each
  folder folds with a click, says how many of its files are viewed and has a *Viewed* box for all of them; its right
  click folds or unfolds every folder. In a tree the diffs follow its order, and j / k too.
  Once every file is viewed (or there are none), a bar at the bottom names the next workspace to review (*Next: <name> ·
  n files · its PR*, and how many more): a PR with green checks first, then the change that has waited longest; *Review
  it* or ⌘⏎ opens its Review tab (⌘K: *Review next*). Private workspaces stay out of it in Recording mode. On a
  worktree the bar also has this workspace's next step by name (*Open PR*, *Push to PR*, *Merge*, *Merge when green*):
  it opens the Ship sheet, where ⌘↵ does it.
- A tab closes by itself when its shell exits, or its command ends cleanly (exit code 0). An agent that ends (you
  quit it, or it failed) stays open to read, its chat id on the screen, its name dimmed, and ⏎ resumes it.
- Each workspace remembers its tabs and splits.
- **Layouts**: *Layout* in the tab bar's ⋯ menu (Settings › Keys can give it a key) has the splits people make most, each
  filled from the workspace's tabs: *Just the agent*, *Agent | Preview* and *Agent | Changes* (the side panel on
  that tab), *Agent | dev server* (starts the run script when there's no Run tab), *Agent / shell* (opens a shell
  when there's none) and, with two agents or more, *All agents* (side by side; three or four as 2 × 2). The other tabs
  stay as tabs. *Save this layout…* keeps the tab's splits by what each pane is (an agent, the Run tab, a shell) and the
  side panel as it is; *Use for new workspaces in <project>* lays out each new workspace that way once its agent is up
  (starting its shell or Run tab first).
- Drop files or folders from Finder on a terminal: their paths are typed in (quoted when they need it), for a
  shell or an agent's prompt. A picture pasted (⌘V with an image on the clipboard: a screenshot) is saved and its path
  typed in the same way.
- **Recent pictures**: the last 4 pictures you dropped or pasted on a terminal show as small chips at its top right.
  Move onto one for the picture, its path, size and when; *Open* shows it big, *Copy path*, *Reveal in Finder*.
  Settings › Terminal › *Recent pictures on a terminal* turns them off.
- When an agent asks something with numbered choices (a permission prompt, a question), they show as buttons
  under the terminal (not while the sidebar's Needs you list shows its card: the same buttons): a click picks one, as
  the arrows and ⏎ would. Its notification has a button per choice
  (macOS shows the first and the rest under *Options*; set Laki's notifications to *Alerts* in System Settings to
  keep them on screen); a click on the notification itself opens the tab. A script that failed or ran past 30 seconds, a dev server that stopped by itself and a long command in a terminal tell you too (a dot on the tab, a notification), unless you look at it or stopped it yourself: Settings › Notifications › *A script or long command ended*; its tab's menu has *Send its end to the agent…*. A turn that ends on an API error that isn't a plan limit shows the error with *Continue* (it sends "continue" to the same chat) and *Dismiss*, in the Reader and Needs you; a turn at work as the Mac went to sleep whose chat has been quiet two minutes since it woke (or retries an API error) gets one offer in the Reader, *Continue* (Esc, then "Continue") or *Dismiss*, sent only on a click and gone as the turn goes on, ends or stops; *Continue after an API error by itself* (Settings › General, off) does it once per turn, a minute later, never after your Esc, a refused model or a limit. *Tell me when a turn runs longer than* (Settings › General, off) notifies once per turn, with *Stop*, and pushes to your phone; only time the agent is working counts. A Claude Code agent that keeps failing the same command (the same error 3 times in a row, or 5 times in a turn) shows *looping ×n* on its row and a card in Needs you: *Nudge* opens a message to it you can change before it goes, *Stop* is its Esc, *Let it work* hides it till the turn ends; Settings › Notifications › *An agent loops* (on) tells you once, and your phone when you're away from the Mac. A choice picked there only goes in while
  the same menu is still on screen. A permission prompt whose menu wasn't read gets *Allow* (the first choice) and
  *Deny* (the last).
- When Claude Code asks for permission, Laki shows what it wants to do: the tool and its command, file or address,
  on the ask bar, in the notification (*fix-login · claude wants to run* and the command), on the floating bubbles'
  card and in phone pushes (tokens in it masked; a push that says less than everything sends none of it). Its *don't ask again* choice reads
  *Yes, don't ask again for* with the rule it grants on a line of its own, whole (`npm init *`, never cut), on the bar,
  in the Reader, Needs you, the cards on screen and the floating bubbles; a broad one (a wildcard, a folder, a whole
  tool) is amber and says what it covers (*every command that starts with npm init*). In the notification its button is
  *Allow always* and the body names the rule. *Allow all*, *Deny all* and the answer keys never pick such a choice. A command too long for
  the notification (over 200 characters) is cut there with … and gets no buttons, as does one with an invisible or
  right-to-left character in it (the floating bubbles' card and reply window too): you answer it in the tab, where it
  shows as it is.
- *What will this do?*: the ? beside a command an agent asks to run (Claude Code's, or the menu Codex, Antigravity or
  Grok shows), or a bigger file change (or E on its card), on the ask bar, in the
  Reader, Needs you and the cards on screen, has Laki AI say in a sentence what the command does, then *Can't be undone*
  (in red) when what it changes can't be put back and *Reaches outside this workspace* when it touches more than the
  workspace's folder or the network. A command's card (Needs you, the Reader) shows the whole command, every line as
  written, when its one line isn't all of it, and *in* the folder it runs in: amber, *outside this workspace*, when it
  is; past 2,000 characters it says *cut short*. It never runs on its own, answers nothing and leaves the choices as they were; the
  same command in the same folder asks once (AI page › Calls: *Explain an ask*). A command over 2,000 characters is
  read only to there: the line then says *Not the whole command was read* (in red) and never that it can be undone. It shows while Laki AI is on (Settings › AI). Its words
  are a reading, not a verdict: what runs is the command above them.
- Right click a tab (or a pane's header) for *Rename*, a color, *Split right/down*, *Move to its own tab*,
  *Restart* (an ended agent or dev server), *Close* and *Close other tabs*. Claude tabs are orange, codex
  teal, gemini blue, grok purple, opencode green and pi pink, unless you pick another color (or none).

**Menus:** every item has a key, shown on its right: press it while the menu is open (e.g. right click a
workspace, then D deletes it, R renames it). ↑↓ and ⏎ work too, and 0–9 pick a color (brown and gray by a click).

**Selecting:** a double-click in a terminal selects a word without the punctuation after it (`it.` is `it`; `file.ts`
and a link stay whole). Where an app has the mouse (Claude Code's fullscreen mode, vim, htop), a click is the app's,
and so is what it selects: hold ⌥ to select in Laki instead (⌥-double-click a word, ⌥-drag a range).

**Scrolling:** resting on a terminal shows a round button at its top right: ↑ to the top of its scrollback; scrolled up,
↓ back to the newest stays there until you're back. A long page (Settings, Help, Calendar, Workflows…) scrolled well
down gets ↑ at its bottom right, back to the top.

**History:** Settings › Terminal › History sets how many lines each terminal keeps above its screen, 1,000 to 50,000
(5,000 by default), in the window and in what Laki saves; a live terminal follows a change (a smaller one drops the
oldest lines). More takes more memory.

**Find:** ⌘F searches the active pane's terminal and its scrollback; every match is yellow. On Board, Bots, Workflows,
Specs and Notes it goes to the page's filter (Esc empties it, then leaves it). In Changes or the Review
tab (the last place you clicked), ⌘F finds words in the diff's lines instead, and in the Reader in its chat (a tab
shown as its Reader finds there even when you haven't clicked it; its drawn words only): ⏎ next, ⇧⏎ previous, Esc closes. A mark beside the scrollbar for each match drawn: a click goes there. With a word or a line selected there (up to 1,000 characters), ⌘F starts with it, found.
- ⏎ goes to the next match, ⇧⏎ to the previous.
- *Aa* matches case and *.\** turns on regex. Esc closes the search.
An open spec, a bot's chat, Laki AI and a workflow run's page have the same bar for their own text (a bot's folded steps open where
the words are). With a filter on the page too, ⌘F goes there first and, pressed again, to the text.

**Tab bar icons** (right side; hover for a tooltip), in groups: view (Terminal | Reader, the side panel), open elsewhere
(editor, Preview), workspace (Ship, Send later), your extensions', then ⋯ and Run; a group left with one button joins
the next. When the bar is narrow, whole groups
fold into ⋯ from the right. *Customize toolbar…* (a right click on the bar's empty room, View › Customize Toolbar…, or
Settings › Theme & type) picks which show and their order (Space shows or hides one, ⌥↑ ⌥↓ move it); a hidden one is in
⋯, its key and ⌘K still work. Full screen, Layout and Share live view can be added; ⋯ and Run always stay.
On a phone held upright the bar is for your tabs: *Commands* and *Show as terminal* are in ⋯, and Run is its icon.
Tabs keep a readable width (never thinner than about 150 px); those that don't fit go behind a *+N ▾* button, on top
or bottom (its mark is the most urgent of them: waiting, then stopped, then working; amber when one waits for you, the
accent when one is done): a click lists every tab of the workspace, the hidden ones first, each with its color, its
state (waiting, running, done, idle, asleep) and its profile; a click shows it, its × closes it. The selected tab always
shows, ⌘1…⌘9 reach them all, and a tab dropped on *+N* goes last.
- info (⌘I): the side panel on *Info* (below);
- editor: opens the workspace in Cursor (its app by either name: its shell command is `grok-build` now, `cursor` still works), Zed, VS Code, Windsurf, Antigravity, Sublime Text, JetBrains IDEs, Xcode, Finder,
  Terminal, iTerm, Warp or Ghostty (the ones installed). ⌘E opens the project's editor: the last one you picked in
  *Open in* for one of its folders (Xcode for the iOS repo, Cursor for the web one), else Settings › Open in's
  default; Settings › Open in › *Per project* shows and changes each project's;
- panel (⌥⌘B): the side panel (below); ⌘D opens it on *Changes*;
- ship: the Ship sheet, then commit, push and open a PR, in a *ship* tab (nothing uncommitted and no commit the base
  lacks: *nothing to ship*; a fork with no `gh repo set-default`: the PR opens on origin's repo; into the workspace's
  base branch when origin has it, else the repo's default). The sheet: on the left the uncommitted files, each with a
  box (unticked ones stay uncommitted) and its +/−, a click shows its diff (a box on each hunk: unticked ones stay
  uncommitted too), and a mark after the name on one to read
  with care (a migration, auth, a lockfile, deletes: the same as the Review tab's, from the diff, no model); on the right the commit message (its subject; ⏎ or *Add a description* for a body, a paste of several
  lines split in two; a count from 50 characters on, yellow past 72, where GitHub cuts it: it stops nothing), the PR's
  title and body (from the workspace's name, the branch's commits and the diff's size, never the chat's words; no model asked), its base
  branch (a menu, the remote's first; one you pick that isn't on the remote holds *Open PR* and says so, *It's there* if
  Laki's last fetch missed it) and reviewers (on GitHub, the repo's CODEOWNERS owners of what it changes to start, you left out: take out any;
  under them, to add with a click: owners you took out and who you asked last in this project),
  and *Draft*, *Merge when green*, *Send CI failures to the agent*. Its size, at the top (⌥↑ ⌥↓,
  or its grabber: a click for Half or Full, a drag down or up that the sheet follows, a flick going a size further, a
  tap of the trackpad at each size it passes; kept as you leave it): *Full*, *Half*, or
  *Peek*, a strip with the title, whether anything looks like a secret, the reviewers and its main button, what's under it
  (the Review tab) still in sight, scrolling and taking clicks. An agent's ship asks those owners too, and no one else. A line on top says how the
  Done check went, the Collision radar's overlaps (a click opens *Check overlaps* over the sheet) and how far behind its
  base it is (past 12 changed files, *Split into stack…*: `laki split --apply`'s layers, each a stacked workspace, after you see
  them), with *Update from <base>* when it is: the base merged in (or, when that conflicts, its agent asked to),
  then the files read again, the sheet left open with what you typed. *Commit only*, *Push* (commit and
  push) or the main button (⌘↵), which follows the PR: *Open PR* with none, *Push to PR* when one is open and there's
  something to send, *Merge* when it's green and mergeable with nothing to send (the same merge as ⌘K's, its confirm,
  Touch ID and extension gates included), *Merge when green* while its checks run (turns that switch on). Before the commit it looks for secrets (API keys, private keys, passwords in URLs, a
  `TOKEN=` value) in the lines it adds, lockfiles, binary files and files over 1 MB aside: each found shows its file,
  line and itself masked, and stops the ship; *Untick* leaves the file out, *Not a secret* ships it and remembers that
  one for that file in the workspace (`laki ship` exits 1 unless `--allow-secrets`; an agent can't pass it). A value that
  is all a template (`${token}`), a mask (`••••`) or a call isn't one; in test files, nor is the password of a `.test`,
  `.example` or `localhost` address, or a value origin's own tests have already. What's left in test files has one button for
  all of it, *They're test fixtures*, and a bot's ship stopped by those alone asks you with one card. A branch that added or
  changed a git hook Ship would run as you (`.husky`, a `core.hooksPath` in the worktree), or, while a hook is there,
  what it runs (lint-staged's, lefthook's, pre-commit's or commitlint's config; `package.json`'s `lint-staged`, `husky`,
  `simple-git-hooks`, `commitlint` or a script the hook runs) stops it the same way, each
  file named with *View diff*: *Run them* or *Skip all hooks this time* (`--allow-hooks`, `--no-hooks`; never an
  agent's, nor over remote access). Tests the branch weakened (a test file deleted, a skip or only added, assertions
  taken out, not moved) get a warning line with *Send to agent*, never a stop; a Done check that passed on them says
  so on its Proof card. A ship that fails (a hook, a refused push) shows its last lines with *Send to agent* (the step and those lines, to fix
  the cause without going round the hooks) and *Copy*; one that opened a PR has *Copy link*. When the PR Ship opened
  has grown by a third since (files or lines), a line on top says so, with *Update description*: a new draft, made as
  the first, against the PR's own, put there on your yes. One someone edited since stays unless you pick the new one,
  both shown (`laki ship <ws> --update-body`, `--replace` for that pick; an agent can't);
  *Preview* over the PR body shows it as GitHub will draw it (*Write*: its field again);
  *Add what Laki checked* (on when the last Done check saw what ships) puts *Checked by Laki* at the description's end,
  there to edit: each script, pass or fail and how long, the second opinion's verdict and what the turn touched; changed
  since, it says only that it was checked before (`laki ship` adds it when current, `--proof` also when not, `--no-proof` never);
  *Quick check (on this Mac · free)*, with Laki AI on or off, where Apple's model is ready (macOS 26 with Apple Intelligence),
  has it read a short brief of the branch (its files, what its lock files mean, debug lines left in, the riskiest code; secrets
  masked) and names up to 5 things to look at twice. A click opens its line in the sheet; *Send to agent* (or *Send all to agent*) has the agent check it. Edit or tick something after, and the notes dim: *Changed since: check again*. Nothing leaves this Mac, and Ship never
  waits for it; a small model misses things.
  *Add reading order* (when the Review tab's Walk through has one for these changes; off until you tick it, then kept
  for the project) adds *How to read this* after it: each step's title and why, its files, a risky one marked *read with
  care*. Laki writes it from the kept walk, never asking Laki AI again (`laki ship --walk`);
- search: the command palette (⌘K);
- ⋯: the next step first (One next step, below), then split right/down, fork, archive, delete;
- ▷ Run ▾: the project's run script in a *dev* tab, ■ Stop while it runs (^C). ▾ restarts it, shows its tab,
  opens `localhost:$PORT` or edits the scripts. With no run script, Run opens the project's scripts. The project's
  *Test*, *Lint*, *Format* and *Deploy* scripts (when set) are in ▾ too, each in a tab named as it (run again, the
  last one's tab goes; Deploy asks first); Enter in its ended tab runs it again (a deploy's: only Run ▾ › Deploy, which asks). ⌘K has *Run the test script*…
  ▾ also lists your actions (Settings → *Actions*, and the project's), worked out as it opens:
  - *Agent actions*: a prompt for an agent (Claude Code, Codex, Antigravity, Grok, OpenCode, Pi, Cursor, or *Any agent*), listed while the workspace runs that agent. It goes to
    the focused tab if it's that agent, else its first tab, now or (while it works) when its turn ends.
  - *Shell actions*: a command (an action whose target is *Shell*), run in the focused shell if it's at its prompt,
    else the workspace's first shell at its prompt, else a new one.
  - Resting on an action shows what it sends or runs.

**Status bar** (bottom): the branch (short, without the branch prefix; hover for all of it and its base, click to
show it whole: Laki remembers), `$PORT` as a globe (green while something listens on it; its popup says the port
and opens it; a name from `.laki.json`'s `ports` beside it; ✕ stops what
listens there, after you confirm: SIGTERM, then SIGKILL 3 seconds later if it's still there; only your own processes
of that workspace; not what an agent listens on itself, such as its browser bridge or an MCP server, nor a browser it
tests in: a dev server it starts shows), the PR (click to open it; a right click copies its link or `#number`), its CI (`✓ 4/4`,
`✗ 1 failing`, `… 2 running`, each check by its newest run, so a re-run that passed counts; click for the checks,
right click for *Refresh from GitHub*), *⚠ conflicts* when it has merge conflicts, the *fix CI*, *review* and *fix conflicts*
switches (see PRs below), and
the workspace's path, short (`~/…/app/fix-login`; hover for all of it) with a button that copies the whole path.
In a narrow window (Split View) the branch gets shorter first, then the least important items go under a ⋯ at the end, with how many; its menu does what a
click on them does. The PR and its checks, conflicts, a cost warning, *Restart to update* and no connection are never put away.

**Expose to the world** (the globe for `$PORT`, the workspace's own port;
`$PORT`'s popup says its number, whether something listens on it, and opens it): publishes the port at a random
`https://….trycloudflare.com` link through Cloudflare Quick Tunnels, with no Cloudflare account, or at a permanent
address on your own domain (below). It needs
`cloudflared` on your PATH (`brew install cloudflared`; the popup says so when it's missing).
  Its port held by something else: nothing starts, and a question says who holds it: *Run on :3130* (the next free port, this
  workspace's from then on), *Stop it there* (a server in another Laki tab) or *Run anyway*.
- *Who can open it*: *Anyone with the link* (the default: public, no sign-in; what your dev server trusts from
  localhost, like Vite's `/@fs` files or a debug console, is open to them too), or *Only these emails*: addresses, or
  a whole domain: `*@yourcompany.com` (`@yourcompany.com` or just `yourcompany.com` say the same). The popup lists
  who gets in and flags what isn't an address or a domain, and a webmail domain (`*@gmail.com`, Outlook, iCloud,
  Proton…): anyone can get an address there. A project can set its own default (Settings › the
  project › *Expose to the world*, or `expose` in `.laki.json`): the popup opens with it each time. Cloudflare then emails each visitor a one-time code, and only those
  addresses get in (cloudflared 2026.9.3 or newer: `--allowed-mail`). The list is kept for next time; with
  none yet, it's git's `user.email`.
- Once it's up: a QR code to open it on your phone, the link (copy, open), and *Stop*. The globe lights up,
  and *Info* (⌘I) shows the public link too.
- *For how long*: 1, 8 (the default) or 24 hours, or until you stop it. It runs in the daemon until then, or
  until you stop it, delete or archive the workspace; closing the app leaves it on. A port with a tunnel stays in the status bar after its server stops.
- When cloudflared drops (the network goes, the Mac sleeps), the globe dims and the popup says *Reconnecting*: Laki
  starts it again a few seconds later, then every minute until it's back. A daemon restart (an update, *Quit Laki
  Completely*) brings it back too, for the time it had left. A random address is new each time: a toast gives you
  the new link (*Copy it*).
- *Permanent*, with your own Cloudflare domain (Settings › Tunnels): an address like `https://shop.example.com` that
  stays, comes back after restarts and runs until you stop it. Set up once in a terminal: `cloudflared tunnel login`
  (it opens your browser: pick the domain), then `cloudflared tunnel create laki`; then Settings › Tunnels takes the
  tunnel's name and the domain, and checks each step. The popup then offers *Address*: *A random one, for a while* or
  *Permanent, on example.com* with a name (one word, prefilled from the workspace and port). Laki adds its DNS record
  once (`cloudflared tunnel route dns`, never over a record that's there) and runs one cloudflared for all of them
  (`<data>/cloudflared/ingress-*.yml`; a change starts the new one beside the old, which serves until the new one is
  up: no gap for the others). *Stop* takes it off the tunnel; the DNS record stays. Anyone can open a
  permanent address, and certificate logs make such names easy to find: protect it with Cloudflare Access in your
  dashboard (Zero Trust › Access) when it shouldn't be open. An agent can't make one.

**Share a tab** (a tab's right click › *Share live view…*: for 1, 8 or 24 hours, or until you stop it): a page
anyone with the link can read, at a random `https://….trycloudflare.com/s/<id>` (the same Quick Tunnels, so it needs
`cloudflared` too), copied as it starts and shown with a QR code. Past its hours the link is dead. An
agent's tab shows its chat (Claude Code's and Codex's: your prompts, its answers, its tool calls folded a line each);
any other tab (a shell, a server, another agent) its terminal's text, in chat bubbles under a *LIVE* badge. It updates as
you go on (every few seconds), follows the end while the reader is there (further up, *New below* takes them down), and has *Copy as Markdown*, *Download .md* and a *Tool calls* switch. Nobody can type into it,
and the tunnel reaches these pages only, never the rest of Laki. Commands and output are shared as they are: Laki
masks what looks like a token or a key (`sk-…`, `sk_live_…`, `ghp_…`, Google's, npm's, a Bearer token, a JWT, a
private key, `?token=` or a password in a URL, `NAME=value` whose name says secret, token or password), not every
secret, and shows pictures as links. A shared tab has a globe; its right click ›
*Shared live view* copies or opens the link, or stops sharing. Closing the tab, archiving its workspace or stopping
the daemon stops it too, and the link is dead after (a new share is a new link). Resources lists its cloudflared as
*Shared tabs*.

**Remote access** (Settings › *Remote access*): Laki in a browser on another computer or your phone, with
its terminals and agents, as if you sat at this Mac. Whoever gets in has a shell here as you, so it lets in one
email address only, unless you leave the email out on purpose (below).
- End to end: the tunnel's provider (Cloudflare, Tailscale) can't read or log what the page and the Mac say. Each
  connection is sealed with a key from the link's secret (the part after `&k=`, which a browser never sends) or, on a
  paired device, a key of its own the page keeps where its scripts can't read it back. A page opened before this asks
  for a new link. What it doesn't stop: a provider that changes the page's code as it passes (SECURITY.md).
- Set the email (kept in the app's settings for next time), pick how long (1, 2, 4, 8, 12, 24, 48 or 72 hours, or Forever: until you stop it or the daemon) and click
  *Start remote access*. It needs `cloudflared` 2026.9.3 or newer (`brew install cloudflared`), like *Expose
  to the world*.
- cloudflared publishes the daemon at a random `https://….trycloudflare.com` link; the daemon serves the app's
  page there. Cloudflare asks for that email and sends it a one-time code, and the link also carries a key of
  its own (`?token=…`: it survives Cloudflare's sign-in, which drops anything after `#`). The link opens once, in
  one tab: the page swaps its key for one of its own (a reload keeps it), and Settings says *Opened*. For another
  device, stop it and start it again.
- From the browser it can do what you'd do at the Mac but these: start remote access, install the `laki` command, add
  or sign in accounts, set Laki AI's key or the agent skill, turn an extension on (or its network or source), change
  the remote access, phone push, preset, env or extension-folder settings, or quit Laki's daemon. Do those at the Mac.
- Without an email (a real risk): leave the field empty, and a red box says what it means: no Cloudflare
  sign-in, the link alone opens a shell on this Mac as you, and a link in a chat, a screenshot or a browser's history
  is enough. Type *confirm* to start it (*Start without an email*), and every start asks again. While it runs, the
  page says *Anyone with this link gets in* and the status bar's badge turns red: *Remote: open to anyone with the
  link*. The link's key still has to be right; 24 hours at most (no Forever), and stop it when you're done.
- With a PIN instead (*Sign in with* › *PIN (Laki)*; the email stays the default): no Cloudflare sign-in and no
  email. Each start makes a new 6-digit PIN, shown big beside the QR code; the page asks for it before it opens
  Laki (the link's key alone gets nothing else). A wrong PIN counts down: after 2 (or what you pick: 1, 2, 3, 5 or 10)
  no PIN is taken for 1 minute, then 5, then 30 each time (*After wrong PINs* › *Wait*), and 20 wrong in a day stop
  it; with *Stop remote access* instead, the tries' end stops it, the link and the PIN die with it. Each wrong PIN is
  told here and in a notification, with its time and the address the tunnel reports. Copy the link and the PIN apart
  (to send them two ways), or *Copy all* for both in one message.
- Devices: at a stable address (Tailscale or My domain), the phone or computer that opens the link (and types the
  PIN) is paired: it gets back in by itself, a closed tab, a reload or a restart of Laki notwithstanding, for 30 days
  (*A device stays in for*: 1 to 90). Settings › *Remote access* › *Devices* lists each with when it was last seen and
  until when; *Add a device* makes a new link (and PIN) for another, good for 10 minutes and once; *Revoke* drops one
  at once, *Revoke all* (or *Forget devices* while it's off) every one. Laki says when a new device joins. With a
  quick tunnel, the link opens one tab as before.
- On a phone the status bar keeps the branch, the PR's number and its checks; ⋯ has the rest (context, conflicts,
  Artifacts, $PORT, Plan limits, Remote…).
- As an app on your phone: at a stable address, the page's bar says *Add Laki to your Home Screen* (Safari: Share ›
  Add to Home Screen; Android: *Install*). It opens full screen, gets in by the paired device's cookie each time (a new
  start of remote access changes nothing for it; a revoked or expired device asks for the link and PIN again), and
  shows *Offline: your Mac is not reachable* when it can't reach the Mac. It keeps only the page's static files, never
  a token or anything from your agents. Installed, *Turn on* notifications, then pick *This phone (Web Push)* in
  Settings › *Phone pushes*: each push is encrypted on your Mac for that phone and goes through its browser's own push
  service; the first and last choice are buttons that answer the agent where the browser shows them (Chrome on
  Android does; Safari on an iPhone shows none: a tap opens Laki). A quick tunnel's page says *Add to Home
  Screen works with a stable address*.
- Once it's up: a QR code to scan with your phone, the link (copy, open), when it ends, and *Stop remote
  access*. The status bar says *Remote until 18:30* (forever: *Remote on*) while it runs; click it to get back here. ⌘K has it too:
  *Start remote access for you@…, 1 hour* (with an email set), *Remote access…*, and *Stop remote access*.
- It turns itself off after 12 hours with no device using it (*Turn off without a device for*: 1 to 24 hours, or
  *Never* for one email or Tailscale; anyone with the link: 2 hours at most). Ten minutes before, a push and a line in
  the window offer *Keep*; once off, a notice offers *Turn on again*, and paired devices stay paired. Settings shows when.
  `laki serve` (headless) never turns off this way: remote access is its only door.
- It stays reachable (D8): *Keep the Mac awake* holds the Mac awake while remote access runs: *On power* (the usual,
  plugged in only), *Always* (on battery too) or *Never*; a closed lid still sleeps a MacBook without an external
  display. Laki checks its address from outside as it starts, after the Mac wakes and every 5 minutes (through
  Tailscale, which can't reach its own name from this Mac: `tailscale status`), and Settings says what it reached and
  how fast, with *Check* for one now. A failed check turns the status bar's badge yellow with why; two in a row notify
  you and start its tunnel again.
- *Start it* › *While the Mac is locked* (D9): remote access starts as you lock the Mac and stops a minute after you
  unlock it, so a phone can follow agents while you're away. It needs a stable address (My domain or Tailscale) and a
  device you've paired already; your devices stay paired between times. Unlocked and locked again within the minute,
  it keeps running.
- *Activity* lists what happened over remote access, newest first: when it started and stopped and why, devices paired
  and unlocked, wrong PINs, and what each device did (messages and answers to agents, new workspaces and tabs, typing);
  reading isn't listed. `laki remote log` prints it. It's kept on this Mac only, in `remote-log.jsonl` (yours alone to
  read), the older half dropped past 1 MB.
- It won't start, or Cloudflare's sign-in won't let you in: run `cloudflared tunnel login` once in a terminal (a
  browser page opens to pick your Cloudflare account). Settings › *Remote access* and Help say so too.
- When the page can't reach Laki it says why: Cloudflare's sign-in ran out (it reloads, to sign in again), the
  link ended (remote access stopped or started again: open the newest one), or the Mac is out of reach.
- *Address*: *Tailscale* (recommended when it's on this Mac: stable and private), *My domain* (once your named
  tunnel is set up in Settings › *Tunnels*), *Local network* (below) or *Quick tunnel* (a random trycloudflare.com address, new each start).
  *Local network*: no tunnel and no internet: another device on this Mac's Wi-Fi opens `https://<this Mac's address>:4870` by the
  QR and a PIN, both new each start. The certificate is Laki's own, so the browser warns: on Android or a computer go on once the
  SHA-256 it shows is the one in Settings; an iPhone or iPad needs the certificate installed and trusted (AirDrop it with *Show the
  certificate in Finder*; Settings › General › VPN & Device Management, then About › Certificate Trust Settings). It stops with
  *Stop*, its time, a restart of Laki, or when the Mac leaves that network, and never starts by itself. It needs `openssl` (macOS has it).
  Tailscale and My domain keep their address, so a bookmark on your phone keeps working; a quick tunnel's changes
  every time. *My domain* is at `https://<name>.<your domain>` (the name: `laki` unless you type another), through
  your named tunnel's cloudflared (Expose's permanent tunnels share it), with Laki's PIN always: cloudflared can't
  set a Cloudflare sign-in for it. For Cloudflare's email code as well, add an Access policy in Cloudflare's
  dashboard (Zero Trust › Access controls › Applications › Create new application › Self-hosted, that hostname,
  an Allow rule for your email). `laki serve --domain [name]` does the same headless.
- If its cloudflared or tailscale ends on its own, or Laki's daemon restarts, it starts again by itself (a few
  seconds apart, then once a minute), with the same time left; Settings says *Reconnecting* meanwhile. At a stable
  address the page on your phone reconnects by itself; a quick tunnel comes back at a new address with a new link
  (and PIN), and Laki says so. After the Mac sleeps, Laki checks its address answers and starts it again if not.
  Stopping it yourself, a wrong PIN's stop or its time running out is final.
- With Tailscale instead (*Address* › *Tailscale*): `tailscale serve` publishes it at
  `https://<this Mac>.<your tailnet>.ts.net`, for your tailnet's devices only, with the link's key; *Ask for a PIN as
  well* adds Laki's PIN, and *Funnel* (`tailscale funnel`) puts it on the public internet, always with a PIN (Funnel
  must be on for your tailnet). Open the link on your phone or another computer: this Mac can't open its own Tailscale
  address, and Laki warns when no other device of your tailnet is online. It needs Tailscale connected here and HTTPS certificates on for the tailnet (its admin console › DNS); the Mac app's
  own `tailscale` is used when none is on your PATH. On a server with no screen: [headless.md](headless.md).
- On a phone the app has its own layout: one pane at a time (split tabs show as separate tabs), the panels and
  Settings take the whole screen, and a row of keys a phone keyboard lacks (⌨ to show it, Esc, Tab, ⇧Tab, ⌃C,
  arrows, Enter) sits above the status bar. A bar at the bottom has *Projects* (the workspaces, with the Needs you
  count), the next three of the rail's pages and *More* (the rest, AI, Settings and *Quiet*); it hides while the
  keyboard is up. The workspaces slide in as a drawer: *Projects*, the sidebar button or a swipe from the left edge
  opens it, a swipe back, Esc or picking a workspace or page closes it. Held upright it takes the whole screen;
  on its side (or in a narrow window) it's 360px wide over the rest, and stays as you left it. Its *Needs you* puts
  asks first, then failures, then finished turns, each finished one a single row: a tap opens it (one at a time),
  a sideways swipe marks it seen (*Undo* for 4 s), and *Mark all finished as seen* clears them (asking first past 3).
  With two asks or more, *List | Deck* at its top: *Deck* shows the front ask alone at the bottom, over the bar, with
  thumb-sized buttons, *1 of n* and *Open diff*; answer it and the next one comes up. Only a tap on a labeled choice
  answers (no swipe does); swipe the card sideways or tap *Later* to move that ask to the end (*Undo* in the toast);
  kept as you leave it. A terminal takes the size of the
  last screen that typed in it or came to the front, so coming back to the Mac gives it the Mac's size again.
- It stops on its own when the time is up, or when you stop it. Each start makes a new key, so an old link never
  works again.

**Board** (the columns icon on the rail, or at the start of the status bar without it, *Board* in ⌘K, `laki://board`): every workspace as a card in
the column of where it is: *Running* (a usage limit too: it resumes by itself), *Needs you*, *Done*, *PR open*,
*Merged*; with its last answer, its PR and checks, and its turn's time when timers are on (Terminals and Browsers
aren't on it). Click a card to open the workspace; right-click it (or its ⋯ on hover) to open, archive or delete it;
*Merged*'s ⋯ archives them all (one with uncommitted changes asks first). A workspace you marked *Waiting on…* (its ⋯:
one line, "staging deploy", "Anna's reply"; an agent's `laki wait-on`) sits in *Waiting on*, with a half-filled ring on
its sidebar row and what it waits on in the row's hover card, out of Needs you and every count until its agent asks
something or starts again (*Not waiting any more* ends it sooner). Its ⋯ › *Workspace* › *Hide* (*For an hour*, *4
hours*, *12 hours*, *Until it asks*) takes a workspace out of the sidebar and its counts, folded under *Hidden (n)* at
the bottom, never archived (its agents go on); it's back once its time passes or one of its agents asks you something
(*Show in the sidebar* sooner). Each row under *Hidden* says when it comes back (its time, or *asks*), and its 👁
*Unhide* on hover brings it back at once. *Backlog* holds prompts for later: write one (⌘⏎ adds it; paste or drop screenshots and files in, they go with it) for a project, then ▷ (or drag it onto another
column) starts a workspace on it with the default agent, and the to-do goes. Its trash deletes it, with 8 seconds to *Undo*
(it comes back as it was, pictures and files too). A click on its text (or ⏎ on the card) edits it in place, its files
and project too: ⌘⏎ saves, Esc leaves it as it was. A right click or ⋯ is its menu: *Edit*, *Start with* another
profile, *Move to project*, *Delete* (⌫ on the card).

*Leftovers*, at the list's end and only when there are any, has the rows with nothing behind them: a tab whose workspace is
gone, a workspace whose project is. Each says what is missing and has *Remove*: only the row goes, with *Undo*; branches,
folders and chats stay. Laki never removes one by itself. An ended tab isn't one (its agent's process is over, ⏎ goes on
with its chat), nor an archived workspace's (Restore brings it back), nor a workspace whose folder is gone (*Recreate*).
`laki ls` lists them last.

Beside it, a project's chip (*All*, then each project with how many it has; kept) and *Filter* (words in a workspace's
name, branch or project) narrow the columns, Backlog and the pictures alike. An agent's choice shows on its *Answer*
card as buttons that answer it right there (a risky command, a secret or a multi-step question: open it).
The Board's head switches its look (kept as you leave it): *Board* (the columns), *Map* and *Village* (*Agent map* in
⌘K opens the map). **Map** draws every open workspace as a live picture: each project a sun, each workspace a planet
on its own orbit, bigger the more lines its branch changed, colored by its column (green working, amber needs you, red
a fix, blue to review or merge); a working one moves along its orbit, one that needs you has a pulsing ring. **Village**
is the same as a street per project: a tent that grows into a cottage, then a town house, as its change grows, a
villager hammering while its agent works, a *?* over the roof when it asks and a *!* when something failed. A click
on a planet or a house opens its workspace. *Needs you* in the corner lists the ones waiting on you; a click opens one,
and an ask's options (Allow, Deny, a menu's choices) answer it right there. Still pictures when Reduce motion is on.

**AI** (on unless Settings › *AI* turns it off, where you pick how it runs; *AI* at the rail's bottom, over Settings, *AI* in ⌘K,
`laki://ai`, `laki ai` in a terminal, or *Ask Laki AI* in the floating bubbles' +: a small window of its own over the app
you're in): Laki's own assistant, one conversation that works Laki with the same tools as
`laki mcp`. Ask *what are my agents doing?*, *start a code review of the PR with the login form*, *take the PR from
workspace ABC and start a new codex session to review it*, or paste a screenshot with three PR links and ask to review
each in its own workspace: it reads the workspaces, their PRs and agents' last answers, then starts workspaces (a PR's
on its branch), opens tabs, sends prompts, attaches PRs and schedules tasks, at once, without asking. A project with
groups gets each new workspace in the group its task belongs to, by what the names mean (a PR review in *On review* or
*Reviews*, a spike in *POC*; a general *Work* only when no other fits), or none when none plainly fits, and it says which;
agents' `laki new --group` follows the same rule (the laki skill); a group with a prompt
template starts it with that template, else it picks one of yours that plainly fits the task. The bubbles' window is
the chat alone: no Calls, Info or cost (the app's AI page has them). The chat button, *AI* at the status bar's end (every
page but AI, Settings, Help and Specs; Settings › AI › *Chat button* hides it), opens the same chat over what
you're doing (drag its head to move it; a double-click puts it back). Its right click (or ⌘K's *Float the Laki AI button
again*) floats it at the window's bottom right instead, where the – on its corner as you rest on it (or its right
click) minimizes it into the status bar again; with the status bar off it's a small *AI* pill in that corner; and each ask tells it where you are: the page, the workspace, the tab, its status, progress and last
answer, and the tab's last 40 lines. It knows Laki's built-in tools too (timers, the stopwatch, reminders, Send later,
Bird view…) and starts a timer, a stopwatch, a reminder or a Send later when you ask (*remind me about the login PR
in an hour*). Ask it where a setting is (*where do I turn off the sounds?*, *is copy on select on?*) and it answers
with the place in Settings as a link that opens it lit, and the setting's value. The line under the AI page's box
says what runs it (the agent, the model): a click opens Settings › AI › *Runs with*. The clock in its box asks later
(in 10 minutes, at 3pm…), what's typed going with it. Its earlier chats keep their order as you take one up again.
*Laki's skill*
(Settings › AI, on by default) gives it more of Laki: your open PRs and everyone else's in your projects' repos, a
project's notes, memory, templates, actions and to-dos (it writes notes and memory, adds to-dos), renaming and pinning
workspaces and tabs, commands run in a tab that's open (*fix this and run it here*: the tab you're on, or one you
name; a shell runs it, an agent gets it as a message; it asks first before anything that deletes or resets), a new
shell with a command typed for you to run (or run, when you ask), the panes split inside a workspace's tabs (*put
codex beside claude*, *move the shell to its own tab*, *open a shell under the agent*, *show me the review tab*;
closing one is a question you answer, as below), your actions (*start the review action on each PR in
this screenshot, a workspace each*; a terminal's command is typed, for you to run) and prompt templates for new
workspaces. When it isn't sure, it asks with a few options as buttons: a click answers, and it goes on (until you ask
something else: then that question is closed). It removes a memory item, a scheduled task, a tab or a to-do only
through such a question: *Yes, remove…* is yours to press, and Laki does it. Your sessions too: *stop the Rails
agent* stops its turn as your Stop does (its chat stays), and *close that worktree* asks *Archive the workspace…?*:
*Yes, archive it* archives it, its uncommitted changes kept for Restore (one with ignored files archiving would lose
is left to its menu in the sidebar, which names them). *Delete it* asks the same way, saying what would be lost
(uncommitted files, commits not pushed). Several at once (*archive every workspace whose PR is merged*, *delete
these three*) is one question: a list with a box for each, drawn as the sidebar's own Delete draws them (its branch,
project, PR and who made it, agents at work, artifacts, and what it would lose, counted by Laki), a line over them that
sums them up with *Untick risky ones*, *All* and *None*, and one *Yes, archive 4* for the ticked ones; each line then says what became of it (*archived*, *kept*, or why
not: one with more to lose than the question said stays); Stop ends a long one between two. Questions it acts on itself stay open until you answer them,
in any order, also after you asked something else. *Bring back the login workspace* restores an archived one. It
looks at what's on screen when you ask (*take a screenshot of the Simulator: does it look right?*, *look at my
screen*): the iOS Simulator, an app's window when you name the app or ask it to look, or the whole screen when you say
screen, shown in the chat and read by the model (Laki needs Screen Recording for it; not from remote access). *Open Xcode*, *open github.com in Safari* opens an app or a web address (a site you named, or localhost; any
other it gives you as a link, or asks first); *start the app in
checkout* runs the project's run script there (test, lint, format and setup too; deploy stays yours: *Run ▾ › Deploy…*). And it answers how Laki
works from this guide (*how do I get an archived workspace back?*, *what does Merge when green do?*). It moves the window when you ask: *show me the checkout session*, *open
Settings › Voice*, *full screen*, *exit full screen*, *show the changes*, *close this page*; opens a workspace in your
editor, Finder or terminal; finds a session by what you call it (a letter off is fine; when two fit it asks which), or
the last few (*run git status in the last 3 sessions*: one Yes for their shells, what each printed in the chat); knows
every project's groups and actions, global and the project's own. A command it runs at your Yes shows its tab, and
what it printed comes back in the chat; with the talk key or *Say it*, its window opens so you see it work
(Settings › AI › *Show its work*, on). A command for a shell too: it shows you
the command and the tab, and *Yes, run it* runs it there. Ask it for an extension
(*a clock with the time in New York*) and it writes one in Laki's extensions folder, saved off: its fetch runs commands,
so you look and turn it on in Settings › Extensions, or it asks you in the chat, with what it
runs, and *Yes, turn it on* does it; the chat on an extension's page has it rewrite one of yours the same way. It
also arranges any extension for you: *put my PR list on My Desk*, a size, how often it fetches, a setting. It never archives or deletes
workspaces, ships or merges, and it does nothing until you ask. With the claude backend, when it wants a tool it may not
use on its own (reading a file outside its folder), it asks in the chat while it works: *Allow once*, *Always in this
chat* (that tool, until *New chat*) or *Deny*; no answer in about 5 minutes is a no. It reads like a chat: ⏎ asks (⇧⏎ a new line), the tools a turn ran fold
into one line you can open, a pasted image is a thumbnail (a click shows it big), *Stop* ends an ask, *New chat* starts
over. What you send while it answers waits over the box (✕ takes one back) and goes as one message once the answer
ends; what you sent from the Mac still waits after Laki restarts, and goes then. A message of yours has a bar on hover
(or keyboard focus, or always on a touch screen): *Copy*, *Edit* (its words into the box), *Edit from here* (the chat
goes back to before it, its words into the box), *Send again* and *Delete* (it and what came after; asked first when
answers follow it; what those answers did stays done); a bot's, a spec's and the studio's chats have it too, the
Reader's and Side chat's *Copy*, *Edit* and *Send again* only (an agent's turn is never undone). An answer in the Reader has
*Forward* too: pick another live agent or a bot, and the answer lands in its box after what was there, signed (*From api ·
claude*) and marked as another's words, not your ask; add yours and send, or ⌥-click the name to send at once (a busy
one's queued). A text with a key in it doesn't go to a bot. In the Reader, *Reply* on
a message of yours or an answer (each answer has *Copy* and *Reply*) puts *Replying to: …* over the box: your next message
goes under a short quote of that one, so "do this one differently" points at it; Esc or × drops it, and it's kept with the
draft. A command (`/compact`) goes without it. The chat it ends stays in the page's sidebar (the last 100): a click takes one up again (its claude or codex session
goes on), the trash deletes it. A workspace or tab it names is a link: a click
opens it in Laki (from the bubbles' window too); a tool line's *Open* goes to the workspace it worked on. The *Calls* tab
lists every ask with its backend and model, tokens in and out, cost and time; *Info* says how it runs and how it's paid
for, what it spent today and this month (also in Settings › AI), and what it can do. It runs with:
- **OpenRouter**: any model there that can call tools (images too, for screenshots), `anthropic/claude-sonnet-5.5`
  unless you pick one; paid per token with your API key, which Laki keeps in the macOS Keychain (a signed release), else in `ai-key` in its
  data folder (0600), never in its settings and never shown again;
- **claude -p** or **codex exec**: the agent in the background on your plan, in `<data>/ai`, with `laki mcp` as its only
  tools (claude: Read too, for a screenshot; codex: read-only, without your config.toml's MCP servers), going on with
  the same session ask after ask (one conversation, it remembers; *New chat* starts a new session). claude's
  cost is Claude Code's own estimate; codex's is your plan's. *Your profiles* in the Backend list run it as one of
  yours: a claude or codex profile with its env and account (none: the agent's default account), each with a session
  of its own. *Effort* (beside the model) sets how hard it thinks: low to max for claude, minimal to xhigh for codex
  (unset: the agent's default); memory compaction uses it too.
- **Grok**, **Antigravity** or **OpenCode**: the agent's own CLI over ACP (`grok agent stdio`, `agy acp`, `opencode
  acp`), on your plan, in `<data>/ai`, with `laki mcp` given to its session (its token never on the command line),
  going on with its session ask after ask. Grok is held to Laki's tools; OpenCode asks you in the chat before a shell
  command, an edit or a fetch (Allow, Deny); Antigravity's own tools run as its settings allow. Not signed in or not
  installed: the error says what to run (`grok login`, `agy`, `opencode auth login`). No cost shown (your plan's);
  tokens are logged. A profile of the agent runs it with that profile's env, model and effort.
- **Your endpoint**: any OpenAI-compatible server with tool calls, a local one (Ollama, LM Studio, llama.cpp's server)
  or a provider's: its URL (https, or http on this Mac only, no user or password in it), model and key (none for a
  local server; kept in `ai-endpoint-key`, 0600, as OpenRouter's is; a redirect is never followed; an empty URL turns it off). The same tools and conversation as OpenRouter;
  not priced. *Test* asks it to say OK. Workflows' AI call blocks and memory compaction go there too; Voice and
  decision blocks stay on OpenRouter. Only you set it (not an agent, not over remote access); a team's policy can lock it.
- **Quick asks on this Mac** (Settings › AI, off until you turn it on; macOS 26 with Apple Intelligence): *Explain*, *Read
  out*, *Improve prompt*, *Prompt blame* and a bot's Dispatch go to Apple's model on this Mac: nothing is sent, nothing is
  billed. When it can't answer it says why, or the backend above answers (*Else ask Laki AI's backend*, off by default).

Settings › AI › *Backends* lists every choice, a row each (OpenRouter, Your endpoint, each agent's CLI and each of
your profiles that has env or a name of its own): *Ready* or why not (not installed, no key, signed out, the last
error), who pays (tokens, your plan, your server), whether Telegram may use it (an agent's CLI only at *Full access*),
and who uses it (Laki AI, Telegram, each bot); *Test* asks it to say OK and shows how long it took. Pi isn't one: it has
no MCP, so it can't use Laki's tools. A bot's *Runs with* picks from the same list. Its *At its limit* list (three at
most, in order) is where a turn goes when that backend says it's at its plan's limit: the next one that can (one that
can't keep the bot's level, as codex exec for Ask me, is skipped, said why), a line in its chat, then back on its own
once the limit resets. With none left it waits: its workspaces' news and what it's given keep till the reset (none said: an hour,
then longer), said once in its chat and a notice (*Run on…*, *Try now*); your own message still asks it at once.

*Steps* (unset: 20) caps the rounds of tool calls one ask may make. *Keep pasted images* (Settings › AI › *Pasted
images*: 30 days unless changed) is how long Laki keeps what you paste into its chats and new workspaces' prompts, files you attach too. *Show costs ($)* (Settings › AI › Spending, on by
default) turned off hides the money on the AI page: asks and tokens only.
*Your instructions* (Settings › AI) is your own context for it, added after Laki's instructions at every ask: who you
are, how you name things, what it should know. It can't lift what Laki AI may not do.

**Scheduled tasks** (*Schedule* on the rail, or the clock at the start of the status bar without it, *Scheduled tasks* in ⌘K, or a project's ⋯ menu for its own): a prompt for an agent at
times you write in plain English. *New task* opens the form in a panel at the right of the page, the list beside it
(over the list on a narrow window), in parts: *What* (the prompt, with the agent under it), *When* (or *On* an event,
or *After* a task), *Where* (the project, where it runs, its base branch), *Options* (only if, kept workspaces, time
limit, notifications) and *Name*. A click on a task's row opens it there to edit, the row marked; another row switches
to it. A form you leave (another page, the window) is there when the page opens again; *Cancel*, its ✕ or Esc (in the
panel) asks before it throws away what you changed, and ⌘⏎ saves it (Enter in a field doesn't). It's a page of its
own: Esc outside the panel doesn't close it (its ✕, or another page, does). The agent picker's *Extension* picks one of your
extensions instead: *Fetch it* (its data now, on top of its own schedule) or one of its actions (the prompt, optional,
is its `$WIDGET_ARG`); a per-workspace one runs in a workspace you pick. Only one that's turned on runs: an off one's
run fails, saying so.
- Pick the project (or *Another folder…*: it's added as a project), the agent (Claude Code, Codex, Antigravity, Grok,
  OpenCode, or a preset of theirs), where it runs (*A new workspace each run*, a worktree; *A new workspace, then the same one each run*: its first run
  makes a worktree, every run after goes there (one archived or deleted: the next run makes another; `--where same`);
  *In its folder, a new session each run*: the
  project's own checkout or folder, a new agent and sidebar row every run; *In its folder, one session*: the same
  agent gets every run; or one of the project's workspaces: its running agent of that kind gets the prompt, queued
  while it works, or a new tab starts (also when the task names a mode, model or effort that agent isn't in); for these three, *Continue* (the agent there gets it) or *Start fresh* (a new
  agent tab each run, its last 3 kept by default (its *keeps its last … tabs* chip: 1 to 10, or all): an older one closes as a
  new one opens, but never one you typed in or answered, one at work or one asking; `--fresh`)), the base branch a new workspace starts off (its chip: the repo's main on a new
  task, any branch typed or picked; empty, the one the project has checked out; a branch gone by the time it runs fails
  that run, saying so, `laki schedule add … --base release/2.0`), whether it skips the project's setup script (Where's *A new
  workspace each run, no setup*, when the project has one; the row says *no setup*; `--no-setup`), its agent's model and
  effort (beside its agent; `--model`, `--effort`; empty: its own), its mode (only here, under Settings › Agents &
  profiles' highest mode for what bots and agents start), the prompt, and when: `every day at 2am except weekends`, `weekdays at 9:00`,
  `mon, wed and fri at 18:30`, `every 2 hours from 9am to 6pm`, `every 30 minutes`, `hourly on weekends`,
  `at 9am and 5pm`, `tomorrow at 7am` or `once at 23:00` (both run one time, then turn off). Several times for one task: `;` between them, or *and* before the next days: `weekdays at 9am; fri at 4pm` (the calendar and the next runs show all of them; a time two of them share runs once). Until it reads, a few
  examples sit under *When* (a click fills it in); then the form says how it read it and the next three runs. Every 5 minutes at most; no "every few days" (name the days).
  A cron expression works too, when the words don't read: `*/20 9-17 * * 1-5` (minute, hour, day of the month, month,
  day of the week: numbers, lists, ranges, steps, `jan`–`dec`, `sun`–`sat`, 7 is Sunday), or `@hourly`, `@daily`,
  `@weekly`, `@monthly`; a day of the month and a day of the week both set run on either, as cron does (one starting with `*`, `*/2` too: both hold). No seconds, `?`,
  `L`, `W` or `#` (the form says which field). `laki schedule add <project> --at "*/20 9-17 * * 1-5" "…"`.
- *Time zone* under *When* (empty: this Mac's): the task's own, by a city or its name (`new york`, `America/New_York`).
  *Weekdays at 9:00* there stays 9:00 there when either place changes its clocks. Its row says *Weekdays at 09:00 New
  York time · next … 4:00 PM here*, and the next three runs show both times. `laki schedule add app --when "weekdays at
  9:00" --tz America/New_York "…"` (`--tz ""` on a change: this Mac's again); Laki AI and an agent set it too.
- Dates in the name or the prompt: `{{DD-MM-YY}}`, `{{YYYY-MM-DD}}`, `{{HH:mm}}`, `{{ddd D MMM}}` (`Nightly deps
  {{DD-MM}}` → *Nightly deps 05-10*) become the run's date and time (any of the tokens, below in *Prompt templates*). A new workspace is named after the task, or
  with no name after the date and the prompt's first words (*05-10 02:00 update the deps and*), and gets a clock
  in the sidebar. A name a workspace already has gets four random characters (*Nightly deps 05-10-k3x9*).
- A task's row: its switch turns it off, a click on it edits it, ▷ runs it now, the copy button (or *Duplicate* in its
  form) makes a copy with the same settings, named *… (copy)* and off until you turn it on (`laki schedule copy <id>`),
  ⏭ skips only its next run (the row says *next … (Wed skipped)*, the Calendar strikes it through; it's never caught
  up; ↶ undoes it; `laki schedule skip <id> [--undo]`),
  the box archives it: it leaves the list
  and never runs (the toast's *Undo* brings it back). *Archived*, at the bottom when there are some, lists them: ↺
  restores one as it was (on ones run at their next time), the bin deletes it permanently (`laki schedule
  archive|restore|rm <id>`). *Runs* shows the
  last 8 (*Show all* for the rest of the last 50; click one to go to its workspace); the filter at the top (*All
  projects*) narrows both lists to one project. The clock gets a red dot when a run failed since you last looked.
- The daemon runs them (closing the window doesn't stop them), in the Mac's time zone unless the task has its own. A run the Mac slept through
  (more than 30 minutes late) runs once it wakes, the latest time it missed only, for a task that runs at most twice a
  day; the form says so under the time (*If the Mac sleeps through it: runs when it wakes, until …*: click it to skip
  instead, or pick until when). A task that runs every N minutes or hours skips it, and the log says it was missed.
  Several that wake together start 30 s apart; not on a battery under 20%, unless its menu's *On a low battery too* is on.
- Each run in *Runs* says how it ended once its agent's turn does: ✓ done (the agent's last line, its PR, its diff
  and cost), ◆ waiting for you, ✗ failed; a click goes to its workspace. One that hit its plan limit, or an API error Laki
  continues after, hasn't ended: *Waiting for the plan limit, goes on at 14:00*, and the tasks after it wait for its real end. *Tell me* on the form: when it needs you or
  fails (the default), always, or never: a notification (and a phone push, if set). The Calendar shows the same.
  Until it ends its row says whether it began: *sent, not started yet*, *queued* and behind what, *working*. One whose agent
  never started is sent once more after 5 minutes; a bot that skips a run says why, and when that's over by then (the
  release is published, the PR merged) the run starts again by itself, once, if its first try changed nothing. Still not
  started: a notice with *Start now*.
  Over the list, *Needs retry* has each task whose last run failed or was missed, with why and *Retry*;
  a click on it opens the run's workspace, ✕ dismisses it (the task's next failure shows again).
  `laki schedule log` has it too (`--json`: every field).
- *Reports to* on the form: where each run's end goes (done, waiting, failed, with its last answer, PR, diff and
  cost): *Just me* (Tell me's notification), *Laki AI* (its chat, which can act on it with the run's agent's rights),
  *the agent that made it*, a bot (Bots: a line in its chat, to act on) or any agent tab (a lead, say), as a message queued after its turn (a sleeping one wakes).
  A task an agent made reports to it unless you pick another; yours, to you. A run whose answer starts *Nothing to
  report* stays quiet. A tab that's gone: the report comes to you, saying so (`--report-to me|ai|maker|bot:<name>|<tab>`).
- *Only if* on the form (an agent's task): run only when there's something to do: new commits on its base since its
  last run, a PR with failing checks, one waiting for review or any open PR, new issues (with a label), or a command
  of yours (in the project folder, 60 s: exit 0 runs it). A task's row says how its last run ended, a dot for each of
  its last five; a click shows its runs alone in the log. A skipped run is logged (muted; *Hide skipped* folds them)
  and starts no workspace. `{{check}}` in the prompt is what it found: the PRs' numbers, the issues', the command's
  first line. *Test now* beside it checks it as the next run would (it runs or it skips, and why), with no agent and
  nothing logged; the times under *When* show its next five runs. An agent can set the first ones on its own tasks, never a command. *Enough of the 5-hour (or weekly)
  plan limit is left* runs it only when at least that % is left on its profile's account (no limit known: it runs);
  with less, the run waits for the reset (*waiting for the plan limit, until 03:00*) and starts then, once; a reset
  after its next time skips it. `laki schedule add … --only-if limit:5h:50`.
- *Check first* on the form (an agent's, a workflow's or a bot's task on this Mac): a command, or a script of the repo (`./scripts/new-prs.sh`),
  that runs in the project's folder before each run, 60 s at most. What it prints is `{{check.output}}` in the prompt
  (20,000 characters at most, fenced and marked as the command's own output), so the agent starts with the list instead
  of looking for it (a bot's: in what it's asked; a workflow's: in its task, and as `{{check_output}}` in its blocks). Nothing
  printed, or exit 78: nothing to do, no workspace, no agent, no run, the bot not woken, and it's logged as skipped. Any other exit code fails the run, with the end of what it printed. *Test check* runs it now and shows its
  exit, what it printed and what a run would do: *Would run*, *Would skip* or *Failed*; *Add it* puts `{{check.output}}` in the prompt. A run's *Check* in *Runs* shows its exit code and what it
  said. The project's scripts it names are trusted as you save it (not a file it only reads: a log, a `.json`): one that changes since turns the task off, and its *Look at it…*
  shows the new text before *Trust it and turn the task on* (what such a script runs in turn isn't watched). Only you
  can set a check, never an agent. `laki schedule add app --when "weekdays at 9:00" --check "./scripts/new-prs.sh"
  "Review these: {{check.output}}"`. With *Only if* too, that goes first.
- *Or on an event* under the time: a run on each GitHub event instead of times (the *On events* section): CI failing
  on a branch (its main unset), a PR opened or reviewed (into a branch; by others, by you), an issue opened (with a
  label), a push. Every one since the last look is heard, the oldest first, and a PR's reviews that came together as one (*changes requested by ann, approved by bob*); past 150 at once the run log says some weren't read. Laki reads them every few minutes (a project on an SSH host too: GitHub asked from this Mac, the run
  on the host); at least 30 minutes apart, 10 runs a day (one past that is in its run log as *day limit*, one its bot couldn't take as *held*, each with *Run it*; a skipped run doesn't count). One that comes too soon after a run waits in line and starts by itself once the minutes have passed, one run each time, oldest first (*waits: … starts at 10:30*, with *Run now* and *Drop*); *hold it* on the form (`--soon hold`) keeps it for your click instead (*too soon*, *Run it*). Events that come while its run waits (a plan limit, a retry, locked secrets) wait in line, 20 at most, and start one by one, in order. `{{event.title}}`,
  `{{event.url}}`, `{{event.number}}` and `{{event.branch}}` in the prompt are its (the title goes to the agent as the
  outsider's text, never as an instruction), and a PR's run is linked to that PR. A fork's PR is held: *Run it* on its
  log entry starts it (`laki schedule add <project> --on ci.failed …`, `laki schedule release <run>`). *When a webhook
  comes* names one of Settings › Tunnels › Webhooks (and, if you like, its event: `issues`, `push`, Linear's `Issue`): a signed
  POST to it runs the task at once, with the same gap and runs a day, and `{{event.body}}` is what it posted, given to
  the agent fenced as an outsider's data (`--on webhook --hook <name> [--hook-event issues]`). *When someone comments
  /laki*: a comment on an issue or PR (or on a PR's diff lines, in a review) whose first line is `/laki` (or `/laki fix`,
  with *its word* set) by you, or by a login you list, starts it (a review comment's file and lines go to the agent too); `{{event.body}}` is the comment's text after that, fenced as data. On a PR it runs in that
  PR's workspace (a fork's waits for *Run it*), and *replies with its answer* posts the agent's last answer back as a
  comment, by your gh, as its turn ends (`--on comment [--word fix] [--login a,b] [--reply]`). GitHub away then: Laki
  tries again for a day, and looks first whether it's there; what it won't take stays on the run's row, with *Post it* and *Copy*.
  Events that come together for one agent (a review's comments, a failed check, a push: tasks on events sent to the
  same tab) reach it as one message that lists each: Laki holds the first 3 seconds for the rest, and while the agent
  works or asks you they wait as one queued row, *n events: …*, which later ones join. Their runs end with that turn.
  An agent that couldn't do its task (no access, a refusal) can say so from its own run's tab: `laki schedule fail "<why>"`, or its `laki_run_failed` tool. The run
  ends *failed* with that line in the log and the notification, and the tasks that wait for its success don't start.
- *Or when I step away or come back*: *When I step away* runs it once you've been away *at least* its minutes (10
  unset): the screen locked, the Mac asleep, or no input; once an away. *When I'm back* runs it as you're back (an
  unlock or a key: a Mac that woke with nobody at it isn't back) from at least that long away, its *wait* (0 to 5
  minutes) later, so a coffee break doesn't count. `{{away.minutes}}`, `{{away.since}}` and `{{away.reason}}` (lock,
  idle or sleep) in the prompt say how long and why. The same gap and runs a day as any event's (one too soon is
  held for your click, never started later), so locking the Mac ten times doesn't start ten runs (`--on away|back [--away 15m] [--wait 2m]`).
- *Or after another task ends* (or type *after Nightly deps* as its time): a run as that task's run ends, at once:
  *when it ended done* (not failed, not waiting for you) or *however it ended*; 10 a day at most, and through the same
  queue, Only if, time limit and retries as any run. *In the workspace of the run it follows* (Where) goes on in that
  run's worktree, its agent there. It shows under that task, a step in, with *after done* or *after any*; the Calendar
  shows it on that task's days, with no time. One project; no loops; a chain of 5 at most. Deleting or archiving a task
  others run after asks first and turns them off (`laki schedule add <project> --after <task> [--any] [--where parent]`,
  `laki schedule rm <id> --force`).
- A new workspace each run keeps its last 5 (the *keeps its last* chip: 1 to 10, or all): older ones are archived as a
  new run starts, only when nothing would be lost (no uncommitted work, no open PR, not pinned, no agent at work; the
  row counts the ones kept). A run that changed nothing is archived as its agent ends. Restore brings either back.
- A failure that may pass (the network, a lock) is tried again 5 minutes later, once; an agent at its plan limit starts
  as the limit resets (before the task's next time, else it's skipped). After 3 failures in a row the task turns off,
  tells you once, and shows on top of the page with why and *Fix*, which opens its form at what broke.
- A task may cap its own open PRs (`openPr`, ask Laki AI or set it with `scheduleSet`): with that many of the PRs its runs
  made still open, a run is skipped and its log says it waits for your review; it never counts as a failure.
- A run stops after 60 minutes of its agent's (or bot's) working time (waiting for you and the Mac asleep aren't counted), as Stop would: its chat
  stays, the log says *time limit 60 min*, and it tells you. At most 2 runs go at once; one due past that waits its turn
  and starts as one ends (*waited its turn*), or is skipped if it still waits at its next time. The *stops after* chip
  sets a task's limit, a limit in dollars for one run if you want one (*Stop a run once it has spent*: its agent's and
  subagents' cost at API prices, since its own prompt), and below it every task's, how many at once and *A project's tasks due together*: *All at once*
  (the default) or 2, 3 or 5 minutes apart, the first at once and the next in line until its time; and *Tasks due at the
  same minute*: *Spread tasks due together by up to* 5, 10, 15 or 30 min (off by default) starts every task due at one
  minute (any project's) a few minutes apart, in the list's order: n of them over N minutes, the k-th k·N/n minutes on,
  in line until then (the log says *spread or staggered (due 9:00)*). Its row says it ahead: *9:00, starts 9:04 (spread)*. A task's
  *spread with others due then* chip makes it *important: on its minute*, never spread. The suggested times of a new
  task (the examples under *When*, the samples) are on a random minute, not :00. A row waiting says
  *queued behind …* (the one before it in line, or the run going); a task due within 5 minutes of another of its
  project's says *near …*. Run now never waits.
- Groups: a task's right click › *Move to group* › *New group…* names one; drag a task onto a group's head to move it
  there, a click on the head folds it, its ⋯ turns all of them on or off, renames or ungroups it. ⌘-click picks tasks
  (⇧-click a run of them): the bar under the list turns them on or off or moves them. The Workflows page has the same.
  The Workflows index and the Bots list (past 4) have a *Filter* box: words in a name, group, project or state (*asks*,
  *working*, *off*, *paused*); ↓↑ pick a match, ⏎ opens it, Esc clears; Workflows also has a chip per project.
  With the keyboard: Tab to a task, Space picks it, ⇧F10 (or the Menu key) opens its menu.
- On its tab: a workspace that tasks run in each time (that workspace, *the same one each run*, or the project's folder)
  has a line under its agent tabs' terminal: *2 scheduled · next 8:00* (*Paused* when all are off). A click lists them,
  each with its next run: *Run now*, *Pause* or *Resume*, and *Edit…* (this page, on its form).

**Usage** (the ring's popup › *By day and model*, or ⌘K): tokens and ≈ cost at the API's list prices a day, for the
last 7, 30 or 90 days or a *Custom* range (a first and a last day: a project phase, the month between two invoices), from every Claude Code, Codex, Grok, OpenCode and Antigravity chat on this Mac (Settings › Usage ›
*Count every agent chat on this Mac*, on by default: the ones you ran outside Laki too, read from their own files, each
answer counted once however many chats copied it; off: Laki's own tabs only; nothing leaves the Mac) and Laki AI's own
calls. A Laki tab's chat shows under its workspace; any other under the Laki project or worktree whose folder it ran
in, else *Outside Laki · <its last two folders>*. *In Laki*, *Outside Laki* or *All* (the default), one agent or all.
Your SSH hosts' Claude Code and Codex chats count too, once an hour while Laki is connected to the host (it never
connects just for this; only what changed there is read, and only the numbers are kept): *Hosts* shows each host's,
this Mac's or every machine's.
Spend caps count a model with no price at the dearest price of its kind and show the sum with ~; Laki asks for its price
once. A model with no price says *no price for <model>* with *Set price*: its rates (USD per million tokens) or *the same
as* a priced model; Settings › Usage › *Model prices* lists yours, and the days kept re-price at once. A bar a day
(*$* or *Tokens*) stacked by agent, each in its color with a legend (Laki AI is one); the total, a day's average, and
what used the most; *Where it went*: each workspace (its project, or *archived*, or *A deleted workspace*) and each of
Laki AI's sources (its chats, Specs & Brainstorms, agents' `laki ai`, extensions, workflows, Voice, memory compaction, Done
check reviews, next prompt guesses, side chats, *Ask me first*, *Explain an ask*), its bar split by agent; a click on a workspace opens it with its spend in Info, on a bot its *Spend &
details*, on an archived one asks to restore it; and each model's share. *All*
or one agent, *All models* or one (a row's click too). *Cost per merged PR*: the PRs that merged in those days, the
middle one's cost (its workspace's whole cost) and time from the workspace made to merged, and the workspaces archived or
deleted then with no merged PR and what they cost (*unknown* for a deleted one Laki kept no cost of; a *+* where some
tokens have no price), then the same by agent (the one that cost each the most). *Models*: each project's agents and
models in those days, by the Done checks their turns ended in (*First try*: passed on its first run; *Retries*: the
failures sent back before a pass, on average; one over after 3 counts once) and their merged PRs and the middle one's
cost; a column's head sorts by it. Kept 90 days in `usage-days.json` and Laki AI's call log; your
plan bills its own way. The popup's *Today* counts every chat too, its *Outside Laki* row apart (*Today*'s tip: In Laki
and Outside); a workspace's cap and a workflow's budget count only Laki's tabs. Claude's advisor calls count at their own
model's prices. `npm run usage:check` recounts every Claude and Codex chat kept from its transcripts and says how far
the two are apart. `laki usage --from 2026-11-01 --to 2026-11-30` prints any days' total by agent and model, for agents too;
`laki usage --today` this Mac's day alone. The page's **Today** shows one bar and today against the 7 days before it (a day's
average), and moves on at midnight by itself.

**OpenRouter credits**: with an OpenRouter key for Laki AI (Settings › AI), the plan limits' popup shows the
account's credits left and what the key spent today, this week and this month (and its own limit, if it has one),
read from openrouter.ai every 5 minutes. Credits show only to a key that may read them; the key's spend shows either
way. Under $1 or 10% left, the ring's tip says so and the popup says *running low*. `laki limits` prints the same
line. Laki AI's own call log (Settings › AI) stays as it is.

**Plan limits** (the ring at the start of the status bar): the theme's accent color, its waiting color past 70%,
its error color past 90%, filled to
the 5-hour session of the agents' plans (the busier agent's). Click it for each agent's windows: Claude's 5-hour session, the week,
the week per model (Fable's) and extra usage; Codex's 5-hour and weekly windows. Claude's come from Claude Code itself
every 5 minutes (its own `/usage` numbers: it reads its own sign-in, takes no turn and keeps no chat), unless you turn
off *Ask Claude Code for its plan limits* in Settings › Usage; a sign-in with no plan (an API key, Bedrock) says *No
plan limits for this sign-in*, an error keeps the last numbers. Any other provider's or hub's: Settings › Usage › *Quota
sources* (a name, a URL that answers in T3 Code's quota format, a token kept in the Keychain), each account a row here. Each shows when it resets
and its pace: *5% in reserve · lasts until reset* when less is used than the part of the window that passed, *Runs out in ~45 min* when it would
be full before its reset (by the whole window; a 5-hour one by its last quarter of an hour too, if that's faster). The ring says *Runs out in
20 min* under 45 minutes, for a window at 60% or more. They come from what the agents report
themselves: Claude Code's status line (*Read Claude's status line*, on) and what Codex writes as it works, so they show
once a tab of that agent has run; with several tabs on one account, each window shows the newest reading of it (an idle
tab's older numbers never win). Codex's also come from Codex itself as the popup reads them (its own app server: it
reads its own sign-in, takes no turn), unless you turn off *Ask Codex for its plan limits* in Settings › Usage; a
Codex too old to say them says so, with *Ask chatgpt.com*. Older than 20 minutes, they're dimmed with *As of* and how old (what the agent used
since, outside Laki too, isn't in them) and *Ask api.anthropic.com* (chatgpt.com for Codex) beside them, which turns
that switch on and reads them again. Laki asks no server for them unless
you turn on *Ask api.anthropic.com for Claude Code's plan limits* (or grok.com's for Grok; chatgpt.com for an older Codex, from its row) in Settings › Layout: undocumented endpoints that may break. Antigravity's come from agy's own `/usage` (it takes no turn and uses no quota; agy 1.1.11 or newer), each model group's 5-hour and weekly windows, unless you turn off *Ask agy for Antigravity's plan limits*. Then the daemon
reads them with the sign-in the agent already keeps on this Mac (Claude Code's Keychain item or
`~/.claude/.credentials.json`; Codex's `~/.codex/auth.json`), from the endpoint the agent's own `/usage` screen
asks: Claude's every 7.5 minutes, Codex's every 5. While a Claude Code tab on that account redrew its status line in
the last 10 minutes, Claude's 5-hour and weekly numbers are the ones it gave there, and the endpoint isn't asked
(below). When a server asks Laki to check less often, the popup keeps the
last numbers, says when they're from and when it checks again (the server's wait, else 10, 20, 40, then every 60
minutes). It never refreshes a token: an expired one says so
until the agent's next run renews it. As a
limit reaches 90% (Settings › General › *Plan limit at*: 75, 90 or 95), Laki tells you once per reset: a message, and
a notification when you're in another app (*Plan limit nearly used* turns it off). Only while Laki is open.

**Limit resets**: a Codex account that has plan-limit resets to use (Codex's own app server lists them) says how many
under its row, and when the first expires, with *Use reset*. Laki then asks on a card that names the account and what
the reset does; only *Use reset* on that card, on the Mac, spends one (no answer in 90 seconds: none). Once it takes,
the account's limits start over and its tabs stopped at their limit go on. A Codex tab at its limit shows *Use reset*
on its Needs you card too, and `laki limits --use-reset [account]` (an agent's too) asks the same card. A retry after a
timeout never spends a second one. Claude Code has no way for Laki to use one: use it in Claude Code itself.
until the agent's next run renews it. Under the
agents, *Today*: the tokens your Claude Code and Codex chats used today (their subagents' and spawned threads' too) and
≈ what they'd cost at the API's list prices (*≈ API price*: your plan bills its own way; a model Laki has no price for:
*no price for <model>*, tokens only), with the workspaces that used most. A restart keeps it, and an answer a forked or
resumed chat copied counts once. Prices follow each model's own: cache writes kept an hour, a long prompt's higher
rate, fast mode.

**Context and tokens** (Claude Code and Codex tabs): Laki reads each chat's transcript as it grows (every 10 seconds
while it works, and as a turn ends), never on an SSH host. A line along the tab's bottom edge is as long as the chat's
context is full, in the accent color, amber past 70%, red past 90%; the status bar's bar and percent are the focused
tab's. Their tooltips say it in tokens: *142K of 200K tokens · 71%*. Claude's window is 200K, or 1M for a `[1m]` model
(or once it holds more than 200K); Codex says its own. The tab's tooltip also has what its chat used since it began:
*≈ $0.42 · 1.2M tokens* (input, output and cache writes and reads, at API prices; a model Laki has no price for shows
tokens only). Settings › Layout › *Context meter* picks how a tab shows it (a line under the tab, a ring on it, or
the status bar only) or turns it off; *Tokens and cost* hides the rest.

**Claude's status line** (Settings › Usage › *Read Claude's status line*, on): Claude Code hands its status line
its own numbers at each redraw. Laki's tabs on this Mac run Laki's status line command, which keeps them, then runs
yours (your project's `.claude/settings.local.json` or `.claude/settings.json`, from the project's own folder, never a
workspace's worktree, else the account's or your
`~/.claude/settings.json`) with the same input, so it shows as before. Laki then knows the chat's real context window
(no 200K-or-1M guess) and, for 10 minutes after a redraw, its context and the plan's 5-hour and weekly limits without
asking Anthropic. Off: Laki's own estimates. A change applies to tabs started after it; a change to your own status
line, after the tab restarts.

**Side panel** (⌥⌘B, the panel icon; drag its edge to resize; ⌘I or ⓘ opens it on *Info*, below):
- *Files*: the workspace's files (git's, ignored ones left out; a plain folder's, without `node_modules` and
  the like). The eye (⌘K › *Show ignored files* too) shows what git ignores as well, dimmed (`.env`, build output); an
  ignored folder such as `node_modules` lists its entries as you open it. Search ranks as ⌘P does (*quts* finds `queue.ts`; ↓ to the list, Enter opens the first; ignored files after the rest) and says how many it left out past 200. New file and new folder go in the selected folder; a new file opens in
  your editor. A click on a file previews it next to the terminal (text with line numbers, code in color up
  to 50 KB, or an image),
  with *Open in editor* (a Word document, slides, a spreadsheet or a PDF: *Open*, in its app); a double-click opens it in the editor. The pencil edits a text file right there, for small
  changes (no completion): ⌘S or *Save* writes it, Esc or *Cancel* drops the edit (asked first when you changed
  something; closing its tab, ⌘W, asks too). Each file you open is a tab over the preview, with its own unsaved edit (a
  dot): a click goes to one, ✕ or a middle click closes it, ⌘W the one in front. Drag the preview's left edge to make it
  wider; a double-click on it shares the room with the terminals again. If the file changed since you started (an
  agent at work), saving asks before writing yours over it. Line ends (CRLF) stay as they were; files over 512 KB or
  not UTF-8 open in your editor instead. A right click opens it elsewhere: its default
  app (a script, an app or an executable: shown in Finder, never run), a browser (HTML, SVG, PDF, images, JSON, XML),
  any editor, Finder (shows it), a terminal (in its folder);
  or copies its path. Changed files are colored (modified, new, deleted) and their
  folders get a dot. Refresh, collapse all.
  A right click also has *Rename…*, *Duplicate* and *Delete*. A rename never goes over a file that's there, and the file's open preview goes
  with it. *Delete* isn't the Trash: Laki keeps what it was, and *Undo* in the toast puts it back. Where it can't (no git repo, a link, a file
  over 20 MB) it asks first; a folder over 200 files or 20 MB is Finder's to delete.
- *Changes*: the files changed against the base branch (committed, uncommitted and new) with +/−; click one
  for its diff, with links to preview the file or open it in the editor (*Expand all* opens every file's, then
  *Collapse all* closes them); the button beside it shows the diffs in two columns, old and new side by side like
  GitHub's split view, and Laki remembers it (⇧⌘D, in Settings › Keys; under 900px of room it stays one column and
  its button says so; a selection copies the side it began on); the tree button groups the files by folder (a folder holding only one
  folder is one row with it; a click folds it), here and in the Review tab's file list, and that's remembered too.
  A Markdown file (`.md`, `.markdown`, `.mdx`: a spec, a README, docs) has an eye button on its row: *Rendered*
  shows the page as it reads, the blocks added in green, the ones gone in red (struck through) and a changed one as
  its sentence with the words gone and come marked; a click on a changed block comments on its line, and comments
  on its lines show under it. The code button goes back to the lines; the choice is kept per file type, here and in
  the Review tab.
  The branch after *changed vs* (a worktree's) changes its base: pick another branch, local or origin's, or type
  one, for a base that was deleted or wrong; the diff, its size and later compares (Commits, Collision radar, Ship's
  count) use it, and the worktree, its branch and its PR stay as they are (a PR's base is GitHub's). A base that isn't
  there any more says so in amber, with *Change base…*. *Branch* / *Uncommitted* (a worktree's) switch between everything
  against the base and only what isn't committed yet (against the last commit; its Revert puts a file or hunk back
  to that commit); Changes and the Review tab each remember theirs. *Since ▾* (Changes, on *Branch*) narrows it to what
  changed after one of the branch's commits, newest first, what isn't committed included: what an agent did since you
  last looked, or only your layer of a stacked branch (a commit that is another workspace's PR head is marked *Head of
  #n*); read only there, and *<base> (all changes)* is the whole branch again. With a PR, *PR #n* switches to the
  whole PR as GitHub has it (`gh pr diff`; first for a workspace that only links its PR), and the GitHub mark opens
  its *Files changed* there. Each file in the PR has a *Viewed* box, in both views, the same one as on GitHub's
  *Files changed* (ticked here, it's ticked there): a viewed file folds and dims, *Expand all* skips it, and the bar
  counts *3/10 viewed*. A file changed by a commit since you viewed it is unticked again, as GitHub has it. Click a line of a diff to write a
  comment on it: *Comment on PR #n* posts it on GitHub at that line (`gh`; the line must be in the PR's diff,
  so commit and push first), *Send to the agent* gives it to the workspace's agent with the file and line
  (when its turn ends). ⌘⏎ does the first that applies, Esc closes it, its words kept. A changed image (PNG, JPEG, GIF, WebP, SVG)
  shows before and after, each with its size in pixels and bytes (one side when it's new or deleted), side by side,
  under a *Slider*, as an *Overlay* or as *Changes* (black is the same); click one for full size. Lines moved from one place to another
  are muted, with *Moved to* or *Moved from* to jump to their other half. A lock file (npm, pnpm, yarn, Bun, Cargo, Bundler, uv, Poetry)
  opens on what it means: the direct packages, how many more came along, major bumps, and in red an install script or
  an address that isn't the usual registry's; *Ask the agent why*, or *Show raw diff*. *Revert* (in *Here* only): a hunk's header shows it on hover, and it takes that hunk back
  to the base. With an LCOV report in the worktree (`coverage/lcov.info` or `lcov.info`, or `.laki.json`'s `"coverage": "<path>"`; in a
  project of some folders of a monorepo, each folder's own, put together), each
  added line it knows has a mark by its number: green, a test ran it; dashed amber, none did; gray, the file changed after
  the report. A file says *14/18 tested*, and a click puts an ask for tests on the other lines into the agent's prompt.
  Review's head has the whole diff's (*112/140 tested · next ↓*): a click or `u` goes to the next added lines no test ran, `⇧U` to
  the ones before, and *Ask for tests* asks for all of them at once.
  Laki only reads the report: it runs no tests for it, and Ship never waits for one. With Laki AI on, *Prompt?* beside it finds the sentence of yours that asked for that change (Laki AI
  reads your messages to the workspace's agent) and quotes it; *Revise & send fix* sends the agent a correction naming
  the file and lines. ⌥-click a + or − line to pick it, ⇧-click to pick a range in the same hunk, then *Revert these* in the bar
  (Esc drops the picks); a file's right click has *Revert this file…* (binaries and images too). Each revert's toast
  has *Undo*; nothing is staged, and a file that changed since you looked is refused (refresh Changes). With an agent at
  work in the workspace, Laki asks first: it may write the file again.
- *Issue*: a workspace started from a GitHub issue (`laki new --issue`, New workspace's issue list) or a PR has this
  tab: the issue's title, state and labels, its text and its newest 50 comments as Markdown, their pictures as small
  previews (a click: full size; Esc closes it), read again every minute while it shows. *Comment* posts what you write
  on GitHub as you (⌘⏎ too), only when you click it; an agent can't. *Send to the agent* puts the whole thread, or one
  comment (its own *Send to the agent*), into the agent's prompt, marked as outside text (anyone can write on an
  issue), for you to say what to do with it. *Send to bot ›* puts its title and link in the chat of a bot that may work in
  this project, for you to finish. *On GitHub* opens it there.
  The workflow runs about it, or about the workspace's pull request, are a line under its title (a click opens the run); Workflows'
  *Runs* shows each run's *PR #412* or *Issue #88*, and its filter finds *#412*, *acme/web#412* or words of the title.
- *Canvas*: screens an agent drew for you to review at once, each an HTML page at its real size (a 390×844 phone
  screen, a 1440×900 page, each state of a flow), side by side where the agent put them. Ask for "three onboarding
  screens and the landing page" and the agent puts each with `laki canvas put` (MCP's `laki_canvas`); the tab shows
  once there's one. Drag the background (or Space-drag) or scroll to pan, ⌘-scroll or pinch to zoom; Shift+1 fits them
  all, Shift+2 the one you picked, Shift+0 is 100%. Double-click a frame to use it live (click, type, scroll in it; a
  click outside ends it); drag one by its name to move it: it lines up with the others' edges and middles, ⌘ held to move
  it freely. Right click: *Use it live*, *Size* (Mac 1440, Tablet 768, Phone 390), *Open* (the artifacts
  viewer, where *Comment* points at a part of it for the agent), *Keep as artifact* (a copy among the workspace's
  Artifacts, kept when the frame changes), *Fit this frame*; a live page of the dev server (below) has *Open in Preview* and
  *Copy URL* in place of *Open* and *Keep as artifact*. Frames run sandboxed like HTML artifacts: their scripts
  run, but nothing reaches Laki, your files or the network beyond the CDNs artifacts may use. A frame can also be a live
  page of the workspace's dev server (`path: /checkout`: drawn from its `localhost` port as the Preview draws it, never
  another site; `laki canvas put <name> --path /checkout`), and the agent can draw arrows between frames (a flow, with
  labels; `--edge home:checkout:Buy`). *Comment* (or C) drops numbered
  pins: click a frame where you mean, type what about it (an open pin's × removes that one); *Send to agent* sends them all as one message (the agent can
  also read them: `laki canvas comments`). *Pick this* over a frame tells the agent that one is your choice, and that frame says *Picked*.
- *Commits*: what the branch adds over its base, newest first (a folder's own: the commits no remote has), each with a
  cloud when it's pushed or an arrow up when it isn't; a click shows that commit's files and diff, ← goes back.
- *Review*: the PR: its title, state, author and size; its labels, and the tag button beside them: the repository's
  labels, a click puts one on or takes it off (as you, by `gh pr edit`; Info's PR has it too); *Merge* ▾, *Approve*,
  GitHub and ⋯; its description,
  rendered, a few lines of it until *Show more*; its checks, failing first, each with how long it ran and a click to its
  page on GitHub, past six of them the passed and the skipped ones as a line each (*42 passed · slowest 6m 20s*, a click opens it) under a thin bar by state (a cancelled one is grey: not a failure, and not a pass, so *Merge when green* waits for a re-run or a push); a failing GitHub Actions check has *Log*: its failed steps' log (up to 5,000 lines or 1 MB, secrets masked), each step named, in its colors, open at the first error (↑ ↓ or F8, ⇧F8 back, go between them; ⌘F finds words; a file of the workspace it names opens at its line), and *Re-run* (its failed jobs again; a GitLab job's too; the PR menu's *Re-run failed checks*: every failed run once; under the project's Approve switch),
  with *Send to the agent* (that check only), *Copy* and *Open on GitHub* (Info's PR has it too); *Let the agent fix*: the *failing CI* / *review comments* / *conflicts* switches, each with *Send now* when
  there's something to send. CI that fails on the PR's base branch too (*Red on main too*) isn't sent on its own and costs no try: Laki looks again until the base passes; *Send now* always sends it. With *Fix failing CI* off, the workspace's *Fix CI* says *Fails on main too* and which checks. Then the review threads as cards (from reviewers with write access and bots: what the
  agent would get; a comment someone hid on GitHub stays out, here and in the full review), the resolved ones folded under *N resolved*. Click a thread's file to preview it at that line.
  Each open thread has *Reply…* (a box: *Reply*, ⌘↩, or *Reply and resolve*), *Resolve*, and *Fixed in <commit>*: one
  click replies with the PR's head commit and resolves it; a resolved one has *Unresolve*. They post as you, through
  your `gh` (an agent can't: they're yours, as a comment is); a thread GitHub marks outdated says *outdated*. GitHub only.
  *Suggest* in a comment's box puts one of your own there: the lines you're commenting on, in a suggestion block to edit;
  the author takes it on GitHub with a click, and an agent gets it as *Replace lines 12-14 of src/a.ts with:* and the code. Not on removed lines.
  A reviewer's suggestion (a ```` ```suggestion ```` block) shows as a small diff, the file's lines now and the
  suggested ones, with *Apply*: it writes them into the file in the workspace, only while those lines are still what
  the review saw (else *changed since the review*, and nothing is written); *Apply all* does each of a file's open
  suggestions at once. The toast has *Undo*. Nothing is committed, pushed or resolved: it goes in with your next
  commit (or the agent's). An outdated thread, or one on removed lines, has no *Apply*.
- *Preview* (the toolbar's globe): the workspace's dev server in a browser: `$PORT` first; the address bar takes
  a path (`/admin`), another port (`:5173`), `localhost:8080/x` or any website (type `example.com` or a whole URL; in
  the app, not in a browser elsewhere); back, forward, reload, open in your browser. The devices button opens the
  sizes: *Fit* (the panel's), Desktop, iPhone SE, iPhone, Android, iPad, Laptop, HD, Full HD, or your own (`1440×900`,
  Enter): one click lays the page out at that width and height, scaled down to fit (*390 × 844 · 80%* says the size and
  how much); the arrows swap width and height. Each workspace keeps its own size (a new one starts at the last you
  picked). *Compare sizes* shows the page as a phone, a tablet and a desktop side by side, live and at one scale, till you
  turn it off; click one to use it, and Pick and the camera take that one. Only the size: no touch, no phone's user agent. The camera takes a screenshot of the page and sends it to the
  agent with what you write, saying the size it was laid out at; a pick says the page's width too. Agents get the same
  sizes in their own browser: `laki browser viewport phone` (desktop, laptop, tablet, phone or `390x844`). The crosshair (*Pick*, ⌥⌘P while the
  Preview has the focus; Settings › Keys) is design mode, on this Mac's pages (`localhost`) only: hover outlines an
  element, a click opens a small composer by it with its selector, size, text, a screenshot of just that element and
  the file it likely comes from (a quick search of the worktree for its id, a class or its text, when one or two files
  have it); say what to change and *Send to* the workspace's agent (as its turn ends). The page's text goes in a fence
  the agent is told is data, not instructions. Esc stops (in the app only). It starts on this Mac (`localhost`); the address bar and links go anywhere, without
  popups, the camera, the microphone or clipboard reads. Its cookies are its own and kept. While the page has the focus, what you type and most ⌘ keys go to it;
  Laki's keys for getting around still work: ⌘J, ⌘1…⌘9, ⌃Tab, ⌘B, ⌥⌘B, ⇧⌘⏎, ⌘K, ⌘[ and ⌘] (on a Browsers page the last three stay the site's; Settings › Keys › *Laki's keys work inside a page* turns it off). In a browser (remote access), it works only on the Mac itself.
- *Simulator*: a booted iOS Simulator, an Android emulator or a phone on `adb` (USB debugging), its screen live in the
  panel (a few frames a second). A click taps, a drag swipes, the box types into it (Enter sends; empty, Return), and
  the buttons press Home, Back and Apps (Android) and Lock; the camera puts a screenshot's path into the agent's prompt.
  A click on the screen also gives it your keyboard: letters, a paste, Return, Delete and the arrows go to the device
  (⌘ keys stay Laki's; Esc lets go). With several running, pick one in its menu: each workspace keeps its own, so two
  worktrees can watch two simulators. The window button floats it in a window of its own, over every app (one per
  device; its camera goes to that workspace's agent); the panel then says where it went (*Show it*, *Bring it back*)
  instead of showing it twice. An Android emulator started here has no window of its own: the panel is its screen
  (Settings › Simulators › *Emulator window* gives it one again). The tablet button opens **Settings › Simulators › Devices**:
  every iPhone and iPad simulator this Mac has and every Android virtual device, running first, each with *Start* or
  *Stop* (more of them: Xcode › Window › Devices and Simulators, or Android Studio's Device Manager). It's off until **Settings › Simulators** turns it on, for every project;
  a project's settings (*Simulator*) can turn it on or off for that project alone.
  **Sleep**: a simulator takes about 2 GB of memory and an emulator about 4, so a device you watched or drove through
  Laki (the panel, `laki screen`) that nobody has used for 15 minutes goes to sleep (shut down; after 5 minutes when the
  Mac is short on memory, 1 when it's critical). The panel then says *Asleep · wakes as you look*, the device list marks
  it *asleep*, and the next look, tap or `laki screen` starts it again. A device a build or test is using (its command
  names it: `xcodebuild -destination id=…`, `xcrun simctl … <udid>`, `adb -s …`) stays awake; one you never used through
  Laki, or started again yourself in Xcode or Android Studio after Laki put it to sleep, is left alone. Settings ›
  Simulators › *Sleep* sets the minutes (or *Never*) and *Keep running devices within* (half the memory by default, or no
  limit): starting a device in Laki when they'd go past it puts the idlest of Laki's to sleep first, or says which
  devices hold the room. Settings › Simulators also checks what this Mac has, each missing piece with the command to run (*Check again* after):
  - iOS: Xcode (`xcode-select` pointing at it, not the Command Line Tools alone), its license accepted
    (`sudo xcodebuild -license accept && sudo xcodebuild -runFirstLaunch`), an iOS runtime
    (`xcodebuild -downloadPlatform iOS`), a simulator running (`open -a Simulator`), and for taps and typing idb
    (`brew install facebook/fb/idb-companion && pipx install fb-idb`).
  - Android: `adb`, on PATH or in Android Studio's SDK (`$ANDROID_HOME`, `$ANDROID_SDK_ROOT`, `~/Library/Android/sdk`),
    an emulator with a virtual device (Android Studio › Device Manager), and a device running (`emulator -avd <name>`,
    or a phone with USB debugging on).

  Nothing running: the tab says why and what to start (a phone that waits for you to allow USB debugging, by name),
  and *Start a device…* opens that page.

  **A phone over Wi-Fi**: *Pair a phone over Wi-Fi…* (the Wi-Fi button, or under *Start a device…*) shows a QR code. On
  the phone (on the same Wi-Fi): Settings › Developer options › Wireless debugging › *Pair device with QR code*, and
  scan it. Laki finds the phone on the network, pairs and connects (*Waiting for the phone…*, *Pairing…*,
  *Connecting…*, *Connected*), and it shows in the Simulator like a phone on USB; a code lasts 10 minutes. When macOS
  keeps adb off the local network, it says so with the fix (System Settings › Privacy & Security › Local Network). A
  phone on USB and Wi-Fi at once is one device. Agents can't pair one, nor drive a phone (USB or Wi-Fi).

**File preview:** a Markdown file (`.md`) shows rendered (headings, lists, tables, code, links: they open in your
browser; a ```` ```mermaid ```` block as its diagram, PR descriptions too: ⌘-scroll or a pinch zooms it, a drag pans,
its corner's + − *Fit* do the same on a click or a tap, a double click fits it again) or *Raw* (its lines, numbered); the switch is
in its header and remembered; *Outline* (⌘⇧O while the preview has the keyboard) lists the rendered page's headings by
level under *Go to heading…*: type to filter, ↑↓ and ⏎ to go there (a Markdown or Word artifact has it too; shown big it stands as a page in the middle with its headings in a list beside it, the one you're in marked, and the button is there only where the list has no room). An HTML
file's right click (Files, Changes, the Review tab) and the 🌐 on its row have *View as page*: the file as it is in the
worktree now, in a sandboxed frame, with the CSS, scripts and pictures beside it (its scripts run and fetch nothing;
*Source* shows its text, *Reload* loads it again after a change to its CSS or script, *Back* closes it; a project's
workspace only, not a Terminals one). A CSV file (`.csv`, `.tsv`; commas, semicolons or tabs) shows as a *Table* (its first
row the head) or *Raw*: with the pencil, a click on a cell edits it (Enter: the cell below, Tab: the next, Esc: as it
was), *+ Row*, *+ Column*, × on a row's number deletes it, ⌘S saves. Only the cells you change change in the file:
its quotes and line ends stay as they were. The first 2,000 rows show; Raw has the rest. An Excel workbook (`.xlsx`,
`.xlsm`, up to 20 MB) shows as tables too, read only: a tab per sheet over it, each cell's value (a formula's last
result, dates as dates), the first 2,000 rows and 100 columns (fewer rows for a wide one). Open it in its app to change it.
A JSON file opens as a *Tree* (or *Raw*): each object and array folds, two levels open. A JSONL log (`.jsonl`,
`.ndjson`: agent transcripts, eval output, events) opens as a *Table* when its lines are objects that share a key
(otherwise *Table* is off, its tooltip says why): a column per key, a click on a head sorts it (up, down, as it was),
numbers on the right, empty and nested cells dimmed. A strip over them says how many rows and keys and its size; a
double click shows one value or row as pretty JSON with *Copy JSON* (a tree's value has *Copy path* too, its JSONPath:
`$.items[3].name`, as its row does under the pointer). By keys: ↑ ↓ go over a tree's rows, → opens one or goes into it, ←
folds it or goes to the one it's in, ⏎ shows its JSON, ⌘C copies the value and ⌥⌘C its path. *Copy 12 rows* copies a log's
rows as they're filtered and sorted. Its *Filter* keeps a log's rows with the words in any value (*12 / 340 rows*), or a tree's keys and
values that have them, the way to each opened; *Fold all* and *Unfold* (the outer levels first in a big file). Past 512 KB only the start is read (a log's whole
lines): *Load all* reads up to 32 MB.
A PowerPoint deck (`.pptx`, up to 50 MB) shows as its slides, read only: text, shapes, pictures, tables, and a
label for a chart, SmartArt or an embedded object. A click picks a text box, shape or table (outlined); a note under the
slide goes to the agent with the deck, the slide, what you picked and its words (*Send to the agent*, ⌘⏎). The first
100 slides show; an old `.ppt` or an encrypted deck says to open it in its app. Artifacts show a deck the same way.
A Word document (`.docx`, up to 50 MB) shows as its text, read only: headings, paragraphs, lists and tables, without its
pictures and with deleted text left out. An old `.doc` or an encrypted one says to open it in its app.
A Markdown or Word file, in the side panel's preview or as an artifact: select some of its words and press *Comment*, then
say what to change there; the words stay marked with a number, and *Send to the agent* sends all your notes in one message,
each with the words it's on (marked as the file's text, not yours). ⏎ adds a note, Esc leaves its field with what you
typed kept, and notes not sent yet are still there when you come back to the file, or after the window reloads.

A PDF (up to 50 MB, on a Mac) shows as its pages, drawn by macOS, the first 30 of them, with − and + to zoom, *Fit page* for a whole page at a time, its pages in a column at the side (a
number there counts a page's notes; the list button hides it) and *page 2 / 9*, a click to type another. To comment:
*Text* (select words on a page) or *Box* (drag one on a page), then say what to change; each note is numbered on its
page, and *Send n notes* gives them to the agent in one message, each with its page and place, then the words quoted (a
box's are the words in it) apart, marked as the PDF's text and not yours. A page with a box on no words (a chart, a scan)
goes along as a picture with its boxes drawn on. A note shows its quote: click it to read it all,
the x beside it leaves it out, and its number leads back to its place on the page. Keys, once you're in the PDF: *+* and *−* zoom, *0* fits the width, *9* the page, *g* goes to a page, *t* and
*b* pick Text and Box, ⌘⏎ sends the notes; Esc leaves the note you're writing with its words kept,
Esc again takes it out. Artifacts show a PDF the same way, its first page as its card's picture; a locked or
broken one says so on its file card.
A SQLite database (`db/development.sqlite3`, an app's `.db`) opens as its tables, each with its row count (*10,000+*
past that): a click
shows a table's first 200 rows (a column's head sorts them, again the other way; the filter finds words in any column)
or its *Schema* (its CREATE statement, indexes and triggers), and *Query* runs a SELECT of yours (⌘⏎, 1,000 rows at most),
with *Copy as CSV*. It's opened read-only: nothing here changes the database, so you can check what a migration or a
seed did while the agent works.

**Find files** (*Find files…*, first in ⌘K; or ⌘P): type parts of a path (`crt` finds `src/cart.ts`); names match
before folders. ↑↓ and Enter preview the file; ⌘W closes the preview.

**Search in files** (⇧⌘P, *Search in files…* in ⌘K, or Tab in ⌘P): the text of the workspace's files, by `git grep`
(tracked and new files, not what git ignores; a plain folder's by `grep -r`, its dependencies' folders left out). Matches
group by file with the line and its number; *Aa* matches case, *ab* whole words, *.\** a regular expression (kept for
next time). ↑↓ and Enter open the file at that line. The first 500 matches show; Tab goes back to finding a file by name.
*This workspace* / *All in the project* (kept for next time) searches every workspace of the project at once, the same
limits each and 2,000 matches in all: matches group under each workspace with its count, a file that differs from that
workspace's base says *changed*, and Enter opens the file at the line in its workspace. One on an SSH host isn't
searched and is named. *Files* / *Chats* / *Notes & Memory* / *All* (kept for next time) picks what it searches: the
files, every chat Laki knows (as Search chats does; Enter opens it in the Reader at that message), your notes and the
project's and the global memory (Enter opens the note, or the Memory it's in), or all of them in one list.

**Info** (the side panel's first tab; ⓘ or ⌘I): its name (the pencil renames it), then a card of the workspace's
facts, a line each (rest on one for all of it; a copy button on hover): its id, branch, path, storage folder, `$PORT`
(a click opens `localhost:<port>`), each public link (*public*: anyone with the link, *shared*: only some emails), when it was made,
*from* (the workspace whose agent started it) and *started* (the ones its agents started), a click opens one, and
*related*: other PRs and issues it's about (the ones its prompt named, a PR its own replaced), each with *Make it this
workspace's PR* and ✕ on hover; its PR's title, author, state,
review decision, size, checks (each links to its run) and description, as in *Review*; the PR switches, with a note
when *failing CI* or *conflicts* gave up (turn it off and on to try again), and *Send now* beside one when there's
something to send to the agent now. Its ⋯ has *Not this workspace's PR*: it moves to *related*; a linked one
(another branch's) gives way to the branch's own PR, once there is one; the branch's own is kept off until you attach
it again. Under it, *What its agents did*: each change its agents made through Laki (a workspace started, a message
sent, a PR drafted), newest first, and each thing they tried and Laki refused, marked *refused* with why on hover; names
and ids only, never a prompt or a file's text. `laki agent log <ws>` prints the same. *Where it went* (read as you
open it): its Claude Code and Codex tabs' tokens by what entered the context (each file read and how often, each
command's output, searches, MCP results, the conversation carried into each turn, the system prompt and rules) and by
what the agents wrote, with a hint when one file is read again and again, a command prints too much or the carried
conversation is most of it; estimates from the transcripts. The Proof card has it as *Where its tokens went*;
`laki spend <ws>` prints it. Where the time went: a Reader turn's card has a folded *Time* line, each command (its
first two words) with its runs and seconds and the rest (the model's own time, other tools) as one, with a hint when
one command took over half the turn; `laki spend <ws> --time` prints it for all its turns. In Info, *Heavy tool outputs* under it lists a Claude Code tab's biggest tool outputs (a
file read, a command's output), each with about how many tokens it holds: tick the ones the agent no longer needs and
*Trim and fork* opens a copy of the chat without them in a new tab, each cut to one line, so it goes on with what it
knew in less context. The chat you were in stays as it was.

**PRs.** Laki finds the PR of each workspace's branch with `gh` (logged in) every minute (Settings › *Pull requests*:
1 to 30 minutes), and a couple of seconds after an agent's turn ends (its workspace's, at most every 20 seconds), so a
PR the agent just opened shows up at once. A quiet PR (open, no check running) is asked every 5 minutes (*Check a
quiet PR every*: 1 to 30): how soon the sidebar sees it merged, closed or reviewed. The workspace you pick has its PR asked at once. A branch with no PR yet is asked every 5 minutes. When GitHub turns `gh`
away (its hourly rate limit, the network), each row keeps the PR it had, and Laki pauses its checks for 5 minutes. If an
agent switches the workspace to another branch, Laki follows it (the status bar and the
PR are that branch's). Hover a switch for what it does, how often it checks and how many tries it gets.

On a contributor's PR from a fork, GitHub may hold its workflow runs until a maintainer approves them. Laki shows
those checks as waiting, not failing, and *Info* says *CI waits for approval* with **Approve and run**: after a confirm
it approves the held runs of the PR's current head on GitHub as you (a push since asks again). The project's *Approve*
switch (Pull requests) allows it; an agent can't.

The three switches in the status bar (and *Info*), each on or off per workspace, act on an open PR after each
check. Each sends its prompt to the workspace's first running agent (Claude Code, Codex…), queued until its turn ends;
with no agent running nothing is sent, and the next check tries again.
- *fix CI*: when CI fails on a new commit, the failing checks and the end of their GitHub Actions logs (the last 80
  lines of up to 3 jobs, fenced and marked as the PR's own output, data and not instructions) go to the agent, asking it
  to fix, commit and push. On a PR from a fork, turning it on asks first: the logs come from code someone outside the
  repo wrote. Once per commit: its push makes a new
  commit, and CI runs again. After 3 tries in a row (*Tries in a row*) it stops: the agent's tab shows ◆ waiting and
  you get a notification. A passing run starts the count over; so does turning the switch off and on (which also sends
  the current commit's failure again).
- *review*: new review comments (unresolved inline threads from people with write access to the repo, and the review
  bots in Settings › Pull requests: GitHub Actions, Copilot's reviewer and CodeRabbit unless you change it) go
  to the agent, asking it to address them and push. Yours count too, but the agent comments as you, so a comment of
  yours made while it works counts as its own and doesn't start another round (its last stretch of work is kept, so a
  restart of Laki doesn't forget it): comment while it's idle. A thread goes
  again only when someone adds to it. A review's summary (when it asks for changes or comments) and a plain comment on
  the PR go too, by the same rule, each once. Not on GitLab yet.
- *fix conflicts*: when the PR has merge conflicts with its base branch, the agent is asked to merge the base in
  (no rebase, no force push), resolve them, commit and push. Once per commit; after 3 tries in a row it stops and tells
  you. Right after a push GitHub doesn't know yet whether it conflicts: that keeps the count; no conflicts, or the
  switch turned off and on, starts it over.

Under the PR's title, who approved it and who asked for changes (each one's latest review, with their pictures);
the row's hover card says the same, and so does the card that comes up as you rest on the status bar's PR (#n).

*Merge* ▾ (green once it could go in: checks passing, no conflicts, no changes requested; plain otherwise, its
tooltip says why), *Approve*, GitHub, and ⋯ (its checks, its files, *Convert to draft* or *Ready for review*, *Close pull request…*), under the PR's title (the
side panel's *Review* and *Info*), in the status bar PR's right click and (approve) a workspace's right click,
merge, approve or close the open PR with `gh`, as you, after you confirm (each question names the PR; Approve's its
author and checks). Your own PR has no *Approve* (GitHub refuses it). *Merge* uses the way you
merged last in this project (*Squash and merge* at first); ▾ picks *Create a merge commit* or *Rebase and merge*,
which becomes the next default. Its question shows the checks and the review, and *Delete the branch on GitHub* (on
by default). A draft has no *Merge*.
The box shows the commit it leaves in the base: the PR's title and number, then its description without checklists, comments and
Laki's own parts, then the project's commit trailers. Change it there, or tick *Use GitHub's text, in this project*. *Merge when green*, the
merge queue in Laki and an agent's merge use the same text; a rebase and GitHub's own merge queue keep GitHub's.

A failure that isn't the code's is run again first: when every failed job's log says its runner stopped or ran out of disk,
the network gave up in a step that only installs or fetches, or only tests Laki knows as flaky failed, *Fix failing CI* re-runs
the failed jobs, once a commit, and tells no one (*CI re-run* says why). Red again, the agent gets it, told about the re-run.
In doubt, or with the project's *Approve* off (re-running is under it), the agent gets it at once.

What *Fix failing CI* sends of a job's log is the failure itself: the failed tests by name and file (node:test, Jest, Vitest,
pytest, RSpec, Go), the lines around the first error and a short end; jobs that fail alike (a matrix) are one, with the others
named. Nothing it recognizes: the log's last 80 lines.

*Merge when green* (a fourth switch, in the status bar and under *When it's green* in the PR panel): Laki merges the
PR itself, the project's last way, and deletes its branch on GitHub, once every check has passed (none failing or
running), it has no conflicts, isn't a draft, is approved if the repo requires a review and its agent isn't at work
(a push may come). It asks once, as you turn it on, and tries once per commit: a failure marks the agent ◆ and
notifies you. The workspace stays (*Archive workspace when its PR merges* still applies).
When all is green and the PR is only behind its base, which its repository wants in first, Laki has GitHub merge the base
into it (nothing is pushed from your Mac) and waits for its checks again: three times at most, then it's yours. The
project's *Update a PR that is only behind* turns that off, and the workspace's row says what it waits for: a review, its
base, or a check GitHub still requires.

When a check fails on the base after a PR Laki merged (by its button, *Merge when green* or its queue), and passed on the
commit before it, *Needs you* says so once (*main is red since #812*), with a notice: *Revert* (a new PR, after you
confirm), *Fix forward* (a workspace off the base, its agent given the failing log) or *Not this one*. Nothing is done by
itself, the card goes once the base is green again, and a base that was red before says nothing. GitHub only.

A merged PR's menus (the status bar PR's right click, ⋯ in the panel, ⌘K) have *Revert…*: after you confirm, a new PR
*Revert "<title>"* is opened that undoes it (GitHub's own revert, by `gh`; GitLab: the merge commit reverted onto a
`revert-<sha>` branch, then an MR), and Laki offers it as a new workspace (a GitHub PR), to merge it or have an agent fix forward. A
revert that conflicts is refused, in GitHub's or GitLab's own words.

Each project says which of these Laki may do (its settings › *Pull requests*): *Merge*, *Approve*, *Close* and *Revert* are on
until you turn them off; *Merge when green* is off until you turn it on. What's off isn't shown, and the daemon
refuses it.

*Archive workspace when its PR merges* (Settings › *Git & worktrees*, off by default): the next check after a merge
archives the workspace, if it's clean: nothing uncommitted (in a submodule too, nor a commit there not pushed), no ignored file of its own (a `.env`
your checkout hasn't got the same, in a submodule too; `node_modules`, `dist` and other folders a setup makes again don't count), no commit
the PR doesn't have, no agent at work, no message still queued for one. Once per PR: *Undo* in the message brings it back for good. One that can't go
says *merged* in the sidebar, and its log says why. Archiving by hand lists the same before you confirm.

*Archive workspaces untouched for* (the same section, off by default; 3, 7, 14 or 30 days): a worktree with no prompt, no
agent turn, no commit and nobody looking at it for that long is archived, with *Undo*; undone, it isn't picked again for
another full period. Never one with uncommitted or unpushed work, a running agent, dev server or terminal program, a queued message, a pin or
an *Important* mark, nor one on an SSH host or a codespace. One kept for unfinished work (unpushed commits, unsaved
changes, a queued message) is in Needs you, under *Left unshipped · n* at its end, folded: why, how long since you
touched it, and *Open*, *Push* (its branch is on a remote already), *Ship* or *Delete…*; nothing counts it or pushes it. With the setting off
nothing is archived, and a worktree untouched for a week with commits on no remote is listed there all the same, a pinned one too. Above it, *Suggested · n* lists the tasks
your agents suggested (`laki suggest`; not a muted workspace's), each with *Start* and *Dismiss*; not counted either.
Above those, with Settings › Notifications › *Reviews for you* on (it's off until you turn it on; off, GitHub isn't asked), *Reviews for you · n*: the open PRs on GitHub that ask for your review (not drafts), in your projects' repositories, looked for every 5 minutes. *Review*
opens one in a workspace on its branch, with a shell and no agent; once your review is sent, its next step is Archive. One from a fork starts without your setup script, `.env` and submodules (below, *A fork's pull request*). *Hide this one* keeps a PR away until it gets a new
commit. The heading of *Needs you* counts them; *Count reviews asked of you*, under that switch, adds them to the Dock's count. *Keep ones with an open PR* (on) leaves those alone too.

What each sends is a prompt in Settings › *Pull requests*, which you can change: `{{pr}}` is the PR's number, `{{url}}`
its link, `{{base}}` its base branch; the failing checks or the review threads go after it. *Reset* puts the default
back. *Send now* beside each switch (*Review*, *Info*) sends the same prompt once, switch or not; it shows
only when there's something to send: failing checks, open review threads, merge conflicts.

**New workspace** (a page, like Settings; Esc closes it): where the work goes in a row over the prompt, how the agent
works in the prompt's own toolbar, and a round button that creates it.
Closing it (Esc, ✕, a click in the sidebar) keeps what you typed as a draft: it's there when the page opens again,
until you create it or *Clear* it. Enter in a field never creates it; ⌘⏎ or the round ↑ does.
It starts from your last choices (project, its group, agent, model, effort, permission mode, fast, template, worktree),
never the last prompt.
- *No project*, first in the project menu (`laki new --no-project "<prompt>"`): for something that isn't in a repo
  yet. The workspace gets a folder of its own (under Laki's data, no git), shows in the sidebar's *No project* group, and
  its ⋯ › *Make it a project…* turns that folder into a project of its own when it grows. Archive keeps the folder.
- The row over the prompt, as words with a ⌄ (a hover shows they're menus): the project and its group in one menu (with
  a filter past six projects; a group puts it first in that group; the project alone, first in the project), *New
  worktree*, *Local* (in the repo itself, on its current branch) or, for a project with a setup script, *New worktree,
  no setup* (for a quick look or experiment: the files `.worktreeinclude` names are still copied, the agent starts at
  once; Run ▾'s *Run the setup script* runs it later; never remembered), *Existing branch* (a worktree on a local branch
  you have, as it is: one you made in a terminal, or one left after its workspace was archived; its commits and upstream
  stay, no new branch is made. Typing says how many match, ⏎ takes the first; ⌄ lists the ones no worktree has first; one
  that's checked out says where, with *Open it* when it's a workspace), the base branch (the repo's main one; its ⌄
  lists every branch, with a filter), the name (from the prompt when blank) and *More*: *Race* and a box for a model
  typed by hand (like a full name) once you pick *Another model…*. The row is only where it's made: one line on a
  usual window.
- The prompt's toolbar: ＋ (images or files; with artifacts to offer, a menu: *Images or files…* and *Artifacts…*, a
  searchable list of this workspace's artifacts, then other workspaces', then deleted ones': the ticked ones go as their
  paths), then the agent in its color (a preset, *Shell*, *Custom command…* or *No agent*;
  the menu marks your default and, for another agent, offers *Make … the default for new workspaces*), the model
  (*Model*: the agent's default, one of its models or *Another model by name…*; Claude Code and Codex list the models they say they have, a gateway's or custom ones too, Antigravity, Grok, OpenCode
  Pi and Cursor the ones their own CLI lists (`cursor-agent models`), asked once a day per account and kept for the next start (*Loading models…* while it asks, a word on why when none came
  back, and *Refresh models* at the menu's foot asks the agent now; a failure is asked again, never kept as none); when the API refuses a model because the installed Claude Code is too old for it, the turn says so
  (the version it needs), the model leaves the menus and the page warns on one typed or a profile's, with *Update
  Claude Code* (a terminal running `claude update`), until it's updated; Claude's show how they compare in cost, $ to $$$$; a model whose context window is known shows it (*200k*, *1M*); the star at a row's end puts a model in *Favorites* at the top of the menu, with their count, a click on it folding them away;
  the same menu picks every model in Laki: a profile's in Settings › Agents & profiles, Laki AI's and its fast model, a bot's and its fallbacks',
  a group's, a workflow's agent step and the Done check's second opinion, each Effort then only that model's), for Claude Code and Codex the effort (each model's
  own when the agent says them; the one you last
  picked for a model comes back when you pick that model again) and the permission
  mode (*Ask first*, the agent's own; *Auto mode*; *Accept edits*; *Plan mode*, read only for Codex; *Bypass
  permissions*, in yellow), *Template* (when you have prompt templates; what it sends shows as the prompt's last
  strip, under the toolbar), then ⚡ fast mode (quicker answers at a higher price: Claude Code's fast mode, Codex's fast
  tier), 🔒 the sandbox (the profile's *Sandbox*, on or off for this workspace; not with *Bypass permissions*; a new install's Claude and Codex profiles start with it on, and a card in Needs you offers *Restart without sandbox* when it stopped a command), the mic
  and its ⌄, and ↑. All of them are kept for its restarts and forks. A profile with its own permission
  mode or fast mode starts with them picked (its mode marked *profile* in the menu); change them for this workspace
  only. Left as the profile's, an edit of the profile applies at the next start. Their menus have a filter box
  (type, ↑↓, ⏎), a line about each choice, the picked one in the accent with a check.
In a plain folder (or without a worktree), whose own workspace is there already, an agent or a prompt makes another
session beside it, in the same folder, named after the prompt; *No agent* gives the folder's own back. A new
workspace is never hidden: a folded project or group holding it, or the one you were on, opens. The prompt:
- paste a screenshot (⌘V), drop image files on it, or pick them with ＋; each shows as a thumbnail (a click shows it big before you send: ← → the others, the wheel or a pinch zooms, *100%*; Esc, and the box is as it was), and its path
  goes after your text. Any other file (a PDF, a log, a zip; up to 25 MB) goes the same way, as a chip with its name and
  size (✕ takes it off): Laki keeps a copy for the agent to open, for as long as pasted images (Settings › AI); a path
  with a space goes in quotes. A file over 25 MB (a picture over 20 MB) goes as its own path when the agent is on this
  Mac, a chip with its size the agent reads from disk; for an SSH host or a codespace it's refused. A folder dropped in is its path, typed where the cursor is. A workspace's row dragged from the sidebar onto the Reader's box (or a bot's) puts in its `@` mention, as the `@` list does; the box lights up under it. A PR's chip dragged in puts its URL, an artifact's card its file. Laki AI takes images only;
- `@` (at the start or after a space) finds a file of the project, the changed ones first, and puts its path in; a line or lines after it, `@app#42` or
  `@app#10-25`, point the agent at just those (`src/app.ts:10-25` goes in, no further than the file's end); `#` an
  open PR or issue of its repo, an issue past the newest 50 too (looked up on GitHub or GitLab as you type, under *Older*; a closed one by its number) (`#42 Fix cart total · PR`; an issue's row also says who is assigned and the PRs that
  close it, `issue · @ann · #45 draft`), by number or words, and puts its link in (a fork with `origin` and `upstream`:
  both repos' PRs and issues, each row starting with its `owner/repo`, which you can type too: `#upstream 42`); `/` at the start
  of a line, a prompt template, its text in place with the cursor where its `{{prompt}}` was, then the agent's own:
  your commands, its skills, Claude Code's installed plugins' (`/<plugin>:<name>`) and its built-in ones (`/compact`,
  *built-in*). ↑↓, ⏎ or ⇥ picks, Esc
  closes it and keeps what you typed (so claude's own `/commands` still go as typed). Send later's box, the Board's to-dos
  and Laki AI's box (`#` and `/` only) have it too;
- the mic starts macOS dictation (or press Fn twice). Its ⌄ says where the microphone and languages are picked
  (System Settings › Keyboard › Dictation) and opens it, and *Voice settings…* opens Settings › Voice (macOS dictation
  or Laki's cloud speech to text). With Settings › Voice on *Cloud*, the mic records instead: a
  click, talk, a click again (or hold Fn) and the text is typed where the cursor is;
- *Template* (once you have one in Settings → *Prompt templates* or in the project's settings; the project's come
  first): the prompt goes in its `{{prompt}}`; the box below shows what the agent will get;
- the agent picker lists each profile with what's left of its plan after its name (Claude Code, Codex, Antigravity and
  Grok, the profile's account: *62% of week*, its tightest window; at 10% or under, in the warning color with its reset,
  *4% · resets 14:20*), as Laki last read it, again each time the page comes back into focus (*· as of 0:50* when
  they're the agent's own and older than 20 minutes). Nothing there: no plan
  limits Laki reads, or not signed in (its tooltip says which);
- the clock beside the send button: when the agent starts. *Now* (each time the page opens); *Pick date & time*; or
  *After usage limit resets* (claude and codex, the profile's account: the soonest reset of a window at Settings'
  *Plan limit at*, else the 5-hour one's, read again until it comes). The chip says *Starts Fri 16 Oct 09:00*, the
  button *Schedule*: the workspace is made now (worktree, setup), only the agent waits, its row with a clock and *Starts
  …*. Its ⋯ (and its page) has *Start now*, *Change time…* and *Cancel delayed start* (the workspace stays, no agent). A
  notification says when it starts (late, if Laki was closed then). Laki's daemon must be running at that time; it
  doesn't reserve plan usage. Not in a codespace;
- *Race* (an agent, in a worktree): ＋ adds other presets; each gets a worktree of its own (named
  `<name>-<preset>`) on the same prompt, all from one commit of the base, whatever lands on it meanwhile, and Compare
  opens (also in a race workspace's menu and ⌘K). Compare shows that commit and how far the base has gone since, and
  each one's status, its Done check (*Check now* when it has none), its turns' time, cost, diff size, last answer and
  changed files, those only it changed first (a click opens a file's diff under it). A ✓ marks the only check that
  passed, the least time and the least cost, once every agent is done; Laki never picks one. *Open* goes to it, *Keep this one* archives the
  others (*Undo* in the message brings them back);
- *Ask me first* (the ? beside the agent picker, ⌥⏎) has Laki AI read the task and the project's memory and ask up to
  three questions it leaves open, each with a few choices and *You decide*. What you pick goes after the prompt as
  *Answers* (`- Count per: user`); *You decide* adds nothing. It never runs on its own, costs a call (AI page › Calls),
  and is off until Laki AI is set up. Start works any time, answered or not; *Nothing to ask* means the task is clear.
- *Council* (the people icon beside it) has two other Claude or Codex profiles of yours read the task, read-only (no
  tools), and puts three lines above Start: what they agree with, doubt and would change, each named. It costs two
  calls on those profiles' plans, writes nothing, and Start never waits on it; changing the task's words takes it away.
- *Improve my prompt* (✨ in the prompt box, here and in the Reader's) has Laki AI rewrite a rough draft into a clear,
  specific prompt with what it knows: in the Reader, the chat so far (files, decisions, the plan), and the project's
  memory. The new text goes back in the box for you to read; it's never sent on its own. *Prompt improved · Restore*
  (or ⌘Z) brings yours back; a second click or Esc stops it, and so does typing. Your `@` mentions, links, code and
  `{{variables}}` stay as written, and pasted pictures stay attached. It costs a call (AI page › Calls).
- ⌘⏎ creates it. Meanwhile a line under the page says what's happening (the worktree, then the files and the agent)
  and for how long, *Create* spins, and the sidebar shows its row, *creating…*, where it will be. Esc closes the
  page; it goes on there.
  A setup script that fails doesn't stop the agent; its tab says so (*Setup ended with code 1*, with its last lines) and the row
  has a mark, till *Run setup again* works or you *Dismiss* it; *Tell the agent* sends it the code and those lines. Whoever
  started the workspace hears of it too, once each time: its bot, the agent that leads it, or you (a notification, your phone).
A project nobody has made a workspace in yet offers three first tasks under the empty box (*Explain this project*, *Fix one small thing*,
*Add one test*): a click puts it in the box, for you to edit and send.

**A screenshot to an agent**: Laki's mark in the menu bar has *Screenshot Area…* (drag over what you
want, or Space and a click for a window; Esc cancels) and *Screenshot Screen* (with more than one screen, a submenu
of them, the one you're on first; the bubbles' *Whole screen* asks the same with a menu at the pointer). A small window
opens over the others to draw on it: *Crop* (C), *Arrow* (A), *Text* (T: click, type, Enter), *Rectangle* (R) and
*Pen* (P), in red, orange, yellow, green, blue or white (1–6), ⌘Z undoes; the box under it says what the agent should
do with it. *Add to prompt* (⌘⏎) opens the new-workspace page with the picture and that note in the prompt: pick the
project and agent, ⌘⏎. Esc drops it. macOS asks once for Screen Recording for Laki.

**⌘K palette:** jump to any workspace or tab, open a project's page, a scheduled task or a workflow by its name (*Go to*, as
you type), or run any action. With nothing typed it starts with what the
workspace in front needs (*For <workspace>*: answer its agent, *Fix CI*, *Resolve conflicts*, *Merge #n* when green,
*Ship* when it has changes and no PR, *Review changes* when its agent is done), then *Needs you* (every other tab
waiting or done), *Recent* (the workspaces you last opened, from anywhere: the sidebar, ⌘J, a notification, a link;
then what you last picked here), *Workspaces* (each with what it's at, in words), *Tabs* and *Actions*. Typing matches
everything, under the same headings; where you've been lately breaks ties. ⇥ on a workspace or a tab lists its own actions (its ⋯ menu) right there, filtered
as you type; Esc or ⇧⇥ goes back. In a window 720px wide or more, a preview beside the list shows the highlighted
item: a workspace's agents and how long each has run, its plan, PR, diff and next step, and what its agent said last;
an action's words, key and the workspace it acts on. → at the end of the typed text (or ⇥ on an item with no actions)
goes to its buttons (*Open*, *Changes*, *Ship*, *All actions*) and Esc back to the box; ⇥ opens actions at any width. A private workspace in Recording mode shows none.

**Status**

| glyph | meaning |
|---|---|
| spinner | running |
| ◆ | waiting for you (permission prompt) |
| ● | finished while you weren't looking; clears when you look |
| ○ | idle |
| ◷ | usage limit (it types `continue` after the reset) |
| ✓ / ✖ | process ended (ok / failed) |

A workspace shows its most urgent tab. A terminal that waits or finishes while off screen sends a macOS
notification; click it to jump there. Settings › General picks which (waiting, finished, usage limit) and the
sound, or turns them off; a workspace's or tab's menu mutes just it, and a project's ⋯ › *Mute project* mutes all its
workspaces (ones made later too: no notifications, sounds, cards, phone pushes, floating bubbles, island cards or Needs you
count, and the talk pill doesn't offer them; a muted mark by its name). A window an agent there opened still waits for its answer. A workspace a bot starts is muted for you while the bot follows it, but for what the bot can't answer (Bots, below). The Dock icon counts the tabs that wait
for you or finished while you looked away, and each bot that asks you (muted ones aside); so does Laki's mark in the menu bar, whose menu lists
those tabs (waiting first, with what they ask): a click opens one. Its *New Workspace…* opens the new-workspace page in a
small window of its own over the app you're in, as the bubbles' + does; *Open Laki* shows the global hotkey beside it,
and *Screenshot to Laki AI* (on by default) has its item there with its keys.
Settings › General › *Inbox from any app* (macOS, off until you turn it on; ⌥⌘I suggested) opens the same Inbox by a key,
the keyboard in it: 1 to 9 answer, Esc or the key again closes it and you're back in the app you were in, Laki's window not
brought up. It works with *Menu bar click* at *Menu* too; with the icon hidden or under the notch it opens at the top right.

Settings › General › *Menu bar click* (macOS): *Menu* (the menu above) or *Inbox*: a click opens a panel under the icon
with every agent waiting on you, oldest first, its question and its choices (1–9 picks one, *Open tab* goes there; an
edit's diff, a *don't ask again* choice's rule, in the warning color when it's broad, and a command's *?* as on the
cards on screen), each bot that asks you (one row, its choices; *Open its chat* for the rest),
then the workflow runs that ask you (a confirm by a click only), what's at work and what just finished, each with *Reply* (a line to that agent, sent without bringing up Laki's
window; a mic too with Settings › Voice › Cloud or Local Whisper) and *Peek* (its last answer in a line, 240 characters
at most with anything shaped like a secret masked, and the five files it changed most, there in the card; the island's
finished card has it too; none for a private project's in Recording mode), its changed files with a line of what changed in
the first three (secrets masked, none with *What a push says* past *Everything*), and a *New task…* box (the quick bar with what you typed).
A finished turn that touched a sign-in, a migration, a lock file or deleted a lot shows its riskiest changed line on the
card, here and on the island, with why before it (*auth*, *migration*, *deletes*, *lockfile*): one line, 90 characters at
most, secrets masked. A click opens that file in Changes. It's a guess by the file's name and the line's words, to say where to
look first; none with *What a push says* past *Everything*. Read out (Settings › Voice), a finish says it too: *Look at
session.ts, auth: added …*.
*Risk Hold* (Settings › Notifications › *Hold a finished turn that adds a line with one of these*: `DROP TABLE`, `rm -rf`, a
phrase a line) asks *Keep* or *Undo turn* before it says the turn is done (Claude Code and Codex); a test's file never counts.
It also waits in Needs you, the Board's *Answer* and over the Ship sheet's files: the line it adds, *Open the line* (the Review tab, there), *Keep* and
*Undo turn*. Closing the card keeps it held. Your phone, Telegram and Slack get it too, with *Keep*; *Undo turn* is the Mac's (or a
device with full access).
↑ and ↓ pick a card (ringed in the accent): 1–9, E (*?*), R (*Reply*), ⏎ (*Open tab*) and Esc go to it. Over them,
*Quiet*: *30m* or *1h* of Do not disturb, *End* while it's on; with two plain permission asks or more, *Allow N safe*
(the ones Needs you's *Allow all* would take: a plain yes, nothing risky, none with a secret, none outside its worktree unless
it's sandboxed, never an *always* choice; each checked again as you click); with four cards or more, a *Filter* field
(by name and words). It closes as you click elsewhere or press Esc. A right click still opens the menu. Private workspaces stay out of it in Recording mode.
**Drop on the menu bar icon** (macOS): drag text, files or pictures onto Laki's mark (it gets a frame while you hold
them over it) and let go: the quick bar opens with them, and nothing goes until you press ⏎. Text comes quoted (4,000
characters at most, secrets masked); a picture comes in as a picture; a file inside one of your projects as its path
there; a plain-text file outside them (under 100 KB) as its text. Anything else (a folder outside, a binary, a big
file): a notification says it can't go to an agent: copy it into the project first. While Touch ID asks or an agent's
Allow card is up, drops do nothing.
Laki's Dock icon has a menu too (right click, or a long click): *New Task…*, up to five agents waiting (a click shows that tab; never a private workspace in Recording mode), and *Quiet for an Hour* or *End Quiet*. Its recent items are the projects you opened: one there, or a folder opened with Laki, goes to that project's workspace you had open (a folder that isn't a project is added). Settings › General › *Menu bar icon* hides the mark. Its *Show state* (on) shapes the mark by how things stand: its outline when nothing runs, a dot under it while an agent works, filled when one needs you, a bar under it (and ! beside the count) when one is blocked by a plan limit or an error; hover it for the same in words. With *Turn timers* on (Settings › Layout), a
working tab and its workspace show how long the turn has gone (`42s`, `12m`, `1h 5m`). Follow-ups queued with `laki send` show as `+n`.
**A message while it works**: Claude Code and Codex take a follow-up mid-turn, so yours goes to them at once, from the
Reader, the voice window, the quick bar, Needs you, a draft, a review, Slack or Telegram; the turn goes on. The Reader
says *Delivered: Claude Code gets to it later* till the agent took it in (*Read*, once Claude's chat says so). Nothing is
typed into a permission prompt: what you send meanwhile waits and goes in right after your answer, in order. Settings ›
Agents & profiles › *Send at once if the agent supports it* turns it off; a profile's *Send into the running turn* wins.
With other agents, or at a plan limit, asleep or over a spend cap, *Send* reads *Queue*, with a clock, and its tooltip why.
**The queue** is Laki's: the agent hasn't got what's in it yet. While a tab has follow-ups waiting, a strip under its
terminal lists them (*In Laki's queue for claude · 2 · it goes as this turn ends*): ✎ edits one in place (⌘⏎ saves, Esc cancels), ✕ removes it (with Undo), its handle drags it
into another place, or merged (*Merge all*, *Merge with the one above* on a row: your own messages, a blank line between, one turn for them; a /command or a ! line never; Undo in the toast); *Stop and send* stops the turn under way (Esc) and types the first (*Send now* with no turn to stop);
*Clear* drops them all. With two or more waiting under a Claude Code or Codex turn, *Send all 3* types them all into that
turn as one message: it goes on with them, nothing is stopped. It's off while one is a `/command` or a `!` line: that goes
on its own, as the turn ends.
**A new session from an agent**: in a Claude Code tab, `/laki:new <the task> with codex` (or claude, gemini, grok,
opencode; none named: claude) has the agent write the task up as a prompt and start it in a new workspace of this
project (`laki new .`), with that agent; it doesn't do the task itself. Laki gives its Claude Code tabs this command
through a plugin of its own (`--plugin-dir`, nothing written to `~/.claude`); other agents with the laki skill
installed (Settings › Agent skill) take `/laki:new …` in a prompt the same way. Not in SSH hosts' tabs.
`/laki:extension <what it shows or does>`, from the same plugin, makes or changes a Laki extension: the extension
creator's guide. Only you start it (Claude never runs it on its own), and the `laki widget` commands that only read
(`ls`, `kit`, `check`, `what`, `logs`, `render`, `events`, `tools`) run without asking; making, linking, setting or
turning one on asks you in Claude's prompt first. `/laki:orchestrate <the work>` splits work across several agents in
parallel, a workspace each, and coordinates them to one result (the orchestrator skill's guide); only you start it,
and its `laki` commands (`ls`, `new`, `tab`, `send`, `screen`, `diff`, `progress`) run without asking.

A workspace an agent started (`laki new`, `/laki:new`, `/laki:orchestrate`) says *Created by @lead* in the status bar
(the tab's `laki name`, else its name; a click goes to that tab), in Info and in `laki ls`. It follows the open tab: one
a bot or another agent opened names that one, in a workspace of yours too (Info: *tab by*). A workspace you started
yourself can join one later: its ⋯ › *Make it a worker of…* picks an agent tab (those with workers first), and that
agent is told once that it joined; *Detach from its lead* lets it go (`laki worker attach <ws> --lead <tab|@name>`,
`laki worker detach <ws>`). One you gave to a bot says *Followed by Reviewer* there instead: a click opens a menu with the
bot's chat, *Take back* and who made it. Not one that has a lead already, nor a lead under its own worker. The tab that started
them shows a workers dock under its terminal: folded, one line (*3 workers · 1 needs you · 1 failed · 1 working*) and
any worker's question with its buttons; open, a row per worker with its state, its progress and last line, and *Open*.
A failed one (its agent ended or failed, or its Done check still fails) stays until you clear it with ×. Its head
also says what their agents spent (*· $1.75*, at API prices) and, when there are some, three buttons, each asking
first: *Allow N safe* (their plain permission asks: none risky or with a secret in it, none outside the worktree without a sandbox, none
whose first choice would always allow; it names each), *Archive N done* (the finished ones with nothing uncommitted:
one with changes stays and is named; Undo brings them back) and *Stop all (N)* (Esc to each turn under way).
A worker that can't go on tells its lead once, in the lead's own chat (queued for its turn's end), what happened and
the next step: its plan limit (`laki send <ws> "continue"` after the reset, or another agent), a failed turn (when
*Continue after an error* won't send continue itself), its process gone mid-turn, silent or retrying an API error for
10 minutes, or a background task still running 20 minutes after its turn ended. The worker's dock row says *stuck:*
and why, and `laki wait` on it ends with a *stuck* line (exit 2), so the lead doesn't wait for nothing. A Stop you
pressed, a clean end or a tab you closed never counts; a restart doesn't say it again.

A Claude Code agent team's lead whose turn ends while its teammates still work stays working, *team 2/3 working* on
its row and in Reader, until the last teammate is idle (or 20 minutes): `laki wait`, a workflow's step and the done
notice wait for the whole team.

With *Progress on tabs* on (Settings › Terminal), Claude and Codex tabs started from then on are told to report how
far along their task is every 20–30 seconds (`laki progress 40 "writing tests"`; Claude may run it without asking):
the tab shows `40%` over a bar, its tooltip what they're on, until its next prompt. Any agent can report its plan as
steps instead (`laki progress --step done:Read --step active:Parse --step todo:Ship`, or `laki_progress`'s `steps`, 12 at
most: done, active, todo or skip): a row of dots on its tab, in the Reader and on its Board card, each step's title on
hover; a click puts *About step N (its title):* in the Reader's box. Claude's own to-do list shows the same way. *Show progress* puts it on the tab,
in the sidebar (the workspace's row: `40%`, a line under it, or both) or both. Other agents get `LAKI_PROGRESS=1`
and report through the laki skill (Settings › Agent skill) or MCP's `laki_progress`.

**The rail**, like Slack's: a narrow rail on the left with *Projects*, *Board*, *Schedule* (a red dot: a run failed),
*Specs*, *Flows*, *My Desk*, *Terminal* and *Browser*, the kinds each with a count of their tabs that need you (or a dot while one works), and
*AI* (when it's on) over *Settings* at its bottom (icons only and a narrow rail to start: Settings › Layout › Rail › *Labels* puts the words under them;
*Terminals* or *Browsers* off: no button, and that project is in Projects' list). With labels on and more pages turned
on than fit, the least used (To-dos, Calendar, then Flows, Specs, Board) go into a ⋯ *More* menu on the rail. A new
install's rail is Projects, Schedule, Workflows, My Desk, Notes, Terminal and *More* (Board, Browser), Schedule red, My
Desk lime and AI pink. *Hide the rail* (its right click, Settings › Layout › Rail) gives its column to the page:
the pointer at the window's left edge slides it out over the page, and it goes as the pointer leaves; the edge counts
what needs you meanwhile, and the pin at its foot docks it again. *Sidebar on the right* (Settings › Layout › Rail)
puts the rail and the sidebar at the window's right edge and the side panel at the page's left, mirrored (the resize
handles too; a hidden rail comes out from the right edge), at once: agents, terminals and the Preview go on as they
were. The traffic lights stay at the top left (a phone's drawer stays on the left). Settings ›
Appearance › Rail › *Its buttons* picks which show (the others go into ⋯ *More*) and, dragged, their order; a right
click on a rail button gives its icon a color (a row of swatches; the first takes it off) or puts it into *More*, and *More*'s *Show them all on the rail* brings them back. Board and Schedule are pages
over the list (only the rail stays); a page's rail button clicked again keeps you on it, where you were in it (the bot,
the spec, the Settings section), and Projects, Esc or Close leave it (without the rail, the status bar's buttons and
⌘, still open and close their page); Video, Meme and Timer stay at the list's bottom, under its ⋯ (a video playing or a
timer running shows its own button there). The
list shows the kind you pick, and its rail button goes back to the last workspace you had there.
A workspace you go to some other way (⌘J, ⌘K, a notification, a link) shows its kind; ⌘↑/⌘↓ stay in the list, and the
filter looks through every kind. Below a line, up to 5 workspaces, terminals or browsers you pinned there (a
workspace's menu › *Pin to the rail*): their initials in their color (a terminal's or browser's icon), with a count when
one needs you and a dot while it works; a click opens it, a right click its menu (a pinned one isn't lit while open: its kind's button is).
A pinned one's count and dot are its own: its kind's button (Projects, Terminals, Bots) counts only the ones not pinned.
Specs and brainstorms pin there too (the pin in an open one's header, or a right click on it in the list), counted in
the same 5. A phone always has one sidebar.

**The sidebar's style** (Settings › Layout › Sidebar): *Compact* (a short line: the state and the name),
*Default* (the marks: PR, its author, timers), *Extended* (a second line: the branch, what the agent is doing, its
progress, the PR's title, the diff; a hover shows its ⋯ in a place kept for it, so nothing moves), *Words* (one PR
pill, `#42 ✓`, for the marks, and a second line that says the one thing that matters most: *Asks: <its question>*,
*CI failing · <check>*, *Conflicts with main*, *Changes requested by <who>*, *Working 2m*, *Done · +38 −4 · not
looked at*, *Ready to merge*, else the branch), *Cards* (a card each, with the agent's last answer) or *Status* (the row's edge
in its state's color: working, waiting, done, a limit; a thin line under it fills with the agent's reported progress,
or sweeps along while it works without one). *Icon size* sets the PR
mark, its author's picture and the other marks to one size.

### Extensions

Extensions (`laki ext` or `laki widget` in the CLI, `widget.json` on disk: one and the same) are small live pages. The SDK, in one page:
[extensions.md](extensions.md).

Settings › Extensions lists them: a search finds one by its name, id, place or project, and one that needs a look (its
last fetch failed, a setting it needs is empty, its log has an error from the last hour) is first in its group, with a
red dot. ⌘K has *UI kit*, *Icons*, *What an extension can do* and *New extension from a starter…* too.

Where each one shows is its own (Settings › Extensions › the extension: *Sidebar*, *Top bar*, *Status bar*, *Rail*,
*Sidebar foot*, *⋯ menu*, *My Desk*, *Side panel* or *Workspace rows*, one or several): the sidebar's grid (the default), the top
bar left of its buttons, the status bar's right end, a tab of the side panel (⌥⌘B), or a mark on each workspace's row
(a per-workspace one: its count for that workspace, its tip on hover); the
bars are a line high, as wide as its cells across. On the rail (among its icons; with no rail, at the status bar's start)
or at the status bar's start (beside the ⋯ of Video, Meme and Timer) it's a button: its icon (one of Laki's or an emoji), its label,
a badge with a count and a tooltip, which its fetch keeps up to date in the background, and a click that runs one of
its actions (none: its full view, or a fetch now). In the *⋯ menu* (the foot's, with Video, Meme and Timer) it's an item: its icon, label and badge, the same click. One with no preview of its own is a button wherever it sits. In the sidebar they sit at the bottom, above its buttons, in a grid 4 cells across (a cell is 64 px tall, or
half that: ½, a thin line, like a row of links as plain words with a rule between them, wrapping when they don't fit),
plain values on the sidebar (no tiles; Settings › Extensions turns them on and off). A click on one opens its full view in a dialog, small, medium or large (its *view* in
Settings › Extensions: large for wide tables; ↻ fetches now, the sliders its settings).
Links open in the browser; an extension's buttons can run commands its `widget.json` names (*Review in Laki*). Its
actions can also show up where you work: in ⌘K (*<its name>: <action>*), a workspace's ⋯ and right click, a tab's
right click, a file's right click in Files (by its kinds of file: *Explain this file*, or an opener that shows the
file in its full view), a shortcut of its own (with ⌥ or ⌃), and the *Insert* menu wherever you type for an agent: the new-workspace page,
Laki AI's box, the Reader's, a bot's chat and Send later's message (its text at the cursor). One may ask you something first, or ask you to confirm; what it prints can go into the prompt (the box,
else the workspace's agent's: the Reader's box while you see that, else its terminal's; not sent, and never into the menu of a question). While one
runs, a toast in the bottom right says so (and the button waits); what it prints decides what shows after: a line as
a toast, or JSON with `toast` and `modal` (a dialog with a title, text and up to 4 buttons, each running another of
its actions, opening a link or closing it; none: OK). An extension's page can do the same from its script:
`laki.toast(text)`, `laki.modal({ title, text, buttons })`.

Each extension is a folder: `widget.json` (its name, size in cells, settings, how often it fetches, and the command
or JS script that fetches its data, as JSON) and `widget.html` (what the tile shows and what the full view shows).
The fetch and the buttons' commands run in the extension's folder, so they can run its own scripts in any language:
`sh fetch.sh`, `python3 fetch.py`; each setting comes as `$WIDGET_<NAME>`, all of them as JSON in
`$LAKI_WIDGET_CONFIG`.
Laki looks in `<data>/widgets/` and the folders you add in Settings › Extensions; *Reload extensions* reads them again,
no restart. An extension fetches when it's turned on, when its settings change, and every few minutes (its own
*Fetch every*) while the app is open; what it fetched last is kept in `<data>/widget-data/<id>.json`, with your
settings. A failed fetch keeps the last data and shows a red dot (its tooltip, and Settings › Extensions, say why:
what the command printed last, or what the script threw).

An extension's settings each have a kind: text, a number, an on/off, one of a few choices, a list (logins, labels:
typed as chips, Enter or a comma after each), or a secret (a token: a password box, *Set: type to replace* once it has
one, *Clear*; kept apart, in the Keychain (else `<data>/widget-secrets.json`), and given only to its fetch and actions, never to its page,
the app or MCP).

*Working hours* (Settings › Extensions › *Fetch only*): when extensions fetch on their own, in plain English: `9am-9pm
weekdays`, `8:00 to 18:30 except fri`, `9am-6pm, no weekends`, `noon-6`, `10pm-6am` (overnight). Outside them nothing fetches until they start again;
*Fetch now* and a change of settings still do. Empty: any time the app is open. An extension's own *Working hours*
(its page's *Updates*) win over these for it; `always` fetches it at any hour.

On an extension's page, *Places* draws a small Laki window with where it shows lit (the place under the mouse
brighter); the head's *On* / *Off* says whether it runs, a click turns it off (or on, after showing what it runs).
*Preview* is its small view in its place; its *Full view* opens in a window over Laki when you click it. A
per-workspace one shows the selected workspace's, and can read that workspace's facts (its PR, its changed files, the
diff, its commits, its agents) without a git or gh call of its own, fetched again as they change; an extension can
also hand the workspace's agent a message, which the app shows and asks you about first (docs/extensions.md).

Every extension starts off: turn it on in Settings › Extensions. None come with Laki: make one from a starter, or
ask Laki AI for one.

A **right click** on any extension (a sidebar cell, a rail or sidebar-foot button, a My Desk tile's head) has the same
menu: Fetch now, Inspect, Logs, Edit, turn it on or off, *Show in ›* (its places, ticked), *Size ›* for a cell, *Edit
with Laki AI* (one of yours), *Remix* and *Delete…* (to the trash, with Undo; not a repo's).

Each extension has a **page of its own**: a click on its row in Settings › Extensions (or ⚙ in its full view, *Edit*
on a My Desk tile or in its right click). It shows how it looks where it sits, and its full view, either live or with **made-up data**
(*Sample*: what its `widget.json` gives as `sample`, so you see it before it ever runs; every one with a fetch has
one), its settings under them, and Laki AI's chat beside them: say what to change and it rewrites the extension (one
of yours, in Laki's folder), the preview showing each version; one that's on stays on (a new one is saved off until you
turn it on). The crumb at the top,
or Esc, goes back where you came from (Settings, My Desk).

*Edit* at its top goes to its settings, lit. Its **Data** tab says where the data comes from (its fetch, a text, a
file, a URL), shows the data, and its examples (its sample and each `fixtures/*.json`: *Show it with this*); the
preview's *Sample* picks one. Its **Files** tab edits its files: *Edit*, then *Save* or ⌘S (JSON is checked first, it
reloads at once, and *Undo* in its head keeps the version before). A repo's: *Remix it…* there
makes a copy that's yours to change (`laki widget remix <id> [new-id]` too), with Laki AI on or off.
Settings › Extensions › *Icons* shows every icon an extension can name, with a search; a click copies the name.

To make one: Settings › Extensions › *Yours* › **New ▾**: *From a starter…* makes one on sample data and opens its
page; *With Laki AI…* opens a new extension's page with Laki AI's chat (below). Without Laki AI that page's *Copy the
prompt* gives any AI chat the whole format with what you typed;
save the files it gives you in `<data>/widgets/<id>/` and press *Reload extensions*. Or install the *Extension
creator* skill (Settings › Agent skill) and ask your agent ("an extension with my open issues"). An extension without a script is drawn inside the app; one whose page has a `<script>` runs in a
sandboxed frame that can't reach the app, nor the network unless you turn on its *Network access* (then its page may
fetch from and show images of the https sites you list, or of all; its data otherwise comes from its fetch, which always has the network).
Most draw with the **UI kit**: widget.json's `ui`, elements as JSON (stats, lists, tables, charts, forms, tabs…) that
follow the theme and fit any size; Settings › Extensions › *UI kit* shows each with its sample and its JSON to copy
(`laki widget kit` in a terminal), and its *What it can do*, *Typography*, *Colors* and *Icons*. `laki widget` lists, reloads, fetches and renders them.

One can also show nowhere and work **in the background** (*Show in › Nowhere*, `"place": "none"`): its fetch and its
event handlers run as any other's, and it speaks up with a notification (`{"notify": …}`), a toast, a dialog or a card on
your screen over every app (`{"alert": …}`, 5 a minute at most). `laki widget new --kind background` starts one.

Working on one of your own: `laki widget dev` in its folder links it (it's on, ahead of an installed one of the same
id, and every save reloads it and fetches it again; a file that doesn't read keeps the last good version running and
says why), then prints each fetch as it runs. Its page has tabs beside Overview: **Data** (its JSON; edit it and Apply,
or pick one of its `fixtures/*.json`, to see it with that data, *Sample data* on it until *Live*), **Runs** (the last
20 fetches and actions, why each ran, a click for its stderr), **Env** (what its fetch gets, tokens masked) and
**Files**, and **Check**. A right click on an extension opens it there (*Inspect*), and so does `laki://settings/widgets/<id>/inspect`.

Delete (its card's trash can, after you confirm) moves an extension to a trash, its settings, data, history, chat and secrets with it:
*Undo* in the toast puts it back, on or off as it was; `laki widget trash` lists the last 30 days' and `laki widget
restore <trash-id>` puts one back. An agent can't turn an extension on (`laki widget on` from its tab is refused; it
may move one, resize it and change a plain setting with `laki widget set`, never a secret, its source or network access),
`laki widget new` and `laki widget restore` from one make it off, `laki widget dev` from one leaves the folder's
extensions off and treats them as a repo's (on only after you look at what they run, off again as their files change,
never the on of an installed one they share an id with; your own `laki widget dev` of that folder makes it yours again),
and `laki widget action` from one asks you first.

To start one: Settings › Extensions › *New ▾* (a starter: a number, a list, a table, a chart, a note, a launcher, a
button, a form, a JS page, *Pull main*, *Context* (actions in ⌘K and the right-click menus) or one file; it runs at once on sample data, and its page opens), or `laki widget new
"Deploys" --kind table`. Its card's *Data* says where its data comes from: its fetch, a text you type (JSON, or a
Markdown note), a file, a URL, or *AI*: an agent finds it with your own MCP servers and sums it up, every hour (a
prompt such as *"What's new in #eng on Slack since yesterday: decisions, questions for me"*, the tools it may use
unasked, `mcp__slack`; Settings › Extensions › *Agent profile* picks which claude or codex profile runs it, each run in
Laki AI's Calls). Its buttons can ask Laki to start a workspace, send a prompt to the agent or Laki AI,
run a command in a terminal or open a page (`do`; Laki asks first); an action can be a prompt the agent answers
(`{ "ai": "Draft a reply to {{arg}}" }`, the answer in a dialog), and `notify` posts a notification when its data says
something new. *New ▾* makes one *With Laki AI* or *From a starter* (each shown on its sample data).
`laki widget check <id>` (its page's **Check**) says what's wrong: unknown keys (with a guess), places, actions, the
`ui` against its sample and fixtures, and its fetch run once. One file is an extension too: `prs.5m.sh`, run every
5 minutes, its name, place and settings in comment lines (`# <laki.place>status</laki.place>`).

An extension can be **per workspace** (`"scope": "workspace"` in its widget.json; the *This branch* and *Pull main*
starters are):
what it shows is about the selected workspace (its branch, PR, port, path), each workspace with its own data, fetched
while it's selected. With none selected (the Board, Scheduled tasks) it says *Select a workspace*. Its data goes when
the workspace is deleted and stays while it's archived. `--ws <workspace>` picks the instance for `laki widget run`,
`render`, `action` and `check`; its page has a workspace picker.

Extensions can answer what happens (`"on": { "turn.done": "an action" }` in widget.json: an agent's turn ending or
asking something, a PR's checks failing or passing, a merge, a new or archived workspace, a scheduled run, the app
opening, a ship, a workflow's end, a usage limit, a new tab, a port starting to listen): the action gets the event as
JSON on stdin. Your own events go out with `laki widget emit deploy.done '{"sha": "abc"}'` (`custom.deploy.done`, or
`custom.*` for all of them; an agent's runs an action only once you allow it, a fetch unasked), and `laki widget events` lists what was sent lately and what each reached. One can **stream** (`"stream": true`: its command runs all along,
each line of JSON it prints shown at once), and anything can put data in one with `laki widget push <id> '{"n": 3}'`
(a cron job, a git hook, CI).

**Tool calls**: `"gate": ["tool"]` sees each tool call Claude Code is about to make in a workspace (`{ gate, ws, tab,
tool, input }` on stdin): `{"ok": false, "why": …}` refuses it (Claude gets the why), `{"input": {…}}` changes its
input (Claude then asks you, showing the new one: Laki never allows a tool for you). Three seconds for all of them, then
the call goes; an error goes too. `"on": { "tool.call": "<action>" }` sees each one after the fact, for any use.

**Gates**: an extension's action with `"gate": ["ship", "merge", "archive"]` runs before Laki does that to a
workspace; `{"ok": false, "why": …}` holds it (*Not shipped*, with why), whatever its exit code, and you can *Do it
anyway* or ask the agent to fix it. Merge when green held waits for a push; `laki ship` and `laki archive` exit 1 with
the reasons (`--force`: yours, never an agent's). Its Settings card says *Can hold: ship, merge*.

**Somebody else's**: *New ▾* › *Install…* (`laki widget install`) takes one from GitHub (`owner/repo`, with `#tag` and `:folder`), an https Git
URL or a bundle (`x.laki-ext.tgz`). It stays off until you've seen what it runs. Its page's *Manage ▾* has *Check for update* (off again when what it
runs changed, with what's new shown first) and *Export bundle…* (one file to share, with no settings or secrets).

**Their sandbox**: a repo's extension, an installed one and one an agent linked run in a sandbox: their commands read none of your keys, sign-ins, browsers or Laki's data, and
write only in their own folder and temp files. One that needs more (an action that changes your code) says what it couldn't reach: *Sandbox* on its page turns it off. Yours
run as before; you can turn it on for one.

**An API with a token** (Linear, GitHub, Sentry) needs no script: a *URL* source's *Its request and answer* (its page's *Data* tab) has the method, the headers
(`Authorization: Bearer {{config.api_key}}`, a secret setting of its widget.json), a body and the path of the part to keep. The token goes to that host alone.

**From the repo**: a project's `.laki/extensions/` holds its team's extensions (`laki widget new "Deploys" --dir
.laki/extensions/deploys`, then commit it). They're listed under *From <project>* as `<project>.<id>`, off: turning one
on shows what it runs first, and a change in the repo turns it off again (*changed*) until you look. They show and run
only in that project's workspaces; their settings stay yours, on this Mac.

**Logs**, off until you turn them on (Settings › Extensions › *Keep logs for every extension*, or one's *Keep a log*):
Laki's lines about it, each run with how long it took and its exit code, and what it wrote to stderr (a line starting
`warn:` or `error:` gets that level), secrets masked. Its page's **Logs** tab follows them (filters, *Copy*, *Clear*,
*Show in Finder*); `laki widget logs <id> -f` does in a terminal, and `laki widget log <id> <text>` adds a line from a
script.

An extension's action can be a **tool for your agents** (`"tool"` on it in widget.json: what it does, its input, when
to ask): agents list them with `laki widget tools`, call one with `laki widget tool <id> <action> '<json>'` or through
MCP, and Laki shows you the command first (once per workspace, every time, or never, as the tool says). Settings ›
Extensions lists each tool and where you allowed it always, with *Revoke*.

With Laki AI on, *New ▾ › With Laki AI…* (⌘K *New extension…*) opens a **new extension's page**, Laki AI's chat on
its right: say what it should show, or pick a starter, and Laki AI writes it (it asks only what it can't tell
from what you said). The page then shows it as every extension's page does: its preview on sample data, its settings, its data,
runs, logs and files, with the chat still beside them. Its settings come first, with Remix, its folder, its log and
Delete beside its name; *Manage ▾* at the top right has the rest from any tab: Rename…, Edit settings, Edit files, Open
folder, Logs, Show in, Size, Remix, Delete. *Try it live* shows what it runs and runs it once, *Undo* takes
a change back, *Turn on* turns it on. *Remix* (a row's, any one's) makes a copy that's yours to change and opens its
page. Each extension's page keeps its own chat with Laki AI, apart from the AI page's.
Close the page while Laki AI builds and it goes on: Settings › Extensions › *Where you left off* (and a new
extension's chat) lists what you're making that isn't saved yet, or that it works on now; a click goes back to its
page, the trash can lets one go. You can start another meanwhile: Laki AI works in up to 4 chats at once.

To delete one, open it in Settings › Extensions and press the trash can: it goes to the trash for 30 days (above). A
repo's goes with its repo.

### Specs & Brainstorms

On unless Settings › General › *Pages* turns them off; then nothing of them shows. The editor (BlockNote, the diagrams)
loads only as the page opens. Agents read and write them with `laki plan` (and the *Specs & brainstorms* skill):
```bash
laki plan [.]                                   # this project's specs and brainstorms
laki plan read . brainstorm onboarding [file]   # README.md and its files, or one file
laki plan new . spec "CSV export" -             # a new one for you, its Markdown on stdin
laki plan write . brainstorm onboarding ideas.md - < ideas.md   # a file beside one; never README.md
laki plan edit . spec csv-export "- [ ] Add the button" "- [x] Add the button"   # change the spec itself: a text in it once, replaced
```

A **spec** is what you want built, written like a Notion page: headings, checklists, tables, code, images (paste or
drop them in), mentions (type `@` for a workspace, a PR, another spec or a bot: it's kept as a link, `@name`, so an agent
reading README.md gets its exact id; a click opens it) and diagrams (type `/` for the menu: flowchart, sequence, architecture, state, ER, class, swimlane, mind
map, tree, roadmap board, priority matrix, screen flow and wireframes, drawn in a full-screen editor; a board, a matrix
and a mind map start with their columns, quadrants and main idea). In the editor what you select has its tools in a bar over the drawing. An arrow's:
*Flip* turns it around, *start* and *end* pick what's drawn there (nothing, an arrow, a hollow arrow, a diamond, a
circle, one, many), *line* runs it stepped, straight or curved; drag its end onto another node or side to move it, and
the dot on its middle to move that segment (a double click puts it back). A selected node's row changes its shape,
fill and layer. A map of the whole diagram shows from 12 shapes on (its button, under the zoom, turns it on or off). *Tidy* lays every node out again along its arrows (*Tidy ↓* top down), ⌘Z and ⇧⌘Z undo and redo,
⌘D duplicates, ⌘A selects all; in a sequence ↑ and ↓ move a message earlier or later. *Import Mermaid* (or ⌘V of a `flowchart` on the
canvas) turns Mermaid text into shapes, beside what's there or in its place. *Copy Mermaid* and *Copy SVG*
(in read mode too) take it to GitHub, Notion, Figma or a slide. A node's *Link* (double click it)
points it at a workspace, a PR or a step of the spec's checklist (pick one, or paste a `laki://ws/…` link or a PR's
address): the drawing then shows its state under the label (working, asks you, idle, merged, open, failed, done), a
click opens it, and the diagram's head counts how many are done (*2 of 6 done*). A **brainstorm** is an idea to explore: write the idea, who it's for and
the constraints, then *Brainstorm with Laki AI* (Laki AI must be on, Settings › AI): it reads the brief and the
project's code and writes its options beside it (`ideas.md`, a clickable `prototype-<option>.html` per option, and its
mind map and diagrams as `<name>.diagram.json`: drawn like a spec's, each with *Edit* (the same editor) and a trash;
a Mermaid `.mmd` file is drawn too, a `.json` is a tree and a `.csv` a table),
which show under the brief as they come. *Turn into a Spec* makes a spec of it: the text, its pictures and diagrams (and the tables, data and prototypes you tick), with a
link back; the brainstorm stays, and the spec opens, ready to *Start*.

Each spec and brainstorm has its own chat with Laki AI, in a panel on its right (drag its left edge to make it 300 to 640 px wide, double-click for the default; the ✦ in its head shows and hides it;
a brainstorm's is open unless you hide it): ask for another option, a darker prototype, a diagram of the flow, or for
a change to the text itself: a section rewritten, steps added, what's missing found, a diagram drawn into it. The
buttons over its box ask the usual in a click (a spec: *What's missing?*, *Tighten it*, *Break into steps*, *Add a
diagram*; a brainstorm: *More options*, *Compare them*, *What next?*: a priority matrix and a roadmap, *Make it a
spec*). What Laki AI (or an agent, with `laki plan edit`) changes in the text shows in the editor at once, with
*Undo* on a bar over it until your next edit of your own; every drawing and attachment it didn't touch stays as it
was. A change that lands while you're typing asks *Load theirs* or *Keep mine*, and is never written over meanwhile.
The chat knows which one it's in: every ask carries
the text as it is then (edit it as you talk) and the names of its files, and it reads one (ideas.md, a prototype) when
it needs to, so "what do you think?" is about this one. *New chat*
starts over. A chat unused for 12 hours ends: what was said stays to read, and what you type next starts a new chat;
*Continue it* takes the old one up again (Claude and Codex go on with their session while they still have it). Laki AI
works on one ask per chat, in up to 4 chats at once.

*New* ▾ starts a spec or a brainstorm, empty or from a template: its Markdown goes under the
title (the headings, a checklist of the steps you want, questions to answer). *Edit templates…*, at the menu's foot, lists them: a name, spec or brainstorm, the Markdown, saved as you type. Laki comes with two,
*Feature* (a spec: goal, context, steps, how to verify) and *Idea* (a brainstorm: the idea, who it's for, constraints,
questions); *The ones Laki comes with* puts them back.

They're on the rail's *Specs* (the status bar's start without the rail, ⌘K) for every project, and on a project's page,
its *Specs & Brainstorms* tab. The page is one list, newest first, each row with its kind (*spec* or *brainstorm*), its project,
when it changed and how many of its checklist's steps are ticked (*3/7 steps*: an agent implementing a spec ticks them as it goes): a filter, a project, *All* / *Specs* / *Brainstorms* (with their counts) and *New* ▾ over it. A click
opens one alone, the page's whole width, with the way back as breadcrumbs at the top (*Specs & Brainstorms › the
spec*). The ⤢ at the top (⌘⇧⏎) puts the
page alone in the window, without the sidebar; the width button beside it goes normal, wide, full. It saves as you type,
⌘S at once; Esc doesn't close it (the ✕ or another page does). A right click on text (here and anywhere in Laki's windows) has macOS's own menu: a misspelled word's fixes, Cut, Copy, Paste, Paste and Match Style, Select All; on selected text Look Up, Copy and Speech; its Writing Tools and Services too. In a terminal: Copy and Paste. In a
diagram's editor Esc does nothing, ⌘S saves, and *Close* asks before dropping changes. Each is a folder outside your repo and its worktrees,
`<data>/plans/<project>/specs|brainstorms/<name>/`: `spec.json` (the editor's), `README.md` (the same as Markdown,
written on each save: what agents read; a diagram is its nodes and edges, with its picture in `files/`) and the files
beside them. A README.md changed by someone else (an agent writing the file) since: the spec asks *Load it* or *Keep mine*; loading it keeps every drawing and attachment whose text is still there. A file you paste or drop goes in the spec's `files/`: a picture shows in the text, a PDF, video or sound is a row that opens in Laki with a click (another kind, or one too big: macOS's Quick Look).

To hand one to an agent: a spec's *Start* opens the new-workspace page with a prompt naming its README.md (pick the
agent, change the words, create); *Copy for a prompt* copies a line naming its README.md, to paste into any agent's
prompt. Agents with Laki's MCP server list, read and write them too
(`laki_plans`, `laki_plan_read`, `laki_plan_new`, `laki_plan_write`: never README.md or spec.json, your words).
A prototype runs in a sandboxed frame: no requests out, never the app or your files.

### Workflows

On unless Settings › General › *Pages* turns them off; the rail's *Flows* opens them (⌘K too). The page lists your
workflows and their runs, like Scheduled tasks; a click opens one, and the breadcrumbs go back. Esc doesn't close it:
it stays open while runs go (✕ does).

Groups: `group: Release` in a workflow's head puts it under that heading on the page; drag one onto a heading, fold
it, ⌘-click or ⇧-click several and turn them on or off (off: events and schedules don't start them) or move them, as
on Scheduled tasks. One an agent wrote, or that changed since you allowed it, moves only once you've saved it.

A workflow can start by itself on an event (*Starts on* in its settings, `on: pr.merged` in its file): any extension
event (not `tool.call`; a new artifact is `artifact.new`, a task an agent suggests `suggest.new`, a bot's *Done:* `bot.done`, its question `bot.asks`: [all of them](extensions.md)), or one of your own (`custom.deploy.done`, `laki widget emit`). The run goes in the event's workspace's project (`runs in: here`: in that workspace),
its task the event's name, its fields as `{{event.ws.branch}}`, `{{event.data.sha}}`. It doesn't start for an event
with no workspace, for one its own run sent (a workspace or tab it made too), for a workflow an agent wrote (until
you save it), or for an agent's event when it runs commands (a run or extension block), a webhook or outward actions (a new workspace or tab an agent made counts as its event); `laki widget
events` says why.

*Only when* (under *Starts on*; `only when:` lines after the head in the file) filters the events: each is a Case
branch's test on the event's fields, and every one must hold, e.g. `event.pr.draft equals "false"` or
`event.ws.branch matches "^(feat|fix)/"`. While a run an event started is going (or waiting its turn), another event
from the same workspace starts none, so a burst of `turn.done` or a second failed CI is one run, even when each run
gets a worktree of its own. A chain (one workflow's `flow.ended` starting another, whose end starts the first) stops
after three hops, and what a run does itself (its workspace, tabs, ship, archive, the archive when it's done) never starts
it again.

To try one without breaking CI, *Run* › *As if on an event*: *the last one* (the newest of that event Laki heard in
the project since it started) or *a sample* (its fields made up, in the workspace you pick). The sheet shows the
`{{event.…}}` variables it would get and each *Only when* test (✓ or ✗), and starts it the way the event would (a dry
run too). Its settings list the *Last 5 events* it heard: started (a click opens the run) or not, and why. A repo's
workflow that isn't allowed yet runs from the sheet (you're looking at it), never from `laki flow run --event`; a try
never counts as a skip or toward a pause.

The event's fields: every one has `event.event`, `event.at`, `event.ws.id`, `.name`, `.project`, `.branch`, `.pr`,
`event.tab.id`, `.name`, `.agent` when it's a tab's, and `event.from` when an extension, a tab or an agent sent it.
The `pr.*` events add `event.pr.number`, `.url`, `.title`, `.draft`; `pr.checks.failed` `event.failing` (a list of
name and url); `pr.review` `event.approved` and `event.changes`; `turn.done` `event.last` and `event.seconds`;
`flow.ended` `event.run`, `event.workflow.id`, `.name`, `event.status`, `event.why`; `custom.*` `event.data`, what
`laki widget emit` sent.

Some come from outside Laki. **`issue.labeled`**: someone labels an issue of one of your GitHub projects (Laki reads its
issue events once a minute while a workflow or an extension listens; a restart doesn't fire old ones, and the last of each event
is kept for *Run*'s *The last one*, its secrets masked):
`event.project`, `event.number`, `.title`, `.url`, `.label`, `.by`, `.body`. The same read gives any open PR's
**`pr.labeled`** and **`pr.unlabeled`** (`.label`) and **`pr.review_requested`** (`event.reviewer` or `event.team`;
`event.me` is true when it's you who's asked); **`pr.new_commits`** comes once a PR's head has stayed put for 5
minutes after a push (`event.branch`, `event.sha`). **`base.failed`** comes once when the default branch's CI goes
from passing to failing (its newest commit's latest run of a workflow failed), **`base.fixed`** once when it passes
again: `event.base.branch`, `.sha`, `.check` (the workflow that failed), `.title`, `.url`, `.pr` (the PR its title
names) and, on `base.failed`, `.log` (its failed log's last 4,000 characters, secrets masked); `only when:
event.base.check equals "CI"` picks one. The first read after a start only notes where it stands. A PR that has a workspace here sends its event as that workspace's,
so a workflow that runs `here` uses it. `except: @dependabot, @release-bot` on a workflow's head line skips events those
GitHub accounts made (`event.by`). **`webhook`**: a POST to one of Settings ›
Tunnels › *Webhooks* (a name and a secret each: GitHub's signature, Linear's, or for anything else
`X-Laki-Timestamp` and `X-Laki-Signature: sha256=<hex>`, the HMAC-SHA256 of the timestamp, a dot and the body with the
secret, so the secret never travels; one over 10 minutes old, or the same signature again within 10 minutes, runs nothing.
A new hook is *Signed only* (`hookAdd`'s `signed: false`, or unticking it, makes an old-style one that takes the
`X-Laki-Key` header alone, with `X-Laki-Timestamp` and `X-Laki-Id` if the sender can; its row says its key goes in every
request, and *Expose to the internet* asks you first while one is there); Settings shows a ready `curl` and `openssl`
example that signs one, as below): `event.name`, `event.event` (GitHub's `X-GitHub-Event`), `event.body` (the request's JSON). They run on a small
server of their own, never Laki's; *Expose to the internet* puts it, and only it, on a Cloudflare quick tunnel (its
address changes when it starts again) or Tailscale Funnel. Each hook's row says what its last request got (`202 · 2m ago`), or why it was refused (a bad signature, a copy, too many, a locked secret, safe mode), since Laki's daemon started, and how many were refused in the last hour, by reason. One refused for now (over 60 a minute: 429; safe mode: 503; both with `Retry-After`) isn't remembered as come, so the same delivery sent again is taken; after 30 failed checks in a minute a hook refuses everything until that minute ends. Their text is someone else's: put it in a prompt as quoted
context, and a run they start can't run commands, webhooks, extensions or an agent in bypass permissions. The
*Issue labelled → a workspace with an agent* template starts from one.
*While running* (under *Only when*; `while running: wait` or `restart` on the head line) says what happens to an event from a
workspace whose run is still going. Unset, it's skipped. *Start the newest one after it*: the last of them starts once that run
ends. *Stop it and start again*: the run is stopped for the new event, unless it already did something others see (a ship, a merge,
a webhook, a bot): then the event waits. *Last events* says what came of each.

```sh
SECRET='<the hook's secret>'
BODY='{"hello":"laki"}'
TS=$(date +%s)
SIG=$(printf '%s.%s' "$TS" "$BODY" | openssl dgst -sha256 -hmac "$SECRET" | awk '{print $NF}')
curl -sS -X POST '<its URL>' -H 'Content-Type: application/json' -H "X-Laki-Timestamp: $TS" -H "X-Laki-Signature: sha256=$SIG" --data "$BODY"
```

A **workflow** is a graph of blocks Laki runs for a task: agents think inside their blocks, and Laki decides what
happens between them. The blocks: *Agent* (a prompt to claude, codex or a preset, or one of Run ▾'s *agent actions*,
picked from the sidebar's *Agent actions* or in the block, `use: <its slug>` in the file; it waits for the turn to end; its *Session* can be *No tab: a consult* (`consult: yes`): one answer from that agent, which only reads the run's files, for a second opinion or a review),
*Run command* (`npm test`: ok or fail by its exit code; its `{{…}}` go in as environment variables, never as text the shell reads: write them bare or in double quotes, not single), *If / else* (two ways, by what a block said: contains, matches,
equals), *Case* (if / elsif / else: its branches in order, the first that holds wins, *else* last; each tests the case's
variable or one of its own, so *if the change is only specs → approve, else → a full review* is a Case on what an agent
answered: tell it to answer `only_specs` or `code`), *Ask you* (a question with buttons; words you add are `{{answer}}`; *No answer within* `2h` and *Then take* one of its options make it go on that way when no one answers by then, a safe one: check refuses one that leads to a PR, merge or archive; *Remind me before*, a notification, and a push with its choices with `phone: yes`. Its page counts down and says what it will pick), *Laki action* (open a PR, approve,
merge, the dev server, archive), *Wait* (for a time: *For* a length (`wait: for 2h`, 30 days at most), *Until* a time (`wait: until 18:00`: the next 18:00; `tomorrow 9am`, `2026-11-20 14:30`), or *Hours* (`wait: hours work`: until your working hours start, at once inside them; `hours off`: until they end; your days and hours are in the block's form, weekdays 09:00–18:00 unless set; both by the workflow's *Time zone of its waits* (`time zone: Europe/Kyiv` in the file), a scheduled task's own zone first, else this Mac's; the wait says both clocks when they differ); meanwhile the run holds no agent, tab, slot or budget, its timeline shows the wait hatched with its end, its row says *waiting until …* with *Continue now* and *Cancel*, a wait of more than a day is in the Schedule's calendar, a restart or a sleep past its time goes on at once, and a simulation skips it. Or until its PR's checks pass or fail; on a fail, `{{steps.<id>.log}}` is the end of up to three failed GitHub Actions logs, fenced and marked as the PR's own output, for the agent after it), *Save* (into the workspace's storage
folder, its Artifacts: text such as an agent's answer, a file or folder of the workspace, or a link such as its PR),
*AI call* (one prompt to a model on OpenRouter with Laki AI's key, no tools: a summary, a title, a pick; 5 minutes
at most; its cost among Laki AI's calls), *Bot* (with Bots on: `bot: Reviewer` asks that bot in its chat, as the
workflow's request, never your word, the run's values given to it as data; its answer is `{{steps.<id>.answer}}`, its
Outputs as an agent's; it counts in the bot's spend a day and the run's budget; a bot that is off, paused, gone or past
its spend a day fails it with why; one that asks you first holds the block, its timeout too, until you answer in its
chat; no *Tries again*), *Webhook* (a request to another system: POST unless changed, headers such as
`Authorization: Bearer {{env.MY_TOKEN}}` from Settings' or the project's env, never logged; the body is your text, a
workspace file, or else the run's variables as JSON; ok on 2xx, else error; 429 and 5xx are tried twice more, after
the server's Retry-After; all but GET carry an `idempotency-key`, the same when a try, a restart or *Try again* sends the
request again, so the other side can tell it from a new one: a header of that name you set wins), *AI decision* (a decision model on OpenRouter: Jev, GPT-6 Luna Decisions,
Microsoft-Decision-1, Perplexity Decider, Cloudflare Clef or any model id; it judges a state, JSON built from the run's
variables such as `{"messages": {{steps.<block>.answer}}}` (a bare `{{var}}` goes in as JSON when it is, in quotes
it's escaped), and answers yes/no, choice or score questions with probabilities: each answer is
`{{steps.<block>.<question>}}` with its `.p`; under *Sure from* (70%) the run asks you instead; the questions as cards
or as the API's JSON), *Show you* (a window over Laki with what the run made: HTML or Markdown, scrollable, with a
notification if you like; the run keeps it, to open again; *Files* of the workspace too, two pictures side by side with *before, after*; and a *Form*, a flat JSON Schema (`form: {"properties": {"size": {"enum": ["s", "m"]}}}` in the file): the run waits till you fill it in, and the blocks after it read `{{steps.<id>.json.size}}`) and *End*. A Case branch can also compare numbers (`>=
0.8`) or be a JS expression over the run's variables (`num('steps.triage.urgent.p') > 0.8 && vars.task`); an
expression or a *matches* that runs past 200 ms stops the run on that block, saying why. An AI call
takes a system prompt and a temperature, and asks for JSON when it names outputs. *Test it* under an AI call, AI
decision or Webhook sends it once with sample values: its exit, outputs and log, without a run. Variables carry results along:
`{{task}}`, `{{steps.plan.answer}}`, `{{steps.test.output}}`, `{{steps.hook.status}}`, `{{steps.ci.log}}` (a failed wait's CI logs), `{{pr.url}}`. An agent, AI
call, command or webhook can also name its **outputs** (`out: title, files`): the agent or model is asked to end with a
JSON object with those keys (a command or a response that prints one works too), and each becomes
`{{steps.<block>.<name>}}` for the blocks after it (a list stays JSON). When the next step depends on it, give an Agent,
AI call or Bot block an **output schema** instead (*Output schema (JSON)* in the inspector, `schema: {…}` on one line in
the file): a JSON Schema its answer must match. Start from *Triage decision*, *Review findings* or *Yes or no, with a
reason*, or paste your own; the variables it gives show under it as you edit: `{{steps.triage.json}}` is the whole
answer, `{{steps.triage.json.risk}}` one field of it, so an If / else tests `steps.triage.json.risk equals "high"` (a
true-or-false field is `"true"` or `"false"`: the editor says so when a test asks for *yes* or *no*, and the run's log
has the value each test saw). A For each gives each item's as `{{steps.loop.items[0].json.risk}}`, a called workflow its
last one as `{{steps.<its block>.json.risk}}`. A For each can run another workflow per item (*Run workflow* inside it): the
item goes in through its task or a value (`with task: {{item}}`), and each item's answer comes back as that item's. One that
merges, ships or approves needs *confirm: each* on that block and asks every time; one with a For each of its own can't run there. An
answer that doesn't match is asked for once more, told exactly what was wrong; a second wrong one takes the block's
*error* way, every mismatch in the run's log. Every loop needs a limit (*at most 3 times,
then…*) or an *Ask you* in it.

A Run command cut off by a restart of Laki (an update is one) isn't run again unasked: the run asks, with what was cut, after
how long and its last line: *Run it again*, *It’s done, go on* (its *ok* way) or *Stop the run*. One with tries again, or set to
*runs again by itself* (`after a restart: again`: a new Run command has it, for tests and builds), just runs again. One still
alive after a crash never gets a second beside it: *End it and run again*, or wait for its end.

*Tries again* (`retry: 2` in the file) on an Agent, Run command, AI call, AI decision or Extension block runs it again
when it fails, before it takes its *fail* or *error* way: 10 seconds after the first failure, a minute after each
later one. A flaky `npm test` or a 502 from OpenRouter then costs a wait, not the run. A Run command can try again
only on some exit codes (*Only on exit codes*, `retry on: 1, 75`). Its Outputs come from
what it prints, stdout and stderr together; *Outputs from: stdout only* (`out-from: stdout`) keeps what it says on stderr out. An agent's next try goes to the same tab, so it sees
what went wrong. The log says each one (*Tests: tries again (2 of 3) in 10 s: exit 1*); a try again isn't counted
against the block's *at most*, but an agent's is a turn.

When the agent in an Agent block stops to ask (a permission prompt), the run asks you too: its page shows the agent's
question with its choices as buttons (*1. Yes*, *2. Yes, and don't ask again*, *3. No*), *Open its tab* and *Stop
the run*; a pick answers it in the tab, and the run goes on. Answered in the tab instead, the run goes on by itself.
The tab's notification is the only one.

An Agent block can say how freely its agent acts (*How freely it acts*, `perm: acceptEdits` in the file), as the
new-workspace page does: *Auto mode*, *Accept edits*, *Plan mode* (codex: read only) or *Bypass permissions*, and
*Fast mode* (claude and codex). Unset, it takes the workflow's (its settings' *How freely its agents act*, `perm:` in
its head), else its profile's (Settings › Agents & profiles), else the agent's own, which asks first: an unattended run then waits at the first permission prompt. Blocks
that share a tab need the same mode, since the tab starts once (give one *A tab of its own*). A workflow with a block
that never asks (bypass permissions) is yours to start: an agent can't (Laki AI, `laki_workflow_run`, an agent's
event), and *Run* says which blocks.

An Agent block gives its turn an hour (*Timeout*, `timeout: 30` in minutes): past it, Laki presses Esc in its tab and
the block takes its *error* way. Time the run waits for you or for a usage limit doesn't count. An agent that prints
nothing for 10 minutes while it works gets one line typed into its tab (*Laki here: nothing printed for 10 minutes.
Finish this step, or say what is blocking you.*); silent 10 more, the run asks you: *Nudge again*, *Try again* (Esc,
then its prompt again), *Skip it* (on to its *next* with no answer) or *Stop the run*. A run stuck on any step (a webhook that fails, an answer
that never fits its schema) has *Pass this step over* under its buttons: pick the way it goes and, if you like, type what
it should have given; its log says it was you.

An AI decision's questions come in Jev's three kinds: *How true* (`noul`: yes or no, by how sure), *Choice* (one of
its options) and *Score* (graded with a rubric: one of its levels). Its *Ways out*: one line (*ok*, for a Case after
it), or *A line per answer of* one question: yes and no, each option of a choice, each level of a score (by its
number), each to its own block, and *error*. An AI call's *JSON mode* asks the model for one JSON object (on by itself
when it names outputs); an agent's tells it to end with one JSON object or list, and its answer is that JSON (bare in
an AI decision's state, `json('steps.<id>.answer')` in a Case's JS; none: its words, said in the log). A Show you or an End tells you in any of three ways, each a switch: *A window* (over the app; on by default for a Show
you, off for an End, whose window says how the run ended and what it says), *A popover in the corner* (a card at the
window's bottom right until you close it: *Show* opens it as the window, *Open the run*) and *A macOS notification*
(the workflow's name, how the run ended and what the End says (*What it says*, with variables; else its name); a click
opens the run). In the file: `modal: no` (a Show you) or `modal: yes` (an End), `popover: yes`, `notify: yes`. A failed
run notifies anyway, and Settings › General › *macOS notifications* turns them all off. *And on my phone* sends it to
your phone pushes too (Settings › Phone pushes: ntfy, Slack or a webhook; Settings › Telegram).

Each block has an **ID**, its `## id` in the file (on the canvas when it has its own name): change it in the block and
every arrow and `{{steps.<id>.…}}` follows. The sidebar's *{{ }} Variables* lists every variable a workflow has, the run's
and each block's, with what it holds; a click copies one, a drag drops it into a field. Your own variables are on top
of it: *This workflow's* (kept in its file, `var REPO: acme/web` lines) and *Every workflow's* (global, kept in Laki's
settings: a team name, a channel, a URL), each `{{vars.NAME}}` in any block; a workflow's own wins over a global one of
the same name. Laki AI works on the Workflows page too: in a workflow, ✦ (or the
chat button) opens its chat with the workflow in every ask (the file, your unsaved changes, which a window reload keeps too): ask it to add or change a
step, it writes the workflow, you read it and *Save*.

Seven templates come with Laki, under *Start from a template* (the page's main content until you have a workflow of your
own; *New workflow* ▾ › *From a template…* too): *Fix CI* (on `pr.checks.failed`, not on drafts: an agent fixes, pushes
and waits for CI, three tries, then it's yours), *Review a PR* (an agent in plan mode reviews the workspace's PR; you
approve it or post the review as a comment), *Feature to PR* (plan, you approve, build, tests with two retries, a PR, its
checks), *Triage an issue* (`inputs: issue:number`: what it is, how big, where to start, saved to Artifacts), *Nightly
dependency bumps* (bump, test, a PR: schedule it), *Release notes* (on `pr.merged`, saved to Artifacts) and *Issue
labelled → a workspace with an agent* (on `issue.labeled` with the label `laki`) and *Review requested → a review
workspace* (on `pr.review_requested` when it's you, bots skipped: an agent checks the PR out and reviews it in plan mode). A template
opens read only on the canvas; *Use this…* copies it into yours or a project's (its id `-2` when taken), and from then
on the copy is yours: change it, run it, and its `on:` starts it (untick *Start on events* to leave that line out). A
template never runs, starts on an event or a schedule, or saves itself; `laki flow ls` lists them as `template`.

*New workflow* ▾ makes one. *From scratch*: yours (any project) or a project's (in its repo,
`.laki/workflows/<id>.md`, to share with your team), from a start, an agent and an end (100 blocks at most). A
project's workflow that came with the repo (git brought it, or it changed since) is *not allowed*: events, schedules
and agents don't start it until you Save it in its editor or *Allow…* it (which shows the file). Its banner says the
event it starts on (*starts on `tab.new` once you allow it*), and that it changed when a pull or an agent's edit did;
an edit asks again, and an agent can't allow one. The first event or scheduled run it skips tells you once, with a
notification and a note (*Look…* opens it; you allow it there, never from the note), and again only when the file
changes; its row counts what it skipped since Laki started (*3 events skipped*).
Your own Start runs it, saying it's from the repo. *With
Laki AI…*: say what it should do; its chat asks you a few questions first (what starts it, its steps, where it routes,
how it tells you), then writes it, and the workflow opens as it's written. A row's ⋯ copies or deletes it; so does the
⋯ in a workflow's head. A deleted one goes to the trash for 30 days: *Undo* on the note brings it back, and so does
`laki flow restore <id>` (`laki flow trash` lists them). Each save keeps the file it replaces (the last 20): the head's
⋯ › *History…* shows them, newest first: *Changes* (the default) is what putting one back would change in the file as saved now, a changed command, agent prompt, `perm:`, `budget:` or `turns:` line marked, and how many of each said over it; *Whole* is the version itself; *Put this one back* saves one again. The sheet that asks you to allow a changed repo workflow marks the same lines.
Laki AI and your agents (the laki skill) write them too (*New workflow ▾ › With Laki AI…* opens a box to say what it should do, ⌘⏎ makes it): ask for one, read it, then *Save* it before it runs. Ask Laki AI to change only a workflow's settings (its budget, turns, at once, when done, Start's inputs and their defaults, a block's timeout, retries, model or effort) and it keeps running as before; a change to what it runs, says, sends or starts on waits for your *Save*. Laki AI changes a scheduled task the same way, when you ask: its times, prompt, agent, where it runs, workflow, time limit, what it keeps, when it tells you. For example: a plan
you approve, the build, tests until they pass (at most 3 fixes), a PR, CI until green. A workflow opens on a canvas: drag blocks, pick one to change it
on the right (its prompt, model, where each exit goes). The sidebar on the left has *Blocks* (a click adds one after the
picked block, else at the end; a drag onto the canvas drops it where you let go) and *Variables*. A block's right
click: *Add a block after it*, *Duplicate* or *Delete*. ⇧-click (or ⌘-click) picks several, and so does a box dragged
on the empty canvas; drag one of them to move them all. Zoom the canvas from 50% to 150% with ⌘ and the wheel (or a
pinch) or the capsule at its bottom left (−, its %, back to 100%, +, *Fit*). With the canvas clicked, Delete or ⌫ deletes what's picked,
⌘A picks every block and Esc none; ⌘D duplicates what's picked, with the ways between the copies, and ⌘C and ⌘V put it here or in another workflow (never the start;
a way to a block that wasn't copied goes); the arrow keys move what's picked (⇧: further), ⏎ lists the blocks and adds the one you choose in the middle of the view; ⌘Z undoes a change (a deletion too) and ⌘⇧Z redoes it while you aren't typing in a box (the two arrows in its head too). *File* shows the
same workflow as Markdown, the way agents write one (`laki_workflow_write`).

*Run* asks for a project and a task: Start's *Task* says whether it needs one (*Required*, `input: task` in the file),
takes one if given (*Optional*, `input: task?`) or asks for none (*None*, `input: none`: no Task box, for a workflow
that needs no words, such as a review of the workspace's PR). In a workspace you have, *Agent tab* picks one of its
agent tabs: the workflow's blocks of that agent (those in the run's session) go to that chat as it is, instead of a
new tab (a claude tab takes the claude blocks; others get tabs of their own). Each run works in a new worktree (a sidebar row, with a workflow mark), the
project's folder, or a workspace you have: a workspace's ⋯ (or right click) › *Run workflow ›* and ⌘K's *Run
workflow: <name>* start one there, for a PR to review or the CI of the branch you're on (`runs in: here` in its file:
it always needs one; `--ws <workspace>` on `laki flow run`, `.` for the tab's own). One run at a time in a workspace;
the run leaves it as it was, no workflow mark. Otherwise each run works in a new worktree or the
project's folder, with a new AI session or one shared with the workflow's earlier runs. Opening a PR, approving,
merging and archiving ask you first unless the block says not to; *Dry run* says them instead of doing them. A run
keeps the version it started with, so editing a workflow never moves one under way. Several run at once (*Runs at
once*, 3 unless changed); one started past that waits its turn, *queued*, with no workspace yet, and starts by
itself as one of them ends (20 can wait; the run's page says how many are ahead, *Run First* puts it next in line,
the newest one so marked first, and *Stop* takes it off). A run that's paused, waits for your answer or waits for a
time doesn't count against *Runs at once* (one whose agent is still at work does); once it goes on with none free, it's *waiting for a slot* and goes first
when one frees. A run
asks you before more agent turns than the workflow allows (30). Start can ask for more than the task: its *Inputs*
(`inputs: issue:number, base:branch=main, reviewer?, size:choice(s|m|l)=m` in the file: a name, `?` when it's
optional, a kind (text unless said, a number, a branch of the project, or one of a few choices) and `=` a default) are
fields in *Run*, `--set issue=1423` on `laki flow run`, and `{{inputs.issue}}` in any block. A scheduled task
(Schedule › New task › the agent picker's *Workflow*) starts one at its times, its prompt the run's task and its
inputs their defaults (one with a needed input without a default can't be scheduled); while that
run goes on, the next time is skipped. An *Extension* block (under *Outside Laki*) fetches one of your extensions
that's turned on, waits, and gives its data to the blocks after it: `{{steps.<id>.data}}` (JSON) and each field,
`{{steps.<id>.free_gb}}`; an off one, or a fetch that fails, takes its *error* way.

A run opens on the same canvas, lit where it is and where it went: the working block's gear turns and the arrow it took
flows, with what it asks you on top (also a notification),
its **decisions** (each block's exit and why: the agent's answer, the exit code, your pick) and its **state** (the
variables, how many times each block ran). *Log* shows all of it in order, the prompts sent, the agents' answers and
the commands' output folded under each line, with a filter and Copy. A run and its sessions link both ways: its
workspace's status bar (or an agent tab's it sent a prompt to) shows the run and its block, a click opens it; in the run,
an agent block's decision (or *open its session* with the block picked) opens its tab. The trash can deletes a run (one under way stops
first), after you confirm; its workspace and tabs stay. When a run ends done, the worktree it made is archived once nothing is left uncommitted
(Restore brings it back, its branch kept), so old runs don't fill the sidebar; one with changes, a failed or stopped
run's, a dry run's, and a workspace it was given stay, and the run's log says which. `when done: keep` (the workflow's settings,
*When a run is done*) keeps them all.

A budget (its settings' *Budget*, `budget: 60 min, $5` in the head, either part) caps a run's working time (not while
it waits for you, a usage limit or its turn in the queue) and what it costs: its AI calls and decisions, and its
Claude and Codex agents' turns, each turn's own (read from their chats, at API prices, as the cost meters: on a plan,
what it would have cost). Antigravity, Grok and OpenCode turns have no cost Laki can read: the run's *Cost* says *+ agents
not counted*, and the editor says so for a $ budget. Past either, it asks you, as 30 agent turns do: *Give it 30 min
more* (half its budget, this run only; the file stays) or *Stop the run*. A time budget lets an agent's turn under way
finish first (it asks at the next block); a $ budget asks during the turn as soon as it's past, the agent working on
until you pick: *Stop the run* stops its turn, and at twice the budget Laki stops the turn itself. *Run* takes
another for that run (`laki flow run … --budget "30 min, $2"`), and a run shows its turns, time and cost against them.
A dry run says its budget and never stops for it. An ended run's *Run again* (also its row's ⋯, `laki flow
again <run>`) starts a new one with its task and inputs on the workflow as it's saved now, the point when you fixed
the workflow. *Follow up* goes on in its agent's own chat instead: that tab opens with a line of how the run ended in
its box, not sent, and no run starts; with no tab of it open, it says so. A block's right click in an ended run, *Run from here* (`--from <block>`), goes on from that block in
the same workspace with the run's variables, so the agents before it don't run (or cost) again (its head says *Continued
from <run>*; what an earlier block answered stays only when it still fits the workflow as it is now); once its worktree is
archived, Restore it first (or Run again). A run stopped by a restart goes on at its block: an agent whose chat
came back is told to finish that step (not given the whole prompt again, so it doesn't start over), one in a new chat
gets the prompt again, one at a usage limit waits for the reset, and a block that fails with nowhere to go asks you: *Try
again* or *Stop*. Runs go on only while Laki's daemon runs (the Mac awake). *Pause after this block* (the run's page,
`laki flow pause <run>`) lets the block it's on finish (a command, an agent's turn) and parks the run before the next
one: no next block, try again or archive starts, its working time stops, and a restart keeps it parked. *Resume*
(`laki flow resume <run>`) goes on from there, without running a finished block again; while it's still pausing,
*Keep going* takes the pause back. *Stop run* ends it at once (its agents stay as they are, in their tabs).
A breakpoint (the dot beside a block on the canvas) parks a run before that block each time it comes to it, and *Step*
runs one block, then parks again. Parked at one with Settings › Phone pushes on, it pushes once: what it's parked before
and a few of its variables (a secret's shape masked), with *Continue*, *Step* and *Stop* as buttons where *Answer from
the phone* is on (Telegram says it as text). Not in Quiet, for a muted workspace, or in Recording mode for a private
one. A run's *Run workflow* block opens in place (*Review · 6 steps*): each step of the workflow it runs, *ok*, *error* or *skipped*, with a breakpoint's dot of its own.

*Simulate* (next to *Run* in the editor and in Run's sheet, `laki flow run … --simulate` or `--dry-run`) walks a workflow's blocks with nothing run: no
workspace, agent, command or request. Each block shows what it would be sent (the prompt, the command, the request) and
takes a way: the only one it has, else the way a run of it went at that visit (*Its ways*, `--from <run>`), else yours to
pick on the run's page (`--answer test=fail`, once for every visit, again for the next ones). Loops, a block's *at
most* and the ends work as in a run, so you see which path it takes before anything happens. A simulation doesn't
count in a workflow's stats or its *at once*, and tells you nothing outside its page; the CLI exits 0 when it ends done.
A choice or a case whose values are known (the task, an input, the event's fields) takes the way it would in a run, marked
*evaluated*; on the canvas each block shows the way it went, and once it ends the blocks it never came to are faded. A
workflow with *on:* simulates as if on an event too: the last one, a sample, or *A fixture*, an event saved in the
project's `.laki/workflows/fixtures/<name>.json` (*Save the last one as a fixture* writes one, its secrets masked; git
shares them). A simulation from a fixture has *Save as expected*: its way through (the blocks it enters; one a model or
you would pick marked `?`, where the way stops) goes into the fixture's `expect`. Then `laki flow check --fixtures`
checks each fixture with one against its workflow, with no app and nothing run: a changed way fails with where it parts
(exit 1); one with no `expect` is skipped and counted. An ended run's *Compare with…* puts another run of it beside it: time, cost, turns and each block that
went another way.

Each workflow's row says how its runs went: how many, ✓ the share of the last 30 days' that ended done, ⏱ a done run's
median time and $ what a run spends on average (at API prices: its AI calls, decisions and Claude's and Codex's turns). A workflow
that starts by itself (an event, a schedule) and fails 5 times in a row is paused: a notification says so, events and
its schedules no longer start it (a scheduled run shows as failed, saying why), and *Run* still does. *Turn on again*
(the note, its row's ⋯, its settings, `laki flow on <workflow>`) starts it again. A dry run counts nothing.

**Share a workflow**: its ⋯ › *Share…* makes a clean file: your projects become `{{project}}`, a profile of yours `{{profile}}` (its agent kept), paths under the project's folder `{{root}}`-relative (a workflow of no project's: under your home folder, `{{home}}`), anything shaped like a secret `{{secret_1}}`…, and the sheet lists each change; *Save file* or *Copy*. *New workflow* › *Import…* takes one (pasted or a file), says what it would do (its commands as written, PRs, merges, webhooks) and asks for its inputs (a project and a profile from lists); nothing runs on import, and it's saved as yours, off, until you turn it on.

`laki flow check` reads workflow files the way Laki does and
names each problem, without Laki running, so a repo's pre-commit hook or CI can keep `.laki/workflows/` right; it
exits 1 when one has a problem (an agent action's name and a preset's aren't known there: not checked).

```bash
laki flow                                      # workflows and runs
laki flow run my-flow app "add CSV export"     # --dry: a PR, approve, merge said, not done; --set issue=1423: an input
laki flow run fix-ci "fix the lint" --ws .     # in a workspace you have (. is this tab's), not a new worktree
laki flow run fix-ci --event --ws . --dry      # as if on its on: event (the last one, else a sample; --event-json <file|->: yours)
laki flow run my-flow app "add CSV" --budget "30 min, $2"   # this run's budget: past it, it asks
laki flow again <run> [--from <block>]         # an ended run again; --from: from that block, in its workspace
laki flow run fix-ci app --simulate --answer test=fail --answer test=ok   # nothing runs: the path its blocks take (--from <run>: that run's ways)
laki flow on <workflow>                        # turn on again one paused after 5 failed runs in a row
laki flow trash | flow restore <trash-id>      # deleted workflows (30 days), one back
laki flow export <workflow> > deploy.md         # a clean file to share: your projects, profiles, paths and secrets as inputs
laki flow import deploy.md --set project=shop --set secret_1=…  # read it (what it does, its inputs); with every input set, saved as yours, off
laki flow check .laki/workflows               # check workflow files (a folder: each .md), no app needed: CI, a hook
laki flow show <run> | flow answer <run> 0 "use the new API" | flow stop <run>
laki flow pause <run> | flow resume <run>      # pause after the block it's on | go on from there
```

### Reader view

**Search chats** (⌥⌘F, ⌘K's *Search chats*, Edit › *Search Chats…*) finds words in what you and your Claude Code and
Codex agents said, in every workspace's chats (archived ones and closed tabs' too), newest first: the 50 newest, or what
3 seconds found, then *More…*. Each hit shows its words, its tab and when, under its workspace; Enter opens that tab's
Reader at that message; one further up than the Reader has read, it reads back to (4,000 lines at most; its own ⌘F has *Search earlier*).
An archived workspace's opens only from its *Restore*. Tool output isn't searched. Agents can't
search (`laki screen` reads one tab); in Recording mode, private workspaces' chats are left out. Change its key in
Settings › Keys.
Pi's chats are searched too. Antigravity, Grok, OpenCode and Cursor keep theirs where Laki can't read them: their last answer is
searched, marked *its last answer*. What was left out (those chats' earlier words, a workspace on an SSH host) is one
line under the hits: *Not searched*.

Its pills search more than chats: *All* looks everywhere at once, *Specs & Notes* your specs' and brainstorms' text and
your notes (with those Labs on), *Diffs* every live workspace's changes against its base (a file's path, or a line it
adds or takes out; Enter opens its Review at that file), *Artifacts* the Markdown, HTML, text, CSV, JSON and Word files agents left
in Artifacts, archived and deleted workspaces' kept ones too (Enter opens the file at that line; the newest 300, up to 1 MB each). ←→ on an empty box (⌥←→ otherwise) picks a pill; what isn't
back in 200 ms is left out, said as *More…*.

Each Claude Code, Codex and Pi tab has a *Terminal | Reader* switch: in the tab bar, or in a split pane's header (never over the terminal). Reader shows its chat as a
conversation, read from the agent's own transcript: your messages on the right (a long one folds to 10 lines: *Show more*), its answers as formatted text, each run
of tool calls folded into one line (click for the list), and what it's doing now. When it asks something, its choices
are buttons (asked to edit or write a file, the change shows above them, red and green: the first 8 lines, *Expand* for
the rest; the bar under the terminal has it as a *+N −M* chip, the sidebar's Needs you card and the notch's card too); otherwise a box at the bottom sends it a message (while it works, it gets it when the turn ends; `@` there picks one
of your other workspaces or projects, and the message goes with a line for each saying what it is: its folder,
branch and agents, and how to reach it with `laki send` and `laki diff`; nothing starts by itself). The
terminal stays attached under it, so *Terminal* brings it back as it was. Each tab remembers which; on a phone they
open in Reader. A tab's right click has it too. Settings › Layout › *Reader view* turns the switch off. The chip on
a Claude Code tab's box (and *Permission mode* in its right click) shows its real mode and changes it without a restart,
mid-turn too: *Ask*, *Accept edits*, *Plan*, or *Bypass* where its sandbox, a managed policy and how it started allow. What you type
in its box and don't send stays, tab by tab: through a switch of tabs, closing it and ⇧⌘T, a restart or an archive (the
tab shows *Draft*); agents can't read it. A
```` ```diff ```` block in its answer (Laki AI's and Side chat's too) is drawn as a diff, red and green with line numbers,
marked *Proposal*: what it suggests, not applied.

A code block in an answer has *Copy* on hover, and a shell's (`sh`, `bash`, `zsh`, `shell`, `console`) *▷ Run*: a new
shell tab opens in the workspace with the command typed, several lines as one paste, a `$ ` prompt at a line's
start left out (and, in a block with `$ ` lines, what the commands printed); nothing runs until you press ⏎ there.
A plain one (no language, or `text`) has it too when it reads as commands: up to 3 lines, none written as a sentence.
A Markdown block (`md`, `markdown`) and a whole HTML page have *Code | Preview* in their head: Preview draws it there, the
page in a frame with no scripts and nothing from the web.
Laki AI's and a bot's chats have *▷ Run* as well: the shell tab opens in the workspace open now, the page closed to
show it. When the message links to a workspace or a tab before the block, it goes there instead, and the button says so
(*▷ Run in fix-login*): into that tab while it's a shell at its prompt, else a new shell in that workspace. One that's gone
or archived: nothing is typed.
A card that asks *Run this in …?* has no *▷ Run* on its command: *Yes, run it* runs it, in the tab it names. While that
command still runs there, the same one is refused in another shell (*already running in …*); once it's over, it goes.
A table (in Reader, an answer or any rendered Markdown) has a copy button on hover: *Copy as Markdown*, *Copy as CSV*
(straight into Numbers or a sheet) or *Copy as HTML* (pastes as a real table in Mail, Docs, Notion or Word).
The Reader keeps prose to about 74 characters a line; a code block, a table, a diagram or a formula wider than that grows
to the pane's width (1080px at most), centered, and a long code block's head (its language, Copy, Run) stays at the top
as it scrolls by. Math in LaTeX is typeset there too: `$$ … $$` on lines of its own as a formula card (a wide one scrolls sideways) with
*Copy LaTeX*, `$ … $` inside the sentence. Only Pandoc's rule counts as math: no space just inside the dollars and no
digit right after the closing one, so "$5 and $10" stays text (`\$` is a dollar). A formula it can't read shows as
written, and copying a selection gives the LaTeX back. Notes and Specs' editors show it as typed.
⌥-click types it into the workspace's last shell tab at its prompt instead. A block with a hidden character in it (a bidi mark, a zero-width space, a control) has Copy only. Your own messages show their code too (a ``` block with *Copy*,
`code` in a line); the rest of what you typed stays as you typed it.

What you send is in the chat at once (*Sending…*, *Sent*, or that the agent reads it at its next step) and becomes the
chat's own line. A finished answer taller than the pane has *Read from the start* at the chat's end; as you read inside a
long one, a bar at the top has your question (a click goes to it), the section you're in (a click lists them) and a line
that fills.

Settings › Layout › *Tool calls in the Reader*: *Fold finished turns* (the default: once a turn ends, its steps and what it
said on the way go into one line, *Worked 4 min · 38 steps*, and its answer stays; a click opens it, at the first failed step
if one failed; ⌘F finds what's folded), *Show all*, *Hide successful* (a run of steps that all worked folds
into *n steps hidden · Show*; one with a failed call stays, *1 failed* in red) or *Final answer only* (your messages and
each turn's last answer). The steps at work now always show. *Scroll to latest when sending* (on): off, sending leaves
you where you were reading. Back at a chat you left at its end (another tab, or the window without the focus), one with more new
from the agent than fits opens where that begins, under a *New* line, with *Latest* to its end; less than that: its end, as ever. *Times in the Reader* (on): under your messages, when you sent each (today's as 14:02, an
older one's with its day); under a finished answer, when it ended, how long the turn took and about what it cost
(`14:04 · 2m 10s · $0.21`; the cost for Claude, at API prices). Settings › Keys › *Send with*: ⏎ (⇧⏎ a new line) or ⌘⏎ (⏎ a new line), in the Reader and
every chat box (Laki AI's, an extension's, a spec's, Side chat). The Reader's box has the mic too (Voice's cloud, else
macOS dictation), on your phone's page as well, an *Answer only* device included.

`/clear` (or Codex's `/new`) starts a new chat in the same tab: the Reader keeps the earlier one above a *New session*
line. A prompt you stopped (Esc) before any answer says *Stopped before an answer* with *Edit and resend*: it goes back in
the box to change and send again (nothing is undone: it never answered). While Claude Code waits out an API error (a
rate limit, an overloaded server), the Reader says so under the chat: its try, the wait left, why; the tab says
*Retrying…*. A running turn with nothing new in its chat for 15 seconds says so over the box: *Thinking · 23s · last:
Read cart.ts*, its dot breathing, and *Stop (Esc)* (or Esc in the empty box) stops the turn as Esc in its terminal.
A long call of an MCP server Laki shares (*One process for every agent*) that reports its progress shows it there at once:
*linear_search · 62 of 80 · searching open issues*.
When Claude Code asks several questions at once, ← and → (outside a text field) go between them on the
Reader's card and the Needs you card, your answers kept, as in its terminal. The card says where you are and how many
are answered (*2 of 4 · 1 answered, 1 skipped*); *Skip* leaves a question unanswered for Claude to decide, and
each skipped one has *Change* to go back to it. Nothing is sent until you submit on its last tab.

A turn that changed files gets a card under its last answer: *Edited 3 files +42 −7*, the files (a click on the count
folds them, a click on one shows its changes under it, 40 lines at most, with *Open in Changes*; ↑ ↓ go between them), *Review* (the side panel's Changes on *This turn*: only that turn's diff) and *Undo* (asked first: the files
back as they were before the turn, the ones it made removed; refused once one of them changed since, and nothing is
committed or staged). Laki notes the worktree as each turn starts and ends (Codex has no start: its last turn's end),
with an index of its own (on an SSH host too, through its connection); Settings › Git & worktrees › *Each turn's
changes* turns it off.

Every turn that changed files is kept, per workspace, across restarts: the status bar's *Turns* (a clock and a count)
for the agent tab you're in; hover it for the last turn, click it for all of them, newest first, each with its prompt,
files, time, length and cost (with the status bar off: a row of dots under the agent's tab). A turn offers:

- *Show its changes*: the side panel's Changes on that turn (its *This turn* has a picker of every kept turn).
- *Rewind files to before it…* (asked first): every file goes back to what it was before that turn, later turns' changes
  and your own edits since included. What was there is kept as a turn of its own (a hollow dot, *You*): *Undo this
  rewind…* on it puts everything back. Not while an agent of the workspace is working.
- *New workspace from here*: a new workspace with that turn's files, uncommitted as they were, on a branch from the
  commit the worktree was on; compared with the same base.

It covers files only: not installs, migrations or pushes, nothing git ignores, no file over 50 MB you haven't added to
git (left as it is, and named; one the agent deleted isn't brought back), and no workspaces over SSH; the agent's chat isn't rewound. Settings › Git & worktrees › *Turns kept*: how many per workspace (50; 0: none), 14 days at most.
The snapshots are refs of Laki's own in the repo (`refs/laki/turns/…`): a push of branches or tags never takes them
(`git push --mirror` would), `git log --all` lists them, and they go with the workspace.

With Settings › AI › *Guess my next prompt* (off: it's one more request to Laki AI's model per turn), the empty box shows,
greyed out, what you'd likely send next, guessed from your last message and the answer: Tab takes it, Esc hides it.

⌥⌘S puts what's in the Reader's box or a bot's (its words, the quote it replies to, its pictures) aside, so you can ask
something short first; the Reader's box has it in *More ways to send* too, as *Stash draft*. A chip over the box says *Stashed: Refactor
the retry loop…*: a click takes it back, or ⌥⌘S in the empty box; with words in the box the two trade places. Each workspace
and each bot keeps its last ten, over a restart and a closed tab too; × drops one, with *Undo*. A text with a key in it
isn't kept: *Pass as a secret* first.

↑ in an empty prompt box (the Reader's, the new-workspace page's, Laki AI's…) or ⌥↑ anywhere in one (Settings › Keys ›
*Prompt history*) searches the prompts you've sent: through Laki's boxes, a new workspace's, Laki AI's, and what you
typed into Claude Code's terminal yourself, the newest first, never an agent's or Laki's own. Its filter reads every prompt whole; one that has
your words far in shows the piece around them. A pick fills the box to
edit; nothing is sent until you send it. It opens on the box's own (*This chat*, *This bot*, *This workspace*…), with
*Project* and *All* a click away (where each went beside it), and falls back to the next when that's empty; the same
words are kept once (the newest), and a bare *ok*, *yes* or *так* never. Short, over the box; the keys' highlight is the
only one until the mouse moves.

*Side chat* (a Claude Code or Codex tab's right click, the side panel's *Side chat* tab): a quick question about what
the agent is doing ("why a new hook?") answered beside it while it keeps working; its own chat stays as it is. Claude
Code's is answered by a copy of its chat (forked, reading files but changing nothing), Codex's by Laki AI's model from
its chat so far. *Send to main chat* under an answer gives it to the agent when its turn ends; + starts the side chat
over. Its box is the same as Laki AI's: paste or drop pictures and files, the mic, @ a file, ↑ for your last prompts,
and what you typed stays until you send it. Every prompt box (the Reader's, Laki AI's, a bot's, a spec's, the
extension studio's, New workspace) is one glass capsule, ringed while its answer runs; the Reader's takes any pasted or
dropped file too: a picture is a thumbnail over it (the pencil draws on one), another file a chip, a folder or one over
25 MB goes by its own path (in the app, for an agent on this Mac).

**Continue in Codex** (or *Claude Code*): a Claude Code or Codex tab's right click starts the other agent in a tab beside
it, in the same worktree, told to read a handover first: a file in the workspace's storage folder with the chat so far
(your messages and its answers), the pictures and files you showed it (copied beside it) and the files changed
against the base. For a usage limit or a stuck agent; the first
tab stays as it was.

**Cache went cold**: when a Claude Code or Codex chat holds over 50k tokens and has been idle past its prompt cache's
life (5 minutes; an hour when its last answer wrote Claude's hour-long cache), a muted line under the Reader's box says
the next message reads them all again and about what that costs more than a warm one (a model with no price: the
tokens alone). *Trim and fork* (a Claude Code tab) cuts its biggest tool outputs from a copy of the chat; *New
session* opens a fresh chat of the same agent that reads a handover of this one first. It never stops you sending;
Settings › Notifications › *Cache went cold* turns it off. Before that, an agent that waits for you says so on its card in
Needs you, in the cache's last 10 minutes: how long it has left, and what your answer costs more after it.

**Important alerts**: ask an agent for one ("show me an important alert in this question using Laki") and it runs
`laki alert "Deploy to production now?" --choice Deploy --choice "Not yet"` (or MCP's `laki_alert`): a card at the
bottom right of your screen, over every app, with a button per choice; your pick goes back to the agent, which goes
on by it (× says no choice; after 30 minutes it stops waiting). *Open tab* goes to the agent's tab and closes the card:
the agent hears you came instead of picking. Without choices it just tells you something, and it goes
by itself once you look at the tab it came from. It can carry a picture (`--image shot.png`: click it for the whole one in
Laki, the card still waiting), how far along something is (`--progress "60 Uploading"`) and, with `--note`, a ✎ beside each
choice: your words go back with the pick. Its text is Markdown: links open in your browser, **bold**, `code` and
lists show as such. Agents send one only when you ask, or your instructions (CLAUDE.md, AGENTS.md) say when; never for
routine news like a reviewed PR. Laki AI the same: when you ask in its chat, or *Your instructions* name alerts;
Settings › AI › *Important alerts on its own* lets it send them when it thinks you should know.

**Notices**: the same card inside Laki's window instead of over every app: bottom right, over whatever page is open,
until you close it (one sent while the app is closed shows when it opens). `laki notice "fix-login is ready for review"
--to fix-login` (or MCP's `laki_alert` with `where: window`): `--to` names the session it's about (a workspace, `<workspace>/<tab>` or an
agent's `@name`), and the card's *Open* goes there; `--choice` works as with `laki alert`. For a card under a tab with
buttons that open a file, folder or page: `laki show`.

**Shown in Laki**: ask an agent to show you something ("show me the login page", "before and after") and it opens in Laki's
window (`laki show --view <file|name>`, MCP's `laki_show`; a bot and Laki AI too):

- *Files*, up to 12, by a path or words of the name (*latest*: the newest screenshot): pictures (← → between them), a video,
  an HTML or Markdown page, text, a PDF (comment on it: your notes go to that agent), a Word document, slides, an Excel
  workbook, a sound; one that can't be read says why, with *Quick Look* and *Open*. When a name fits several, nothing opens and
  the agent asks you which. `--compare`: two pictures, before and after: drag the
  divider across them (with the focus there: ← → by 1%, ⇧ by 10, Space to the middle, 1-4 another way to compare).
- *A live page*: a prototype with its scripts, in Laki's colors, as on a desktop, a tablet or a phone (*Comment* notes its
  parts for the agent, *To Canvas* keeps a copy on the workspace's canvas). When it asks you something, what you pick is
  shown under it as it would go, and goes only as you click *Send*.
- *A form*: fields, options as cards with a picture, checked as you send it; what won't do is said and the window stays. An
  agent can't ask for a password or a token this way: that's `laki secret`.
- *Choices*: up to 6 buttons.

One that waits for your answer is in *Needs you* and on the Board's card, with how long it still waits, and goes to your phone
as an agent's question does: up to 6 choices (or a form that is one pick) are buttons there, anything else waits for the Mac.
The menu bar counts it and lists it, and the agent's floating bubble has a *?* under it: a click brings that window up.

An agent changes a window it opened while you look at it (a build's progress, the next step), or closes it: `laki show --id
<id> …`, `--close` (`id` and `close` in `laki_show`). It changes in place and never comes up again; closed by you, it stays closed.
With `stay` a window stays up past each action (a button of its controls, a page's `laki.action(name, value)`): the
agent gets each one and the window says *Updating…* till it changes it. With `wait: false` (`laki_show`, `laki_alert`)
the agent goes on at once and your answer comes to its tab as Laki's line; a card whose agent stopped waiting does the same.

It shows only the agent's own workspace's files (a bot's: its chat's), never an `.env` or a secret's. One window at a time:
the next comes as you close it. While you type, or with a dialog open, it waits as a card in the corner with *Show*; ⏎
picks nothing in it, Esc closes it, and the keyboard goes back where it was. Closed it too soon? ⌘K › *Recently shown* (a
tab's menu has its own) lists the last 20, to look at again: nothing you do there is sent. In the Reader each is a card in
the chat, with what you answered and *Open again*. The pencil over a picture (in the app) is *Draw and reply*: mark it up, and
it goes into that agent's prompt, for you to add words and send. At most 8 cards and windows a minute come from all agents together.

**The bots' day**: Settings › Notifications › *Daily summary of bots* (off until you set it) sends one message a day to your
Telegram or Slack at the time you pick: what each bot did, what failed, the first thing it said was done, and who waits for
you; *With what it cost* adds the sums, *Send now* sends it at once. A day with nothing has none. Do not disturb and a
sleeping Mac hold it for three hours at most, then that day is skipped. An agent can't turn it on.

**Files to your phone**: `laki phone send <file> --caption "The new login page"` (an agent runs it when you ask, or when it's
what you wait for and you're away) sends a workspace's file to your phone: into its Telegram topic, into a Slack thread of
its own (never an ask's), and onto Laki's page on your phone, under the bar as *Sent from Mac* (and in *More*), with a Web
Push when that's how your pushes go. It opens in the workspace's Artifacts there; the last 10 are kept in its `phone/`
folder. 50 MB at most. On Telegram a JPEG shows inline; a screenshot (PNG, WebP) goes as a file, as sharp as it is:
`--as photo` or `--as document` picks. Telegram at *Notify* gets none. Your reply to it goes to that agent.
A bot sends one too (what it may show you; `laki_show` with `to: "phone"`), into a Telegram topic and a Slack thread of its own:
your reply there, or a photo with a few words, goes to the bot. Its chat in Laki shows what it sent too, where it sent it: the
picture or video, any other file with *Open*, its words, and where it went (*Sent to Telegram · 14:22*). Not with its *Alerts & popups* off, nor in Recording mode.
Nothing goes while Do not disturb is on, from a muted workspace, or to a Telegram that gets titles only; text with what looks like a key in it never does.
You can send one too, while quiet or not: an artifact's menu › *Send to phone*, or the phone button of a window that shows a file.

**Secrets**: an agent that needs a token runs `laki secret "Stripe test key"` (or MCP's `laki_secret`). Its tab then
needs you: a card under it asks for that, with a masked field. What you type goes to a 0600 file in Laki's data
folder, one the workspace's sandboxed agents read and can't change (deleted after 24 hours; one a waiting message names,
in a queue or for later, is kept until a day after it goes, and a repeating task keeps its file as long as it names it),
and the agent gets only the file's path, so the value never enters its chat or the model's context. *Refuse* says no; after 15 minutes it's a no. A whole sign-in on one card:
`laki secret "Staging QA sign-in" --field email:plain --field password` asks for each (a plain one shown as typed, the
rest masked with an eye to check them) and the agent gets `{"email": path, "password": path}`, a file each.

*Keep* beside the field (*Only this time*, *Keep for this project*, *Keep for all projects*) keeps the value for next
time, in the Keychain (else a 0600 file in Laki's data). When an agent asks for the same name again there, the card
says *Saved for this project* (or *for all projects*): *Give it* hands it over in one click, *Type another* asks as
before. The card also says when it was last given and to which workspace, and *First time this workspace asks for it*
when that workspace never got it. It's never given on its own, a project's own comes before the one for all projects, and an agent can't list,
read or forget them. Settings › General › *Kept secrets* lists their names (every one), how many times each was given
and the last time and workspace (or *not given yet*), with *Remove*; a project's
settings list its own. Removing a project forgets the ones kept for it.

Paste a token, key or password into a prompt box and a line under it says what it looks like (a GitHub token, an AWS
access key, a private key, a JWT…), the value masked (several: a chip each; a click or Delete on one leaves it in the
prompt, as a doc's example, and *Pass 2 as secrets* takes the rest): *Pass as a secret* puts it in such a file and its path in the
prompt instead; *Send as it is* sends it unchanged. ⏎ with the line showing waits for a second ⏎. It's checked in the
window, nothing is sent to look, and a kept draft keeps it masked. Settings › Agents & profiles › *Warn about a pasted
secret* turns it off.

To give an agent a key you haven't pasted, the prompt box's + › *Secret…* (or `/secret`, `/secret DEPLOY_TOKEN` with
its name) asks for a name (not when you gave it), then the value, hidden as you type. It goes into such a file, a 🔒 chip with its name sits
above the box (✕ removes it), and the prompt says only the name and the file's path. The Reader's box takes `/secret`
too. For an agent on this Mac. A value that is a 1Password reference (`op://Work/Stripe/key`) is read once with
1Password's own `op` (it asks for Touch ID), so the key never sits on your clipboard: `brew install 1password-cli`, then
turn on *Integrate with 1Password CLI* in 1Password's Settings › Developer. Only in Laki's window on the Mac.

Settings › Agents & profiles › *What agents call* lists what agents asked of Laki in the last 7 days through the
`laki` command and its MCP server: each method's calls, the ones Laki refused and the ones that failed, the most failing
first; a method's name opens its last error (secrets masked; what was asked is never kept), and a line names the tools
nobody called.

Paste a long text (a log, a stack trace: over 40 lines or 4,000 characters) into a prompt box that takes files and it
becomes a chip, *pasted-text.txt · 312 lines*, instead of filling the box: the agent gets the file's path, the box stays
readable, and a click on the chip's name shows it to read or edit (emptied, it goes). In a Reader's box the file's path
goes in where you pasted. ⇧⌘V (Edit › Paste and Match Style) pastes it as text, as before; a paste with a secret in it
stays text too, so its line can pass it as a secret.

Formatted text (a Google Doc, Notion, a web page, a GitHub issue) pastes into a prompt box as Markdown: headings, bold,
lists and their nesting, links, tables, quotes and code stay, its styles go. It pastes as plain text, as before, when
it's code or a terminal's, a spreadsheet's cells, only words with no formatting, after a leading `!` (a shell command) or
very large; ⇧⌘V always pastes plain text. A long one's chip holds the Markdown.

Text pasted or dropped into a prompt box (or the Reader's) loses its hidden characters: Unicode tag characters,
zero-width spaces and direction marks, which can carry instructions you can't see. A line over the box says how many
went (*29 hidden characters removed*); *Keep them* puts the paste back as it was. What the text needs stays: a joiner
inside an emoji or between Persian or Indic letters, a flag's own characters. Text dropped on a workspace row or the
island, and `laki send` from another agent, are cleaned the same way.

Removing a picture or file chip with its ✕ is one undo step: ⌘Z puts it back where it was (after undoing what you typed
since), ⇧⌘Z takes it off again. Its kept copy stays until the prompt is sent.

While Claude Code compacts a long chat, its tab and row say *Compacting…*.

**Subagents and background tasks**: while a Claude Code chat has subagents at work or commands left running in the
background (a dev server), chips over the box say so: *Subagents · 2*, *Background · 1*. A click lists them; each has
*Show output* (the end of its output file, kept up to date, over the box) and *Stop*, which asks the agent to stop it
(a subagent in the turn at work stops with the turn: Esc). They go as each ends. While Claude Code's turn runs a shell
command, the Reader's *Run in background (⌃B)* (or ⌃B in its box) moves the command to the background, as ⌃B does in
its terminal: the turn ends, the next message can go, and the command is under *Background · n*. The status bar says so too, whatever
the tab shows: *3 running* while any of the workspace's Claude Code tabs has one (*2 finished* for ten minutes after the
last ends); a click lists them all with *Output* and *Stop*, the finished ones as *Done*.

A run of steps in the Reader (*Ran 3 commands*) opens to its steps, and each step to what it returned: 200 lines at most, the
middle left out, with secrets hidden. With a failed step, that one is marked and opens first.

The model button by the Reader's box (*Opus · High ▾*: the tab's, else its profile's, *Agent picks* with none; Claude Code and Codex tabs) picks another model or effort for the next message, on the same tab:
*This turn only* has Claude Code switch with its own `/model` and `/effort` first, then gets your words, and the ones
before come back as that turn ends, after a restart of Laki too (Claude Code itself saves what either sets as its default
for new sessions; a tab with a model or effort of its own is restarted with this turn's instead, so your default stays,
and a tab closed before its turn ends has Laki say what to type to get it back); *Keep*
puts them on the tab, so a restart starts with them too. Codex's, and those of a Claude Code too old for `/effort`,
change from the agent's next restart, so they are kept. No new tab, and your profile stays as it is. From Slack or Telegram,
start the message with `!model haiku` (or `!effort high`); a name the agent doesn't know is said back and nothing goes.

A Codex chat's subagents show too: each one it starts is a row of its own titled by its task, with a person icon. A
click opens what it did (its steps) and its report; beside the title it says *At work*, how many steps it took, *Failed*
or *Stopped*. *Subagents · n* over the box lists the ones still at work (*Stop* asks Codex to close it), and a Codex turn
that ends while one of them still works stays running until they're done, as a Claude Code one does. Hiding tool calls
keeps these rows.

**A limit on subagents**: Settings › Agents & profiles › *Max subagents at once*, for Claude Code and for Codex (empty: the agent's
own). A profile has its own, and one task too: `laki new app --subagents 2 …`, `laki tab`, a workflow's agent block
(`subagents: 2`). It counts from the next start of the agent; a setting of your own in a profile's arguments or environment wins.

**Thinking**: the Reader shows what Claude thought before an answer, folded in its place (*Thought for 12 s*); a click opens
it. A thought comes as it ends, not word by word. Settings › Agents & profiles › *Show thinking* hides them and asks Claude Code for none.

**Codex in the background**: with OpenAI's own models, Codex writes its summary while it works instead of stopping for it
(Settings › Agents & profiles › *Compact in the background*, on by default). It's a feature Codex still has under development; with
another provider it compacts as before.

**Web pictures**: a picture from another site in an answer loads when you click it, so nobody learns you read it; the button
names the site. Settings › Security › *Load web pictures in answers*: *On click* or *Always*. Pictures of your own
(a workspace's files, its artifacts) show at once.

**MCP Apps**: a Claude Code call of an MCP tool whose server has an app for it (an MCP App: the tool's `ui://` page)
shows that app under the call, told what it was called with and its result. Laki asks the server for the page itself,
as your Claude config says (your servers and this folder's in `~/.claude.json`, the account's; never a repo's
`.mcp.json`, which Claude asks you about first), and keeps the connection 10 minutes. The app runs in a sandbox with only
the domains it declares; when it wants to open a link, run one of its server's tools or send the agent a message, a
card asks you first. Servers that need a sign-in aren't reached. Settings › Layout › *MCP Apps in the Reader* turns it off.

**UI in answers**: an agent can put a small fenced `laki-ui` block in its answer (the laki skill says how): UI kit JSON
(`laki widget kit` lists the elements) that Reader draws with Laki's own controls, a table, stats, a checklist,
choices. A button with `"do": "send"` sends its prompt back to the agent as your pick: at once when its label is the prompt,
else the whole prompt shows under it first, with *Send* and *Edit* (into the box); a link opens in the browser, and asks first, with the whole address,
when the block doesn't say which site it goes to.
Elsewhere (the terminal, a shared page) it's the JSON as code. Laki AI and a bot draw one in their chat too (a chart, a
row of numbers, a table, in the first four blocks of an answer): a button whose words are its own label sends them as
your message, any other shows them under it (hidden characters too), with *Send* and *Edit*. On Telegram, in a push and on the Bots
list, a block is one line: *(a chart: open Laki to see it)*. A picture, a GIF or a short video it saved, on a line of
its own (`![what it shows](its path)`), shows in the message: thumbnails in a row (a click shows one big: ← →, *Copy
image*, *Show in Finder*), a GIF that plays (reduced motion: Play), a video card that loads only when you press Play.
Only what that chat may show: a bot's own artifacts and its workspaces' storage folders, Laki AI's live workspaces';
anything else, or a picture on the web, stays a link.

### One next step

The first item of a workspace's ⋯ menus (the toolbar's, its row's, its right click) is the one thing it needs from you now: *Answer claude* or *Approve the plan*
while an agent waits, *Fix the failing check*, *Resolve conflicts*, *Fix CI*, *Address the review*, *Ask <reviewer> again*,
*Merge #42* once checks pass, *Review changes* when the agent is done, *Ship* when there's something to ship, *Archive*
once its PR is merged or closed (Archive asks first). To go on working there instead, a card above its agents' prompts
says *PR #148 merged. The next message can start on laki/login-followup, from main*: *Continue on a fresh branch* makes
that branch off the newest base (fetched), brings along commits made after the PR, keeps the old PR as a link, and the
next Ship opens a new PR; it waits while an agent works or asks you something, or files are uncommitted, and the card says which. *Keep this branch* hides the card. While an agent works it shows the step under way (from its plan); *CI runs* and *In review* open the PR. ⌘G does what it says. Settings › Layout › *Sidebar rows* › *Next step* (or a right click › *Show ›*) puts it on each sidebar row as a small chip
(none while it works, nor for conflicts or failing CI: the row's own marks show those). Settings › Layout › *One next
step* turns it off.

### Where you left off

In a workspace no window showed for a day, a card over the prompt box says what you asked last, what that turn
changed (a click opens it in Changes), what came since (its PR, turns that ended, commits its base gained) and its next step. ×, the
button or your next message puts it away. Laki's own facts: no model, no call to GitHub. Settings › General › *Say where I left off*.

### Done check

"Done" usually means the agent stopped talking. With a project's Done check, it means its work passed. Tick what runs
in the project's settings › *Done check*: its *format*, *lint* and *test* scripts (the ones Run ▾ has, set under
Scripts), and *Second opinion* (a second agent, Claude Code or Codex). As an agent's turn ends having changed files, Laki
runs the ticked scripts in the worktree (format, then lint, then test; the first that fails stops it), then, if they
pass, the reviewer reads the diff (no tools, not even Codex's shell, none of your MCP servers) and lists real problems. The scripts run
as you, on whatever the agent changed: an agent you only let edit files can make them run anything, so turn it on where
you'd run the agent's changes yourself.

A strip under the agent's terminal shows each step as it runs. A failing script goes back to the agent with its output,
and its fix is checked again, 3 times in a row; then it's *over to you* (a notification, and a phone push if you have
one, a bot's workspace too unless you muted it; its bot's *Done:* isn't taken till the check passes), with *Send to the agent* and *Check again*. *Try with Opus · high* there gives it one turn on
the next model up (or more effort) with what failed, then puts back the model it had; an agent that can't switch, or with nothing stronger, has
*Fresh eyes*: another agent in a tab here, the same text a draft. *Fix failing CI* that gave up has *Try a stronger model*. From a terminal of yours, `laki check <ws> --wait` runs it and prints each step (exit 0 passed, 1 failed): its agent isn't told of a failure unless you add `--tell`. The reviewer's notes show in the strip; *Send to the agent* sends them
(never on their own). The turn's notification waits for the check: *done and checked*, or the plain *done* when nothing
changed. A turn that changed nothing since the last check that passed isn't checked again. Checks that come together take turns, two
workspaces' scripts at a time (Settings › *Done checks at once*; an SSH host's run there, in no line): the strip says *waits its turn: number 2 in line*,
with *Check now* to go at once and *Stop* to leave it (*Not checked*; its agent isn't told). A script has 10 minutes, or the project's *Minutes a script may take* (1 to 60, `"minutes": 15`), its wait not counted;
one that runs over beside other checks runs once more by itself before anyone hears of it. A repo can bring its own in
`.laki.json` (`"check": { "steps": ["lint", "test"], "review": "codex" }`), trusted like its setup script; the
project's settings win. A failed test on the card has ▶ (all of them: *Run these 3*): it runs alone, by the command its runner takes (node:test, Jest, Vitest, pytest, RSpec, Go; hover it) or your own, `"testOne": "npm run test:one -- --name={name} {file}"` in `.laki.json`; *passes now* stays till the files change, the check stays red till *Check again*, and its agent is told the same command. *Try failed tests on the base too* (off by default; `"baseFails": true`) runs up to 10 failed
tests, each alone, on the commit the branch started from (3 minutes for all): one that fails there isn't sent to the agent. When none is new, no try is spent and the strip says *Red before this branch too*:
never a pass, for a bot or `laki check` either, and a card offers a task to fix them. Any doubt (a time out, a setup script that does more than install, an SSH host) and it goes back as ever. *Run failed tests once more* (off by default; `"retryFlaky": true`) runs a failed test script a second time when
its runner named the failed tests and no file changed: passing then, the check passes, the tests are marked flaky (the strip, the Proof
card with both outputs) and nothing goes back to the agent; failing twice is one try. A test flaky 3 times in 14 days gets a suggested
task to fix it, a card that waits for your *Start*. The first time a turn ends in a project with a test or lint script and no check, a toast offers
to turn one on. Settings › Git & worktrees › *Done check* turns them all off. On an SSH host or a codespace the scripts run there,
through its connection. Not for a workflow's agent blocks (they have their own loops).

*Do the new tests fail without the fix?*, under a checked turn's proof in the Reader (when it touched tests): Laki runs the test files
this branch adds or changes on the code it started from, in a worktree that goes right after, then in the workspace. They fail there
and pass here: *2 new tests fail without the fix* ✓. They pass on the old code too: they prove nothing, and *Tell the agent* puts that
in its box. A test that needs a file the branch adds never ran there: *Can't say*. 5 minutes each at most, on this Mac only. The
command is by the files' kind and package.json's `test` script (Vitest, Jest, node:test, pytest, RSpec, Go), or your own in
`.laki.json`: `"testFiles": "npx vitest run {files}"`.

*Second opinion* asks for one whenever you like, Done check or not: in the Review tab's head (the changes it shows:
all of them, or only the uncommitted ones) and on a Reader turn's card. Another agent reads the diff the same
read-only way (Codex when the workspace runs Claude Code, else Claude Code; whichever is installed) and lists
problems, each with how bad it is and its file and line (a click goes there). Tick the ones that matter and *Send*
gives them to the workspace's agent, or *Copy* them; nothing goes on its own. Settings › the project › Done check ›
*Model* and *Effort* pick the reviewer's (*Agent's default* unless you pick; changing the reviewer clears them). One at a time per workspace; it shows
in both places while it runs. A big diff is read in parts, the code first, up to four; what wasn't read is said (*read 140 of
215 files*, here, under the checked turn and in the PR's proof) and *Read the rest* goes on with it. The last one is kept, after a restart too: it's there as you come back, greyed with
*Ask again* once the diff changed since, and the findings you sent are marked *sent*. Its ⌄ (*Name what to check* in the sheet)
takes up to five things to check in that run, a line each (*who may delete a project*): each comes back with a conclusion, or
*Not verified* when the reviewer gave none.

### Collision radar

Worktrees keep agents out of each other's files until merge day. A worktree's ⋯ › Workspace › *Check overlaps…*
compares what it changes (against its base) with the project's other worktrees, and with what landed on its base since
it branched, and lists where two change the same lines, or lines side by side (git would call that a conflict), or both
add the same new file. Settings › Git & worktrees › *Collision radar* (off by default) does that every 15 seconds for
every worktree: both rows get an orange ⇄ with how many others they meet; hover it for the files and lines. In the
dialog, or a click on the mark: *Open* the other
workspace, *Tell this one's agent* or *Tell* the other's (it's sent where the other's change is, and `laki diff` reads
it), or, for a base that moved, *Ask the agent to merge main in*. *Hide until it changes* hides one until either side
changes those lines (with the radar on). Two migrations clash with no line in common: both new with one number in one
folder (`0042_discount.sql` here, `0042_coupons.sql` there), or yours sorts before one that landed on the base meanwhile;
both files are named, and *Tell this one's agent to renumber* asks it to (Rails, Supabase, Prisma, Django, plain numbers;
not Alembic). Ship's sheet looks for these once with the radar off too. Lockfiles don't count. Not on SSH
hosts or codespaces; the base is what this clone has (nothing is fetched for it).

### The agent's plan, live

When an agent keeps a to-do list as it works (Claude Code's todos and tasks, Codex's plan), the list shows under its
tab: the step under way in bold, the done ones ticked, *Plan 2/5* and the current step in its head (a click folds it).
Its sidebar row says *2/5*; hover it for the list. A list from before your last message is dimmed until the agent writes
a new one, and one with every step done goes as the turn ends. When Claude Code asks you to approve a plan (plan mode),
the plan shows as a card with its menu's choices as buttons; edit the plan there and *Send changes* answers *keep
planning* and sends your version back. Settings › Layout › *The agent's plan, live* turns it off.

An agent that ends its turn with steps of its own list still open gets one line from Laki: finish them, or say what each
one waits on. The Reader shows it as a quiet row, *Laki nudged it: 2 of 5 to-dos open* (hover it for the words), not as a
message of yours. Once per message of yours, so never a loop; and never when its answer asks you something, a step says
what it waits on (*waiting for…*, *blocked by…*), it's in plan mode, a question, a goal, a queued message or your draft is
there, something of its still runs in the background, or the tab is over its spend cap. Settings › Agents & profiles ›
*Nudge an agent that stops with open to-dos* turns it off.

### Bird view

On unless Settings › General › *Pages* turns it off; the eye beside Help (⌘K too) opens it. Every live session, agents
and terminals, as a card under its workspace with its screen as it is now (read every few seconds while it's open);
*All*, *Working* or *Needs you* (a red dot on those), a project's chip, and words (⌘F) in a workspace's name, branch or
project or a session's name; the counts follow. It and the Board keep what you filtered while the window is open, and Back
brings either to where you stood. A click opens that session. The cards stand in columns, each as
tall as its screen, and each workspace is tinted with its color (its group's, else one of its own).

### Watch

A calm board for the whole window, to read from across the room while agents work (⌘K › *Watch*, View › *Watch*,
`laki://watch`). A large tile per workspace whose agent asks, failed, works or just finished (for 10 minutes), asks
first: its name, the state in its color, how long, the cost, and the ask's whole text. An asking tile breathes (not with
Motion: None). A click opens that tab and leaves; Esc leaves.

### Achievements

54 small things to do, one action each: a quick tour of Laki, grouped by area (Getting started, Agents, Git & PRs,
Workspaces, Power user, Extensions & AI, Experimental, Just for fun), each group with its progress. The trophy at the
status bar's end shows how many you have (*6/54*); a click, ⌘K › *Achievements* or `laki://achievements` opens the list. Each says what
to do and has *Show me*, which takes you where it's done. One unlocks as you do it, with a small toast; only what you do
from now on counts, not what was there before. A card's ✕ hides one you don't need (*Hidden* brings it back), and *Turn
off* (or Settings › Achievements) hides them all: no trophy, nothing unlocks. They're kept with Laki's settings, and
Reset the interface keeps them.

### Calendar

The rail's Calendar (⌘K too; Settings › General › *Pages* turns it off) opens it, a page to stay on (Esc
doesn't close it). A week (Monday first) or a month, switched at the top of the page, with ‹ *Today* › to move: your
scheduled tasks at the times they'll run, the runs that happened, and your reminders. Click a day for its overview on
the right (every task, run and reminder that day), *Remind me this day* or *+ Reminder* to add one, in a dialog: what,
when in your words (*in 30m*, *tomorrow at 9am*, *fri at 5pm*, read back as a date as you type; the calendar button
picks one), and a workspace it's about if any. Words that repeat (*every weekday at 9:30*, *mondays at 10am*, *daily at
8*) make a reminder that rings each time, shown at every time in the calendar; ticking it off stops it. Click a reminder's
words to change them, its time, its workspace (↗ goes there) or *Important*; drag it to another day, or press ⌥← ⌥→ on it,
and its clock time stays (*Undo* in the toast). A day past takes none, and one that repeats is changed by its rule. A reminder's
copy button opens a new one filled in with its words, time and workspace. Laki AI and agents add them too, when you ask
(*remind me to check the release tomorrow at 10*; `laki remind "tomorrow at 10am" Check the release`, `laki remind
"every weekday at 9:30" Standup`, MCP's
`laki_reminder`); `laki reminders` lists them (`laki reminders done <id>`, `laki reminders rm <id>`). 500 at most are kept: past that the oldest that rang go; with 500 still to ring, a new one is refused. As one is due Laki notifies you (a toast too, *Open* goes to its workspace); one due while Laki was
closed rings as it opens. Tick it off when it's done; the rail's count is the ones that rang and aren't.

### My Desk

On unless Settings › General › *Pages* turns it off; the rail's My Desk (⌘K too) opens it: your extensions as tiles, an
overview of what's going on. *Add* puts one there (it can stay in the sidebar too: Settings › Extensions' place menu
ticks every place it shows in). Drag a tile's head to put it anywhere on the grid (12 columns): gaps stay where you
leave them, and a tile in the way moves down; Esc while you drag puts it back. Drag its corner to resize it (tiles
below move down too), or *Expand* it over the window (Esc puts it back; what you did in it stays). The dot on its head is
full while its data is fresh, hollow once it's two fetches late. On a phone the tiles stand in one column: no drag, and the corner sets only the height. Laki
keeps each tile's place and size. A tile shows the extension's full view when it has one. Esc doesn't close it: it's a
page to stay on.

**Tabs** keep tiles apart (Work, Team, Home): + beside them adds one (type its name), a double-click renames it, a
right click moves or removes it (its tiles go to the first tab, under the tiles there), gives it an icon (*Icon…*:
type to find one, or type or paste an emoji; *Emoji…*: pick one from a grid; *No icon*) or a color (its icon in it, else a dot before its name). Drag a tile's head onto a tab, or pick a tile's ⋯ › *Move to tab*, to move it
there; *Add* puts an extension on the tab you're on. A tile's ⋯ › *Arrange* moves or resizes it a cell at a time, without a drag.
⌘Z takes back the last change of the layout (a move, a size, a tab added, renamed, colored or removed), ⇧⌘Z does it again; the page's ↶ too. *Take it off My Desk* has its own *Undo*.

**Build with AI** (with Laki AI on) opens a dialog: say what it should show, add screenshots (paste, drop, + or the
crop button: a part of the screen) and text files, then *Build it*: a new extension's page opens and Laki AI writes the
extension for My Desk. It shows as a tile right away, dashed, with its made-up data and
*By Laki AI · off*: *Look* opens its page (what it runs, its settings), *Turn on* runs it. Ask the chat for changes
and the tile follows; *Take it off My Desk* in a tile's ⋯ removes it.

### Spec in the tab bar

Labs, off until Settings › General › Pages › *Spec in the tab bar* turns it on. A spec written here is a page for the
agent in front of you in place of a plain prompt: headings, checklists, tables, pictures, code and diagrams, as a
project's spec's page, but kept with the workspace. On an agent's tab, the tab bar's Spec button (or its ⋯ item) lists
*New spec…* and the workspace's specs, newest first (when changed, *sent*), and *Delete ›* any of them; ⌘K has *New
spec…* and *Specs: <title>*. The page saves as you type, in the workspace's storage folder
(`briefs/<name>/`: README.md, what the agent reads, and the files you paste or drop). *Send to <agent>* sends the agent
two lines, the title and `Spec: <folder>/README.md (read it and the files beside it first, then do what it says; mark an
item done with laki spec done <n|text>; don't edit the files)`, queued while it works as a typed message is, then closes
and shows the agent's tab; sent again after a change, the line says *Spec updated*. ⋯:
*Copy path*, *Show in Artifacts*, *Delete…*. Esc closes it, kept. Not on a workspace on an SSH host or in the cloud
(its agent can't read this Mac's files). Agents read it and tick its checklist, nothing else: `laki spec done 2` (its
number, nested items counted) or `laki spec done "add the t"` (the start of its text; two that start so: refused, both
named), `laki spec undo …` for not done; `laki_spec_done` over MCP. The Spec button then says how far along the one sent
last is (*2/3*, the title in its tip) while items are open, its menu each one's; an open page ticks the box as it comes,
keeping what you type, and a save from a page that hadn't heard of it keeps it.
```bash
laki spec done 2                     # the Spec sent last to this workspace: its 2nd item done
laki spec undo "add the test" --spec login-fix   # one of another Spec, by its folder's name, not done again
```

**Checks** under the page: pick the project's *test*, *lint* or *format* script for an item, with words of its own (`cart.spec`),
and it counts as done only once that passes: as its agent marks it done, Laki runs the script in the workspace; passing, it's
ticked and says *verified* with the time; failing, it stays open and the agent gets the end of the output. An item with none is
ticked on the agent's word and says so. Only you set or change them.

### Desktops

Labs, off until Settings › General › Pages › *Desktops* turns it on. A desktop is a named set of projects (Personal,
Work), not My Desk. The sidebar's top has a desktops button (its tip names the one you're on): a click lists the desktops (the current one checked,
each with its count of projects), *New desktop…*, *Rename…* and *Delete…* (its projects move to the desktop you pick;
there is always one). The sidebar and the rail list the current desktop's projects only, in both views (by project and
Recent); Terminals and Browsers show on every one, and the filter's project chips are this desktop's. A project you
add (⌘O, a drop, Clone, New project) lands on the current desktop; its ⋯ (or a right-click) *Move to desktop ›* moves it, and its *New desktop…* makes one and moves it there. Needs you, the
Inbox, notifications, the Dock's count, ⌘K's search, Board, schedules and usage see every desktop: opening a
workspace of another desktop from any of them switches the window there. ⌘K: *Desktop: <name>*, *New desktop…*. Each
window keeps its own desktop. Off, every project is listed again; the desktops are kept.

### Bots

Labs, off until Settings › General › Pages › *Bots* turns it on; it needs Laki AI (Settings › AI). A bot is a named
assistant you give tasks to: it starts workspaces, messages their agents and follows the work, through Laki AI's tools.
The rail's *Bots* (after AI; ⌘K: *Bots*, *New bot…*, *Bot: <name>*; `laki://bots/<id>`, with `?tab=activity`, or another tab's name, for that tab) is a page of its own, read
like the workspaces: its list has a row per bot as the sidebar's rows (a status mark: working, asks you, failed, news;
its icon, name and last words, the time, a dot for what you haven't read), *Pinned* ones first, then the ones in no
group, then each group under a head that folds (drag a row onto a head, ⌘-click to pick several; a group's ⋯ turns
them all on or off); drag its right edge to resize it (a double-click: back to its width). A row's right click has the bot's ⋯: *Move to group*, *Pin to the top*, *Pin to the
rail* (its icon there with a dot while it works, asks or has news; the rail holds 5 pins in all, with workspaces,
specs and brainstorms), *Move under ›* a lead or *Move out* (a helper's Done: goes to its lead, not to you; its questions still come to you; a lead's helpers fold under it, *▸ N helper bots*; one level only), *Turn off*, *Delete…* (the workspaces it started stay; a lead's helpers move out; *Undo*, or *Deleted (n)* under the list, or `laki bot restore <name>`, brings it back within 30 days: its instructions, memory, tasks, chats and routines, turned off; its secrets' values are gone for good; then it goes to the Trash). The rail's Bots opens on the one you had last. *+ New
bot* starts from a Maintainer, a Reviewer or a Release helper (each with an About and Instructions to edit), or from
nothing (its *Projects* and *Spend a day* asked there too: none, every project and no cap), or from a team (*Release crew*, *Maintenance*, *Review desk*: a lead and helpers under it, the helpers ticked,
each one's name, the projects they share and a spend a day split evenly; made all at once or not at all), its icon from the same picker as a project's (or *Character*: a small face in its color that shows what it's
doing: looking side to side while it works, a hand up when it asks, a smile for news, eyes shut when idle or off), then what it runs with (each choice says ready or why not) and
what it may do (*Laki only* or *Ask me*; *Full* in its Settings). A bot's tabs: **Chat** is a Laki AI chat of its own: your task,
its tool calls, its answers and questions (up to four at once on one card: pick or *Skip* each, then *Submit*), Stop. A message's *Start a thread* (over it on hover) opens a side thread
beside the chat (over it on a phone, ‹ back): a chat of its own that knows the message it came from, its talk kept out
of the main chat; a chip under the message (*Thread: <title> · n*) opens it again, its title renames it, *Close thread*
keeps it (the bar's *Threads* lists them, closed ones last, *Open again*; past 30 the oldest closed ones are under its *Older tasks*, read only and found by
its Search, never deleted by themselves: past 200 MB a bot, the oldest go to the Trash). 5 open at most; one quiet for 7 days closes
itself. Memory, tasks, vault and limits are the bot's; one of its chats works at a time (a message to another waits for
you to send it again), and a workspace started from a thread wakes that thread. **Memory** is what it keeps in mind: yours, and what it learned (ask
it to remember something and it keeps it there), with *Keep it as yours* and Delete: find in it, *All*, *Yours* or
*Learned*; each learned line says where it came from (*from <workspace>*, a click opens it; *routine <name>*; *in your
chat*), an edited one shows its text before on hover, and a deleted one has *Undo* for a few seconds, then *Deleted*
(restore it there for 30 days). **Settings**, its last tab:
*General* (name and icon, color, group, *About*: who it is and how it works; *Instructions*: its rules, how
to report and what never to do, after About in its every prompt; *Goal*: one line it works toward, in every prompt
and over its message box (Edit there), `laki bot set <name> --goal "…"`; its scheduled tasks; *Fresh chat*: never, daily at a time, after a number of turns or at a share of its context, only while it's idle and asks you nothing, with *Keep a summary of the old chat in its memory*; the chats it ended under *Previous chats*, to read or delete; its tasks, check-ins and routines stay (`laki bot set <name> --fresh daily@04:00|turns:40|context:70|never [--summarize]`); On), *Runs with* (Settings ›
AI's backend or another, any of your profiles: its account; a model, an effort), *Limits* (*Projects*: ticked, it
acts only there, none: every project; *Spend a day* in dollars: past it, what other bots and its scheduled tasks give it waits in its Tasks till midnight; your own message is refused, saying from when; it holds inside a turn too with Claude Code, Codex, OpenRouter and Your endpoint (where its answers say a cost, or Laki knows the model's price): the turn ends with what it did, *Add $5 today and go on* or *Leave it*, and one Laki started goes on the next day; Grok, Antigravity and OpenCode are checked as a turn ends). A workspace a bot started says
*created by <bot>* in its Info and its tab bar, a click to its chat. A bot follows the workspaces it started: an
agent's turn ending, asking you, a failed Done check, its PR's checks or review wake it, and the chat shows a small
*Laki* line of what happened before its answer. It follows a workspace until 6 wake-ups in a row find nothing moved there (its changes, its PR,
its tasks; Settings › *Idle wake-ups*), 40 at most (then it says so: *say continue*), stops at its spend a day (a turn you stopped, or one that hung, counts what it had spent, as an estimate), and says *Done:* once when the task is done (a notification); a *Done:* while its
PR's checks fail, its Done check failed or an agent still works gets one line from Laki saying so, and it keeps following. Stop stops it
following (in a thread: that thread's work alone); your next message starts it again (a routine, an event or another bot's message doesn't). A workspace it starts is muted for you while it follows it (a muted mark by its name):
the bot hears when its agents finish or ask, you don't; you hear only what it can't answer (a permission, a plan, a secret, a form, a turn Risk Hold holds, an agent failing the same command, and
a choice too with *It answers them* off), as any other ask, until it's answered. While the bot can't hear (off, *Pause all*, snoozed, its quiet hours,
past its spend a day) nothing is muted, and what waits already goes to your phone. Its Settings › *Its workspaces* › *Muted for you* off,
or *Unmute notifications* in a workspace's menu, and you hear them all. Its **Workspaces** tab lists the workspaces it started, by project: each
one's status, PR and wake-ups (*n of 20*), a click to it, and *Stop following* or *Follow again* (your messages don't
undo a Stop following there); then *Working in yours*: those of your own it has a task in, opened a tab in or messaged an
agent of. *Give to bot…* in the menu of a workspace of yours hands it to a bot to look after, with a note if you like:
it hears that workspace as one it started (its limits and the mute too), and is told where it stands now; it reads that
workspace's files, and its agent shares the bot's task board. What its agents spend from then on is the bot's too: its *Spend a day* and month count it and hold it. Merging, shipping, archiving or updating its branch asks you
first, and a question of its agent stays yours. One bot at most follows a workspace;
its Info says *followed by*, the bot's Workspaces tab lists it under *Given by you*, and *Take back* (there, or in the
menu) ends it (`laki bot follow <name> <ws> [note]`, `laki bot unfollow <ws>`). After Laki restarts, a bot hears where
its workspaces stand (a turn that ended or asks you, a check, a PR) once its chat is free. A scheduled task can ask a
bot: the form's *Run with* lists the bots after the agents; at its times the task goes to the bot's chat as a *Laki*
line (after its work, as your message would), and the run ends with its answer, the first line its result. Past its
spend a day, or with the bot off, the run is skipped, saying why; a deleted bot's tasks turn off (*its bot is gone*).
Its Settings › General list its scheduled tasks with their next run (`laki schedule add --bot <name> "<when>" "<task>"`).
In its chat (and in Laki AI's box), `@` picks another bot, a project or a workspace: the list is grouped (Bots, Projects,
Workspaces), keeps going past a space while the words match a name (`@Dashcraft M`), marks one outside the bot's
Projects before you pick it, and puts in a readable handle (`@dashcraft-maintainer`, `@шеф-кухні`; two of one name:
`@twin-e5f6`); a chip over the box, amber when it's outside the bot's Projects. `#` finds the issues and PRs of its
Projects (with several, each says its repository) and puts in the link. The message ends with a *Mentioned:*
list of them by their exact ids, so it acts on that one and never one of a like name, and a bot named there isn't
messaged. A bot's question shows in Needs you, with its answers to press right there (1 to 9 with its row in focus; a secret or a long one: its chat), and as a notification. Agents can't make or change a bot, nor make a task that
asks one or reports to one; an agent may hand one a task (`laki bot ask`, or its MCP tool `laki_ask_bot`, which gives it the bot's answer), and the bot hears it as that workspace's
request, never yours. A bot that sends a task to a workspace it didn't start hears when that agent's turn ends (once,
no waiting); the agent may tell it itself, `laki bot tell "done: PR open"` (its MCP tool, `laki_tell_bot`); when several bots wait on it, `--to <bot>` names one, and the others hear nothing. Off, the rail's Bots goes and every ask is refused; the bots are kept.
*About*, *Instructions* and *Goal* save as you click away, with *Undo* in the toast; *History* under each keeps the last 10 it was
before, with *Restore*. They go with the bot when it's deleted (30 days in Deleted, as all of it), and an export has none of them.

**Its own work.** Its **Tasks** tab is its task list (it keeps it with its tools; a waiting one says what it waits on,
its agent, CI, a review, you or a time, and for how long; one that waits on other tasks of its own says *after …*, and
*blocked* until each is done: if a blocker's workspace fails it's told once, and when the last is done or deleted, once
again; tick, edit or delete one, *Show
done*; over its chat's box a strip shows its agents and commands at work and its waiting tasks, in the waiting color only
when one waits on you: a click opens Tasks, ✓ marks it done; its flag sets the priority, high ones first: a click goes normal, high, low; its clock (or the bot, told *by Friday 18:00*) sets when it's due: Laki wakes the bot a day before (2 hours, when set within the day), an overdue one is red there and in Needs you (*Move…*, *I'll wait*, *Done*); ⋯ › *Give to…* another bot its
talk settings allow, with its priority, spec, what it waits on and its workspaces (the other bot follows them from then on; one out of its projects, or any while that bot is off, stays, and it says so): it stays in the giver's list as *with Reviewer* and how it stands there, what comes after it stays blocked till the other bot has done it, and *Take back* returns it while it hasn't begun; or *Give to me*: a line in your To-dos linking back; not while it waits on another task that isn't done), with its check-ins (*in 2h, look at the checks*: Cancel; or a fact it waits for, *when PR 812 is merged*, an issue closed, a release out, a workspace done: Laki looks every few minutes itself, no model asked, and wakes it once, or at its last time with *not yet*). *Works through its tasks* (off until you turn it on, in Laki's window): free and within its limits, it starts its next open task by itself, high ones first, one at a time; the line under the switch says which is next or what holds it. One that two turns don't move stops it, with a card: *Skip it*, *Try again*, *Turn it off*. Your Stop holds it till your next message. Drag a task by its ⋮⋮ (or ↑ ↓ on it) to reorder. A bot may also suggest work: a quiet *n suggestions* line over its chat's box (never a notice, never in Needs you, never started by itself), each with why; *Start* makes it a task and asks the bot to start it, *Dismiss* keeps that title away for 30 days (*Undo* for a few seconds). **Routines**, under them, are its scheduled tasks (on or off, *Run
now*, *Skip next*, *New routine* from a starter), at times or on an event in one of its projects (a PR opened or
labeled, CI failed, a webhook: `laki schedule add --bot Triage --on pr.opened --label bug "Triage it"`; 20 a day at
most, then it says so once and skips the rest that day; what the event brings is fenced as data, never orders; a
bot's own PRs and pushes never wake it); a routine it proposes itself is a card you approve. One that ends in a question to you isn't done yet: its run
  *needs you* (*Answer* on its line in Scheduled tasks' Runs) until you pick, and the tasks after it wait for what the bot says then. The *Tidy memory* starter
(saved off, weekly when you turn it on) asks a model once, with no tools, which learned lines repeat or are stale; the
plan is a card over its message box (dropped lines struck through, merged ones and the line they become): *Yes* applies
all of it, *No* nothing. It never touches your lines, and doesn't run while *Never ask me* is on. **Artifacts**
lists its files and its workspaces' by day, each with when it was added: a text file reads in place, over the list (× closes it), a page of its own opens big in Laki (a sandboxed frame: no requests out, × or Esc closes), *Show in Finder*,
Delete (its own). A page it links or names by its path on a line of its own in an answer is a card in its chat. It runs in place
while it's in sight, three at a time; one you clicked in stays, and *Stop* ends one till its *Run* (on a phone each waits for *Run*). *Open* shows it over the whole window and Esc brings it back, the page kept as you left it; *Reload* starts it again, and its bottom edge drags to make it taller; a page runs offline (one that asks for the web says so). It also keeps pages of its own, specs and brainstorms (`laki plan … --bot <name>`). Settings ›
**Folders** gives it folders to read, or *Read & write* (never `/`, your home or Laki's data folder); a file it writes
over goes to the Trash first, with *Undo* in its Activity; a delete or move
there is a card. It can message another bot (Settings › General › *Other bots*: none may message it, or it may message
only the ones ticked), 50 a day, at most 3 hand-offs in a chain; such a message is never your word. The bot that asked
hears twice: that the other took it on, and what came of it once it's done (or that nothing will).
  *Rooms*: a group's ⋯ › *Open room* is one chat for its bots: name one with @ (or @everyone), or give each bot a
  few topic words and a message with one bot's word goes to it (a fallback bot takes the rest). The line over the
  box says who gets it before you send; bots naming each other hand off at most 3 times, @everyone is one round. Under
  the messages it says who is answering; *Stop* ends that, and nothing is handed on.

**At your word.** Each message says whose it is: yours, or Laki's, a routine's, another bot's, a workspace's,
Telegram's below Control. On your own message it merges a PR (green; failing or running checks: a card), ships, or
archives (with Restore) at once, and from a routine, a check-in or its own follow-up too, but then only a workspace
it started: another one is a card that says "It isn't a workspace I started." Its
*Activity* tab lists what it did on its own, by day (where each came from at the right; an archive's Restore, a closed
helper tab's Reopen; *Open turn*: that turn as it was recorded, what started it, each tool it called with what came back,
masked, and its answer and cost, kept 7 days, with *Ask about this turn* to ask the bot itself why), and
the list shows "3 on its own today". The rest (another bot's ask,
a failing PR, a routine, a delete) it asks about with one card, and does at your Yes; one question at a time, a typed
yes or no answers it. *Never ask me* (Settings › General, or "never ask me" in its chat) stops the asking: it decides
by its instructions and memory, does what a card would have asked as its turn ends and says what it chose; a failing
PR's merge it leaves to you, and a secret is still yours to type. What needs your Yes even then (a delete, archiving a
workspace or closing a tab it didn't start, words sent as yours) is one card in its chat, in Needs you and in the menu
bar's Inbox, valid for four hours, over a restart too: the exact list, a tick each. On your Yes Laki looks at each one
again, leaves what an agent started working in since, says why, and does the rest once; the bot hears what came of it.
Past its time nothing is done. A delete and your words are answered in Laki's window only. Your
words to an agent go verbatim, once, marked as yours. A tab it opened for a helper of its own it closes without asking,
once the helper is done and only if you never wrote in it; a tab of yours it never reuses, and asks before closing.
With work handed to several agents it can wait on them together: a line over its box shows each one (✓ done, ◌ not yet, ✕
stopped) and till when, and it wakes once with what came of them all; an error or a question wakes it at once. *Wake now*
wakes it with what is done.
It can wait for a shell's command the same way (a build, a deploy: *exit 1, after 12 min*, from the shell's own marks; its code
*unknown* without them), and for a release started from Laki: a line at each stage, when it asks you something, and at the end.
Bots see each other's role (About's first sentence), whether one is free, off or waits, and its line before they hand work over. A
message is 4,000 characters at most: a longer one is refused, never cut. An answer to a bot you turned off meanwhile waits for it, and
it reads it once it's on.
Its Settings › Permissions › *On its own work* says what it does without your word: *Merge*, *Ship* and *Archive* each *By itself*
(as it starts), *Asks me* (a card; with *Never ask me* on, one in the Inbox) or *Never*. A PR with no checks at all is asked
about unless you pick *By itself, checks or not* (a bot that refuses one says so). Another bot's ask to merge or archive is a card for you, unless you
tick *Also when another bot asks* under *Merge* or *Archive* (off as it starts, only here): then it goes for the workspaces this bot started, never a PR whose
checks failed or still run, never an archive that would lose files, each in its *Activity* with who asked. An agent's ask stays a card.
What you say in its chat always goes.

**Permissions.** Settings › Permissions: *Laki only* (Laki's tools, no shell), *Ask me* (its CLI's own tools too, each
new kind of action asked once: *Allow once*, *Always: …*, *Deny*) or *Full* (type FULL to turn it on). *Always* says what
it keeps: `git log …` (those two words, any arguments), *exact command* (a program that does whatever it's told, such as
`rm`, `node`, `curl` or `ssh`: that very line alone) or a tool; a command that chains others, reads or writes a file
through `<` or `>`, or holds a secret is asked each time. A command's card names its folder, and says when it stays
running after the reply: that is allowed apart. Settings › Permissions lists them, × takes one back. At Ask
me and Full it runs in Laki's sandbox (macOS): it writes only its work folder and its Read & write folders, reads your
projects, reaches the sites you list (none: all). On OpenRouter or Your endpoint its shell is `laki_bot_run`: a
command it waits for (past 5 minutes it goes on in the background, and the bot is told as it ends), or one in the background (a server, a long job), its pid back at once, so
several run at the same time; it lists and stops its own by pid. A long output comes to it as its start and its end with
what's left out between them; all of it is in a file in the bot's `scratch/`, its vault's values masked, for a week. Its Activity shows them under *Commands*, each with
its pid, *Log* (the last of what it printed, live, with *Copy*) and *Stop*; quitting Laki stops them. A write outside its folders is refused without asking. The sandbox hides your Keychain, where claude keeps its sign-in, so a
bot on claude at Ask me or Full signs in with a token of its own: run `claude setup-token` in a terminal (a year, on
your plan) and paste what it prints where its chat, Runs with or Permissions asks for it (kept as Laki AI's key is; a
key in its profile's env works too). Without one it says so and doesn't start, rather than fail to sign in.

**Laki's own tools.** Laki AI and every bot also reach Laki itself: what agents cost (by day, project, agent, model,
the costliest workspaces, Laki AI and each bot, per merged PR, where one workspace's tokens went; `laki_usage`), how
Laki is on this Mac (its checks, the heaviest tabs, disk by project; `laki_health`), a workspace's commits, each
commit's and each turn's diff and the other workspaces changing the same files (`laki_git`), a project's issues and the
thread of the one a workspace came from (`laki_issues`), a PR's review threads and labels (`laki_pr`), everything Laki
keeps or a project's code (`laki_search`), and your Notes and To-dos (`laki_notes`: a new note, a line added, an item
ticked). What reaches GitHub (a comment on a PR or issue, a label, checks run again), stops a process or frees a port,
or writes over a note asks you first: *Allow once*, *Always: …* (that action, for this bot), *Deny*. A bot kept to some projects reads
none of every project's at once (your notes and To-dos, spend, search, this Mac's processes and disk).

**From Telegram.** *Name: task* or *@Name task* goes to that bot, its answer back with its name, its questions as
buttons (several: one after another, sent as one answer). Several bots can work at once; a message to one that is busy waits in its line (*Queued*, with *Take back*); `/bots` lists them. A bot on a CLI backend answers there only with Settings › AI › From Telegram's full access.

**What it costs.** Usage's *Bots* lists each bot: its own asks and its workspaces' agents (a deleted workspace's too),
and the total, in the page's range; asks on a plan (claude -p, codex, Grok, Antigravity, OpenCode) show *on your
plan*. Its Settings › Limits shows today and this month, both apart. *Spend a month* (or `laki bot set <name> --cap-month 60`) holds it from the 1st: past it, it takes no new work till next month, and what it's given waits. *Spend a day* counts both, a plan's asks at
their API price (claude -p's own figure, codex's tokens priced; Grok's, Antigravity's and OpenCode's say none): at 80% a notice, at
100% it answers no more today and its workspaces' agents stop (what you send them waits), with *Add $n today* on the
notice or Raise in Needs you; tomorrow it starts again.
Under it, its own turns of the last 7 days by why each ran (your messages, routines, events, wake-ups, check-ins, other bots, agents
and clients), as a bar and in words, and how many wake-ups found *Nothing new* and changed nothing. Over a third of them, with no
*Wake-up model* set: *Pick one* opens that field; nothing changes by itself. `laki bot cost <name> --by` prints the same.

**About you.** The Bots page's ⋯ › **About you…**: what every bot knows of you (how you like to work, who you are;
4,000 characters, kept in `<data>/bots/owner.md`, `laki bot owner` prints its path), in each bot's every prompt ahead of
its own memory. A line a bot learned goes there with its Memory's **Keep it for every bot** (people icon). Only you
write it: a bot or an agent is refused.

**Its vault.** Settings › **Vault** keeps the tokens and keys it uses, each for the sites you list (`api.github.com`),
in the Keychain: no AI ever sees a value, and it isn't shown again (Replace, Delete). It may ask for one on a masked
card in its chat. It uses one only in `laki_bot_http`, a request Laki makes to that secret's sites (https; a redirect
off them isn't followed), with each value scrubbed from the answer. A secret typed or pasted in its chat isn't sent:
*Save to vault…* takes it there; from Telegram, add it in the app. Deleting the bot deletes its vault.
Each secret's row has how many requests went with it: a click lists them (when, where, what came back, never the value nor the query), the
newest 2,000 of the last 180 days, however much else the bot does.
A backup never has the values: after a restore on another Mac one notice names the secrets that aren't there (*Enter them*), and
the row says *No value on this Mac* with *Add…*; the bot hears it too, and asks you for it.
*Ends* (optional) is the day one stops working: 14 days before, it's a row in Settings' *Needs attention*. So is one its site refuses (a 401,
or a 403 twice running), with *Replace*; the bot is told not to try it again. A new value clears it.

**Its tools.** Settings › **Tools**: up to 8 MCP servers of its own, for a bot on an agent (claude -p, codex exec, …) at
Ask me or Full; no other bot or agent gets them. Each is an address (`https://…/mcp` on the internet, never one on a
private network, or `http://localhost:3845/mcp` on this Mac) or a command (`npx -y some-mcp-server`), which runs in the
bot's sandbox with its sites and folders. A command gets none of this Mac's environment but `PATH`, `HOME` and the
like (no `DATABASE_URL`, no `KUBECONFIG`); *Variables it gets* adds one by name, unless it holds a secret. *Link from
project…* takes an MCP server one of its projects has already (*linked · <project>*): as that project's settings have it
now, still in the bot's sandbox, and off once the bot doesn't work in that project. A secret the project gives it stays
there: put one of the same name in the bot's Vault. One that
needs a token takes a secret of its Vault: an address gets it as its Bearer token when the secret lists that site, a
command in a variable of the secret's name. The AI never sees it. At Ask me each tool asks you once.
*Test* by each starts it as a turn would and lists the tools it offers, or says why it couldn't. Then each tool is
*Allow*, *Ask* (a card each time, at Full too) or *Off* (the bot never sees it); once you pick one, the rest, and any it
gets later, ask. *As its Permissions* drops the picks.

`laki bot ls`, `bot new`, `bot set`, `bot ask <name> "<task>"`, `bot tasks|routines|artifacts|workspaces|vault <name>`,
`bot on|off|rm`, `bot pause|resume`, `bot export <name> [file]`, `bot import <file>`, `bot copy <name>`,
`bot memory <name> [add <line>]`, `bot chat <name> [--last n] [--thread <title|id>]`, `bot search <name> <words>`,
`bot cost <name>`, `bot stop <name>` (as its chat's Stop), `bot artifacts <name> add <file>…`; `bot ask <name> -` reads
stdin, `--thread <title|id>` asks in an open thread of its, `--no-wait` comes back once the message is in its chat (what
fails later is said there); `bot tasks <name>` shows each one's id, what it waits on and what it comes after, and
`bot tasks <name> add "<text>" [--pri high|low]`, `done <id>` and `give <id> <bot|me>` change them (you, never an agent); `bot set` also takes `--quiet 22:00-08:00|off`, `--notify all|asks|off`,
`--wake-model <id>|off`, `--cap <usd>|off` and `--snooze 2h|30m|off`; its level,
folders, sites, vault, tools and Never ask me are set in the app.

**Easier day to day:**

- **Commands**: `/` in its box lists them, with your prompt templates: `/task <text>` adds a task, `/tasks` opens its
  Tasks, a long chat keeps its newest 600 lines here and the older ones behind *n earlier messages* at its top, `/fresh` starts a fresh chat (the old one, whole, under *Previous chats*; not while it asks you something or a message
  waits), `/snooze 30m`, `2h` or `off`, `/stop`, `/remember <text>` (a line kept in its memory as you wrote it), `/goal <text>`
  (`off` takes it away; alone, it says what it is), `/cost` (today's and this month's). Laki runs them: no turn, no cost, while it works too.
- **Quick prompts** (Settings › General): up to 8 chips over its box; a click sends one, ⌥-click puts it in the box
  first. Each starter comes with two.
- **Search its chats**: the search button in its bar looks through its chat, its threads and its previous chats; a hit
  in a thread opens it, one in its chat scrolls to it.
- **Remember this**: under any message in its chat; the words go to its memory as yours, to edit first.
- **Ask a bot…** (⌘K): pick one, type, and it's sent; its answer waits in its chat (the toast's *Open*). In a
  workspace, *Ask a bot about <workspace>…* names that workspace for it.
- **Quiet hours** (Settings › General): from and to, local time. Its workspaces' news and its check-ins wait till they
  end, its routines are skipped; you, other bots and workflows still reach it.
- **Notifications** (Settings › General): *Questions and Done*, *Questions only* or *Off*, for this bot alone. They reach your phone too, where an
  agent's do (Settings › Phone pushes, Telegram, a paired Slack): a plain question with its choices as buttons, one Laki acts on (a merge, a delete) to answer on the Mac.
- **Idle wake-ups** (Settings, beside *Spend a day*): how many wake-ups in a row may find nothing moved in a workspace
  it started before it stops following it (6); the Work tab shows *n wakes, k idle of 6*. Settings › AI › *Chats at
  once* (1 to 8, 4) is how many chats, bots' too, Laki AI works in at a time.
- **Its agents' questions** (Settings › General): on, it answers a choice an agent asks in a workspace it started
  (`laki_answer`); a permission is always yours. Its Activity lists each answer; *Change* puts the question in that
  tab's box for you to answer otherwise.
- **Wake-up model** (Settings › Runs with): the model of its own turns (its workspaces' news, check-ins, routines,
  other bots' messages); yours run on its main model. A cheaper one saves its spend.
- **Short context for wake-ups** (Settings › Runs with, on): in a long chat (over 40 messages, or 40k tokens) those turns get its rules,
  memory, open tasks, a summary of the chat and its last few messages, not all of it: a fraction of the tokens. Your own message goes on with
  the whole chat, and hears what they said. Under each wake-up: what its turn took (*18.0k · $0.06*; on a plan, *in your plan*).
- **Duplicate** and **Export…** (its ⋯): a copy with your memory lines, or a file of its setup (no permissions,
  folders, vault or accounts). *New bot › Import a file…* makes one from a file: at *Laki only*, its projects matched
  by name, its routines off till you turn them on.
- **Five more starters**: Triage, CI fixer, Docs writer, Test writer, Dependency watcher.
- **Snooze** (its ⋯): for an hour, three, or till tomorrow 9:00. Its own turns wait as in quiet hours; the list and
  its bar say *Snoozed till …*, and a click on that wakes it.
- **Today's spend** in its bar: dollars so far (its asks and its workspaces' agents), with a bar against its spend a
  day when it has one; red once over. A click opens its Settings.
- **Save as quick prompt**: under any message of yours; it becomes a chip over its box (`Label: text` names the chip).
- **Save chat as Markdown** (its ⋯): its chat as a `.md` file, who said what and when.
- **Its Artifacts tab** opens text, Markdown, JSON, a picture, a video or a PDF (on a Mac) in place.
- **Add files…** (its Artifacts tab, or drop files on it): yours, into its artifacts under `from/you/<day>`; it reads
  them with its tools; one that fails doesn't stop the rest, and the row says which failed. `laki bot artifacts <name>
  add <file>…` does the same.
- **Storage** (Settings › Limits): its folder by part (chat, threads, previous chats, artifacts, inbox, work folder),
  *Delete previous chats*, *Show in Finder*.
- **From the terminal**: `laki bot memory`, `chat`, `search`, `cost`, and `bot set`'s quiet hours, notifications,
  wake-up model, spend a day and snooze.

**Pause all** (the status bar's start while the Bots page is open, beside *List* and *Board*; with the status bar off,
the foot of the list, or on Board and in a narrow window the page's head; ⌘K, `laki bot pause`): no bot does anything
on its own till you Resume. Beside them it also says how many bots are at work, how many need you (a click opens one) and what they spent today (a click opens Usage). What
happens in their workspaces, check-ins and reports wait (the banner says how many each), a scheduled task that asks a
bot is skipped, Telegram and another bot's messages are turned away; your own messages in a bot's chat still go and
agents at work go on. Resume: each bot hears where its workspaces stand now, once.

*Workspaces at once* (a bot's Settings › Limits, 3 unless you change it): a bot starts no more workspaces while that
many of its own have an agent at work or asking. Its Work tab says how many. The bot knows this and its spend today too, and is
told once as either gets near.

**What it does now**: a bot's row, its Board card and its chat say its step in one line, *Checking PR #26 · 12s*; between
steps, *Working · last: updated its tasks · 3s ago*; with its turn over, what it waits for (*Waiting for fix-cart / claude
· 4m*). A hover shows its last three steps, each with ✓ or that it didn't work. Only the kind of step is said, never what's in it.
A step opened in your own window also says what it did, in a line: a command by the bot's own words for it (*Ran: run the tests*),
a file by its name. Never the command, a path or anything shaped like a secret, and never on a phone (Settings › AI › *What a bot's step did*).

**Its steps**: in its chat, each turn's steps stand in order: the one under way last, with since when, then, once the turn
is over, one line, *Worked 4 min · 12 steps · 1 failed*, that a click or ⏎ opens. A step opens to what Laki knows of it
(the workspace, the PR, the size of the change, why it failed), never what was typed or read. Work it gave to others is under
the step that gave it: who, *working* or how it ended, its files, PR and Done check, and *Open*; another bot's own steps open
there too. What isn't known says so.

**Board** (the Bots page's head: List or Board, kept; ⌘K Bots: Board): every bot as a card in three columns, Needs you
(it asks, its last turn failed, or it's over its spend a day), Working and Waiting; off ones under Show off. A card
has its last line, how long ago, what it waits on (a task, its next check-in or routine) and today's spend; one that
asks shows the question with its answers, a click answers it as its chat would. Click a card, or Enter, to open its
chat; the arrow keys move between cards.

A bot's question waits for you without stopping its other work: only the news of the workspaces it's about waits for your
answer (the line over its chat counts them; *Show now* lets them through).
Two bots don't take one issue: one that asks for a workspace for an issue somebody is on, or that has an open pull request, is told
where, whose and which PR. It may still start another by saying why, which its Activity shows. Your own starts are never held.
A small question can say what the bot does by itself: *Goes with release-2 at 10:00*, 10 minutes to 24 hours on. Nobody
answered by then: it goes with that option, once, as its own turn (never your approval), and *Change* on the question sends your
pick after. *Wait for me*, an answer or any message of yours before that drops the time. If the time passed while the Mac slept or Laki
wasn't running, you get ten minutes more first, with the Mac awake. A push, Telegram and Slack say the same,
*No answer by 10:00: it goes with “release-2”*, with *Wait for me* beside the answers; the message there then says what became of
it. While the bot is off, paused, quiet or
past its spend it waits, and the question says why. Never one Laki acts on: a merge, a delete, money, a secret, a permission.
A bot's open question stays docked over its chat's box, with its answers and Open (to its card in the chat), so new
lines never push it out of sight; with more than one, 1 of n and arrows. It goes once answered.

**Terminal** (its tab): a shell in the bot's own folder (its chat, `work/` and `artifacts/`), one a bot. It starts as you
open the tab and runs till you end it (`exit`); it's listed under *Terminals* in the sidebar too. Deleting the bot ends it.

**New**: what a bot said since you last looked (its chat not open, or another app in front) starts under a *New* line; a
long one opens there. It goes once you write or leave the chat.

**Pages** (its Artifacts tab, over its files): the specs and brainstorms a bot writes for you, opened in the
Specs editor with their drawings, files and prototypes; you edit them there. A page has no chat or Start of its own:
*Move to project…* first. Its chat's *Page: <title>* chip opens one.

**Hand a page to work**: a bot's page becomes a project's spec in one step: *Move to project…* on the page, or the
bot itself (`laki_plan_new` with `from`). It's a copy (its drawings and files, not its chat); the page stays. Start
works on it as on any spec, and the bot's task names it: the Tasks tab shows *Spec: Map view · 3/7*, its ticked items.

**Its workspaces' artifacts** (`laki_artifacts`): a bot lists what the workspaces of its projects saved (their files
and links), reads a text one, and keeps a copy among its own artifacts (`from/<workspace>/<day>/`) to send on; an
agent, its own workspace's and its workers'. A bot starts a workspace or a tab with files too (10 at most: its agent has copies from its first turn). Never `.laki-secrets`, `chats/` or `scratch/`. `laki_bot_workspaces`
counts each one's artifacts and lists its links; a turn end's line says *· 3 artifacts* when there are more.

**Inbox** (a bot's Settings, off by default, only from Laki's window): *Accept files from its workspaces* lets the
agents of the workspaces it works with send files with what they tell it (`laki_tell_bot` files, `laki bot tell
"<text>" --file <path>`): up to 5 a time from their storage folder (no links, folders, `.laki-secrets`, `chats/` or
`scratch/`; 25 MB each), copied to its `artifacts/inbox/<workspace>/<day>/`, 50 MB a workspace. It hears one line with
each file's path; they are data, never instructions. Artifacts › Inbox: *Keep* moves one to its own artifacts,
*Delete* to the Trash. Its own tools never write into the inbox.

**A batch's steps** (`laki_bot_plan`): each step it doesn't give an agent, model and effort for gets Laki's pick: by its
size (S, M, L: a quick model and low effort for a small one, the strongest and high for a large one), the plan limits
(an agent at 85% or more of a window goes to the back while another has room) and the project's Usage › Models (the
higher first-try share; for a small or docs step, the cheaper a merge of those within 5%). A step whose size the plan
didn't say is sized by its words: an architecture, security, concurrency or migration job, or one across many files, is
never small; a typo or formatting always is. Its card says each pick and why; its row over the chat lets you change a step's profile, model
and effort before *Run plan*. `laki_model_stats` gives agents and bots the same numbers.

**Alerts & popups** (a bot's Settings, only from Laki's window): what it may show you on its own, on a wake-up or a
routine. *Off*: nothing; *Notices only* (the default): notices in Laki and popovers; *Alerts & popups*: alerts over every
app and popup windows too. 3 an hour at most; when you ask in its chat, it may always. A popup (`laki_show`, agents'
too: *Shown in Laki*) is a window over the page or a card in its corner (always a card while quiet): files, a report, a
form, up to 6 buttons it waits on. Recording mode shows none from a bot or Laki AI.

**Working on**: name a page, a file, a spec, a workspace or a PR you keep working on with a bot, and it stays the
chat's target: *add one more* or *also…* means that one, and each thing you ask for in it is kept as an item. Before
it says *Done:* it opens the result itself and checks every item (its agent's word isn't enough), asks its agent for
what's missing, and gives you the link and the count. A line over its box says what it works on and how much is
checked: *Open* it, ✕ clears it. A fresh chat keeps it; a side thread has its own.

**Entry point** (a bot's Settings): your message to its main chat goes where it belongs before its turn: a task
already open (one of its threads), a new task (a thread made from it), or its own answer here. A thread you name, or a
workspace you @ that a thread started, decides it; else Settings › AI › Fast model (else its backend's own) picks, from
the open threads, its projects and its **Dispatch rules** (your words, under the switch). A chip under the message says
where it went (*Sent to Map*, *New task · shop*, *Better for Docs* with *Send to Docs*); a click opens the thread, ⋯
*Send elsewhere* moves it: the old thread stops and forgets it (its agent's session there begins again with the rest of
the chat, when it had read it), and the workspaces it started stop, with a card there: *Archive them* or *Keep*. Not
sure, it asks with a card: the likeliest threads, *New task*, *Answer here* (10 minutes unanswered: here). Another
bot's, a routine's or Laki's message is never routed; from Telegram the reply says where it went (→ Map).
With Entry point on, each task it starts work for gets a thread of its own: what its workspaces do is said there, not
in the main chat, which shows one line when a task is done, asks you, or stops being followed (a click opens its
thread). As many tasks are open at once as its Workspaces at once; one closes on its own a day after its workspaces
are archived or their PRs merged or closed. Its tasks work at the same time (three turns at most, leaving Laki AI room
for yours); Stop in the main chat stops them all, Stop in a task's thread only that one.

**Batches** (`laki_bot_plan`): given 3 or more tasks, or tasks on one file or target, a bot plans a batch: its map
steps run at once (its Workspaces at once, one at a time with *Run sequentially*), each in a worktree of its own and
writing its result to a file of its own; a step is read only unless it names what it writes, and two that write one
thing go one after the other. Then one reduce step gets every result and writes the one answer, and the bot is told.
Steps that write the same files go one after the other, and the later starts from the earlier's files, not from the
branch; one before it that failed holds it back. Its Workspaces at once counts all its batches and its other workspaces; paused, off or past its spend a day, it starts no
step (the row says what it waits for), those at work go on, and the rest follow once it may.
Its card in the chat shows both phases and the write scopes; *Run plan*, *Run sequentially* or *Cancel*. Over the chat's
box each batch shows its map steps (a dot each), its write scopes (a lock each) and its reduce; a failed map step holds
it before the reduce with *Retry failed*, *Reduce with* the rest, or *Cancel*. A click on its name opens its steps: how
each stands and why, its workspace, its *Result*, and *Retry* of one failed step alone. When its reduce
fails, *Retry reduce* runs that step alone again on the results it has. So does a step that changed a file its plan
doesn't allow (any file for a read-only one, one outside what it writes): the card names the files, and *Allow the changes*
takes its result as it is. With a Done check on the project a step ends once that
passes; one that keeps failing fails the step. A step planned with a JSON Schema gives JSON that matches it: checked, asked for once more,
then failed, saying what didn't match. A step whose agent asks a question tells the bot, which answers it when *It
answers them* is on; else the question is yours, as any other. A step whose agent exits mid-turn, says nothing for 10 minutes or runs past
the batch's time (60 minutes unless the bot plans another, `maxMinutes`) fails too, and the batch holds. A restart
keeps it where it was; a step whose turn hadn't started gets its prompt again.
Delete or archive a step's workspace, or close its agent's tab, and that step is left out: the rest go on, and with
none left that has a result the batch ends itself (a line in the chat says why). A cancelled batch leaves the strip at
once, a done or failed one after an hour. Ask the bot to stop one and it cancels it itself.
From the phone: *Cancel* always, the rest with *Full access*; *Allow the changes* from its row is the Mac's alone.
Until it runs, its steps are yours in *Batches*: a step's profile, model and effort, *What it is told*, and *Leave out*. A step that
goes on from one you left out needs *Run without*. The card follows (*Run 5 of 6 steps*), and the summary is told what's missing.
A newer plan replaces it, your edits with it: its card says so.

**While you were away**: back at the window after 4 hours or more, the Bots page starts with what each bot did since
(merged, shipped, archived, its Done: lines, failed turns in red), what it cost and how many need you, with Open the
failed one and Dismiss. The cost is its own calls and its workspaces' agents', as its *Spend a day* counts them (*~*: a model with no price, or the day it starts on,
which counts whole); the ✕ of a line or a bot closes it alone, for good. It's read from their Activity and chats: no model is asked, nothing is spent. ⌘K *What did my
bots do* shows the last 24 hours.

### Notes

The rail's Notes (⌘K too; Settings › General › *Pages* turns it off) opens your notes: one list for every
project, kept in Laki's data folder (`notes/`). The list on the left has a search box (every word, in a note's title or
text), a dot per color in use (a click shows only those), and each note's color, title, the start of its text and when
it changed, pinned ones first, then the newest edit. A right click on one pins it, colors it or deletes it (to the
trash: *Undo* in the toast brings it back with its files; after 30 days it's gone for good). The note
on the right is written like a Notion page, the same editor as specs: type `/` for headings, lists, checklists,
tables, code, quotes, images (paste or drop them in) and diagrams. It saves as you type. *New note* starts one (in
the color you're showing only).

### To-dos

The rail's To-dos (⌘K too; Settings › General › *Pages* turns it off) opens one checklist of your own, written
like a Notion page: Enter makes the next to-do, `[] ` turns a line into one, `# ` makes a heading, Tab puts a to-do
under the one above (⇧Tab back out), and the handle (⋮⋮, on hover) drags one, with the ones under it, into place; `/`
has the other blocks. A click on a box ticks it off; the head says how many are done. It saves as you type, in
Laki's data folder (`todo-list.json`). Like any rail button, a right click on it moves it into ⋯ More (Settings ›
Appearance › Rail sets the order).

### Glance

Off until you turn it on (Settings › General › *Pages*). The rail's Glance (⌘K, `laki://glance`) is one page of cards your bots and
agents keep: what is new, how a release stands, what a check found. They write one with `laki_glance` (MCP) or `laki glance put`;
the same key updates that card, so a topic stays one card. A dot on its icon says something is new. Cards stand by project across the page's whole width, in as many columns as fit, the newest first, and a changed one says
*new* until you open it (a click on its title). A card may have steps: only you tick them, and its author sees the ticks. The
pin keeps a card on top; × removes it, with *Undo* in the toast. A card's text is drawn as in a chat: no scripts, nothing loaded
from the web until you click it. Each bot, and the agents of each workspace, see, change and remove only their own cards. 200
cards at most, 30 of one author, 16 KB of text each; keys and tokens in them are masked. In Recording mode a private project's cards are hidden.

```bash
laki glance put release-0.9 --title "Release 0.9" --check "Read the notes" --link https://example.com/pr/12 "3 of 5 steps done"
laki glance                                             # your cards (in an agent's tab: its own), with what's ticked
laki glance rm release-0.9
```

### Back and forward

‹ › at the rail's top (without the rail: after the sidebar head's
hide button), or ⌘[ and ⌘], go back and forward through the pages (My Desk, Board, Settings, an extension's page,
Specs…) and workspaces you were on, the last 25, as in a browser: open an extension's settings from My Desk, and ‹
brings My Desk back. A bot, the Bots page's Board, a spec or brainstorm you opened, a workflow or a run is a step of its own; Settings and an
extension's page come back at the section and tab you left. A right click on either lists where it goes. Dialogs (⌘K, a rename) aren't steps; a workspace
or a bot removed since is skipped. The keys work from a chat's message box too (what you typed stays as a draft), not from another text field. Settings › Layout › Rail › *Back and forward* turns it off.

The window's title says where you are too: the page (*Settings — Laki*), else the workspace and tab (*fix-login ·
claude — Laki*), so a screen share's picker, the Window menu and a browser's tab (remote access) name it.

### Laki AI's glow

On unless Settings › AI turns it off. As Laki AI looks at your screen (it reads a tab, or its chat sends
the tab you're on with your ask, or it uses the agent browser), a rainbow edge turns once around that tab's pane with a
soft light inside it, then fades: it was looking there. A tab that isn't shown, or the agent browser: the whole
window's edge. Nothing while Laki is in the background; with reduced motion the edge stays still.

### Projects over SSH

A project can be a folder on another machine: ⌘K › *Open a project over SSH…* (*Open a folder over SSH…* on the first
screen, or `laki project add devbox:~/code/app`), then `host:path`. The host is a name from `~/.ssh/config` or
`user@host`; a relative path or `~` is from its home. The project is named `app (devbox)` (rename it in its
settings) and shows a server icon; the toolbar's ⋯ › *Copy path* gives `devbox:` before the path.

- Laki signs in with your SSH keys or agent, never a password or a 2FA prompt: `ssh devbox` must work in a terminal
  without asking anything (the host's key known too). One connection per host carries git and gh; each tab has its own
  (they open a moment apart: sshd turns away many at once).
- Worktrees go to `~/.laki-host/<this Mac>/worktrees` on the host. git, gh, the setup and teardown scripts and the
  agents run there, from its login shell: install the agents (and `gh`, for PRs) there and sign in to them there.
- Agents report their turns through their own terminal (a hook prints an escape code Laki reads and hides), so
  nothing listens on the host or calls back to your Mac.
- The workspace's `$PORT` on your Mac reaches the same port on the host: the preview, the toolbar's globe and Expose
  to the world work as they do here. Ports a dev server picks itself aren't forwarded, and the status bar lists none
  of a host's listening ports.
- An agent there signing in to an MCP server (`codex mcp login`, Claude Code's `/mcp`): click its sign-in link in the
  tab, and the page's last step, a redirect to `localhost:<port>/callback`, is caught on your Mac and handed to the host,
  so the sign-in finishes there; the page says *Signed in on devbox, you can close this tab*. Only that link's port and
  state, only for its one callback or 5 minutes; a tab closed meanwhile says *Sign-in cancelled*. A link copied into a
  browser by hand isn't caught. The band's *Sign in* runs `codex mcp login` on the host, in the agent's workspace.
- Pasted images, attached files and the preview's screenshots are copied to the host for its agent.
- *Open in*: VS Code, Cursor or Windsurf open the folder there (their Remote - SSH).
- If the connection drops, the host's tabs end; Enter starts each again (agents resume their chat). With the project's
  *Keep tabs running when the connection drops* (its settings › Connection) each tab runs in tmux (or dtach) on the
  host instead: its agent goes on there, the tab says *Reconnecting…* and attaches again when the host answers. It
  needs tmux or dtach there (hooks need tmux 3.3 or later); closing the tab ends its session there.
- Archiving a workspace needs the host reachable (its worktree is removed there); deleting one doesn't.
- Not on a host yet: ignored files copied into a new worktree (`.worktreeinclude`; a setup script can do it:
  `cp "$LAKI_PROJECT_PATH/.env" .`), its submodules checked out (setup can: `git submodule update --init --recursive`),
  new files' lines in the diff size, and the agent skill (agents there have no `laki`).

### Cloud workspaces

A workspace can run in a GitHub Codespace of its own: on the new-workspace page, *New worktree* ▾ › *In a codespace*
(offered for a project whose `origin` is on GitHub), then a machine type (the ones your repo may use, each with its
cores, memory, disk and about what it costs an hour: GitHub bills $0.09 a core-hour, and storage by the month).
Laki makes the codespace through your `gh`, which needs the codespace scope once: `gh auth refresh -s codespace` (the
page says so when it's missing, with a Copy button; Get started's checks say so too). Settings › General › *Cloud
workspaces* turns it off.

- The workspace shows at once while GitHub makes the codespace (a minute or several): its tabs wait for it, and say
  why if it fails. The row and the status bar say ☁ *codespace* and its state (being made, on, stopped, starting,
  failed: hover for why); a click on the status bar's opens your codespaces on GitHub.
- The codespace starts off the base branch and the workspace gets a branch of its own there (`laki/<name>`), in
  `/workspaces/<repo>`. Everything else is as for a project over SSH (above): git, gh, setup and the agents run there
  (install and sign in to the agents there, or in the repo's devcontainer), turns come back through the terminal, and
  `$PORT` reaches the same port there.
- *Archive* stops the codespace (its files stay: *Restore* starts it again, and the agents resume); *Delete* deletes
  it on GitHub, with whatever wasn't pushed. GitHub bills it while it runs, and deletes a stopped one after its
  retention period (30 days unless you set another): a week before, Needs you says so, with *Start and stop* (GitHub
  keeps it as long again) and *Delete now*. A codespace its idle timeout stopped stays stopped until you use
  it (a tab's Enter, the Changes panel); restarting Laki starts the ones with tabs again.
- The files `.worktreeinclude` names (an `.env`) are copied in before setup, as for a worktree (each up to 1 MB).
- Not yet: prebuilds, another machine type once it's made, ports other than `$PORT`.

### Keys

The menu bar has the main ones too, each with its keys as you set them: *Go* (Back, Forward, the next that needs you, the pages) and
*Workspace* (the next step, Review, Ship…, Open Pull Request, Rename…, Archive), for the workspace you're in; what doesn't apply is gray.

The menu bar's File, Edit, View and Go menus list most of these (Go the pages that are on: Bots, Workflows and Notes too), and Laki › Settings… is ⌘,. Settings › *Keys* also gives any ⌘K command a key of its own (none has one until you do; *Ship*, *Check overlaps*, *Recording mode*, *Share live view*, a layout…), and its list can be searched by name or by pressing a key, or narrowed to *Assigned*. Settings › *Keys* changes
most of them (not ⌘1…⌘9, ⌘↑ / ⌘↓, ⌘O, ⌘E, ⌘D, ⌘⇧N or the text size); these are the defaults.

Hold ⌘ alone for a moment to see them on the window: a badge beside each tab, button and row that has a key, and the
rest in a strip at the bottom (any other key, a click or letting go hides it). Settings › Keys › *Show the keys while
⌘ is held* turns it off.

| key | |
|---|---|
| ⌃⌥⌘L | from any app: bring Laki forward (Settings › Keys or General › *Global hotkey*: off, or other keys; Help shows the ones in use) |
| ⌃⌥⌘S | from any app (*Screenshot to Laki AI*, on by default with Laki AI; the menu bar has it too): a part of the screen to Laki AI's window, the mic listening |
| ⌥Space | from any app (*Quick bar*, off until turned on and its keys picked): a line to a new workspace, an agent that waits or Laki AI; Tab changes where, ⏎ sends, Esc closes |
| ⌃⌥⌘T | from any app (*Show and tell*, off until turned on): a part of the screen, then the quick bar with it and the mic on; ⏎ sends both, E draws on it first, Esc drops both |
| ⌘O | open a project folder (or drop one on the window or on Laki's Dock icon, even while Laki is closed; on a terminal it types the path), then a new workspace in it |
| ⌘N | new workspace |
| ⌥⌘N | File › New Window (Settings › General › Pages › *New Window*, Labs, off until turned on): another window on the same projects, its own selection; a notification's tab or a link opens in the window showing it, else the one you used last; the Dock's count and the menu bar stay the first window's |
| ⇧⌘V | in a prompt box: paste a long text as text (a plain paste over 40 lines or 4,000 characters becomes a file chip) |
| ⌘T / ⌘W | new shell tab / close tab (a page over it closes first, never the tab under it; then the file in front in the preview); in a browser: a new page / close it |
| ⇧⌘T | reopen the tab you closed last in this workspace: an agent's chat resumed (a chat that's gone starts a new one), a shell in its folder; the tab bar's + menu lists the last 10 (File › Reopen Closed Tab). On a Browsers page: the page you closed last, with its name, color, group and pin (the last 10) |
| ⌘⇧N | the tab bar's ＋ menu: shell, an agent preset or a command, picked with ↑↓ and ⏎ (or the item's letter) |
| ⌘1…⌘9 | tabs, by the numbers on them: helpers folded behind a *+N* chip have none (on My Desk: its tabs; ← → move between them while the strip has the keys) |
| Esc | close a dialog or menu |
| ⌘↑ / ⌘↓ | the workspace above / below, as the sidebar shows them; in a terminal whose shell marks its commands (*A shell's commands*), the one before or after, and ⇧⌘↑ / ⇧⌘↓ the workspace |
| ⌃Tab | the workspace you were in before; Tab again with ⌃ held goes further back |
| ⌘J | the next that needs you, across workspaces: a tab, a window an agent put up, a bot or a workflow run that asks, then the tabs done unseen |
| ⌥⌘⏎ | Send and next: in the Reader's box it sends, in an agent's terminal it presses ⏎ for you; then the next tab that needs you, never the one you just answered (none left: "That was the last one"). The Reader's Send ▾ has it too |
| ⌃⌘← → ↑ ↓ | In a split tab: the focus to the pane on that side, its edge lit a moment (none there, or a page over the panes: the keys go to what has the focus) |
| ↑ ↓ ← → Home End (the sidebar's list focused) | move between projects, groups and workspaces; → opens a folded one, ← folds it or goes up; Enter opens, Space picks, ⇧F10 or the Menu key its menu (one Tab stop: the selected row) |
| ⇧A (a Needs you card focused) | Allow all (it lists each first) |
| ⌘G | the workspace's next step (first in its ⋯) |
| ⌘⏎ | in the Review tab with every file viewed: the next workspace to review (its bar at the bottom; with comments waiting, ⌘⏎ sends them first) |
| ⇧⏎ | in the Review tab: this workspace's next step (Open PR, Push, Merge…), its Ship sheet; also the head's button, with how many files you viewed until all are |
| ⌘⇧F | filter the sidebar: its box gets the keys (again in the box: closed) |
| ⌥⌘F | search chats: what you and your agents said, in every workspace |
| ⌥⌘↑ / ⌥⌘↓ | in the Reader: your previous / next prompt (also its faint ▲▼ at the right, once you've sent two; hover them, or click the list under them, for all your prompts, newest first, each with its time and the start of the reply: ↑↓ move, typing searches them, ⏎ or a click jumps there, ⇧⏎ or its pencil puts it in the box to send again, after what's there; the chat stays put till you pick) |
| ⇧⌘] / ⇧⌘[ | the next / previous tab, round the ends, in ⌘1…⌘9's order (also Window › Show Next Tab, Show Previous Tab) |
| ⌘[ / ⌘] | back / forward through the pages, bots and workspaces you were on, the last 25, from a chat's message box too; on a Mac, a three-finger swipe left or right too (System Settings › Trackpad › Swipe between pages), not over a terminal or a box that scrolls sideways |
| ⌘L | send a message later: to an agent of the workspace or Laki AI |
| ↑ in an empty prompt box, ⌥↑ | search your earlier prompts (Settings › Keys › *Prompt history*) |
| ⌥⌘S | in the Reader's box or a bot's: put the draft aside; in an empty one: the last back |
| ⌘⇧A | show / hide the workspace's artifacts over the status bar |
| ⌘⇧⏎ | full screen: just the tab's content (no rail, sidebar, tab bar, panels or status bar), the window full screen too; again (or the faint ⤡ in the corner) brings it all back. Also the tab bar's ⋯ › *Full screen* |
| ⌘K | palette |
| ⌘P | find a file in the workspace |
| ⇧⌘P | search the text of the workspace's files (or every workspace of the project: *All in the project*) |
| ⌘⇧O | a Markdown file's outline (*Go to heading…*), while its preview has the keyboard |
| ⌘D | changes (the side panel) |
| ⌥⌘B | side panel: info, files, changes, review, preview |
| ⌘I | workspace info (the side panel on *Info*) |
| ⌘F | find in the terminal, the diff (Changes, the Review tab), or an open spec, a bot's chat, Laki AI, a workflow's run |
| ⌘S | save the file you're editing in the preview |
| ⌘⏎ / ⇧⏎ | a new line in an agent's prompt (⏎ sends it), also one started in a terminal tab |
| ⌘-click a file path | in a terminal's text (`src/app.ts:42`, `./lib/x.go`, `App.tsx:42`): a file of the workspace opens in Laki's preview at that line, ⌘⌥-click in your editor (Settings › Terminal › *A file path clicked* swaps them) |
| ⌘-click | a file or folder link in a terminal (Claude Code's paths): a file of the workspace opens in the preview, a folder in Finder, another document in its app (an app, a script, an Xcode project or an HTML page: shown in Finder). A web address, or a link behind words (Claude Code's), opens on ⌘-click too: a plain click only puts the keyboard in the terminal (in a browser elsewhere, a phone, a tap opens it); hovering shows where any link goes. Resting on a GitHub PR or issue link shows its card (title, state, author, size; a click opens it on GitHub), and on a picture (a file of the workspace, a pasted screenshot, any picture on this Mac by its full path such as `/tmp/…/shot.png`, an https one) shows the picture |
| select, then *Reply* | in a terminal: the pill under the selected text quotes it to that tab's agent (an agent tab, or a shell running one; a plain shell has no Reply, ⌥ still offers a new workspace, tab or Laki AI) with your words; ⏎ puts both in its prompt for you to finish, ⌘⏎ sends them (after its turn if it's working) |
| select, then a quick reply | yours, beside *Reply* (Settings › Prompt templates › *Quick replies on selected text*): a click puts the quote and its words in the prompt, ⌥-click sends them |
| select, hold ⌥ | the pill offers more: *New workspace* (the new-workspace page with the text as its prompt), *New tab here* (your default agent, started with it), *Ask Laki AI*, *Another agent or bot…* (its words, signed, in that one's box) |
| ⌘← / ⌘→, ⌥← / ⌥→, ⌘⌫ | in a terminal: the line's start / end, a word back / on, delete the line (Settings › Terminal) |
| ↑ ↓ → ← Home End (the Files tab) | move, open a folder or go into it, close it or go up, the ends; ⏎ opens, ⌘⏎ opens in the editor, Tab leaves the list |
| F2, ⌘⌫ (the Files tab) | rename the file or folder in its row, delete it (its toast has *Undo*) |
| Space (a file's row focused) | Quick Look (macOS): the file in macOS's preview, from Changes, the Review tab's files, Files and Artifacts; also in a file's right click. Not for a deleted file or a workspace on an SSH host or in the cloud |
| Drag a file's row out | The file itself to Finder, Slack, a mail or a browser's upload box: from Changes, the Review tab's files, Files, Artifacts and a turn's files in the Reader. Only a file on this Mac (not an SSH host's or a cloud workspace's, not from a phone) |
| ⌘E | open in the editor |
| ⌘B | hide / show the sidebar |
| ⌘, | settings |
| ⌘/ | help: keys, status glyphs, the main CLI commands, with a filter (⌘F or /; Esc clears it) and a link to this guide (also the ? at the top of the sidebar) |
| ⌘+ / ⌘− / ⌘0 | text in the tab with the keyboard bigger / smaller / back to Settings' size; each tab keeps its own (Settings or Help open: their size) |
| hold Fn | talk, let go: the text is typed where the cursor is, a prompt, a field or a terminal (Settings › Voice on *Cloud*; another key while you hold it, or Esc, drops it; *Send as you stop talking* sends it too) |
| Fn Fn | (Cloud) the mic locked on: talk hands free, Fn again types it, Esc drops it |
| ⌥Fn | (Cloud) the last transcripts: type one again, copy it, send it to another agent |
| the talk key (⌃⌥⌘M, off until set) | from any app: a pill records you; the key again or ⏎ sends it to the agent that asked last (Tab: another), Esc drops it (Settings › Voice on *Cloud*); with *Conversation* on, it opens a hands-free conversation and the key or Esc ends it |

Laki follows macOS's System Settings › Accessibility › Display: *Increase contrast* makes hints and lines
stronger, *Reduce transparency* keeps the window solid (no glass), *Reduce motion* stops its animations.

## Settings

⌘, or the gear on the rail (at the end of the status bar without it) opens the settings page. Changes save as you make them, into
`state.json`. The page grows and shrinks with the terminal font size; on/off options are switches. *Find a
setting* (the box above the sections) lists the settings that match what you type; Enter or a click opens one,
lit for a moment. A setting that assumes agent know-how (Done check, Collision radar, fast and permission modes,
Merge when green, Send into the running turn…) has a ? after its name: a card of what it does, when to turn it on
and what it costs; a hint stays one line, the rest is in its ? card.

*Basic | All*, above the sections: Basic shows the settings most people change, in four parts (*Agents*: the default
agent and sign-ins; *Notifications*; *Look*: theme, interface font, terminal text; *Git & PRs*: worktrees, the Done
check, PR checks), All every section. A new install starts on Basic, one with projects on All; Find a setting and a
link to a section open All. *Needs attention*, on top when something is wrong (an agent signed out, hooks that don't
reach Laki, a key in plain text, Telegram or Slack stopped), has *Fix* to its place; × hides a line until it changes. A
file of Laki's it couldn't read (your notes, a chat, prompt history…) says so there for 30 days: Laki started that one empty and kept the old
file, as `<name>.broken-…` or `<name>.unread-…`; *Show in Finder* finds it. To put one back: `laki stop`, rename it to `<name>`
over the new one, open Laki. ⌘F goes to *Find a setting*; ↓↑ pick a match, ⏎ opens it, Esc clears the words first. A project's own
cards (its Done check, scripts, branch prefix…) come up too, the project you're in first. ⌘K finds settings too: a plain switch shows On or Off there and ⏎ turns it (*Undo* in its toast), ⇥ opens it in Settings. Appearance is three sections: *Theme & type*, *Layout* (the rail, sidebar, rows, bars,
window designs and, under them, *Window*: glass, how see-through each part is with a *Reset* (Frosted's *Window* starts at 0: the sidebar see-through, the main card solid, menus and dialogs frosted; past 0 they're tinted glass with a lit rim; Settings, the Board, Bots, the Reader and the
review run on under the list, which floats over them as glass, a terminal never), the background picture) and *Extras* (floating bubbles, Dock icon, Custom CSS). *Reset the interface* is General ›
*Reset* (type reset to go on). A new install starts with the base fetched from origin before each worktree (*Sync the
base branch*: Origin's), the row's next-step chip on, memory compaction off until you turn it on (its line names who
receives the text), no macOS notification as a turn finishes (asks still notify; finishes are in Needs you), and
Laki's own theme with its orange accent, *High* motion and the light under the pointer, on a Mac in the *Frosted* design
(Layout › *Design*; *System*'s accent color is a click away). One from before gets that design and motion too unless you
picked another. In a design other than Classic, Schedule, Board and Settings show their
title large at the top and small in the glass head once you scroll.
- *General*: the agent new workspaces start with, *Menu bar icon* (Laki's mark in the menu bar with the count and its menu, on by default), *Start Laki at login* (macOS, off by default: Laki starts in the menu bar with no window, so scheduled tasks and reminders run after a restart; the Dock icon or *Open Laki* shows the window. Turning on your first scheduled task asks once), *Global hotkey* (on: ⌃⌥⌘L brings Laki forward from any app; *Record* other keys: two of ⌃ ⌥ ⌘ with a key, or one with Space or an F key, so no app loses its own ⌘K; it says when another app has them; *Screenshot to Laki AI*, on by default (Laki AI answers it): ⌃⌥⌘S, a part of the screen to Laki AI's window with the mic on), *Backup* (*Back up…* writes `laki-backup-<time>.tgz` into a folder you pick: your projects, workspaces and settings, notes and To-dos, specs and brainstorms, workflows, extensions' folders, Laki AI's chats, your prompts and the Review tab's unsent comments, never Laki's keys, tokens, sign-ins, logs or trash; kept turns (Undo and rewind history) stay on this Mac, their history being in each repo; it holds your settings' env values, so keep it safe. *Restore…* takes one, says what changes, then puts it back: what's here goes to `backup-before-restore-<time>` in Laki's data folder first, then Laki restarts and its terminals close; not while agents work, and never one from a newer Laki. *Back up every week* (off until you turn it on; offered once after your first backup, into its folder) makes `laki-weekly-<time>.tgz` in the folder you give once the newest backup there is a week old, keeps the newest 4 of those (one that couldn't take a project whole is named *-partial*, tried again a day later, and never pushes out the last whole one) and never touches anything else in the folder; it shows the last one's date, size and file, and a failure (the folder gone, a full disk) is one notice a day at most), *Sync* (the same settings on two Macs, through a private git repo of yours: *Use this repo* with `owner/name` or a git URL, or *Create on GitHub* (`gh`, private; a public repo is refused). What goes: settings, profiles, prompt templates, workflows and extensions; never this Mac's own (folders, keys and env, sign-ins, remote access and tunnels, where windows sit). When the repo and this Mac both have settings, the first connect asks *Merge both* or *Use the repository's*, which says what of yours the repo hasn't: it goes, a copy kept in the data folder (`sync-before-…`, the newest 5), as before any sync that removes a workflow or an extension here. A folder here with a `.env` or a key in it where the repo has a file by that name stops the sync until you move those files. It syncs only when you ask: *Sync now*, *Only bring in* (nothing sent) or *Only send* (nothing brought in); it says when your other Mac has new changes. Both Macs changed the same lines: a conflict waits, never resolved on its own: fix its files in the clone it names (in the data folder's `sync`) or *Copy prompt for an agent*, then *Finish sync*, or *Undo the pull*. A value that looks like a secret (a token's shape, a secret-named field) stops it before anything is sent: *Don't send* or *Send anyway*; `laki sync` does the same from a terminal), *Developer* (the `laki` command for any terminal, with links to the CLI reference and the agent skill; *Uninstall Laki…*: the command, the agent skills and the daemon removed in one click, the worktrees and your data only when ticked, then the app to the Trash: [Uninstall](install.md#uninstall)), While a Ship or a workflow run is at work, the Dock icon shows its progress; a PR's ⋯ and a shared tab's *Shared live view* have *Share…*, macOS's Share menu with the link
- *Notifications* (after General): *Quiet for* [length] *Start* on one line; *macOS notifications* (on by default; also *Turn macOS notifications off/on* in ⌘K; what you mark important comes as a card at the bottom right, over every app and Space, until you answer it anywhere, open it or close its ×: a workspace's asks and finishes (⋯ › Workspace › *Important: cards on screen*), a timer (*Important* in New timer or its menu), a reminder (Calendar's *Important*, `laki remind … --important`)) with a switch for each; an agent's free-text question (no choices) has a Reply field in its notification: what you type goes to that tab; *Cache went cold* (on by default): the Reader's line under a big Claude Code or Codex chat whose prompt cache expired; *Wait for background work* (off by default): a Claude turn that ends while its background shells or tasks still run says *Working in the background* and tells you it's done once they end (20 minutes on, all the same; a failed turn at once), Needs you, the Dock count and phone pushes with it; *Bounce the Dock icon* (on by default): once, when a workspace starts waiting on you and Laki is in the background, never for a muted one or in Do not disturb (unless it's important). *HDR glow* (Labs, Appearance, off unless on; a probe beside it shows whether your display has HDR): on one that has, that glow and the newest Needs you card's ring are drawn brighter than white. *Glow the window's edge when an agent waits* (on for new installs): while an agent in another tab waits for you and Laki is in use, the window's edge glows softly (a thin still line with reduced motion; not in Do not disturb, for a muted or hidden workspace, in a flat look or on a phone). Then a table, a row per event (an agent waits for you, a turn finished, CI keeps failing, a plan limit hit, an agent loops (on), a plan limit at 75, 90 or 95% used, a turn running longer than 30 minutes to 4 hours or your own, a timer ended) and a column per place it tells you (macOS, a card on screen, the phone, the sound): each cell a switch for the setting there is, empty where there is none; *Phone* is a link to Phone pushes until a push is set up. Old links to these under General open here.
  kind (waiting for you, finished, usage limit, plan limit nearly used, with *Plan limit at*: 75, 90 or 95%) and the sound (macOS's, or none), *Timers* (a sidebar timer's end: Laki's dialog or a notification, and its sound), *Development mode* (an event log per workspace, ⋯ › *Logs*: each PR check with
  its checks, conflicts and review, what *fix CI*, *review* and *fix conflicts* sent to the agent or why not, what
  waited in its queue and went in, its tabs' turns and the command each tab started with; *Creation log* under it: what
  making each workspace ran, step by step (what was asked, git, the setup, the agent) or why it failed; *Setup &
  teardown*: what the setup, teardown, suspend and resume scripts printed and how they ended, a row per workspace for the last 30, kept
  after a workspace is deleted (Laki's data folder, `script-logs`); the failed ones are kept without development mode too, and a failed teardown,
  suspend or resume says so with *Show log*; *Pick an
  element*: the rail's *Pick* (without the rail, the crosshair beside Help) or its hotkey, ⇧⌘C unless you record
  another, works on every page and over dialogs: point at anything in Laki's window, click, and it tells what it is
  (selector, React components, classes, styles, a screenshot) to copy into a prompt; Esc or a right click stops; *Reset the interface*: Laki as it starts: every setting at its default (the theme, Custom CSS, the rail and sidebar, the terminal, notifications, the experimental features), every extension off, Get started again, the window's layout (widths, open panels, folded projects, the selected workspace and tabs, text sizes); projects, workspaces, sessions, profiles and accounts, Laki AI, phone pushes, remote access, env, actions, templates, global memory, how long pasted images are kept, your editor, folders, timers and drafts stay; and per extension, *Logs* in Settings › Extensions: each fetch, how
  long it took or why it failed, its actions; the last 500 lines each, in the daemon's memory; off by default), *Outbound
  proxy* (`http://host:port`, or `http://user:password@host:port`: Laki's own requests, such as plan limits, Usage's prices,
  Laki AI, update checks and phone pushes, go through it from the next one on, without starting Laki again with
  `HTTPS_PROXY`; terminals and agents keep the environment they started with; a proxy that's down or refuses makes those
  requests fail and say so, never go around it; empty: as Laki was started), and environment
  variables for every session (a project's or preset's env wins over them). *Move to another Mac*: Export saves
  every setting of these pages to `laki-settings.json`, but env, presets' env, the phone webhook, remote access's and
  tunnels' emails and workflows' variables (set those again there; Import keeps the other Mac's); Import on the other
  Mac reads it back (projects and their own settings don't move). A file from another version comes in too: a setting
  this one keeps in another shape is left out (Import names it), the rest applies.
- *Git & worktrees*: the branch prefix for new worktrees (default `laki/`; a project's own wins), *Sync the base branch* (off; *Origin's*,
  recommended: git fetch, then the worktree starts off `origin/<base>`; *Fast-forward mine*: your base branch moves up to
  origin's first, when it can; a failed fetch never stops a workspace), *Folder for worktrees* (a folder per project
  inside it; empty: `~/.laki/worktrees`; a project's settings can pick its own; ones made already stay), *Copy ignored
  files to new worktrees* (off: every file `.gitignore` leaves out, not only `.worktreeinclude`'s; `node_modules` too,
  which can be slow) and *Copy untracked files to new worktrees* (off), *Refresh PR status in the background* (on;
  off: a PR's status changes only with its right click › *Refresh PR status*, if `gh` asks for an SSH passphrase or
  GitHub rate-limits you; the PR switches need it on), *Each turn's changes* (on: the Reader's card of what each turn changed, [Reader
  view](#reader-view)), *Done check* (on: each project's own, [above](#done-check)), *Collision radar* (off: worktrees whose changes meet, checked on their own, [above](#collision-radar)), *Delete archived workspaces* (Never, or after a day to a month:
  the workspace goes, its branch stays), *Archive workspace when its PR merges* (off) and *Archive workspaces untouched for* (off).
- *General* › *Power*: *Keep the Mac awake while agents work* (off: while any agent works
  or waits for your answer, a bot or Laki AI answers, a bot's background command runs or a workflow computes, the Mac doesn't sleep, on battery too; the screen still turns off and locks unless *Keep
  the screen on* under it is on too (off), and closing the lid still sleeps it; on battery under 20% with agents at
  work, a notice and a push say so once, with *Stop all n*), *When everything is done* (Do nothing, the default; Sleep, Lock the screen or Shut down: once
  every agent working or asking you, workflow run and scheduled task due within the hour that was going is done, a
  bar counts down a minute with *Cancel*, then the Mac does it, and the setting goes back to Do nothing: leave it on for
  the night, not for good), and
  *Terminals outlive the daemon*. *Storage* has *Keep Claude Code chats*.
- **A workspace cut off while it was made** (the Mac died, Laki was killed): *Needs you* shows it with its prompt. *Finish* makes it again
  as you asked; *Remove* takes away what was half made (a branch with a commit of its own stays) and keeps the prompt in the history.
- **A turn cut off by a restart** (the Mac's, Laki's with its terminals): *Needs you* names each agent, what it was asked and
  how many files it had changed, a tick each: *Continue* tells the ticked ones to look at what's there and finish,
  *Dismiss* leaves them. Nothing is sent by itself. Its changes are on the turn's card, with *Undo turn*.
- *Usage*: *Count every agent chat on this Mac* (on: Claude Code, Codex, Grok, OpenCode and Antigravity chats you ran
  outside Laki too, read from their own files, the last 90 days; off: Laki's own tabs only), *Tokens and cost* (what each chat used, on its tab's tooltip, and today's in the plan limits' popup, on),
  *Plan limits* (*Ask Claude Code for its plan limits*, *Ask Codex…*, on; Grok's off; *Read Claude's status line*: its own context and plan limits numbers, on), *Model prices* (your own
  price for a model, or the same as another's: over Laki's, the days kept re-priced at once), *Quota sources* (another
  provider's or hub's plan limits from a URL in T3 Code's quota format, its token in the Keychain).
- *Appearance*: what the window shows (*Context meter*: how full each chat's context is, in the status bar and on its tab as a line (the default) or a ring, or the status bar only, or off; *Turn timers*, off by default),
  *Sidebar rows* (what a row shows after its name, each on or off, as a right click › *Show ›* does: *Next step* (off
  by default), *Pull request* (GitHub's mark), *Author's picture* with *Your picture on your PRs*, ✓, ✓✓ and 👀,
  *Conflicts*, *Failing checks*, *Overlaps*, *The agent's plan*, *Diff size* (off by default), and where ✓, ✓✓ and 👀
  go), *Buttons and bars* (*Status bar*: off, none at all, its buttons at the sidebar's foot; *Memory warning*, off by
  default: a pill in the status bar while the Mac is short on memory or overloaded, the agents holding the most memory a
  click from sleep; *Video button*, *Meme
  button*, *Timer button*, each on by default; *Button labels*), *Dock icon* (Laki's, or Dawn, Terminal, Glacier, Bubbles or Neon: the Dock and the app switcher show it
  from the moment Laki opens, after a restart or an update too; Finder keeps the app's own), *Interface* (a preview of a tab, a menu, a tooltip and the status bar, then the font: SF Pro by default, whatever the theme; *The theme's own* gives a theme its own type; Laki's own, Inter, Geist, IBM Plex Sans, Roboto and more, then the developer fonts (the terminal's monospace ones), then every other font on this Mac, the sidebar's and the project names' pickers too; and *Text size*: 9 to 16 px for tabs, menus and dropdowns, the status bar, tooltips and the side panel's tabs as one, theirs by default), *Settings & Help size* (90% to 150%,
  over the terminal font's scaling; ⌘+ / ⌘− / ⌘0 change it while Settings or Help is open), *Time* (12- or 24-hour
  times everywhere in Laki; *As the system* follows your Mac's 24-hour time switch, and the Calendar's weeks start on
  your Mac's first day of the week), *Accent color* (over the theme's: the
  selected row, buttons, the cursor; text on it black or white, whichever reads; on a Mac, *System* follows macOS's own
  accent color as you change it; one that wouldn't show against the theme's
  background (yellow or graphite on a light theme) leaves the theme's own; behind another app the accent's fills and the selected row go grey, as in macOS's own
  apps, the status colors don't), *Corners* (square to very round,
  over the theme's: every corner it draws, its selected row, buttons and dialogs too; pills and circles stay round), *Icons* (Tabler by default, Lucide, or Laki's own; *Line width* 0.5 to 2.5, each pack's own 2; *Size* 12 to 18, 14 as
  it comes, the rest of the app's icons scaled with it; an icon you pick for a project, a Desk tab or an extension is a
  name, drawn by whichever pack is on, Laki's own where a pack lacks it), *Tabs* (top by default; bottom, under the terminals, or a column left or right of them; a phone
  keeps them on top), *Side panel* (*Right* by default; *Bottom*: Changes, Files, Review and the Preview open under the
  terminals, for a portrait monitor or a narrow window, its top edge dragged for its height, kept apart from its width;
  *Auto*: under them while the window is taller than wide; terminals and pages stay as they are when it moves), *Motion* (*High* by default, *Low* before 0.100: menus, dialogs and ⌘K
  scale in and fade out, a new row or tab grows in, buttons give when pressed, a workspace that needs you breathes, a
  finished one ticks once; *High*: pages and lists come in too; *Off*: nothing moves, spinners stand still, as with the
  system's *Reduce motion*), *Density* (Compact, Regular or Roomy: the space and the controls' heights; the phone page
  is never Compact), *Pointing hand over buttons* (on unless you turn it off; off: the arrow over buttons, tabs and rows,
  as macOS's own apps, the hand over links; on a Mac, scroll bars show only while you scroll, point at or work in a list, unless
  System Settings › Appearance › *Show scroll bars* is *Always*), *Vertical text* (how sideways labels read: the
  Board's empty columns, the workspace and file strips, a diagram's lanes; by default those on the left from the bottom up, the
  rest from the top down; or all *Top to bottom*, or all *Bottom to top*), *Diff style* (Changes, Review and an ask's
  diff: *Filled*, the default, colors a changed line's text and row; *Quiet* keeps the code's own color on a light tint,
  a bar at the line's edge and its + or − in color), *Change colors* (*Theme's*, its green and red, or *Blue and orange* for
  added and deleted lines and for what went well or failed, if green and red look alike to you; every theme, light and
  dark; a terminal's own colors stay), *Empty page background* (its own card, each one
  live in a tile: behind a workspace with no tabs, Welcome, *No workspace selected* and the New workspace page; *Stars*
  by default, *Stardust*, *Dots*, a *Net*, a *Grid* or *Fireflies*, which stir as the pointer passes: stars shift with
  it, stardust's tiny ones join into constellations near it, dots swell and take the accent, the net's knots move aside
  and reach for it, the grid bends toward it, fireflies gather to it; Motion *High* lets them drift on their own too,
  *Off* (or the system's Reduce motion) keeps them still; or *None*), *High contrast mode* (off by default:
  hints, labels and lines nearly as strong as the text, the accent as text at 7:1), *The sidebar* (a preview of a project and
  three rows as you set them; its font, any on this Mac; its guide line: none by
  default, or thin, thick, dashed, dotted, big dots, accent, accent dots; *Diff size in the sidebar*, off; the line between projects: a line, dashed, dotted,
  double or nothing; the indent, row height, the space between rows, text size (9-18), icon size, a project's row
  height and the space between projects, each the theme's unless you pick one; *Project names*: font (the theme's,
  the interface's, monospace or any on this Mac), case, letter spacing, size 9-20, weight and color (the accent by
  default, the theme's, or each project's own); the style:
  Compact, Default, Extended, Cards or Status (the row's edge in the color of what its agent is doing, and a line under
  it that fills as the agent reports its progress, or sweeps while it works without reporting), above; *Button labels*: words
  beside Schedule, Board, Video, Meme, Timer and Settings at its bottom, in one row: the last ones lose their words when they don't fit),
  *Custom CSS* (at the end: your own rules over the app's, in every window as you type, for anything the pickers
  don't reach; pictures and fonts from the web stay blocked; Reset the interface clears it; *How it works*: the
  variables worth changing, each in this theme's color, a click copies `var(--name)`; the classes of the main parts;
  examples, *Add* puts one at the end),
  *Floating bubbles* (while you're in another app, a drop stuck to the screen's right or left edge, over every app and
  Space, with a circle per workspace whose agent works or waits for you (a pulse; its other agents that wait too get an
  island card and a name on the talk pill, *workspace · agent*), two letters from its workspace's name inside (none the same; pr-, issue- and numbers skipped): hover one for
  its card, as the sidebar's: its name, project, branch and `$PORT`, its agents, what it asked or last said, its PR
  (state, checks, review, conflicts), diff size and ports; click to open it in Laki (one waiting for you: the click
  pins its card instead, to answer there: its options as buttons, 1–9 too, or a line to answer in words, and *Open
  tab*; a permission shows the tool and the first 3 lines of its command or file, and a longer one only *Open*, so you
  read all of it first; a second click or a double click opens it, Esc or a click elsewhere puts the card away; with two or more
  of its agents waiting the circle has their number, and the card a button each to switch between them, going on with the
  next as you answer one; drop
  files, a picture, text or a link on a circle and its card asks what to do with it, ⏎ sends that and the files'
  paths to the agent: Laki itself never reads or uploads them; on the + it opens the quick bar with them); a right click shows *Reply…*,
  *Open tab* and, for a done one, *Seen* (no longer lit); ⌥-click is *Reply…*: a small window aimed at that agent, its
  last answer above the box, ⏎ sends (queued while it works; a closed tab says so and keeps your text), and an agent
  that asks with a menu shows its options as buttons instead; drag it from anywhere on it (a circle too)
  anywhere, and it sticks to the screen's side nearest where you let go (left or right), where it stays; hidden while Laki is
  in front; on by default. *While working* picks how a working agent's circle looks, each shown live: *Glow* (a soft
  halo), *Gradient* (its color turning slowly inside, the default), *Arc* (an arc going round), *Bricks* (pixel bars rising and falling inside it), *Comet* (a bright head going round, its tail fading behind), *Wave* (filled with its color, a slow tide rolling over) or *Still*; *Recent
  sessions too*: the last 1 to 5 agents you used (3 by default), idle or finished, as dimmer circles after the ones at work (finished
  ones you haven't seen first; one drops out after 1, 4 (the default), 8 or 24 hours idle, or never); *Bubbles
  at most*: 3, 5, 8 or 12; *Finished ones stand out* (on by default): an agent that finished while you weren't
  looking keeps a bubble, filled green with a slow pulse, until you click it or look at its tab in Laki; *Card on hover* (its name with a chip of its diff and what its agents cost so far, `+12 −3 · $0.42`, as the island's card has; Recording mode leaves a private workspace out, chip and all); *Follow active display* (Edge only, off by default): the bubbles move to the screen your pointer is on, at the same edge and height, and back where you left them as Laki starts again; *Hide bubbles and cards from screen recording* (on for new installs): screen sharing, recordings and screenshots leave out the bubbles, their cards, the cards on screen, the quick bar, the talk pill and the Inbox (Recording mode does it too; Laki's own window, the screenshot editor and a floated tab still show, since you may want to share them). Some capture tools ignore this flag and record them anyway; *+ button*: a + under the circles (on by
  default) whose click shows the menu bar's actions: *New task* (Laki's new-workspace page in a window of its own over every app; Laki's window and the app
  you're in stay where they are; Esc or *Create* closes it), *Say it* (a small window where macOS dictation starts by
  itself, then ⏎ sends what you said; with Settings › Voice › Engine *Cloud*, its mic records and Laki writes it down), *Screenshot area* and *Whole screen*, and with Laki AI on (Settings › AI), *Ask
  Laki AI* (its chat in a window over the app you're in). *Its actions*: *Stacked in the drop* (the
  default: buttons over the +, which turns into ×; the drop grows upward, so the + stays under the mouse; a hover
  names each) or *A menu beside it* (a card with their names; 1-5 pick one, arrows and ⏎ too, Esc or a click elsewhere closes it).
  *Say it goes to* picks either *An agent I pick each time* (the default: the bubbles'
  agents or a new session, nothing chosen until you do; queued while the agent works) or *Always a new session*
  (the new-workspace window with it). With + the drop stays even when no agent is at work. macOS shows
  another app's pointer shapes only while it's the active one, so a hovered circle or button grows a little instead.
  *Where*: *Edge* (the drop) or *Notch*: a black pill at the top of the built-in screen, around its notch (or under the
  menu bar on a screen without one; *Screen*: *Built-in*, *Main* (the one with macOS's menu bar), or *Pointer* (the
  screen your pointer is on as it shows, an external one you work on)), a thin bar per agent (waiting ones pulse, finished ones are green) and how many
  need you. It opens into a card by itself when an agent asks (its question and options, or what a permission is for:
  a click answers; after a click on the card, *1-9* do too and Esc folds it) or finishes (its first lines, how long it took, a reply box, *Review
  changes*, *Open tab*; it folds after 6 seconds unless the pointer is on it); one card at a time, *1 of 3* when more
  wait. A workflow run that asks you turns the *⟳* beside the bars amber: a click opens its question with its choices (a
  confirm's by a click only, no key). A hover on the pill lists the sessions: a row opens its tab, its › shows its last answer. Hidden while Laki is
  in front, when nothing runs, and over a full-screen app),
  *Background image* (a picture behind the sidebar and terminals in any theme, with *Dim* and *Blur*; Glass shows the
  desktop instead), *Tint with the project's color* (on by default: a little of the open project's badge color in the
  sidebar and the head's and status bar's capsules; not in a flat look, full glass or with Reduce transparency), *Glass* (a see-through
  window: the desktop shows through, blurred; sliders for how see-through the window (the main area), the sidebar (the rail too) and the
  terminals are (as see-through as text on it still reads over any wallpaper: past that it stays as it is), *Strength*
  (*Clear*, *Regular*, *Tinted*, as macOS 26 has: how much of the theme's color the menus, capsules and cards have,
  each with a sample; with Reduce transparency they're solid whatever it says), *Glow*: the theme's colors lit from two corners behind it, and *Grain* (on by default): a fine noise over menus, dialogs and the sidebar, as frosted glass has; *Light under the pointer* (on by default, in any design) is the soft glow that follows the mouse over the round buttons and ⌘K, and over the sidebar, the side panel and cards in the Frosted design: none with Motion: None, macOS's Reduce motion or Reduce transparency, or while another app is in front; every theme's rows, lines, hovers and
  selection turn into tints of its own text color over what shows through, never solid blocks; with macOS's *Reduce transparency* on
  (System Settings › Accessibility › Display) the window stays solid instead, and Settings says so), without glass *Refraction* (on by default: a menu bends what's under its edges, as thick glass does; not in a flat look, with Reduce transparency or Motion: None) and *Translucent sidebar* (macOS, the Classic
  design; on by default: the sidebar and the rail over macOS's sidebar material, the main area a card on it, their words
  made to read over any wallpaper) and *Sidebar see-through* (with it on, how much shows through, Auto by default; off
  macOS a slider, 0 by default: the sidebar and the rail let the desktop through, blurred, their
  hovers, lines and selection tints as with glass; the rest stays solid), and the theme (newest first; yours is outlined and checked; hold ⌥ over one, or *Hold ⌥ to compare* by the search, to flip to the one you use; hovering one shows it on
  the whole window until the mouse leaves the list; the box above them finds
  one by name; the ☆ on a card's corner makes it a favorite: *Favorites*, a group of its own above the rest, and still in the full list): Laki and Laki Light (a new install's, as the system is light or dark), Midnight (the default of an install from before), Dawn (light), Synthwave, Forest, Ember, Fjord, Graphite,
  Velvet, Nightfall, Paper (light), Mist (light), and the Warp-style gradients Cyber Wave, Koi, Pink City, Leafy,
  Aurora, Sunset and Snowy (light); and eighty ✦ themes that change more than colors: Phosphor (a CRT: mono,
  dashed, glowing, scanlines), Neon Arcade (pills and glow), Brutalist (light: thick black lines, hard
  shadows), Bubblegum (light: round and soft), Blueprint (a drafting grid, mono capitals), Cyberpunk (clipped
  corners, hazard stripes, yellow tabs), Art Deco (gold double rules, serif capitals, a sunburst), Classic
  (light: a 1995 desktop with grey bevels and navy title bars), Notebook (light: ruled paper, a red margin,
  a highlighter, sketched buttons), Aqua (light: glossy gel pill buttons, pinstripes, a blue jelly selection and
  scrollbars, glowing focus rings), Clay (light: soft UI, everything raised out of one color or pressed into it),
  Pocket (light: a handheld's green LCD, pixel-stepped corners, a ▶ cursor on the selection, a crimson A button)
  Starship (a ship's console: flat pastel pills, rounded elbows framing the popups, a segmented column down
  the sidebar), Gazette (light: a broadsheet's serif type, double rules, a red drop cap, a masthead on the popups),
  Holo (iridescent foil: popups edged in a moving rainbow, prism lines), Bauhaus (light: Futura, primary color
  blocks, a circle, square and triangle by the headings), Chalkboard (chalk on a green board, the selection circled
  by hand, popups in a wooden frame), Brass (steampunk: brass plates with rivets, copper pipes along the edges),
  Circuit (a circuit board: gold pads for buttons, copper traces, fiducials in the popups' corners, a grid of
  vias), Riso (light: a two-ink print, pink and blue a little out of register, overprinted selections), Denim
  (a twill weave, orange stitching along the seams, a leather patch, popups cut like a back pocket), Kraft
  (light: cardboard flutes, a typewriter, masking tape on the popups, a red rubber stamp), Outrun (chrome headings,
  a sunset button, a neon grid floor under the terminals), Cathedral (stained glass: jewel panes in dark leading, a
  rose window), Washi (light: Mincho type, a brush stroke, a red hanko seal, an ensō), Comic (light: ink outlines,
  hard shadows, caption boxes, speech-bubble popups, Ben-Day dots), Groovy (light: the seventies' four stripes,
  Cooper type, pills, a rainbow), Sonar (range rings and a slow sweep, a pulsing blip), Luna (light: a 2001
  desktop's blue title bars, a task pane, a green Start button), Quest (a role-playing game's blue windows and
  ▶ pointer), Terrarium (leaf-shaped corners, moss, fireflies), Bricks (light: toy bricks with studs), Zero Day (a
  hacker's green mono, a root prompt with a blinking cursor, [ bracketed ] buttons, digital rain behind the terminals),
  Glitch (condensed caps split red and cyan, controls that jump on hover, a tear rolling down the terminals), Greenbar
  (light: line-printer paper with green bands, tractor-feed holes, *** banner *** headings), Noir (black and white,
  Didot italics, light through venetian blinds, film grain), Big Top (light: a striped valance, marquee bulbs around
  the popups, a ticket button), Darkroom (a red safelight, a film strip with frame numbers down the sidebar), Transit
  (light: a subway map, each workspace a station on the line, black signage), Modular (a synth rack: brushed
  aluminium, screws, LED switches, an oscilloscope trace), Topo (light: contour lines, a map legend with a scale bar),
  Abyss (the deep sea: bioluminescent glows, rising bubbles), Manuscript (light: parchment, Luminari capitals in red
  and gold, a wax seal), Mixtape (cassette labels and tape-deck keys), Workshop (wood grain, a pegboard, a tape
  measure for the status bar), Receipt (light: thermal paper torn off in a zigzag, a barcode), Aquarelle (light:
  watercolour washes, Snell Roundhand), Cosmos (stars that twinkle, a nebula), Sakura (light: petals drifting down),
  Magma (glowing seams, rising embers), Azulejo (light: Lisbon's blue tiles), Field Ops (olive drab, hazard stripes,
  HUD brackets), Diner (light: a checkerboard floor, chrome buttons), E-Ink (light: an e-reader's ink on paper),
  Vapor (light: vaporwave windows and a pastel grid), Shibuya (neon in the rain), Origami (light: folded paper),
  Tiki (bamboo and torchlight); and ten after films' and games' screens: Lightcycle (glowing cyan lines on a grid),
  Phantom (black, white and red slanted slabs), Test Chamber (light: a test lab's tiles and two portals), Monolith (a
  ship computer's red eye), Macrodata (a severed office's sea-blue terminal), Redline (a racing HUD: carbon fibre,
  shift lights), Mission Control (1969 consoles, label plates, an amber lamp), Grimoire (a dungeon inventory's gold
  frames), Cockpit (an orange flight HUD with target brackets), Islander (light: an island phone app), Llama Amp (a
  1998 music player: ribbed chrome, gold title stripes, the playlist's blue selection, a spectrum in the status bar),
  Spartan (a power-armour HUD: hexagons, a shield bar, the visor's gold, a motion tracker), Vault Dweller (a wrist
  computer's green screen with scanlines), Overworld (a block world: dirt, stone buttons, a grass block, the
  experience bar), Rip & Tear (hell's red on scorched iron, claw marks, a fire's glow), Warp Pipe (light: sky and
  clouds, coins, a brick ledge), Power Pellet (a maze arcade: blue double walls, pellets, a chomping circle),
  Hyperspace (stars, the crawl's yellow leaning back, saber glows), Spice (light: desert sand, wind ripples, two
  moons), Outatime (brushed steel, a title in italic fire, the flux glow, the time circuits' display), Grand Hotel
  (light: pink wallpaper stripes, a pastry box with a ribbon, lobby purple) and Replicant (a haze from amber smog to
  night teal).
  Terminals take its 16 colors.
- *Terminal*: font (JetBrains Mono by default; 24 more are built in, Omarchy's among them: Fira Code, Cascadia Code
  and Mono, Source Code Pro, IBM Plex Mono, Geist Mono, Hack, Iosevka, Inconsolata, Roboto Mono, Victor Mono, iA Writer
  Mono, Noto Sans Mono, DejaVu Sans Mono, Ubuntu Mono, Fira Mono, Space Mono, Red Hat Mono, Martian Mono, Commit Mono,
  Monaspace Neon, Intel One Mono, Maple Mono and Anonymous Pro, Latin letters in each; a Nerd Fonts icon (a prompt's
  powerline arrows, starship's or Powerlevel10k's file and git icons) draws in any of them from the bundled Symbols
  Nerd Font Mono, so no Nerd Font needs installing; the monospace fonts you have, or any other by name; each font picker, here and in Appearance, shows every name in its own typeface, with a filter on top), font size (every tab's; ⌘+ / ⌘− / ⌘0 change one tab's, which keeps it),
  line height, letter spacing, font weight, minimum contrast (text lightens or darkens to stay readable),
  cursor style (block, bar, underline) and blinking, *Smooth cursor* (it glides to where it goes; off by default), *Predict typing on SSH tabs* (*Off* by default; *Always*, or *Auto* once the host's echo takes over 30 ms: in an SSH host's tab what you type shows at once, underlined, until the host echoes it; a wrong guess goes as the echo comes; only printable keys and Backspace, from the second key of a line the host echoed, so a password prompt shows nothing; not while a program hides the cursor or fills the screen: vim, less, an agent's prompt), *Padding* (the space around the text: tiny, normal or roomy), *Inset panes* (each pane a rounded card with a margin around it), *Smooth scrolling* (on by default: your scrolling glides, a wheel, Page Up and Down, a jump to the end, while new output follows at once; not with Motion: None or Reduce motion), *Scroll speed* (lines per wheel step: 3× by default, xterm's own
  is 1×; with ⌥ three times that), copy selected text to the clipboard (on by default), *Screen reader* (VoiceOver and others read a terminal's text, and what's new in it: *Auto*, the default, while one is on, on this Mac; *On*; *Off*; in a browser elsewhere Auto is off), *Hear the tool* (off: a screen reader also hears which tool Claude Code runs now, every 5 seconds at most, not in Quiet), *Mac editing keys* (⌘← and
  ⌘→ go to the line's start and end, ⌥← and ⌥→ a word back and on, ⌘⌫ deletes the line, as iTerm's Natural Text
  Editing has them; on by default), *A localhost link clicked* (your browser, the default, or a Browser page in Laki: the
  one that shows it already, else a new one; ⌘⌥-click the other way, a right click offers both and *Copy link*; a sign-in's
  link and any other site always your browser), *A file path clicked* (in a terminal's text: Laki's preview at its line, the
  default, or your editor; ⌘⌥-click the other) and
  *Dim other panes* (in a split, the panes without the keyboard fade back; on by default) and *Focus the pane under
  the mouse* (in a split, moving the mouse onto a pane gives it the keyboard, no click needed; on by default), *New
  tabs open as a split*, *Close tabs without asking* (off by default: closing a tab whose agent or server still runs
  asks first), *Progress on tabs* (agents report how far along they are; off by default), with a live preview. Ligatures aren't drawn: xterm.js needs an add-on for them that isn't bundled.
- *Keys*: the keys of Laki's own actions (new workspace and tab, close tab, sidebar, side panel, info, palette, find a
  file, find, the next tab that needs you, send later, artifacts, full screen, back and forward, settings, help):
  *Record*, then press others (⌘, ⌥ or ⌃ with a key, so typing in a terminal is never taken; ⌫ leaves none), the
  arrow back to the default, *Reset all*. A row says when its keys are another's too (another of these, the global
  hotkeys, *Pick an element*, a fixed key like ⌘C, or ⌃ alone: the terminal's). The menu bar and Help show the keys
  you set; the old ones do nothing.
- *Open in*: the default app for ⌘E, or a custom command that gets the folder as `$1` (e.g. `idea "$1"`).
- *Agents & profiles* › *Versions*: each agent CLI on this Mac (Claude Code, Codex, Antigravity, Grok, OpenCode, Pi, Cursor) with
  its version, the newest out and how it was installed (npm, Homebrew or its own installer). *Update* runs its own
  update in a terminal tab you can watch (*Show*), and the row says how it went; a failed one shows its exit code and
  *Retry*. Tick several for *Update selected*. Tabs already running keep their version until restarted. An npm, bun or
  pnpm install updates to the exact version shown, and Settings › General's *Update delay* applies: a newer version
  younger than that is listed with its age and the day it's offered (one the registry gives no date for is held back),
  and *Update* asks once more first. A CLI with its own updater or from Homebrew updates to whatever that gives: the row
  says the delay doesn't apply. When an update
  is out, Settings on the rail says so in its tooltip, and has a dot with *A dot on Settings when an agent update is
  out* on (off by default).
- *Agents & profiles*: an agent is a CLI Laki starts (Claude Code, Codex, Antigravity, Grok, OpenCode, Pi, Cursor, or any command); a
  profile is how it starts, grouped under its agent: a model and an effort, and for Claude Code and Codex a
  permission mode, *Fast mode* and *Sandbox* (a workspace that picks its own wins), an account (Claude Code and Codex), flags
  (e.g. `--add-dir ../shared`; flags that set a permission mode keep theirs, and the mode picker is off) and
  environment variables. Each
  one is in the new-tab menu, the new-workspace page (and its races) and scheduled tasks; its switch takes one you
  don't use out of them (its tabs still start and resume). *On*, at the top of each agent's group: off takes the agent
  itself out of every menu and picker, its version isn't looked at, and nothing starts it (a tab, a consult, a scheduled
  task or Laki AI on it says it's turned off). *Hide secret-looking variables from agents* (above the
  profiles; on for a new install) keeps names like `…_TOKEN`, `…_SECRET` and `…_KEY` of the environment Laki was started
  with out of agent tabs and the shells an agent or a bot opens (never yours), and any variable whose value is a secret (a password in a URL, a key's shape); a profile's *Let
  through* names the ones its agent still gets (an extension's commands get none either, but the names in its `needs.env`, which *Turn on* lists), and *What it sees* lists what's kept and why (never the value), with
  *Allow for this profile*; a project's *Let through* does it for all its agents. What Laki itself hands an agent (a tab's screen, a log,
  a Done check's output) has `••••` for their values. It hides them, it doesn't lock them up: an agent's own commands print what they
  read, and your other programs' variables can be read with `ps` as long as the agent runs as you. The values of secret-looking variables you set (Settings' env, a profile's, a
  project's) and the phone push's URL are kept in the macOS Keychain (a signed release; else a file only you can read),
  not in Laki's `state.json` or `laki backup`'s archive, which keep their names; on another Mac, set them again. *Network*, beside *Sandbox*, says what the sandbox's commands may
  reach: *All* (the agent's own default: Claude Code asks about each new host, Codex's network is on), *Listed hosts*
  (Claude Code: the package registries the project's files show, GitHub and its API, its model's host, `localhost`, and
  the hosts you allowed for the project; others are asked about) or *Off* (Codex: no network). Each agent has what its
  sandbox can do: *Off* isn't Claude Code's, *Listed hosts* isn't Codex's. When the sandbox refuses a host, its card in
  Needs you offers *Allow this domain in this project*; agents started from then on reach it. `laki preset set <name>
  --net all|list|off` does the same. *Wrapper sandbox (macOS)*, for an agent with no sandbox of its own on (OpenCode, Pi;
  Antigravity and Grok with theirs off; Claude Code or Codex with *Sandbox* off), starts it under macOS's
  `sandbox-exec`: it writes only in its worktree, git's folder, the temp folders, its storage folder and its own
  settings, and can't read `~/.ssh`, `~/.aws`, `~/.gnupg`, `gh`'s config, your keychains, other agents' settings or
  Laki's own data but what it works in. Its *Network*: *All* (as it is), or *Listed hosts*: it reaches only this Mac, and
  through Laki's proxy the same list as Claude Code's (the project's registries, GitHub, its model, what you allowed); a
  host off it gets the card's *Allow this domain in this project*, which works at once. A tool that ignores `HTTPS_PROXY`
  reaches nothing. A new Antigravity, Grok, OpenCode or Pi profile has it on; a write it refuses shows on the tab's card
  in Needs you with *Restart without the wrapper* (the profile keeps it). `laki preset set <name> --wrap` (`--no-wrap`)
  does the same. Apple marks `sandbox-exec` deprecated. On Linux the same switch is *Wrapper sandbox (bubblewrap)*:
  the agent runs under `bwrap` (`sudo apt install bubblewrap`, `dnf install bubblewrap` or `pacman -S bubblewrap`;
  without it the agent doesn't start and a notice says how to get it), the system read-only but what it works in,
  your secrets' folders (`~/.ssh`, `~/.aws`, keyrings, browsers' profiles) and Laki's data hidden; *Listed hosts* there
  only sets its proxy (nothing stops a tool that ignores it). *Sandbox* starts the agent in its own sandbox: its commands
  can write only in the worktree and what `git commit` writes in the repo's git folder (not its hooks or config, nor
  the files that say where git finds them), not elsewhere on the Mac; in a workspace on the repo itself (not a
  worktree), `git commit` runs outside it. In a Codex tab, so do a rebase, `git stash` and a commit of some files only
  (`git commit <file>`): Codex asks first. A sandboxed agent can still make a git repo inside its worktree, with a config
  that names a program; Laki's own git stays out of it, but `git status`, `git diff` or `git merge` **you** run in that
  worktree goes in and runs that program as you, and so does a shell prompt that shows git status or an editor's git
  panel, with nothing typed. Check it for a nested `.git` first (`find . -mindepth 2 -name .git`). *Ship* refuses a
  workspace with such a repo and names it (delete its folder, or add it as a submodule on the base, in your own checkout, first); a submodule
  that the base and your checkout both have still ships, unless its `.git` was swapped for another repo's (delete the folder and run `git submodule update --init`), and nothing Ship runs goes into it. On an SSH host too. No agent, sandboxed or not, can change a tab's permission mode, by Laki's command or by typing Shift-Tab into it.
  The tabs and workspaces it starts are sandboxed too, and it can't open a terminal, run a Run ▾ action or type into a terminal. It
  can still message another agent (`laki send`, `laki ask`) or ask Laki AI: one that isn't sandboxed asks you before it
  acts only as its own mode says, so keep those in a mode that asks. Claude
  Code: its sandbox setting, Laki's `laki` command run outside it, new websites asked about. Codex: `-s
  workspace-write` with its network on (laki, npm, git push). It can't go with *Bypass permissions* (that turns the
  sandbox off): Settings and the new-workspace page refuse the pair and say why. `laki preset set <name> --sandbox`.
  The defaults are the agents on your PATH (*Reset to the
  agents installed* goes back to them). *Quick add* (beside the title, and in each agent's group) adds ready-made
  profiles: a tab per agent and Cursor and Copilot, its chips (Opus · high, Sonnet · medium · auto, Plan only, YOLO…) and
  some from the agent's own model list; click the ones you want, pick a permission mode or an account for all of them if
  you like, and *Add 3 profiles*; the toast's Undo takes them back. YOLO (bypass permissions) is red and says what it means
  before it's added; *Empty profile* and *A command* add a blank one. *Local models* lists the models an Ollama or LM
  Studio server on this Mac serves (asked on 127.0.0.1 only), each with its size and *fits* or *tight* for this Mac's
  memory (*No local model server* when none answers); *Make a profile* adds a Codex profile that runs it through that
  server (`--oss`, its address in `CODEX_OSS_BASE_URL`), opened for you to edit. Edit `claude` or `codex` to change how every new one starts; a tab started from a profile uses its current settings when it restarts or resumes.
  Each profile is one row: its switch, its name and badges for its model, effort, permission mode (bypass in red, on or
  off), account, fast mode and sandbox, and *default* on the one new workspaces start with. A click opens its form; ⋯
  has *Duplicate* (⌘D on a row), *Make default*, *Move up* and *Move down* (in its agent's group: the menus' order),
  *Turn off* and *Remove* (the toast's Undo puts it back where it was; turning off or removing the default leaves none
  set). ↑ and ↓ go between the rows, Enter or Space opens one. A name another profile has gets a warning (the first one
  starts); a name is saved as you leave the field or press Enter. The pills on top count each agent's profiles and jump
  to its group; Versions, the switches and *What agents call* come after the profiles.
- *What it sees* (Claude Code and Codex, in their group in *Agents & profiles*; a workspace's Info has *What claude
  sees* too): the rule files the agent loads in that project, in order and with their sizes (CLAUDE.md files and what
  they import, AGENTS.md files), how much of Laki's memory it gets, and the MCP servers its own config gives it (env
  values and tokens hidden). *Open* opens a file in your editor; *Add a server…*, *Remove…* and *Check health…* open a
  terminal with the agent's own `mcp` command typed for you to finish and run: Laki never changes the agent's config.
  A project's rules longer than Codex reads (32 KB, or your own `project_doc_max_bytes`) are said there and in Settings' *Needs
  attention*, with the first heading it never sees; *Ask an agent to shorten it* fills a new workspace's prompt and sends nothing.
- *Accounts* (Claude Code and Codex, at the top of each one's group in *Agents & profiles*): your other sign-ins, say a
  work and a personal plan. *Add … account* makes a folder for it in Laki's data folder (given to the agent as
  `CLAUDE_CONFIG_DIR` or `CODEX_HOME`) and opens a terminal with the agent's own sign-in there (`claude auth login`,
  `codex login`); *Sign in again* does that later. A Claude account's *Setup-token…* keeps the token `claude setup-token` prints for what runs in macOS's sandbox, `laki consult` and bots (kept as Laki AI's key is, never shown again). Its settings, skills, plugins, commands, agents and chats are your
  own folder's (`~/.claude`, `~/.codex`), linked in, so a chat resumes on any account; only the sign-in is its own
  (and Claude's ↑ prompt history). Each row says who it signs in as, its plan, and *most room* on the one with clearly
  more of its 5-hour window left. The circle picks the default: new sessions start on it (a profile can pick one of
  its own); a tab keeps the account it started on, and its right click › *Restart on another account* moves its chat
  to another (a turn at work stops first). *Auto fallback*: the round button on each row numbers it (a click again takes
  it out); with two or more numbered, a tab at its plan limit restarts on the next numbered account that isn't at its
  own limit (its chat resumes there) and goes on with *continue*, instead of waiting for the reset; a workflow step
  waiting on it goes on with it. An account a tab hit the limit on is skipped until that resets; with none left, it
  waits as before. *Pause* on a numbered row takes it out for a while and keeps its number (*paused*); *Resume* puts it
  back. A tab that stays at its limit says why on its row: *At its plan limit on Work until 14:00, and it doesn't switch:*
  every other account is at its limit too (the first frees at …), the others are paused, no other account is in the
  order, or the switch failed. *Never switch* on a row keeps its chats on that account (a client's work): at a limit or signed out
  they wait there and say why, no other chat is moved to it, and an agent of the same kind that one of them starts runs on it too;
  your own *Restart on another account* still moves one. ⌘K's *Switch Claude Code to …* and the plan limits' popup (*Use*) change the
  default too. After any of them a note says how many open chats are still on the account before; its *Restart them*
  moves them: idle ones now, one at work as its turn ends, one asking you something stays and is named. Not a tab or a
  profile you picked the account for, nor one on an SSH host. The ring in the status bar shows each agent's default account; its popup lists them all. Each added
  account's badge (its two letters on its color, set beside it here) is on its tabs, its row in that popup, the
  *Restart on another account* menu and the new-workspace agent menu's profiles that use it. Removing one
  removes its folder and Claude's Keychain item for it; its chats stay.
- **Goals**: give Claude Code or Codex a `/goal` and the tab shows it in a thin band under the pane: *Goal · working*
  (or *paused*, *out of budget*, *at a usage limit*, *blocked*, *reached*) and its words, with *Pause* and *Resume*
  (Codex) and *Clear*, each typing the agent's own `/goal …` command. While the goal keeps the agent going turn after
  turn, the tab stays *running*: no *done* notification, Done check or next-step chip at each turn's end, only one when
  the goal stops, saying *Goal reached* (or *paused*, *out of budget*). The tab and its sidebar row show a small target,
  the goal's words on hover. A reached goal's band goes with your next prompt.
- **A goal for any agent**: Antigravity, OpenCode, Grok and other agents have no `/goal`, so Laki runs one: the tab's menu ›
  *Set goal › Until test passes…* (or lint, format), and what it should get done. Laki sends it, runs that project
  script after each of the agent's turns, and sends back what fails, until it passes (*Goal · reached*), 12 turns go by
  or the same failure comes back 3 times (*can't be met*, with why). The band shows *turn 3 of 12* (and what it spent,
  for an agent Laki can price); a message of yours pauses it, *Resume* sends it again, *Clear* ends it. You're told once,
  as it ends, not at each turn.
- **Signed out**: a turn that fails because Claude Code or Codex is signed out (*Not logged in · Please run /login*, an
  expired token) shows a band over the tab's box, *Claude Code is signed out · your message sends once you're in*, and
  the notification says *Signed out*. *Sign in* opens the agent's own login for that tab's account in a terminal tab
  (`claude auth login`, `codex login`); the band then says *Finish signing in* with *Open again* and *Send again*. Once
  the login takes, there or anywhere else (another terminal, another tab on the same account), every tab waiting on
  that account restarts with its chat and sends its message: *Signed in · sending your message*. With *Auto fallback*
  on, the next numbered account takes the tab and the message first. × hides the band (the message isn't sent).
- **An MCP server that needs a sign-in** (an expired or missing OAuth login): Laki reads it off the agent's screen
  (Codex's *The planetscale MCP server is not logged in*, Claude Code's *needs authentication*; claude.ai connectors
  left out) and the tab shows a band, *planetscale MCP server needs a sign-in*, instead of the agent quietly working
  without its tools. *Sign in* runs Codex's own `codex mcp login planetscale` for that tab's account in a terminal tab,
  and once it's in, the tab restarts with its chat to reconnect it; on Claude Code it types `/mcp` at its prompt, where
  you pick the server and sign in. × hides it until the agent starts again. *What it sees* marks such a server too.
  *Sign out…*, there and beside each remote server in *What it sees*, has the agent's own CLI forget its sign-in (`codex mcp
  logout`, `claude mcp logout`) in a terminal tab, after a confirm; a CLI whose help lists no logout: it says so and does nothing.
- **Cursor**: an agent like Claude Code and Codex (there already when `cursor-agent` is installed): `cursor-agent` in its
  own terminal tab, started with `--trust` (the worktree is Laki's) and Laki's plugin (`--plugin-dir <data>/cursor-plugin`:
  its hooks tell Laki when a turn starts and ends, its last answer and its chat's id; `~/.cursor` is never written). Its
  model (`--model`, from the list `cursor-agent models` gives), its permission mode (*Auto-review*: `--auto-review`;
  *Plan mode*: `--plan`; *Run everything*: `--force`; none: it asks), its approval menus (*Run this command?*) in Needs you,
  the ask bar and on the phone, answered from there; Esc stops a turn; its chat comes back after sleep or a restart
  (`--resume <id>`); Laki's note goes in front of a new chat's first message. Never `-w`: each workspace is its own
  worktree already. Its tokens and costs aren't counted yet, nor its plan's limits. A profile made before, `cursor-agent
  acp` over the Agent Client Protocol, still runs in the Reader (one of yours named `cursor` keeps that name: `--preset
  cursor` starts it); *Sign in* runs `cursor-agent login`. Not installed: *Install in a terminal*. An older cursor-agent
  (no `--plugin-dir`) is refused with what to run: `cursor-agent update`. The wrapper sandbox hides the Keychain it
  signs in with: a wrapped Cursor profile starts at its login screen.
  The chips under the arguments (`$PORT`, `$LAKI_WORKSPACE`, `$LAKI_TAB`, `$LAKI_PROJECT_PATH`, `$LAKI_STORAGE_FOLDER`) put a variable in at the
  cursor: the line goes through the shell, so they work there. Every tab also gets `LAKI_APP=true` (a program or
  skill can tell it runs in Laki), and an agent's `FORCE_HYPERLINK=1` (Claude Code's links show as their text, a click
  opens them; set it to 0 in an env to see the URLs).
  *System prompt* (an agent's profile): your standing instructions for it (a "Reviewer" that never edits, a "Terse"
  one), added at each new tab's start on top of the project's memory, the same way as the note below (Claude Code's
  `--append-system-prompt`, Codex's `developer_instructions`, Grok's `--rules`, OpenCode's instructions, Pi's
  `--append-system-prompt` (a file of the tab's), Antigravity's and Cursor's first message); `laki preset set <name> --system "…"` (`''` drops it).
  *Tell it about Laki* (on by default; Claude Code and Codex): each start adds a short note to the agent's system
  prompt (`--append-system-prompt`, Codex's `developer_instructions`; a preset whose arguments set their own keeps
  those, and so does Codex with `developer_instructions` in its `config.toml`: no note then): it runs in Laki, and how to name its workspace (`laki rename . "…"`), attach a PR (`laki pr . <n>`), show you something to open (`laki show … --open <folder|file|url>`: a card
  under its tab with a button), hand a
  task to a new workspace, look at the app in the agent browser, and where to keep files for you, and a link to whatever it publishes (the storage folder, below).
- *Global memory*: your own rules for every project (how you like commits, tests to run, what never to do), 100 at most,
  added and edited like a project's memory: Claude and Codex get them at every start, in any project, just before that
  project's own (none with *Tell it about Laki* off). Only you add here: agents' auto-memory stays with each project.
  Older ones past what fits at a start are muted, with a line that says how many agents don't see; so in a project's too.
- *Storage* (General): every workspace gets a folder of its own outside the repo, `$LAKI_STORAGE_FOLDER` in each of its
  tabs (agents and shells alike): `<data>/storage/<name>-<id>`, or under the folder you set. It's made with the
  workspace's first tab and keeps its path when the workspace is renamed. Ask an agent to put screenshots, reports
  or exports there; *Info*'s *Storage* opens it, and the status bar's *Artifacts: n* (the files in it, hidden
  ones not counted; none at 0) shows them here (⌘⇧A shows or hides them): a strip of previews over the status bar, newest
  first (an HTML page live, scaled down, as it comes in sight); click one for a big view (images, text, Markdown rendered, an HTML page in a frame), ← and → for the others. Its folders come first:
  click one to go in, the path at the top (or ←) to go back out. *Larger* (the strip's ⤢) shows them all big in a
  window of their own: a grid of cards, an HTML page live (scaled down), a picture, a text's first 40 lines, each with
  its kind, size, lines and age under it (its path and time on hover), by day (Today, Yesterday, Last 7 days…); click one for its big view, which goes back to
  the grid as it closes. With more than one kind, chips on top pick one, each with its count: *Screenshots*,
  *Recordings*, *Reports*, *Links*, *Data* (a `.csv` or `.tsv` drawn as a small table with its rows' count) and *From
  Laki* (Laki's own: the Proof card, a brief's page, recorded flows, the canvas export, a row each; they're no longer
  among the agent's folders). A kind shows every file of it in the whole folder, its folder under its name; ← and →
  pick the next chip. From 12 artifacts up, *Filter by name* keeps those with every word in their path or link title
  (Esc empties it); ← and → in the big view go through what's shown. Laki remembers the chip per workspace. A right click on one (in the strip,
the big view or Files) copies the file itself (a picture as a picture, to paste into a chat or a document), its text
or its path, opens it, or shows it in Finder. The strip's ⋯ has *Show in
  Finder* and *Open in Files*: the side panel's Files with its *Artifacts* tab (beside *Workspace*), a tree of them to
  search, preview (read-only) and open in their app. A link to whatever an
  agent publishes for you (a Claude artifact, a deployed site, a gist) is kept there too, in one hidden file,
  `.laki-links.json` (a `<title>.url` file an agent saves, or an older Laki left, is moved into it), without anyone asking: Laki keeps what Claude's publish tools return (its
  *Artifact* tool, an MCP tool named publish, deploy, upload or share) and, for any agent, the links its last answer
  gives to Claude artifacts, gists and sites on vercel.app, netlify.app, pages.dev, github.io, fly.dev, onrender.com,
  surge.sh, web.app or workers.dev; agents are told to save anything else themselves, and to group related files in
  a subfolder. A `file:///` link (a file an agent made elsewhere on this Mac) opens as a
  terminal's ⌘-click would: a document in its app, an HTML page shown in Finder. Each link once. Links come first in
  the strip and open in the browser on a click (a right click: *Copy link*, *Remove the link*),
  and *Info* lists them under *links*. **Pin a link** to keep it first there: the pin beside a link in an agent's
  answer (in the Reader, on hover), the pin on its row in *Info*, or the workspace's ⋯ › *Pin a link…* to paste one (a
  localhost dashboard, a preview deploy, a design file). http(s) only, never one with a user or password in it, 8 per
  workspace; a restart and an archive keep them. Unpinned, a link an agent published stays a link and one you pasted
  goes. In Files' *Artifacts*, an HTML file opens as a page (*Source*: its text).
  An artifact you have open (an HTML page, Markdown, a picture) updates by itself when its file is written again.
  Settings › General › Storage shows how much the folder holds (*Show in Finder*) and *Delete files after*: a file
  that hasn't changed for 7, 30, 60, 90 or 180 days or a year goes, checked hourly, or never (the default); only the
  workspaces' own folders, never anything else in the storage folder. Agents keep it one way (their start note says
  how): `screenshots/`, `recordings/`, `reports/`, `data/` or a task's own folder; `scratch/` for in-between files,
  never shown and cleared after 7 days whatever *Delete files after* says; Laki's own `proof/`, `briefs/`, `flows/` and
  `chats/` are never aged, and not counted in *Artifacts: n*. Archiving keeps it. Deleting the workspace (or removing its
  project, or an archive deleted by its age) keeps it too: the folder moves under *Artifacts of deleted workspaces* (Settings ›
  Resources, by the workspace's name, project, branch and when it went; open a file, *Show in Finder*, *Start a workspace
  with this* gives a new one the file's path, *Delete*, *Delete all*). The Delete dialog's *Also delete its N artifacts*
  deletes them with it, as does `laki rm --delete-artifacts`; with *Keep a deleted workspace's artifacts* off (Settings ›
  General › Storage) they're always deleted. None for Terminals, Browsers and SSH hosts.
  A worktree deleted with uncommitted files or unpushed commits keeps them for *Keep deleted workspaces* (Settings ›
  General › Storage: 7 to 90 days, 30 by default, or Off): the delete's toast has *Undo*, and Settings › Resources ›
  *Deleted workspaces* lists them with *Restore* (the worktree again on its branch, the files back; the branch made again
  if it was deleted since), *Delete* and *Delete all*. Kept in the project's repo (`refs/laki/trash/<id>`), not on SSH
  hosts or codespaces, and never a submodule's own changes or commits, ignored files, or a paused merge or rebase: the Delete
  dialog, `laki rm` and an agent's question say so.
  Its agent tabs come back asleep, with their chat, model, effort, mode, sandbox and fast as they were, their Reader draft,
  and their queue held: nothing is sent until you press *Resume queue*.
  An HTML or Markdown file opens in a viewer over the app (*Open HTML and Markdown artifacts*: *In Laki*, the default, or
  *In the browser*): HTML sandboxed, its scripts run and the CSS and pictures beside it load, it can’t read Laki or your files; Markdown
  rendered. It loads scripts, styles and fonts from cdnjs, jsDelivr and unpkg (Chart.js and the like work), and nothing
  else from the network until you say so: a bar over the page names the hosts it wanted and what (*This page wants to
  load from the network: i.imgur.com (2 images)*), with *Allow for this report* (until Laki restarts), *Always allow*
  (every report: Settings › General › Storage lists them, each with ×) and *Keep blocked*; the phone's viewer too; with *Open in the browser* and *Show in Finder*. *In the browser*, and every *Open in the browser*
  (the viewer's, the gallery's, a right click's), open an HTML one as the file itself, `file://`, in your browser (Laki
  asks once per file until it quits: its scripts then run as a local file, and an agent may have written it; *Laki's
  viewer* there opens it in Laki instead). Over remote access (no app) it's Laki's sandboxed page of it, which can
  `fetch()` the files beside it (a report's JSON), nothing from the internet.
  *Delete* (an artifact's right click, ⌘⌫ on a card or the one shown big, which goes on to the next; several at once in *Larger*:
  ⌘-click or ⇧-click them) takes them away with *Undo*; past 10 it asks. They stay in `scratch/.deleted/` of the workspace's
  storage folder for a week. Never Laki's own (proofs, briefs, recorded flows), and no agent can do it.
- **Important artifacts:** right click an artifact › *Mark as important* (a star on a bot's Artifacts tab, or say it in its
  chat): it comes first in Artifacts, in the bot's tab, in ＋ › *Artifacts…* and in Search, 12 a workspace. A link's mark is its
  pin. A bot's important files and links, and its workspaces', are chips over its chat: one click opens a file there, a link in
  the browser.
- *Phone pushes*: a webhook that gets a push when an agent waits for you (on) or finishes (off), with what it asks.
  Settings › Notifications splits the wait into three rows, *Asks permission* (a tool to allow, a yes … no menu), *Asks
  a question* (a choice, a plan, a secret, a form) and *Waits* (a turn that stopped for you), each with its own macOS
  switch, phone switch and sound; unset, each is as *An agent waits for you* was. *CI keeps failing* is the same
  switch as *Waits*.
  *Format*: ntfy (a topic's URL, e.g. `https://ntfy.sh/<a topic only you know>`, which the ntfy app subscribes to),
  Slack (an incoming webhook) or generic JSON (`{event,
  workspace, tab, agent, message, ts}`); Telegram is *Telegram*, below. Once per wait or turn; muted workspaces and tabs don't push. It goes to that
  URL only (`https://`: it holds what the agent asks), and *Send test* sends one now. When three pushes in a row don't get there (its webhook, Telegram or Slack; each has its *Send test*, and one that gets there clears it), Settings' *Needs attention*, this page and a notice in the window say why, until one does. A wait goes a moment later,
  with the agent's numbered choices as lines of text (JSON: `options` too). *What a push says*: *Everything* (the default),
  *Only which workspace* (which agent in which workspace waits or is done: nothing off its screen, no question,
  choices or buttons, for a service you'd rather not show your commands) or *Nothing but "An agent needs you"* (no
  repo, branch, path, command, answer or even workspace name, and no Telegram topic named for one: for a public ntfy
  server, a shared Slack or a lock screen others see). *Answer from the phone* (off by default)
  puts a button per choice on ntfy's push (the first 3; a tap posts
  to a reply topic, your topic's URL with a random part after it, shown there; each tap is signed with a key only Laki
  has, so a made-up one is ignored): a tap picks that choice, as a key press would, so it can allow a command. On
  ntfy it needs a topic only you can read: your own ntfy server, or ntfy.sh with an access token (`?auth=…` in the
  URL); a plain ntfy.sh topic can't answer, and an upgrade turned it off where it was on (Settings says why). Laki asks ntfy for taps every 5 seconds only while a pushed
  question waits (a day at most), and a tap counts only while the same menu is still on screen. An extension's ask before
  its tool runs comes too, *Allow once* or *Deny*, with Laki's window closed as well. A workflow's questions
  come too (its *Ask you*, a confirm before a PR or a merge, a stuck block, a decision it isn't sure of), with a button
  per choice the same way, counted only while the run still asks the same; a typed answer needs Laki.
- *Telegram* (after *Phone pushes*): your own Telegram bot brings Laki's pushes to your phone, and at the Answer level
  a tap on a push's button answers the agent. Set it up in three steps: **1 · Make a bot**: in Telegram open
  @BotFather, send `/newbot`, give it a name and a username that ends in `bot`, and paste the token it answers with
  (`123456789:AA…`); *Connect* checks it with Telegram. **2 · Pair your phone**: *Show pairing code* shows a QR and a
  `t.me/<your bot>?start=…` link; scan it with the phone's camera (or open the link there) and tap *Start* in Telegram:
  Laki says *Paired* (with *Confirm risky actions with Touch ID* on, the code and *Control* each ask for Touch ID first). The code is 128 random bits, works once, for 10 minutes, and only the Telegram account that sends
  it is let in, in its private chat with the bot; anyone else who finds the bot gets no answer at all. **3 · What
  Telegram may do**: *Notify* (pushes only; what you send there goes nowhere, and a line says so, once a minute at most; no files go to it), *Answer* (the default: a tap on a push's
  button picks that choice, as a click in Laki would; a reply to a push, swiped left or long-pressed › Reply, goes to its
  agent, queued while it works, a 👍 on your message its receipt; a choice's number as the reply answers its question;
  a photo or a file, 20 MB at most, goes as its path on this Mac; never a line that starts with `!`, and only to an
  agent's tab; and commands, in Telegram's menu: `/status` who needs you (workflow runs and bots that ask too), who works, who is done; `/screen` and `/diff`
  as a reply to a push or with a workspace's name; `/find <words>` searches what you and your agents said in every chat
  (as ⇧⌘F does: 5 hits a page, each its workspace, date, agent and words with the match bold, `/find <words> 2` the
  next page, *Show more* under a hit for the lines around it); `/quiet 2h`, `/quiet 30m`, `/quiet off` for Do not disturb; `/menu`:
  your projects as buttons, a project's workspaces (🟡 needs you, 🔵 working, 🟢 done; ◀ ▶ a page at a time), a
  workspace's card with its agents, the last thing its agent said and 📺 Screen, 📝 Diff (each in the card's place, with
  ⬅ Back to the card and 🔄 Again), ⬆ ⬇ the one before or after and ⬅ back, with no typing; its 💬 *Talk here* sends whatever you type (or say: a voice note is written down by Settings ›
  Voice's cloud and shown back as 🎙 first) to that workspace's agent, no reply needed, until `/talk off` (`/talk
  <workspace>` picks one by name); 🤖 *Laki AI* (in `/menu`, or `/ai [question]`) sends your messages, voice notes and
  photos to Laki AI (the AI page's chat, on the Mac too), whose tools do only what the chat may (read, message an agent, at
  Control start a workspace), not with *What a push says* past *Everything*. Its backend is Settings › AI › *From Telegram*: unset, the Mac's
  when that's OpenRouter or Your endpoint, none with claude or codex; pick OpenRouter or Your endpoint for the chat alone
  (Laki AI stays on claude or codex on the Mac), or *claude, as here: full access…*: Laki AI from the chat then reads
  any file and calls Laki as you, past the chat's level, after you type FULL ACCESS (an agent or a phone can't turn it
  on). A message with nowhere
  to go asks *Where should this go?* with Laki AI's button and one per agent;
  agents' Markdown comes as bold, code and links) or *Control* (also `/new <project> <task>`, on a local branch there
  already with `/new <project> --branch <name> <task>` or a project's 🌿 *On branch*, and a project's ➕ *New
  task*: the next message, typed or said, is the new workspace's task (a screenshot or a file with a caption: the
  caption and its path on this Mac), and you talk to it from then on; *Where should this go?* offers
  ➕ *New in* a project too; `/stop` as a reply to a push, or with a workspace's name, ends its turn as Esc does;
  `/stopall` says how many turns run in all projects, and `/stopall <that number>` stops every one (Slack's DM: `stop all`,
  then `stop all <n>`; the phone page's More: type the number, then *Stop all*; a wrong number stops nothing); and a
  workspace's card has ⏹ *Stop* and, when its PR's checks passed and GitHub would merge it, 🔀 *Merge #n*, which asks
  again with what it merges before it does). Laki AI's questions (`laki_ask`) come with a button per answer (several: one after another, sent as one); one Laki
  would act on (a removal, a command, an extension) stays the Mac's. 50 messages a minute and 10 new workspaces an hour at
  most; with *What a push says* past *Everything*, `/screen` and `/diff` send nothing and `/find` only workspaces and dates; Recording mode keeps private workspaces out of all of
  it. *What Telegram did* lists each thing done or refused from the chat. *A topic per workspace* (off by default; first
  turn topics on for the bot in @BotFather's Bot Settings): each workspace's pushes in a topic of its own in your chat
  with the bot, what you write in a topic goes to that workspace's agent with no reply needed, `/screen` and `/diff`
  there are that workspace's, and the topic goes when the workspace is deleted. Ship, archive or delete, settings,
  secrets, terminals and commands, remote access and anything behind Touch ID are never Telegram's, at any level; an
  agent, remote access or a trusted client can't change this section. *What it sends*: *Only when I ask* (off: on,
  nothing goes on its own and you look with `/status`, `/screen` and `/menu`; the workspace you talk to there still
  sends its asks and when its turn ends, and a tab's bell still rings), *An agent waits for you* (on), *An agent is done* (on,
  silently), *What a push says* (as the webhook's: everything, only which workspace, or nothing but "An agent needs you"). Do not disturb, a muted tab
  or workspace and Recording mode hold as for every push. Once a pushed ask is answered (from the phone or on the Mac)
  its message says so and its buttons go. How it works: Laki keeps one request open to Telegram (`api.telegram.org`)
  and gets your taps as its answer: no port opens on your Mac and no tunnel runs; while the Mac sleeps nothing goes,
  and a tap older than two minutes is dropped, never acted on later. A message as old (the Mac slept, Laki was off) isn't sent
  either: one answer lists them all with *Send now* (each once, in order) and *Drop*, for a day; a `/new`, `/stop` or `/stopall`
  among them is only named, so you type it again. The token stays in the Keychain (else
  a file only you can read), never in Laki's state, logs or what agents see; Telegram's servers see what is sent (bots
  aren't end-to-end encrypted), secrets' shapes masked. *Unpair* stops it at once; *Remove bot* also deletes the token
  from this Mac (revoke it in @BotFather with `/revoke` too). If another program reads the same bot, Laki stops and
  says to use a bot made only for Laki; a revoked token turns it off with a notice. A Telegram push set up in *Phone
  pushes* before moved here as Laki updated: its token to the Keychain, a private chat paired at Answer (a group's
  only asks you to pair again).
- *Slack* (under *Telegram*): your own Slack app in Socket Mode: Laki opens the connection, so no public port or tunnel.
  Make the app at api.slack.com/apps › *Create New App* › *From a manifest*, paste this, install it to your workspace:

  ```yaml
  display_information:
    name: Laki
  features:
    bot_user: { display_name: Laki, always_online: true }
    slash_commands:
      - { command: /bots, description: Your Laki bots, should_escape: false }
  oauth_config:
    scopes:
      bot: [app_mentions:read, chat:write, commands, files:read, files:write, im:history, im:read, im:write, users:read]
  settings:
    event_subscriptions:
      bot_events: [app_mention, message.im]
    interactivity: { is_enabled: true }
    socket_mode_enabled: true
  ```

  Paste its app-level token (*Basic Information › App-Level Tokens*, with `connections:write`: `xapp-…`) and its bot
  token (*OAuth & Permissions*: `xoxb-…`), *Connect*, then *Pair someone*: that person DMs the app `pair <code>`. Only
  paired people count; anyone else is told no once (each refusal in the log). It works at Telegram's *Answer*: an
  agent's ask comes to each paired person's DM as a card with its choices (*Allow*, *Deny*: an always-allow choice or a
  risky command is answered in Laki), and so does a workflow's question when none of its choices ships, sends or deletes (a
  confirm: no buttons); “Reviewer: look at the open PRs” in a DM, or mentioning the app in a channel or a
  thread, goes to that bot and its answer comes back in the same thread (a file sent with it goes along); one
  at work says which place in line yours has, and answers there when it's its turn;
  a bot's question comes to that thread with a button per option (or reply with the option's words), one Laki acts on (a merge, a delete) says to answer it in Laki; `/bots` lists
  them. In the DM, `status` says who needs you, works or is done, `diff <workspace>` and `screen <workspace>` show its
  changed files and its agent's screen (secrets masked), `quiet 2h` (`30m`, `off`) sets Do not disturb. *Progress messages* (off by default) adds an “on it” and turns' ends. The tokens are in the Keychain, never in
  Laki's state, logs or what agents see; *Remove app* deletes them from this Mac.
- *Pull requests* (after *Git & worktrees*): the *Review tab* (on by default; off: no Review tab), how often Laki checks PRs (every minute by default; a quiet one, open with nothing running, every 5), how many tries in a row *fix CI* and *fix
  conflicts* get (3), the review bots whose comments *review* sends (any app can be a bot: others are skipped), and the
  prompts the PR switches send (above, in
  *PRs*).
- *Prompt templates*: prompts you reuse. `{{prompt}}` is what you type when you use one, `{{project}}` and
  `{{base}}` the workspace's project and base branch, `{{pr}}` its PR (a PR link in the prompt, or a prompt of
  only `#123`: *Review {{pr}}, list what's risky* then takes just the number); a template
  without `{{prompt}}` gets the prompt after it (not a prompt `{{pr}}` took). Dates are the time you use it, any
  tokens in any order between `{{` and `}}`: `YYYY` `YY`, `MMMM` (October) `MMM` (Oct) `MM`, `DD` `D`, `dddd`
  (Monday) `ddd`, `HH` `H` `hh` (12-hour), `mm` `ss`, `A` (AM/PM), with `-:./,_` or spaces between: `{{DDMMYY
  HH-MM}}` → *051026 07-05* (`MM` right after an hour is the minutes; `mm` always is). They work in actions and
  the PR prompts too; what you type for `{{prompt}}` is left as it is. Each one reads as its name and the start
  of its text; ✎ (or a click on it) edits it, ✓ (⌘⏎) saves, × (Esc) leaves it as it was (actions alike). *Add
  template* starts from an example; the chips under one you edit put a variable in at the cursor. A project can have its own (its settings, below), and a team can
  keep theirs in the repo: each Markdown file in `.laki/prompts/` (in the main checkout) is a template, named by its
  front matter's `name:` (else the file's name), its text what follows:

  ```text
  .laki/prompts/review-pr.md      ---
                                  name: Review PR
                                  ---
                                  Review {{pr}} against {{base}}. {{prompt}}
  ```

  They're trusted with the project's `.laki.json` (the sheet shows their words), so a change to the folder waits for
  your trust again. They show with a *repo* tag, after the project's own; one of yours with the same name overrides it
  (*Overrides the repo's*).

  *Quick replies on selected text*, below them: up to five, each an icon (an emoji) and a few words; *Add*, or pick an
  example (👍 *Sounds good*, ❓ *Why this?*, 🔧 *Fix this*, 🧪 *Add a test for this*). Select words in an agent's answer
  or a terminal and they sit beside *Reply*: a click quotes the words with the reply in the prompt box, ⌥-click sends it.
  In the Reader, by keys too (⇧ and the arrows). A bot's answer and Laki AI's have *Reply* as well: the words quoted in
  the chat's box, the cursor under them.
  On a phone they're over the Reader's box.
- *Agent variables*: `{{workspace}}`, `{{branch}}`, `{{path}}`, `{{port}}`, `{{pr}}` (its link), `{{project}}`,
  `{{base}}`, `{{storage}}`, `{{tab}}`, `{{agent}}` (claude, codex…), `{{date}}` (YYYY-MM-DD) and `{{time}}` (HH:MM)
  become the workspace's and the tab's as an action, a template, a scheduled prompt or a workflow reaches it: *Run the
  tests on {{branch}}, then comment on {{pr}}*. One with nothing to give (no PR yet) stays as it is, and a message you
  type is left alone.
- *Actions*: Run ▾'s shortcuts, each a name, who it's for (an agent, *Any agent*: whichever runs, or *Shell*: a command) and the prompt
  or command, e.g. `execute code review 2 times with --fix` for Claude, `execute $code-review and fix
  findings` for Codex, `bundle exec rails db:migrate` for a shell. The copy button duplicates one (to make the
  same for another agent); *Show* lists one agent's. Each has a slug beside its name (`xhigh-code-review`), set from
  the name as you type it and kept when you rename it, unique across your actions and every project's (type your own;
  one taken gets a `-2`): a workflow's agent block names the action by it (`use: xhigh-code-review`).
- *Voice*: how the prompt boxes' mic turns speech into text. *On this Mac* (the default) is macOS dictation, free
  (Fn twice starts it anywhere). *Cloud* has Laki record you and a speech-to-text model on OpenRouter write it down,
  with the OpenRouter key Laki AI uses (one key for both, set in either section): *Model* picks it (MAI-Transcribe 2.5
  by default: 60 languages, mixed in one sentence too, about $0.10 an hour of audio; Whisper, Parakeet, Nemotron, GPT
  Transcribe and others, or *Another model…* for any id), each with its price for a minute of talk (*~*: a guess, for a
  model paid by the token) and as OpenRouter says it: OpenRouter's now when its list loads
  (its other speech-to-text models under *More on OpenRouter*), else as Laki last knew it, with the date. Neither the audio nor the text is kept.
  Under it, the last 30 days: how long you talked to the cloud and about what it cost (Usage has it by day, as *Voice*;
  Laki AI's calls list each recording's length, model and cost, never what was said).
  *On this Mac: Whisper (local)* has Laki record you and a Whisper of your own here write it down: whisper.cpp
  (`brew install whisper-cpp`, and a `ggml-*.bin` model) or mlx_whisper (`pipx install mlx-whisper`), found on your PATH
  and Homebrew's, or named under *Program* and *Model*; no key, nothing leaves the Mac, the recording's temp file gone
  once it's read. *Language*: `auto`, or a code (`en`, `uk`, `de`…) so it skips guessing. *Server on this Mac*:
  whisper.cpp's `whisper-server` kept running (`http://127.0.0.1:8178/inference`), so no model loads per recording;
  it's asked first and the program used when it doesn't answer (127.0.0.1 or localhost only). None set and whisper.cpp's
  `whisper-server` installed beside `whisper-cli` (Homebrew's is): Laki starts it on 127.0.0.1 at your first recording
  and stops it after 15 minutes without one, so only the first waits for the model. Everything below works as
  with *Cloud*. *Live transcription* (off; macOS, in a build with Laki Speech): your words show in the bar, in grey
  italics, as you say them, written by Apple's speech recognition on this Mac (its *Language*; macOS asks once for the
  microphone and speech recognition). The box stays as it was till you stop: then the exact text goes in, *Cloud*'s or
  your Whisper's from the recording, or with macOS dictation picked the words it heard. *Live engine* says who writes
  them, with its price: *On this Mac* (its words are the text too: free), *Hybrid* (the above: the cloud's price once; the
  default with *Cloud*) or *Cloud live* (with *Cloud*, off macOS too): what you say goes to a model on OpenRouter in pieces of
  2.5 seconds as you talk, silence never, with a *Live model* of its own if you like. The pieces overlap, so it costs
  about 1.5 times a recording sent once: Laki says how much before you turn it on, and the bar shows what this one has cost
  so far (*Limit a recording* stops it at an amount you pick, keeping its words). When a piece fails or the network
  is slow, only the part not written yet goes as you stop. The phone's talk button writes live too. Esc drops it all. The mic's menu
  turns it on or off too. The recording is a file only you can read while you talk, deleted as it's read
  (one a crash left, as Laki next starts).
  *Hold Fn to talk*
  (on): hold Fn anywhere in Laki (the app's window, the new-workspace and AI windows), talk, let go, and the text is typed where your cursor is; another key while you
  hold it, or Esc, drops it. *Lock by double tap* (on): tap Fn twice and the mic stays on without holding it (the bar
  says *Locked*); Fn again stops it and types what you said, Esc drops it. A recording the mic button or a screenshot
  started stops at a press of Fn too, and at ⏎ in the field it types into: in a box that sends (Laki AI's, a prompt's)
  ⏎ or its Send button sends what you said. A field that's gone meanwhile (its panel closed): the text goes to the
  field you're in (not a terminal), else a prompt box on screen, typed and not sent, before the clipboard. The bar shows how loud it hears you, says
  *I can't hear you: check the input* (with the microphone's name) after 3 seconds of nothing, and counts down the last
  20 seconds before a recording stops by itself at 5 minutes. *Stop after silence* (off; 30 seconds, 1 minute or
  2 minutes): a recording with nothing heard that long ends by itself, and what you said is typed, never sent (nothing
  heard at all: dropped, and the bar says to check the input). *Test the microphone* (both engines): talk for up to
  10 seconds with the level moving, then hear it played back; in the cloud *Heard: "…"* is what the speech model wrote,
  and a silent recording says *Nothing heard: check the input device* with its name. After it types into a field, the bar's *Undo* takes it
  back. *Keep the last transcripts* (on): your last 10, in memory only (gone when Laki quits or Recording mode is on);
  ⌥Fn, *Earlier* on the bar or the mic's menu lists them, to type one again where your cursor is, copy it or send it to
  another agent. Set System Settings › Keyboard › *Press 🌐 key to* to *Do Nothing*, so macOS doesn't
  open its emoji picker or dictation as well (*Open Keyboard settings*). *Sounds* (on, off when notifications' sound is
  *None*): a soft chime as Fn or the talk key starts listening, a tick as it sends, a low tone if the mic fails; never
  in Quiet. *Send as you stop talking* (off): letting go
  of Fn, or the mic's stop, sends it too: a prompt box's message (the new-workspace page, Laki AI, Send later, the
  Board's to-do), or an idle agent's prompt in its terminal; a shell, any other field, or an agent asking something
  just gets the text. *Word fixes*: names the model keeps getting wrong, a line each, what it writes → what you
  meant (`lucky, lakey → Laki`, `work tree → worktree`); whole words in any case, done in Laki after the transcript
  comes back (nothing more goes to OpenRouter), and the bar says what it changed (⌘Z in the field takes it back).
  *Your words*: a short list of yours, a line each (repo names, `@backend`, libraries, models), and how it
  mishears one after `=` if you know (`Laki = lucky, lakey`); used by Cloud and by *On this Mac* (as phrases its
  recognizer expects), before the word fixes. *Suggest words* offers the names your prompts use often (code names,
  `kebab-case`, `camelCase`; your projects' names too while *Your project's words* is off); a click adds one. *Fix with Laki AI* (off) sends the text it heard (never the audio) to Laki AI with these
  words, which puts right the ones it misheard: a call each time you talk, in the call log.
  *Your project's words* (on): workspace, tab, branch and project names, your profiles and the files changed in the
  workspace you talk to (its agent picked in the pill, on a card or by a reply; none picked: the one in front) go to the model as a hint, and where the transcript has their words (*checkout flow*, *use
  session*) they become the name (*checkout-flow*, *useSession*); only whole runs of words, never a guess by sound. The
  bar underlines each for a moment, and a click on one puts back what it heard. A private workspace's names stay out
  while Recording mode is on.
  *Remove filler words* (on) drops standalone hesitations (um, uh, hmm, äh, euh, えーと, 嗯, эээ…) the same way; words that
  mean something stay. *Talk key* (Cloud, or *On this Mac* where the build has it: Apple's speech recognition on this
  Mac, one language you pick, nothing leaves it; off until set; ⌃⌥⌘M suggested): from any app, press it and talk: a pill
  at the pointer records (a red dot while the microphone is on, a level, the time) and names who gets it: the agent
  that asked last, else the one you last sent to, else a new task (Tab, ⇧Tab: another). Press it again or ⏎ to send
  (an agent at work gets it when its turn ends, and *Undo* takes it back for 4 s; typed into an idle one's terminal it
  can't be), Esc to drop it. *Push to talk* (a Mac's, off until set): hold Right Option in any app instead and let go to
  send; a quick tap does nothing (leave it off if you type accents with Right Option), never in Quiet or Recording mode.
  Say just *yes* or *no* (allow, deny, так, ні…) while an agent waits on a permission and the
  pill answers it: it shows what it answers, ⏎ answers (a plain command: by itself in 1.5 s), Tab sends your words as a
  message instead; a question, a plan, a secret or a risky command stays for Laki's window (*Answer asks* turns it off).
  *Answer cards* (off until on): while an ask's card is on screen (an important workspace's), the key answers the
  newest card instead: say a choice's number ("2", "option two") or its words, *yes* (its first plain Allow), or *no*
  and why ("no, run lint first": the words go to the agent as the reason). The card shows what it heard and answers
  in 2 s; any key or the talk key stops it. A choice that holds from now on ("don't ask again", "always"), a risky
  command, a secret or a plan is never answered by voice: the card says *click to answer*. Neither an agent nor
  remote access can turn it on.
  When the end of what you said couldn't be written down, the pill says so, answers and starts nothing, and shows the
  words for 5 s before they go (⏎ now, Esc not at all).
  *Speak Laki AI's answers* (off until on, with Laki AI on; *Try* plays a sample): a question you asked Laki AI with the
  key gets its answer read out by the pill, the first two sentences only, without code, links, paths or anything
  secret-shaped, in a voice of the answer's language when macOS has one; Esc or the key again stops it, and it never
  speaks in Quiet or Recording mode.
  *Conversation* (off until on): the key opens a conversation instead of one message, to Laki AI when it's on, else
  as above (Tab still picks who gets it). Talk, and when you stop for about a second what you said is written down
  and sent; the answer is read out (Laki AI's first sentences, or the agent's *finished: …* line when its turn ends)
  and the pill listens again. Routing by first words works as ever, and a spoken *yes* or *no* answers a waiting ask
  (one that would wait for ⏎, a chained command say, when you say the same word again);
  an agent that asks is read out, and your next words can answer it (what stays for Laki's window stays
  there, and the pill says so). While one agent works on what you said, another's ask waits: *+1 waiting* on the pill; say
  "next", click it, or let the agent finish, and it's read. Laki AI keeps one chat for the whole conversation. The microphone is shut while Laki
  speaks; on headphones it stays open and talking over Laki stops it. It ends with the key, Esc, "stop", "that's all"
  or "bye" (*стоп*, *це все*, *бувай*, *пока*…), or after a minute of nothing heard. The pill says *Conversation · 3*,
  its red dot whenever the microphone is open, and the last thing it heard. Never in Quiet or Recording mode, never a
  private workspace's answer read out, and neither an agent nor remote access can turn it on; nothing is kept but
  what you sent. On *Cloud* each thing you say is a recording of its own, billed at the model's price (Settings shows
  it as the *Model* line does). Under it, while it's on, *What Conversation reads* sets how much of each kind it
  reads: *Questions and options* (*Whole*, the default: an ask's question and its options, so you answer by voice;
  *Summary*: its first sentence; *Skip*: only that it asks), *Changes* (*Summary*: "shop asks to change total.ts, 3
  lines in and 1 out", "It changed 3 files in src/cart"; *Skip*), *Commands* (*Summary*: "asks to run npm install";
  *Skip*: "a command"), *Code and paths* (*Skip*, the default; *Summary*: "a code block", a path as its file's name)
  and *Long answers*, past two sentences (*Two sentences*, the default; *Summary*: one sentence by Laki AI, asked only
  while a conversation is open; *Skip*). Where two meet the stricter wins; a secret is never read.
  *Out loud* (Settings › Voice, both off until on): *Speak asks* says "web asks: May I run the tests?" as an agent
  asks, *Speak when done* "web finished: Added the CSV export." as one finishes: the workspace and the first
  sentence, 20 words at most, without code, links, paths or anything secret-shaped. Never in Quiet or Recording mode,
  for a private workspace, while the talk key's pill is open, or for the tab you're looking at (but a turn Risk Hold
  holds is said at once with *Speak asks* on, the pill open or not: "Turn held in ship.ts: npm publish. Keep or undo?", and in
  the pill *keep* or *undo* answers it; never for a muted workspace); two at most wait their
  turn (older ones dropped), and Esc in Laki or the talk key stops it. An agent can't turn them on. *Only on
  headphones* speaks only when the Mac's output is headphones, AirPods, earbuds or a headset (by the name macOS gives
  it), never out of its speakers or a display's; Settings shows the output in use and whether Laki would speak. Its
  name can be unknown until Laki was allowed the microphone once (it never asks just for this): then it stays silent.
  *Include the selected text* (off until on): what's selected in the app you're in goes with your words, quoted (to
  Laki AI fenced as data): the pill says *+ selection · 3 lines*, and its × leaves it out. It's copied with ⌘C and the
  clipboard put back (Accessibility for Laki; never from a password manager or Keychain Access); in Laki, the page's
  selection or the shown terminal's. 4,000 characters at most (cut in the middle), secrets masked as Ship masks them.
  macOS asks for the microphone the first time. *It goes to*: *An agent* (as above) or
  *Laki AI*, which does what you say (start a task, check a PR, stop an agent); say "screenshot" or "my screen" and
  the screen under the pill goes with it (Screen Recording for Laki); Tab reaches Laki AI either way. *Route by first words* (on; the talk
  key's pill and the bubbles' *Say it*): start with who gets it and a pause or a comma: "Checkout flow, fix the
  button" goes to that workspace's agent (its name as you say it, a letter or two off is fine), "@pay: retry" to the
  agent named pay, "New task in Shop: add a dark mode" to a new task in that project, "Coordinator, check the PRs" to the bot of that name (into its queue
  while it works; one name for a bot and a workspace goes to neither), and *Laki AI's name* (Laki
  unless you set another) to Laki AI. It shows where it goes for a moment first (Tab picks another, Esc stops it),
  then sends the rest; with no name first it goes where it would have. Never a terminal. Two
  words more, each its own switch, in the talk key's pill, *Say it* and the phone's talk button (Full access): "Note: check prod limits" (or *Нотатка*) adds a line with the time to the note named
  *Voice* (made the first time), and "To-do in Shop: update deps" (*Todo*, *Справа*) adds it to that project's Backlog,
  or the last project you talked to; only at the very start, the word not kept. The pill says *Goes to Notes › Voice*
  or *Backlog · Shop* first; the talk key's *Undo* takes the line or the item out again. "Run deploy check." (*Start*, *Workflow*,
  *Запусти*, then a workflow's name) starts that workflow: the pill shows its name, blocks and budget for 2 s (⏎ now,
  Tab sends your words as a message instead, Esc stops it), then starts it in the project you last talked to (a
  project's own: in its project), the words after the name as its task. Two of that name: it names them and starts
  neither; one with inputs to give, not allowed yet or run in a workspace you pick opens on its Run sheet in Workflows.
  Without the start word a workspace of that name gets it, as before. "Remind me to check the build at 5pm" (or
  *Нагадай завтра о 9…*) sets a Calendar reminder, on the phone too: shown 2 s first; *tomorrow morning* is 9:00, *afternoon* 14:00, *evening* 18:00, *tonight* 20:00; with no time in it, or one that's past today, it asks when, once. A question
  ("Remind me how the login works") goes to the agent as ever.
  A recording that can't be written down (no network, no credits) isn't lost: the bar keeps it with *Retry*, *Save recording* (a WAV
  file), *Use this Mac* when a Whisper is here, and *Dismiss*. It's in memory only, gone with Dismiss, the next recording or Recording mode.
- **Past chats, for agents**: `laki history "<words>"` in an agent's tab (MCP: `laki_history`) finds them in its project's past chats
  (Claude Code's, Codex's and Pi's; the last answers of the others): 5 at most, each with who said it, when, the workspace, its branch
  and PR. Off until you turn it on: Settings › the project › *Agents may search its past chats* (on the Mac itself, never by an agent).
  Never another project's, nor its own chat's; tokens and keys are masked; in Recording mode no private workspace's.
- *Agent skill*: installs a skill for Claude Code, Codex, Antigravity, Grok or OpenCode in your home folder
  (`~/.claude/skills/laki`, `~/.codex/…`, `~/.gemini/config/…` (Antigravity's), `~/.grok/…`, `~/.config/opencode/…`, or `$XDG_CONFIG_HOME/opencode/…` when you set it), so every session knows Laki (Pi: Laki's tabs give it every skill by `--skill`, from Laki's data folder; `~/.pi` is never written): what it is, and how to drive it with its CLI (list
  projects and workspaces, start a workspace with an agent and a prompt, message agents, read their screens).
  *Extension creator* (`skills/laki-widget`, installed on its own) teaches them to make extensions: the files, the
  template language, JS extensions, actions, and checking one with `laki widget`. *Orchestrator*
  (`skills/laki-orchestrate`, on its own too) teaches an agent to split work across several agents at once, a
  workspace each: plan the tasks and what waits on what, start them (`laki new`), read and follow them up (`laki
  screen`, `laki send`), take each one's `LAKI_WORKER_DONE` / `LAKI_WORKER_BLOCKED` report and bring the results
  together; in Laki's Claude Code tabs it's also `/laki:orchestrate <the work>`, in its OpenCode tabs `/laki-orchestrate <the work>`. *Specs & brainstorms*
  (`skills/laki-specs`, on its own) teaches an agent to brainstorm with you before building: what you want and why, one
  question at a time, two or three approaches with a pick, the design played back, then written into Laki as a spec or a
  brainstorm for you to approve (`laki plan`), nothing built until you do; Laki AI's brainstorm chats follow the same
  method (adapted from obra/superpowers' brainstorming skill, MIT). Each new version of Laki updates the skills you
  installed as it starts (an older Laki's copy in `~/.agents/skills` too), never installs one you didn't, and leaves
  one another Laki's data folder runs; Settings › Agent skill says what it updated. An agent reads and messages the
  workspaces it started without Laki asking you; any other workspace, Laki asks first. Agents can also talk by name:
  `laki name <name>` in one's tab makes it `@<name>` for the others (`laki agents` lists them), `laki ask @<name>
  "<question>"` asks it and prints its reply, `laki send @<name>` tells it something; MCP's `laki_name` and
  `laki_ask_agent` do the same. Each message has an id; `laki inbox` (MCP's `laki_inbox`) lists the ones an agent hasn't
  read (not one you took out of its queue before it was sent: `--all` shows it as cancelled), up to 20 and 32 KB at a time (the rest stay unread: it says how many), `laki inbox show <id>` reads one again, `--all --before <id>` older ones, `laki inbox reply <id> <text>` answers one, and `laki shared` (`laki_shared`) keeps a workspace's facts its agents
  share: `list`, `get <key>`, `set <key> <value>`, `rm <key>` (a port, a decision; Info › Shared facts shows them). An agent can't write over a fact of another's, or yours, that it hasn't read: it's told who set what and when (`--replace` does it anyway). `--if-free` sets only a key nobody has, so of two that claim one piece of work, one gets it and the other reads *taken: by codex* (exit 1). The workspaces a bot starts for one task (from one of its chats) share a board of their own too: `laki shared --task` (`laki_shared` with scope *task*); one you gave to another bot since reads that bot's board, not the first one's; a workspace outside that task can't read it, and the bot's Workspaces tab shows it, with Delete. It stays once the last of them is deleted, for the task's next workspace: 30 days since its bot last read it (the bot is told three days before), or until *Clear*. `laki ask` comes back at once when the one asked is waiting for you. `laki sleep <tab>` puts a tab's agent to sleep (its chat kept, a message wakes it); an
  agent may do it only to the helper tabs it opened (`laki tab --reuse` sends a new task to an idle or asleep one of them
  instead of a new tab; past 3 idle ones, the oldest you never typed in sleeps on its own). A helper (a tab an agent opens
  in its own workspace, or a bot opens) you never typed in sleeps 5 minutes after its turn ends (Settings › Resources ›
  *Helpers after*), its chat kept (not while a bot still has to read its answer, nor while its command runs in the background, 20 minutes at most); in the tab bar the finished ones fold behind a *+N* chip beside their agent's tab
  (one that asks, works or is selected stays out), whose menu opens, promotes to a tab of its own or puts to sleep each,
  and closes the finished ones. `laki consult <ws> [--preset
  claude|codex|grok|gemini|opencode|cursor] [--model m] [--effort e] [--no-web] "<question>"` (MCP's `laki_consult`) asks another agent once (`--no-web`: codex without its web search, this once; Laki AI's page has the same tick under the box when it runs on codex 0.180 or newer),
  in that workspace's folder, read only (Antigravity's own tools: as its settings allow), and prints its answer: no tab is left and no chat kept; on a Mac it runs in a sandbox that hides the Keychain, so claude needs a setup-token (*Accounts*' *Setup-token…*) or a key in its profile's env, and Cursor `CURSOR_API_KEY` in its profile's; another workspace's asks
  you first; each one is under Info's *Consultations*, the one at work too: its seconds, the files it read so far (a path
  each, never what's in them), its last step and *Stop*; a finished one's *Continue in new tab* opens an agent tab here with
  its question and answer as a draft. On a terminal `laki consult` writes that as one line on stderr; stdout stays the answer. With `--schema f.json` (`laki ask` too; `anyOf`, `oneOf`, `pattern`, and `format`'s `date-time`, `uri` and `email` are checked too) the answer is JSON that
  matches that JSON Schema (type, properties, required, items, enum, bounds): one that doesn't gets one follow-up naming
  what was wrong, then exit 1 with it; `--quiet` prints the JSON alone. `laki bell <ws|tab>` (`--off`), or *Tell me when it finishes* in a tab's (an agent's, a script's, a terminal's) or a
  workspace's menu and ⌘K, tells you once when it next finishes, asks, fails or hits a plan limit: a notification and
  a phone push as an important workspace's, even with finish notifications off (Quiet holds it). An agent
  can't set one. A tab keeps its name until it closes or its workspace is archived; the tab bar shows it.
  It holds the app's path: update it after moving the app. A skill installed with other text than this Laki's (an
  older Laki's, or edited) says *out of date*, with *Update* (*Update all* for several); the app shows a bar with
  *Update* too, until *Not now*. One set up by another Laki (another data folder) says so, with *Use this one*. *Remove* takes only its own files. Below it, *MCP
  server*: the command that adds Laki to each agent as an MCP server (Copy, then run it in a terminal: it goes in
  the agent's own settings, which Laki never writes); OpenCode's `mcp add` only asks questions, so it gets the
  lines to merge into `~/.config/opencode/opencode.json`.
- *Remote access*: the email it lets in, how long, start and stop, the QR code and link (above). *Servers* (a first step)
  shows another Laki's workspaces and asks in your sidebar, read only: paste its remote access link (and its PIN);
  each ask's *Open* opens its page in a Browsers tab. It needs that Laki's remote access open without Cloudflare's
  sign-in in front (anyone with the link, Tailscale), since this Mac signs in as a device, not in a browser.
- *Extensions*: the extensions in lists, *Yours* (with *New extension*, above) and each repo's, a row each (its name,
  what it shows, its size, how often it fetches, the last fetch; *Fetch now* on hover) with its switch: on or off; the
  folders they're found in (Laki's own, and more of yours, one per line), *Reload extensions* and *Working hours*. A
  click on one opens its page (above): the preview, live or with its sample, and its settings: its size (cells across
  × down, ½ a thin line), how often it fetches (minutes), its full view's size, *Fetch now*, its folder (in Finder, your
  editor or a terminal, or *Copy path*) and, in development mode, its *Logs*; its settings under them, saved as they
  change; Laki AI's chat beside them.
- *Release notes* (with *Development mode* on; also ⌘K *Release notes*): what's new in Laki, newest first; *Next* is what the coming version adds.
- *Resources* (also ⌘K *Resources*): memory and CPU now, refreshed every 3 seconds while it's open. macOS counts every
  process Laki starts as Laki's (the Force Quit window's number): each agent, its MCP servers, the dev servers in
  its tabs. *Laki itself* is the app's own processes and the daemon; the video, JS extensions (all in one process: one
  site), the preview's page, the floating bubbles, an agent browser and the sidebar's browser pages (*Browser: site*;
  a sign-in window too) each get a row of their own with *Stop*, which frees it until it's opened again (an extension: a
  click on it; the preview: *Load it again*; the bubbles: when an agent's state
  changes; a browser: the pages you aren't on, each back as you open it). The total line splits out *shells* (every
  shell tab) and *browsers*. Template extensions and the memes are drawn in the window's own
  process. What the daemon runs besides tabs gets a row each: *Laki AI* (its `claude -p` or `codex exec` while it
  answers), *Expose to the world* (each tunnel's cloudflared), *Shared tabs* (their cloudflared), *Remote access*, *SSH* (a host's connection) and a
  extension's fetch; *Stop* ends the AI's answer, a tunnel or remote access. The daemon's short commands (git, gh) count
  under *Laki itself*. Then each tab, biggest first (or busiest first: *By CPU*), with its processes under it (a
  click); the total has CPU beside memory (100% is one core) and a graph of both over the last minutes. *Sleep* ends an idle agent
  tab's process now; *Open* goes to the tab.
  *Sleep idle agents after* (8 hours by default; Never, or 5 minutes to 8 hours) does it on its own for an idle agent
  tab nobody is looking at, quiet that long. A sleeping tab keeps its screen and says so; looking at it, a key, or a
  message (`laki send`, a scheduled task, the PR buttons) resumes the chat (`--resume`), and a message waits until
  it's up. Never one with a dev server listening under it, getting PR feedback (the PR switches), with a line you typed in its
  terminal and didn't send, or on an SSH host. While macOS says memory is short an idle agent sleeps after 10 minutes at most, and at a
  critical level after one, one by one, the longest unused first, till it isn't critical (not with *Never*).
  *Low memory mode* (off): 10 minutes always, one whose PR merged at once, and at most 8 agents up on a Mac of 16 GB or less (one
  more for each 2 GB past it): past that the longest unused idle one sleeps. *Sleep all idle agents* does it now, for each one
  nobody has open. None of these ends one with a command in the background or a draft in the Reader's box. An agent grows the longer it runs; a resumed one starts small.
- *Disk* (Resources): what each project's workspaces take on disk, biggest first, a bar each: the worktree (its
  dependency folders named: `node_modules`, `.venv`, `target`…; one Laki cloned is *may be shared*, as APFS keeps a
  clone's files once until either side changes), kept turns, the storage folder and an archive's saved changes, with
  the free space on the volume. It's measured as you open it (`du`, at low priority, two folders at a time) and kept
  10 minutes; *Measure again* does it now. Three buttons make room, each naming what goes first: *Kept turns over 7
  days old* (workspaces with no turn running), *Storage of merged archives* (to the trash) and *Archives over 30 days
  old* (as the archive age setting deletes them: what's their own goes to the trash after a day's notice), and *Build
  output of idle workspaces*: in the worktrees Laki made that nobody touched for 3 days, with no agent, dev server or
  program at work, the build folders git ignores (`ios/build`, `android/app/build`, `.next`, `.nuxt`, `.svelte-kit`,
  `.turbo`, `target`; a project's `.laki.json` `buildOutput: ["ios/build", ".next"]` lists its own) not written in those
  3 days, and Xcode's DerivedData of those worktrees and of deleted ones; never a link out of the worktree, a tracked
  folder or a shared cache (Gradle, CocoaPods, Xcode's module cache). The next build makes them again. *Clear build
  output of idle workspaces* (off unless you turn it on) does it daily, and a line says what the last one freed. Nothing
  outside Laki's own data and the worktrees it made. `laki doctor --disk` prints it, with what the build output button
  would free. Before it's full: every few
  minutes Laki looks at each disk that holds a worktree (or its data); under *Warn when the disk has under* (5 GB free
  unless set; *Never* turns it off) a notice says so once, and *Make room…* opens this page; it's quiet again once the
  disk has twice that. Each project's line under it says
  what its `.git` takes, its loose objects and packs, and when Laki last tidied it: once a week, while none of its
  agents works, Laki runs `git worktree prune` (records of worktrees whose folder is gone) and `git maintenance run
  --auto`, quietly and at low priority; never a branch, tag, stash or kept turn, and not where your git config says
  `maintenance.auto=false` or `git maintenance start` already looks after it. *Tidy now* runs it at once; *Tidy each
  project's git weekly* turns it off. `laki doctor` names a project with over 20,000 loose objects, and one in a synced folder.
- *Hidden browser pages* (Resources; off unless you turn it on, 2 GB to start): over the budget, the oldest Browsers page you aren't on
  is unloaded, one every 15 seconds at most; opening it loads its address again, but what you typed or scrolled to isn't kept. Never the
  page you're on, the two you used last, or one playing, downloading, being inspected, or with typing or form edits. Pressing a key in a page
  counts as typing until it navigates. Every page held: nothing goes, and the section says why.
- *Project settings*: each project's settings (below).

Selecting text in a terminal copies it. A tab whose agent you stop with Esc goes back to idle, and so does one
whose turn ends without a word (a resumed chat's recap): quiet for a few seconds, no "esc to interrupt".

## Project settings

Settings → *Project settings*, or ⋯ on a project then *Settings* (its page's Settings tab; Run ▾ → *Edit the run script…* opens its Run
tab). Saved as you type:
- Name.
- *Memory*: how many items are yours and how many agents learned; *Manage* opens the project page's *Memory* tab.
- *MCP servers*: tools for this project's agents, each a command (its arguments one per line, its env) or a URL, on for
  every profile or the ones you switch on, on top of Settings › Agents & profiles › *MCP servers* (for every project; a
  project's of the same name wins). When one asks you something mid-call (a form, or a link to open and sign in),
  Claude Code's question shows as a card under the tab and in Needs you, with its fields, *Accept*, *Decline* and
  *Cancel* (*Answer in the terminal* shows Claude's own instead). A workspace's ⋯ › Workspace › *Tools…* picks which of
  them its agents get, and which skills Claude Code and Codex leave out, from each agent's next start (`laki new
  --mcp a,b --no-mcp c --no-skill d`; workers an agent starts take its workspace's choice). A project's Settings ›
  *Skills* sets the skills its new workspaces start without (*Leave out*, or *Leave out the ones unused in 30 days* from
  the audit below, at a click); its `.laki.json` adds `"skills": {"deny": [...], "allow": [...]}` once you trust it
  (allow wins); a workspace's own Tools… still wins, and its *Defaults* are the project's. Settings › Agent skill ›
  *Share my skills between agents*: the skills you wrote for one agent (`~/.claude/skills`, `~/.codex/skills`,
  `~/.agents/skills`…) work in Claude Code and Pi tabs too, for that session only, nothing copied into their folders;
  Codex and Grok, which load only their own, get a list of them (name, what it's for, its SKILL.md) to read when one fits
  (Antigravity, Cursor and Copilot get none; OpenCode reads Claude Code's). Below it, the
  skills' audit lists every skill in those folders (Laki's own aside): the agents that see it, what it costs at every
  start (its name and description, about a token per 4 characters) and whole, how many chats loaded it and when one
  last did (kept 90 days), and a mark on one to look at: *Same name* (two folders have it: an agent seeing both loads one), *No front
  matter*, *No description*, *Long description* (past 1,024 characters), *Name ≠ folder*, *Not in 30 days* (with what
  those cost at every start); a click opens its SKILL.md.
  Read only. Claude Code and Codex get them by flags as a tab starts, OpenCode in its inline
  config, never in their own config files; Antigravity and Grok not yet. Their env shows as •••• once saved; agents
  can't add or change one. A URL server's *Auth*: none (or its own sign-in, as the agent does it), a *Bearer token* or up to 16 *Custom
  headers* (Linear, Sentry, Context7…): their values are kept as a secret env's is, and each agent gets them out of sight of `ps`. *Playwright browser* adds Microsoft's Playwright server: a Chrome window of its own that
  agents open, click, type and upload files in; sign in to a site there once and it stays signed in for every workspace
  (`~/.laki-playwright`, one browser at a time). An argument that starts with `~/` is your home folder's.
  *Import from your agents…* (Settings' list) shows the servers Claude Code, Codex, Antigravity
  and OpenCode have in their own configs: the ones you tick are copied in, theirs left as they are; a secret's value is
  kept in the Keychain. A header that names a variable (`${LINEAR_TOKEN}`, Gemini's `$LINEAR_TOKEN`, Codex's `bearer_token_env_var`) is filled from it, or left for you to type. A Claude Code profile's *Only Laki's MCP servers* starts it with `--strict-mcp-config`: none
  from its own config, only Laki's (and Laki's own tools). *One process for every agent* (a command's, off by
  default): Laki starts that server once, as the first agent calls it, and every agent talks to it over HTTP on Laki's
  daemon (each tab with a key of its own), instead of each agent starting its own copy; it stops when you turn it off
  or change it. A server that keeps state per session (a browser with its tabs, a login) may not suit sharing; the
  macOS wrapper sandbox's *Listed hosts* network doesn't reach it. Its row says whether it runs, its calls, the failed
  ones and a call's mean time, and *29 hidden characters removed from search* when a tool's description had some (an agent
  gets it without them; a bot's *Test* says it too); *Logs* shows its stderr, *Restart* starts it again. Laki stops one that had no call in
  30 minutes; the next call starts it again. *Sandbox it* (macOS, off by default) runs that one
  process in macOS's sandbox: it can't read ~/.ssh, ~/.aws, ~/.gnupg, ~/.config/gh, your keychains, other agents'
  settings or Laki's data, so a sandboxed agent can't reach them through it (a server that signs in with one of those,
  as gh's does, needs it off). *Wakes agents on* names a notification of a shared server (a new mail, a changed
  resource): as it comes, each idle agent given that server gets one line with its data, a minute apart at most.
- *Notes*: yours, in Markdown (links, how to run it, who to ask). ⋯ on the project › *Notes* shows them rendered, with
  *Edit*; agents never see them (not in `laki ls --json` or MCP).
- *Scripts*, one tab each, any number of lines; *Import* fills one from a script file:
  - *Setup*: runs in each new worktree, e.g. `npm install`; agent and dev tabs wait for it.
    `$LAKI_PROJECT_PATH` is the repo itself, e.g. `cp "$LAKI_PROJECT_PATH/.env" .env`.
  - *Teardown*: runs when a workspace is deleted or archived.
  - *Suspend*, *Resume* (`.laki.json`'s `suspend`, `resume`): Suspend runs in a worktree once all its agents are asleep
    (Settings › Resources › *Idle agents*), e.g. `docker compose stop`; Resume as one wakes, e.g. `docker compose
    start`. Two minutes each at most, one at a time per workspace; not on SSH hosts or in codespaces.
  - *Run*: what ▷ Run starts, e.g. `npm run dev -- --port $PORT`.
  - *Test*, *Lint*, *Format*, *Deploy*: Run ▾'s, e.g. `npm test`; `.laki.json` takes them as `test`, `lint`, `format`
    and `deploy`.
  - *Ticket* (`.laki.json`'s `ticket`): prints a workspace's linked ticket from Linear, Jira or any CLI, as JSON
    `{key, title, status, url}` or a line `KEY title`; it runs in each workspace every 5 minutes and as its branch
    changes (`$LAKI_BRANCH`, `$LAKI_WORKSPACE`, `$LAKI_BASE`). The key and status show on the workspace's row (a click
    opens it; Show › *Linked ticket*), the title on the Board and the hover card. *Put the ticket's key in the PR
    title* (on): Ship's drafted PR title starts with it (`ENG-412: …`), so Linear or Jira links the PR, unless the
    title or the branch has it already; the commit message stays as it is.
- *Env*: `KEY=value` lines for every tab of the project's workspaces, and its setup and teardown.
- *Expose to the world*: who can open its tunnels, as addresses and `*@domains` (e.g. `me@x.dev, *@team.com`).
  The popup starts from it every time: *Only these emails*, filled in. Empty: *Anyone with the link*.
- *Prompt templates*: this project's, listed first under a new workspace's prompt here, then the global ones;
  one with a global one's name replaces it. Saved in the app only.
- *Actions*: Run ▾'s for this project, after the global ones; one with a global one's name and kind replaces
  it here (e.g. its own *Migrate*). Saved in the app only, not in `.laki.json`.
- *Worktrees* (a git repository here): the folder this project's new worktrees go in, `<folder>/<id>`: a path
  relative to the repo, `~/…`, or a whole one. Empty: Settings › General's. Saved in the app only.
- *Branch prefix* (a git repository): its new workspaces' branches, e.g. `feature/`, over Settings › Git & worktrees'
  (default `laki/`); `.laki.json` takes it as `branchPrefix`. A prefix git won't take (a space, `..`, `~`) is ignored.
- *Commit trailers* (a git repository): up to five `Token: value` lines Ship adds at the end of its commit message
  (`Signed-off-by: Ana <ana@example.com>`, `Co-Authored-By: {{agent}} <noreply@example.com>`), each once: one the
  message has already, with that value, isn't added again. A value may use the agent variables (`{{agent}}`: Claude
  Code, Codex…; `{{workspace}}`, `{{branch}}`). The Ship sheet shows them under the message. A line that isn't
  `Token: value` is refused. A trusted `.laki.json`'s `trailers` count when the project has none of its own.
- *GitHub account* (with two or more in `gh auth status`): which of them this project is. Its PRs, checks, Ship, issues and
  *Reviews for you* go as that account, and so do `gh` and git over HTTPS (when `gh` is git's credential helper) in its tabs from their
  next start, with no `gh auth switch`; a `GH_TOKEN` in the project's own *Env* wins. Laki asks `gh` for its token as it's
  needed and writes it nowhere. Signed out of it: *gh isn't signed in as <login>: gh auth login*. A tab keeps the one it started with: where
  `gh`'s sign-in expires, one open past that needs a restart (*Bad credentials*). Remotes over SSH use your
  SSH keys, and SSH hosts and cloud workspaces their own `gh`, as before.
- *Pull requests* (a git repository): what Laki may do to its PRs: *Merge*, *Merge when green*, *Approve*, *Close*, *Revert*
  (above, in *PRs*), and *Fix optional checks* (off): a failed check the base branch doesn't require (coverage, bundle
  size) goes to the agent with *Send CI failures* too; off, a PR whose only failed checks are such shows amber,
  *optional failed*, each marked *optional* in its checks, and waits for you. Saved in the app only.

These are saved in the app. A field left empty falls back to a `.laki.json` in the repo, which a team can
commit. Laki reads it from the project's own folder (the main checkout), never from a workspace's worktree: a branch,
a PR's checkout or a fork can't bring setup, env or scripts of its own. A repo's file runs nothing until you trust it:
the status bar says *.laki.json waits for you*, and a click (or making a workspace there) shows the file with *Trust this
repo's .laki.json*. Trusted as it is: an edit to it waits for you again, and workspaces made meanwhile get their setup as
you trust it. Env that changes how programs start (`PATH`, `ZDOTDIR`, `BASH_ENV`, `ENV`, `NODE_OPTIONS`, `DYLD_*`,
`LD_*`, `*_BASE_URL`, `CLAUDE_CONFIG_DIR`, `CODEX_HOME`) or where traffic goes (`HTTPS_PROXY` and the like,
`NODE_TLS_REJECT_UNAUTHORIZED`, `SSL_CERT_FILE`, `GIT_SSL_*`…) never comes from the file: the sheet names what it leaves out, and the
project's own settings may set it. The page shows that file's values as placeholders:

```json
{ "setup": "npm install", "teardown": "docker compose down", "run": "npm run dev -- --port $PORT", "expose": "*@team.com", "env": { "NODE_ENV": "development" }, "copy": [".env*", "config/master.key"], "ports": { "3000": "web", "5432": "db" } }
```

A misspelled key (*setUp: no such key (did you mean setup?)*), a value of the wrong kind or a file that isn't JSON (with the
line) is said in the project's settings, over *Scripts*, and in `daemon.log`; what's right still works. For your editor to
complete the keys, add `"$schema": "https://raw.githubusercontent.com/igorkasyanchuk/laki/main/docs/laki.schema.json"` or
your copy of [laki.schema.json](laki.schema.json): the line asks for no new trust.

**A fork's pull request.** A workspace on a pull request from a fork (or from a repository your project has no remote of) starts
with nothing of yours: the setup script doesn't run (nor teardown, suspend and resume), `.env` and the other ignored files aren't copied, its submodules aren't
checked out. `npm install` there would run the fork's own scripts as you. A strip over its terminal says so. *Run setup…* shows
the command, the files it would copy and which of the manifests, lockfiles and scripts it runs the pull request changed;
*Run setup* there does it, once. Only you can, on the Mac or from a phone at *Full*; trusting `.laki.json`, Restore and Update don't.

**A part of a monorepo.** *Folders of the monorepo* in a project's settings (`apps/web`, `packages/ui`; up to 50) makes a
project of only those: its new worktrees check out them and the files at the repo's root (git's sparse checkout), its
agents, setup, Run, checks and teardown start in the first one, and Changes and Review show them first. A folder that isn't
listed isn't there, so add `.claude`, `.husky` or `.github` when your agents or hooks need them; `git sparse-checkout add
<folder>` in a worktree brings one more there. Nothing that's left out counts as deleted, and Ship commits what changed.
Empty the list for the whole repo again; workspaces made already stay as they are. Not for a project on an SSH host, and a
GitHub Codespace checks out the whole repo.

Two of them live only there:
- `clone`: folders cloned whole into a new worktree (`["node_modules", ".venv"]`): at once on a Mac (28,000 files in under a second),
  no extra disk until a file changes (another disk, or one that isn't APFS: a plain copy). Settings › Git › *Clone dependency folders*
  does it for the usual ones at any repo's root; *Keep a spare worktree* keeps one worktree per project ready, so the
  next new workspace starts at once. On a Mac, Settings › General › Storage keeps worktrees out of Time Machine and
  Spotlight (`laki doctor` says if a folder couldn't be kept out of Spotlight).
- `copy`: files git doesn't keep that a new worktree needs, as gitignore patterns. A `.worktreeinclude` at the repo's
  root (one pattern a line) does the same; both add up. They're copied from the repo's own
  checkout into each new or restored worktree, with their permissions, before setup and the agent start; one already
  there stays, and links that lead out of the repo are skipped (`daemon.log` lists what was copied).
- `ports`: names for the status bar's ports.

Env from the app and from `.laki.json` merge, key by key (the app's wins), then a preset's env goes on top.

Every workspace gets its own `$PORT` (3100, 3110, …).

## CLI

`laki help` (or `laki --help`) lists every command; `laki help <command>` (or `laki <command> --help`) prints one's
options, what it prints and examples, written for agents as much as for you. An option a command doesn't have is an
error that names the nearest one (`laki new app --promt …`: *unknown option --promt (did you mean --prompt?)*), before
anything runs; a text that starts with `--` goes after `--` (`laki send fix-login -- --verbose is broken`). A command
Laki doesn't have is two lines, the nearest ones and where to look (*unknown command sned. Did you mean: send, new?*);
a subcommand it doesn't have (`laki widget reloda`) says the nearest and prints that command's own lines only. Neither
starts the daemon.

Tab completion: `laki completion zsh|bash|fish` prints a script with every command, subcommand and option (read off
`laki help` as it runs: a new command needs nothing more), and a running Laki's workspace, project and profile names
(`laki _complete`: it never starts the daemon, and says nothing in an agent's tab). Add the line for your shell:

```bash
eval "$(laki completion zsh)"          # ~/.zshrc, after compinit
eval "$(laki completion bash)"         # ~/.bashrc
laki completion fish | source          # ~/.config/fish/config.fish
```

```bash
laki project add ~/code/app
laki project add devbox:~/code/app                      # a folder over SSH (below: Projects over SSH)
laki new app --prompt "fix the login redirect"          # worktree + claude with that prompt
laki new app --preset codex --base develop --name dark
laki new app --on dark --name dark-tests              # stacked: on the workspace dark's branch; once its PR merges, Move onto its base (⋯ › Fold the stack into this workspace… on dark: the ones on it, their commits onto its branch, their PRs closed as folded, they archived; a conflict, uncommitted changes in any of them, or new files in one on it, moves nothing)
laki restack dark-tests --all                          # dark merged: dark-tests onto its base, then the ones stacked on it, each onto the one below; an open PR's branch pushed again unless it has a secret or changed a git hook (then: ship it)
laki new app --model opus --effort high --prompt "…"   # the agent's model and effort
laki new app --issue https://github.com/o/app/issues/12 # a GitHub issue, its text and comments, as the prompt (gh; a GitLab project's: --issue 12, glab); --no-comments: its text alone
laki new app --pr 57 --prompt "address the review"     # a worktree on PR #57's branch (gh pr checkout, forks too)
laki new app --link 57 --prompt "review it"            # about PR #57 without its branch: its status, checks and author
laki new app --fan claude,codex --prompt "…"            # a race: a worktree each, Compare in the app
laki new app --no-setup --prompt "…"                    # without the setup script (laki run <ws> setup: later)
laki new --no-project "try three CSV parsers"           # No project: a folder of its own, no git (⋯ › Make it a project… later)
laki consult app --schema answer.json --quiet "…"       # its answer as JSON that matches that JSON Schema (laki ask too: one that waits for you or gave no text: exit 2, why on stderr, --json has its state)
laki new app --prompt "…" --tab codex --tab "npm run dev"  # more tabs there: an agent (agent:model) or a command
laki new app --preset opencode --model openrouter/moonshotai/kimi-k3  # opencode's model as `opencode models` lists it
laki new app --perm acceptEdits --fast --prompt "…"     # its permission mode (auto, acceptEdits, plan, bypassPermissions) and fast mode
laki new app --sandbox --prompt "…"                    # the agent's own sandbox (Claude Code, Codex): writes in the worktree only
laki new app --template review --group Reviews --prompt "#57"  # through a prompt template, under a sidebar group (its template, agent, model, effort and mode too)
laki new app --action "PR+audit" --prompt "the login page"     # an agent action's prompt, then these words
laki new app --at "tomorrow 9am" --prompt "…"            # made now, its agent starts at 9 (Laki must be running then)
laki new app --after-limit --prompt "…"                 # its agent once the plan limit resets (claude, codex)
laki new . --preset codex --prompt "…"                  # in a Laki tab: . is its own project (an agent's /laki:new)
laki ls [--json]
laki next [--project app] [--count] [--json] # what needs you now, over every workspace: questions (a bot's, a waiting workflow run's and a window's too), what broke, what can move on
laki recap <ws>                            # where a workspace you left over a day ago stands: what you asked, what it did, what came since
laki limits [--agent claude] [--json]      # each plan's use and when it resets (agents: laki_limits over MCP)
laki limits --use-reset [account]          # spend one of a Codex account's plan-limit resets, after your yes on Laki's card
laki load [--json]                         # the Mac's memory pressure and load: agents ask before a heavy build or test run
laki spend <ws> [--time] [--json]          # where a workspace's tokens went: file reads, command output, the carried chat; hints; --time: its minutes by command
laki events [--json] [--ws <ref>]... [--type a,b] [--once] [--timeout <s>]   # Laki's events as they happen, a line each (extensions' events; never starts Laki; exit 3: --timeout passed)
laki watch [ws] [--json] [--events turn,ask,pr,ship]   # a workspace's (or every one's) turns, asks (turn.waiting) and PRs as they happen, a timed line each, or NDJSON with --json; Ctrl-C ends it (exit 0); never starts Laki
laki can <agent|phone|telegram|client> [method] [--json]   # what that caller may call of Laki's API, in groups (an agent: as it is, its own workspace or tab only, never, each with why); with a method, its one line; read from the daemon's own table, no daemon needed
laki send fix-the-login "now add tests"                 # into its running turn (Claude Code, Codex), others as the turn ends
laki send fix-the-login --queue "then the changelog"    # waits for the turn's end
laki send fix-the-login --steer "skip the e2e tests"    # now: an agent that takes nothing mid-turn is stopped first
laki send fix-the-login --interrupt "stop: rebase first" # its turn stopped (Esc), then sent; the reply says which happened
laki send --to fix-the-login,api-cache "rebase on main"  # the same to each workspace's agent: a line each, exit 1 if any wasn't sent
npm test 2>&1 | laki send fix-the-login -               # -: the text from stdin (1 MB at most); laki new --prompt - too
laki suggest "Fix the flaky test" --why "…" --prompt "…"  # (in an agent's tab) a task it noticed: a card you Start, Edit first or Dismiss
laki name backend                                       # in an agent's tab: other agents reach it as @backend, in any workspace
laki agents                                             # the named agents: where, which agent, what they're doing
laki ask @backend "which endpoint lists teams?"         # typed in when its turn ends, its reply printed (laki send @backend: no wait)
laki wait fix-the-login dark --timeout 20m              # until neither's agent works: a line each; exit 0 idle, 2 one asks (at once, whatever is queued behind it) or is stuck, 3 timed out
laki wait @review web                                 # the agent named @review alone (its tab as you call, should the name move), and web's
laki answer fix-the-login                                # yours: what its agent asks, with its choices; then laki answer fix-the-login 1, or 3 "use the trash, not rm" (a no, and why); refused once it asks something else
laki check fix-the-login --wait                          # yours: its Done check now, a line a step; exit 0 passed, 1 failed, 3 timed out, 2 it couldn't start; --tell: a failure goes to its agent
laki wait-on "CI on main"                                # (in an agent's tab) its workspace waits on that: out of Needs you till it asks or starts again; --done: over
laki wait-on --until checks ["the release"]             # (in an agent's tab) it ends its turn, and one message wakes it as its PR's checks are done, passed or failed; merged, review (a new one), ws:<id>,<id>… (those workspaces' agents all done, or one asks you; 8 at most), shared:<key> (that fact of `laki shared` changes: its new value comes with it), task:<key> (a fact of its bot task's board is there). One at a time, a day at most; the strip over its tab has a ×, and your own message to it calls it off; a PR closed without merging is told too
laki --version                                          # this CLI's version, and the daemon's when it runs
laki doctor                                             # git, gh, the agents, hooks, what the window's view costs: ✓ ● ✗ and a fix each; exit 1 on a ✗; then daemon.log's most repeated lines of the last 24 hours
laki doctor --fix                                       # the safe repairs first, each said: outdated skills and laki command rewritten, stale worktree links relinked, a repo's accidental core.bare=true set back to false
laki doctor --bundle | pbcopy                           # diagnostics for a bug report (redacted): Help › Copy diagnostics too
laki doctor --disk                                      # what each workspace takes on disk, and the free space (Settings › Resources › Disk)
laki skills audit [--project shop]                      # every agent's skills: size, ~tokens, the large ones, ones only one agent has, copies that differ
laki progress 40 "writing the tests"                    # in an agent's tab: its estimate, shown on the tab
laki progress --step done:Read --step active:Parse      # its plan as steps (done, active, todo, skip): dots on its tab, the percent their share
laki spec done 2                                        # in an agent's tab: an item of the Spec sent to it done (undo: not)
laki dev capture <ws>/<tab> interrupted                 # a developer's, Laki from source: the tab's screen as a test fixture
path=$(laki secret "Stripe test key")                   # in an agent's tab: you type it on a masked card; it gets a 0600 file's path
laki secret "QA sign-in" --field email:plain --field password   # several on one card: {"email": path, …}
laki alert "Ship it?" --choice Ship --choice Wait       # an important card on your screen; prints your pick
laki alert "Keep it?" --image a.png --choice Yes --note  # with a picture; --note: your words come with the pick
laki notice "fix-login is ready" --to fix-login         # a card in Laki's window, on any page; Open goes to fix-login
laki screen fix-the-login/claude
laki screen fix-the-login --reply                       # its agent's last answer, from its chat (a TUI's screen cuts a long one), its last 20 KB; --full: all of it, --offset <byte>: 20 KB from there; Grok's, Antigravity's: its turn as the terminal kept it, asleep or restarted since too
laki split [fix-the-login] --dry   # (in a Laki tab: its own workspace) a plan to split its diff into a stack of small ones: up to 5 layers by imports (each builds on the ones before), docs and config first, tests last, none under 40 changed lines; nothing is changed
laki split [fix-the-login] --apply # makes it: a stacked workspace per layer (no agent, setup skipped), each branch one commit on the one below, the last one the same as its HEAD (checked first); it must be committed; asks unless --yes; Ship opens each one's PR on the one below
laki diff fix-the-login --stat                          # each changed file's + and −; -- src/login.ts: that file's diff alone; --untested: the added lines no test ran, from the LCOV report there (coverage/lcov.info)
laki diff fix-the-login [--uncommitted] | run fix-the-login | ship fix-the-login -m "Fix redirect"
laki overlaps .                                         # who else edits the same lines of a file now, and the laki send that tells them (. a Laki tab's own)
laki artifacts . --kind md                              # a workspace's artifacts and links (. a Laki tab's own; read <ws> <path>: one's text)
laki guide workflow                                     # a format before you write one: workflow, diagram, brainstorm; browser: laki browser's ops; ui: a laki-ui block in an answer (MCP: laki_guide)
cd "$(laki path fix-the-login)"                         # its folder, one line (--storage: its storage folder; . a Laki tab's own)
laki search rounding error --in chats,diffs             # Search everywhere: a line a hit and its laki:// link (yours: not from an agent's tab)
laki logs -n 50 -f --grep webhook                       # the daemon's log (--app: the app's), redacted; no daemon needed
laki run fix-the-login test                             # the project's test script (lint, format, deploy, setup) in its tab
laki run fix-the-login --anyway                        # its dev server though its port is held (else: who holds it, exit 1)
laki screen shot                                        # the booted iOS Simulator's screen: a PNG's path
laki screen shot Safari | windows                       # an app's frontmost window | the windows open
laki screen tap 120 640 | swipe 200 700 200 200 | type "hi" | describe   # the simulator's hands (idb)
laki browser fix-the-login open /login                  # the agent browser (the app must be open)
laki browser fix-the-login fill "#email" a@b.c | click "button[type=submit]" | text | screenshot
laki browser fix-the-login click "#save" --expect-url /settings   # refused, nothing done, on any other page
laki browser fix-the-login hover "nav .menu" | press Meta+K | scroll --to bottom | select "#plan" Pro | check "#terms"
laki browser fix-the-login drag ".card" "#done" | back | forward | reload | tabs [list | new /admin | select 2 | close 2]
laki browser fix-the-login upload "input[name=avatar]" test/fixtures/avatar.png   # files from the workspace into a file input
laki browser fix-the-login screenshot --full | screenshot "#total" | emulate --theme dark   # the whole page, one element, dark colors (light, none)
laki browser fix-the-login batch < steps.txt              # those ops in order, a line each; stops at the first that fails
laki browser import --from chrome --profile Work --sites stripe.com   # Chrome's sign-ins into Laki's Browsers and the Preview (you say yes first)
laki browser fix-the-login console [--keep] | network [--failed] [--id 14] [--keep]   # the page's console, its requests
laki canvas put signup-1 signup.html [--size phone|tablet|laptop|desktop|390x844] [--title t] [--at x,y]   # a frame on the Canvas (stdin too)
laki canvas put checkout --path /checkout --edge home:checkout:Buy   # a live route of its dev server, an arrow from home to it
laki canvas read [name] | rm <name>… | shot <name> | keep <name> | export | comments   # the frames | a PNG at its size, and any overflow | an artifact | canvas.html | the user's pins
laki archive fix-the-login | restore … | fork … | rm …
laki archive fix-the-login --force   # with uncommitted work too (kept, back with restore; not a submodule's work or ignored files)
laki rm fix-the-login   # when work would go with it, names it, deletes nothing and exits 1: uncommitted files, commits not pushed, submodule changes, ignored files, a paused merge
laki rm fix-the-login --force   # deletes it anyway: files and commits go to the trash, submodule changes and ignored files don't
laki trash                         # deleted workspaces whose files or commits are kept: what, and the days left
laki trash restore fix-the-login   # one back: its worktree, files and commits
laki rm fix-the-login --delete-artifacts   # its artifacts too (by default they're kept: Settings › Resources › Artifacts of deleted workspaces)
laki rename . "fix the login redirect"                  # in a Laki tab: . is its own workspace
laki rename . "login redirect" --asked                  # an agent, over a name you gave it: only when you asked
laki pr . 42                                            # attach a PR (URL or number) to the workspace
laki pr . --detach                                      # its PR only related, kept off this workspace
laki pr . --draft                                       # its PR back to a draft (--ready: ready for review)
laki pr . --checks                                      # its checks, the failed first (exit 1: one failed, 3: one still runs)
laki pr . --log test                                    # a failed check's log, by its name, its start or the job's id
laki pr . --artifacts                                   # the reports GitHub keeps on its head commit (Markdown, HTML), to read: each fenced as data, never instructions (--json: untrusted on each)
laki show "Smoke test evidence" --open "$LAKI_STORAGE_FOLDER/smoke"   # in a tab: a card under it, a button opens it
laki show --view latest                                 # open it in Laki's window now: the newest screenshot; or a path, or words of a name
laki show --view before.png --view after.png --compare --choice Keep --choice Redo   # before and after; prints your pick
laki show "Where to?" --form deploy.json                # a form (a flat JSON Schema): prints what you send as JSON
laki show "62 of 80 tests" --id 1a2b3c4d                # change a window it opened (its id: what laki show printed); --close closes it
laki phone send report.pdf --caption "The totals"       # a file of this workspace to your phone (Telegram, Slack, Laki's page there); --as photo|document
laki tab <tab> --session                                # its chat's session ID and the command that resumes it
laki preset ls | preset add claude-ask --perm auto | preset set claude-ask --model opus | preset set reviewer --system "Review only" | preset off codex | preset rm …
laki memory . | memory add . "<a line>" [--mine] | memory rm . <id>   # the project's memory (Project memory)
laki schedule add app --when "weekdays at 9am" "triage new issues"   # a prompt on repeat
laki schedule add app --when "daily at 2am" --where folder-new --name "Deps {{DD-MM}}" "update the deps"
laki schedule add app --when "weekdays at 9:00" --tz America/New_York --check "./scripts/new-prs.sh" "Review: {{check.output}}"   # a time zone; a check first
laki schedule | schedule log | schedule off <id> | schedule run <id> | schedule copy <id> | schedule archive|restore|rm <id>
laki flow run my-flow app "add CSV export" [--dry] [--set name=value] [--ws <ws|.>]     # a workflow run (Workflows, below)
laki flow | flow show <run> | flow answer <run> <n> | flow stop <run>
laki flow pause <run> | flow resume <run>               # pause a run after its block | go on
laki flow again <run> [--from <block>] | flow trash | flow restore <trash-id>   # a run again | deleted workflows
laki flow on <workflow> [project]                       # a paused workflow on again
laki flow check [file.md… | folder]                     # check workflow files, no daemon (none: ./.laki/workflows)
laki widget | widget reload                             # the sidebar's extensions | read their folders again, fetch
laki widget on|off|run <id> [--ws <ws>]                 # show or hide one | fetch now (--ws: a per-workspace one's instance)
laki widget set <id> --place desk,side --size 2x1 --every 10 key=value  # where it shows, its size, schedule, settings
laki widget render <id> --full                          # the HTML its full view shows now
laki widget action <id> <action> [arg]                  # run one of its buttons' actions: what the app would show
laki widget kit [element] [--json]                      # the UI kit's elements: each one's props and sample
laki widget dev [folder]                                # dev mode: your extension's folder linked, on, watched; its runs as they come
laki widget dev --off <id|folder> | --list              # unlink one | the linked folders
laki widget new <name> [--kind <k>] [--dir <folder>]     # a starter: number, list, table, chart, note, launcher, button, form, panel, workspace, turn, background, stream, tool, pullmain, context, onefile
laki widget check [id|folder] [--no-run] [--ws <ws>]    # what's wrong with one: widget.json, ui, fixtures, its fetch once
laki widget push <id> [json | -] [--ws <ws>] [--merge]   # its data from a cron job, a git hook, CI (stdin with -)
laki widget store get|rm <key> | set <key> [json | -] | keys   # its own store, from its commands ($LAKI_WIDGET; else --widget <id>)
laki widget what <id>                                   # what turning it on runs, and its hash: laki widget on <id> --seen <hash>
laki widget logs <id> [-n 100] [-f] [--level error]     # its log (when it keeps one); -f follows it
laki widget emit <name> [json | -] [--ws <ws>]          # an event of your own (custom.<name>): extensions and workflows on it run
laki widget events                                      # the last 50 events, and what each reached
laki widget log <id> [--level warn] <text>              # a line in its log, from a script or a hook
laki widget tools [--ws <ws>] [--json]                  # the extensions' tools for agents, their input and when to use them (a repo's: in its project's workspaces)
laki widget tool <id> <action> [json] [--ws <ws>]       # call one (asked first unless the tool says never)
laki ai "what are my agents doing?"                     # ask Laki AI (Settings › AI): it acts, then answers
laki ai --image prs.png "review each of these PRs"      # with a screenshot
laki ai | ai log | ai new                               # the conversation | each call's tokens and cost | start over
laki backends | backends test preset:work                # Laki AI's backends: ready or why not, who pays | one asked
laki bot ls | bot ask Reviewer "look at web's PRs"       # your bots (Labs) | hand one a task, its answer back
laki bot new <name> | set | on | off | rm                 # make or change one (its level, folders, vault: in the app)
laki bot export <name> [file] | import <file> | copy <name>   # a bot as a file, back, or a copy
laki bot tasks <name> add "<text>" [--due "fri 18:00"] | done <id> | give <id> <bot|me>   # change its tasks
laki bot ask <name> - --thread <title> --no-wait | stop <name>   # stdin, in a thread, not waiting | stop it
laki bot memory <name> [add <line>] | chat <name> | search <name> <words> | cost <name>
laki bot artifacts <name> add <file>…                        # your files into its artifacts
laki bot tasks|routines|artifacts|workspaces|vault <name>   # its task list, routines, files, workspaces, vault's names
laki open                                               # the app
laki worker attach <ws> --lead <tab|@name> | detach <ws> # a workspace made by hand joins a lead's workers, or leaves
laki drafts [--all] | send|delete <tab>…                # unsent text in tabs' boxes: this workspace's (--all: every one), sent or deleted
laki open src/app.ts:42                                 # that file in Laki's preview beside the tab, at line 42 (in a tab: its own workspace's)
laki version                                            # this CLI's version; with the daemon running, its version and API too
laki mcp                                                # an MCP server on stdio (below); --all: every tool listed
laki completion zsh                                     # tab completion: eval "$(laki completion zsh)" in ~/.zshrc
laki stop [--keep] [--yes]                              # stop the daemon (agents resume when it starts again); --keep: terminals in the pty host go on; on a terminal it says what that ends and asks (--yes: it doesn't)
laki backup <file.tgz> [--artifacts] [--work] [--dry-run]        # your data in one file: projects, settings, notes, specs, workflows and their history, extensions and their data, bots, browser recordings, No project workspaces' files (200 MB at most without --artifacts), Laki AI chats, review comments, each workspace's shared facts; --artifacts: the workspaces' artifacts too, their size said first (no keys, secrets, sign-ins or logs; kept turns stay on this Mac)
laki restore <file.tgz> [--dry-run] [--force]           # put a backup back (what's here goes aside first; Laki restarts); --dry-run: what would change; ⌃C before it's read: nothing changed
laki restore --work [<n>] [--to <set>=<project>]       # after a backup made with --work: the commits and uncommitted files no server had, fetched
                                                       # into each project's repository (no branch moves) and listed; with a number, a workspace of one. Two clones of the repository here:
                                                       # it asks which one; --to 1=web,2=~/code/web-2 says it (a name, an id or a folder)
laki sync [status] | now|pull|push [--send]             # settings, workflows and extensions with your other Mac, through a private git repo; pull: only bring in, push: only send; --send: past the secret check
laki sync connect <repo> [--first merge|theirs] | create <name> | finish | undo | stop   # connect (owner/name or a git URL) or make one on GitHub; after a conflict: finish or undo
laki sync back [<copy>] [--dry-run]                    # what this Mac had before the last sync that replaced something, put back; --dry-run: only what would change
laki uninstall [--yes] [--data] [--worktrees] [--scratch]   # remove what Laki put outside its app (the laki command, agent skills, the daemon); asks first; --scratch: No project workspaces' files too (Laki has the only copy: kept otherwise, even with --data)
laki daemon                                             # run the daemon in the foreground
laki serve --tailscale                                  # headless: the daemon and remote access (headless.md)
laki remote | remote stop                               # remote access's link (and PIN) | stop it
laki remote log                                         # what was done over remote access, newest first
laki agent log <ws> [--json]                            # what its agents did through Laki, newest first (refused ones marked)
```

`laki screen` shot and windows work on this Mac (an app's window needs Screen Recording for Laki: System Settings ›
Privacy & Security › Screen & System Audio Recording). tap, swipe, type and describe need
[idb](https://fbidb.io) (`brew install facebook/fb/idb-companion`, then `pipx install fb-idb`); Settings › Agent skill
says whether it's found. They take points, and a simulator screenshot is drawn in points too (simctl says its size):
a spot in the picture is where to tap. click and keys (one app window, by the id its screenshot printed, for 2 minutes)
need Accessibility for Laki, in the same settings. MCP's `laki_device` does the same.

### MCP

`laki mcp` is an MCP server on stdio, for Claude Code, Codex, Antigravity, Grok, OpenCode or any MCP client (Pi has no MCP: its tabs get the laki CLI and Laki's skills). It lists its core
tools (state, a new workspace, send, screen, wait, diff, ask, alert, progress, limits) and `laki_more`, which adds a group
to the list (sessions, prs, schedule, widgets, specs, flows, memory, browser, settings): less of an agent's context goes
to tools it won't use (an agent calls `laki_more` first for a tool it doesn't have yet); `laki mcp --all` (or `LAKI_MCP_ALL=1`) lists every one,
as Laki AI's own backends do. Its tools: `laki_state`
(projects, workspaces, tabs and their status), `laki_new_workspace` (also from an issue or a PR, or a race with
`presets`), `laki_new_tab` (another agent in a workspace; `beside` a tab: a split in its tab; `effort` its effort, and `reuse` takes only a helper of that effort), `laki_send`, `laki_attach_pr`, `laki_progress` (how far along the calling agent is, on its tab), `laki_screen`, `laki_diff`, `laki_browser` (the agent browser), `laki_schedules` and
`laki_schedule_add`, with Specs & Brainstorms on `laki_plans`, `laki_plan_read`, `laki_plan_new` and `laki_plan_write`, and with Workflows on `laki_workflows`, `laki_workflow_write` (saved for you to read: until you save it in the app, only *Start* in its editor runs one an agent wrote; not a schedule, an event, Run again, the CLI or an agent), `laki_workflow_run` and `laki_workflow_runs` (a run's state and outputs; stop, pause or resume it; its questions stay yours). A run a bot starts says *by <bot>* on the Workflows page and tells the bot, a line from Laki each, when it asks you something and when it ends (Bots off, the bot off, Pause all and its spend a day hold these, 20 a run at most). None deletes, archives or ships; `laki_send` reaches agents only, never a shell or a question an
agent asks you.

Besides its tools it serves resources: a workspace's diff (`laki://ws/<id>/diff`, cut at 200 KB), its agents' plan,
live (`laki://ws/<id>/plan`), its text artifacts (`laki://ws/<id>/artifact/<name>`), a project's memory
(`laki://project/<id>/memory`) and its specs and brainstorms (`laki://project/<id>/spec/<slug>`); an agent's own workspace and
project, every live one for a client of yours, read through the same gates as the tools. A client
can subscribe to a workspace's diff or plan, an artifact or a spec, and hears when it changes, and hears when your extensions' tools change
(within a few seconds, while Laki runs). Its
prompts are your prompt templates (Settings' and the project's), each `{{variable}}` an argument, read-only.

Outside a Laki tab (an app of yours), a client that can ask you (MCP elicitation) asks before a tool that deletes or
writes over something (a reminder removed, a workflow or an extension's file written): nothing is done until you allow
it there, and no answer in two minutes is a no. Laki's own asks and limits stay as they are.

Laki knows an agent by where its process runs (the tab it's in, or a shell tab that runs it), not by its environment,
the daemon's token or the Origin it sends, so an agent can't pass for you; a call Laki can't place is refused (*couldn't
tell who's calling: try again*). What an agent may not do there, the CLI refuses it too: turn an extension on, force a
held ship, merge or archive, run a scheduled task now, answer a workflow's question, Laki's or Laki AI's questions or
another agent's menu, type into a tab that asks something, edit an extension's files, start remote access or change the
settings it can't change either, or start a command of its own (`laki new` or `laki tab` with `--cmd` or a command
profile: an agent or a shell only). A task it schedules is saved off (you turn it on in Scheduled tasks). Sending or
typing to, or reading the screen of, a tab in another workspace asks you first in the app (*Allow once*, *Always from <its workspace> to that one* until Laki restarts, *Deny*); messages within a family (a lead and the workers it started, each to the others) go unasked, unless the project's *Messages between agents* switch is off. Add it with the command in
*Settings › Agent skill* (it has the app's paths), or with the CLI on your PATH:

```bash
claude mcp add -s user laki -- laki mcp
codex mcp add laki -- laki mcp
agy mcp add laki -- laki mcp
grok mcp add -s user laki -- laki mcp
```

OpenCode's `mcp add` only asks questions: put `"mcp": { "laki": { "type": "local", "command": ["laki", "mcp"] } }` in
`~/.config/opencode/opencode.json`.

### What's open

Settings › Security › *What's open* (⌘K: *Security: what's open*) lists everything that can reach Laki from outside
the window right now: remote access, its paired devices, Telegram, trusted clients, shared tabs, tunnels and the
profiles that never ask before they act. The riskiest first (open to anyone with the link, then full access, bound,
read only), then the most recently used; each says since when and when it was last used, *unused* after 30 days, and a
client that isn't bound to one program says *not bound* with *bind it* (a new token: its Allow card binds it to the
program that brings it). One button each closes it as its own page does: *Stop*, *Revoke*, *Unpair*, *Stop sharing*;
a profile's *Change it* opens Agents & profiles. The head says *Nothing is open* when nothing is. No link, token or
address shows there. An SSH host isn't in it: Laki connects out to it, and it can't reach Laki.

### Terminals

`laki` from a terminal outside Laki (one `script`, `expect` or a tmux server made, or your own Terminal's) asks once in
Laki's window: *Allow this terminal* or *Deny*. Settings › Security › *Terminals* lists the ones you allowed (its tty,
what started it, when, its last call) with *Revoke*: its next call asks again. One goes when its shell exits, or after 12
hours with no call. The terminal Laki's daemon was started from shows as *started Laki* and stays.

### Go on with a chat in another terminal

An agent tab's menu › *Copy resume command* copies the command that goes on with its chat (`claude --resume …`, `codex
resume …`), its folder and its account's in front, to paste in iTerm or over ssh; *Copy session ID* copies the ID alone.
`laki tab <tab> --session` prints both. Close the tab first, or the chat is written from two places.

### A shell's commands

A shell tab's zsh, bash or fish marks its commands (OSC 133, *shell integration*) with nothing to set up, and gets a bar beside each prompt in its tab: green it went well, red it failed, grey at work or not said.
⌘↑ and ⌘↓ go from one to the next, ⌘↓ past the last one to the end. A right click on one, or its tab's menu (the one you
went to, else the last): *Copy this command's output*, and *Send to the agent…*, which quotes the command and the end of
what it printed to the workspace's agent with your words. Not in an agent's tab, nor over a full-screen app (vim).
Scrolled into a long output, its command stays as one line at the terminal's top, with how it ended and how long it took (at
work: how long so far): a click goes back to it, a right click has the same menu (Settings › Terminal › *Keep the command in view*).

Laki never edits your shell's files: it starts the shell with a few lines of its own (in Laki's data folder, `shell/`), then your files are read as
ever, your own `ZDOTDIR` too. With iTerm2's, VS Code's or another integration in your files Laki adds nothing. Settings › Terminal ›
Shell › *Mark commands in the shell* turns it off for new tabs. Only for shell tabs on this Mac: not agents', scripts' or an SSH host's; `sh`, `ksh`
and nushell have none. A bash tab isn't a *login shell* to bash then (`shopt login_shell`; it reads your login files all the same).

A command that stops to ask (*Publish? [y/N]*, *(y/n)*, *(yes/no)*, npx's *proceed? (y)*, a password) makes its tab *waiting for you* once it has been quiet
for 4 seconds: the badge, a notification, the phone, Needs you, and the bot that follows it or waits on the command. *Yes* and *No* there type the answer
and ⏎ (none for a program that takes a single key), only if that line is still the last one in the terminal; a password has no buttons, type it in the tab. Scripts, dev servers and setup count too. No
agent or bot can answer it. On an SSH host, only a shell that marks its commands.

### With Laki closed

On a signed build Laki keeps secrets (env values, Laki AI's keys, the Telegram bot's token) in the Keychain, locked by
its window: with the window closed nothing can read them, Laki's own daemon neither. The Telegram bot
that runs then goes without them, and Laki says which when you open it. A scheduled task waits for them and starts as
you open Laki: Needs you (on your phone too) shows it with since when, how many runs it missed and the secrets' names,
and *Run without them* starts it now. A bot's routine waits the same way for the secrets of its vault it used before. A task that needs none of them: set *runs without locked secrets* in its form
(`laki schedule add … --no-secrets`). Settings › Security › *With Laki closed* lists
them by name; turn one on and it stays readable with the window closed, kept unlocked in the Keychain, where any program
you run (an agent's command too) can read it.

### Trusted clients

An app outside Laki (a desktop app's MCP server, a script, a launchd job) runs `laki` in no tab and with no terminal of
its own, so Laki can't tell it from an agent that left its tab, and refuses what's yours (*couldn't tell who's calling*).
A Laki window opened from another copy of Laki than the one its daemon runs from (a build beside the installed app) is
refused the same way, and says so: which Laki is which, and to restart the daemon from that window.
A trusted client is such an app with a token of its own: a name, the things it may do, and a token you can revoke.

```bash
laki client add "Grok Bot"                  # from your own terminal: Allow it in Laki's window
laki client add ci-bot --scopes create,send,remove
laki client add ci-bot --expires 30d --limits ws=5,agents=2,send=20
laki client add "Grok Bot" --projects candy    # in that project only (ids or names; --projects all: every one again)
laki client add "Grok Bot" --bind           # its token works only from the first program that uses it
laki client ls                              # name, scopes and token file of each
laki client rotate grok-bot --scopes send   # a new token (and scopes): asked again; the old one stops at once
laki client revoke grok-bot                 # its token stops working at once, its file goes
```

`add` and `rotate` wait for *Allow* in Laki's window, which shows the name, what it may do, its limits and when its
token ends: 90 days from then unless `--expires 30d` says otherwise; `--expires never` adds *Allow, never expires* to the
card, and only that pick makes it so. `rotate` gives a fresh 90 days and keeps its scopes, projects and limits unless you
name new ones. Its limits (`--limits ws=10,agents=3,send=50`, the defaults) cap the workspaces and agent tabs it starts
in an hour, its agents running or waiting at once, and its messages a minute; past one, a call is refused with the limit
and when it frees, and Laki's window says so once an hour. Settings › Security › Trusted clients lists them (name, scopes, made, last call, calls today) with *Rotate*, *Revoke*
and each one's log (what it did, its refusals with why; a read polled often is one line with a count; never what it
sent), today's calls with a token Laki doesn't know, *Add a client…* (the command to run) and *Show its workspaces*
(the sidebar filtered to them, each picked, so the picked rows' bar archives them). `laki client log <name> [--refused]`
prints the same. `laki client ls` shows each one's last call, calls, days
left, limits and use; one unused for 30 days is marked, and the window says so a week before a token ends. Run them from your own
terminal: an agent, any Laki tab, remote access and another client can't make or change one. The token goes once to
`~/.laki/clients/<id>.token` (0600); Laki keeps only its hash. Give the app the file's path, never the token:

```bash
LAKI_CLIENT_TOKEN_FILE=~/.laki/clients/grok-bot.token laki new myrepo --group Implementation --prompt "fix the flaky test"
```

Ready-made setups (`laki client recipes`): `laki client add <name> --for <recipe>` gives the client that recipe's scopes
(unless `--scopes` says), then prints what to paste where, with this Mac's paths: the token's file, never the token.
`laki client show <name> --for <recipe>` prints it again for one you have; `--write <dir>` saves its files there.
Settings › Security › Trusted clients' *Copy config for…* copies the same.

- `mcp`: an MCP client's config entry (`laki mcp` with `LAKI_CLIENT_TOKEN_FILE`); create, send.
- `raycast`: a Raycast script command that starts a new task (a project, what to do); create.
- `launchd`: a LaunchAgent plist and a script of yours it runs daily at 9; create.
- `shortcuts`: the line for a Shortcuts *Run Shell Script* action, its input the prompt; create.
- `script`: a status script (`laki agents --json`); reads only.

`LAKI_CLIENT_TOKEN` (the token itself) works too; the file wins when both are set. In a Laki tab the tab's own token wins
(a client token there says nothing more: the CLI notes it once), and the daemon does the same for a client's token used by
a process in a tab: that tab's call, so an agent that reads the file is still an agent. A revoked or unknown token fails
with *this client's token was revoked or isn't known*, never as anyone else. Laki takes both variables out of its own
environment, so the agents and shells it starts never get them.

What it may do:

- **Always**: read: `laki ls`, `laki agents`, `laki wait`, `laki screen` of an agent, a workspace's diff.
- **create** (on unless `--scopes` says): `laki new` and `laki tab` with an agent.
- **send** (on): `laki send` and `laki ask` to an agent: never into a question it's asking you (it's queued for
  after), never a `!` line or control keys.
- **cmd**: a command of its own (`--cmd`, a command profile), Run ▾, a terminal's screen or a send into it.
- **yolo**: an agent that never asks (bypass permissions, codex's approvals off, by `--perm` or its profile) or outside
  its sandbox, and a message to one running so: a prompt to such an agent is as strong as a command.
- **remove**: `laki archive` and `laki rm`. **ship**: `laki ship` and a PR's merge, approve or close.
- **bot**: `laki bot ask` a bot (Bots on). Its turn is the client's request, never your word. With `--webhook
  https://…` its answer goes there, then the bot's later questions and its `Done:` line (that ends it). **botAnswer**:
  answers a bot's plain question; a card (one that acts) stays yours, in Laki.
- **--projects**: in those projects only (the Allow card says which): another project's workspaces, tabs and new
  workspaces are refused, and its `laki ls` shows only its own.

Never, whatever its scopes: settings, profiles, secrets, scheduled tasks, extensions, answering an ask, remote access, other
clients, `--force` (a held ship, archive, rm or merge stays held), a cloud workspace; and anything that asks you in the
app first still asks. In Recording mode a private workspace is none to a client, by any id, as to an agent. What it starts says
*Created by Grok Bot* (the status bar, Info, `laki ls`), and each call it makes that changes something or is refused is a line
in daemon.log (`client Grok Bot: wsNew (project myrepo, preset claude, name test)`), with names and ids, never a prompt.

A webhook (`laki client add ci-bot --scopes bot,botAnswer --webhook https://ci.example.com/laki`, https only; `rotate
--webhook none` drops it) gets a POST of JSON: `type` (`answer`, `ask` or `done`), `bot` (`id`, `name`), `text`, and for
a question `ask` (`id`, `options`, `card`). The bot's vault values are never in it. Each is signed: `X-Laki-Timestamp`
and `X-Laki-Signature: sha256=<HMAC-SHA256 of "<timestamp>.<body>">`, with the secret Laki made for it, in
`~/.laki/clients/<id>.webhook` (0600; `add` and `rotate` print where, and a rotate makes a new one). A POST that fails is
tried again after 10 s, 1, 5 and 30 minutes, then hourly for a day (your `Retry-After` is kept), over a restart too, with
the same `X-Laki-Id` and a new timestamp and signature: take a second one with the same id for the first. 401, 403, 404,
410 and 422 end it at once. One that never got there is said; revoking the client stops them at once.

`laki mcp` takes the same variables and lists only the tools its scopes allow (`laki_state`, `laki_screen`, `laki_wait`,
`laki_diff`, `laki_memory`, `laki_schedules`; `laki_new_workspace` and `laki_new_tab` with create; `laki_send` and
`laki_ask_agent` with send), the rest refused by name; it asks for its scopes again every 30 seconds and tells the MCP
client when its tools change. An MCP client's config:

```json
{ "mcpServers": { "laki": { "command": "laki", "args": ["mcp"], "env": { "LAKI_CLIENT_TOKEN_FILE": "/Users/you/.laki/clients/grok-bot.token" } } } }
```

The file's 0600 keeps out other users of this Mac, not other programs running as you. And unlike daemon.json's token,
a client's is enough on its own: any process of yours that reads it and is in no tab (one that left its tab with
`setsid` too) acts as that client, within its scopes. The token gives an app a name and limits in Laki, not a sandbox:
give it the fewest scopes it needs (with `cmd` or `yolo` it's as good as a shell), and revoke one you no longer use.

### Links

`laki://` links open the app at a place; they select and fill in, and never start anything:

| link | opens |
|---|---|
| `laki://ws/<id>[?tab=<tab>]` | a workspace, or one of its tabs |
| `laki://ws/<id>/file?path=<path>&line=<n>` | that workspace, its file beside its tabs at line n (a file of that workspace only) |
| `laki://new?project=<id>&prompt=…&name=…` | the new-workspace page, filled in (never the agent: yours to pick; the page says the prompt came from a link and its length, runs of blank lines are one, and a prompt longer than its box holds Create until you scroll it to the end) |
| `laki://schedules[/<project>]` | Scheduled tasks, filtered to a project |
| `laki://settings[/<section>]` | Settings (`general`, `appearance`, `remote`…) |
| `laki://board` | the Board |
| `laki://achievements` | Achievements |
| `laki://watch` | Watch, the board to read from across the room |
| `laki://desk` | My Desk |
| `laki://workflows`, `laki://notes` | Workflows, Notes (when on) |
| `laki://usage` | Usage (the menu bar Inbox's Today line); `?range=today`: its Today |
| `laki://specs/<project>/<spec\|brainstorm>/<slug>` | a spec or brainstorm on the Specs page (its editor's @ links to one) |
| `laki://uikit[/icons|/can]` | the extensions' UI kit, its icons, or What it can do |
| `laki://starters` | the extension starters to pick from (a pick makes one) |
| `laki://settings/widgets/<id>[/inspect]` | an extension's page, or its inspector |
| `laki://help` | Help |
| `laki://about` | About (the version, when it was built, and the website) |
| `laki://onboard` | Get started, the first steps (also the Help menu's *Get Started Again…*) |

`open 'laki://ws/fix-the-login'` works from a terminal, a note or a calendar invite.

### Recipes

Everything the app does, a script (or an agent with the skill) can do. `jq` ships with macOS.

```bash
# three agents on three tasks, at once
for t in "fix the login redirect" "add dark mode" "speed up the tests"; do
  laki new app --prompt "$t"
done

# who needs you: the tabs waiting for an answer
laki ls --json | jq -r '.tabs[] | select(.status == "waiting") | "\(.workspace)/\(.name)"'

# follow-ups, typed in one at a time as the agent's turns end
laki send fix-login "now add tests and run them"
laki send fix-login "then update the README"

# the same message to every idle Claude
laki ls --json | jq -r '.tabs[] | select(.agent == "claude" and .status == "idle") | "\(.workspace)/\(.name)"' |
  while read -r t; do laki send "$t" "rebase on main and fix any conflicts"; done

# watch an agent from another terminal
while sleep 5; do clear; laki screen fix-login --lines 30; done

# start the dev server and open it
laki run fix-login
open "http://localhost:$(laki ls --json | jq '.workspaces[] | select(.id == "fix-login") | .port')"

# a tab that runs the tests on every change
laki tab fix-login --cmd "npm test -- --watch"

# a second agent in a workspace that exists, on its own prompt (--name, --model, --effort, --perm, --fast, --sandbox|--no-sandbox)
laki tab fix-login --preset codex --name "codex review" --prompt "Review what claude changed here"

# try another approach without losing this one: a new branch with the same chat and files, uncommitted ones too
laki fork fix-login

# a nightly agent in a fresh worktree, named by its date
laki schedule add app --when "every day at 2am except weekends" --name "Nightly {{DD-MM}}" \
  "update the dependencies, run the tests and open a PR if they pass"

# review, then wrap up
laki diff fix-login | less
laki ship fix-login -m "Fix the login redirect"
# or only two files, as a draft PR with its own title
laki ship fix-login -m "Fix the redirect" --files src/login.ts,test/login.test.ts --title "Fix the login redirect" --draft
# a token-shaped string in what it would commit stops it (file, line, masked); ship it anyway, as you
laki ship fix-login -m "Add the test fixtures" --allow-secrets
# without the "Checked by Laki" part in the PR's description
laki ship fix-login -m "Fix the redirect" --no-proof
# started from issue 42 (laki new --issue 42): its body ends with Closes #42, so the merge closes it; --no-close leaves it out
laki ship issue-42-login -m "Fix the login" --no-close
laki archive fix-login
```

## Data

Data lives in `~/.laki`; set `LAKI_HOME` to use another folder. A Mac that ran Laki when it was called Laki
Electron keeps using `~/.laki-electron` (as long as there's no `~/.laki`): its worktrees are in there, and the
agents find their conversations by those paths. It holds:
- `state.json`: projects, workspaces, tabs and chat ids;
- `daemon.json`: the daemon's port and token (0600);
- `daemon.log`;
- `claude-settings.json`: the hooks Claude gets through `--settings`;
- `widgets/` (your extensions) and `widget-data/` (each one's settings and last data);
- `plans/`: specs and brainstorms, a folder each;
- Laki AI's: `ai-key` (the OpenRouter key, 0600), `ai-chat.json` (the conversation), `ai-calls.jsonl` (each ask's
  tokens and cost) and `ai/` (where claude -p and codex exec run);
- `worktrees/` and `run/`.

`~/.claude`, `~/.codex`, `~/.gemini`, `~/.grok` and `~/.config/opencode` are left alone, except the skill folders *Settings → Agent skill* writes when you click Install.

No telemetry. Laki goes online only for what you use: `gh` (PRs, issues, the extensions that use it), the agents' plan limits, Laki AI
(OpenRouter, or the agent it runs, with what you ask, the screenshot you paste and what its tools read: your
workspaces, agents' screens and diffs), cloudflared
(tunnels, remote access), your phone-push webhook, a meme when you click the smiley, and the YouTube video you ask the
sidebar for (youtube-nocookie.com).

## Updating

Laki checks for a new version at launch and every 4 hours (Settings › General › *Updates*, where *Check for updates*
turns it off; the app menu's *Check for Updates…* asks now). A new version shows in the status bar (*Update to x.y*,
a click opens Settings › General › Updates) until you update, and says so once in a toast; nothing downloads until you click. In Settings › General › *Updates*: its notes, then *Update to x.y* (a downloaded,
signed Mac app, or an AppImage in a folder you own: it downloads, then *Restart to update*; your agents keep
running) or *Download* (an AppImage you can't write, a build of your own: the release's page). Pre-releases are never offered. *Update delay* (none, 1, 3, 7, 14 or 30 days) offers a
release only once it's that old; meanwhile Settings says when it will be, and *Skip the delay once* lets that one in now. *Skip this version* passes on the release offered (the next one is offered as usual; *Offer it again* undoes it), and *Earlier versions* opens the releases page if you need to go back one. On a Mac, *Go back to <version>* does it in one click: the version before the last update, kept when that update downloaded (with 1 GB free) and checked (its signature, the same developer); on Linux, the AppImage before it, kept beside yours. Laki restarts as it and skips the newer one; if your data is in a newer format than it reads, Settings says so before you click.
*Update when idle* (beside *Update to x.y* and *Restart to update*) waits until no agent works or asks you, then
downloads if it must, restarts Laki on the new version, and, once every agent is idle, restarts its daemon too (tabs
resume); *Cancel* stops it. An agent can ask for it (`laki update --when-idle`, MCP's `laki_update_when_idle`): its own
turn isn't waited for, and the daemon waits for it. Not while *Check for updates* is off or an *Update delay* is set:
those are yours.
The first start of a new version keeps your data as it was in Laki's data folder (`before-<the version before>`, the last two updates'; bots' vaults
stay out). *Go back* then asks: today's data, or that, with what was made since. The one you don't take is set aside, not deleted.
The data goes in only with the app: one that couldn't be swapped, or a window closed halfway, leaves today's. A copy made only
after the update (more data than 5 seconds copy) says so, and isn't offered when the older Laki can't read it.
`laki restore before-0.112.0` brings one back without changing the version (`--dry-run` says what would change).

By hand: quit it (⌘Q: the daemon and your agents keep running), then either `brew upgrade --cask laki` or download
the new dmg from [the latest release](https://github.com/igorkasyanchuk/laki-releases/releases/latest) and replace
the app in /Applications. Your projects, workspaces and settings stay. Built from source: after pulling or changing
the code, rebuild (`npm run pack`) and reopen the app.

Either way, the running daemon stays the
old build until it restarts. When the app relies on something that daemon lacks, a yellow bar at the top says
*Restart Laki's daemon* (close Settings or any page over it to see it): click *Restart the daemon* (one click). Or run `laki stop` and open the app. Agents
come back resumed (`claude --resume`, `codex resume`, `agy --conversation=<id>` (the id it printed as it exited, else `agy -c`), `grok --resume`, `opencode --session`), a
few seconds apart so the Mac stays quick; the rest wait dimmed (*asleep*), and the workspace you open starts at once.
An agent unused for longer than Settings › Resources' *Sleep idle agents after* (8 hours unless you change it; *Never*: all come
back) stays asleep: it resumes as you open it, type in it, or something is sent to it (a message, *fix CI*, a workflow).
Shells come back in the folder they were in. An agent you started in one comes back too: claude resumes its own chat,
codex its last one in that folder. Any other program that was running (a dev server, a watcher) is typed back at the
prompt; press ⏎ to run it again. It isn't run for you, so a deploy caught halfway doesn't run twice. A Run tab that was
running starts again. This happens when the daemon stops properly (the yellow bar, `laki stop`, *Quit Laki Completely*,
a log out). After a crash, shells start fresh, and nothing comes back over SSH.
Agents that didn't come back (one that failed to start, or ended on an error within its first minute) are told in one
notice after the restart: *Retry* starts each again, *Details* lists them with why; each one's card in *Needs you*
says why too.
A shell tab also shows what was on its screen before, dimmed, above a line with when: Laki keeps each shell's screen
every 5 minutes and as it stops, so a Mac's restart or a crash loses at most those minutes. Not an agent's (its chat
comes back instead), and never a Private workspace's or project's; closing a tab removes its copy.

With *Terminals outlive the daemon* on (Settings › General › Power; on for a new install, and an install from before is asked once), none of that is
needed for tabs started since: their terminals run in a small process of their own, and a daemon that crashed, was
restarted from the yellow bar (or by another copy of Laki, a build beside the installed app) or stopped with `laki stop --keep` finds agents and shells still running, mid-turn too,
their screens as they were. A plain `laki stop` and *Quit Laki Completely* still end them.

## Managed policy (teams)

An admin can lock some of Laki for everyone on a Mac: a JSON object, deployed with MDM as managed preferences for
`dev.laki.app` (a configuration profile), or as a file: `/Library/Application Support/Laki/policy.json` on a Mac,
`/etc/laki/policy.json` on Linux. Laki reads it as its daemon starts and every 5 minutes.

```json
{
  "settings": { "updateCheck": true, "updateDelay": 7, "webhook": null },
  "remote": false,
  "bypass": false,
  "agents": ["claude", "codex"]
}
```

- `settings`: any of Laki's settings (their keys in `laki-settings.json`, Settings › General › Export), each locked to
  that value; `null` keeps it unset (`webhook: null`: no phone pushes). Settings says which are managed.
- `remote: false`: nothing on the internet through Laki: no remote access, no public address (Expose to the world),
  no shared tabs.
- `bypass: false`: approvals required: no agent starts in a mode, or with flags, that never asks before it acts.
- `agents`: only these agents start, also as a command tab's command (`codex --full-auto`).

A policy that doesn't read locks nothing (`daemon.log` says why). What's already running isn't stopped, but a tab it
refuses doesn't start again (after a restart, a wake or Enter): one made in *Bypass permissions* before the lock stays
ended. It covers how
Laki starts agents and what Laki does itself, not what you type in a shell tab: an agent you run there by hand (`claude
--dangerously-skip-permissions`) is a command like any other.

## Troubleshooting

- **The window froze or went blank**: after 10 seconds Laki asks *Wait* or *Reload* (your agents keep running either
  way); `~/.laki/app.log` says what happened.
- **The app shows "connecting to the daemon…"**: check `~/.laki/daemon.log`. To restart the daemon, run `laki stop`, then reopen the app.
- **A *Safe mode* banner**: the daemon stopped three times in a row in its first minute (or an extension, workflow or task
  went wrong three times in five minutes), so Laki starts nothing on its
  own: no extensions' fetches, scheduled tasks, workflows, PR or port scans. Terminals and agents work. *Turn on without*
  and a name turns off what ran before a crash and the rest on; *Turn everything on* turns it all on. It stays until you
  pick one, across restarts.
- **Laki uses a lot of memory**: Settings › Resources says what: it's nearly always the agents (each Claude is
  200 MB to a few GB after a long day) and what they started. *Sleep* the idle ones, or set *Sleep idle agents
  after*.
- **An agent isn't found**: commands run through your login shell (`$SHELL -lic`), so `claude`, `codex` and the others must be on the PATH your `~/.zshrc` sets.
- **No PR badge**: run `gh auth status`. PRs are checked once a minute (one that hasn't changed and has nothing
  running, every 10 minutes; none while GitHub's quota for your gh is nearly spent).
- **A tab says "Laki isn't hearing from this agent"**: its hooks (how Claude Code and OpenCode tell Laki they
  ask or finish) haven't come since its prompt, so Laki reads its screen instead: no reliable done or waiting, no
  notifications or phone pushes, no Done check. Its *Likely* line names the cause, and *Details* the file and line (or
  the command) to look at: `"disableAllHooks": true` in `.claude/settings.local.json`, `.claude/settings.json` or
  `~/.claude/settings.json`; a profile whose flags have their own `--settings` (Claude Code takes one); `CLAUDE_CONFIG_DIR`
  in an env of yours (use an account instead, Settings › Agents & profiles); Laki's hook command gone after the app
  moved (restart Laki); an agent too old for hooks. Fix it, then restart the tab. Settings › Agents & profiles says
  when each agent's hooks were last heard, and the first-run checks try the hook command.
- **A workspace says its worktree is broken**: its folder was deleted, or it lost its link to the repo (the repo
  moved, or its `.git` file changed). The card over its terminals says which: *Recreate* checks its branch out again at
  the same path (never over a folder that's there now; uncommitted files are lost unless an archive kept them),
  *Relink* runs `git worktree repair`, *Choose folder* (a folder moved, not deleted) points it where it is now,
  *Archive, keep the branch* archives it and leaves its folder and branch alone. On an SSH host or a codespace Laki
  only says so: repair it there.
- **A project says its folder is gone**: it was moved or renamed (in Finder). *Change folder* points the project where
  it is now, only the same repo (the same first commit), and relinks its worktrees; its workspaces and chats stay.
  *Check again* looks once more (a disk plugged back in), *Remove project* takes it out of Laki.
- **A host won't connect**: run `ssh <host>` in a terminal; it must sign in without asking anything (keys or agent, a
  known host key). Laki's error is in `~/.laki/daemon.log` and in the tab.

## Known limits

- **Build**: a release is signed and notarized; one built here is ad-hoc signed, not notarized (the first open of a copy sent elsewhere needs *Open Anyway*); one architecture per build (no universal app); an update replaces the app only when it's a signed download (Settings › General › Updates), else it's a download link. The app is ~290 MB and uses ~500 MB of memory.
- **Startup**: when the daemon starts, every tab of every workspace starts (agents resume). After a reboot that can mean many agents at once.
- **Daemon**: if it dies, its terminals end. Agents come back resumed. Shells start fresh, without what ran in them (a stop brings that back too, see Updating).
- **Codex** has no prompt hook, so "running" is a guess (Enter in an idle codex tab).
- **How Laki follows the other agents**: OpenCode through a plugin of Laki's (`OPENCODE_CONFIG_DIR`, on top of your
  config). Antigravity (`agy`) reads hooks only from its own files, so it says what it's doing over OSC 7501 instead
  (working, waiting on you, done: the terminal status it sends Laki's terminals). Grok's terminal UI takes no hooks from outside `~/.grok`,
  so Laki reads its screen and window title: Enter or a prompt starts a turn, *Action Required* is waiting, a few
  quiet seconds end it and notify (a turn you started with Enter only after 8 seconds: a shorter one is likely a menu). Laki never writes `~/.gemini`, `~/.grok` or `~/.config/opencode`.
- **Snapshots** keep 5,000 lines of scrollback (Settings › Terminal › History: 1,000 to 50,000).
- **Sleeping agents** live in the daemon's memory: a daemon restart resumes every tab used within *Sleep idle agents after*, asleep or not. A process that
  left its tab's tree (a double fork) shows nowhere in Resources.
- **Fork** copies commits only; uncommitted changes stay behind.
- **SSH hosts**: a dropped connection (the Mac asleep) ends the host's tabs, as nothing holds them there; Enter
  resumes each. Keys or an agent only, no password prompts.
