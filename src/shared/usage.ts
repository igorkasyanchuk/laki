// the CLI's help; the agent skill (daemon/skill.ts) quotes it too
import { reEsc } from './small.ts'
export const USAGE = `laki: coding agents in parallel git worktrees

  laki help [command]                         this, or one command's details and examples (laki <command> --help too)
  laki version | --version                    this CLI's version; with a daemon running, its version and API too
  laki load [--json]                          the Mac's memory pressure and load: ask before a heavy build or test run
  laki doctor [--json]                        what Laki needs, checked: git, gh, the agents, hooks; a fix for each (exit 1: one failed)
  laki doctor --fix [--json]                  the safe repairs first: outdated skills and laki command rewritten, stale worktree links relinked; each said
  laki doctor --bundle [--out <file>]         diagnostics for a bug report: versions, the doctor, counts, the logs' ends (redacted)
  laki doctor --disk [--json]                 what each workspace takes on disk (worktree, dependencies, kept turns, storage, archives), the free space, and the build output of idle workspaces that could go
  laki open                                   open the app
  laki open <file>[:line]                     show a file of this workspace beside your tab in Laki, at that line
  laki worker attach <ws> --lead <tab> | detach <ws>   hand a workspace to an agent tab as its worker, or let it go
  laki drafts [--all] | send|delete <tab>…    what's typed in tabs' boxes and not sent: list, send (queued behind a turn) or delete (it prints what it was)
  laki sync [status] | now|pull|push [--send] | connect <repo> [--first merge|theirs] | create <name> | finish|undo|stop | back [<copy>] [--dry-run]    settings, workflows and extensions through a private git repo, between your Macs; back: what was here before a sync
  laki ls [--json]                            projects, workspaces, tabs and their status
  laki next [--project <name>] [--count] [--json]   what needs you now: questions (a bot's, a workflow run's, a window's too), what broke, what can move on (--count: how many)
  laki recap <ws>                             where a workspace you left over a day ago stands: what you asked, what it did, what came since
  laki limits [--agent claude] [--json]       how much of each agent's plan is used, and when it resets
  laki limits --use-reset [account]           spend one of a Codex account's plan-limit resets, after your yes on Laki's card
  laki usage [--today | --from <day>] [--to <day>] [--json]   tokens and ≈ API price by agent and model for those days (YYYY-MM-DD; the last 30 unless said; --today: this Mac's day), and by bot
  laki events [--json] [--ws <ref>]... [--type a,b] [--once] [--timeout <s>]   Laki's events as they happen, a line each (never starts Laki)
  laki watch [ws] [--json] [--events turn,ask,pr,ship]   a workspace's (or every one's) turns, asks and PRs as they happen, a line each (--json: NDJSON) until Ctrl-C
  laki can <agent|phone|telegram|client> [method] [--json]   what that caller may call of Laki's API, from the daemon's own table (no daemon needed)
  laki project add <path|host:path> | ls | rm <id>   host:path: a folder over SSH (a ~/.ssh/config name or user@host)
  laki new <project|.> [--base b | --on <workspace>] [--branch b] [--preset claude|codex|gemini|grok|opencode|pi|cursor|shell|none] (gemini: Antigravity CLI, agy; cursor: cursor-agent) [--cmd c] [--prompt text|-] [--name n] [--local]
            [--model opus|sonnet|…] [--effort low|medium|high|xhigh|max (claude), minimal…xhigh (codex), off…xhigh (pi: its thinking)]
                                    opencode's: provider/model as \`opencode models\` lists it (an unknown one is refused); pi's: provider/id
            [--perm <mode>] [--fast]  its permission mode (auto, acceptEdits, plan, bypassPermissions: claude, codex, grok) and fast mode;
                                    from an agent's tab, no --perm: the agent's own mode now (never one that never asks)
            [--subagents <n>]       the most subagents it runs at once (claude, codex), over its profile's and Settings'
            [--sandbox|--no-sandbox]  the agent's own sandbox on or off over its profile's (claude, codex)
            [--cap 5|"2M tokens"]  its spend cap: past it what comes next waits and Laki asks (80%: a notice); only you raise it
            [--template <name>]     the prompt through one of your prompt templates
            [--action <name>]       an agent action of yours (Run ▾) as its prompt, the prompt after it
            [--group <name>]        under that group of the project in the sidebar (its template, agent, where, model, effort and mode too)
            [--issue <url|number> [--no-comments]]  a GitHub or GitLab (glab) issue's title, text and comments as the prompt
            [--branch <name>]       a local branch you have, checked out as it is (its commits and upstream), not a new
                                    one off --base; refused while another worktree has it
            [--pr <url|number>]     a GitHub PR's branch (gh pr checkout, forks too), named pr-<n>-<title>
            [--link <url|number>]   the PR it's about (a review), not checked out: its PR, named after it; in a
                                    tab, a PR the prompt names is only related (its own PR is its PR)
            [--race claude,codex]   a race: the same prompt to each, a worktree each (Compare in the app); --fan too
            [--no-setup]            without the project's setup script (.worktreeinclude's files still copied)
            [--mcp a,b] [--no-mcp c] [--no-skill d]  its MCP servers on or off, skills off (an agent's: its own workspace's choice)
  laki new --no-project "<prompt>"     No project: the agent in a plain folder of its own (<data>/scratch/<name>), no git;
                                    the app's ⋯ › Make it a project… turns it into one
            [--tab <agent[:model]|command>]   another tab there, again and again: an agent or profile (no prompt:
                                    laki send gives it one) or a command in a terminal tab (an agent's: asked in the
                                    app first); started now, so not with --at or --after-limit
            [--at <when>]           the workspace now, its agent later: tomorrow 9am, in 2h, 2026-10-20 14:30
            [--after-limit]         its agent once the plan limit resets (claude, codex)
  laki rm <ws> [--force] [--keep-artifacts | --delete-artifacts] | archive <ws> [--force] | restore <ws> | fork <ws>
  laki trash [ls]                             deleted workspaces whose files or commits Laki kept, and for how long
  laki trash restore <id|name>                bring one back: its worktree, its files, its commits
  laki restack <ws> [--all]                   its parent's PR merged: onto that base (--all: the ones stacked on it too)
  laki rename <ws|.> <name> [--asked]         name a workspace (in a tab, . is its own); one you named: an agent only with --asked
  laki pr <ws|.> <url|number> | --detach      attach a GitHub PR to a workspace | detach its PR (only related, kept off)
  laki pr <ws|.> --draft | --ready            its PR back to a draft (it went ready too early) | ready for review
  laki pr <ws|.> --checks                     its PR's checks, the failed first; exits 1 with one failed, 3 while one runs
  laki pr . --draft-reply <thread> <text> [--state fixed|wont|question] [--commit <sha>]
                                              an agent's: a draft of its reply to a review thread; the user reads and posts it
  laki pr <ws|.> --log <name>                 a failed check's log (its name or its start, or the job's id)
  laki pr <ws|.> --artifacts                  its PR's reports on GitHub (an audit, a test summary): Markdown and HTML
  laki memory [<project>|.]                   a project's memory: the user's, and what agents learned
  laki memory add <project>|. <text> [--mine] remember something lasting about it (an agent's; --mine: yours, not in an agent's tab)
  laki memory rm <project>|. <id>             forget one agents learned
  laki plan [<project>|.] [--bot <name>]      the user's specs and brainstorms (kind, slug, title, folder); --bot: a
                                              bot's own pages, in place of a project (in each command below too)
  laki spec done <n|text> [--ws <ws>] [--spec <id>]   an item of the Spec sent last to this workspace done: its number or the start of its text
  laki spec undo <n|text>                     one not done again
  laki plan read <project>|. <kind> <slug> [file]   one's README.md and files, or one file's text (kind: spec, brainstorm)
  laki plan new <project>|. <kind> "<title>" [text|-]   write a new one for the user (text: its Markdown; -: stdin)
  laki plan write <project>|. <kind> <slug> <file> [text|-]   a file beside one (ideas.md, a prototype); never README.md
  laki plan edit <project>|. <kind> <slug> "<find>" "<replace>"   change the spec itself: text there once, replaced (a step ticked: "- [ ] x" "- [x] x"); - instead: its whole body on stdin
  laki preset [ls]                            the agent profiles (Settings › Agents & profiles), your default marked
  laki preset add|set <name> [--agent claude|codex|…|command] [--args "…"] [--model m] [--effort e] [--perm mode] [--fast] [--subagents n] [--sandbox|--no-sandbox] [--net all|list|off] [--wrap|--no-wrap]
            [--cmd c] [--env KEY=value…] [--account id] [--name new]   a new profile, or change one ('' drops a field)
  laki preset on|off|rm <name>                show it in the pickers or not | delete it
  laki remind <when> <text> [--ws <id>|.] [--important]  a reminder on the calendar (Calendar): in 2h, tomorrow at 9am, every weekday at 9am; --important: a card on screen until closed
  laki alert <text> [--title t] [--choice A]… [--image f] [--progress "60 Uploading"] [--note]  an important card on the user's screen (over every app, until closed); with choices it waits and prints the pick
  laki notice <text> [--title t] [--choice A]… [--to <ws>[/<tab>]|@name]   a card in Laki's window (any page, until closed); Open goes to --to; choices as alert
  laki reminders [rm|done <id>]              the calendar's reminders
  laki tab <ws> [--preset p] [--cmd c] [--prompt text] [--name n] [--model m] [--effort e] [--perm mode] [--fast] [--subagents n] [--sandbox|--no-sandbox] [--reuse]
                                              a new tab; with a prompt, its agent starts on it; an agent's --cmd: asked in the app first
  laki tab <tab id|ws[/tab]|@name> --session   its chat's session ID, and the command that goes on with it in a plain terminal (claude --resume …)
  laki send <ws>[/<tab>]|@name [--queue|--steer|--interrupt] <text>|-
                                              type text into an agent, into its turn where it takes that; after it (--queue, --when-idle), or stopping it; -: stdin's
  laki send <ws>[/<tab>] --at "tomorrow 9:00" <text>|-
                                    kept in Laki till then, over a restart; --later: what waits; --cancel <id>: one back
  laki send --later | --cancel <id>
  laki send <ws>[/<tab>] --when checks|merged|review|ws:<ws>[,<ws>…] <text>
                                              yours: sent once its PR's checks pass, it merges, it gets a review, or those workspaces are done
  laki send --to <ws>,<ws>… [--queue|--steer|--interrupt] <text>|-
                                              the same text to each workspace's agent, a line each
  laki suggest <title> --prompt <task> [--why <why>] [--ws <ws>] | --withdraw <id>
                                              a task you noticed outside yours: a card the user starts, edits or dismisses
  laki name <name>                            in an agent's tab: its @name, for other agents' send and ask
  laki bell <ws|tab> [--off]                  told once when it next finishes, asks, fails or hits a limit
  laki sleep <tab>                            its agent stops, its chat kept; a message wakes it (an agent: its own helpers)
  laki consult <ws> [--preset p] [--model m] [--effort e] [--no-web] [--schema f.json] [--quiet] "<question>"   one answer from another agent there, read only, no tab; --no-web: codex, its web search off for this one
  laki quiet [30m|1h|on|off]                  no notifications, sounds, cards or pushes for a while; on: until off; off: a summary
  laki agents [--json]                        the named agents, wherever they run
  laki ask <@name|ws[/tab]> <question> [--wait min] [--schema f.json] [--quiet]   ask another agent; prints its reply (15 minutes at most)
                                    --schema: its answer as JSON that matches that JSON Schema, one follow-up naming what
                                    was wrong, exit 1 if it still doesn't (laki consult too); --quiet: the JSON alone;
                                    no answer yet (it asks its user, say): exit 2, why on stderr, --json its state
  laki inbox [--all [--before <id>]] | show <id> | reply <id> <text|->    in an agent's tab: other agents' messages to it (the unread,
                                              20 at a time; --all: the newest) | one of them | answer one, sent as its sender's turn ends
  laki history "<words>"                      in an agent's tab: its project's past chats, when the project allows it
  laki glance [list] | put <key> --title <t> [--project <p>] [--check <step>]… [--link <url>]… [--ui <file>] [<markdown|->] | rm <key>
                                              cards on the user's Glance page (Labs): the same key updates one, whole; list
                                              shows the steps they ticked; an agent sees and removes its own
  laki shared [list] | get <key> | set <key> <value|-> [--version n] [--replace] [--if-free] | rm <key> [--version n] [--replace]   [--ws <ws>|--task]
                                              the facts a workspace's agents share (a port, a decision); --version: refused
                                              when the board has moved past it; --task: the board every workspace of your
                                              bot's task shares
  laki wait <ws>[/<tab>]|@<name>… [--timeout 20m] [--json]   until none of their agents works, then a line each: idle (its
                                              last answer) or waiting (what it asks); exit 0 all idle, 2 one waits, 3 timed out
  laki answer <ws|.>[/<tab>] [<n>] ["why"]    yours: what its agent asks and its choices; with a number, that choice picked
                                              (words after a no: why); exit 2: nothing asked, or not that any more
  laki check <ws|.> [--wait] [--tell] [--timeout 20m] [--json]   yours: run its Done check now; its agent isn't told of a failure
                                              but with --tell; --wait: exit 0 passed, 1 failed, 3 timed out, 2 it couldn't start
  laki wait-on "<what>" [--ws ws] | --done    your workspace waits on something (CI, a deploy, a reply): out of the
                                              user's Needs you till you ask or start again; --done: not any more
  laki wait-on --until checks|merged|review|ws:<id>[,<id>…]|shared:<key>|task:<key> ["<what>"]   in an agent's tab: end your turn, and one message wakes you as your
                                              PR's checks are done, it merged, it has a review (an approval, changes asked for, or comments, by someone with write access), or that workspace's agents are done (a day at most)
  laki progress <0-100> [what you're on] [--step done:Title]…  in an agent's tab: how far along its task is, or its plan's steps (done, active, todo, skip), shown on the tab
  laki update <ws|.> [--rebase]               its base, fetched, merged into its branch (or rebased onto it), not pushed; conflicts go to its agent
  laki update <ws|.> --pull                   its PR's branch's newer commits on GitHub, pulled in (someone else pushed there)
  laki branches [--project <p>] [--behind | --conflict | --dirty] [--json]   every session's branch in a line: behind its base
                                              (fetched now), ahead, not committed, conflicting files, its PR, its agents
  laki update --behind | --conflict | <ws> <ws>… [--project <p>] [--yes]   many: what each would get, done with --yes: a clean
                                              one merged, an agent asked only where it conflicts, one at work or not committed skipped
  laki update --when-idle [--off]             update Laki once no agent works or asks: the app, then its daemon
  laki secret <what it is> [--field name[:plain]]…   in an agent's tab: the user types a token on a masked card;
                                              prints only the path of a 0600 file that holds it (gone after 24 hours);
                                              --field: several on one card (a sign-in), a file each, as JSON
  laki show <text> [--open <folder|file|url>…] [--title t]   in a tab: a card under it in Laki, a button per --open
                                              (a folder in Finder, a file in its app, a page in the browser)
  laki phone send <file> [--caption <words>] [--as photo|document]   a file of this workspace to the user's phone (Telegram, Slack, Laki's page there): a screenshot, a PDF, a recording
  laki show [text] --view <file|name>… [--compare] [--choice A]… [--form f.json]   open files in Laki's window now; choices or a form: prints the answer
  laki show --id <id> [text] [--view <file>]… | --id <id> --close   change the window it opened, in place; or close it
  laki screen <ws>[/<tab>] [--lines n]        the bottom of a tab's screen
  laki screen <ws>[/<tab>] --reply [--full | --offset <byte>]   its agent's last answer, from its chat (a long one a TUI's
                                              screen cuts): its last 20 KB, --full all of it, --offset 20 KB from there;
                                              no chat (Grok's, Antigravity's): its turn as the terminal kept it, or as its
                                              last turn ended when it slept since; else the screen (--json: source)
  laki screen shot [app] | windows            a screenshot of the iOS Simulator, or of an app's window (its PNG's path)
  laki screen tap <x> <y> | swipe <x1> <y1> <x2> <y2> | type <text> | describe
  laki screen click <x> <y> --app <name> --window <id>        a click in an app window just shot (its id: shot's)
  laki screen keys <text> --app <name> --window <id> [--key <name>]   text, or one key, into it
                                              the simulator's hands, in points (needs idb); describe: its elements
  laki dev capture <ws>/<tab> <state>         a developer's: the tab's screen into test/fixtures/screens (Laki from source only)
  laki split [<ws>] --dry                                   a plan to split its diff into a stack of small ones: layers by imports, docs and config first, tests last (a plan only: nothing is changed)
  laki split [<ws>] --apply [--yes]                         make the plan: a stacked workspace per layer, each one commit on the one below, the last the same as its HEAD (committed first; asks unless --yes)
  laki artifacts [<ws>|.] [--kind <ext>]       a workspace's artifacts (its storage folder) and links; read <ws>|. <path>: one's text
  laki guide <topic>                           a format, before you write one: workflow, diagram, brainstorm; browser: laki browser's ops; ui: a laki-ui block
  laki diff <ws|.> [--stat] [--untested] [--uncommitted] [-- <file>] | run <ws> [test|lint|format|deploy|setup] [--anyway] | ship <ws> -m <message> [--title <t>] [--body <b>] [--draft] [--base <branch>] [--reviewer a,org/team] [--files a,b] [--force] [--allow-secrets] [--allow-hooks|--no-hooks] [--proof|--no-proof] [--no-close] [--walk] | ship <ws> --update-body [--body <b>] [--replace]
                                              diff: against its base (--uncommitted: only what isn't committed); --stat: each file's + and −; -- <file>: that one's;
                                              --untested: the added lines no test ran, by the LCOV report there (coverage/lcov.info);
                                              run: the run script (a dev server), or that script in a tab of its own
  laki overlaps [<ws>|.] [--json]              who else edits the same lines of a file now (another worktree of the project, or its base since), and how to tell them
  laki path <ws|.> [--storage] [--json]       the workspace's folder (--storage: its storage folder), one line: cd "$(laki path fix-login)"
  laki search <words> [--in chats,notes,specs,diffs,artifacts] [--json]   Search everywhere: a line a hit (where, when or file:line, its words) and its laki:// link
  laki logs [-n 100] [-f] [--app] [--grep <word>]   the end of the daemon's log (--app: the app's), redacted; -f follows it (no daemon needed; yours only)
  laki browser [<ws>] open [url|/path] | screenshot [<css>] [--full] | click <css> | fill <css> <text> | text [--expect-url <url|/path>]
  laki browser [<ws>] hover <css> | press <key> | scroll [<css>] [--by <px>] [--to top|bottom] | select <css> <option> | check <css> [--off] | drag <css> <css>
  laki browser [<ws>] snapshot                its interactive elements, a line each: [e13] role "name" state
  laki browser [<ws>] click --ref e13 | fill --ref e13 <text> | drag --ref e13 e14 …   an element by its snapshot ref
  laki browser [<ws>] wait [<css>] [--text t] [--url u] [--for s] (all at once; ran out: exit 1) | mock </path> [--status n] [--body b] | mock --clear | measure
  laki browser [<ws>] upload <css> <file>…    files from the workspace (or its artifacts) on an <input type=file>
  laki browser [<ws>] back | forward | reload | tabs [list | new <url> | select <n> | close <n>] | viewport desktop|laptop|tablet|phone|<w>x<h> | emulate --theme dark|light|none  [--leave]
  laki browser [<ws>] console [--keep] | network [--failed] [--id <n>] [--keep]
                                              the page's console (every level) and requests; --id: one whole
  laki browser [<ws>] batch < steps           those ops in order, a line each from stdin (or a flow's JSON: Record in Take over); the first that fails stops it
                                              a hidden browser on the workspace's localhost (the app must be open);
                                              screenshot prints a PNG's path; in a tab, <ws> is its own;
                                              --expect-url: refused, nothing done, unless it's on that page
  laki browser import --from chrome|arc|brave|edge|safari|firefox [--profile <name>] [--sites a.com,b.com] [--to browser|preview|both]
                                              another browser's sign-ins (its cookies) into Laki's Browsers and
                                              the Preview; Laki's window asks you first, Google's stay
  laki canvas [<ws>] put <name> [file] [--size phone|tablet|laptop|desktop|<w>x<h>] [--title t] [--at x,y]
  laki canvas [<ws>] put <name> --path /route [--edge from:to[:label]]…   a live route of its dev server; arrows between frames
  laki canvas [<ws>] read [name] | rm <name>… | shot <name> | keep <name> | export | comments
                                              HTML frames at real sizes, side by side (the side panel's Canvas tab):
                                              put: a page (a file, or stdin) as a frame, new or replaced; read: the
                                              frames, or one's HTML; shot: its PNG at its size, and any overflow;
                                              keep: as an artifact; export: all of them as one page (canvas.html), arrows and comments too
  laki schedule [ls] | log                    scheduled tasks and their next runs | the last runs
  laki schedule add <project> --when "weekdays at 9am" | --at "*/20 9-17 * * 1-5" | --on ci.failed|pr.opened|pr.review|issue.opened|push [--branch b] [--label l] [--by others|me|any] | --on comment [--word fix] [--login a,b] [--reply] | --on webhook --hook <name> [--hook-event e] | --on away|back [--away 15m] [--wait 2m] | any --on: [--soon wait|hold] | --after <task> [--any] [--tz Europe/London] [--preset p] [--model m] [--effort e] [--where new|same|folder|folder-new|parent|<ws>] [--fresh] [--base <branch>] [--no-setup] [--name n] [--only-if commits|prs:failing|prs:review|prs:any|issues[:label]|limit:5h|week:<% left>|cmd:"…"] [--check "<cmd>"] [--notify never|needs|always] [--missed skip|catchup] [--catch-until 10:00] [--keep-runs 5] [--keep-empty] [--no-secrets] [--report-to me|ai|maker|<tab>] <prompt>
                                              a prompt for an agent at those times; {{DD-MM-YY}} in the name or
                                              prompt is the run's date; --only-if: run only when there's something
                                              to do (a skip is logged); {{check}}: what it found;
                                              --tz: those times in that zone, not the Mac's; --check: a script
                                              first, what it prints is {{check.output}} (nothing: no agent);
                                              --on away: as you step away (locked, asleep or idle) for --away
                                              (10m); --on back: as you're back from that long away, --wait (0-5m)
                                              later; {{away.minutes}}, {{away.since}}, {{away.reason}};
                                              --report-to: each run's end as a message to an agent's tab (its
                                              name), ai (Laki AI) or maker (the agent that made it, the default for
                                              an agent's task; me for yours), bot:<name> (a line in its chat);
                                              'Nothing to report' stays quiet
  laki schedule add --bot <name> "<when>" "<task>" [--project p]  a bot (Bots) asked in its chat at those times;
                                              it picks its workspaces; the run ends with its answer
  laki schedule add --bot <name> --on pr.opened|… [--label l] [--project p] "<task>"  or on an event, in one of
                                              its projects: 20 a day at most, what came with it fenced as data
  laki schedule on|off|run|copy|archive|restore|rm <id> [--force]  turn one on or off, run it now, duplicate it (off, … (copy)), archive or restore it, delete it
  laki schedule release <run>                 start a run held for your click (a fork's PR, on an event)
  laki schedule fail "<why>"                   from a scheduled run's own tab: it couldn't do its task; the run ends failed, with why
  laki schedule skip <id> [--undo]            skip only its next run (never caught up); --undo: it runs after all
  laki flow [ls]                             workflows and their runs
  laki flow run <workflow> [project] <task> [--ws <ws|.>] [--dry] [--set name=value…] [--budget "30 min, $2"]  start a run (--ws: in a workspace you have, no new worktree; --dry: a PR, approve, merge said, not done; --set: its inputs; --budget: its working time and AI cost, past either it asks)
  laki flow run <workflow> [project] --event [<name>] [--event-json <file|->] [--ws <ws|.>] [--dry]  as if on an event (its on: unless named; the last one heard, else a sample in --ws; --dry: its variables and only when: tests first)
  laki flow run <workflow> [project] [task] --simulate [--from <run>] [--answer block=exit…]  nothing runs (--dry-run: the same): each block's way from --answer (again for the next visit), else that run's, else it asks; exit 0 at a done end
  laki flow again <run> [--from <block>]     an ended run again (its task and inputs); --from: in its workspace, its state kept, from that block
  laki flow show|stop <run> | answer <run> <n> [words]  a run's decisions | stop it | answer what it asks
  laki flow pause|resume <run>               pause after the block it's on (no next block starts) | go on from there
  laki flow on <workflow> [project]           turn on again one paused after 5 failed runs in a row (events and its schedules start it again)
  laki flow trash | restore <trash-id>        the workflows deleted in the last 30 days | put one back
  laki flow export <workflow> [project]       a clean file to share (stdout): this Mac's projects, profiles, paths and secrets as inputs
  laki flow import <file.md|-> [--set name=value…]  read one: what it does and its inputs; with every input set, saved as yours, off
  laki flow check [file.md… | folder]        check workflow files, no daemon (none given: ./.laki/workflows); exit 1 on a problem
  laki flow check --fixtures [folder]        each fixture with an expect (Simulate's Save as expected) through its workflow, nothing run; exit 1 when its way changed
  laki widget [ls] | reload                   the sidebar's extensions | read their folders again and fetch (laki ext: the same, every widget command)
  laki widget on|off|run <id> [--ws <ws>]     show or hide one | run its fetch now (--ws: a per-workspace one's); only you turn one on
  laki widget what <id> [--full <file>]       what turning it on runs, and its files' hash; --full: a file it cut, whole
  laki widget on <id> --seen <hash>           on only while its files are the ones laki widget what showed
  laki widget logs <id> [-n 100] [-f] [--level error] [--ws <ws>] [--json]  its log (when it keeps one): -f follows it
  laki widget log <id> [--level warn] [--ws <ws>] <text…>  a line in its log (a hook, cron): exits 0, nothing written while it's off; options before the text only
  laki widget emit <name> [json | -] [--ws <ws>]  an event of your own, custom.<name>: extensions and workflows on it run
  laki widget events                          the last 50 events, and what each reached (or why not)
  laki widget set <id> [--place desk,side] [--size 2x1] [--every 5] [--view s|m|l] [--hide refresh,at|none] [key=value…]
        where it shows, its size, how often it fetches, its full view, what it hides, its settings
  laki widget render <id> [--full] [--ws <ws>]  the HTML it shows now, filled from its data
  laki widget action <id> <action> [arg] [--ws <ws>]  run one of its widget.json actions: what the app would show (an agent's: you're asked)
  laki widget kit [element|icons] [--json]    the UI kit (widget.json's "ui"): its elements, one's props and a sample, or every icon
  laki widget dev [folder]                    dev mode: link your extension's folder (on, watched), then its runs as they come
  laki widget dev --off <id|folder> | --list  unlink one | the linked folders
  laki widget new <name> [--kind <k>] [--dir <folder>]  a starter (number, list, table, chart, note, launcher, button, form, panel, workspace, turn, background, stream, tool, pullmain, context, onefile), on
  laki widget push <id> [json | -] [--ws <ws>] [--merge]  its data from a cron job, a git hook, CI: no fetch (stdin with -)
  laki widget store get|rm <key> | set <key> [json | -] | keys [--widget <id>]  its own store, from its commands ($LAKI_WIDGET): JSON values, 1 MB
  laki widget tools [--ws <ws>] [--json]      the extensions' tools for agents: each one's input and when to use it
  laki widget tool <id> <action> [json] [--ws <ws>]  call one: Laki asks you first, unless it says never; its output back
  laki widget check [id|folder] [--no-run] [--ws <ws>]  what's wrong with one: widget.json, its ui against its data, its fetch once
  laki widget remix <id> [new-id]            a copy of one (a repo's too) to change: yours, off
  laki widget install <owner/repo[#ref][:folder] | https Git URL | x.laki-ext.tgz> [--id <id>]  someone else's: off until you look (only you)
  laki widget update <id> | --all            an installed one's newest version from Git: off until you look, when what it runs changed
  laki widget export <id> [--out <file>]     one as a bundle to share (x.laki-ext.tgz): no settings, data or secrets
  laki widget trash | restore <trash-id>      the extensions deleted in the last 30 days | put one back
  laki ai [--image png] <ask> | new | log     ask Laki's AI (Settings › AI) to work Laki: "what are my agents doing?",
                                              "review the 3 PRs in this screenshot" | a new conversation | its calls
                                              and cost; laki ai alone: the conversation
  laki backends [--json] | test <id>          Laki AI's backends (Settings › AI › Backends): ready or why not, who
                                              pays, Telegram's rule, who uses it | one short ask through one
  laki bot [ls]                               your bots (Labs: Settings › General › Pages): state, backend, last words
  laki bot new <name> [--about t] [--instructions t] [--backend id] [--profile name] [--icon i] [--group g]
  laki bot set <name> [--about t] [--instructions t] [--goal t] [--backend id] [--profile name] [--group g] [--pin|--unpin] [--rail|--no-rail]
                [--fresh daily@04:00|turns:40|context:70|never] [--summarize]
                [--quiet 22:00-08:00|off] [--notify all|asks|off] [--wake-model id|off] [--cap usd|off] [--cap-month usd|off] [--snooze 2h|30m|off]
                                              --fresh: start a fresh chat then (the old one under Previous chats);
                                              --summarize: its memory gets a summary of it first
                                              its level, folders, sites and Never ask: in the app (its Settings)
  laki bot ask <name> <text|-> [--thread <title|id>] [--no-wait]   hand it a task (-: stdin's), its answer back; from an
                                              agent's tab: that workspace's message, never yours; --thread: in an open
                                              thread of its (yours only); --no-wait: back once it's in its chat
  laki bot tell <text>                        from an agent's tab: tell the bot that works with its workspace (it
                                              started it, or sent its task): done, blocked, a question
    [--to <bot>]                              one of the bots that wait on you, by name: the others hear nothing
    [--file <path>]…                          up to 5 files of $LAKI_STORAGE_FOLDER to its inbox (a bot that takes them)
  laki bot tasks|routines|artifacts|workspaces|vault <name>   its task list | routines | files | workspaces | vault's
                                              names and sites (a value: typed in the app only)
  laki bot tasks <name> add <text> [--pri high|normal|low] [--due "fri 18:00"] | done <id> | give <id> <bot|me>   yours to change; an id's
                                              first characters are enough
  laki bot stop <name>                        stop what it's answering; it follows no workspace until your next message
  laki bot follow <name> <ws> [note]          give it a workspace of yours to look after: it hears its turns, Done
                                              check and PR, asks you before it merges, ships or archives (yours only)
  laki bot unfollow <ws>                      take it back
  laki bot on|off|rm <name>                   turn it on or off | delete it (yours only)
  laki bot restore [<name>]                   a deleted one back within 30 days, off, but for its secrets (no name: the list)
  laki bot export <name> [file]               its setup as a file (printed without one): no permissions, folders or vault
  laki bot import <file>                      a bot from that file, at Laki only, its routines off
  laki bot copy <name>                        a copy of it, with your memory lines (Duplicate)
  laki bot memory <name> [add <line>]         its memory (yours: -, learned: ·), or a line added as yours
  laki bot chat <name> [--last n] [--thread <title|id>]   its chat's last messages (20)
  laki bot search <name> <words>              its chat, threads and previous chats, for those words
  laki bot cost <name> [--by]                 today and this month: its asks and its workspaces', its spend a day; --by: 7 days of its own turns by why each ran
  laki bot owner                              About you's file: what every bot knows of you (Bots › ⋯ › About you)
  laki bot pause|resume                       pause every bot (what it would do on its own waits; your messages still
                                              go) | resume them: each hears where its workspaces stand
  laki completion zsh|bash|fish               a completion script for your shell: eval it from your rc file (docs/guide.md)
  laki mcp [--all]                            Laki as an MCP server (stdio): claude mcp add laki -- laki mcp; its core
                                              tools listed, laki_more adds a group (--all, LAKI_MCP_ALL=1: every one)
  laki daemon | stop [--keep] [--yes]         run the daemon in the foreground | stop it (--keep: the pty host's terminals go on);
                                              on a terminal it says what that ends and asks (--yes: it doesn't)
  laki backup <file.tgz> [--artifacts] [--work] [--dry-run]
                                              your data in one file: projects, settings, notes, specs, workflows and their
                                              history, extensions and their data, bots, browser recordings, Laki AI's chats,
                                              prompts, review comments, shared facts, No project files (no keys, tokens, sign-ins or logs; kept turns, Undo
                                              and rewind history, stay on this Mac); --artifacts: the workspaces' artifacts
                                              too; --dry-run: only how much they'd add
  laki restore --work [<n>] [--to <set>=<project>]   after a backup made with --work: its work into each repository, listed; with a number, a workspace of one; --to: which clone, when several fit
  laki restore <file.tgz> [--dry-run] [--force]
                                              put a backup back: what's here goes aside first, then Laki restarts;
                                              --dry-run: what would change; --force: while agents work (their turns end)
  laki skills audit [--project <name>] [--json]
                                              the skills every agent loads (~/.claude/skills, ~/.codex/skills, Antigravity's,
                                              Grok's, OpenCode's, a project's): size, ~tokens, large ones, ones only one agent has
  laki uninstall [--yes] [--data] [--worktrees] [--scratch] [--json]
                                              what Laki put outside its app (the laki command, agent skills, the daemon);
                                              --yes removes them and stops the daemon; --data: your data too, --worktrees: the worktrees Laki made,
                                              --scratch: No project workspaces' files (the only copy)
  laki serve --tailscale [--pin | --funnel] | --domain [name] | --cloudflare --mail <you@x.com> | --cloudflare --pin | --cloudflare --open --hours <n ≤ 24>  [--hours n]
                                              headless: the daemon and remote access, until stopped (docs/headless.md);
                                              --domain: at <name>.<your named tunnel's domain> (laki.…), a stable address, with a PIN;
                                              its link opens once, its PIN prints on a terminal only (else laki remote)
  laki remote [stop|log]                      remote access's link and PIN now | stop it | what was done over it
  laki agent log <ws> [--json]                what its agents did through Laki, newest first (refused ones marked); not from an agent's tab
  laki spend <ws> [--time] [--json]           where a workspace's tokens went: file reads, command output, the carried conversation; hints (estimates); --time: its turns' minutes by command
  laki client [ls]                            trusted clients: apps outside Laki (an MCP server, a script) with a token of their own
  laki client add|rotate <name> [--scopes create,send] [--projects a,b|all] [--expires 30d|never] [--limits ws=10,agents=3,send=50] [--bind] [--webhook <https URL>] [--for <recipe>] [--write <dir>]   a new one, or a new token (scopes, projects, limits; 90 days unless said) for one: asked in Laki's window; --for: a recipe's scopes, then its config and steps
  laki client recipes                         ready-made setups (mcp, raycast, launchd, shortcuts, script), each with its scopes
  laki client show <name> --for <recipe> [--write <dir>]   a recipe's config for an existing client (its token's file, never the token)
  laki client revoke <name>                   its token stops working at once, its file goes
  laki client log <name> [--refused]          what it did, newest first (a read's line counts its calls in 5 minutes); calls with a token Laki doesn't know
  --json prints machine-readable output; an option the command doesn't have is refused (did you mean…?);
  after -- every word is text: laki send ws -- --not-an-option; plans, presets, flows, widgets: plan, preset, flow, widget`


