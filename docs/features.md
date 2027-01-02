# What Laki does

Every feature, a line or a few each. [The guide](guide.md) says how each one works; [the README](../README.md) is the
short version.

## Workspaces and their agents at work

- **Workspaces**: a worktree, branch and `$PORT` per task, with setup and teardown scripts (a repo's `.laki.json` once you trust it) and your `.env` copied in (one the checkout changed since says so on the workspace, with Update; one changed in both only with a yes);
  worktrees in a folder you pick, for all projects or one, and a branch prefix per project (`feature/`) over the global one. Start one from a prompt, a GitHub issue, a branch you already have or a PR (a fork's: from origin's or upstream's), with the
  agent's model, effort, permission mode (auto, accept edits, plan, bypass), fast mode and sandbox picked under the prompt (a model the installed Claude Code is too old for leaves the menus, with a warning on one you typed). Commits only on your local main (a new worktree would carry them) are counted on New workspace, with *Sync* (to `main-backup`, main to origin's) and *Undo*; the menu's starred models sit at the top under *Favorites*, *Refresh models* asks the agent again, and every agent (Antigravity, Grok, OpenCode, Pi too) lists its own. The same model menu picks every model in Laki: profiles, Laki AI, bots and their fallbacks, groups, workflows and the Done check. Plain folders work too; worktrees made outside Laki come in from a project's ⋯ › *Import worktrees…*. On a Mac, worktrees stay out of Time Machine and Spotlight.
- **A project in a synced folder**: adding one that iCloud Drive, Dropbox, Google Drive or OneDrive syncs asks first (syncing can rename or remove files git needs); `laki doctor` lists them.
- **Status**: running, needs you, done (and how far along, by the agent's own estimate), on every tab and row; notifications with a button per choice an agent asks you to make (for Claude's permission asks, the command or file it wants to touch, and *Allow always* with the rule it grants named whole: a broad one, a wildcard, a folder or a whole tool, amber and in words, never picked by Allow all; an edit's or write's change in red and green on Reader's, Needs you's and the notch's cards; a command's ? (or E) has Laki AI say in a sentence what it will do, whether it can't be undone or reaches outside the workspace, only on your click; a workspace, timer or reminder marked important comes as a card at the bottom right over every app instead, until you answer or close it),
  a Dock and menu bar count (a click on the menu bar icon can open an Inbox: what waits on you with its choices, what's at work, New task…; ↑ ↓ pick a card, 1–9, E, R and ⏎ act on it; *Allow N safe* for the plain permission asks, a *Filter* with four cards or more), floating bubbles over other apps (agents working or waiting, recent ones too, each card with its diff and cost; click one to jump there, say a prompt to one, or right-click to reply to it), or an island in the notch that opens into a card when an agent asks or finishes, pushes to your phone (ntfy, Slack, Telegram; answer from them with Telegram's or ntfy's buttons; in Telegram, /menu's buttons open any workspace, its 💬 Talk here takes typed or spoken tasks, 🤖 Laki AI answers there too, and agents' Markdown reads as bold, code and links), a follow-up queue and
  messages sent later (in 2h, at 3pm; to Laki AI too; shown under the tab they go to, to send now, edit or cancel). *Needs you* at the top of the sidebar answers a waiting agent
  from its card (a finished turn is one line, a click opens its card), the newest finishes first (older ones fold under *Earlier*); what's queued for an agent shows under its terminal, to edit, reorder or send now. Agents resume after
  a restart or a usage limit (one notice lists those that didn't, with *Retry* and *Details*), and a new workspace's agent can start later: at a time, or once your plan limit resets. A project with many
  workspaces folds after its first 10 (any working, waiting on you or open stays), *Show N more* for the rest. *Recent*
  (a button at the sidebar's head) lists every workspace across projects by when it last worked: Running, Today,
  Yesterday, Last 7 days, Last 30 days, Older. *Show › Workers* off keeps an orchestrator's workers out of the sidebar,
  counted on their lead's row. A turn running longer than you set (off by default) tells you once, with *Stop*.
- **Thinking or working**: a tab thinking pulses slower than one running tools, in the bubbles, the menu bar's tip
  (*2 working (1 thinking)*) and the Reader; a turn's card says *Thought for 12 s*. A second agent's new tab in a dirty
  tree opens with a handoff draft (what changed, by file), and each agent hears which files the others changed since its last turn.
- **Looping**: a Claude Code agent failing the same command with the same error (3 times in a row, or 5 in a turn)
  shows *looping ×n* on its row, in Needs you and on the Board, with *Nudge*, *Stop* and *Let it work*, and a phone push
  (Settings › Notifications › *An agent loops*).
- **Where you left off**: a workspace you come back to after a day says what you asked, what it did and what came since.
- **One next step**: first in a workspace's ⋯ menus (⌘G does it) and, if you like, a chip on each row: what it needs
  from you now: answer, fix CI, resolve conflicts, merge, review its changes, ship, archive.
- **The agent's plan, live**: an agent's own to-do list under its tab, ticking off as it goes, and *2/5* on its row; a
  plan it asks you to approve is a card you can edit, your version sent back.
- **Risk Hold** (Settings › Notifications): a finished turn that adds a line with a phrase of yours (`DROP TABLE`, `rm -rf`)
  waits for *Keep* or *Undo turn*; what was queued after it waits too.
- **Done check**: as an agent's turn ends having changed files, the project's lint, test and format scripts you tick run
  in its worktree, then a second agent (Claude Code or Codex) reviews the diff; a failure goes back to the agent (3
  times, then over to you), and you're told *done and checked*.
- **Second opinion**: on demand in the Review tab and on a Reader turn's card, another agent reads the diff read-only
  and lists problems with their file and line; you send the ones you tick to the workspace's agent. Its model and
  effort per project (Settings › the project › Done check; the agent's default unless you pick). The last one is kept,
  greyed once the diff changed, the ones you sent marked.
- **Hook health**: when an agent's hooks don't reach Laki, its tab says so (asks and finishes then come from its screen
  only) with the likely cause, such as `"disableAllHooks": true` in a settings file; Settings › Agents & profiles shows
  each agent's last hook.
- **Tidy on its own**: worktrees nobody touched for 3 to 30 days archived with Undo (off by default), never one with unsaved work or anything running. A deleted worktree with uncommitted files or unpushed commits keeps them 30 days: *Undo* on the delete, *Restore* in Settings › Resources › Deleted workspaces. A deleted workspace's branch goes too once it's merged (`git branch -d`, never one with work of its own or checked out elsewhere), and Settings › Resources › Disk's *Clean up merged…* lists Laki's merged branches left from before, to delete on OK.
- **Archived workspaces in one list**: every project's, with a search (*#412* too), *Merged* and *Expiring soon*, and Restore or
  Delete for one or the ticked ones: *Archived · N* at the foot of the sidebar, or ⌘K.
- **Nothing lost on an archive**: when git can't keep a workspace's uncommitted files, it isn't archived: Laki names why,
  and *Archive anyway* asks once more. An automatic archive or an agent's leaves it alone.
- **No project**: a workspace for something not in a repo yet (`laki new --no-project`), in a folder of its own and the
  sidebar's *No project* group; ⋯ › *Make it a project…* when it grows.
- **On a branch you have**: a new workspace on one of your local branches as it is (*Existing branch*, or
  `laki new --branch`), no new branch made.
- **Back and forward**: ⌘[ and ⌘] go through the pages, workspaces, bots and the Bots page's Board you were on, the last
  25, from a chat's message box too.
- **Flip back**: ⌃Tab goes to the workspace you were in before (Tab again with ⌃ held: further back); ⌘K's *Recent* lists
  the workspaces you last opened from anywhere, and breaks ties in typed results.
- **Part of a monorepo**: a project can be some folders of a repo (`apps/web`, `packages/ui`): its worktrees check out only those and the root files, agents and scripts start in the first, Changes and Review show them first with *Whole repo* a click away.
- **Race**: one prompt to several agents, a worktree each; compare them side by side and keep the best.
- **Message several workspaces**: pick rows in the sidebar (⌘-click, ⇧-click), then *Message them*: one follow-up to
  each one's agent, each with its status and an ✕; the ones that fail stay with why. `laki send --to ws1,ws2 "…"` too.
- **Suggested tasks**: an agent that notices work outside its task (a flaky test, a bug next door) suggests it
  (`laki suggest`) instead of starting it: a card under its tab (and in Needs you's *Suggested*) with the why and the prompt, *Start*, *Edit first* or
  *Dismiss*, and a bulb on its row. Nothing starts without you.
- **Orchestrate**: a workspace an agent started says *Created by @lead* (a click goes to that tab), and the tab that started it has a workers dock: each worker's state, progress and question (answered there), failed ones until cleared, what they spent, and Allow N safe, Archive N done and Stop all, each asking first. A workspace you started by hand joins a lead later (its ⋯ › *Make it a worker of…*, `laki worker attach`) or leaves it (*Detach from its lead*). The orchestrator skill (`/laki:orchestrate` in Claude Code, `/laki-orchestrate` in OpenCode) has one agent split work across several,
  a workspace each, follow them up and bring their reports together. Agents also talk by name: `laki name backend`
  makes one `@backend` for the rest, `laki ask @backend "…"` asks it and prints its reply; `laki consult <ws> "<question>"` asks another agent (claude, codex, grok, agy, opencode, cursor) once, read only, with no tab left (Info's *Consultations* keeps each answer); `--schema f.json` on either gets JSON that matches it (one follow-up naming what was wrong, else exit 1), `--quiet` the JSON alone. A worker started without `--perm` starts in its lead's mode (never one that never asks). A worker that can't go on (its plan limit, a failed turn, its process gone mid-turn, silent or retrying for 10 minutes, a background task 20 minutes past its turn) tells its lead once, in the lead's chat, with the next step; `laki wait` says *stuck* and the workers dock shows why.
- **Glance** (Labs, off until you turn it on): one page of cards your bots and agents keep (`laki_glance`, `laki glance put`): what is new, where long
  work stands, steps for you to tick, which they read back. The same key updates a card; each author sees its own alone.
- **Agents' mail**: a message one agent sends another comes signed and fenced, never as your words, with an id a
  reply names; MCP's `laki_inbox` lists what an agent hasn't read and answers one, `laki_shared` keeps a workspace's
  facts its agents share (Info › *Shared facts*). A lead and the workers it started talk without asking you each time
  (a project's *Messages between agents* switch makes them ask); `laki ask` comes back at once when the one asked
  waits for you and refuses a question that would leave two agents waiting on each other. An agent reports its plan as
  steps (`laki progress --step done:Parse`): dots on its tab, in the Reader and on the Board.
- **Messages an agent hasn't read**: `laki inbox` lists the ones other agents sent it, `laki inbox reply` answers one.
- **Shared facts**: agents of a workspace keep what they all need (a port, a decision) in `laki shared`; workspaces a bot
  started for one task share the task's. Info › Shared facts shows them.
- **Settings sync**: Settings › General › *Sync* keeps settings, profiles, prompt templates, workflows and extensions the
  same on two Macs through a private git repo of yours, only when you ask (*Sync now*, *Only bring in*, *Only send*);
  a conflict waits for you or an agent, a secret-looking value stops it (`laki sync`).
- **JSON and JSONL**: a `.json` file opens as a tree to fold, a `.jsonl` log as a table to sort (its rows' shared keys),
  a filter over either, *Fold all* and *Unfold*, a summary strip, a double click for one record as pretty JSON with *Copy JSON* and *Copy path* (its JSONPath); *Load all* past 512 KB, up to 32 MB.
- **PowerPoint**: a `.pptx` opens as its slides (text, shapes, pictures, tables); click a box, write a note, and the
  agent gets it with the slide and the box's words.
- **Word**: a `.docx` opens as its text (headings, lists, tables), in Files and Artifacts.
- **PDF**: a PDF opens as its pages (in Files and Artifacts, on a Mac); select words or drag a box on a page, write a
  note, and the agent gets all of them in one message with each page and the words quoted.
- **Drafts**: ⌘K › *Drafts* lists the text left unsent in every tab's box, this workspace's or all: edit it in its
  tab, send it (queued behind a running turn) or delete it, one or the ticked ones (`laki drafts`). Under *All*, what's
  left in your bots' and Laki AI's boxes too, to send or delete the same way; *Undo* puts a deleted one back.
- **Pinned links**: pin a link from an agent's answer (the pin beside it), from *Info*, or paste one in the workspace's
  ⋯ (a localhost dashboard, a preview deploy, a design file): it stays first in its Links, one click to open, one to
  unpin, through a restart and an archive.
- **Show a file at a line**: `laki open src/app.ts:42` (an agent's, or yours) shows that file of the workspace in
  the preview beside its tabs, scrolled to the line, the keyboard staying where it was; a `laki://ws/<id>/file?path=…&line=…`
  link pasted in a note, a spec or a chat does the same, for a file of that workspace only.
- **Branch changed**: a card above an agent's prompt when its workspace's branch moved since its first turn ended
  (its agent's `git checkout`, or yours), with *Switch back* and *Keep*.
- **Continue on a fresh branch**: once a workspace's PR is merged or closed, a card above its agents' prompts offers
  the next work on a new branch (`<branch>-followup`) off the newest base instead of the merged one: commits made after
  the PR come along, the old PR stays linked, and the next Ship opens a new PR. Not while an agent works or files are
  uncommitted; *Keep this branch* hides it.
- **Paused rebase or merge**: when git stops in the middle of a rebase, merge, cherry-pick or revert in a workspace
  (an agent's or yours), its row and a card over its agents' prompts say so (*Rebasing feature/x: 2 conflicted files*)
  with one next step: *Resolve* (the agent fixes the conflicts) or *Continue* once none are left; *Abort* is in its ⋯.
  *By hand* opens the conflicts in Laki: each place *Mine*, *Theirs*, *Both* or your own words, or that one to the agent.
- **What else works here**: while you look at one tab, the status bar and an idle Reader say which other tabs of the
  workspace work or wait for you; a click goes there.
- **Overlaps on demand**: `laki overlaps .` (agents: `laki_diff` with `overlaps`) lists who else edits the same lines now.

## Projects, specs and workflows

- **Projects**: a page each (a click on its name): notes, scheduled tasks, memory (yours and what agents learned, 100 each, given to Claude and Codex at every start) and its
  settings. Each has a badge in the sidebar, ⌘K, the rail and pickers: its repo's logo, icon or favicon (the sharpest found at its root, in public/, static/ or assets/, else one folder down: an SVG first), else two letters of its own on its color (a click changes the letters, icon, picture or color; Settings › Layout › *Project badges* turns them off). *New project…* (Welcome, ⌘K) makes a folder with git and a first commit and adds it.
- **Specs & Brainstorms**: write what to build like a Notion page (checklists, images, @ mentions of a workspace, a PR, a spec or a bot, linked; diagrams: flowcharts, sequences, architecture, ER, class, mind maps, roadmaps, a priority matrix, wireframes), from
  your own templates, then start a workspace from it (a diagram's node can point at a workspace, a PR or a checklist step
  and shows its state: *2 of 6 done*); or brainstorm an idea with Laki AI in a chat beside it, which writes
  options, a mind map, diagrams and clickable prototypes, and *Turn into a Spec* takes it on. Either has its chat: ask Laki AI to change the text itself, and undo it. Both in one list, filtered by kind, and *New* ▾ for either.
  Folders outside the repo that any agent can read.
- **Workflows**: with Bots on, a *Bot* block asks one of your bots and takes its answer; a run a bot starts tells it when it asks you or ends, and `laki_workflow_runs` lets it read, stop, pause or resume a run. Blocks Laki runs for a task, drawn on a canvas or written as Markdown (say, a plan you
  approve, the build, tests until they pass, a PR, CI until green). Blocks can call a model on OpenRouter or a webhook,
  ask a decision model yes/no, choice or score questions (a way out per answer, or asking you when it isn't sure),
show you what a run made (a window, a popover in the corner, a macOS notification), and name outputs (`{{steps.sum.title}}`) the next blocks use, or answer with JSON checked against a schema (`{{steps.triage.json.risk}}`), asked for once more when it doesn't match; your own
variables (`{{vars.REPO}}`), a workflow's or global. A schedule can start one, and Laki AI makes or changes one with
you (a change of only its settings, such as its budget or inputs' defaults, keeps it running). Each run keeps its decisions and log: run it again, or again from any block; pause it after the block it's on
and resume later; a run in a workspace you have, its
worktree archived when it's done, each agent block's permission mode, a deleted one in the trash for 30 days,
`base.failed` and `base.fixed` (the default branch's CI going red or green again) as events, `laki flow check` for a repo's hooks (`--fixtures`: saved events against their expected ways, *Save as expected* in Simulate), a dry run's path on the canvas (its cases worked out from the event or a saved fixture), two runs compared side by side, and each workflow's runs at a glance (one failing by itself 5 times pauses;
`laki flow on` turns it on again). Eight templates to start from (fix CI, review a PR, feature to PR, an issue labelled, review requested…); PR events from GitHub (labelled, your review asked, new commits) and `except: @bots`; events from outside too: a GitHub issue labelled, or a webhook (Settings › Tunnels › *Webhooks*, signatures checked), and a try as if
on an event, the last one or a sample (`laki flow run --event`), questions answered from the phone, a run parked at a
breakpoint pushed there with *Continue*, *Step* and *Stop*, and a budget of time and AI money per run (`budget: 60 min,
$5`). *History…* shows what putting a version back would change, its commands, prompts and permissions marked.
- **What a run was for**: a workflow run keeps the pull request or issue it's about: found by *#412* in Runs, listed on the issue's panel.
- **Spec in the tab bar** (Labs, Settings › General › Pages): a page you write for an agent (checklists, tables,
  pictures, diagrams) and send it from the tab bar's Spec button as a message naming its README.md, kept in the
  workspace's storage folder; sent again after a change, it says so. ⌘K: *New spec…*, *Specs: <title>*.
- **Desktops** (Labs, Settings › General › Pages): projects grouped into desktops (Personal, Work), the sidebar's top
  switching them; each lists its own projects (Terminals and Browsers on every one), a new project lands on the one
  you're on, a project's ⋯ *Move to desktop* moves it. Needs you, notifications and ⌘K still see every desktop.
- **What a script prints, and what it complains about**: a workflow's *Outputs from: stdout only* (`out-from: stdout`)
  keeps stderr out of its Outputs; a request it sends again carries the same `idempotency-key`; an agent block as a
  consult (`consult: yes`) is one read-only answer, with no tab.
- **A workflow that asks you**: its question is in Needs you, the notch island and the menu bar's Inbox with its choices as
  buttons, in Telegram and Slack too when no choice ships, sends or deletes; a spoken yes or no answers a plain one.
- **A bot's own tools**: each tool of its MCP servers on *Allow*, *Ask* or *Off*; a server a project has already is linked, not typed again. What it works on and waits for shows over its chat.
- **Shown in Laki**: an agent opens a screenshot, two of them before and after, a video, a page or a report in Laki's window when you ask to see it; a live prototype or a form sends your answer back (`laki show --view`, `laki_show`). It waits as a card while you type.
- **Files to your phone**: an agent sends a screenshot, a PDF or a recording into the workspace's Telegram topic and Slack thread (`laki phone send`); your reply goes to it. A bot too, into a topic and a thread of its own.
- **Bots** (Labs, Settings › General › Pages, with Laki AI on): a bot's pages open in the Specs editor (its Artifacts tab); a bot's page moves to a project as a spec (Move to project…, the task's Spec: 3/7); an agent's helper tabs are reused (laki tab --reuse) and put to sleep past 3 idle, never one you typed in (Info › Agents & helpers); a batch's steps get an agent, model and effort picked by size, plan limits and first-try history, each yours to change before it runs; what a bot may show you on its own (Alerts & popups; laki_show: a file, a report, a form or a choice in Laki); a bot reads and keeps its workspaces' artifacts (laki_artifacts, laki artifacts); a workspace's agent may send files to a bot that takes them (Inbox); Entry point sends your message to the task it belongs to first (a chip, Send elsewhere), and each task it starts gets a thread of its own where its workspaces report, the main chat one line when it's done or asks; a batch of tasks runs as one plan (map steps at once, each into a file of its own, then one reduce with them all; *Run plan* on its card). Named assistants you give tasks to (*Reviewer, look at
  web's open PRs*); each starts workspaces, messages their agents and follows the work, kept to the projects you tick,
  with its own About, Instructions, model or profile, memory and spend a day; a list like the workspaces' (groups,
  pins to the top and the rail). The rail's Bots: a chat each; its questions show in Needs you. The workspaces a bot starts are
  muted for you (it hears them): only what it can't answer, a permission or a plan, reaches you (its Settings: Muted for you). A bot keeps its own
  task list and check-ins, routines (at your Yes), new bots it proposes (at your Yes in the window: its rules, model, projects, folders, routines and first task), artifacts and pages (specs and brainstorms of its own), folders you
  give it (Read, or Read & write), messages other bots, ships, merges a green PR and archives on its own (only the workspaces it started; its Activity tab lists what it did; Never ask me: no questions at all), and at Ask me
  or Full works itself in Laki's sandbox (its work folder; your projects read only). From Telegram or Slack: *Name: task*, `/bots`; `status`, `diff`, `screen` and `quiet` there too. A group's *Room*:
  one chat for its bots, @Name or a bot's topic words pick who answers. Usage
  and its Limits show what each costs (its asks and its workspaces'), its Spend a day counts both, and its vault keeps
  tokens no AI sees, filled in only in requests Laki makes to the sites you list. An HTML page a bot makes is a card in
  its chat, run at a click in a sandboxed frame with no network. Quick prompts (chips over its box), a search of its
  chats, *Remember this* on a message, ⌘K's *Ask a bot…*, quiet hours, notifications per bot, a cheaper model for its
  own turns, Duplicate, Export and Import (a file of its setup, never its permissions or vault), eight starters. Snooze,
  today's spend in its bar, Save as quick prompt, Save chat as Markdown, Add files… to its artifacts, its storage by
  part. `laki bot` (memory, chat, search, cost, quiet hours, snooze). Its Activity's *Open turn* shows what started a
  turn, each tool it called and what came back. With *Its agents' questions* on it answers a choice its own agents ask
  (never a permission; *Change* puts the question back for you). It follows a workspace while it moves: 6 idle wake-ups
  in a row (nothing changed in its diff, PR or tasks) end that, 40 at most, and a *Done:* while its PR's checks fail or
  an agent still works gets one line from Laki instead of ending it.
- **Give to bot…**: a workspace of yours handed to a bot to look after, with a note (`laki bot follow` too): it hears of it
  as of one it started. In its chat `/task`, `/tasks`, `/fresh`, `/snooze`, `/stop`, `/goal` and `/cost` are Laki's own:
  no turn, nothing spent. A batch whose reduce failed runs that step alone again (*Retry reduce*).
- **Notes and memory in the repo**: a project's switch keeps its notes and memory in `.laki/notes.md` and `.laki/memory.md`, shared through git; a worktree's agent reads its own branch's.
- **Questions an agent moved past**: a project's switch keeps a question an agent asked and went on from before you
  answered under Needs you › *Unanswered* (14 days by default); a choice, or *Answer…* with your own words, still goes
  to that agent as a message, queued while it works; ✕ dismisses it.
- **Import chats**: Claude Code and Codex chats you ran in a project from a plain terminal open as tabs that resume them.
- **A project's folder moved**: a project whose folder was moved or renamed says so, with *Change folder* (only the same
  repo; its worktrees relinked, its workspaces and chats kept), *Check again* and *Remove project*; a worktree whose
  own folder moved gets *Choose folder*.

## Asks and what agents may do

- **Your answer, not the terminal's**: an MCP server's question mid-call (a form, or a link to sign in) is a card
  under the tab and in Needs you, with real fields, *Accept*, *Decline*, *Cancel*.
- **The whole command**: a command ask's card (Needs you, the Reader) shows the command as written, every line, and the
  folder it runs in, amber when that's outside the workspace; one too long to show says *cut short*.
- **Deny with a note**: an ask's note button (or N) denies it and tells the agent what to do instead, in one go.
- **A rule for now**: *Until 09:00, don't push* (⌘K › Temporary rule…, or said to the Talk pill) marks the asks it matches
  till then: the card says *Until 09:00 · don't push* with *Deny with note*, *Allow anyway* and *Clear rule*.
- **MCP tool asks**: when an agent asks to use an MCP tool, Needs you, the notification and the notch list its arguments a
  row each (`channel: #eng`), a long one folded till *Show all*, one with characters you wouldn't see marked.
- **MCP tool rules**: a project denies, or always asks about, an MCP tool by one of its arguments (`ask
  linear__create_issue(team:ENG*)`), in Claude Code's tabs. Only you change them.
- **Per-workspace tools**: ⋯ › Workspace › *Tools…* picks the MCP servers and skills a workspace's agents get; workers
  take their lead's. *Share my skills between agents* gives one agent's skills to Claude Code and Pi tabs too, and a list of them to Codex and Grok; the
  skills' audit under it shows each skill's token cost, the agents that see it, its loads (kept 90 days) and when one last loaded it, the ones not loaded in 30 days and what they cost each start, and a name two folders share.
- **Watch the agent browser**: a card with the page after each of an agent's `laki browser` steps (passwords blurred),
  *Take over* and *Give back*, and its last steps to go through with ← →.
- **Risky browser steps ask first**: an agent's `laki browser` click that would pay, send, delete or change an account
  waits for *Allow once*, *Always on this site* or *Deny*, with a log in Settings › Security.
- **Events together, one message**: events that come together for one agent (a review's comments, a failed check, a
  push) reach it as one message listing each, held 3 seconds for the rest; while it works they wait as one queued row,
  *n events: …*, which later ones join.
- **Scheduled tasks spread out**: *Spread tasks due together by up to N min* starts the tasks due at the same minute a
  few minutes apart, in the list's order (*9:00, starts 9:04 (spread)*); an important one keeps its minute. A new
  task's suggested times are on a random minute.
- **A run's spend limit**: *Stop a run once it has spent* $2: a scheduled run's agent, its subagents with it, stops there
  (as *Stop* does: its chat stays), beside its time limit.
- **Needs retry**: over the Scheduled list, each task whose last run failed or was missed, with why, *Retry* and ✕
  (dismiss); a click opens the run's workspace.
- **Check first**: a command or a repo's script before a scheduled task: what it prints is `{{check.output}}` in the
  prompt, and nothing printed (or exit 78) starts no agent. A repo script that changed since asks for your trust again.
- **A scheduled task's own time zone**: *weekdays at 9:00* in New York, with both places' times on its row.
- **A scheduled task waiting for locked secrets** (Laki closed, the Keychain's values not readable): in Needs you with
  the runs it missed and *Run without them*; a task can be set to never wait (*Run without locked secrets*).
- **Who may call what** (`laki can agent`, `phone`, `telegram`, `client`): what that caller may call of Laki's API and
  why not, read from the table the daemon checks.
- **Needs attention**: on top of Settings when something is wrong (an agent signed out, hooks that don't reach Laki, a
  key in plain text, Telegram or Slack stopped), each line with *Fix*.
- **Safe mode**: after the daemon stops three times in a row in its first minute, Laki starts nothing on its own
  (extensions, scheduled tasks, workflows, the PR and port scans) until you pick on its banner: *Turn on without* what
  ran before the crash, or *Turn everything on*. Terminals and agents work meanwhile.
- **MCP tool hints**: each of `laki mcp`'s tools says whether it only reads, deletes or overwrites, or reaches outside
  Laki, so an agent's app can run the read ones without asking.

## Agents and usage

- **Agents & profiles, accounts**: each agent's profiles (model, effort, account, flags, env, a system prompt of its own; *Quick add*: ready-made ones, a few clicks, with Undo; each one a row with badges, its form a click away, Duplicate, Make default, order, Remove with Undo), and more than one Claude
  Code or Codex sign-in: a default for new sessions, each account's plan limits (`laki limits` for agents too), a tab restarted on another account
  with its chat, and *Auto fallback*: accounts in an order, a tab at its plan limit going on on the next one by itself; *Pause* takes one out for a while, keeping its place, and a tab that stays says why (the others at their limit too and when the first frees, paused, or none in the order). A Codex account's plan-limit resets: how many under its limits, *Use reset* (and on a limited tab's Needs you card, `laki limits --use-reset`) spends one only after your yes on Laki's card, and its stopped tabs go on. Each added account's two letters in its own color on its tabs (yours, or picked so no two look alike). A `/goal` (Claude Code, Codex): a band with its state and *Pause*, *Resume*, *Clear*, the tab running until the goal stops and one *Goal reached* then. An MCP server that needs a sign-in: a band with *Sign in* too (Codex's `codex mcp login`, Claude Code's `/mcp`). Signed out mid-turn: a band with *Sign in* (the agent's own login, for that tab's account), and the message goes once you're in, wherever you signed in. Cursor as a ready-made profile (`cursor-agent acp`): its models and effort in the new-workspace menus, its chats resumed after a restart. *Versions*: each agent CLI's version and the newest, *Update* (or several at once) in a terminal tab you can watch, a dot on Settings when one is out. *What agents call*: their calls to Laki over the last 7 days, per method, the failing ones first, with the tools none called. On a Mac, a wrapper sandbox (`sandbox-exec`) for an agent with none of its own on: it writes only in its worktree and can't read your keys. Actions, templates and scheduled prompts take `{{branch}}`, `{{path}}`, `{{pr}}` and more.
- **A limit on subagents**: *Max subagents at once* for Claude Code and Codex, for every session, a profile or one task
  (`--subagents 2`).
- **Go on in any terminal**: *Copy session ID* and *Copy resume command* in an agent tab's menu, or `laki tab <tab> --session`.
- **Turn an agent off**: Settings › Agents & profiles › *On*: an agent you don't use leaves every menu and picker,
  its version isn't looked at, and nothing starts it.
- **Pi** (`pi`, Mario Zechner's pi-coding-agent): its model (`provider/id`) and thinking level, its turns, last answer and context from Laki's own extension (loaded by a flag; `~/.pi` is never written), its cost from its session files, its chat resumed after sleep or a restart, Laki's skills by `--skill`. No permission prompts and no MCP: Pi has neither.
- **Cursor** (`cursor-agent`, Cursor's CLI) in its own terminal: its model (`cursor-agent models` lists them), its permission modes (Auto-review, Plan, Run everything), its turns, last answer and chat id from Laki's own plugin (loaded by `--plugin-dir`; `~/.cursor` is never written), its approval menus answered from Needs you and the phone, its chat resumed after sleep or a restart.
- **Antigravity** (Google's `agy`, Gemini CLI's successor) as the gemini agent: its model, effort and permission modes (`--mode`), its status from what it tells the terminal (OSC 7501), its chat resumed by the id it prints as it exits.
- **Skills loaded**: a click on the status bar's context meter lists the skills a Claude Code or Codex chat loaded, in order; one opens its SKILL.md.
- **What the cache spared**: the context meter's tip says how much of the last answer's input came from the cache (cheap;
  near 0% after a break) and, with costs on, what the chat's subagents cost of the whole.
- **What fills the context**: the context meter's *What fills it* (Claude Code): one bar and a row per part, the system
  prompt and tools, skills, attachments, the conversation and what's free; Claude's own `/context` figures when it ran,
  else an estimate, marked.
- **Claude's own numbers**: Claude Code tabs pass Laki their status line, so the context meter knows the chat's real
  window and the plan limits come from Claude itself; your own status line still shows. Codex's plan limits come from
  Codex's own app server; each window shows its newest reading across an account's tabs. Costs count a chat's
  subagents and spawned threads, 1-hour cache writes, long prompts and fast mode, and a copied answer once; a model with
  no price says so. OpenCode tabs count too, at OpenCode's own price. Numbers older than 20 minutes
  are dimmed and say how old, with *Ask api.anthropic.com* beside them for the current ones.
- **Usage**: tokens and ≈ cost a day by agent and model (7, 30 or 90 days, or any first and last day: `laki usage --from --to`) from every Claude Code, Codex, Grok, OpenCode
  and Antigravity chat on this Mac, Laki's tabs or not, each answer counted once (In Laki, Outside Laki, All; *Set price*
  for a model with none; `npm run usage:check` recounts it), beside each plan's limits (Claude's from Claude Code itself;
  any other provider's from a quota source) and Laki AI's OpenRouter credits and spend (*running low* when low). *Cost per merged PR*: what a merged PR cost and took, by agent, and what the unmerged ones cost. *Models*: by project, agent and model, the Done checks passed on the first try, the retries, the merges and what a merged PR cost. *Where it went*: a workspace's tokens by file read, command output and the carried chat, with hints (`laki spend`); its time by command on a Reader turn's card (`laki spend --time`); *Cache went cold* under a big chat idle past its prompt cache, with Trim and fork or a new session; *Trim and fork* cuts a Claude chat's biggest tool outputs from a copy of it, resumed in a new tab.
- **MCP servers**: one list for every project's agents (Settings › Agents & profiles), a project's own on top; *Import*
  copies what Claude Code, Codex, Antigravity and OpenCode already have, never changing their configs; *Playwright
  browser* adds a browser of the agents' own, signed in once for every workspace. Claude Code,
  Codex and OpenCode get them as they start (Pi has no MCP). A URL server takes a Bearer token or headers of its own, kept in the Keychain. *One process for every agent* on a server: Laki starts it once and every
  agent talks to it, instead of ten agents starting ten copies (a browser, a database connection), on a Mac in macOS's sandbox unless you turn it off; its status, calls and errors on its row, *Logs* and *Restart*, stopped after 30 minutes with no call.

## The Reader and prompts

- **Reader view**: a Claude Code, Codex or Pi tab as its chat (your messages, its answers, its steps folded), with a box to
  write in (`@` names another workspace or project for the agent; a long message of yours folds to 10 lines, *Show more*); a switch per tab, phones open in it. Under a turn that changed files, a card: what it changed, *Review*
  (only that turn's diff) and *Undo*. Words you select in an answer get *Reply*: they go into your message as a quote. *Reply* on a whole message, yours or an answer: the next one goes as an answer to it. Optionally a guess at your next message, greyed out in the box (Tab takes it).
  Tool calls: show all, hide the ones that worked, or the final answer only; a web search's pages and a file search's files listed under the step that found them (a click opens one); `/clear` keeps the earlier chat above a
  *New session* line; a prompt stopped before an answer: *Edit and resend*; Claude Code waiting out a rate limit says so;
  ←/→ between the questions of one ask; a turn quiet for 15 s says *Thinking · 23s · last: Read cart.ts* with *Stop
  (Esc)*; ⏎ or ⌘⏎ sends (Settings › Keys). Any ⌘K command can get its own key there.
  *Continue in Codex* (or Claude Code) hands the chat and its changes to the other agent; *Compacting…* shows while
  Claude Code compacts. An agent asks for a token with `laki secret` (a whole sign-in, email and password, on one card with `--field`): you type it on a masked card (kept for the project or all projects if you
  like, one click next time), it gets a file's path; a token or key you paste into a prompt box is flagged, masked, and *Pass as a secret* puts it in such a file instead; + › *Secret…* (or `/secret`) attaches one you haven't pasted, its value hidden as you type. Asked to, it puts an important question on your screen with `laki alert … --choice …`: a card over every app, your pick goes back to it. `laki notice … --to <session>` is the same card inside Laki's window, on any page, its *Open* going to that session.
  *Side chat*: a quick question about what it's doing, answered beside it (a copy of its chat) while it works; its box
  takes pictures, files, the mic and @ files as every prompt box does (one glass capsule everywhere).
  *Subagents · n* and *Background · n* over its box list what a Claude Code chat still runs (*Show output*, *Stop*), and a Codex chat's subagents (each a row titled by its task, its steps and report folded under it, *Failed* or *Stopped* when it didn't finish),
  and the status bar's *n running* lists the workspace's, finished ones too;
  an MCP tool's app (MCP Apps) shows under its call, and a `laki-ui` block in an answer is drawn with Laki's own
  controls (a table, stats, choices you click to answer), in Laki AI's and a bot's chat too (a chart, a row of numbers), with the pictures, GIFs and short videos it saved
  (thumbnails, a big view with ← →, a video that loads on Play). A file path in an answer (in backticks, a link, or bare: `src/app.ts:42`) that is in the workspace opens there at its line (⌘-click: your editor); a whole HTML page in a code block has *Preview*, drawn right there with no scripts and nothing loaded, and so has a Markdown one, drawn as it reads.
- **Prompt templates**: yours, a project's, and a repo's own in `.laki/prompts/` (Markdown files, reviewed in PRs, trusted
  with its `.laki.json`, tagged *repo*); `/` in a prompt box lists them.
- **Improve my prompt**: ✨ in a prompt box has Laki AI rewrite your draft with what the chat knows; it stays in the box
  for you to read, and Restore or ⌘Z brings yours back.
- **Prompt history**: ↑ in an empty prompt box (or ⌥↑) searches the prompts you've sent, this chat's, bot's or workspace's first, then the project's or all; the same words once, no bare acks; a pick fills the box.
- **One storage convention**: agents keep files in the storage folder the same way (`screenshots/`, `recordings/`,
  `reports/`, `data/`, a task's folder; `scratch/` for in-between files, cleared after 7 days); Laki's own folders are never
  aged or counted.
- **Artifacts in a prompt**: ＋ › *Artifacts…* in a prompt box (New workspace, the quick window, the Reader) lists this
  workspace's artifacts, then other workspaces' and deleted ones', searchable; the ticked ones go by their paths. An
  artifact's right click: *Add to prompt*. A file too big to attach (over 25 MB) goes as its path when the agent is on this Mac.
- **Send or Queue**: the Reader's *Send* reads *Queue*, with a clock, while what you send would wait for the turn to
  end; when the agent reads it mid-turn (Claude Code, Codex), it stays *Send*.
- **Long pastes as files**: a big log or stack trace pasted into a prompt box becomes a chip (*pasted-text.txt · 312
  lines*) the agent gets as a file; a click reads or edits it, ⇧⌘V pastes it as text.
- **Formatted text as Markdown**: a paste from a doc, a web page or an issue keeps its headings, lists, links, tables and
  code in any prompt box; code and terminal copies stay as they are, ⇧⌘V pastes plain text.
- **Claude's thinking**: each thought folded in its place in the Reader, with how long it took; Settings › Agents &
  profiles › *Show thinking* turns it off.
- **Quick replies on selected text**: up to five of your own beside *Reply* in the Reader and a terminal (👍 *Sounds
  good*, 🔧 *Fix this*): a click quotes, ⌥-click sends.
- **A nudge to finish**: an agent that stops with its own to-dos open is told once to finish them or say what each waits
  on; never while it asks you something or is over a spend cap.
- **Hidden characters stripped**: a paste or drop loses invisible characters that can carry instructions (tag
  characters, zero-width spaces, direction marks), and the box says how many; *Keep them* undoes it.
- **Back at a finished chat**: it opens where the agent's new words begin, under a *New* line, not at their end, when they're longer than the view.
- **Reader's box**: text you haven't sent stays, tab by tab, through ⇧⌘T, a restart or an archive; a chip changes a running Claude Code tab's permission mode, mid-turn too; a turn that ended on an API error offers *Continue* (or does it once by itself). *Send and next* (⌥⌘⏎, or Send ▾): sends, then opens the next tab that needs you; in an agent's terminal it presses ⏎ and moves on.
- **PR and issue links in answers**: in Reader, #812, owner/repo#12, *PR 812* and *PRs 812 and 815* in an agent's answer
  link to the project's PRs and issues on GitHub, with the hover card (state, checks, author).
- **Drag a workspace onto a prompt**: its sidebar row dropped on the Reader's box puts in its `@` mention (the box lights
  up); a PR's chip drags its link, an artifact's card its file.
- **Run in background**: *Run in background (⌃B)* in the Reader while Claude Code runs a shell command: the turn ends,
  the command goes on under *Background · n*.
- **Continue after sleep**: a turn left quiet by the Mac's sleep gets one *Continue* offer in the Reader; nothing is sent
  unless you click.
- **Diagrams**: a Mermaid diagram in an answer, a spec or a note zooms (⌘-scroll, a pinch, or its corner's + −), pans
  (a drag) and grows taller by its corner; a double click zooms in, or fits it again, as *Fit* does. A picture opened big
  (Artifacts, the Reader, Laki AI, a terminal link) zooms the same way, a scroll moving it.
- **Diagrams out of a spec**: *Copy Mermaid* and *Copy SVG* take a drawn diagram elsewhere.
- **Math**: LaTeX in answers, PR bodies and file previews typeset: `$$ … $$` as a formula card with *Copy LaTeX*,
  `$ … $` inside a sentence; "$5 and $10" stays text.
- **Markdown files as they read**: the eye on a `.md` file in Changes and the Review tab shows the diff rendered:
  blocks added green, removed red and struck, changed ones with their words marked; a click on one comments on it.
- **Code | Preview**: a Markdown block or a page in an answer, as its code or drawn: the page in a frame with no scripts and
  nothing from the web.

## Notifications

- **Notifications** (Settings › Notifications, after General): Quiet, macOS notifications and their sound (and one of its own for an ask, *Needs you sound*), then a table
  of what tells you where: a row per event (an agent waits, a turn finished, CI failing, a plan limit, a long turn, a
  workspace's cost past your amounts, a timer), a column per place (macOS, a card on screen, the phone, the sound), the edge glow and the Dock's bounce. Phone pushes wait while you're at the Mac (unlocked, used in the last 2 minutes): a finished turn shows here only, an ask reaches the phone if nobody answers it here in 90 s (Settings › Phone pushes). *What a push says*: everything, only which workspace, or nothing but "An agent needs you" (no repo, branch, command or answer leaves the Mac).
- **Three kinds of wait**: *An agent waits for you* is three rows: *Asks permission* (a tool to allow), *Asks a
  question* (a choice, a plan, a secret) and *Waits* (a turn that stopped for you), each with its own macOS switch, phone
  switch and sound.
- **Left unshipped**: work a tidy kept (unpushed commits, unsaved changes) waits folded at the end of Needs you, with
  *Push*, *Ship* or *Delete…*; it's never counted.
- **Remind me…**: a workspace's right click, ⌘K or the talk key (*remind me in 20 minutes*): a notification about it then.
- **Pause once**: Recording mode that turns on as you share the screen skips this one share.
- **Quiet**: no notifications, sounds, cards or phone pushes for 30 minutes, an hour or until 9:00 (the menu bar's
  menu, ⌘K, `laki quiet 1h`, Settings › Notifications); asks still show in Needs you and `laki alert` still comes. As it
  ends, one notification and card sum up what waits, finished and failed.
- **Recording mode**: mark workspaces or projects *Private*; Recording mode (⌘K, the menu bar) hides them everywhere,
  notifications and phone pushes too, while they keep running.
- **Broadcast mode**: keys, tokens, emails, IP addresses and your account name covered wherever Laki draws them (chats,
  the prompt box as you type, file previews, Settings) while you share; the agent and Copy get the real text. ⌘K, the
  menu bar, Settings › Notifications; on with a share.
- **Wait for background work** (Settings › Notifications, off by default): a Claude Code turn that ends while its
  background shells or tasks still run says *Working in the background*; its done (notification, sound, phone push,
  Needs you, the Dock count) comes once they end, or 20 minutes on. A failed turn or a limit tells you at once.
- **A terminal that asks**: a command stopped at *Publish? [y/N]*, *(yes/no)* or a password shows as waiting for you, with a notification and
  *Yes* / *No* in Needs you (none for a password: you type it there). Typed only at your click; a bot sees it, never answers it.

## Terminals, hosts and browsers

- **Terminals a screen reader reads**: with VoiceOver on, a terminal's text and what's new in it are read out (Settings › Terminal › *Screen reader*).
- **Typing that keeps up on slow SSH links**: Settings › Terminal › *Predict typing on SSH tabs* (Auto: past 30 ms of
  echo) shows what you type at once, underlined, until the host's echo draws it.
- **A page's screenshot to an agent**: a saved one's toast has *Attach to <workspace>* (*Attach to…* for another): it goes in the
  prompt of the workspace you were last in, ready for your words.
- **Sign-ins from your browser**: Chrome, Arc, Brave, Edge, Safari or Firefox's cookies, for every site or a few, into
  Laki's Browsers and the Preview (a Browser page's ⋯, Settings › Security, `laki browser import`), so staging and admin
  pages are signed in before an agent tests them; Google's stay put, the agent browser keeps none.
- **Self-signed certificates**: an https dev server or a router at an IP address opens after a card with what's wrong and
  its fingerprint, for that address and certificate until Laki quits; an agent's browser asks you too.
- **The page's console and requests, for agents**: `laki browser console` prints the agent browser's console, every
  level; `laki browser network --failed` its 4xx, 5xx and failed requests, `--id 14` one request's headers and bodies,
  so an agent reads why a form's POST failed. Cookies, Authorization headers and a body's passwords, tokens and keys
  show as *[redacted]*. `laki browser wait` waits for an element, words, an address or the page done loading (15 s at
  most), `mock /api/* --status 500` answers the workspace's own dev server's requests (never another host), and
  `measure` lists what overflows and tap targets under 24 px; `screenshot --full` or one element's; `emulate --theme dark`.
- **SSH tabs that survive a dropped link**: a host project's *Keep tabs running* runs each tab in tmux there and
  attaches again after a Wi-Fi blip or a closed lid.
- **Terminals**: tabs and tmux-style splits, kept alive by a daemon; ⇧⌘T reopens a tab you closed, its chat resumed (the + menu lists the last 10); their dev server's `$PORT` in the status bar; a spinner while a shell runs a command (an agent
  started there shows its own status); an agent you quit keeps its tab, ⏎ resumes it. After a daemon restart or an
  update, shells come back in their folder with what ran there: an agent resumes its chat, a dev server is typed back for ⏎. Shell tabs start your
  login shell or one you pick (Settings › Terminal › *Shell*: fish, bash, nushell…); agents and project scripts keep the login one. Terminals in
  your home folder and a browser (any website, sign-ins kept, Google's too; a screenshot of what's in sight or the whole page, copied or saved) live in the sidebar too, from + at its top. A tab floats
  out in a window of its own, over every app (its right click › *Float in its own window*). Select text in an agent's terminal and *Reply*: it
  goes to the agent, quoted, with your words; hold ⌥ for a new workspace, a new agent tab or Laki AI with it. A GitHub PR
  or issue link shows its card on hover, the last pictures you dropped or pasted as chips at its top right, a picture's path the picture (a file's only, not a web link; a click opens it larger), a Markdown file's
  (the workspace's or its storage folder's) the page it's written to be; a file's path
  (`src/app.ts:42`) opens on ⌘-click in the preview at its line, or your editor. *Keep the Mac awake while agents work* (Settings › General), its screen too if you like, or let it sleep, lock or shut down once everything is done (a minute's countdown first, once). *Check overlaps…* (a worktree's ⋯ › Workspace) finds where two worktrees change the same lines (or a base that changed them since), while both agents can still adjust; Collision radar does it on its own. Run ▾ runs the project's
  test, lint, format and deploy scripts, each in a tab.
  A copy inside vim, tmux or an ssh session (OSC 52) reaches your Mac's clipboard: a tab asks once (Settings › Terminal ›
  *Programs may copy to the clipboard*: ask, all, never; agents only with all).
- **SSH hosts**: a project on another machine (`devbox:~/code/app`): its worktrees, git, gh and agents run there over
  ssh, with nothing to install; its `$PORT` comes back to localhost for the preview.
- **Cloud workspaces**: a GitHub project's workspace in a GitHub Codespace of its own (*In a codespace* on the
  new-workspace page), its machine type picked with what it costs an hour, your `.worktreeinclude` files copied in;
  archive stops it, restore starts it again.
- **Expose to the world**: a dev server's port as a public link (Cloudflare), for anyone or only some emails; it
  comes back if cloudflared drops, and with your own Cloudflare domain keeps an address like `shop.example.com`.
- **Dev servers on a new page**: a new, empty Browsers page lists the dev servers running in your workspaces, by project,
  each with its workspace, port, name and process; a click opens it there.
- **Hidden browser pages**: an optional memory budget unloads the oldest Browsers page you aren't on; it never touches one playing,
  downloading, being inspected, or with typing or form edits. A page that plays sound shows a speaker on its row: a click mutes just it. A site behind a password asks in a card over the page (the Preview too), and a page's `prompt()` in the same kind of card.
- **Lend a Browsers tab to an agent**: *Lend to agent* on a Browsers page hands that tab, signed in as you, to one
  workspace's `laki browser` (its site only, the risky-step check as ever); a row says who uses it, with *Take back*.

## PRs and review

- **Agents' notes on their changes**: an agent leaves a note on lines of its diff (`laki_review_note`: why, a risk, a
  question); the Review tab shows it under the line with *Reply* and *Got it*, folded once those lines changed.
- **Split plan** (`laki split <workspace> --dry`): a big diff as a stack of up to 5 small ones, layers by imports (each
  builds on the ones before), docs and config first, tests last; a plan only, nothing is changed. `--apply` (or Ship's
  *Split into stack…* past 12 files) makes it: a stacked workspace per layer, each one commit on the one below, the last
  the same as the source's HEAD (checked before anything is made).
- **PRs**: CI and reviews in the status bar (*1 failing · 5 running*, a hover for how many passed, failed, run and were skipped; who approved, who asked for changes; the workspace you pick asked at once) and at a glance in the sidebar
  (<img src="icons/pr-open.svg" width="13" alt="GitHub's mark"> its state,
  <img src="icons/approved.svg" width="13" alt="✓"> approved, <img src="icons/approved-you.svg" width="13" alt="✓✓"> by you
  too, 👀 you commented), sent to the agent if you like; a failing check's log a click away; a PR that just sits (a review
  asked for a day ago with no answer, a check running over 2 hours) marked, with *Nudge reviewers* and *Open the slow
  check*; ship (commit, push, PR) in one step; merge
  (squash, merge or rebase), approve, close or turn back into a draft from the app, or merge when green, and revert a merged one with a new PR, each allowed per project; *Re-run* a failed check's GitHub Actions run (or GitLab job), or all of them from the PR menu; a check the base branch doesn't require (coverage, bundle size) failing alone shows amber, *optional failed*, and Fix CI leaves it unless the project's PR settings say *Fix optional checks*; *Update description* once the diff outgrew the one Ship wrote (never over one someone edited, unless you pick it); a fork's CI that GitHub holds for approval shows as
  waiting, with *Approve and run*; archived once merged, if you like. Each shows its author's picture (yours too); ⌘K and the sidebar's filter find a workspace by its PR's
  number, and a right click on the PR in the status bar copies its link or `#number`. GitLab too, through `glab`: a
  merge request's state, its pipeline as checks, Ship, merge, approve, close, draft and issues, its discussion threads
  (read, *Reply…*, *Resolve*) and *Fix failing CI* with its failed jobs' logs (not yet the other PR switches).
- **A PR's artifacts**: Changes › *Artifacts*: the reports GitHub keeps on the PR's head commit (an audit, a test
  summary), Markdown drawn, HTML as source with a sandboxed *Preview*; *Send to agent* drafts "fix what it found" in its
  agent's box, the report fenced as data, nothing sent; agents read them with `laki pr . --artifacts`.
- **Side panel**: the issue (or PR) a workspace was started from, its comments and pictures, with *Comment* as you and *Send to the agent*; a *Canvas* of screens an agent drew (`laki canvas`), real HTML at real sizes side by side, to pan, zoom, use live or keep as an artifact (live pages of the dev server too, arrows between frames, numbered comment pins sent to the agent, *Pick this* for a variant); files (Markdown rendered, Mermaid diagrams too, with an outline of its headings; a changed HTML file as a page; CSV as a table you can edit, an Excel workbook's sheets as tables, a SQLite database's tables, rows, schema and a read-only query), the diff (the branch's or only what isn't committed; against another base branch, picked there; one column or two side by side; *Hide whitespace* (`git diff -w`, kept per project, ⌘K too: a whitespace-only file reads *whitespace only*); generated files (lock files, `linguist-generated` in `.gitattributes`) folded to a row with *Show*, *Show generated* or ⌘K for all; files as a list or a tree by folder; comment on a line; images before and after;
  a Viewed box per file, the same as GitHub's; revert a hunk, picked lines or a whole file, with Undo), the branch's commits (pushed or not, each one's diff), review threads (*Reply…*, *Resolve*, *Fixed in <commit>* and *Unresolve*, as you on GitHub), and a preview of the dev
  server that sends screenshots to the agent, and a design mode: pick an element (⌥⌘P), say what to change, and its
  selector, text, styles, a screenshot and its likely source file go to the agent. Drag a file's row (Changes, Files,
  Artifacts, a turn's files) straight to Finder or any app. Agents can drive a browser of their own on it (`laki browser`: click, fill, hover, keys, scroll, select, check, drag, back, tabs, upload a workspace's files into a file input; `laki browser batch`: a flow's steps in one call). The Simulator (Settings › Simulators turns it on and checks what
  this Mac has, and starts and stops its iPhones, iPads and Android emulators): one live in the panel, a click to tap,
  a drag to swipe, your keyboard to type, a screenshot into the agent's prompt; an Android phone paired over Wi-Fi by a QR code (no cable); a device nobody used for 15 minutes asleep until you look again, the running ones kept within half the memory; a device per workspace, or floated over
  every app; an emulator it starts has no window but Laki's. A *Review* tab puts every changed file's diff in one page, with comments gathered and
  posted as one PR review; its *Walk through* (Laki AI) puts the changes in 3 to 7 steps to read in order, marking
  what to read with care. Diffs come *Filled* or *Quiet* (the code's own colors on a light tint; Settings › Theme & type). One-click layouts put the agent beside the preview, the diff or a shell. Files' *Show ignored files* (the eye, ⌘K) lists what git ignores, dimmed; a folder like `node_modules` lists its files as you open it. In a window of its own too (its head's window button, ⌘K): it follows Laki's workspace, its comments go to that agent, and closing it puts it back.
- **Artifacts**: a folder per workspace, outside the repo, for what its agents make for you (screenshots, reports; in
  folders of their own, which you open and back out of) and links to what they publish (Claude artifacts, sites, gists:
  kept on their own as an agent publishes them; a page an agent made elsewhere on this Mac too, as a `file:///` link): counted in the status bar, a gallery of previews (pages live, links first,
  opened in the browser) a click away, *Larger* for all of them big in a window of their own (pages live, each with its kind, size, lines and age, by day), chips for a kind (Screenshots, Recordings, Reports, Links, Data as a table, From Laki: its Proof, briefs, flows and canvas apart) and a filter by name, each big in a click, copied with a right click (the file itself, a picture as a picture), in Finder or the side panel's Files too, the links in the side panel's Info. Deleting a workspace keeps them (Settings › Resources › *Artifacts of deleted workspaces*: open, start a workspace with one, delete) unless you tick *Also delete its artifacts*. An HTML one has *Comment*: click parts of the page, write a note on each, and *Send to the agent* puts them all in its prompt with where each one is. A picture or a screen recording has it too: a click marks a spot, a drag a box (a video pauses, each note keeps its time, a dot on the seek bar), and each frame goes with the notes, the marks drawn on.
- **Listen to a Walk through**: ▶ *Play* in the Review tab reads each step aloud (its title, why, the files by their
  names' words, what to read with care) and shows its changes as it goes; ⏸, ⏮ ⏭ and ⏹.

- **Changes that read themselves**: a lock file as the packages it changed (majors, install scripts, other sources
  first), a picture before and after (slider, side by side, overlay, the difference), and code that only moved said as moved.
- **What a test ran**: with an LCOV report in the worktree, each added line of a diff says whether a test ran it, a file
  says *14/18 tested*, and a click asks the agent for tests on the rest.
- **Quick check before you ship**: Apple's model on this Mac reads a short brief of the branch and names what to look at
  twice: free, nothing leaves the Mac, Ship never waits for it.
- **A shell's commands**: zsh, bash and fish get a bar beside each command with nothing to set up, red when it failed; ⌘↑ and ⌘↓ go
  between them, and one's output goes to the agent with a right click.
- **Compare sizes**: the Preview's page as a phone, a tablet and a desktop, side by side and live.
- **Blue and orange changes**: diffs and statuses in two colors that don't need telling green from red, in every theme.

## Boards, the phone and remote access

- **Watch**: a calm board for the whole window, to read from across the room: a large tile per workspace whose agent asks, failed, works or just finished, asks first, with the ask's whole text (⌘K, View › Watch).
- **Board, schedules, calendar**: every workspace by where it is, to-dos, or as a star map or a village (*Map*, *Village*: a planet or house per workspace that grows with its change, moves while it works, rings when it needs you, with *Needs you* in the corner to answer), prompts that run at times written in English (a new workspace each run, the same one each run, or one you pick; *Continue* or *Start fresh*; in groups, like workflows: drag, fold, turn several on or off at once; *Archive* and restore, *Duplicate*; or on a GitHub event: CI failing, a PR, an issue, a push; old run workspaces tidied, a failing task retried, then turned off with *Fix*),
  and reminders, once or again and again (*every weekday at 9:30*), on a calendar of all of it; a project's tasks due
  together can go 2, 3 or 5 minutes apart, and one the Mac slept through can catch up on a low battery or skip.
- **Share a tab**: right click › *Share live view*: an agent's chat (or a terminal's text) as a live page anyone
  with the link reads, for some hours or until you stop it, with a QR code, and Copy and Download as Markdown.
- **Remote access**: the whole app from your phone, over your own Wi-Fi with a PIN and no tunnel (*Local network*), through a Cloudflare tunnel for your email only; or with Laki's own
  PIN instead (shown on your Mac, a new one each time; a wrong one, twice unless you pick otherwise, stops it); or for
  anyone with the link, if you type *confirm* (a red warning says what that risks; 24 hours at most); or through Tailscale, for your
  tailnet's devices only (a PIN too if you like), or with Funnel and a PIN for the internet. Its link opens once, in one tab;
  copy the link and the PIN apart, or *Copy all* for both in one message. End to end: what the phone and the Mac say is
  sealed between them, so the tunnel's provider can't read or log it. *Servers* (a first step): another Laki's workspaces
  and asks in your sidebar, read only, through its remote access link.
- **The phone, offline**: what you send (an answer, a message, a new workspace) while the Mac is out of reach waits on the
  phone, kept even if the page closes, and goes once it's back; a talk button sends your words to an agent by its name,
  a new task or Laki AI, shown 2 seconds first; Laki AI's answer stays in the pill, read out if you like.
- **Linux**: an AppImage for x64 and arm64 (Ubuntu, Debian, Fedora) that updates itself in place, checked against the
  release's checksums, with Go back; on Ubuntu 23.10 and later, one AppArmor profile keeps Chromium's sandbox on.
- **Headless**: on a server with no screen, `./Laki.AppImage --headless --tailscale`, and Laki in your browser
  ([headless.md](headless.md)).
- **On a phone**: a bottom bar (Projects, your pages, More), the workspaces as a drawer you swipe in, and Needs you with
  asks first and finished turns as rows a swipe marks seen; *Deck* shows one ask at a time at the bottom, thumb-sized.

## The app around them

- **Sleeping workspaces stop their services**: a project's *Suspend* and *Resume* scripts run as a worktree's agents
  all sleep and as one wakes (`docker compose stop` / `start`).
- **Your words for talking**: a vocabulary for dictation (`term = heard as`), suggestions from your projects and
  prompts, and an optional Laki AI fix of the heard text.
- **Local Whisper**: Settings › Voice › Engine › *On this Mac: Whisper (local)*: your words written down by whisper.cpp or
  mlx_whisper on this Mac, no key and nothing sent; the hold-Fn bar, the talk key and the phone's mic work as with *Cloud*.
- **What talking costs**: each speech-to-text engine and model with its price a minute, the last 30 days' minutes and dollars,
  and a *Live engine* for Live transcription: this Mac (free), Hybrid or Cloud live.
- **Sounds for talking**: a soft chime as Fn or the talk key starts listening and a tick as it sends (Settings › Voice ›
  *Sounds*; never in Quiet).
- **Search everywhere** (⌥⌘F): chats, specs and brainstorms, notes, every live workspace's changes and what agents wrote in Artifacts (deleted workspaces' too) at once, or one kind by
  its pill; a diff hit opens its Review at that file.
- **Uninstall Laki**: Settings › General › Developer or `laki uninstall` removes the `laki` command, the agent skills and the daemon in one go (the worktrees and your data only when ticked), each a row; then the app to the Trash.
- **Resources**: memory and CPU for Laki and each agent, a graph of the last minutes; put an idle agent to sleep (now, or after a while) and it wakes as you
  look; an agent's helper tabs sleep 5 minutes after they finish and fold behind a *+N* chip beside its tab; the video, extensions, the preview or the floating bubbles stop with a click. A notice before the disk fills up
  (a worktree's disk under 5 GB free, or what you set), *Make room…* opening what each workspace takes, biggest first.
- **Short on memory**: agents ask `laki load` before a heavy build or test run. With Settings › Layout › *Memory
  warning* on (off by default), a pill in the status bar names the agents holding the most memory while the Mac's memory
  pressure or its load per core is up, each a click from sleep (*Hide*: till it clears, an hour, today).
- **Outbound proxy** (Settings › General): Laki's own requests (Laki AI, plan limits, prices, phone pushes, Telegram,
  pictures in pages, quota sources, the update check) through `http://[user:password@]host:port`, from the next request on; terminals and agents keep
  their own environment. A proxy that's down makes them fail and say so, never go around it. The app's update check and
  download go through it too, its name and password included.
- **Get started**: the first steps in a window that ticks them as you go, what's left at the sidebar's bottom.
- **Rail**: like Slack's (Projects, Board, Schedule, Terminal, Browser, with what needs you on each) beside a list of
  the one you pick, and up to 5 pins: workspaces in their color, specs and brainstorms. *Hide the rail* (its right
  click, Settings › Layout) gives its room to the page: it slides out as the pointer reaches the window's left edge.
- **Swipe on rows**: two fingers across a workspace's row or a Needs you card: left snoozes it an hour (further left
  archives, with Undo), right marks it seen (Settings › Layout › *Swipe on rows*, on on a Mac).
- **Looks**: icons from Tabler (the default), Lucide or Laki's own, at your line width and size; six Dock icons to pick from; 104 themes, 82 of which change shapes and type too (some after films' and games' screens); glass; your
  accent, corners (every theme's), sidebar lines, rows, spacing and text sizes (compact to cards), Density (Compact, Regular, Roomy), the pointing hand over buttons (or macOS's arrow) and scroll bars
  that show as you scroll, stars (or stardust, dots, a net, a grid, fireflies) behind an empty page and New workspace that stir as the pointer passes, and your own CSS for the rest; the tab bar's buttons in groups you pick and order
  (*Customize toolbar…*), tabs keep a readable width, those past its room behind *+N ▾* (every tab listed with its state, a click to show, × to close; top or bottom); tabs on top, bottom, left or right; each project's own editor for ⌘E (Xcode for the iOS repo).
- **Extensions** (`laki ext`, or `laki widget`: the same thing): live tiles in the sidebar, the top bar, the status bar or on My Desk, laid out as you drag them (your
  PRs counted and grouped, links you open often: any you make from a starter, with Laki AI on the extension's own page, an agent's
  laki-widget skill, or any AI chat: Settings has the prompt; each previewed with made-up data before it runs), or buttons on the rail and at the start of the status bar, or items in its ⋯ menu beside Video, Meme and Timer (an icon, a label,
  a count, a click that runs something), each fed by a command on a schedule (within working hours, if
  you like), with a full view a click away; their buttons answer with toasts and dialogs; a JS one reaches the web only if you allow it.
  Drawn with the UI kit (60 JSON elements: stats, lists, tables, charts, boards, calendars, chats, PRs, logs, diffs, pipelines, switches, forms; Settings › Extensions › *UI kit*, with its typography, colors and 330+ icons); edit an extension's files right in Laki; its data from a fetch, a file, a URL or an agent with your MCP servers (*sum up Slack since yesterday*, every hour); `laki widget new` starts one from a starter, `laki widget dev` reloads yours as you save, `laki widget check` says what's wrong; one can be per workspace (its branch, its server, its PR), answer events (a turn done, a PR's checks failing), run in the background with no look (a notification, a dialog or a card on your screen when it has something; the UI kit's *What it can do* tries each), stream, take `laki widget push`, or give your agents tools (asked first). With Laki AI, its page makes one from a sentence, on sample data beside its settings, with Undo and *Try it live*. The SDK: [extensions.md](extensions.md).
- **An API in an extension with no script**: a URL source takes a method, headers with a secret setting, a body (GraphQL) and the part of the answer to keep.
- **Someone else's extension in a sandbox**: a repo's or an installed one can't read your keys, sign-ins or browsers, and writes only in its own folder.
- **Install an extension**: from GitHub (`owner/repo#tag:folder`), a Git URL or a bundle, off until you've seen what it runs; *Check for update* shows the diff first; *Export bundle…* makes one to share.
- **Drop on the menu bar icon**: text, files or pictures dropped on Laki's mark open the quick bar with them, quoted,
  as paths or as pictures; nothing goes until ⏎.
- **Screenshots to agents**: from the menu bar, drawn on (crop, arrows, text, boxes) with a note, straight to a new
  workspace's prompt; a picture in a prompt box too, by its pencil. Agents take their own of the iOS Simulator or any app's window (`laki screen shot`), and with
  idb tap, swipe and type in the simulator to check what they built.
- **Talk to agents**: a key from any app opens a pill that hears you and sends it to an agent or Laki AI; say yes or
  no to answer an ask. *Conversation* keeps it going hands-free: it sends when you pause, reads the answer out and
  listens again until you say "stop" (on headphones you can talk over it). *What Conversation reads* picks, per kind
  (questions and their options, changes, commands, code and paths, long answers), *Whole*, *Summary* or *Skip*. *Push to talk* (a Mac's): hold Right Option
  to talk, let go to send. "Run deploy check." starts that workflow after 2 s you can stop.
- **A video while you work**: a YouTube link plays at the bottom of the sidebar.
- **Quick asks on this Mac** (Settings › AI, macOS 26): Explain, Read out, Improve prompt, Prompt blame and a bot's
  Dispatch by Apple's own model: free, offline.
- **Backup**: your data in one file (Settings › General, `laki backup`): settings, notes, specs, workflows, extensions and
  their data, bots, browser recordings; *With artifacts* adds what agents kept in the workspaces' folders.
- **Laki AI** (optional): ask in plain words, or paste a screenshot of PR links, and it starts workspaces, reviews
  PRs, sends prompts, tells you what your agents are doing and makes extensions (saved off until you turn them on); with Laki's skill it also
  lists your PRs and others', runs your actions and templates, keeps a project's notes and memory, and asks you with options when unsure (it
  removes something only when you press Yes); it stops an agent's turn or archives a workspace when you ask (archiving at your Yes); a chat button on every page that knows what you're looking at; your messages there (and in bots, specs, the Reader and Side chat) have Copy, Edit, Edit from here, Send again and Delete on hover; timers, reminders and messages for later on request;
  the talk key can go to it from any app, your screen with it when you say so; it moves the window (a session, a page, full screen, a panel),
  opens a workspace in your editor, finds sessions by name or the last few and runs one command in several at one Yes;
  it tells you where a setting is, with a link that opens it; it sees every workspace at a glance (a line each), remembers
  what its tools found on the last turn, reads a project's memory, gets its tools a group at a time and tries a round
  again after a network error;
  on OpenRouter, claude -p / codex exec, Grok, Antigravity or OpenCode (over ACP, on your plan), any of your profiles,
  or your own OpenAI-compatible endpoint (a local server too), every ask's cost logged (shown or hidden). Settings › AI
  › Backends lists each: ready or why not, who pays, Telegram's rule, who uses it, a Test (`laki backends`).
- **Recent actions** (⌘K): the last half hour's *Undo* and the errors you missed, after their message went.
- **Keyboard and CLI**: ⌃⌥⌘L brings Laki forward from any app, ⌘K for everything (a preview of the highlighted item beside the list), ⌘⇧⏎ a tab full screen, ⌘+ / ⌘− one tab's text size, ⌘L send later; `laki` (also an MCP server: its core tools, more a group at a time; a workspace's diff and plan and a project's memory as resources, your templates as prompts) drives it all, agents included, with tab completion (`laki completion zsh|bash|fish`). Menus can be macOS's own (Settings › Layout).
- **Trusted clients**: an app outside Laki (a desktop app's MCP server, a script) drives it with a token of its own (`laki client add "Grok Bot"`, allowed in Laki's window): a name on what it starts, scopes (new workspaces and messages to agents unless you add more), revoked at once. Ready-made setups (`--for mcp`, `raycast`, `launchd`, `shortcuts`, `script`): the narrowest scopes and the config to paste, naming the token's file. With `--scopes bot,botAnswer --webhook https://…` an app asks a bot and hears back there, signed, the vault's values scrubbed.