// A4: each command's options, read off its lines of USAGE (a line that names more, \`rm <ws> … | archive <ws>\`, gives
// each its own), --json and --help everywhere: the CLI refuses any other --word before a command's text
const flagsIn = (usage: string) => {
  const m: Record<string, Set<string>> = {}
  let cur: string[] = []
  for (const line of usage.split('\n')) {
    const c = /^  laki ([a-z]+(?:-[a-z]+)?)/.exec(line)
    if (c) cur = [c[1], ...[...line.matchAll(/\| ([a-z]+) [<[]/g)].map(x => x[1])]
    else if (!/^\s{6,}/.test(line)) cur = []
    for (const k of cur) {
      m[k] ??= new Set(['--json', '--help'])
      for (const [f] of line.matchAll(/--[a-z][\w-]*/g)) m[k].add(f)
    }
  }
  return m
}
export const FLAGS: Record<string, Set<string>> = flagsIn(USAGE)
// edit distance, two letters swapped one edit (sned: send)
const dist = (a: string, b: string) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)))
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  return d[a.length][b.length]
}
// the n closest of known to a mistyped word (edit distance up to half its length, 3 at most, or one starts the
// other), nearest first
export const nearest = (typed: string, known: Iterable<string>, n = 1) =>
  [...new Set(known)]
    .map(k => [k, k.startsWith(typed) || typed.startsWith(k) ? Math.min(1, dist(typed, k)) : dist(typed, k)] as const)
    .filter(x => x[1] <= Math.min(3, Math.max(1, Math.floor(typed.length / 2))))
    .sort((x, y) => x[1] - y[1])
    .slice(0, n)
    .map(x => x[0])
// the closest of a command's options to a mistyped one, for the error's hint
export const nearFlag = (cmd: string, typed: string): string | undefined => nearest(typed, FLAGS[cmd] ?? [])[0]
// A6: a command's own subcommands, read off its lines of USAGE (laki widget on|off|run <id> | logs <id>: on, off, run, logs)
export const subsOf = (cmd: string, usage = USAGE) =>
  usage.split('\n')
    .filter(l => l.startsWith(`  laki ${cmd} `) || l === `  laki ${cmd}`)
    .flatMap(l => l.split(/(?<=\S) {2,}/)[0].slice(`  laki ${cmd}`.length).split(' | '))
    .flatMap(part => (part.trim().split(' ')[0] ?? '').replace(/^\[|\]$/g, '').split('|'))
    .filter(w => /^[a-z]+$/.test(w))

// laki completion's words, read off USAGE as it runs (a new command needs no edit): the commands, each one's
// subcommands and options, and what its first argument names (a workspace, a project: laki _complete asks the daemon)
export function completionWords(usage = USAGE) {
  const commands = [...new Set([...usage.matchAll(/^ {2}laki ([a-z]+(?:-[a-z]+)?)/gm)].map(m => m[1]))]
  const flags = flagsIn(usage)
  const names: Record<string, 'ws' | 'project'> = {}
  for (const [, c, arg] of usage.matchAll(/^ {2}laki ([a-z]+) (?:[a-z]+ )?<([a-z]+)/gm)) if (!names[c]) { if (/^(ws|workspace|target)$/.test(arg)) names[c] = 'ws'; else if (arg === 'project') names[c] = 'project' }
  return { commands, subs: Object.fromEntries(commands.map(c => [c, [...new Set(subsOf(c, usage))]])), options: Object.fromEntries(commands.map(c => [c, [...(flags[c] ?? [])]])), names }
}

// each command's details and examples, after its lines of USAGE: laki help <command>, laki <command> --help. Written
// for agents (the skill points here): what it prints, what to pass, what to run next
const HELP: Record<string, string> = {
  agent: `log: what the workspace's agents did through Laki's API, newest first: when, which tab, the method and the names
and ids it was about (never a prompt's text, a file's contents or env), and whether it went through or was refused, with
why. Reads (laki ls, laki screen, a diff) aren't listed unless refused. The newest 500 per workspace, gone with it.
Yours only: refused from an agent's tab.

  laki agent log fix-login
  laki agent log fix-login --json | jq '.[] | select(.refused)'`,
  ls: `Prints every project, its workspaces and their tabs (✓ done, ● unseen, the status). --json is what to read in a
script: projects (id, path), workspaces (id, branch, path, port, pr, tabs: a | b side by side, a / b stacked) and tabs
(id, workspace, kind, status: running, waiting, idle, exited).

  laki ls --json | jq -r '.tabs[] | select(.status == "waiting") | "\\(.workspace)/\\(.name)"'`,
  next: `One line for each workspace that needs you, as the app's next step says it: questions first (◆), then what broke (✗),
then what can move on (›), the longest waiting first; a command under it where the CLI has one. Not one at work, archived,
muted, hidden or Waiting on… something. --json: ws, name, project, step (id, label, tip, tone), since. Always exit 0.

  laki next
  laki next --project app --json | jq -r '.[] | select(.step.tone == "ask") | .name'
  laki next --count                          for a shell prompt or a status bar`,
  new: `Makes a workspace: a git worktree on a new branch (or the folder itself with --local), set up by the project's setup
script, with the agent started on the prompt. Prints the new workspace's id. In a Laki tab, . is this tab's project.
Write the prompt as for a colleague who hasn't seen this conversation: the goal, where to look, how to tell it's done.
From an agent's tab: an agent or a shell, no --cmd and no command preset. A repo's .laki.json (its setup, env, scripts)
waits until the user trusts it in the app: the workspace is made, its setup runs then. --no-setup skips the setup
script (laki run <ws> setup runs it later). --at starts its agent later, --after-limit once the plan limit resets
(the soonest reset of a window at Settings' Plan limit at, else the 5-hour one's); Laki must be running then.

  laki new . --prompt "Add CSV export to the reports page; npm test passes"
  gh issue view 42 | laki new shop --prompt -            the prompt from stdin
  laki new shop --preset codex --name csv-export --prompt "…"
  laki new shop --issue 42                     the issue's title and text as the prompt
  laki new shop --at "tomorrow 9am" --prompt "…"  made now, its agent starts at 9
  laki new shop --pr 118 --prompt "Fix the failing test"
  laki new shop --branch feature/login-fix --prompt "Finish it"   on that branch, no new one
  laki new shop --link 118 --prompt "Review this PR"   about it, its branch not checked out
  laki new shop --race claude,codex --prompt "…"       a race: one worktree each
  laki new --no-project "Try three ways to parse this CSV"   no project: a folder of its own
  laki new shop --no-setup --perm acceptEdits --fast --prompt "…"   no setup script; edits without asking, fast
  laki new . --name api --prompt "…" --tab codex --tab "npm run dev"   a worker with a second agent and its dev server
  laki new shop --group Reviews --template review --prompt "#118"   under Reviews, through your review template
  laki new shop --action "PR+audit" --prompt "the login page"        your agent action's prompt, then these words`,
  send: `Types text into a tab and presses Enter. <ws> alone is its first agent tab; <ws>/<tab> by the tab's id, name or
number. An agent at work gets it in its running turn where it reads what's typed while it works (Claude Code, Codex), else
as the turn ends. --queue (--when-idle the same) waits for the turn's end, --steer is for now (one that takes nothing
mid-turn is stopped first) and --interrupt stops the turn (Esc), then sends. An idle agent gets it at once. The reply says which happened: sent,
queued (how many ahead), joined its running turn, interrupted. An agent that asks something (status waiting: a
permission prompt) is never typed into or stopped: it's queued. Options go before the text; a text that starts with
-- goes after --: laki send a1b2 -- --flag is the text. From an agent's tab, a tab in another workspace: the user is
asked in the app first. --to ws1,ws2 sends the same text to each workspace's agent, one after another: a line each
(sent, queued, or not sent and why), and exit 1 if any wasn't. A text of - alone is stdin's (1 MB at most).
--when keeps it (Send later's, yours to use, not an agent's: that has laki wait-on --until) till its workspace's PR's
checks pass, it merges or gets a review, or other workspaces' agents are done: ws:api,web. It goes with Laki's window
closed and after a restart. Checks that fail, or a PR closed: it stays, not sent, in Needs you with why; nothing in a
day: Laki asks whether to go on.

  laki send a1b2 "Now add tests for it"
  npm test 2>&1 | laki send a1b2 -
  laki send --to fix-login,api-cache "Rebase on main and run the tests again"
  laki send a1b2/codex --steer "Skip the e2e tests, they're broken on main"
  laki send a1b2 --when checks "CI is green: update the PR's description"
  laki send api-cache --at "tomorrow 9:00" "Rebase on main and run the tests"
  laki send @backend --interrupt "Stop: the API changed, rebase on main first"`,
  suggest: `A task you noticed outside your own (a flaky test, a bug next door), for the user to start: a card under your
tab in Laki with its title, --why and the --prompt (what an agent of its own would get), and a mark on the workspace's
row. Start makes a new workspace with that prompt, Edit first opens New workspace filled in, Dismiss drops it; nothing
starts without the user. The same title while its card is open is the same card; one the user dismissed is refused.
--withdraw <id> takes back one the user hasn't answered. Work the user asked for goes to laki new instead.

  laki suggest "Fix the flaky checkout test" --why "it failed twice while I ran the suite" --prompt "test/checkout.spec.ts fails about 1 run in 5 on the coupon step; find why and make it reliable"
  laki suggest --withdraw 3fa2c1`,
  name: `Gives the agent in this tab (\$LAKI_TAB) a name other agents reach it by, in any workspace: @<name> works wherever a
target goes (laki send, laki ask, laki screen). A word of letters, digits and dashes; one live agent per name (an ended
one's goes to the next). It stays with the tab until the tab closes or its workspace is archived; laki name "" drops it.

  laki name backend
  laki agents                                   who has a name, where, and what it's doing`,
  bell: `Tells you once when a tab next finishes its turn, asks you something, fails or hits a plan limit: a notification
and a phone push as an important workspace's, even with finish notifications off (Quiet holds it). Then it's
off. A workspace sets it on its running agents. Yours only: an agent can't set one.

  laki bell fix-login                           its running agents
  laki bell fix-login/claude --off`,
  quiet: `Quiet: no notifications, sounds, cards or phone pushes for a while (no length: Settings › Notifications' default,
an hour unless set; 24 hours at most). Asks still show in Needs you, an important workspace's ask still comes, and laki
alert still shows. As it ends, one notification of what happened meanwhile (nothing if nothing did). Also in the menu
bar's menu and ⌘K. Yours only: an agent can't set it.

  laki quiet 30m
  laki quiet 2h
  laki quiet on                                 until you turn it off (macOS Focus: Settings › Notifications)
  laki quiet off                                ends it, with what happened`,
  agents: `Lists the agents with a name (laki name): @name, the agent, its status, its workspace and tab.`,
  ask: `Asks another agent something and waits for its reply: the question goes in as its turn ends (--when-idle), saying
who asks, and the answer its next turn ends with is printed. 15 minutes unless --wait. From an agent's tab, an agent
in another workspace: the user is asked in the app first. For a message that needs no answer, laki send.

  laki ask @backend "Which endpoint returns the user's teams?"
  laki ask a1b2 --wait 30 "Review my last commit on main and say what you'd change"`,
  wait: `Waits until none of the named workspaces' agent tabs is working (<ws>/<tab>: that tab), a look every 3 seconds,
then prints a line each: idle with the first line of its last answer, waiting with what it asks, or stuck with why and
the next step (a worker you started: its plan limit, a failed turn, its process gone, silent or retrying for 10 minutes,
a background task 20 minutes past its turn). Exit 0: all idle; 2: one waits for the user (answer it, or tell the user)
or is stuck (do its next step); 3: --timeout (default 20m: 90s, 20m, 1h) ran out, some still run (wait again). Instead of a loop over laki ls --json. MCP's laki_wait does the same, 4.5 minutes a call.

  laki send a1b2 "Now add tests for it" && laki wait a1b2
  laki wait a1b2 c3d4 --timeout 1h           both workspaces' agents
  laki wait a1b2/codex --json                 that tab only; JSON: { tabs, waiting, timedOut }
  laki wait @review web                       the agent named @review (its tab as you call), and web's`,
  version: `Prints this CLI's version (no daemon started). With a daemon running, its version and API number too, and a
note when it isn't this CLI's (the app's status bar restarts it: tabs resume).

  laki --version`,
  doctor: `Checks what Laki needs and says what to do about each: git, gh (signed in; its codespace scope for cloud
workspaces), cloudflared (remote access, Expose to the world), idb (the simulator's hands), each agent (found, signed
in) and Laki's hooks (they reach the daemon). ✓ fine, ● optional or worth a look, ✗ broken: exit 1.

--fix makes the safe repairs first, each said: Laki's skills and its laki command written again where an update left
them out of date (only Laki's own), and a worktree whose link went stale (its repo or it moved) relinked with git
worktree repair; never an agent's settings. Run it again: nothing to fix. Not from an agent's tab.

--bundle prints diagnostics to paste in a bug report instead: Laki's version, build and API, the OS, node and Electron,
the doctor, each agent's version, how many projects, workspaces and tabs, the Labs on, and the last 200 lines of
daemon.log and app.log. Your home folder shows as ~; tokens, keys, env values, remote URLs' passwords and prompts are
masked. Not from an agent's tab, not over remote access.

  laki doctor
  laki doctor --json                          the daemon's doctor as it is
  laki doctor --fix                           the safe repairs, then the doctor
  laki doctor --bundle | pbcopy               the diagnostics, on the clipboard
  laki doctor --bundle --out laki-diag.txt    in a file (only you can read it)`,
  screen: `Prints the bottom of a tab's screen (30 lines unless --lines): what the agent shows now, its question too.
laki screen shot|windows|tap|swipe|type|describe drive the iOS Simulator and apps' windows instead (shot prints a
PNG's path: read it). From an agent's tab, a tab in another workspace: the user is asked in the app first.
click and keys go to an app's window you just shot, by the window id its shot printed, for 2 minutes; the point is the
picture's. The user is asked first; never a terminal, System Settings or a password manager. --key: return, tab, space,
delete, escape, left, right, up or down, instead of text.

  laki screen a1b2 --lines 80
  laki screen shot                              the booted simulator
  laki screen shot Safari                       Safari's front window
  laki screen click 120 40 --app Safari --window 812   a click there`,
  tab: `Opens a tab in a workspace: an agent (--preset), a command (--cmd) or a shell (neither). With a prompt (--prompt,
or the words after <ws>) its agent starts on it, as a new workspace's does; --name, --model, --effort, --perm and
--fast are its own. From an agent's tab: no --cmd and no command preset (the user starts commands).

  laki tab a1b2 --preset codex
  laki tab a1b2 --cmd "npm run storybook"
  laki tab a1b2 --preset codex --name "codex review" --prompt "Review what claude changed here"
  laki tab . --reuse --preset codex --name "codex review" --prompt "Look again"   # the idle codex review gets it; none: a new tab
  for w in a1b2 c3d4; do laki tab "$w" --preset claude --prompt "$(cat "$w.md")"; done   a brief each, one call`,
  progress: `In an agent's tab: how far along the whole task is (0-100) and what you're on, shown on the tab until the turn
ends. Every 20-30 seconds of work when $LAKI_PROGRESS is 1; never go back down; 100 when it's done.

  laki progress 40 "Parser done, writing tests"`,
  events: `Prints Laki's events as they happen, one line each: the same events extensions get (turn.done, turn.failed,
ask, pr.opened, pr.merged, workspace.archived…: see docs/extensions.md), JSON with --json. --ws (again for more) and
--type a,b keep only those; --once exits 0 after the first, --timeout <s> exits 3 if none came by then. It never starts
Laki. In an agent's tab, only its own workspace's events.

  laki events --json --type turn.done | while read -r e; do echo "$e" | jq -r .ws.name; done
  laki events --ws fix-login --type turn.done --once --timeout 600 && say "fix-login is done"`,
  spend: `Where a workspace's tokens went, from its claude and codex tabs' transcripts: input by what entered the context (file reads by path and how often, command output by command, searches, MCP results, the conversation carried into each turn, the system prompt and rules) and output by kind (edits, messages, thinking). Every number is an estimate: the transcript's usage gives the totals, spread by content size. Up to three hints, each with its number (a file read again and again, a command that prints too much, a conversation to compact). With --time, where its turns' minutes went instead: each command (its first two words) with its runs and seconds, the rest (the model's own time, other tools) as one, and a hint when one command took over half; commands run at once each count whole. An agent may read its own workspace's only.\n\nExample:\n  laki spend fix-cart --json\n  laki spend fix-cart --time`,
  usage: `What Laki's Usage page counts, for any days: every agent chat's tokens and their ≈ cost at the API's list prices (and Laki AI's calls), by agent and model. --from and --to are days (YYYY-MM-DD, this Mac's), both counted; no --from: 30 days before --to (or today). Read only.\n\nExamples:\n  laki usage --from 2026-11-01 --to 2026-11-30\n  laki usage --json | jq '.total.cost'`,
  limits: `Prints each signed-in account of Claude and Codex, and Grok's and Antigravity's own sign-in: its 5-hour, weekly or per-model use and when each resets. Read only, from the numbers Laki keeps for the status bar (no extra requests). An agent whose numbers can't be read says why on its own line; the others still come back. With an OpenRouter key (Laki AI), a line more: the account's credits left and the key's spend today, this week and this month, asked of openrouter.ai at most every 5 minutes (not with --agent or --json). Look before a long task: pick the account or agent with room left, or wait for a reset.\n\nA Codex account with plan-limit resets to use says how many on its line. --use-reset [account] spends one (the account by id or name, else the default): Laki asks the user first, on a card on the Mac that names the account, and spends nothing without their yes (no answer in 90 s: none). Once one takes, that account's tabs at their limit go on. Claude Code has no way for Laki to use one.\n\nExample:\n  laki limits --agent codex --json\n  laki limits --use-reset Work`,
  client: `Trusted clients: an app outside Laki (a desktop app's MCP server, a script, a launchd job) that drives it with
a token of its own, where a call from no tab and no terminal is refused ("couldn't tell who's calling"). From your own
terminal, never an agent's tab: add and rotate wait for Allow in Laki's window, then print the token's file (0600). The
app passes its path: LAKI_CLIENT_TOKEN_FILE=<file> (or the token in LAKI_CLIENT_TOKEN); in a Laki tab the tab's own
token wins. A revoked or unknown token fails loudly. Reads (laki ls, agents, wait, screen of an agent) always; scopes:
create (new workspaces and agent tabs) and send (laki send, laki ask) unless --scopes says; cmd (a command of its own, Run ▾, a terminal's screen or a send into it),
yolo (an agent that never asks, or a message to one), remove (archive, rm), ship (ship, PR merge), bot (laki bot ask:
its answers, later questions and Done: line to --webhook, signed) and botAnswer (a bot's plain question) only when named. Never
settings, profiles, secrets, schedules, --force, a cloud workspace, or an answer to an agent's question (a send to one
that asks waits only with --when-idle). Each call it makes that changes something is a line in daemon.log, and what
it starts says Created by <name>.

  laki client add "Grok Bot"
  laki client add "Claude Desktop" --for mcp        # create and send, and the JSON for its MCP config
  laki client show "Claude Desktop" --for mcp
  laki client add ci-bot --scopes create,send,remove
  LAKI_CLIENT_TOKEN_FILE=~/.laki/clients/grok-bot.token laki new myrepo --prompt "fix the flaky test"
  laki client add "Grok Bot" --projects candy       # in candy only
  laki client rotate grok-bot --scopes send
  laki client add ci-bot --scopes bot,botAnswer --webhook "$HOOK_URL"   # a bot's answers there (https), signed
  laki client revoke grok-bot`,
  secret: `In an agent's tab: ask the user for a secret (an API key, a token, a password) without it going into the chat.
They type it on a masked card under your tab; you get only the path of a 0600 file in $LAKI_STORAGE_FOLDER that holds
it (deleted after 24 hours). Read it where it's used, never print it: KEY=$(cat "$path"). Waits up to 15 minutes;
exits 1 if they refuse. A whole sign-in on one card: a --field each (:plain shows it as typed, an email; the rest are
masked), and you get {"email": path, "password": path}.

  path=$(laki secret "Stripe test key") && STRIPE_KEY=$(cat "$path") npm test
  laki secret "Staging QA sign-in" --field email:plain --field password`,
  show: `In a Laki tab: a card under it in the app with your words and a button per --open the user clicks: a folder
opens in Finder, a file in its app, an http(s) link in the browser (4 at most; a path: absolute, or from where you
are). Use it instead of asking the user to run open: for evidence, a report, a page to check. A newer card replaces it.

  laki show "Smoke test evidence: 2 screenshots, the report" --open "$LAKI_STORAGE_FOLDER/smoke_tests"
  laki show "The preview deploy" --open https://shop-git-fix.vercel.app --title "Ready to check"

--view opens it in Laki's window at once instead: a file by its path, or by words of its name in the workspace's
storage folder ("latest": the newest screenshot); up to 12. Pictures, video, HTML and Markdown pages, text; a PDF as a
card that opens it. When several files match, nothing opens and they are listed. --compare: two pictures, before and
after. --popover: a card in the window's corner. --choice (up to 6) and --form <file.json> (a flat JSON Schema) wait for
the user, up to 30 minutes, and print the answer (a form's as JSON); exit 1 when they close it.

  laki show --view latest
  laki show "The new header" --view before.png --view after.png --compare --choice Keep --choice Redo
  laki show "Where should this go?" --form deploy.json
  laki show --id 1a2b3c4d "Built: 3 of 5"`,
  phone: `In a workspace: send one of its files to the user's phone, into its Telegram topic and a Slack thread, when they
asked for it or are away and it is what they wait for (a screenshot of the page, a PDF, a short recording). 50 MB at most.
On Telegram a JPEG shows inline (--as photo: a PNG or WebP up to 10 MB too, less sharp), anything else is a file, sharp as
it is (--as document: a JPEG too). A reply from the phone comes to you. From the
workspace or its storage folder only; nothing goes while Do not disturb is on, or when Telegram gets titles only.

  laki phone send "$LAKI_STORAGE_FOLDER/screenshots/login.png" --caption "The new login page"`,
  memory: `A project's memory: what every session in it is told (claude and codex get it at their start). . is this tab's
project. Add something general and lasting (an approach that works or doesn't, a gotcha, how to run or test it),
never task notes, progress or secrets. rm takes an id laki memory prints, a learned one only.

  laki memory .
  laki memory add . "Run the e2e tests with npm run e2e -- --headed; they need port 5173 free"
  laki memory rm . m3k9`,
  plan: `The user's specs (what to build) and brainstorms (ideas to explore): each a folder outside the repo with README.md
(the user's text) and the files beside it. . is this tab's project. read prints README.md and the
files' names, or one file's text; new writes one for the user to edit in Laki; write puts a file beside one (ideas.md,
prototype-<option>.html, <name>.diagram.json), never README.md; edit changes the spec itself, when the user asks or to
tick a step you finished: a text that's in it once, replaced (the user sees it and can undo it). Text from - (or none,
for write) is read from stdin.

  laki plan .
  laki plan read . brainstorm onboarding
  laki plan new . spec "CSV export" - < spec.md
  laki plan write . brainstorm onboarding ideas.md - < ideas.md
  laki plan edit . spec csv-export "- [ ] Add the button" "- [x] Add the button"`,
  preset: `Agent profiles (presets): how a tab's agent starts (its agent, args, model, effort, permission mode, fast
mode, sandbox, env, account). laki new --preset <name> and laki tab --preset start one. From an agent's tab, add, set, on, off
and rm ask the user in the app first (its args and env run in every tab of it), and need the app open.
--sandbox (Claude Code, Codex): the agent's own sandbox, its commands writing only in the worktree and the repo's git
folder; Codex's network stays on, Claude Code runs laki outside it. Not with bypass permissions, which turns it off.

  laki preset ls
  laki preset add claude-ask --agent claude --perm auto
  laki preset set claude-ask --model opus --effort high
  laki preset set claude-ask --args ''           drop its args
  laki preset set reviewer --system "Review only: never edit files"   its standing instructions, each new tab
  laki preset off codex                          out of the pickers, its tabs still start`,
  rename: `Names a workspace (the sidebar's row). . is this tab's. A name the user gave it (a rename, or typed as it was
  made) stays: an agent's rename is refused, unless the user asked for it (--asked).

  laki rename . csv-export
  laki rename . "login redirect" --asked     the user asked for this name`,
  pr: `Attaches a GitHub PR to a workspace, so its status and checks show on it: one opened on another branch or in
another repo (a PR of the workspace's own branch shows by itself once pushed). Run it right after gh pr create.

  laki pr . https://github.com/acme/shop/pull/118
  laki pr . --draft                       back to a draft: it went ready too early
  laki pr . --ready                       ready for review
  laki pr . --checks                      its checks as Laki last read them, the failed first (exit 0: all fine, 1: one failed, 3: one still runs)
  laki pr . --log test                    the failed check's log, its steps named
  laki pr . --artifacts                   the reports GitHub keeps on its head commit, to read`,
  browser: `A hidden browser on the workspace's localhost (the app must be open): open loads a path on its $PORT (laki run
starts the dev server) or a localhost URL; screenshot prints a PNG's path; text prints the page's text. On an element
by its CSS selector, or by its ref: click; fill types into a field; hover moves the mouse over it (a menu that opens on hover);
select picks a <select>'s option by its text; check ticks a checkbox, radio or switch (--off unticks); drag drags it
onto a second one (a board's card to a column); upload puts files on an <input type=file> as picking them would (a drop
zone has one inside: select that), up to 20, each in the workspace or its artifacts folder and 25 MB at most (a path:
from where you are), and says the names it holds; scroll scrolls it, or the page with no selector (--by 600, negative
goes up, else a screen; --to top or bottom). press presses a key in the focused element: Enter, Escape, Tab,
ArrowDown, a letter, with Meta+, Control+, Alt+ or Shift+ (Meta+K). hover, press and drag are real input (the page
can't tell them from yours). back, forward and reload move in its history; tabs lists its tabs (* the one the ops go
to), tabs new <url> opens another (5 at most), select <n> and close <n>. viewport lays its tabs out at a size:
desktop (1440×900), laptop (1280×800, as it starts), tablet (768×1024), phone (390×844) or <w>x<h>, so a phone's
breakpoints apply; screenshots after it are that size. screenshot --full takes the whole page (a very long one is
cut, and says so), screenshot <css> (or --ref e13) one element. emulate --theme dark (light, none) shows the pages as
on a Mac in that appearance. console prints the page's console lines, every level;
network its requests (#n, method, path, status, time; --failed: only 4xx, 5xx and failed loads), and --id <n> one
request whole: its headers and bodies, cookies, Authorization and a body's passwords, tokens and keys [redacted].
snapshot lists the page's interactive elements (links, buttons, fields, [role]s; 300 at most), a line each: [e13]
button "Sign in" disabled, a field's state (filled or empty, checked) but never its value; then --ref e13 (or e13 as
the selector) on click, fill, hover, select, check, scroll and drag (its target too: drag --ref e13 e14) finds that
element, no selector to guess. A ref lasts until the page moves on or draws that element again: then snapshot again.
Both show this page's (--keep: since its tab opened, 500 at most). Each op but screenshot, text, tabs, console and network prints
what it caused: → <url> when the page moved, blocked: (a popup or a link off localhost), console error: lines, and
the text lines added (+) and gone (-), or (no changes). In a tab, <ws> is its own. --expect-url <url|/path> on any op
but open: the page it's meant for (that address, or one under it); on any other page it's refused and nothing is
done, so a page that moved meanwhile isn't typed into. A page with unsaved changes that asks to stay (its "Leave
this page?") stops an op that would leave it, nothing done; --leave leaves it anyway. batch runs ops from stdin in order in one call, a line each
as you'd write it after laki browser (# a comment), 50 at most: a known flow (a login, a form) in seconds. Each prints
what it caused; the first that fails stops it, saying its step and why (exit 1). wait waits for an element (a selector
or --ref), --text <words> on the page, --url <url|/path>, or with none the page done loading; --for <s>, 15 at most
(the default): what matched, or that nothing did. mock </path or localhost URL, * any> answers the workspace's own
address's requests in its tabs (--status 200, --body <text or JSON>; never another host); mock --clear takes them
off. measure lists what overflows its box or the viewport and tap targets under 24 px, each by its ref or tag#id.class.

  laki browser open /settings
  laki browser snapshot                    [e1] link "Home" … [e7] button "Save"
  laki browser click --ref e7
  laki browser fill "#email" "a@b.co" --expect-url /login
  laki browser network --failed            why the form didn't save: its POST's status
  laki browser network --id 14             that request's headers and bodies
  laki browser console                     the page's console, every level
  laki browser click "button[type=submit]"
  laki browser hover "nav .account"
  laki browser press Meta+K
  laki browser select "#country" "Ukraine"
  laki browser drag ".card:first-child" "#done"
  laki browser upload "input[name=avatar]" test/fixtures/avatar.png
  laki browser scroll --to bottom
  laki browser tabs new /admin
  laki browser viewport phone
  laki browser screenshot
  laki browser batch <<'EOF'
  open /login
  fill "#email" "a@b.co"
  click "button[type=submit]"
  text --expect-url /dashboard
  EOF`,
  canvas: `A canvas of HTML frames, each a page at a real size (a 390×844 phone screen, a 1440×900 page, each state of a
flow), laid out side by side in the workspace's Canvas tab (the side panel), where the user pans and zooms them and
double-clicks one to use it live. put writes a frame (its HTML from a file, or stdin; a page that stands alone: its CSS
inline, pictures as data: URLs or from a CDN) and places it after the rightmost one, or at --at x,y; putting a name
again replaces its page and keeps its place and size. --size: phone (390x844, the default), tablet, laptop, desktop or
<w>x<h>. Frames run sandboxed as artifacts do: scripts run, nothing reaches Laki or the network but the CDNs artifacts
may use. read lists them (or prints one's HTML), rm takes them off, shot prints a PNG of one at its size (the agent
browser: the app must be open) and says when its page is taller than the frame, keep copies one into the Artifacts,
export writes all of them as one page (canvas.html among the Artifacts). In a tab, <ws> is its own; 60 frames at most.
--path /route makes the frame a live page of the workspace's dev server (no file); --edge from:to[:label], again for more,
draws an arrow between two frames on the canvas (the ones before stay; the same two frames: replaced).
  laki canvas put checkout --path /checkout --edge home:checkout:Buy
  laki canvas put signup-1 signup-1.html --title "Sign up · email"
  laki canvas put signup-2 --at 470,0 < signup-2.html
  laki canvas put landing landing.html --size desktop --at 0,960
  laki canvas shot landing
  laki canvas read`,
  backup: `Writes your data to one .tgz (the system's tar): manifest.json first (the Laki that made it, the state's
version, counts), then projects, workspaces and settings (state.json, without this Mac's remote access), notes and
To-dos, specs and brainstorms, workflows and their history, extensions' folders and the data they keep, bots (their
chats, Activity and artifacts), your browser recordings, Laki AI's chats, the prompt history and the Review tab's
unsent comments. Not in it unless you say --artifacts: the rest of the workspaces' storage folders (reports,
screenshots, what agents kept for you); their size is said first. No project workspaces' files go in, the newest first,
200 MB at most without --artifacts (what's left out is said), but for node_modules and .git. Never in it: the worktrees themselves (--work: what no
remote has of them, a git bundle a project: commits, uncommitted files, archived and deleted workspaces'; ignored files, a .env
among them, never; --dry-run says how much and which files look like they hold a secret), daemon.json's
token, Laki AI's keys, extensions' and bots' secrets, the phone's key, accounts and sign-ins, logs, temp files, the
trash. Restored, what an older backup has none of (bots, extensions' data, workflows' history) stays as it is here, and
workspaces' files go beside the ones there (a No project workspace's never over a newer one). Kept turns (Undo and rewind history) stay on this Mac: their history is in each repo. It holds your
settings' env values and webhook: keep it as you would a password file (it's written 0600). Refuses a file already
there. The user's only: refused in an agent's tab.

  laki backup ~/laki-backup.tgz
  laki backup ~/laki-backup.tgz --artifacts
  laki backup ~/laki-backup.tgz --work --dry-run`,
  restore: `laki restore <ws> brings back an archived workspace. laki restore before-0.112.0 brings back the data as it was
before an update (the last two are kept). laki restore --work, after a backup made with --work was restored: its work is
fetched into each project's repository (refs/laki/restored; no branch moves) and listed; with a number, a workspace of one. Two clones of one
repository here: it asks which each set goes to (--to 1=web,2=~/code/web-2: a project's name, id or folder). laki restore <file.tgz> puts a backup back: only
what laki backup writes is taken (a link or any other file in it is refused or dropped), one from a newer Laki is
refused. What's here now goes to <data>/backup-before-restore-<time> first, then the daemon restarts (open terminals
close; the app reconnects). It refuses while agents work unless --force. --dry-run prints what would change, a line
per kind (here → in the backup). The user's only: refused in an agent's tab.

  laki restore ~/laki-backup.tgz --dry-run
  laki restore ~/laki-backup.tgz`,
  skills: `Reads every agent's skills, nothing changed: each skills/<name>/SKILL.md in Claude Code's and Codex's folders
(the account each uses), Antigravity's, Grok's and OpenCode's, and with --project that project's .claude/skills and
.codex/skills; 100 at most, plain files only. A line each: the agent, the skill's name, its size and about how many
tokens it costs when it loads, its path, and what to look at: large (over 8 KB), or only one agent has it.

Examples:
  laki skills audit
  laki skills audit --project shop --json`,
  uninstall: `Lists what Laki put outside its app, a line each: the laki command on PATH, the agent skills in each
agent's folder, the background daemon and the terminals it kept, the worktrees Laki made (only with --worktrees: their
uncommitted changes go too), your data (only with --data), and No project workspaces' files (only with --scratch: Laki
has the only copy). A launcher or skill that drives another Laki's data folder
(a dev build) is kept. On a terminal it asks before it removes anything; --yes removes them without asking and stops
the daemon (an open app quits). Your repos stay. Then move Laki to the Trash (a Homebrew install: brew uninstall
--cask laki).

  laki uninstall
  laki uninstall --yes --data`,
  diff: `Prints the workspace's changes against its base (what ship would put in a PR).`,
  overlaps: `Lists the lines this workspace changed that another live worktree of its project changes too, or that landed
on its base since it branched: the file, the lines, whose, and the laki send that tells them. Or: No overlapping edits.
Nothing is changed. In a Laki tab, . (or nothing) is its own; an agent's only its own.

  laki overlaps .
  laki overlaps fix-login --json`,
  path: `Prints the workspace's folder (its worktree, or a local one's own folder), one line and nothing else; --storage:
its storage folder ($LAKI_STORAGE_FOLDER: the files its agents keep for you). The workspace by its id or the start of
one, as laki diff takes it; . is a Laki tab's own. One on an SSH host or in a codespace isn't on this Mac: it exits 1,
and --json says host:path.

  cd "$(laki path fix-login)"
  open "$(laki path . --storage)"`,
  search: `Search everywhere (⌥⌘F in the app): your agents' chats, Notes, Specs & Brainstorms and each live worktree's
changes (new files too), every word found, any case. A line a hit: its kind, where (workspace › tab, a note's or spec's
title), when or file:line, a few of its words; then its laki:// link where one opens it (a chat's tab, a diff's
workspace: ⌘-click it in a terminal). --in: only those kinds. A kind not all searched in time is asked once more with
a longer wait, as the app does. Recording mode leaves Private projects out. Yours only: refused from an agent's tab.

  laki search rounding error
  laki search "flaky test" --in chats,diffs --json | jq '.hits[] | .kind'`,
  logs: `Prints the end of Laki's daemon log (--app: the app's own, app.log), each line redacted as Help › Copy
diagnostics is: your home folder as ~, tokens and keys, env values, prompts. -n: how many lines (100); --grep: only
lines with that word, any case; -f: then follows it until Ctrl-C (a rotation starts it again from the top). Read from
the file in Laki's data folder: no daemon needed, none started. Yours only: refused from an agent's tab.

  laki logs -n 30
  laki logs -f --grep webhook`,
  archive: `Archives the workspace: its worktree goes, its branch stays (laki restore brings it back). With uncommitted work, or a submodule's not pushed, it stops and exits 1: commit first, and push a submodule's (--force archives anyway, the uncommitted files kept for restore, a submodule's work and ignored files not; local projects). An extension's gate may hold it: the reasons are printed and it exits 1; --force does it anyway (the user only: refused in an agent's tab).

  laki archive a1b2`,
  trash: `Deleted workspaces whose uncommitted files or unpushed commits Laki kept (Settings › Resources › Keep deleted
workspaces, 30 days unless you changed it): each one's id, name, project, what is kept and the days left. restore makes
the worktree again on its branch with them. A name two of them share is refused: use the id. The user's only: refused in
an agent's tab. Deleting one for good is in Laki's window.

  laki trash
  laki trash restore a1b2`,
  restack: `A stacked workspace (laki new --on) whose parent's PR merged: moves it onto that PR's base, pushes it and sets
its PR's base there (Move onto in the window). --all moves the ones stacked on it too, one at a time, each onto the one
below it: it stops at the first conflict (sent to that workspace's agent) and exits 1; the ones above it stay where they
are. Refused in an agent's tab.

  laki restack auth --all`,
  rm: `Deletes the workspace: its tabs stop, a worktree is removed (its branch stays). When work would go with it, it names
it, stops and exits 1: uncommitted files, commits not pushed, submodule changes not committed or pushed, ignored files
your checkout hasn't got the same, a paused merge or rebase, what Archive kept, or a worktree Laki couldn't check.
--force deletes it anyway: its files and commits go to the trash (laki trash; Settings › Resources › Deleted workspaces), but never
submodule changes, ignored files or a paused merge, and nothing on an SSH host, in a codespace, of a workspace whose
folder isn't there or with the trash off.
When git can't keep them there, nothing is deleted: delete it in Laki's window, which asks once more.
Its artifacts (its storage folder's files) are kept in Settings › Resources › Artifacts of deleted workspaces
(--keep-artifacts, the default); --delete-artifacts deletes them with it.

  laki rm a1b2
  laki rm a1b2 --force --delete-artifacts`,
  run: `Starts the project's run script (a dev server, on $PORT) in a tab of its own, or test, lint, format or deploy
(the project's scripts) in theirs, or setup (the setup script: a worktree made with --no-setup, or again). A repo's
.laki.json runs nothing until the user trusts it in the app: it says so. Its port held by something else: nothing
starts, who holds it is said, and it exits 1; --anyway starts it all the same.

  laki run a1b2
  laki run a1b2 test`,
  ship: `Commits the workspace's changes with the message, pushes the branch and opens a PR (gh). Nothing uncommitted and no commit its base doesn't have: refused, nothing to ship. A fork with no gh repo set-default: the PR opens on origin's repo. An extension's gate may hold it: the reasons are printed and it exits 1; --force does it anyway (the user only: refused in an agent's tab). --title and --body: the PR's (else gh's --fill, from the commits); --draft: a draft PR; --base: the PR's base branch; --files: only those changed files are committed (paths in the worktree, comma-separated), the rest stay uncommitted. Before the commit it looks for token-shaped strings (API keys, private keys, passwords in URLs) in the lines it adds: found, it prints each file, line and the match masked, and exits 1; leave the file out (--files), or --allow-secrets ships it anyway (the user only: refused in an agent's tab). A branch that added or changed a git hook Ship would run (.husky, a core.hooksPath in the worktree) stops it the same way, the files named; --allow-hooks runs them, --no-hooks ships without running any (the user only). The PR's body ends with what the last Done check ran when it checked what ships (## Checked by Laki: each script, pass or fail and how long, the second opinion's verdict, what it touched); --proof adds it also when the branch changed since (then it says only that), --no-proof leaves it out. A workspace started from an issue of the repo its PR goes to (laki new --issue): the body ends with Closes #<n>, so the merge closes it; --no-close leaves it out. --walk adds the Review tab's Walk through as a reading order ("## How to read this": its steps and their files), when one is kept for this diff; never asks Laki AI.

  laki ship a1b2 -m "Add CSV export"
  laki ship a1b2 -m "Add CSV export" --title "CSV export" --body "Adds Export ▾ › CSV" --draft
  laki ship a1b2 -m "Fix the parser" --files src/parse.ts,test/parse.test.ts
  laki ship a1b2 -m "Fix the parser" --reviewer octocat,acme/web

--reviewer: logins or org/team names asked to review. From an agent, only the repo's CODEOWNERS owners of its changes
(none given: all of them; GitHub only).

--update-body: the open PR's description in place of a new draft (as Ship's first: the task and the agent's last
answer; --body: yours), no commit or push. A description that isn't the one Laki wrote (someone edited it) stays:
both are printed, and --replace puts the new one there (the user only: refused in an agent's tab).

  laki ship a1b2 --update-body`,
  schedule: `A prompt for an agent at the times a line of English says, while the Mac is awake. A run the Mac slept
through runs once it wakes (--missed catchup, the default for at most 2 times a day; until --catch-until, else its next
time) or is skipped (--missed skip, every N minutes or hours). --only-if: commits (new ones on its base since its last
run), prs:failing|review|any (the project's open PRs), issues[:label] (new ones), limit:5h:50 or limit:week:30 (at least that % of its
profile's plan limit left, else it waits for the reset, once), cmd:"…" (yours, in the project's folder: exit 0 runs it;
never from an agent); what it found is {{check}} in the prompt. --check "<cmd>": your script first, in the project's
folder, 60 s at most: all it prints is {{check.output}} in the prompt (fenced, as data); nothing printed, or exit 78, is
nothing to do: no agent starts; another exit is a failed run. A project file it runs that changed since turns the task
off until you trust it in the app. --tz: --when's times in that zone (Europe/London, new york), wherever the Mac is. --notify: never, needs (when
it waits for you or fails: the default) or always (done too). laki schedule log shows how each run ended (◐ running,
✓ done, ◆ waiting, ✗ failed, – skipped); --json has its state, the agent's last line, PR, cost and diff. --where: new (a worktree each run), same (a worktree its first run makes, every run after
there), folder, folder-new, or a workspace id (its agent gets it). --fresh: a run into a workspace it shares
(same, folder, an id) starts a new agent tab there instead of telling the agent it has.
--base: the branch a new worktree starts off (new, and same's; gone when it runs: that run fails and says so).
--no-setup: each new worktree without the project's setup script (new, and same's).
{{DD-MM-YY}} in the name or prompt is the run's date. From an agent's tab it's saved off: on and run are the user's.
--on: instead of --when, a run on each GitHub event, read every few minutes: ci.failed (a CI run failing on --branch, its
main unset), pr.opened, pr.review (--branch: PRs into it), issue.opened (--label), push (to --branch); --by others|me;
comment: a comment on an issue or PR whose first line is /laki (--word fix: /laki fix), by your gh login or one of
--login's; its text after that fenced in the prompt, as data; on a PR its workspace is the PR's; --reply: the agent's
last answer posted back as a comment (by your gh) as the turn ends. Only you can add a --login.
{{event.title}}, {{event.url}}, {{event.number}}, {{event.branch}}, {{event.body}} in the prompt are its (the title and a webhook's body fenced, as data); at
least 30 minutes apart, 10 a day; a fork's PR is held until laki schedule release <run> (or Run it in the app).
--after: instead of --when, a run as another task's run ends done (its name or id; --any: however it ended), at once,
10 a day at most; --where parent goes on in that run's workspace. One project, no loops, 5 in a chain at most; archiving
or deleting a task others run after needs --force, and turns them off.
--keep-runs: a new workspace each run keeps its last N (5 unset, 0 all), older ones archived when they have nothing to
lose; --keep-empty: keep a run that changed nothing (else archived as it ends). --no-secrets: with Laki's window closed and its Keychain secrets locked, run without them (else it waits for them, and Needs you says so). A failure that may pass (the network, a
lock) is tried again 5 minutes on; an agent at its plan limit starts as it resets; 3 failures in a row turn it off.

  laki schedule add shop --when "weekdays at 9am" "Triage the new issues"
  laki schedule add shop --when "fridays at 5pm" --base release/2.0 "Backport this week's fixes"
  laki schedule add shop --when "every 2 hours from 9am to 6pm" --where a1b2 "Check CI"
  laki schedule add shop --at "*/20 9-17 * * 1-5" "Check the deploy queue"   # cron: minute hour day month weekday
  laki schedule add shop --when "weekdays at 7am" --only-if prs:failing "Fix the failing PRs: {{check}}"
  laki schedule add shop --when "weekdays at 9am" --tz America/New_York --check 'gh pr list --search "review-requested:@me"' "Review these: {{check.output}}"
  laki schedule add shop --on ci.failed --branch main "CI failed on main: {{event.url}}. Find why and open a PR with the fix"
  laki schedule add shop --after "Nightly deps" --where parent "Review what the last run changed"
  laki schedule skip a1b2                      # not this Friday: the one after runs
  laki schedule log`,
  alert: `An important card on the user's screen (bottom right, over every app and Space, until they close it), only
when they ask for one ("show me an important alert", "ask me with a Laki alert") or their instructions (CLAUDE.md,
AGENTS.md) say when; never for routine news (a PR reviewed, tests passing, a task done: Laki shows those itself).
Its text is Markdown: links open in the browser. With --choice (up to 6) it waits for
their pick and prints it; closed without one, or no answer in 30 minutes: exit 1 (give your shell tool its longest
timeout, as that's longer than most allow by default; MCP's laki_alert waits the same). Without choices it shows and returns.
--image: a PNG or JPEG, small on the card, the whole of it in Laki on a click. --progress: how far along it is, with a
few words. --note: the pick may come with words of theirs, printed on the line after it.

  laki alert "Tests pass on fix-login" --title "Ready"
  laki alert "The new header: keep it?" --image shots/header.png --choice Keep --choice "Change it" --note
  laki alert "Deploy to production now?" --choice Deploy --choice "Not yet"`,
  notice: `A card for the user inside Laki's window (bottom right, over whatever page is open, until they close it; kept
while the app is closed, it shows when it opens): news they should see in Laki but not worth a card over every app,
such as a message about another session. --to names that session (<workspace>[/<tab>] or @name; default yours): the
card's Open goes there. With --choice (up to 6) it waits for their pick and prints it, as laki alert does (exit 1:
closed or no answer in 30 minutes; MCP's laki_alert with where window waits the same). Without choices it shows and returns.

  laki notice "fix-login is ready for review" --to fix-login
  laki notice "The API changed under fix-login: rebase it?" --to @api --choice Rebase --choice Later`,
  remind: `A reminder for the user on Laki's calendar (Calendar), only when they ask for one. --ws . ties it to
this workspace. Words that repeat (every, daily, weekdays, mondays) make it ring each time. --important, when the user
says it matters: it rings as a card on screen, over every app, until they close it.

  laki remind "tomorrow at 9am" Check the deploy --ws .
  laki remind "every weekday at 9:30" Standup
  laki remind "in 30m" Call the bank --important`,
  flow: `Workflows: graphs of blocks Laki runs for a task, each run in a workspace of its own, or one you
have (--ws; . is this tab's, the project then its). --dry says what a PR, approve or merge would do instead of doing it.
--set gives one of its Start's inputs (inputs: in the file), again for each; the ones without a default are needed.
check reads workflow files as Laki would and names each problem (a repo's hook or CI: it needs no daemon). One an agent
wrote runs only from its editor in Laki until the user saves it there; a repo's (.laki/workflows) starts for an agent, an
event or a schedule only once the user allows it as it is. answer is the user's (refused in an agent's tab). With Bots on, a
bot: block asks one of your bots (its answer is {{steps.<id>.answer}}); a run a bot starts tells it at its end and questions.

  laki flow ls
  laki flow run review-pr shop "Review PR #118" --dry
  laki flow run fix-ci "Fix the failing check" --ws .
  laki flow run fix-ci --event --ws . --dry
  laki flow run fix-issue shop "Fix it" --set issue=1423 --set base=main
  laki flow run fix-ci shop --simulate --answer test=fail --answer test=fail --answer test=ok
  laki flow check .laki/workflows/ship.md`,
  widget: `Extensions (widgets): small live pages in the sidebar, bars and rail. An agent may list, check, render and use
their tools, and change where one shows and its settings (laki widget set; not a secret, its source or network
access); turning one on is the user's. Places: side, top, status, rail, foot, more (the foot's ⋯ menu), desk, panel,
row, turn (per workspace), none (in the background). To make one, use the laki-widget skill (/laki:extension in Laki's
Claude Code tabs).

  laki widget set prs --place desk --size 3x2      a tile on My Desk, 3 cells across, 2 down
  laki widget set prs --every 10 repo=acme/api      fetch every 10 minutes, its repo setting
  laki widget tools                             what the user's extensions let you do, each tool's input
  laki widget tool <id> <action> '{"query":"…"}'   in a tab, for its workspace (elsewhere: --ws <ws>, as widget tools); Laki may ask the user first
                                                a listed p1.audit.check (a repo's: p1 is its project) is laki widget tool p1.audit check
  laki widget check <id>`,
  bot: `Your bots (Labs: Settings › General › Pages, with Laki AI on): named assistants you give tasks to. Each runs on a
backend of Laki AI's (laki backends), starts workspaces and follows the work. A message from an agent's tab is that
workspace's request, never the user's word. Its level, folders, sites, vault and Never ask are set in the app.

  laki bot new Reviewer --about "Reviews web's open PRs" --backend claude
  laki bot ask Reviewer "look at web's open PRs"
  laki bot routines Reviewer`,
  backends: `Laki AI's backends, a row per choice: OpenRouter, Your endpoint, and each agent's CLI and profile (claude -p,
codex exec, Grok, Antigravity and OpenCode over ACP; Pi can't: no MCP). test asks one a short question.

  laki backends
  laki backends test preset:work`,
  ai: `Asks Laki AI (Settings › AI) to work Laki for you, as the user would ask it in the app.

  laki ai "what are my agents doing?"`,
  mcp: `Laki as an MCP server over stdio (JSON-RPC, a message per line): its state, a new workspace, a message to an
agent, a tab's screen, a diff, scheduled tasks and more; none that deletes, archives or ships. It lists its core tools
and laki_more, which adds a group (sessions, prs, schedule, widgets, specs, flows, memory, browser, settings) to the
list (a client that keeps its first list can still call any tool by its name). --all (or LAKI_MCP_ALL=1) lists every one.
Resources: laki://ws/<id>/diff and …/plan, laki://project/<id>/memory (in a Laki tab, its own workspace's; else every one).
Prompts: your prompt templates, each {{variable}} an argument, filled as the new-workspace page fills them.

  claude mcp add laki -- laki mcp
  claude mcp add laki -- laki mcp --all`,
}

// laki help <command> [sub]: that command's lines of USAGE (with the lines under each) and its HELP; null: no such
// command. A sub narrows them to its own lines (laki help widget new), else all of the command's
export function helpFor(cmd: string, sub?: string, more = true): string | null {
  const w = reEsc(cmd)
  const re = (at: string) => new RegExp(`${at}${w}([ |]|$)`)
  const blocks: string[][] = []
  for (const l of USAGE.split('\n').slice(2)) {
    if (/^  laki /.test(l)) blocks.push([l])
    else if (/^ {6,}\S/.test(l) && blocks.length) blocks.at(-1)!.push(l)
    else blocks.push([l]) // --json: matches nothing
  }
  // its own lines (laki <cmd>), else the ones it's an alternative on (laki rm <ws> | archive <ws>)
  const head = (b: string[]) => b[0].split(/(?<=\S) {2,}/)[0] // the command, not what it does (| stop it)
  const own = blocks.filter(b => re('^  laki ').test(head(b)))
  const mine = own.length ? own : blocks.filter(b => re('\\| ').test(head(b)))
  const tail = more && Object.hasOwn(HELP, cmd) ? HELP[cmd] : '' // not an inherited key (constructor); more false: its lines of USAGE only (A6)
  if (!mine.length && !tail) return null
  const narrow = sub && mine.filter(b => new RegExp(`^  laki ${w} (\\S*\\|)?${reEsc(sub)}([ |]|$)`).test(head(b)))
  return [...(narrow && narrow.length ? narrow : mine).flat(), ...(tail ? ['', tail] : [])].join('\n')
}
