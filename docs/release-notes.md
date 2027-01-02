<!-- Laki's release notes, shown in Settings › Release notes. Newest first. Each user-visible addition: a line under
"## Next" (add that heading above the newest version if it isn't there). `npm run dmg` turns "## Next" into the
version it builds, with the date. A version's first three lines are its What's new card after an update (U13): put
the biggest first, and end a line with `[Try it](laki://…)` to give it a Try button there. -->

## Next

- A terminal whose program asks you something (*Publish? [y/N]*, *(yes/no)*, a password) shows as waiting for you: its badge, a notification, the phone, Needs you with *Yes* and *No*, and the bot that waits on it. Yes and No are typed only at your click, and only while that line is still the last one; a password is typed in the terminal.
- A bot that asked another for something no longer hears “isn't done: its workspace was archived” after it got the result, as an answer, a message or a *Done:* on any line. One whose PR merged says so instead, and work archived with nothing delivered is still said once.
- Plan limits no longer say *~22 min left* of a week at 41%: a window's pace is what's used beside the part of it that passed (*5% in reserve · lasts until reset*), and *Runs out in 45 min* shows only when it would be full before its reset.
- A bot can merge and archive its own workspaces also when another bot asks: tick *Also when another bot asks* in its Settings › Permissions › *On its own work* (off until you do). Never a PR with failing or running checks, never an archive that would lose files, and each is in its Activity with who asked. A bot that won't merge a PR without checks says where you can allow it.
- Adding a project in a folder that iCloud Drive, Dropbox, Google Drive or OneDrive syncs asks first: syncing can rename or remove files git needs. *Add anyway* adds it; `laki project add` and `laki doctor` say it too.
- While you were away and the daily summary in Telegram or Slack count what a bot's workspaces spent, not only its own calls: the same dollars as its *Spend a day*. *~* marks a guess.
- A server that stops answering mid-call no longer holds your app's bot webhooks, Telegram, a bot's HTTP tools or dictation until Laki restarts: each call's time limit now always ends it.
- A bot that waits on several agents together no longer loses the first ones' results when more than 20 other updates pile up while it's paused, resting or at its limit.
- A chat you come back to opens where the agent's new words begin, under a *New* line, not at the end of a long answer. *Latest* goes to the end; a short answer opens there as before.
- *Go back* brings your data back also when Laki's background process was slow to answer or was told to stop twice; before, it quietly kept today's. On Linux the process stops before the app is swapped, and one that won't stop says so and swaps nothing.
- Restore, Delete and the trash's own cleaning no longer cross on one workspace: the second says the first is still at work, so its uncommitted files can't be lost between them. A crash in the middle of a delete leaves the workspace in the trash.
- A workspace you give to a bot, or one bot gives to another, now counts toward that bot's *Spend a day* and month from then on, and is held by that bot's limit, not by the one that started it. Taken back, it's let go. A workspace its bot's day holds has *Raise $5 and continue* in Needs you.
- Install an extension from GitHub (`owner/repo#tag:folder`), a Git URL or a bundle: Settings › Extensions › *New ▾* › *Install…*, or `laki widget install`. It stays off until you've seen what it runs. Its *Manage ▾* has *Check for update*, which shows the diff before it's on again, and *Export bundle…* to share one.
- An extension can read an API that wants a token with no script: its URL source takes a method, headers (a secret setting fills them in), a body for GraphQL and the part of the answer to keep. The token goes to that host only and never shows in an error, a log or the sheet.
- Someone else's extension (a repo's, an installed one, one an agent linked) now runs in a sandbox: its commands can't read your keys, sign-ins, browsers or Laki's data, and write only in its own folder and temp files. One that needs *gh* says so in its `needs` and gets your GitHub sign-in; one that changes your code, or runs `laki`, `open` or `osascript`, needs *Sandbox* off on its page. Yours run as before.
- An MCP server at a URL can have a *Bearer token* or *Custom headers* (Linear, Sentry, Context7…): Settings › Agents & profiles › MCP servers, or a project's. Their values are kept in the Keychain, shown as •••, and given to Claude Code, Codex and OpenCode out of sight. *Import from your agents…* brings in the servers that have them too.

## 0.122.0 · Jan 2, 2027

- A restore cut off by a power cut ends as Laki starts again: taken back or finished, never half of two days, with a notice. The day's copies of state.json from before it go aside with the rest.
- Ship's own title and description come from the branch: the workspace's name or the commit's subject, the list of commits and the diff's size. Never from the chat, so a compacted session's recap can't land in a public PR.
- Work brought back from a backup asks which folder it goes to when two clones of the repository are here, and each entry opens the commit it was made from (`laki restore --work --to 1=web`).
- An answer Laki owes GitHub (a `/laki` comment's) or your app (a bot's, to its webhook) survives a minute without network and a restart: tried again for a day, never posted twice. One GitHub won't take says so on its run, with *Post it* and *Copy*.
- A project on a network disk that stopped answering no longer freezes Laki: what was last known of it stays, it says since when, and the rest goes on. A new workspace or a yes to its `.laki.json` waits for the disk.
- After a restore on another Mac, Laki names the bots' secrets that aren't there, and a bot's Vault says which have no value (*Add…*), which are locked, and which the Keychain didn't answer for.
- A workspace Laki was making as the Mac died or Laki was killed is no longer lost with its task: Needs you shows it with its prompt, *Finish* makes it again, *Remove* clears what was half made.
- A file's size reads the same everywhere: bytes under 1 KB, whole KB, then MB with one digit.
- What a bot's vault secret was sent to has a log of its own, a click on its row: when, where and the answer, for 180 days, no longer pushed out by the bot's other activity.
- Turning a changed repo extension on again starts with what changed since your last yes: a diff of each file, and the commands, events, actions, gates and sites that are new. The rest is a click away.
- An extension that only works in the background, or has a notification, says once when it stopped working (after three failures in a row), and its *Runs* are still there after Laki restarts.
- A PDF, a video or a sound put in a spec is a row with its name and size, and a click opens it in Laki; other files open in Quick Look.
- In Telegram you can ask several bots at once: a message to one that is busy waits in its line, with *Take back*.
- A button on a pushed question still works after Laki restarts, as long as the agent still asks the same; one that moved on says so.
- A bot that asks you counts and shows where an agent does: the Dock, the menu bar and its Inbox (its options answer there), and a bubble.
- A task on GitHub's events hears every review, PR, issue and failed CI run since its last look, not just the newest ones; past 150 its run log says so.
- A bot's routine that needs a secret of its vault waits while it's locked (Laki's window closed) and runs once as you open Laki, instead of failing.
- An opened step in a bot's chat says what it did (*Ran: run the tests*, *Read: notes.md*), never the command, a path or a secret, and never on a phone. Settings › AI turns it off.
- A PDF in Artifacts takes the whole window, with its pages at the side, *Fit page* (9) and a page by its number (G).
- Bird view has the Board's filter (a project, words), and both keep your words and, on Back, the place you stood.
- A Markdown or Word artifact shown big is a centered page with its headings beside it.
- A failing check's log opens at its first error, whole and in its colors: F8 to the next, ⌘F in it, and a file it names opens at its line.
- Compare shows each racer's check, time and cost, and the files only it changed, each with its diff.
- Fix failing CI re-runs a job once by itself when its runner, the network or a known flaky test failed it, and wakes the agent only if it fails again.
- A branch that conflicts with its base only in a lock file is merged by Laki itself: it makes the lock file again, with an Undo, and asks the agent only when that fails.
- The Reader shows how far a long MCP call is, when its server says so.
- Sign out of one MCP server, beside its Sign in and in What it sees: the agent's own logout, after a confirm.
- An ended workflow run has Follow up: it opens its agent's own chat with a line of how the run ended in the box, and starts no new run.
- An extension can keep a short history of its numbers (widget.json's `history`) and draw it, with no store of its own; the chart starter does.
- A bot's Limits (and laki bot cost --by) show what its last 7 days went on: your messages, routines, events, wake-ups, and the wake-ups that found nothing new.

## 0.121.0 · Jan 1, 2027

- Short `laki` commands (*rename*, *memory*, *send*…), the ones agents run all day, load a third of the code they did: workflows, extensions and the MCP server are read only by the commands that use them.
- The window opens with less to load: About, the first look round, *Add project*, the imports of chats and worktrees and the sidebar's video are read as you open them.
- A `laki` command or an agent's tool that needs one list (your bots, your extensions) gets that list, not all of Laki's state.
- A bot can wait for a shell's command (*exit 1, after 12 min*) and for a release from Laki, a line at each stage, instead of checking the screen on a timer: it takes no turn until then.
- Glance uses the page's whole width: as many columns of cards as fit, with no holes between them, and more of each card's text. Its icon has a dot when something is new, no number.
- The start-up screen has no spinner: dots and a few thin lines drift behind Laki's mark, in every theme, and stand still with Reduce motion.
- *Hide secret-looking variables from agents* covers the shells an agent or a bot opens too (yours keep them), more names (a TOKEN, SECRET, PASSWORD or CREDENTIAL anywhere in one), and shows •••• for their values in a screen, a log or a check's output Laki hands an agent. A project's *Let through* names the ones its agents still get.
- Laki AI and a bot no longer call a shell busy after its command ended while no window looked; when one is, they name the program in front.
- A page in Browsers that crashed or ran out of memory says so, with *Reload* back to its address, instead of a blank page.
- *Never switch* on an account (Settings › Agents & profiles): Auto fallback leaves its chats there at a plan limit or signed out, says why, moves none to it, and the agents such a chat starts stay on it.
- A bot can take back its own card you haven't answered, or put a newer one in its place, so an old question no longer holds up the next; the old card stays in the chat, its buttons off.
- Settings says when a project's `AGENTS.md` is longer than Codex reads (32 KB, or your own limit), with the first heading it never sees and a prompt to shorten it.
- Dictation that couldn't be written down keeps its recording: *Retry*, *Save recording*, or *Use this Mac* when a local Whisper is there. In memory only, until you dismiss it.
- What an agent sees and `laki skills audit` say when two agents' copies of a skill differ; *Compare* shows what, with keys masked.
- ⌘F in a diff or a chat marks every match beside the scrollbar; click a mark to go there.
- *New project* says when the folder would sit inside another git repository.
- *Second opinion* takes up to five things to check, a line each: every one comes back with a conclusion or *Not verified*.
- A scheduled run's agent can say it couldn't do the task (`laki schedule fail "why"`, or its tool): the run ends failed with the reason, and tasks waiting for its success don't start.
- The menu bar's Go has *Workflows* and *Notes* while they're on, and `laki://workflows` and `laki://notes` open them.
- A bot's vault secret that its site refuses, or that ends within 14 days (*Ends*, optional), is a row in Needs attention with *Replace*, and the bot stops trying it.
- A bot's task can have a time it's due by: Laki wakes the bot a day before, and an overdue one is red in Tasks and in Needs you with *Move…*, *I'll wait* and *Done*.
- In a long chat a bot's wake-ups run on a summary and its last messages, not the whole chat (Settings › Runs with turns it off), and each shows its tokens and price.
- An error in an extension's page shows: a red dot on its tile, its line in Check and the log; Check finds syntax errors without running the page.
- An extension can ask for a folder, a project or a branch: you pick it from macOS's dialog or a list, and its fetch gets the full path.
- Merging a PR shows the commit it leaves in the base, made from the PR's description, to change before you merge.
- Shell tabs mark their commands with nothing to set up (zsh, bash, fish): a bar beside each, red when it failed. Settings › Terminal › Shell turns it off.
- A workspace you come back to after a day says where you left off: what you asked, what it did, what came since, and its next step. Also `laki recap <ws>`.
- The Files tab works from the keyboard as a tree: arrows move, open and close folders, ⏎ opens, ⌘⏎ opens in the editor, Tab leaves it.
- The Files tab renames (F2), duplicates and deletes (⌘⌫) a file or folder; a delete has Undo.
- ⌘F finds words in an open spec, a bot's chat, Laki AI and a workflow run's page.
- In the workflow editor ⌘D duplicates the picked blocks with their links, and ⌘C and ⌘V take them to another workflow.
- In a narrow window the status bar puts what has no room under a ⋯ instead of cutting it; failing checks and conflicts always stay.

## 0.120.0 · Dec 31, 2026

- A workflow now waits when its first AI call reaches your daily spending cap, even while Laki is loading earlier calls.
- Update can offer to remove a leftover Git lock even when Git only says “Unable to write index.”
- A card that asks *Run this in …?* runs one way only: *Yes, run it*, in the tab it names (its command has no *▷ Run* any more), and the same command isn't started in a second shell while the first still runs.
- A shared MCP server's descriptions reach agents without hidden characters (a sentence only the model would read): Settings names the tool and how many went, and a bot's *Test* says it too.
- A bot sees both ends of a long command output (the first error and the summary), how much is left out between them and the file with all of it, instead of the last part alone.
- `/secret` takes a 1Password reference (`op://Work/Stripe/key`): Laki reads it once with 1Password's `op` and its Touch ID, into the file only you and the agent can read, with no copy through the clipboard.
- Several keys pasted into a prompt box are looked at one by one: a chip each, its value masked; a click or Delete on one leaves it in the prompt (an example from a doc), and *Pass 2 as secrets* takes the rest.
- ⌥⌘S puts what's in the Reader's box or a bot's aside (its words, quote and pictures), so you can ask something short first; the chip over the box, or ⌥⌘S in the empty box, takes it back. The last ten per workspace and bot are kept, over a restart too.
- *Forward* on an answer in the Reader (or *Another agent or bot…* on a selection, ⌥ held) puts it in another agent's box or a bot's, signed with where it's from and marked as another's words; ⌥-click sends it at once.
- `#` in a bot's box finds the issues and pull requests of its projects, and the Issue tab has *Send to bot ›*: the bot's chat opens with the title and link in its box.
- What a bot sends to your phone shows in its chat too, where it sent it: the picture or video, any other file with *Open*, its words and where it went.
- A browser page you lent to an agent shows it: a pointer in place of the globe on its sidebar row, with whose it is and till when, *Take back* in the row's menu, a thin frame over the page, and one question before you close it.
- Settings › Terminal › *A localhost link clicked*: a dev server's link in a terminal can open in Laki's own browser, in the page that shows it already; ⌘⌥-click goes the other way, and a right click on any link offers both. Off until you pick it.
- Settings › Appearance: hold ⌥ over a theme to see the one you use now, let go to see it again; a theme in keyboard focus is shown on the window too, and nothing is saved until you click.
- A misspelled key, a wrong value or broken JSON in a repo's `.laki.json` is said in the project's settings (*setUp: no such key (did you mean setup?)*, or the line), and `docs/laki.schema.json` lets your editor complete its keys.
- Telegram: messages you sent while the Mac slept aren't lost: one answer lists them with *Send now* (each once, in order) and *Drop*. Laki never sends them by itself, and an old `/new` or `/stop` is only named.
- Telegram: an album of photos reaches your agent, bot or Laki AI as one message with all its pictures and the words once; a picture that can't be read is named and the rest go on.
- Telegram's `/status` and Slack's status say which bots ask you something and what, and `/bots` says each one's state, for how long, and what it spent of its limit today.
- Settings › Notifications › *Daily summary of bots* (off until you set it): once a day, at your time, one Telegram or Slack message says what each bot did, what failed and who waits for you.
- Calendar: a reminder moves to another day by a drag or ⌥← ⌥→ (its hour stays, with *Undo*), and a click on its words opens it to change the text, time, workspace or *Important*.
- Settings › General › *Inbox from any app* (⌥⌘I suggested, off until you turn it on): the menu bar's Inbox opens over whatever you're in, with the keyboard in it, and Esc puts you back.
- Toggles and one-of-several switches (*Branch* / *Uncommitted*, *Week* / *Month*, filters, pages) say what's on to VoiceOver, and ← → pick along a switch.
- A shell tab scrolled into a long output keeps its command at the top, with its exit code and time; a click goes back to it (Settings › Terminal › *Keep the command in view*).
- Frosted: the sidebar's extension tiles are glass cards with gaps between them, as My Desk's.
- Frosted: the Calendar's days are glass tiles, today's with a ring in the accent.
- `laki mcp` no longer lists a workspace's shared facts to a trusted client that can't read them.
- `laki wait @review` (and `laki_wait`) waits for the agent by its @name, alone or beside workspaces.
- A bot task's board of facts outlives its workspaces: the next one reads it. With none left it goes 30 days after its bot last read it (the bot is told first), or with *Clear* on the bot's page.
- A race's agents all start from the same commit, even if something is merged while their worktrees are made; Compare says which, and warns of an older race whose starts differ.
- *Suggest* in a diff comment's box writes a GitHub suggestion with the lines you're on; sent to an agent, it reads *Replace lines 12-14 of src/a.ts with:* and the code.
- Dependency folders are cloned into a new worktree at once on a Mac: under a second for 28,000 files, where it took about four.
- The laki-specs skill tells agents which command ticks a step: `laki spec done` for a Spec sent to their workspace, `laki plan edit` for a page of the project.
- Extensions: a tile with a page of its own no longer stays empty now and then after two updates in a moment.

## 0.119.0 · Dec 31, 2026

- Glance (Labs, off until you turn it on in Settings › General › Pages): one page of cards your bots and agents keep, so you see what is new without reading every chat. They write one with `laki_glance` or `laki glance put`, the same key updates it, and steps you tick there come back to them. [Try it](laki://settings/general?spot=Pages)
- A workspace's changes no longer count what others merged when your local `main` is behind `origin/main`: Changes, Commits, the diff size, Review and Ship all count from origin's, and from its pull request's own base when that is another branch (a base you pick yourself still wins).
- A bot hears that what it asked another for *isn't done* once for each reason, not every time it asks about that workspace again, and can put the line off; equal updates waiting for a bot are one, so its next turn isn't spent on repeats.
- An agent whose turn is over while its background tasks still run keeps its spinner and says *Working in the background*, with *Wait for background work* on or off, and past 20 minutes too.
- Your press on a bot's question always gets there: while the bot works on something else it waits its turn (a restart keeps it), and when its model refuses the turn (a usage limit, no network) the question opens again and says why, instead of looking answered.
- A bot's batch no longer keeps a step *failed* when its agent works after all (it started late, you told it to go on, or a new tab took a closed one's place): the step runs again on that agent, nothing is started twice, and its row says what its agent does and why it had failed.
- A spend cap no longer cuts an agent off in the middle of a turn: the turn at work ends, the next one waits, and it goes by itself as the 10 minutes pass or the day turns. The tab says which cap holds it, with *Raise the limit*. Settings › Notifications › *Stop a turn at its cap* brings the hard stop back; a bot's own Spend a day and month still stop its turns.
- A bot reads any pull request of its projects by its number (*how is #12 doing?*): its state, checks, open review threads, what it changes and its base branch's CI. Laki's own gh asks, read only; the bot never has your GitHub sign-in.
- When this Mac loses the network, agents wait for it: what you send stays in the tab's queue, a turn the outage broke goes on by itself as the network is back, and a bot's batch or a scheduled run no longer counts it as a failure. The tab says *This Mac is offline*.
- A bot at *Ask me* may run commands that only read without asking you each time: *Read-only commands without asking* in its Settings › Permissions, off until you turn it on. Laki checks the whole command against a short list (ls, cat, grep, du, ps…), inside the bot's folders and projects, masks keys in the output and logs each one in Activity; anything else still asks. A bot also sees this Mac's busiest processes, by name.
- A bot's chat can live in a window of its own over every app: its ⋯ › *Detach*, or drag its row out of Laki. It hides while Laki shows that chat, and is back where you left it after a restart.
- The quick bar's chip opens a list of everywhere it can send: a new workspace in any project, your agents (the ones that wait first) and Laki AI; ↓ in the empty box opens it too, and `@name` finds a project.
- Extensions: a tool an agent calls can be allowed for a whole project (*Always in project …* beside *Always in <workspace>*), until its command or files change; Settings › Extensions lists it with *Revoke*. Only Laki's window gives it, never the phone or an agent.
- Extensions: an event an extension's full queue drops is said: `laki widget events` shows *dropped by <id> (queue full)*, and its page and Settings › Extensions say how many today.
- The Reader: a jump from Search chats reaches a message however far up it is (it reads back to it by itself, *Going to 3 Dec…*), and ⌘F has *Search earlier* when only the newest part of a long chat is read.
- Prompt history (↑ in an empty box) searches every prompt whole, not its first line: a match far in shows the piece around it.
- New workspace: a project with no workspace yet offers three safe first tasks (*Explain this project*, *Fix one small thing*, *Add one test*); a click only fills the box.
- Extensions: one that talks too much can be quieted: *Its notifications* in its settings, On, Toast only (in Laki's window, nothing over other apps) or Off. An agent can't change it.
- Extensions: *2 minutes ago*, a deploy's or a row's time and a countdown stay true between fetches; a `widget.html` gets the same with `data-ago`.
- My Desk: ⌘Z takes back the last change of its layout (a tile moved or resized, a tab removed with its tiles in their cells), ⇧⌘Z does it again; *Take it off My Desk* has *Undo*.
- Extensions: one that only runs in the background, or has notifications, can be *Always on* (its settings › Updates, off by default): it fetches with Laki's window closed too, every 5 minutes at most, and still tells you.
- Extensions: an action can have a `lock`, so two agents never deploy or merge at the same time: the second waits its turn, a sixth in line is told who runs. The checker suggests it.
- `laki widget tools` takes `--ws <ws>`, as `laki widget tool` does, so a repo's tools are listed from anywhere, and an unknown workspace is an error; `laki_extension_call` runs a repo's tool by its listed id.
- `laki widget dev` says what the checker finds as you save, each problem once, and *✓ checks out* when the last is gone; no fetch is run for it.
- When a Done check or *Fix failing CI* gives up after its tries, *Try with Opus · high* gives it one turn on a stronger model (or more effort) with what failed, then goes back; with nothing stronger, *Fresh eyes* opens another agent with the same text as a draft.
- `laki ask` hears an answer with the same words as the one before (*Yes*, *Done*) at once, instead of waiting for its time limit or saying no reply came.
- An agent several bots wait on can tell one of them alone, files too: `laki bot tell --to <bot>`, or `to` in `laki_tell_bot`.
- An agent's long inbox comes 20 messages at a time, and only those it got are marked read, so none is lost; `laki inbox show <id>` (`id` in `laki_inbox`) reads any of them again, `--all --before <id>` goes further back.
- An agent can ask one of your bots and get its answer as the tool's result (`laki_ask_bot`, as `laki bot ask` in a terminal): a busy bot says it's queued, so the question isn't asked twice.

## 0.118.0 · Dec 30, 2026

- A workspace that needs no pull request: *Never attach a PR* in its ⋯ and right-click menus (Pull request ›). Its PR goes, none comes back by a push, `laki pr` or its agent's words, and GitHub isn't asked about it; *Attach PRs again* undoes it, its PR switches as they were.
- A button in a chat whose words aren't its label shows the whole message right under it, hidden characters too, with *Send* and *Edit*: before, a click only put it in the box below. The Reader's buttons do the same instead of sending at once.
- Laki on your phone or another computer over your own Wi-Fi, with no tunnel and no internet: Settings › Remote access › *Local network* shows an address, a QR and a PIN, new each start, over HTTPS only. Off until you start it; *Stop*, a restart or leaving the network closes it.
- *Keep the Mac awake while agents work* holds for a bot's turn, Laki AI's, a bot's background command and a workflow that computes too, not only an agent's tab; *When everything is done* waits for them as well.
- An extension's button in the studio's *Sample*, and on My Desk while it's off, shows the sample's words, not the live count, and a click does nothing.
- A bot that waits for a pull request, a release or a workspace hears how it stands at its deadline, looked at then: one merged a minute before is *merged*, not *not yet*. When Laki can't look for an hour (gh signed out, a repo gone), the bot is told once with why, and its Tasks tab says so.
- A bot's *Goes with release-2 at 10:00* no longer goes with it the second the Mac wakes: when that time passed while the Mac slept or Laki wasn't running, you get ten minutes more first, and the card says why.
- A bot on Codex, an older Claude Code or Your endpoint stops at its *Spend a day* in the middle of a turn too, with *Add $5 today and go on*, not only between turns.
- A bot's question in Slack takes your tap after Laki restarts or updates; a tap on one that's no longer open says *That question moved on* instead of nothing.
- An extension's page gets the network of the sites you name, not all of the web: *Network access* (Settings › Extensions) is *Off*, *These sites* or *All https sites*.
- A message you set for a time (*Send a message later…*) isn't typed when Laki finds it over an hour late, after the Mac slept or Laki was off: *Needs you* asks, with *Send now* and *Drop it*.
- An extension's script and its buttons can write its store at the same moment: neither loses what the other saved.
- An extension that shows a workspace's diff sees an edit that leaves the number of lines as it was, within a minute.
- With several extensions in one linked folder, saving one fetches that one again, not its neighbours.
- *Archived workspaces* (⌘K, or *Archived · N* at the foot of the sidebar): all of them, whatever the project, with a search (*#412* too), *Merged* and *Expiring soon*, and Restore or Delete for one or several at once.
- Git stopped halfway (sleep, a restart) leaves a lock file that fails every Ship, Update and commit after: Laki now says so in plain words, with *Remove lock and try again*. One a running git holds is named and never removed.
- An extension's AI source can say what its answer has to look like (*Its answer's shape*, a JSON Schema; `schema` in widget.json): an answer that doesn't fit leaves the last good data and says where it went wrong.
- A bot's question that goes with a choice of its own by a time says so on your phone too, in a push, Telegram and Slack: *No answer by 10:00: it goes with “release-2”*, with *Wait for me*; the message then says what it went with.
- A workflow run keeps the pull request or issue it's about: *PR #412* on its row, a filter over Runs that finds *#412*, and a line of its runs on the workspace's Issue panel.
- Two bots that ask each other and wait no longer both sit for ten minutes: the second is told at once that the first waits for its answer, and its own message still arrives.
- A Telegram message is acted on once, also when Laki restarts just as it came: it used to go to the agent or the bot a second time.
- Agents that share a board of facts no longer write over each other's unread: who set what and when comes back instead (`--replace` does it anyway), and `laki shared set <key> <value> --if-free` claims a piece of work for one of them.
- A bot's *About*, *Instructions* and *Goal* can be put back: *Undo* as they save, and *History* under each with the last 10.
- *New bot* asks for its *Projects* and *Spend a day* too, so a bot is made with its limits instead of being given them later.
- Ship's commit message has room for a description (⏎, or *Add a description*), and it and the PR's title count their characters: yellow past 72, where GitHub cuts them.
- Artifacts can be deleted in Laki: *Delete* in an artifact's menu, ⌘⌫ on a card or the one shown big, several at once in *Larger* (⌘-click, ⇧-click), always with *Undo*.
- When an agent rewrites what an extension of yours runs, or makes a new one, Laki says so: *an agent in fix-login changed what it runs: off until you look*. The tile no longer just disappears.
- Code in your own messages is drawn as code in the Reader: a block with its colors and *Copy*, and `code` in a line. Everything else stays as you typed it.
- As Laki's window opens, or on *Reload*, extensions fetch four at a time instead of all at once: the window is quick to use, and GitHub's limit isn't spent in a burst. *Fetch now* doesn't wait.
- Extensions, workflows and `laki events` hear when a Claude Code, Cursor or ACP agent's turn begins: `turn.start`, with the start of its prompt.
- Each agent's hook and each `laki` command starts about 7 ms sooner: Node's web client, which they don't use, isn't loaded.
- Laki's window loads 24 KB less before it first draws: the models' prices and the bots' starters come after.
- With many projects, Laki asks the disk less: what it shows of each project's folder is read every 2 seconds, not at each change. `laki doctor` says how often the window's picture is put together, and how long it takes.
- Settings › Release notes opens at once: the five newest versions, *Show older* for more.

## 0.117.0 · Dec 29, 2026

- A pull request from a fork opens without running your setup script and without your `.env` or its submodules: its code would run as you. A strip says so; *Run setup…* first shows the command, the files it copies and what the pull request changed of what runs, and only you can let it.
- Idle agents can sleep after 5 or 10 minutes (Settings › Resources › *Sleep idle agents after*), and do so on time while you're away from the Mac too.
- *▷ Run* on a command in a chat types it where the message points: the workspace or shell linked just before it, not the one open behind the chat, and the button names it (*▷ Run in fix-login*).
- A pull request that asks for your review looks like every other card in *Needs you*, in each theme, and the heading counts it.
- *While you were away* in Bots closes a line or a bot at a time: its ✕, there on hover and by Tab; what you closed doesn't come back.
- Laki frees memory when the Mac is short on it: idle agents sleep after 10 minutes, and at a critical level one by one, the longest unused first (not with *Sleep idle agents after* on Never). *Low memory mode* (Settings › Resources) does it always, puts one whose pull request merged to sleep at once and keeps at most 8 agents up on a 16 GB Mac. *Sleep all idle agents* is there and in the memory warning's menu.
- Settings › Resources has *Sleep* for every agent Laki can put to sleep, not only Claude and Codex; none sleeps by itself with a line you typed and didn't send.
- Every branch at a glance: *Branches behind their base…* (⌘K, the ↓ in the status bar, the sidebar's filter), `laki branches` and an agent's `laki_branches` show each session against its base after one fetch, with its conflicts, PR and agents. *Update all* merges the clean ones without an agent, asks one only where it conflicts, and skips those at work or with uncommitted files, saying why. Nothing is pushed.
- A bot can ask and say what it does by itself: *Goes with release-2 at 10:00* on its question, with *Wait for me*. No answer by then and it goes on with that, once; *Change* sends your pick after. Only for small questions: a merge, a delete, money, a secret or a permission still waits for your Yes.
- A bot's command that takes over 5 minutes is no longer stopped: it goes on in the background, the bot gets what it printed so far, and Laki tells it when the command ends (*Went on in the background* in its Activity, Stop in its strip). A very long output keeps its last part and the command's real exit code.
- Spend limits are off until you turn them on: the 10-minute one no longer starts at $15 (one you set stays as it is). A turn a limit stopped says so in its tab: which limit and how much was spent, with *Continue*, *Remove limit* and *Change*; a bot's *Spend a day* too.
- A turn Laki stopped for any other reason says who and why in its tab: a scheduled task's time limit, a workflow, a bot, Laki AI, another agent's message, *Stop all agents*.
- *Reviews for you* in Needs you is off until you turn it on: Settings › Notifications › *Reviews for you*. Off, there's no section, nothing of it is counted and Laki doesn't ask GitHub for it.
- Two bots no longer take the same issue: a bot that asks for a workspace for one that's worked on already, or that has an open pull request, is told where, whose and which PR, and may start a second only with a reason (in its Activity). The issue list of a prompt box says *in fix-login*. You start as many as you like.
- A bot's task that waits with nothing to bring it back reaches you when the bot's one reminder didn't help: a row in *Needs you* (and `laki next`) with *Ask it again*, *I'll wait* (a week) and *Close it*. One that waits on you is there on the third day. No phone push. In a bot's Tasks one waiting over a week says *stuck*.
- *While you were away* counts what your bots finished or failed in their threads too, each line with the thread's name (a click opens it, a closed one as well).
- A bot's Routines tab says how each routine's last run ended or why it was skipped, and why Laki turned one off, with *Turn on*. Under *When* it shows how Laki read the time and the next three runs.
- A bot that was off, or a Mac that was asleep, for over a week: it's told how many of its updates were too old to keep, and where its workspaces stand now, instead of nothing.
- Add a task to a bot's list yourself: a line above its Tasks with a priority, Enter adds it and stays for the next; the bot starts no turn for it.
- A bot's check-ins: *Check in now* on one, and *Add check-in* with when (*tomorrow 9am*, *in 30m*) and what to look at, in its Tasks tab.
- A shared MCP server that can't start or crashed is in Settings › Needs attention with its reason (secrets masked) until it works again, and says so on its own row.
- A Slack message Slack sends twice (a dropped connection) is acted on once, after a restart of Laki too.
- A step of a bot's batch that ends with nothing written and nothing said is no longer counted as done: it's asked for its result once, then it fails and you decide. The final step hears which results are only an agent's last words.
- A state.json with a broken list in it no longer keeps Laki from opening: it's set aside, the newest good daily copy is loaded and a notice says which part was wrong. Restore refuses a backup like that and changes nothing.
- A webhook refused because too many came, or in safe mode, is taken when its sender tries again: Laki remembers only the deliveries it took. A hook's row says how many were refused in the last hour, and why.
- When Laki couldn't copy your data before an update (a full disk, a failed copy), it says so once, with why and *Back up now*. Go back and `laki doctor` say that only the app would go back.
- A Backlog to-do on the Board is edited in place: click its text (or ⏎ on the card), ⌘⏎ saves. Its right click starts it with another agent or moves it to another project.
- The Ship sheet's Base is picked from a menu of branches, and one that isn't on the remote is said before anything is committed. Under Reviewers: the files' owners you took out and who you asked last, a click away.
- A picture opened in the Reader goes through all of the chat's pictures: ← → or the strip under it, with *2 of 6*, *Copy image* and, for an agent's file, *Show in Finder*.
- Usage's *Where it went*: a click on a workspace opens it with its spend, on a bot its *Spend & details*, on an archived one offers *Restore*.
- ⇧⌘] and ⇧⌘[ go to the next and the previous tab, round the ends (Window › Show Next Tab; Settings › Keys changes them).
- ⌘F in the full Review goes through every file with a match, past the first 40 too (*in 40 of 63 files*).
- An extension's shortcut that can't fire says so: *Check* names what has the key (Laki's own, a ⌘K command's, another extension), and Settings › Keys lists the extensions' keys with what they clash with.
- A PR's checks at a glance: failing and running ones as rows, the passed and skipped ones as a line each (*42 passed*, a click opens it), a thin bar over them by state.
- An extension sets its own time limits (`"timeout"`): a gate that runs tests may take up to 15 minutes. While a gate runs, Ship, Merge and an archive's row say *Checking… 0:42 / 5:00* with *Cancel*.
- An extension tool's long output is no longer cut without a word: the agent gets its start and the path of a file with all of it, and the extension's log says so.
- An extension whose data or answers come from an agent shows what it cost today, and its page has *Spend a day*: set one, and past it the agent waits for tomorrow (none by default).
- An extension's Check says the oldest Laki it works on, from the places, events and keys it uses, and *Fix* writes it (`needs.laki`); for a repo's extension it's an error, since teammates on an older Laki would see nothing.
- On an extension's page, a failed run and a Check with problems have *Fix with Laki AI*: what went wrong goes to the chat beside. A failed run has *Copy* too.
- An extension's store on its page's Data tab is a row a key, with *Copy*, *Delete* and *Clear all*.

## 0.116.0 · Dec 29, 2026

- For developers: a release and its dry run start on battery too; nothing asks to plug the Mac in.
- A bot you stopped forgets nothing: your next message brings it what it missed (an agent that finished, a check that failed, another bot's answer), once and in the same turn. Nothing runs before you write.
- The chat of a bot's finished task is never deleted by itself any more: past the newest 30, closed threads are under *Threads › Older tasks*, read only and found by the bot's Search, with the task's facts beside them.
- A bot's turn on Claude that you stop, that hangs or that hits a limit counts what it had already spent (an estimate, marked ~) in its spend a day and in Usage, instead of nothing; a turn that went on with a fallback counts both.
- What you haven't saved or sent yet survives a reload of Laki's window: a workflow's edits (*Restored what you hadn't saved*, with *Discard*), your notes on a PDF, a picture or a file, and the message in Review's agent pane.
- A comment you're writing on a line of a diff isn't lost when you click another line or press Esc: a mark in the gutter opens it again, *Cancel* has *Undo*, and a line that's gone from the diff keeps it over the file, with *Copy*.
- What an extension inserts goes to the box you see: the Reader's while it's open (a blank line after what's there, its pictures over the box), not the terminal behind it, so your next message goes at once. The Reader and a bot's chat have the *Insert* button too, and nothing is typed into the menu of a question.
- A bot's question in *Needs you* has its answers as buttons (1 to 9 too): one click and it goes on, without leaving the workspace you're in. A secret or a long question still opens its chat.
- A ship that fails on a hook or a push has *Send to agent*: the step and its last lines go to the workspace's agent, asked to fix the cause and not go round the hooks. *Copy* takes the lines; a PR just opened has *Copy link*.
- While the Mac sleeps no time runs out: a workflow's wait for CI keeps the rest of its hour and looks at the PR once more before it gives up, and a bot's scheduled task isn't stopped for a night's sleep or for the time its card waited for you.
- A weekly backup that couldn't take a project whole says which one, is named *-partial* and tried again a day later, and the last whole backup stays until there's a newer one.
- A backup with unpushed work also takes commits on no branch (a detached HEAD, an archived workspace whose branch is gone) and files a Restore couldn't put back; `laki restore --work` names them, and an older Laki reading such a backup doesn't.
- A message from another agent that you take out of an agent's queue before it's sent is cancelled in its inbox too, so it isn't done later; Info › Team mail shows it as *Cancelled*.
- A teardown, suspend or resume script that fails says so, with *Show log*: failed scripts' output is kept without Development mode too, secrets masked (Settings › General and ⌘K › *Setup & teardown logs*).
- A bot's open question holds only the news of the workspaces it's about: its other workspaces go on waking it, the question's buttons stay alive, and your answer reaches it with the question even hours later.
- A task one bot gives another stays in its list, *with Reviewer*, till that bot has done it: what comes after it waits till then, the giver hears of the end once, and gets it back if it's deleted there; *Take back* while it hasn't begun.
- A bot can work through its tasks by itself: *Works through its tasks* in its Tasks tab (off until you turn it on) hands a free bot its next open task, high ones first, one at a time and within its limits; one it can't move stops it and asks you. Drag tasks to reorder them.
- A bot can wait for the event itself (*when PR 812 is merged, update the branch*): a PR or issue by its link, a release, a workspace or its checks. Laki looks every few minutes without a model, wakes the bot once, and its Tasks tab shows what it waits for and when Laki looked.
- A bot deleted by mistake comes back: *Undo*, *Deleted (n)* under the list or `laki bot restore <name>`, within 30 days, with its instructions, memory, tasks, chats and routines; it comes back turned off, and its secrets need their values again.
- A trusted client with the *send* scope gets its answer from `laki ask` and `laki_ask_agent` (it was refused once the question had gone), and the agent reads the question as the client's, by its name, not yours.
- A bot's *Spend a day* and *Spend a month* hold inside a turn too, with Claude Code and OpenRouter: the turn ends with what it did and *Add $5 today and go on*, and a routine or a wake-up that reaches the limit goes on the next day.
- The *Daily spend cap* counts everything Laki pays for: agents, bots, Laki AI and workflows, each part shown under it. Past it bots' own turns and workflows' AI blocks wait till tomorrow or your raise, and nothing is lost.
- With *Hide secret-looking variables from agents* on, extensions don't get them either: one names the variables it uses in its `needs.env`, *Turn on* lists them, and a run that fails for want of one says which.
- An extension's own page (a `widget.html` with a script) can take new data without being loaded again: `laki.onData(fn)` is called after each fetch, and its scroll, fields and open groups stay.
- A Done check can try its failed tests on the commit the branch started from (Settings › the project › Done check › *Try failed tests on the base too*): one that was broken before isn't sent to the agent and spends no try.
- ⌘J, ⌘1…⌘9, ⌃Tab, ⌘B and ⌥⌘B work while a page in the Preview or on a Browsers page has the focus (in the Preview ⌘K, ⌘[ and ⌘] too); Settings › Keys › *Laki's keys work inside a page* turns it off.
- An extension drawn again with new data keeps what you did in it: its filter, ticked rows (by their id), open tab, unfolded parts, half-filled form, scroll and caret. A form that was just sent starts empty.
- A scheduled run whose time came just as Laki restarted isn't lost: it starts once Laki is back, once, or its log says it was cut off while starting. So do the others due then, one waiting in line, a catch-up, a task after another and the events it had just heard.
- A task on an event no longer loses one that comes too soon after its last run: it waits and starts by itself once the minutes between runs have passed, one at a time, oldest first, with *Run now* and *Drop* on its line in Runs. This holds for the tasks you have, too; *hold it* on the task's form (`--soon hold`) keeps the old way: it waits for your click.
- A scheduled run of a bot that ends in a question to you waits for your answer (*needs you*, *Answer* on its line in Runs), over a restart too; the tasks after it start once the bot has answered with your pick, not before.
- A workflow's command that a restart of Laki cut off (an update too) never runs a second time unasked: the run asks *Run it again*, *It's done, go on* or *Stop the run*. Tests and builds can say `after a restart: again` (or `retry:`) and go on by themselves; one still alive after a crash gets no second beside it.
- A message sent from Slack to a bot at work hears its place in line, and gets the bot's answer in its own thread when its turn is over (it used to say *(no answer)*).
- A bot asked from Slack asks you back there: its question comes to the same thread with a button per option, and a tap (or a reply that names one) answers it; answered in Laki first, the buttons go.
- A bot's question reaches your phone, as an agent's does (Settings › Phone pushes, Telegram, a paired Slack): a plain one with its choices as buttons, one Laki acts on to answer on the Mac; its *Done* too. The bot's *Notifications*, Do not disturb and *I'm at the Mac* hold as ever.
- *Finish review…* in the Review tab ends your review of a PR in Laki: a summary, and *Comment*, *Approve* or *Request changes*, sent as one review with your comments. Commits pushed since you read the diff hold an *Approve* until you say so again.
- *GitHub account* in a project's settings: a work and a personal account on one Mac, each project as its own, with no `gh auth switch`. PRs, checks, Ship, issues, reviews asked of you and `gh` in its tabs go as it; the token stays with `gh`.

## 0.115.0 · Dec 28, 2026

- When the base goes red after a PR Laki merged, *Needs you* says so once (*main is red since #812*) if the commit before it was green: *Revert* (a new PR), *Fix forward* (a workspace whose agent has the failing log) or *Not this one*. Nothing is done without your click, and the card goes once the base is green again.
- Agents whose turn a restart cut off (the Mac's, or Laki's with its terminals) are one card in *Needs you*: what each was asked and how many files it had changed, *Continue* for the ones you tick. Nothing is sent by itself, and *Undo turn* works on what they left.
- You decide what a bot does by itself (its Settings › Permissions › *On its own work*): *Merge*, *Ship* and *Archive*, each *By itself*, *Asks me* or *Never*. New: a PR with no checks at all is asked about first, unless you pick *By itself, checks or not*. What you say in its chat always goes.
- Done checks take turns, two workspaces' scripts at a time (Settings › *Done checks at once*), so six agents that finish together don't time each other out; the strip says its place, with *Check now*. A project can give a script its own minutes (1 to 60), and one out of time beside others runs once more by itself before its agent hears of it.
- *Merge when green* has GitHub update a PR that is only behind its base, three times at most, then merges it once its checks pass again; the workspace's row says what it waits for: a review, its base, or a check GitHub requires. Off per project: *Update a PR that is only behind*.
- A second opinion and the Done check's review read a big diff in parts, the code first, instead of its first 60,000 characters; what wasn't read is said (*read 140 of 215 files*), with *Read the rest*.
- *Fix failing CI* gives the agent the failure itself: the failed tests by name and file, the lines around the first error and a short end, instead of the log's last 80 lines. Jobs that fail alike (a matrix) are told once.
- An artifact or a link can be called important (its ☆, by you, its agent or a bot): first in every list, and a bot's are chips over its chat, open with a click.
- *Go back* to the version before an update puts the old data in only together with the old app: a swap that fails, or a window closed halfway, leaves today's data. A copy made only after the update says so.
- A restore that fails midway puts back everything it moved: each bot's work folder and vault, and your own files in Artifacts.
- `laki restore` waits for a big archive and shows its size and the seconds; ⌃C before it's read, or an agent that began meanwhile, and nothing is changed.
- Archiving a merged, clean workspace that has build leftovers takes one Yes: the card names what else would go. Its idle agents go to sleep after 30 minutes.
- A workspace with another git worktree inside its folder is never archived or deleted, by you or by itself: Laki says which, with *Show in Finder*.
- Ship's secret check passes over templates, masked values and fixtures that are on the server already; what's left in test files takes one yes (*They're test fixtures*), a bot's ship too.
- A repo's `.laki.json` can't set a proxy or weaken TLS (`HTTPS_PROXY`, `NODE_TLS_REJECT_UNAUTHORIZED`, `SSL_CERT_FILE`…), trusted or not; the trust sheet names what it leaves out. The project's own settings still can.
- A bot's question stays in *Needs you* while another chat of its works; one asked in a thread says which, and its buttons answer there. Two questions are two rows, a notification each.
- A bot sees what each bot it may message does, whether it's free and how long its line is, before it hands work over; a message over 4,000 characters is refused whole instead of cut, and an answer to a bot you turned off waits until it's on.
- A bot that relays your words sends them to the very tab it named, or to none: its Send card says the workspace and the tab.
- A bot that waits for a helper's answer also hears what Laki sees against its *Done:* (failing checks, a turn that broke off).
- A bot's own terminal is in its *Terminal* tab alone, with *End terminal*, not among your workspaces' tabs.
- The agent browser's live card stays when you opened it, its picture opens big, and it can be hidden for a workspace (⌘K brings it back).
- *Refresh models* says why it failed instead of showing the old list as new, looks at claude again too, and the menu has each model's full name.
- `laki ask --schema` checks only the agent's words: one that waits for you gets no *fix your JSON*, and the command ends with exit 2 and why (`--json`: its state).
- `laki wait` ends at once when an agent asks you something, whatever is queued behind it (*2 queued after it*), and laki_wait tells one that asks from one that's stuck.
- Two agents that would wait on each other are refused even when one of them has several questions open.
- For developers: `npm run release` starts and is published on a capital Y instead of the version typed, makes no contact sheet unless `--sheet` asks for one, and never waits for an answer about it.
- For developers: TypeScript 7.1.2, BlockNote 0.59 and plugin-react 6.4.

## 0.114.0 · Dec 27, 2026

- *Needs you* lists the PRs that wait for your review (*Reviews for you*: who asks, its size and age), in your projects' repositories. *Review* opens one in a workspace on its branch, with no agent; once your review is sent, its next step is Archive. *Hide this one* keeps a PR away till its next commit.
- Before a new version of Laki first touches your data, it keeps a copy of it as it was (the last two updates'; a moment, no room taken on macOS). *Go back* asks whether to keep today's data or bring that back, with what was made since; `laki restore before-<version>` does it too. Today's data is set aside, never deleted.
- *Do the new tests fail without the fix?* under a checked turn in the Reader: Laki runs the branch's new tests on the code before it and here. They fail there and pass here: proved. They pass there too: they prove nothing, and one click tells the agent.
- A bot's turn whose agent has gone silent (a hung network, a tool that never answers) says so after 10 minutes, in its chat and on your phone, with *Stop and go on* and *Keep waiting*. One Laki started itself is ended after 20, and what it was told comes again; your own turn is never ended.
- *Send a message later* takes an event, not only a time: once the PR's checks pass, it merges, it gets a review, or another workspace is done (*When…* in the ⌘L window, `laki send <ws> --when checks "…"`). It goes with Laki's window closed too; if CI fails, it stays and Needs you says why.
- A backup can carry the work only this Mac has: `laki backup --work` (and the weekly one, *With unpushed work*, off until you turn it on) adds the commits no server has and the uncommitted files of every workspace, archived and deleted ones too, never ignored files. `laki restore --work` brings them back beside what's there; no branch moves.
- An agent that addressed a review leaves a draft of its reply under each reviewer's comment (Review, Changes): change it, *Send* it, or *Send all…* after one look. They go as you, a fixed one also resolves its thread, and nothing is posted without your click.
- In a bot's chat `/remember <text>` keeps a line in its memory exactly as you wrote it, `/goal` shows, sets or clears its goal, and `/cost` says what it spent today and this month: no turn, while it works too.
- `laki next` lists what else waits for you: a bot that asks, a workflow run that waits for your pick, a window an agent put up. It said *Nothing needs you now* while they waited; `--count` counts them too.
- A bot that gives up on a workspace (too many wake-ups, or several that changed nothing) asks you instead of falling silent: a card with why and where the PR stands, *Go on* or *Let it go*. Several such workspaces share one card, and it counts among what waits for you.
- `laki wait-on --until review` (and *Send later*'s review) wakes on a review that only comments too, not only on an approval or changes asked for: by someone with write access or a review bot of yours, never the PR's author or you.
- A screen reader can also hear which tool an agent runs now (Settings › Terminal › *Hear the tool*, off), every 5 seconds at most, never in Quiet.
- The Markdown of a shared chat so long that its start isn't read says so at its top, instead of looking whole.
- The model menu shows a model's API price beside its context window (*200k · $3 / $15 per M*, input and output per million tokens), your own prices from Settings › Usage first.
- An answer to an agent's question can carry a note, a yes as well as a no: *Add a note* under the choices (Needs you, the Reader), then pick one, and it gets your words right after, in the same turn. A standing permission takes none.
- Messages waiting in an agent's queue can become one: *Merge all*, or *Merge with the one above* on a row, so one thought is one turn. Undo puts them back; a /command or a ! line still goes on its own.
- For developers: the tests remove the temp folders they make, and a run clears what older ones left (gigabytes, on a busy Mac).
- For developers: docs/dev/helper.md names functions, not lines, and `ticks.ts` lists every loop of the daemon; a test keeps both true.
- A script or a long command that ends while you look elsewhere says so: a dot on its tab and a notification (*test failed in cart-ui · exit 1 · 2 min*); a dev server that stopped by itself always. Settings › Notifications has its row, the phone off. *Tell me when it finishes* works for terminals and scripts too, and *Send its end to the agent…* takes its last lines.
- A workspace whose `.env` lacks a key of the repo's example file says which one, over the box: *Add…* takes its value (masked; into the file only, the checkout's too if you say so), *Not needed* never says it again for the project.
- Typing `#login` finds an issue of any age: past the newest 50, GitHub's (or GitLab's) own search adds the rest under *Older*, a number finds a closed one too. Laki AI and bots search them all, and say how many are open.
- Two agents that add a migration with the same number, or one that sorts before what landed on the base, are told while both still work: the overlap radar, *Check overlaps*, `laki overlaps` and Ship's sheet name both files, and one click asks the agent to renumber.
- A failed test runs alone from the Done check's card (▶, or *Run these 3*), without the whole suite: Laki knows the command for node:test, Jest, Vitest, pytest, RSpec and Go, or takes your project's (`testOne` in `.laki.json`). Its agent is told the same command.
- Search everywhere (⌥⌘F) finds what agents wrote in Artifacts too: Markdown, HTML, text, CSV, JSON and Word files of live, archived and deleted workspaces, opened at the line. `laki search --in artifacts`, Laki AI and bots as well.
- A bot can start a workspace or a tab with files (a screenshot, a table, another agent's report): the agent has them from its first turn, instead of asking where they are.
- Commits that are only on this Mac are said even with *Archive when idle* off: a worktree untouched for a week with unpushed commits is in Needs you › *Left unshipped*, with *Push* when its branch is on a remote already. Nothing is archived.
- `laki send api-cache --at "tomorrow 9:00" "Rebase on main"` keeps a message in Laki till then, over a restart; `laki send --later` lists what waits, `--cancel <id>` takes one back.
- *Turn into a Spec* takes a brainstorm's `.mmd` and `.svg` files too, and asks about its tables, data and prototypes; a file shown only in part says *First 2 MB*, with *Show the file in Finder*.
- *Put it back* in Settings › General › Sync returns what this Mac had before a sync replaced it, with an Undo (`laki sync back [--dry-run]`).
- What you sent to a bot before Laki restarted goes on by itself, in its chat and its threads, with no window open; a bot that waited for your pick still tells the bot that asked it, and messages from a phone or Telegram that a restart drops are said.
- A chat, a bot's events or your prompt history that can't be saved (a full disk, no rights) is said over the tabs with *Retry*, saved as soon as it can be, and kept in a copy if Laki stops first.
- Your prompt history keeps `••••` in place of a password or a token you typed; the agent still gets it as typed, and what an older Laki kept is masked once.
- An agent's ask for a secret is still there after Laki restarts: what you type goes to its file as ever, and the agent gets a message with the path.
- A big `scratch/` in a workspace's Artifacts (a clone, `node_modules`) no longer costs a walk every 5 seconds: Laki doesn't enter it, and reads other folders again only when they changed.
- Uninstall with *My data* takes the built-in browser's sign-ins and the app's other files too (`~/Library/Application Support/Laki`), once Laki has quit; without it the row says they're kept, and where.
- A window whose page keeps crashing comes back by itself: a plain page says what happened, with *Reload* and *Copy details*, and Laki tries again in a minute, then every 5; with the window hidden, one notification says so.
- The preview card of a link or a file works fully from the keyboard: *Retry* takes Enter, Tab goes into the card of the link you're on, and a card you read stays when the pointer brushes past it.
- ⌘Z outside a text field takes back the last archive, delete or dismissed card, and a toast stays while you point at it: a line along its foot shows the time its *Undo* has left.
- 1 to 9 answer an agent's question from the Reader's card too, as in Needs you; one that would allow something for good only lights up, and Enter presses it.
- ⌘F on Board, Bots, Workflows, Specs and Notes goes to the page's filter, which names the key.
- Intel Macs and Linux get a new Laki every tenth minor version (0.120.0, 0.130.0). Between them Laki, Homebrew and the release page keep offering the newest one made for that machine.
- A bot asked about a folder with hundreds of files knows how many there are and reads the rest: it no longer takes the first 500 for all of them.
- A bot can have a *Spend a month* beside its *Spend a day* (its Settings › Limits, `laki bot set <name> --cap-month 60`): past it, it takes no new work till the 1st, and what it's given waits. Its Limits say how far the rest goes at this pace.
- A group's Room no longer ends in silence when Laki restarts while its bots answer: a line says who was cut, and *Ask again* asks only them.
- Say a bot's name first (*Coordinator, check the PRs*) with the talk key or the phone's talk button, and it goes to that bot, or into its queue while it works; its answer stays in its chat.
- On codex 0.180 or newer, one ask can go without its web search: a tick under Laki AI's box, `laki consult --preset codex --no-web`. The next one is as before.
- The pause for a fast burn (*Spend cap for 10 minutes*) holds over a restart of Laki: what waited waits on, and goes as the 10 minutes pass.
- Labels, reviews and new PR heads that came while the Mac slept start their workflows too: Laki reads GitHub's events back to where it stopped (250 at most; past that, the workflow's *Last events* say so).
- Workflows and extensions can start on what a bot says: its *Done:* that nothing speaks against (`bot.done`), its question to you (`bot.asks`), a task off its list (`bot.task.done`).
- A bot's scheduled run says what it cost, as an agent's does, and a task's row what a run costs on average (from 3 runs on; `laki schedule log` prints each).
- What a bot starts from a group's Room comes back to the Room: its answer shows the workspace and how it stands, and its *Done:* is said there once, or why none comes.
- The first workspace a bot starts for a task is told of the task's shared facts once a second one joins, and an agent can wait for a fact another workspace will set (`laki wait-on --until task:port`).
- A bot's check of what it was asked for (*Working on*) takes its proof from that very workspace, PR or page: words it read in another workspace no longer pass.
- A bot can wait at once for other bots it asked, its batches and its workflow runs, not only for agents: one wake-up with everything that came of them; one that fails is told right away.
- A bot can ask a worker for its result as JSON that fits a schema: Laki checks it as the turn ends, asks once more when it doesn't fit, and gives the bot the whole result.
- A helper that's signed out is told to its bot and its lead as that, once, with who can fix it (you), and again as it's signed in; in the bot's *In the background* it waits on you with **Sign in**, and each helper shows how full its context is.
- A workflow can say what happens to an event that comes while its run for that workspace is still going (**While running**): the newest one starts after it, or the run is stopped and starts again, unless it already did something others see. Skipped, as before, when it says nothing.
- A bot's proposed batch is yours to correct before it runs: change what a step is told, leave one out, let one run without a step left out before it; its card follows, and the summary is told what's missing.
- On a phone, opening a terminal sends its newest 1,000 lines, not all of a long scrollback: quicker over a slow link.
- An agent or a bot reads a PDF artifact as its text, page by page, as it does Word, Excel and PowerPoint files (on a Mac).
- Chat search finds words in Pi's chats too, and in the last answer of Antigravity, Grok, OpenCode and Cursor; a line says what wasn't searched. *Import chats…* lists Pi's sessions.
- **Run** says who holds the workspace's port instead of failing or showing another app: run on the next free port, stop the other Laki tab's server, or run anyway (`laki run --anyway`).
- A turn's snapshot no longer copies untracked files over 50 MB into your repo's `.git`: Undo, Rewind and a workspace from a turn leave them as they are and say which. Archiving still keeps everything.
- A tab whose program ended (an agent asleep, a finished script) keeps its screen as text: up to 10 MB less memory for each long one; it looks, copies and searches as before.
- Agents can search their project's past chats (`laki history`, `laki_history`), once you turn it on in the project's settings: what was tried and why, with the workspace and PR, secrets masked. Never another project's.
- The Files tab's search ranks as ⌘P does (*quts* finds `queue.ts`), marks what matched, opens the first with Enter and says how many it left out.
- Changes › Artifacts draws a report only once you open it: twenty long ones no longer slow the panel.
- The menu bar has a *Workspace* menu (the next step, Review, Ship…, Open Pull Request, Rename…, Archive) and *Go* has Back, Forward, Bots and Usage, so Help's search finds them.

## 0.113.0 · Dec 27, 2026

- When the process that keeps your terminals stops or is killed, its tabs come back by themselves: a shell in its folder under its old text, an agent in its chat with its queue, a Run tab that ran. One notice says how many and why. Shell tabs closed for good with their screens, and every agent waited for Enter.
- A message waiting in an agent's queue goes exactly once whatever restarts in between: it used to stay there after a restart, or be lost when Laki stopped as it was being typed.
- Ship stays in its sheet and shows its steps (your hooks, the commit, the push, the PR), with the terminal a click away; a step that fails says so with its last lines, and Back to the form keeps your words.
- Escape, × and ⌘, in Settings go back to where you opened it from, as you left it: the same bot, its tab, its chat where you had scrolled and the caret in its box.
- The 10-minute spend cap says it's the global one, who spent most and where to change it (Settings find, the guide and its notice's Change the cap), and a project or a bot can have a cap of its own, which stops only its agents.
- An agent's question in the Reader comes over the box and no longer takes it away: what you were typing stays, with its caret, and Send reads Queue till you've answered.
- The Reader's box completes @ files, # pull requests and issues, and / templates and the agent's own commands, as the other prompt boxes do.
- Notification Center keeps only what still matters: an ask answered anywhere and a finish you've looked at go by themselves, a tab has one at most, and they're grouped by workspace.
- A bot or chat on Codex counts each ask's own tokens: before, every ask counted its whole chat again, so its tokens and its Spend a day read many times too high. Usage marks the days from before.
- Laki knows GitHub's own merge queue: a PR put in it says In GitHub's queue, with its place, and counts as merged only once GitHub merged it; one GitHub takes out says why.
- Webhooks you exposed to the internet stay exposed after Laki restarts and when their tunnel ends by itself, on the same port; if the address changes, Laki says so once.
- After a restart every running step of a batch goes on, is typed again only where that's safe, or fails at once with why, for Retry; before, one whose agent was gone could read as running for an hour, or get its prompt twice.
- A Done check that couldn't run is said as not checked, with why and Check again, never as a pass: a reviewer that fails is asked once more, a turn that ends during the setup script waits for it, and a batch's step with more in its queue is checked after its last turn.
- A bot that waits on an agent hears it when the workspace is archived or deleted, or when another bot stops that turn, with what of its messages never went; before, it waited for good, and a restored workspace could type old messages.
- A scheduled run whose workspace is archived or deleted, whose tab is closed, or whose agent dies or is cut off by a restart ends at once, with why, and gives its place to the next; it used to read as running for hours and block the others.
- When someone else pushes to a workspace's PR, the workspace says so (*↓n* on its row, a strip over the agent's box, *Pull first* in the Ship sheet) and *Pull* brings the commits in, before its agent builds on what's old.
- A long chat with a bot or Laki AI loses nothing any more: past 600 lines the older ones move behind *n earlier messages* at its top, and the whole chat is under Previous chats once it ends.
- Writing Laki's state to the disk no longer holds the daemon: it is written beside its work, half the size, and not at all when nothing changed. An answer still means it is on disk. `laki doctor` says how big it is and how long it takes.
- A bot whose model is at its plan's limit, with no fallback left, waits for the reset: its workspaces' news and its tasks keep (they were tried and lost before), it says so once, with *Run on…* and *Try now*, and goes on by itself. Your own message still asks it at once.
- A click on an attached picture shows it big before you send it, in a bot's chat and an agent's session: zoom with the wheel or a pinch, *100%*, ← → for the others; Esc, and your words, caret and pictures are as they were.
- A right click on text in Laki's windows opens the menu macOS users expect: Cut, Copy, Paste, Select All in a text box, Look Up, Copy and Speech on selected text, Copy and Paste in a terminal, with Writing Tools and Services.
- ⌃⌘ and an arrow move the focus between a split tab's panes, the one you land on lit for a moment (Settings › Keys changes them; ⌘K has them too).
- *Fork workspace* (and `laki fork`) brings the workspace's uncommitted files too, still uncommitted, so the forked chat finds what it remembers; with an agent at work there it asks: the files as they are, or the last commit.
- Quit Laki Completely and `laki stop` list what they would end (agents, commands left running, scripts, bots, workflows) and ask only when there is something; with terminals kept apart from the daemon you can quit and keep them running. `laki stop --yes` doesn't ask, nor does a script's.
- No project workspaces' files, of which Laki has the only copy, are in a backup now (200 MB at most without *With artifacts*; what's left out is said), and Uninstall Laki names them on a row of their own: they stay unless you tick it (`laki uninstall --scratch`), even when your data goes.
- A turn that ended while Laki was away for hours (its terminal kept) or on a very busy Mac is told once Laki hears of it, with the time it ended. It was dropped after half an hour, and nothing followed.
- A terminal an agent typed into stays the agent's when Laki restarts: what runs there keeps the agent's limits until you type in it yourself.
- Nothing Laki types joins a line you have half typed in an agent's terminal: a queued message, a PR fix or a bot's message waits until you send or clear it, and the queue says so.
- A bot's *Done:* no longer passes while its workspace says otherwise: a failed turn, a plan limit, a spend cap, messages not read, a setup that failed, a PR closed without a merge. That holds for its scheduled tasks and other bots' messages too: it is asked once more, and a run that still can't stand by it ends failed, with why.
- A stray SIGTERM (a script's `pkill`, a cleanup tool) no longer ends your terminals: they go on, and Laki's log says who may have sent it. *Quit Laki Completely* and `laki stop` end them, as before.
- A workspace started from an issue (`laki new --issue`) gets its discussion too: the comments people wrote and up to five pictures, marked as outside text. Bots' and hidden comments stay out; `--no-comments` leaves them all.
- Once the changes a reviewer asked for are pushed and their threads resolved, *Ask <reviewer> again* is the workspace's next step, in the PR's menu and in Info. A project can have Laki ask by itself (its settings' *Pull requests*, off).
- When an agent's turn fails (an API error), what you had queued waits for *Resume queue* instead of being typed over the unfinished work. It goes on by itself once a turn ends well.
- Grok starts in the permission mode you pick: Auto, Accept edits, Plan or Bypass permissions, in its profile, New workspace, a schedule or a workflow (`--permission-mode`). A grok too old for it starts without, and its tab's log says so.
- A bot's routine, another bot's message and a helper's *Done* are tried again after 1, 5 and 15 minutes when the model's provider is down, as wake-ups were. A routine is no longer turned off because of it, and *Runs* says why it waits.
- An artifact a bot saves over one of the same name can be undone: the old one goes to the Trash, and its Activity has *Undo*.
- A bot hears when a command it left running in the background ends: after how long, its exit code and its last lines, in the thread it was started from.
- A bot's check-in that comes due while the bot is off waits, and is told once it's on again, with how late it is. It was dropped without a word.
- A bot that goes on in another agent (its plan's limit, a new profile, a lost session) knows the chat so far. It began with nothing but your last message, and asked again what you had told it.
- What another agent or a bot sends to a working Claude Code or Codex, and what Laki writes when you press a button (*Fix CI*, a conflict, a check's output, a question's answer), goes into the turn under way, not after it. It still waits for a question on screen and behind your own words, and `laki send --queue` keeps the turn's end.

## 0.112.0 · Dec 26, 2026

- A bot's chat shows every step it took, as it goes and after: what it did, when, how it ended and why one failed, and under each the agents, bots and workflows it gave work to, with their files, PR and Done check. It said only *Used 6 tools*.
- A scheduled task says whether its run really began: *Runs* tells sent, queued (and behind what), working and skipped apart, five minutes after it was handed over. One that was lost, or that its bot skipped over a release, a PR or a check that's over by then, starts again by itself, once, and only when its first try left nothing behind; after that one notice asks you.
- A bot with *Never ask me* on asks once for what still needs your Yes (a delete, archiving a workspace it didn't start, words sent as yours): one card in Needs you and the menu bar's Inbox with the whole list, valid for four hours. Before, it could only tell you in its chat that it hadn't done it.
- A helper a bot opened no longer asks you to look each time it ends a turn: no green card, count, Inbox row or notification, its bot reads the result. What only you can do (a permission, a secret, a sign-in, a loop, a held turn) still comes at once, and a helper you write in is yours like any tab.
- The window no longer slides up when you click into a bot's box: its top was cut off and a grey band stood under the status bar. If anything moves it all the same, it goes back at once, with no reload; more pins than fit the rail now scroll; and a box you left with words in it keeps its caret.
- A tab or a workspace left in Laki's list with nothing behind it (its workspace or project is gone) shows in the sidebar under *Leftovers*, with why and *Remove*, which takes only the row away and has Undo. `laki ls --json` no longer lists archived workspaces' tabs as if they were nobody's, and a workspace whose agents all ended fine has ✓, not an error's ✕.
- After *Stop*, what you write to the agent goes to it at once again. A message left in its queue kept every later one waiting until *Resume queue*.
- A task given to a bot that has spent its budget for the day is kept, not lost: it waits in the bot's *Tasks* with who gave it, why and when it is tried next, goes once after midnight or when you raise the limit, and is left out when what it was about is merged or archived by then. The same for a model's plan limit, said apart from the budget, and for the bot's scheduled tasks, which no longer count as failed.
- `laki version --json` says which build runs: its commit, whether it had changes not committed, and the app or folder it was started from.
- Typing in a bot's chat or in Laki AI stays quick in a long conversation: a letter in the box no longer draws every message again.
- Back and Forward return to the tab of a bot you were on (Tasks, Activity, Settings…), not always to its chat; a link can open one: `laki://bots/<id>?tab=activity`.
- Quick add, an extension's full view and a workflow's start form keep the keyboard as other dialogs do: Tab stays in them, and it goes back to where you were as they close.
- ⌘W on a page (the Board, Settings, a bot) closes that page. It asked to close the agent's tab hidden under it.
- ⌘1…⌘9 go to the tabs you see: helpers folded behind a *+N* chip take no number, so ⌘2 no longer opens and wakes one of them.
- ⌘↑ and ⌘↓ move through the sidebar as you see it: in Recent by its order, past what's folded, hidden or behind *Show N more*. They went by the projects' order and opened rows that weren't there.
- A pinned bot's helper bots unfold under it, and the Bots list's filter finds a helper whose lead is folded, saying whose it is.
- A row in Scheduled tasks' *Runs* opens what the run made: its workflow run, its bot's chat or its workspace, and says which. Runs of a workflow or a bot led nowhere.
- A workflow run's page leads to its workflow: its name is in the path over the page, and *Edit this block* opens it at the block the run failed on, asks at or is paused at.
- The PR description in *Ship* has *Write* and *Preview*: as GitHub will draw it, in a field that grows with its text and a wider column. What a tick adds (*Closes*, *Add what Laki checked*, the reading order) is shown.
- An HTML artifact opened from the Artifacts strip has the tools the chat's viewer has: Desktop, Tablet and Mobile widths (1, 2, 3), Reload, with a dot once the agent wrote it again, and To Canvas.
- Headings in an agent's answer are a talk's, not a document's: smaller steps, no lines under them, more room over them. Files, specs and notes look as before.
- An agent's *Show you* form looks like the rest of Laki: its fields in rows as System Settings has them (the whole row takes the click), its picture cards as glass that rises a little, the picked one ringed.
- A tool step opened in the Reader grows in the chat itself: its first 12 lines (a failed one's last 12) and *Show all n lines*, no scroll box inside another, opening softly.
- Each scheduled task's row says how its last run ended and when, with a dot for each of its last five; a click shows its runs alone in the log.
- The Scheduled tasks page starts at its top again: a short list hung at its bottom.
- Jumps inside a page (Help's sections, a bot's question, a strip of cards) are at once with *Motion: Off* or macOS's Reduce motion.
- The sidebar marks what is on screen: a project's page lights its project, and the workspace left under a page is an edge with no fill. The rail no longer lights Projects over Usage, Help or an extension.
- A workspace you gave to a bot says *Followed by Reviewer* in the status bar; a click opens its chat, takes the workspace back or shows who made it.
- Usage's daily chart is a table too: a row a day, the total and each agent, read out by VoiceOver and shown with *Table*.
- Two agents of one workspace that end their turns together no longer run its Done check twice at once in the same folder: one goes, the other waits.
- An HTML artifact's card is a picture 3 seconds after its page loaded: its animations and timers stop, so a strip full of them takes no CPU (8 moving pages: 20% before, 0 now). Of the pages you used, the three newest run on out of sight.
- *Export* of a canvas with live routes leaves the workspace's agent browser as it was (its tab, page and size) and no pictures behind in Laki's folder.
- A notification for an agent's question no longer gets lost on a busy Mac, nor when it comes while Laki's window is closed: it's told as the window opens, if the agent still waits.
- A tab of your own in a bot batch's workspace that asks something notifies you, instead of being muted with the batch's agents.
- A bot's batch that stops for you is pushed to your phone, Telegram or Slack, with *Retry failed*, *Reduce with n* and *Cancel*; changes outside its plan are still allowed on the Mac alone.
- A bot's scheduled task that runs past its time limit ends its own turn only: what you ask the bot in another thread goes on.
- A workflow's form whose window you closed, or that ran out of time, says that the run still waits: a notification and a phone push, as when no window was open.
- *Needs attention* says a month ahead that a claude account's setup-token (what bots and `laki consult` sign in with) ends, and Settings when it was saved.
- **Update** says when a lock file came with the base and offers *Run setup*; `laki update` and an agent's own update name it too, so it installs before it tests.
- A Mac under 20% battery with agents at work says so once, in Laki and on your phone, with *Stop all n*.
- `laki check <ws>` runs a workspace's Done check from a terminal; `--wait` prints each step and ends 0 or 1, and its agent isn't told of a failure unless you add `--tell`.
- A PR whose failing checks fail on its base branch too says so on *Fix CI*, with *Fix failing CI* off as well.
- When an agent's turn ends, its bot is told what changed as well as what the agent says: *+120 −8 in 5 files, 2 not committed*, or *no file changed*.
- `laki answer <ws>` shows what an agent asks and its choices in a terminal; with a number it answers, and a no takes your words. One that asks something else by then is refused.
- A reminder said with a part of the day and no hour is set at once: *tomorrow morning* is 9:00, *this afternoon* 14:00, *Friday evening* 18:00, *tonight* 20:00. In Ukrainian too, with *щопонеділка*, *опівдні*, *опівночі* and *післязавтра*.
- In a narrow chat a code block's buttons no longer run past its frame: what doesn't fit goes under.

## 0.111.0 · Dec 25, 2026

- A message to Claude Code or Codex at work goes to it at once from everywhere you write: the voice window, the quick bar, Needs you, drafts, a review, a side chat, Slack and Telegram, as from the Reader. One sent while it asks you something goes in right after your answer, in order, and one of Laki's own in the queue no longer holds yours back. The words tell *In Laki's queue* (and why) from *Delivered*, and the Reader says *Read* once Claude's chat has it. Settings › Agents & profiles › *Send at once if the agent supports it* turns it off; a profile's own switch wins.
- The window has less to load as it opens: the styles only Settings, Notes, Help, Laki AI and Scheduled tasks draw come with those pages, 15 KB of CSS fewer at the start.
- A bot says what it does: its row, its Board card and its chat have one line, *Checking PR #26 · 12s*, *Working · last: updated its tasks · 3s ago* or *Waiting for fix-cart / claude · 4m*, and a hover its last three steps. It said only *Working…*.
- This release is for macOS only, Apple silicon and Intel. On Linux 0.110.0 stays the newest: [its AppImages](https://github.com/igorkasyanchuk/laki-releases/releases/tag/v0.110.0). The next Linux builds are planned for 0.120.0.
- A file in a Reader turn's card opens in place: a click shows its changes under it, with *Open in Changes* for the rest.
- Edge bubbles: a workspace with two or more agents waiting for you has their number on its circle, and its card switches between them and goes on with the next as you answer one. Only the first was seen.
- Drop or paste any file on the chat's box: a PDF, a log or a CSV is a chip over it and goes with your message, a folder by its path. Only pictures were taken before, and a dropped PDF was tried as a project.
- Comment on the words of a Markdown or Word file: select some in an artifact or in the side panel's preview, *Comment*, say what to change; the words stay marked, and *Send to the agent* sends all your notes in one message.
- A bot's task given to another bot takes its work along: the new one follows the task's workspaces (their agents' turns, Done check and PR), and gets its spec, what it waits on and where each workspace stands, in one message. The one that gave it went on hearing of them, and the new one never did. A workspace that can't go along stays, and it says why.
- A setup script that fails is told to whoever started the workspace: its bot, the agent that leads it, or you, with a notification and on your phone. It was said in the window alone, so work went on in a half-made worktree.
- A bot batch's steps that write the same files build on one another: the later one starts from the earlier one's files, uncommitted ones too, not from the project's branch, so their changes no longer conflict. One whose step before it failed waits for Retry.
- A second copy of Laki opened beside a running one (a build, a download) says why it doesn't start: a sheet with both copies' paths, instead of only the old window coming forward.
- The sidebar's filter works from the keyboard and finds more: ↓ ↑ and ⏎ open a match, and a ticket, a tab's name or a project finds a workspace, with words from different ones together.
- ⌘K opens a project's page, a scheduled task or a workflow by its name.
- A jump to a tab or a workspace shows it when Settings or another page is open too: ⌘1 to ⌘9, ⌘↑ ⌘↓, the next step's button, a row's changed files, a new tab. The page stayed on top before.
- The Reader's opened tool steps have their side padding again, and the plan's row of dots its light one.
- Ship says each check on its own: the Done check, overlaps, how far its base went on, a description its diff outgrew, each a chip with its state and its button, what's in the way first. It was one orange line.
- `laki pr . --checks` lists the PR's checks, the failed first, and `--log <name>` prints a failed one's log.
- `laki trash` lists deleted workspaces and what's kept of each; `laki trash restore <id>` brings one back. `laki rm` says what it kept and that command.
- A spoken reminder with no time: its *When?* stays on the talk pill while you think, and holding Right Option answers it.
- A file an agent sends its bot goes to the bot that waits on that agent; with two bots at work in one workspace the other one could get it.
- A bot kept to its projects hears nothing of a workspace outside them, also one it started or was given before you narrowed the list: it is told once what it no longer looks after, and you hear those again.
- An extension's tool asked on your phone: one with a secret masked, cut short or risky offers only *Deny* there, on every channel, and says why; allow it in Laki. It reaches the phone within 30 seconds, so there's time to answer.
- An agent's or a bot's question to another agent (`laki ask`) that you take out of its queue ends as unanswered; it got the answer of the turn that was under way.
- A workspace you take back and give to the same bot again stays followed when the bot's late *Done:* to the work before comes in.
- A restart as a bot's batch step starts, with *prompt typed in once the agent is ready* on, no longer gives the step its prompt twice.
- A workspace's Artifacts keep at most 60 files' previews in memory, and none of a file's old versions.
- Sync stops, and says which files, when the repo has a file where this Mac has an extension's folder with a `.env` or a key in it; it removed them, the only copy.
- A deleted bot's, extension's or spec's chat leaves Laki's memory at once, and a turn it cut no longer brings a deleted spec's folder back.
- Settings' *Needs attention* says when a file of Laki's couldn't be read and its store started empty, with *Show in Finder* for the one kept.
- Claude Opus 5.6 in fast mode counts at its price, twice the usual, in Usage and every spend cap; a fast turn of a model Laki has no fast price for counts twice in caps.
- A bot you gave a workspace to can ask you to update its branch with one card, reads that workspace's files, and its agent shares the bot's task board, until you take it back.
- A workspace a bot starts for one of its tasks is that task's from the start: the task waits on its agent, and can't be marked done while it works.
- A bot knows its spend today and how many of its workspaces are at work, and is told once as either gets near its limit.
- A message to several agents goes once to an agent named twice (by its workspace and its tab).
- Slack has a *Send test* too, a push that fails three times in a row shows in Settings' *Needs attention*, and a test that gets through clears it.
- Telegram's *On branch* has every free branch, a page at a time, the newest work first; the branch lists in the window go the same way.
- A bot's batch step you retry is told why its last try failed, and has a link to that try.
- An event for a bot's routine that comes, or that you start with *Run it*, while the bot can't take it (paused, off, past its spend) stays held, so *Run it* starts it later.
- A turn of yours that ends while the Done check of the one before runs is told, to a bot or its batch, by its own check: never as done because the earlier one passed.
- A scheduled task or an event whose message waited for its agent's turn to end is done with its own answer; it was marked done with the answer of the turn before it, and what waits on it started too early.
- A label on an issue, or a PR's event, starts its workflow once when GitHub answers slowly too; a slow answer could bring it twice.
- What you attach to a message to a bot reaches it: a picture, a PDF, a text file or any other is copied into its Artifacts (from/you), so a bot in its sandbox reads it on any turn, hands it on to another bot, and still has it after Laki tidied your pastes. A file that wasn't a picture was dropped, and a sandboxed Codex or Claude couldn't open the pictures.

## 0.110.0 · Dec 24, 2026

- What you send from the Reader is in the chat at once: it rises from the box, says Sending…, Sent, or that the agent reads it at its next step, and becomes the chat's own line. A message you send Claude mid-turn stays in its chat now; it was left out.
- A long answer in the Reader reads from its start: *Read from the start* at the chat's end takes you to its first line, and as you read a bar has your question, the section you're in (a menu of them) and how far you are. The ▲▼ buttons no longer hide under the glass at the top.
- A finished turn in the Reader folds into one line, *Worked 4 min · 38 steps*, and its answer stays; a click opens it, at the failed step if one failed, and ⌘F finds what's folded. The turn at work shows as before. Settings › Layout › Tool calls in the Reader › *Show all* brings every step back.
- The Reader keeps the place you read as new messages come, in a chat past 400 messages too.
- The Reader shows a file as you hover its name (Markdown, text, a picture), as the terminal does. The card stays inside the window and scrolls through files up to 500 KB (50 KB before); a bigger one shows its start.
- In a chat, *Wrap* on a code block breaks its long lines (in every block), and a tall table scrolls in its own box under its header.
- A setup script that fails is said over its agent's box and on the workspace's row, with its last lines, *Run setup again*, *Tell the agent* and *Dismiss*; it used to go unseen while the agent started in a half-made worktree.
- Fix failing CI waits when the same checks fail on the PR's base branch too, and says *Red on main too*, instead of sending the agent after a failure that isn't its own.
- A second copy of Laki opened beside yours on data of its own (`--user-data-dir`) no longer takes over `laki://` links.
- The Reader: *Latest*, pressed right as you're back in a chat, goes to its end. The place you had read could pull you back.
- A PDF's note: a quick drag makes its box. One let go as fast as it was drawn left nothing.
- A bot's batch goes on right after Laki restarts. It could wait up to two minutes, taking the agents that had just come back for ones still starting.
- ⌘J goes to everything that waits for your answer: a window an agent put up, a bot or a workflow run that asks too, not only agents' tabs. It said *Nothing needs you* with those in the list.
- `laki next`: what needs you now, over every workspace, in the terminal: questions first, then what broke, then what can move on, with the command that does it (`--count` for a shell prompt, `--json` for a script).
- Bots › Board: a card has buttons for the workspaces its bot works in, their PRs, and the links and files its last answer names. × closes a card on the board only; a new answer or question brings it back.
- A click on a notification about a bot, a workflow run, a stuck PR, a scheduled run or a reminder opens that place, not only Laki.
- An agent that finishes while you're on the Board, in Settings or on another page isn't marked as seen: it gets its dot, its Needs you row and its notification, till you're back on its tab.
- The text cursor is easy to see in every box and every theme: it takes your accent as text does, not as a fill, which was nearly invisible in some themes and greyed when Laki thought it was behind another app; in Broadcast mode it's back beside its letters in a long message.
- Laki works with a screen reader (VoiceOver): a terminal's text and what's new in it are read out (Settings › Terminal › *Screen reader*: Auto, On, Off), and so are a menu's items, the results of ⌘K, Find a file and Search chats with how many there are, the open tab, and every toast and card in the corner. A chat says one line as it answers or asks; it read out its whole history and every piece of an answer.
- By the keyboard: Space picks a menu's item, a long menu scrolls to it, the focus goes back to the terminal or the button as the menu closes, and Tab reaches the Review tab.
- Fixed: Ship pushes when your login shell is zsh, the macOS default: the push failed with `src refspec … does not match any`. Its script runs in sh now, with your login shell's PATH.
- With *Terminals outlive the daemon* on, opening another copy of Laki (a build beside the installed app) and restarting the daemon from it keeps your agents and shells running, mid-turn too. It ended them all. From this version on: an older daemon still ends them.
- Laki opened from one of its own tabs starts its daemon. It stopped the old one, then said that `laki` in a Laki tab never starts one.
- `laki rm`, and an agent deleting a workspace, name everything that would be lost first: submodule changes and commits not pushed, ignored files like your `.env`, and a workspace Laki couldn't check. They were deleted without a word.
- Fixed: a phone at Answer only could start or retry a bot's batch from its card, and a phone at Full could allow changes past its plan. Both follow the phone's access now: *Cancel* works from any, *Allow the changes* only on the Mac, and a refused pick leaves the card open.
- Laki watches one port a workspace: its own `$PORT`. No other port is looked for, shown or stopped (an SSH host's neither), and the ⚠ for a server on another workspace's port is gone. Terminals and Browsers have no `PORT`, and nothing is scanned for them. An idle agent with a server on any other port still isn't put to sleep, nor its workspace archived by itself.
- After a restart each shell tab opens in the folder it was last in: also when that folder has letters beyond English ones, when macOS was slow to say, or when a program ran in front. A folder that's gone is named, and the shell starts in the workspace's.
- A Done check that fails past its tries, or a goal that can't go on, reaches your phone: its agent is idle by then, and the push was dropped. A bot's *Done:* isn't taken while that check still fails.
- A bot batch's step ends once its project's Done check passed, so the reduce never reads work the check sent back; one that keeps failing fails the step, and the batch asks you.
- A bot's batches keep to its limits: under Pause all, with the bot off or past its spend a day, no new step starts (its row says what it waits for, and it goes on after), and Workspaces at once counts all of a bot's batches together. A step stopped by a spend cap waits for you to raise it instead of failing on time.
- A bot that waits on several agents at once no longer wakes early when one of them finishes your message first, with the bot's own still in its queue.
- A workflow's Bot block waits when its bot asks you something: it went on with no answer. A bot that messaged another hears that it asks you first, then its answer.
- A bot hears what a passed Done check left: the reviewer's notes, what you asked for that isn't in the diff, and weakened tests; it decides what to do with them.
- A bot that gives another bot work hears what came of it, in the thread it asked from, not only that it was taken on; and that nothing will, when the workspace is archived or the other bot is turned off.
- A helper's *Done:* reaches its lead only once nothing speaks against it: a PR that conflicts or fails its checks holds it back.
- The weekly backup no longer waits because of some other .tgz in its folder, and Settings' *Needs attention* says when there is no backup after two weeks of work, or the weekly one stopped.
- A file of Laki's that can't be read for a moment (no permission, too many open files) is kept aside as `.unread-<time>` instead of being written over with an empty one, and a workspace's shared facts refuse a change until they can be read.
- Sync keeps a copy of your workflows, extensions and synced settings before the repo's take their place, and *Use the repository's* first names the ones the repo hasn't: they were removed with no copy.
- After a restart a bot hears every agent it waits on in one workspace, not only the first; what an agent told its bot while bots were paused is there after Resume; and two agents that finish while one Done check runs are each told once.
- Changes and Review read and draw a diff again only when something in it changed, and Review keeps the files you opened with *Load diff*.
- A long chat with a bot or Laki AI sends its windows and your phone only what changed in it, not all of its messages each time.
- `laki tab --reuse` with a mode or a sandbox asked for (`--perm plan`) takes only a helper that's in it, else opens a new tab: a read-only review went to one that edits files.
- Quiet works from a phone at *Answer only*, as it does from Telegram: a tap on it did nothing but show an error.
- The talk pill covers private details at once when Broadcast mode comes on while it's open (as a screen share starts), not from the next time it opens.
- An agent stopped with Esc just as it starts no longer shows as working for good when its screen still has its working line.
- `laki mcp` tells its client of tools turned on or off, and of a followed plan or diff, also when Laki was too busy to answer at that moment: that change was never told.

## 0.109.0 · Dec 23, 2026

- Give a workspace of yours to a bot to look after: *Give to bot…* in its menu, with a note; *Take back* ends it. It hears its turns, checks and PR, and asks you before it merges, ships or archives (`laki bot follow`).
- Voice: "Remind me to check the build at 5pm" (or "Нагадай завтра о 9…") to the talk key or the phone's talk button sets a reminder; with no time said, it asks when.
- ⌘K finds every setting: a plain switch turns on or off right there, the rest open in Settings.
- A project on Bitbucket or your own git server no longer makes Laki say that `gh` isn't signed in: its PR panel says that its remote isn't on GitHub.
- A deleted workspace's artifacts whose folder can't be read just then (a disk that isn't there) stay where they are, and Laki says where. It took the folder for an empty one.
- *Fold the stack* checks every stacked branch against origin first: a commit a teammate pushed to a stacked PR stops it, and a paused rebase in one does too, before any PR is closed.
- What a bot works on stays inside the projects and folders you gave it, as its other tools do: another project's spec, workspace or PR is refused.
- *This turn only* for a model or effort always ends with the turn: after a restart of Laki too, and never as Claude Code's default for new sessions. If a tab is closed before its turn ends, Laki says what to type.
- *Restart them*, after you switch the default account, leaves a chat with a command or a dev server running in the background as it is and names it. It stopped them without a word.
- A page zoomed with a pinch (a browser, the Preview, an HTML artifact) shows how large it is in its corner; a click puts it back.
- A Word document's lists keep their numbers and letters, nested ones theirs, and a table shows its header row.
- The Reader's Copy and Reply no longer sit over an answer's last line in a narrow pane.
- Frosted: the Reader's Latest button is glass over the chat, and it and the Replying strip rise into place.
- Frosted: a bot's card lights up under the pointer again.
- Scheduled: a run the Mac slept through says Missed, in its own color, apart from one that failed; Needs retry has a head with its count, and Frosted's lists are glass.
- New Workspace, Existing branch: typing says how many branches match and ⏎ takes the first; the warning waits until you leave the field.
- Back and forward (⌘[ ⌘], a three-finger swipe) slide the page the way you go; the sidebar stays still.
- Cursor: a tab shows how full its context is, one stuck on the same failing command is marked, laki consult can ask it, and a batch's steps can go to it.
- Canvas: the exported page keeps its arrows and your numbered comments, and shows a live route as a picture.
- The agent browser takes a whole page (screenshot --full) or one element, shows pages in dark or light (emulate --theme), and its mocks answer in tabs opened later too.
- Bots: a batch whose reduce failed has Retry reduce: that step alone, on the results it has.
- Bots: a line a bot remembers twice is kept once, and pushes no older one out.
- Reader: the list of your prompts puts one back in the box (⇧⏎ or its pencil), whole.
- Bots: a PDF in a bot's Artifacts opens in place, its pages drawn.
- PDF notes: a page with a box on no words (a chart, a scan) goes to the agent as a picture with its boxes drawn on.
- Extensions and workflows can answer artifact.new: a new file among a workspace's artifacts.
- Find a setting finds a project's own cards too: its Done check, scripts, env, rules, branch prefix.
- Settings says what needs attention: an agent signed out, hooks that don't reach Laki, a key in plain text, Telegram or Slack stopped, each with Fix.
- Needs you ends with Left unshipped: workspaces Laki would have archived as untouched, kept for unpushed commits, unsaved changes or a queued message, with Open, Ship and Delete.
- Needs you: an agent that waits says when its prompt cache goes cold, and what your answer costs more after that.
- What an agent shows you: a PDF, a Word document, slides, an Excel workbook and a sound open in the window, a PDF with notes that go back to it.
- The Canvas: a live page's right click has Open in Preview and Copy URL.
- A brainstorm has Turn into a Spec: its text, pictures and diagrams as a new spec, the brainstorm kept.
- A brainstorm's .json files show as a tree and its .csv files as a table.
- An agent or a bot reads a Word document, an Excel workbook or a PowerPoint deck among a workspace's artifacts, as Markdown.
- An extension's tool that asks first asks on your phone too (*Allow once*, *Deny*), with Laki's window closed as well.
- Tasks your agents suggest are listed in Needs you, under Suggested, with Start and Dismiss; extensions and workflows can answer suggest.new.
- laki bot: add, tick or give one of a bot's tasks (tasks <name> add, done, give), stop it, ask it from stdin, in a thread, or without waiting for its answer.
- Commands in a bot's chat: / lists them: /task adds a task, /tasks, /fresh, /snooze and /stop; Laki runs them with no turn.
- laki inbox and laki shared: an agent without MCP (Pi) reads and answers other agents' messages and shares facts; you can read and change a workspace's facts too.
- A bot's batch opens to its steps: how each stands and why, its workspace, its result, and Retry of one failed step alone.
- Bot rooms: answers show as Markdown, a line says who is answering, and Stop ends it with nothing handed on.
- `laki wait-on --until` takes several workspaces (`ws:a,b,c`: one message once all their agents are done, or one asks you) and a shared fact (`shared:<key>`: its new value comes with it).
- Info's *Consultations* mark an answer that never matched the JSON Schema it was asked for (*schema failed*), and *Continue in new tab* says how much of a long answer it leaves out.
- Fixed: a batch step that named a model but no profile could go to another agent (claude, with an effort too): it goes to the one that runs that model, and a model none runs is refused.
- Fixed: bots giving one task to each other could go round without end: a give counts as a hand-off now, and the fourth in a chain is refused, as a message's is.
- Fixed: an agent's question in a bot's workspace whose choices Laki couldn't read stayed quiet though the bot couldn't answer it: after 5 seconds it's yours, as any other.
- Fixed: one API error of a batch step's agent failed the step though Laki sends it *continue* (Settings' Continue after an API error): the step goes on, and its row says so.
- Fixed: a bot's Fresh chat came at a fifth of the context it was set to on Laki AI's default model, and on newer models Laki didn't know: their real context window counts now.
- A bot that writes over a file puts the old one in the Trash first, with *Undo* in its Activity; it can't empty a file, nor rewrite a big one it hasn't read whole.
- What you order from a bot in a thread answers there: its check-ins, a batch's cards and end, a workflow run's question and end (in the main chat once that thread is closed).
- Fixed: any routine, event or other bot's message started a bot's wake-up limits over and had it follow (and mute) finished workspaces again: only your own message does now.
- Stop in a bot's thread stops that thread alone: what the bot does and follows in its other chats goes on.
- A bot's daily summaries of its earlier chats no longer push out what it learned: the three newest are kept apart (*Earlier chats* in its Memory tab), and a learned line that goes past 100 waits in *Deleted* for 30 days.
- Fixed: a bot with 100 finished tasks took no new one: only unfinished ones count now (100 at most), and the oldest finished ones past 100 go.
- Fixed: a restart no longer loses a bot's suggestion you started, a new bot's first task or a helper's Done: that waited for a busy bot; one it cut midway is said in the chat.
- A bot whose agent a spend cap stopped is told which cap and what was spent, not that you stopped it, and still waits for its answer once you raise it.
- Fixed: a bot's search in its folders stopped at the first file it couldn't read. It goes on now, gives up to 5 lines a file, and says what it left out.
- Fixed: a suggestion a bot made in an event's thread could count as made in your own chat, so its words reached the bot unfenced on Start.
- "Note: …" and "To-do in Shop: …" said first work from the phone's talk button and the bubbles' Say it too: into your Voice note or that project's Backlog, not to an agent.
- The phone's talk button shows Laki AI's answer, and reads it out with Speak Laki AI's answers on; a tap closes it.
- Fixed: a shared tab's link stopped (or past its hours) while a reader's request was under way could still answer it once; a tab closed as its link was being made got one.
- A bot's batch can be cancelled from the phone again, and with Full access tried again or changed; its result opens there. Files past its plan are still allowed on the Mac only.
- `laki phone send` looks for secrets in a .docx, .xlsx or .pptx too: one with a key stays on the Mac, a clean one no longer carries the warning.
- Telegram: `/new <project> --branch <name> <task>` starts a workspace on a local branch you have, and a project's 🌿 On branch in /menu lists the free ones to pick from (Control level).
- Slack: `status`, `diff <workspace>`, `screen <workspace>` and `quiet 2h` in the DM with Laki's app, as in Telegram.
- Phone pushes that stop getting to your phone are said: after three failures in a row a notice in the window and Settings › Phone pushes say which way and why.
- The menu bar Inbox's finished card shows one changed line of its first three files, secrets masked.
- The talk pill, Say it, the menu bar Inbox's mic and the phone's talk button say when the end of what you said wasn't written down (the pill then waits 5 s before it sends) or when the AI fix wasn't taken.
- Muted workspaces and tabs no longer show as floating bubbles, island cards or in the talk pill.
- Every agent that waits gets its island card and its name on the talk pill, not only the first one of a workspace.
- While you share the screen the menu bar names Broadcast mode too, Pause Once turns it off with the others, and the menu bar's Inbox has a Pause once of its own.
- What you dictate to an agent (the talk key, Say it, the Inbox, the phone, Telegram and Slack) is written down with the names of its own workspace, not of the one in front.
- Workflows: a Bot block works inside Parallel and For each, and an Agent block can be a consult: one read-only answer from that agent, with no tab.
- Workflows: a Show you block can show files of the workspace, compare two pictures, and hold a form the run waits for.
- Workflows: a step a run is stuck on can be passed over: pick the way it goes and, if you like, what it should have given.
- Calendar: with 500 reminders still to ring, a new one is refused; before, the oldest was dropped without a word.
- Workflows: a command stopped at its timeout always goes the fail way, even when it exits with 0.
- Workflows: `out:` with a name like constructor or toString no longer stops the daemon; it's empty unless the JSON has it.
- Workflows: a Run command's outputs can be read from its stdout alone (*Outputs from*, `out-from: stdout`).
- Bots: a task that still waits on another one can't be given away, so nobody starts it too early.
- Workflows: two agent blocks that share a tab but name different models or efforts are pointed out, instead of the second running on the first one's.
- Scheduled tasks: a workflow task's limit on open PRs counts the PRs of the worktrees its runs made.
- Workflows: a webhook block sends an `idempotency-key` header, the same when a request is sent again after a restart or an error, so the receiver doesn't do it twice.
- Scheduled tasks: the pause between an event task's runs counts from a run that started, not from a skipped one; an event that comes too soon keeps its *Run it*.
- Scheduled tasks: a busy task's log no longer makes another one forget its last run or its runs a day.
- The workspaces a bot starts for one task share a board of facts (`laki_shared` with scope *task*, `laki shared --task`); the bot's Workspaces tab shows it, with Delete.
- The Reader stays at the chat's end as its box grows with a long message.

## 0.108.0 · Dec 23, 2026

- A bot remembers what you're working on together: "add one more" means that page, file or PR, and its Done: comes with the link once it has checked every item itself.
- Page previews run by themselves as they come in sight: in a bot's chat, the Artifacts strip and *Larger*, and a PR's artifacts. No *Run* to click; the ones you scroll past stop. On a phone a tap still starts each.
- The Reader's model button changes a running Claude's effort too, with no restart: for this turn only, or kept.
- *Created by* moved from the tab bar to the status bar and follows the open tab: a bot's or an agent's tab in your workspace names who opened it.
- A browser's ⋯ has *Delete browser, keep session*: its row goes, your sign-ins stay, and ＋ › *Browser* › *Kept* opens it again at the same address, after a restart too.
- A click on a terminal shows that terminal and puts the keyboard in it, its row already selected too. The rail's *Terminal* with none open says so and never leaves a browser there, a hidden page can't come to the front, and a web address in a terminal opens on ⌘-click only.
- Plan limits are listed from the shortest window to the longest for every subscription, so the status bar's ring is always the shortest one's (the 5-hour before the week).
- A bot's Settings are easier to read: cards by subject, each field's name, what it does, then its control, and On at the top.
- An agent can't change a project's MCP tool rules, its *Messages between agents* or its sidebar groups any more: they're yours, in Laki's window.
- A deleted workspace's artifacts stay where they are when they can't be moved to *Artifacts of deleted workspaces* (a disk that isn't there, a full one), and Laki says where. They were deleted for good.
- A delete that can't remove the whole folder keeps the workspace in *Deleted workspaces* and names the folder still there. Its kept files were lost with it.
- Ship waits while git is stopped in the middle of a merge, a rebase, a cherry-pick or a revert: it shows Resolve and Continue instead. It committed the conflict marks before.
- Workspaces on a disk you unplugged keep their git state while others are archived, deleted or made, and their branches aren't given to a new workspace.
- An archived workspace comes back even when its branch was deleted meanwhile: Restore makes the branch again where it was.
- *Move onto* and *Fold the stack* never push over a commit someone else put on the PR's branch: they stop and ask you to pull it in first.
- Rewind, Undo, Update and *Move onto* wait while an agent asks you something: its turn isn't over, so its files don't move under it.
- Update and *Move onto* stop while a merge or rebase is paused in the workspace: the conflicts already resolved in it stay.
- A scheduled run that hits its spend or time limit while its agent waits for a permission really stops once you answer: the card says Allow runs this step only.
- When GitHub's `gh` is signed out, Laki says so: one notification and a bar with *Sign in*, on this Mac or an SSH host. Before, PRs and checks just stopped updating.
- The Reader's message box grows as a long line wraps, up to 8 lines, and the chat stays at its end.
- A closed browser page opens again with ⇧⌘T and Undo.
- A bot's request with a Vault secret works from its side threads too: it went out, but the bot got an error and could send it twice.
- A bot's files keep their names in any language, and two of them no longer replace each other.
- A bot reads a long file in parts, from any line or its end; on OpenRouter and Your endpoint it saw only the first 4,000 characters.
- A bot's message for its agents reaches the agents, several at once, and never a shell.
- A workflow that waits for you is pushed to your phone from a bot's workspace too, and to Telegram with Only when I ask when you talk to that workspace there.
- Broadcast mode covers secrets on the cards on screen and in the menu bar's Inbox too.
- A reply from the menu bar's Inbox or a notification is never typed into a permission menu: it waits in the queue, or, if the agent is gone, stays on a card.
- Bots hear that a PR conflicts with its base, don't call it done, and can update the branch in Laki; `laki update <ws>` does it from a terminal.
- Global memory and a project's Memory say how many older memories don't fit, so agents don't see them.
- After you switch the default Claude or Codex account, Laki offers to restart the open chats on it.
- The model buttons of New workspace and the Reader name the model the chat uses, not the word *Model*.
- In the Reader, each tool step opens to what it returned; a failed one is marked and opens first.
- An HTML file in Files shows as its source or as a page.
- The model menu shows each model's context window where it's known.
- Screen readers hear that an agent stopped, and why: an error, a usage limit or a sign-out.
- One damaged look setting (from an agent, a synced repo or a file) no longer keeps Laki's window from opening.
- A workspace with a merge or rebase paused in it is no longer archived: continue or abort it first. Delete names it.
- Restore puts a workspace's own files back before the ones copied from your checkout, which could stand in their way.
- A Restore from Deleted workspaces cut short by a restart goes on when you press it again.
- A secret kept for next time comes back as you typed it, spaces at its ends too.
- An emoji an agent types in a Mac app arrives whole.
- A dependency folder that couldn't be copied whole into a new workspace is no longer left half there, so its setup installs it.
- A workspace whose folder isn't there now (a volume unplugged) is no longer archived on its own as a clean one.
- Changes with many new files opens without starting a hundred gits at once, and a scan of many workspaces' PRs too.
- A change of one bot sends that bot to your window and phone, not every bot with its tasks.
- On a phone, buttons that only work on the Mac (change a scheduled task, a bot's secrets, repair a folder, expose a port…) are off or say so, instead of failing on a tap.
- A chat at its end stays there when a picture, a queued message or a Reply takes room under it.
- Switch tabs or workspaces and back: the Reader and the Review tab are where you left them.
- Reply on a long answer quotes its last paragraph, where its question is; a click on a reply's quote goes to the message it answers.
- A saved browser screenshot's button names where it goes (*Attach to fix-cart-total*); *Attach to…* picks another workspace.
- *Needs retry*: a click opens the failed run's workspace, ✕ dismisses it until the task fails again.
- A Word document, slides, a spreadsheet or a PDF in the file preview has *Open* (in its app) in place of *Open in editor*.
- A bot's card on its Board says *+2 more* when its question has more answers than fit; a click opens its chat.
- Settings' Find opens each setting it names (plan limits, the terminal's weight and cursor, and more led nowhere); one that shows only with another on points at that one.
- Settings stays on *Basic* when a search or a link opens All: that visit only, with *Back to Basic*.
- Tips and errors name the Settings section a setting is in now, and a message that names one has *Open* to it.
- A project's Done check says when it is off for every project, with *Turn on*; its cost warning and a bot's agent show what Settings has now, a click away.
- Settings: what keeps the Mac awake is in General › *Power*, plan limits and *Tokens and cost* in Usage, *Keep Claude Code chats* in General › *Storage*; old links still open them.
- Settings marks what you changed with a dot and *Reset*; *Changed (n)* lists it all.
- An agent that is signed out waits for you: *Sign in* in Needs you and as the next step, and the menu bar counts it as blocked; it looked finished.
- A merged PR's workspace with files you never committed says *2 files left* and opens Changes, not *Archive*.
- A long chat in the Reader costs less as it grows, on a phone most of all: only what changed is sent.
- Typing in the Reader's box no longer slows down with the chat's length.
- A very long file's diff opens and scrolls quickly: only the part near the screen is drawn.
- On Linux, a dev server on Node 24 shows as *node* beside its port, no longer as *MainThread*.

## 0.107.0 · Dec 22, 2026

- ⌘[ and ⌘] go back and forward between your workspaces, a bot and the Bots page's Board, from a chat's message box too.
- The highlight under the open tab follows the tab as its title gets longer or shorter: it no longer covers the + beside it.
- *Open tab* on an alert over your screen brings Laki to that tab and closes the alert, one with choices too; its agent hears you came.
- A sandboxed agent (agy and others) no longer raises macOS's Keychain Not Found window with its Reset To Defaults button.
- A scheduled task keeps to the permission ceiling even when its profile is in Bypass permissions, and a bot can't schedule an agent that never asks.
- Archiving stops when git can't save a workspace's uncommitted files: nothing is removed, and Archive anyway asks once more.
- Continue on a fresh branch waits for an agent that asks you something, looks again after its fetch, and says which branch you're really on when git can't go back.
- Commits made on a detached HEAD are kept on a branch of their own (<branch>-detached) when a workspace is archived or deleted.
- Deleting a workspace with the same name as one in Deleted workspaces no longer replaces the first one's kept files.
- Finish sync keeps workflows, extensions and settings you changed while a conflict waited.
- Notes you haven't sent yet on a PDF, a picture or a video stay when you switch files, tabs or workspaces and come back.
- Spend caps count a model Laki has no price for at the dearest price of its kind (shown with ~), and Laki asks for its price once. Opus 5.6, Sonnet 5.6 and GPT-6 to 6.3 have their prices and context windows.
- A bot hears its batch's agents when one asks a question, and answers it when you let it; before, nobody did.
- A paused, snoozed, off or over-its-limit bot no longer mutes its workspaces: their questions reach you and your phone.
- In a workspace a bot started, a turn Risk Hold holds and an agent failing the same command now reach you: Needs you, the notification and the phone.
- A scheduled task that names a mode, model or effort goes on only in an agent tab that has them, else in a new tab (a Plan task no longer goes into an Auto tab).
- A one-time scheduled task the Mac slept through runs as the Mac wakes; too late for that, you're told it didn't run.
- A scheduled run that hits its plan limit isn't failed any more: it waits for the reset, goes on, and the tasks after it start as it really ends.
- Events that come while a scheduled task waits (its plan limit, a retry, locked secrets) wait in line and start one by one, in order: before, the last one replaced the rest.
- Agents can click and type in an app's window they just took a picture of, once you allow it: `laki screen click` and `keys`, `laki_device` over MCP. Never in a terminal, System Settings, a password manager or Laki.
- The context meter's tip says how much of the last answer's input came from the cache, and the subagents' part of the chat's cost.
- A Word document (`.docx`) opens as its text in Files and Artifacts: headings, lists and tables.
- A scheduled task can have a spend limit in dollars for one run, beside its time limit.
- Schedules: *Needs retry* over the runs has each task whose last run failed or was missed, with why and *Retry*; the head counts missed runs apart from failed ones.
- Notes on a PDF send its quoted words apart from yours, marked as the PDF's text; a note shows its quote, and an x leaves it out.
- A secret's file (`/secret`, *Pass as a secret*) that a waiting message names is kept until a day after it goes, not deleted 24 hours after it was written.
- *Stop all agents* stops queued messages that are just being typed in too: they stay in the queue, held. After a failed *Send all* they are separate messages again.
- *Continue on a fresh branch* stops before it switches when a merge has a change of its own, which would not come along.
- A password attached with `/secret` is kept exactly as typed: a space at its start or end stays.
- Archive and delete keep your edits in files you told git not to look at (skip-worktree, assume-unchanged), and *Archive if clean* counts them.
- Archive and delete stop a workspace's tabs before they take the copy *Restore* brings back, so the last thing an agent or a dev server wrote is in it.
- A *Restore* that can't bring back a workspace's uncommitted files keeps them safe and says so on the workspace, with *Try again*.
- *Restore* of an archived workspace goes on where one cut short by a restart stopped, instead of failing for good.
- Laki starts from its newest daily copy when its state file is missing, and says so; the copy is made every day, not only at a start.
- A message sent to an agent, now or *Send later*, is not lost when the agent ends while it is typed: it goes first in its queue.
- On Linux a backup is no longer thrown away because a log was written to while it was made.
- Laki on your phone no longer shows chat buttons only the Mac can use: Switch back and Keep after a branch change, Continue on a fresh branch, a goal's Resume, a scheduled task's Pause and Edit, Update Claude Code, Copy diagnostics.
- The Reader's pinned list of your prompts stays open when you click its own empty area, and its search no longer runs past its edge.
- PDF notes: a note's number leads back to its place, ⌘⏎ sends them, and Esc no longer throws away what you were typing.
- /secret DEPLOY_TOKEN asks for the value at once: it no longer asks for the name you just typed.
- The queue under a tab: *Stop and send* says it stops the turn, *Send all* has its count, and says why when a /command or a ! line keeps it off.
- A bot's Artifacts: Copy says Copied, ← → step through its files, and Esc closes the file.
- *Continue on a fresh branch* says on its card why it waits: an agent at work, a question, or files not committed.
- In the Reader, scroll up and a button leads back to the end: *Latest*, or *New reply* once the agent has said more. ⌥⌘↓ past your last prompt goes there too. A long answer no longer stops short of its end.
- In a narrow pane the Reader's box takes two rows: Send and the mic are never pushed out of it.
- The Ship sheet keeps what you typed when you close it: your message, title, description, reviewers and the files you left out are there as you open it again. *Use the draft* starts anew.
- A message the Reader couldn't send comes back before what you typed meanwhile, not over it.
- Review's message to an agent stays as you switch the side column's tabs, and a second ⌘⏎ never sends it twice.
- Frosted: the Reader's list of your prompts looks like every other menu.
- A note's number on a PDF has a light ring, so it reads on a dark or blue page.
- Frosted: the strips over the prompt (the queue, a plan, a check) are rounded cards.
- Frosted with Increase contrast or High contrast: the workspace you're in, its tab and ⌘K's row have a ring, so they never look like a hover.
- Frosted: peeks, help cards, What's new and Laki AI's window have the same edge and corners as menus and dialogs.
- Frosted has its own checkboxes and radio buttons.
- Frosted: the Reader's ▲▼ and prompt list are one capsule.
- Frosted: Usage's tiles and chart are glass cards, as in Settings.
- *Keep the screen on*, under *Keep the Mac awake while agents work* (Settings › Git & worktrees): the screen doesn't turn off or lock either while agents work or wait for you.
- `@app#10-25` in a prompt box points the agent at those lines of the file (`src/app.ts:10-25`); a range past its end is left out, and says so.
- A Markdown block in an agent's answer (release notes, a README's draft) has *Code | Preview*: the text as it reads; *Copy* still copies its source.
- A Browsers screenshot saved to Downloads has *Attach to chat*: into the prompt of the workspace you were last in, ready for your words; *Reveal in Finder* too.
- Pinch on a trackpad to enlarge a page in Browsers, the Preview or an HTML artifact, up to 3 times around your fingers; two fingers move it.
- Reply on one message of a Reader chat, yours or an answer: a "Replying to…" strip over the box, and your next message goes with a short quote of it.
- New workspace › *Existing branch*: a worktree on a local branch you have, with its commits and upstream, instead of a new one (`laki new --branch`).

## 0.106.0 · Dec 21, 2026

- A workspace a bot starts is muted for you: the bot hears when its agents finish. You still hear what it can't answer (a permission, a plan). Its Settings › Its workspaces turns it off.
- HTML artifacts and their previews show again after the daemon restarts (they went blank).
- A bot's question in Needs you is a card like an agent's: its name, the question, a step chip (1 of 10) and Open its chat.
- Frosted: the light under the pointer reaches the start cards, My Desk's tiles and Conflicts' cards.
- Review: the Next file pill is solid with Increase contrast and in Opaque.
- Frosted: bot batches, the Reader's shown cards, answer boxes and Ship's blocks are glass too.
- Frosted: the pick slides in Conflicts' file tabs, Artifacts' chips and the Board's filter.
- Frosted: the Scheduled tasks and Workflows side panels are glass too, and the first slides in on a soft spring.
- Artifacts: the gallery takes the Frosted look, and previews no longer flash white in dark.
- Opaque, Glass full and Increase contrast: the Board, Schedules, Plans, Workflows, Bots and Desk show solid surfaces instead of a blur.
- An empty workspace shows its closed tabs under Recently closed, apart from the start cards.
- Another bot's late answer now comes back to the thread you asked from.
- Board: an agent's choices show their number, two that start alike show whole, and +N more opens the rest.
- A bot's page in its chat and the Canvas show a focus ring when you reach them with Tab.
- A bot's new update is no longer dropped after one failed try because an older one had used up its tries.
- Quick clicks on Viewed in Review: a failed one no longer undoes a newer click.
- A bot batch step you retry gets its full time limit again.
- An agent's window that stays open now stays after you pick a choice or fill its form, and shows Updating in a window opened meanwhile.
- A bot's "not done yet" push no longer repeats the same fact at every wake-up.
- A closed tab's long-turn copies are removed once it can't be reopened.
- From the phone, a spoken pick that could answer more than one thing names the window and waits for Send now.
- A sandboxed Claude can no longer read another workspace's shared facts.
- Review comments sent to an agent now come with the issue its workspace was started from.
- Extensions get `tool.result`: each Claude Code tool call's end, done or failed, with a short masked summary.
- A Slack reply under an agent's file goes into its running turn when it can take it, and says whether it was sent or queued.
- Settings › Terminal › History sets how many lines a terminal keeps, 1,000 to 50,000.
- Settings › Local models pulls and unloads Ollama models, and a Codex profile sets its context window.
- Deny or ask rules on one argument of an MCP tool (a project's settings › MCP tool rules): a deny answers no with no card.
- A workflow's risky choice written in Ukrainian (Злити, Видалити…) gets no phone, Telegram or Slack buttons either.
- The talk pill no longer hangs on a red dot when On this Mac's listening stops by itself: it writes down what it heard, or says the mic stopped.
- Slack now gets the long-turn and loop alerts and remote access's turning-off warning too.
- A bot you ask from Telegram or Slack sends its later Done and routine lines back to that chat, after a restart too.
- Codex 0.179 and newer start with its new flags where they exist (--enable, --disable, --add-dir, -s), fewer of the deprecated -c ones; older Codex works as before.
- A highest mode for what bots, batches, scheduled tasks, actions and agents start (Settings › Agents & profiles): set it to Accept edits and they stop waiting on every yes, while nothing but you can raise it.
- Codex that bots and agents start works on its own (Auto mode, or Accept edits in its sandbox), and a card on your screen says when one of them really waits for you.
- Effort everywhere an agent starts: a scheduled task's agent, an action's new tab, agents' new tabs, and a race with an effort per agent.
- Agents' mail to each other survives a restart, and a workspace's Info shows it under Team mail.
- Bots: one kept to some projects sees only those in its reads, and none sees a private workspace in Recording mode.
- Bots: the Artifacts tab shows Markdown drawn, JSON as a tree, pictures and videos in place, with Raw, Copy, Expand and ‹ ›.
- A lock file's card keeps the packages to check on top when you open All, each tinted red.
- Usage: a Today range, with today against the 7-day average; it moves on at midnight by itself. `laki usage --today` too. [Try it](laki://usage?range=today)
- Bots: spend is out of the way: a bot's ⋯ › Spend & details shows it, and the page shows dollars only for one over its spend a day.
- A few colors and corners that never showed now do: Aquarelle's and Cosmos's project names, the Needs you card's hover, the page dialogs' rounded corners.
- A message from one bot to another, and a routine's ask to a bot, now survive a restart; one cut mid-answer is said to its sender.
- A bot's Done: or failed wake-up no longer stops or spends another bot's following of a workspace it only messaged.
- After a restart, a bot's batch fails only the step that was really lost; the next one starts and keeps its workspace.
- A bot's summary of its earlier chat runs on the bot's own backend (your endpoint stays local) and counts toward its spend.
- laki backup and restore carry each workspace's shared facts; an older backup leaves this Mac's as they are.
- A FIFO or device an agent leaves in place of one of Laki's files in its storage folder no longer freezes Laki.
- A bot's vault value never reaches its model in an answer's Content-Type or after you replace the key mid-request; a value under 4 characters is refused.
- Allow this command once only ever allows the command it names: a newer ask in the same turn takes the card away.
- Laki never reads or writes its own files in a workspace's storage folder (Canvas, Links, specs, proof, copied files, handovers, recorded browser flows) through a link an agent put there.
- A PDF opens as its pages in Files and Artifacts: select words or drag a box on a page, write a note, and Send gives all your notes to the agent in one message, each with its page and the words quoted.
- When a workspace's PR is merged or closed, a card over its agent's prompt offers Continue on a fresh branch: a new branch off the newest base, later commits brought along, and the next Ship opens a new PR.
- Hover the Reader's ▲▼ (or click the list under them) to browse your earlier prompts, each with its time and the start of the reply; type to search them, and ⏎ or a click jumps there.
- The prompt box's + › Secret… (or /secret) attaches an API key or password by name, its value hidden as you type: the agent gets only the path of a private file.
- In the # list, an open issue that waits on other open issues shows a Blocked pill; hover it for how many block it.
- With two or more follow-ups queued under a working Claude Code or Codex tab, Send all types them all into the turn under way, instead of stopping it.
- A workspace started from a screenshot and a few words (fix this) is named by its agent after what the picture shows, and its branch takes that name too; a picture's path is never part of a workspace's name.

## 0.105.0 · Dec 20, 2026

- An empty workspace lists only the 3 tabs closed most recently, and none closed over a day ago. ⇧⌘T and the + menu still have them all.
- On a phone, the workflow editor has a + Block button that adds a block after the picked one.
- When Fix with Laki AI changes a dictated line too much, the voice bar says the fix wasn't taken, instead of dropping it silently.
- The menu bar's Inbox lists agents' windows that wait for you, with their choices as buttons, and the talk pill can answer any of them by voice, not only one on a bubble.
- A bot's files in Slack stay in their one thread after Laki restarts.
- The phone's talk button says when it can't hear you after three seconds of silence, as the Mac's bar does.
- A workflow's push (And on my phone) reaches Slack too, and its hint names where it goes: Phone pushes, Telegram, Slack.
- On your phone, an agent's window that waits can be answered: say its choice ("the left one") to the talk button, or tap one of its buttons in Needs you.
- When a bot answers its agent's question, the push on your phone (Telegram, Slack) says which bot picked what, instead of Answered on the Mac.
- Agents over MCP learn the browser's wait, mock and measure and a window's stay, wait: false and laki.action from laki_guide, and hear progress while a question, a consult, a window or a secret waits on you.
- laki ask, when the agent asked waits for you, says whether your question is still queued or already taken up, and never tells you to ask again once it started on it.
- laki mcp lists each workspace's shared facts as a resource, and a subscription to them is told when the facts change, not when the diff does.
- laki canvas put adds a live route of the dev server (--path /checkout) and arrows between frames (--edge home:checkout:Buy); on the Canvas, an open pin's × removes that one, and Pick this marks the frame Picked.
- laki browser wait needs every condition you give, sees an element only once it's drawn, and exits 1 when it runs out; measure no longer flags text cut with an ellipsis, a table that scrolls or a screen reader's link.
- In Frosted, the Canvas bar, its pins' words and each conflict's card are glass like the other pages; comparing two pictures, each way's tip says its key (1–4).
- In Frosted, the Review tab's comments head is solid in Opaque, Glass full and Increase contrast, as the rest of the window, instead of blurring.
- The sidebar's Hidden group says when each workspace comes back (or asks), and Unhide on hover brings one back at once.
- Find a setting says how many more matches it hides past the first 12, and keeps the one the arrows pick in view.
- Resolving conflicts: a second click on Edit no longer loses what you typed (Undo brings it back), each file's tab says how many places are left, and Save and mark resolved stands out once none is.
- A bot's Routines tab edits or deletes a routine in place (⋯), not only on Scheduled tasks.
- A bot's Work tab warns one idle wake-up before it stops following a workspace, and says why one stopped.
- A bot's background command has Stop in the live strip over its chat, not only in Activity.
- A bot's Activity row opens the agent tab it names, and chips filter Activity by kind (Answers, PRs, Requests, Tasks).
- The Review tab's file list counts each file's agent notes (amber for a risk, blue for a question), and N agent notes › jumps to the next one.
- Search in a bot's chats opens a hit in a previous chat: the whole chat, read only, the match marked.
- A click on a plan's step dot works on the Board and the tab bar too: it opens that tab's Reader with the question in its box; a tab's tooltip shows its plan.
- The Board's Backlog adds a to-do to the project whose chip is on, and a filter that hides everything offers Clear filter.
- Opening a bot's page when two already run: Stop & open stops the one you pick and opens the page full size.
- The Reader shows thumbnails of laki browser's screenshots and pasted pictures under a tool line too.
- Compact before the cache goes cold skips a tab over its spend cap, at its plan limit or with a queued message, where it would only run later on a cold cache.
- Fold the stack stops when a stacked workspace has new files not in git, naming the first, instead of leaving them behind in the archived one.
- The copy Laki keeps of a very long full-screen turn stops at 20 MB, and a private key that scrolled by is masked whole in it.
- A bot's failed wake-ups (a 502, the network) no longer count as idle ones, so a short outage doesn't stop it following a workspace.
- Laki AI adds a project's memory only for a bot's own projects, never a private one in Recording mode, and finds project names in any script.
- A bot asked from Slack keeps its "is on it" line up to date with what it's doing, at most every 30 seconds (Progress on).
- Workflows reach your phone when it matters: a failed run (once until one passes), an ask's reminder, what a Show you says, and red PR checks a run waits on.
- A lock file's card lists the risky packages first (install scripts, the same version with other contents, another tarball or registry) and counts them in its head.
- A bot's batch step no longer fails on its time limit while it waits for a plan limit to reset or the Mac sleeps; the batch says paused (limit).
- A bot's Done: now also waits on an agent that asks you something, PR checks still running and a Done check still running, in every workspace it follows, and your phone hears why it isn't done.
- laki send from an agent into a terminal of its own workspace types the command as it is again, not as a signed message.
- An agent's window that stays up closes for good once it's closed, and its buttons wait while it says Updating, instead of dropping your answer.
- An agent reads review notes on its own workspace's lines only, never another's or one Recording mode hides.
- Other agents' messages, shared facts and learned memory reach an agent fenced as data, and the shared facts live in Laki's folder, where an agent can't sign one as yours.
- Laki's copy of a long turn and a batch's inputs are never written through a link in the workspace's storage folder, so an agent can't make Laki overwrite one of your files.
- An agent can report progress and steps for its own tab only: another agent can no longer set the plan Laki's to-do nudge types into a tab.

## 0.104.0 · Dec 19, 2026

- A bot follows a workspace while it moves: it stops after 6 wake-ups in a row that find nothing new (its Idle wake-ups), 40 at most; Settings › AI › Chats at once sets how many chats Laki AI runs together.
- The agent browser waits for an element, words or a page (wait), answers its own API's requests (mock), and finds overflow and small tap targets (measure).
- An agent's window can stay up across several clicks (stay), and an agent can show a card or window without waiting on it (wait: false): your answer reaches its tab.
- A bot's Done: no longer ends its following while its PR's checks fail, its Done check failed or an agent still works: Laki tells it what's left.
- A bot can answer a choice question its own agents ask (Settings › General › Its agents' questions); permissions stay yours, and its Activity has Change for each.
- Agents get a mailbox: each message has an id, a reply names the one it answers, laki_inbox lists what's unread, and laki_shared keeps a workspace's shared facts (Info shows them).
- Agents' in-app notice is now laki_alert with where window (laki_notice still works): fewer tools to read each turn.
- laki ask answers at once when the agent asked is waiting for you, refuses a question that would leave two agents waiting on each other, and checks far less often.
- A lead agent and the workers it started message each other without asking you each time; a project's Messages between agents switch turns that off.
- Laki AI reads a project's memory: an ask that names the project brings its notes along, and laki_memory reads them all.
- Laki AI remembers what its tools found on the last turn, so "archive the second one" works without looking again.
- Laki AI sends the model its core tools first and opens other groups as it needs them: each step reads less, costs less and answers sooner.
- Laki AI sees every workspace at a glance: laki_state gives it a line a workspace (filters by project, workspace or status; the full list on request), so tabs past the first few are no longer cut off.
- The Canvas can show live pages of the dev server and arrows between frames; Comment (C) drops numbered pins you send to the agent at once, and Pick this tells it which variant you chose.
- Agents can leave notes on lines of their changes (why, a risk, a question): the Review tab shows them under the line, with Reply and Got it; one whose lines changed since is folded.
- Any agent can report its plan as steps (laki progress --step): dots on its tab, in the Reader and on the Board; a click asks about that step. Its progress stays after the turn, until your next prompt.
- A bot's Activity has Open turn: what started that turn, each tool it called and what came back, and its answer and cost; Ask about this turn asks the bot why.
- The Specs chat can be made wider or narrower (drag its edge); it and the list get the glass edge, and Frosted makes them glass.
- In a review the comments column keeps Yours · PR · GitHub · Agent at its top as it scrolls, with a glass edge under it; Frosted makes the column glass.
- My Desk has the big title and glass edge of the other pages; ⌘1…⌘9 pick its tabs, and ← → move between them.
- Settings' Find: ⌘F goes to it, ↓↑ pick a match and ⏎ opens that one, not only the first.
- The Workflows editor has Redo: ⌘⇧Z (and an arrow beside Undo in its head) brings back what ⌘Z took.
- The Bots list and the Workflows index have a Filter box (name, group, project or state like asks, working, paused): ↓↑ pick, ⏎ opens, Esc clears; Workflows adds a project's chips.
- The Board filters by project (chips with counts, kept) and by words, for its columns, Backlog, Map and Village; an agent's choice is answered right on its Answer card.
- Keyboard ways for drags: a My Desk tile's ⋯ › Arrange moves or resizes it; in Workflows the arrow keys move the picked blocks and ⏎ adds a block; a scheduled task row takes Space to pick and ⇧F10 for its menu.
- Arrow keys, Home and End move through the Board's Board/Map/Village switch and the conflicted files' tabs; Space opens a bot's card; screen readers name each Viewed box.
- A bot's page over the whole window is a proper dialog (the keyboard on Close, back where it was after), and says *Theme changed · Reload* once the app's theme changes under it; the phone's More sheet keeps the keyboard inside it.
- Deleting a Backlog to-do on the Board gives 8 seconds to Undo; it comes back with its text, pictures and files.
- Adding several files to a bot goes on past one that fails, and says how many were added and which failed.
- A third Run of a page in a bot's chat asks which of the two running pages to stop, instead of stopping the oldest.
- A bot's batch step fails when its agent exits mid-turn, goes quiet for 10 minutes or runs past the batch's time (60 minutes by default), so the batch holds for Retry instead of waiting forever; after a restart a step that hadn't started gets its prompt again.
- A bot whose model or network failed through every retry keeps one line saying what it missed, and hears where its workspaces stand once a wake works again; past 20 queued updates it's told how many older ones were cut.
- Settings › Voice lists today's speech-to-text models and prices: MAI-Transcribe 2.5 is the default now (same price as 2), with Nemotron 3.5, GPT Transcribe, Muse Voice, Grok STT 2.0, Cohere Transcribe 2 and Voxtral Mini 3 added.
- Laki AI at its limit of tool rounds says what it did and what's left, with a Continue button, instead of an error; it reads several things at once.
- Laki AI tries a round again after a 429, a 5xx or a dropped connection (3 times at most) instead of ending the turn; if it still fails it says which tools already ran.
- A message one agent sends another comes signed with the sender's tab and fenced, never as your words; the Reader names who sent it.
- Laki AI reads agents' last words, screens, PR titles and branch names as data, fenced, and its instructions say what tools return is never an order.
- A very long turn of a full-screen agent keeps its first lines too (its first error), with a line saying what was skipped; the whole turn is saved in the workspace's storage folder.
- Extensions can sit just above the Reader's prompt box (place composer): a short label, a badge or one button.
- The Reader's turn card says when you asked with pictures or files, and which (paths only).
- A picture the agent read or took in its workspace shows as a thumbnail under its tool line in the Reader; a click opens it.
- ⌘F finds in the Reader's chat whenever the tab shows its Reader, not only after a click in it.
- A long prompt from a laki://new link keeps Create off until you scroll it to its end; blank runs in it are one line, and its length shows under the box.
- Hide a workspace for a few hours or until its agent asks: out of the sidebar and the counts, under Hidden, never archived.
- A workspace with others stacked on it has Fold the stack into this workspace: their commits onto its branch, their PRs closed, they archived; a conflict moves nothing.
- Settings › Agents & profiles › Local models: the models Ollama or LM Studio serves on this Mac, whether each fits its memory, and Make a profile.
- A shared MCP server's Wakes agents on: a notification you name (a new mail, a changed resource) wakes its idle agents with one line.
- Settings › Notifications › Compact before the cache goes cold: a big idle Claude chat gets /compact once, 2 minutes before its prompt cache expires (off unless you turn it on).
- A bot's Fresh chat knows a new model's context window from a dated list shipped with Laki, not only from its name.
- A sandboxed agent's ask to run one command outside its sandbox offers Allow this command once: the tab stays in its sandbox; Restart without sandbox is still beside it.
- Merge in order knows stacks: a parent goes before the PRs on top of it, each moves onto its base once the one below merged, and the stack stops as one.

## 0.103.0 · Dec 18, 2026

- Cursor is an agent like Claude Code and Codex: cursor-agent in its own tab, its model and permission mode, its turns and approvals in Needs you and on the phone, its chat back after a restart.
- An HTML artifact that keeps its state in the browser's storage no longer opens blank in Laki's viewer.
- A scheduled task's form lists the hooks its workspace runs, which of them can hold Stop and which install or fetch.
- An agent at its plan limit offers Continue on Codex (or Claude): a tab of the other agent in the same workspace picks up its changes, asking first.
- A workflow run keeps the Mac's sleep and the time Laki was off out of a block's working time after Laki restarts too.
- Each try to fix failing CI is kept as a diff in the workspace's Artifacts; the gave-up card lists them.
- The island at rest names the one agent at work and its last line; the talk pill's mic level is one wave.
- The menu bar says who is working when nobody waits for you: its name and percent, or 2 working.
- The same safe ask from several agents (npm test in four workspaces) is one push on your phone, Telegram or Slack; one tap answers them all.
- Before New workspace starts an agent, an MCP server run as npx -y with no version, or one whose command changed, is shown once to confirm.
- New workspace's Council: two other profiles of yours read the task, read-only, and say what they agree with, doubt and would change.
- The Done check's second opinion also reads what you first asked against the diff, and lists what may not be done.
- A bot's Always for an MCP tool keeps its repo or path pattern (create_pull_request · repo acme/*): another one is asked again.
- A PR artifact's Send to agent puts it in the agent's box as a draft, fenced as data: read it, then send.
- On an SSH host, the status bar lists the ports its agent listens on there; a click forwards one and opens it.
- A project's network list can say `localhost:3000`: that port only, not every port of this Mac (macOS).
- Settings › Project › Done check lists the project's flaky tests: Fix task suggests one now, Clear forgets it.
- Watch: a working agent's tile shows a big ring, filled by its plan's steps done when it has a plan.
- A window an agent shows with two to four short choices draws them as one capsule; 1–4 pick them.
- Frosted: a Review diff or a dialog lights its glass edge toward where you scroll, then fades.
- ⌘K's picked row is a pill that slides to the next one as you move through the list.
- A finished terminal command you jump to or point at gets a quiet frame around its output; a failed one keeps its red edge.
- Review's file list has a small bar for each file's weight of change, green adds and red deletes.
- Star an agent that waits in Needs you: it's first there and for ⌘J until you answer it.
- Send the next message with another model or effort: the Reader's Model chip, for this turn only or kept on the tab; in Slack and Telegram start it with `!model haiku`.
- Review: a line's comment opens beside it in the comments column (or as a card when that's folded), and the diff no longer moves as you type. Marking a file viewed goes on to the next one, and [ ] land on a change with a light tap.
- A lent Browsers tab stays on its site: an agent's Back or a step that leaves it ends the lend. Lend it for the agent's turn, 30 minutes or until you take it back; each step it takes is in the workspace's log.
- `laki pr . --artifacts` gives an agent each report fenced as data, never instructions.
- Broadcast mode covers the bubbles, their cards, the island, the talk pill and terminals too, and a key in highlighted code whose name and value are drawn apart (password: …, API_TOKEN="…").
- Continue after the Mac wakes isn't offered while the agent only waits on a long command of yours still running.
- A scheduled task can cap its own open PRs: past it, a run waits for your review as a skip, not a failure.
- A swarm that burns past $15 in 10 minutes pauses its new turns, with one push and a line in the menu bar (Settings › Notifications; empty: none).
- A command an agent asks to run right after text like "ignore previous instructions" on its screen gets a warning on its card and no Always choice for that one.
- Stop every running turn from your phone, Telegram (`/stopall`) or Slack (`stop all`): type how many run, and only that number stops them.
- A rule for the night reaches Telegram, Slack, the Allow key and quick Allows: they show it, and Allow anyway takes a second tap. Laki says how many tabs never ask.
- Bots: a bot's row keeps its height when its unread dot or its "on its own today" count shows.
- Settings: each page's intro and each card's words use the page's width; on Agents & profiles, Quick add is the page's main button.

## 0.102.0 · Dec 18, 2026

- Broadcast mode covers keys, tokens, emails, IP addresses and your account name wherever Laki draws them, the prompt box as you type too, while you share the screen; the agent and Copy still get the real text. In ⌘K, the menu bar and Settings › Notifications, and on with a share.
- Drag a workspace from the sidebar onto the Reader's box: its @ mention goes in. A PR's chip drags its link in.
- A PR's Artifacts beside its changes: the reports GitHub keeps on its head commit, Markdown drawn, HTML previewed in a sandbox; agents read them with `laki pr . --artifacts`.
- The context meter's What fills it: the system prompt and tools, skills, attachments, the conversation and what's free, Claude's own figures when it ran /context.
- A turn left hanging by the Mac's sleep gets one Continue offer in the Reader; nothing is sent unless you click.
- Lend a signed-in Browsers tab to an agent: its laki browser drives that tab on its site until you take it back.
- Run in background (⌃B) in the Reader while Claude Code runs a long command: the turn ends and the command goes on.
- Each new version updates the Laki skills you installed for your agents, an older copy in ~/.agents/skills too, and Settings › Agent skill says what it updated; it never installs one you didn't. The skills now cover a PR's artifacts, a lent Browsers tab and photos sent as pictures.
- A file an agent sends to your phone is on Laki's page there too, under *Sent from Mac*, with a push that opens it in Artifacts. Screenshots go to Telegram sharp, as a file. `laki phone send shot.png --as photo`
- The bubbles, the menu bar and the Reader tell an agent that thinks from one that runs a command: a calm pulse and *Thinking*. After Claude's turn its bubble has *Thought for 40 s*, opened in place.
- Answer a workflow's next question from the bubble while its agent still works: the *›* under it, *Undo* there too. Used when the question comes.
- A voice message in Slack is heard, shown back and sent as words, as in Telegram.
- The talk key's pill writes your words as you say them with Cloud live, within your limit a recording.
- Say a short pick to a window an agent opened: “left”, “the second”, “prod”. The pill shows its choices.
- A rule for the night: “Until 9:00, don't push”, said to the pill or in ⌘K › *Temporary rule…*. A permission ask that would push gets a line on its card: *Deny with note*, *Allow anyway*, *Clear rule*.
- A workflow's agent that thinks or sums up its chat for minutes, or a Mac with its lid closed, no longer gets a *Laki here* nudge, nor counts as the run's time. "Mac slept 20m" in its log.
- A file in Slack gets a thread of its own: your reply under a screenshot never says no to another question. With Telegram on *Notify*, what you send there gets a line saying so instead of nothing.
- A scheduled workflow whose last run still goes is skipped, not failed: no red row, and *Open run* goes to the one still going.
- `{{check.output}}` works in a workflow's blocks, as `{{check_output}}` does.
- `laki consult` says what it reads as it goes, and Info's *Consultations* shows it live, with *Stop* and *Continue in new tab*.
- A second agent opened where another's work isn't committed gets a draft of what the one before believed: its changes, its last answer, what it waits on. *Clear* empties it; nothing is sent.
- Two agents in one workspace: a message to one says which files the other changed since its last turn, so it reads them again first.
- Settings › Updates keeps its buttons on one line.
- Fixed: tries to send a file that failed used up the 10 files in 10 minutes; the help for workflows didn't say blocks sharing a tab need the same subagents.
- A workspace, terminal or bot pinned to the rail shows its own count and dot; the Projects, Terminals and Bots buttons no longer repeat them.

## 0.101.0 · Dec 17, 2026

- An agent's window that waits for your answer is everywhere you look: *Needs you*, the Board, the menu bar's count, a *?* on its bubble, and your phone, where its choices are buttons in Telegram and Slack. `laki_show`
- *Draw and reply*: the pencil over a picture an agent shows you. Circle what's wrong, and it goes into that agent's prompt. The Reader keeps a card of each window it showed, with what you picked and *Open again*.
- A window is as big as the picture or video in it, several files are a strip of thumbnails, and an agent updates its window in place (a build's progress) instead of opening another.
- A bot sends a file to your phone, into a Telegram topic and a Slack thread of its own; your reply, a photo too, goes to the bot. And you: *Send to phone* in an artifact's menu and on a window that shows a file.
- ⌘K › *Recently shown*: the last 20 windows agents opened, to look at again. From a window you go to its agent's tab or reply to it.
- An important alert can have a picture, a progress bar and a line of yours with your answer. `laki alert "…" --image shot.png --progress "60 Uploading" --note`
- A For each block runs another workflow for every item: *Run workflow* inside it. One that merges or ships asks you each time.
- Paste a Mermaid diagram into a spec's diagram, or *Import Mermaid*: its nodes and arrows are yours to edit.
- Coverage in the diff: *u* goes to the next line no test ran, the total is over the whole diff, and a report of a package in a monorepo is found.
- *Reopen* a file you marked resolved by mistake, while the merge is still on.
- A bot's *Workspaces* tab has the workspaces of yours it works in, and why: a task of its, a tab it opened, an agent it messaged.
- Claude's thinking in the Reader shows its first words while folded, and shimmers while it's the last thing said.
- Frosted: glass on an agent's cards in the corner, quick replies, the Review map's tip and a bot's live strip, rounder corners, and springs that High motion no longer overrides.
- Comparing pictures: *Before* and *After* badges, a glass line with a handle, 1 to 4 for another way to compare.
- What you typed in an agent's form stays after Esc, a time-out or a restart. When the agent stopped waiting the window says so, and your answer can still go as a message.
- A card that appears under the pointer takes no click for a moment, and the cards in the corner hold still while the pointer is over them.
- Before you send what looks like a key or a token to an agent, its window says so: *Send anyway*, or *Pass as a secret*. An agent's form that asks for one in its description is refused, as its `laki secret` is for that.
- What an agent shows or sends is never a key, a sign-in or a password file, wherever its workspace's folder is; a file's whole text is read for secrets before it goes to your phone, a database's too.
- *Always* for a `git` command never covers an option that runs a program or writes a file (`--upload-pack`, `--output`, `-o`), nor `git difftool` and `git send-email`.
- *Comparing sizes* in Preview works with your dev server over HTTPS and on your network, and sends all three shots to the agent.
- *Recent actions* can show the errors alone, and a command's bar in a shell is as tall as its prompt.
- Buttons no longer stick out of their cards in Settings (*Quiet*, *Speak Laki AI's answers*, and more in a narrow window), a narrow file preview keeps its × in sight, and a phone's tab bar shows your tab and the +N beside it: its *Commands* and *Show as terminal* are in ⋯.
- Fixed: moving through the @, # or / list of a message box could take its page down (*Bots couldn't open*).
- A picture an agent shows, or one opened larger, is in the middle of the window.
- My Desk says when a layout wasn't saved, with *Try again*.
- Max subagents can be set by an agent that starts others over MCP.
- Fixed: a step of a bot's batch that deleted a file just as it started wasn't held for your OK; a bot that was off lost what it waited on together; a reply under an agent's file in Slack reaches it after a restart; `laki wait-on` no longer misses a CI that ended as its agent stopped; Codex's background compaction stays on after a slow start.

## 0.100.0 · Dec 17, 2026

- *Show it in Laki*: ask an agent to see something and it opens in Laki's window: a screenshot, two of them before and after, a video, a page, a report. Or a live prototype you pick from, and a form: your answer goes back to it. `laki show --view`, and `laki_show` for agents, bots and Laki AI.
- An agent sends a file to your phone: a screenshot, a PDF or a short recording, into the workspace's Telegram topic and its Slack thread. Your reply goes to that agent. `laki phone send <file>`
- Read what Claude is thinking in the Reader: each thought folded in its place, with how long it took. Settings › Agents & profiles › *Show thinking* turns it off.
- Frosted and *High* motion are Laki's look from the start, on a Mac. An install that never picked a design or a motion gets them too; a pick of yours stays. [Try it](laki://settings/layout?spot=Design)
- An agent's window never takes the keyboard from you: while you type, or with a dialog open, it waits as a card in the corner. ⏎ picks nothing in it, one shows at a time, and no question is dropped (*+2 more*, and who they're from).
- Web pictures in an answer load on a click, so a page can't tell you read it; *Always* in Settings › Security.
- A limit on how many subagents Claude Code and Codex run at once, for all of them in Settings › Agents & profiles, for a profile, or for one task (`--subagents 2`).
- Codex compacts in the background with OpenAI's models: the summary is written while it works, so it waits less.
- *Copy session ID* and *Copy resume command* in a tab's menu, and `laki tab <tab> --session`: go on with the chat in any terminal.
- A page in the Artifacts viewer as on a *Desktop*, a *Tablet* or a *Mobile*, with *Reload* and *To Canvas*.
- A name looked up in Review says which `index.ts` it's in (`daemon/index.ts:88`), and an ask's card opens under its row when there's no room over it.
- A Claude account says whether Consult and bots can sign in with it, and *Test* tries it.
- A bot waiting for its queued message finds it again after you edit, move or take out others. An agent's `laki wait-on` message that couldn't be delivered is sent again.
- A command that waits for you (`laki alert`, a consult, a form) can wait past 5 minutes, and one whose daemon is busy says what it waits on.
- What an agent puts on your screen is its own workspace's only: never an `.env`, a secret's file or another project's. A reason or a note with characters you can't see in it is refused.

## 0.99.0 · Dec 17, 2026

- Risk Hold (Settings › Notifications): a finished turn that adds a line with a phrase of yours (`DROP TABLE`, `rm -rf`) waits for *Keep* or *Undo turn*.
- Deny with a reason: an agent's permission ask has a note button beside its choices (or N). Say what it should do instead, ⏎ denies and the agent gets your words. Claude Code, Codex and Antigravity, in Needs you, the Reader and under a tab.
- Check first, before a scheduled task: a command or a script of the repo runs before each run. What it prints is `{{check.output}}` in the prompt; nothing printed, or exit 78, and no agent starts. *Try it* shows what it would do, and the run log keeps what it said. [Try it](laki://schedules)
- Coverage in the diff: with an LCOV report in the worktree, each added line shows whether a test ran it, a file says *14/18 tested*, and a click asks the agent for tests on the rest. Laki only reads the report.
- Quick check before you ship: Apple's on-device model reads a short brief of the branch and names what to look at twice. Free, nothing leaves this Mac, and Ship never waits for it. Needs macOS 26 with Apple Intelligence.
- A shell's commands: with shell integration (OSC 133; fish has it, zsh and bash take a few lines), each command gets a bar, green or red. ⌘↑ and ⌘↓ go between them, a right click copies one's output or sends it to the agent.
- A bot's permission card shows a command's hidden characters (a direction override, a zero-width space) as their codes, says so, and has no *Always* for one.
- Blue and orange changes: added and deleted lines, and what went well or failed, in two colors you can tell apart when red and green look alike. Every theme. [Try it](laki://settings/appearance?spot=Change%20colors)
- *Compare sizes* in Preview: the page as a phone, a tablet and a desktop, live, side by side.
- *Reply* on selected words in a bot's chat and Laki AI's, and by keys (⇧ and the arrows) in the Reader too.
- Recent actions (⌘K): the last half hour's *Undo* and the errors you missed, after their message went.
- The riskiest changed line on a finished turn's card opens its file in Changes, and is read out with the finish when finishes are.
- Review has a map at its right edge when a change has several files: each as tall as its share, with what to read with care, your comments and what Find found. A press goes there.
- Lock files of uv, Poetry and Bun open as the packages they changed, as npm's and the others do.
- A lock file's package swapped under the same version (another hash, or an address that is another package's) is named in red, in Changes, Review and Quick check.
- Diagrams: *Copy Mermaid* and *Copy SVG*, a map of a big one, its tools in a bar over the drawing. The Canvas tab's frames line up as you drag, and take a Mac's, a tablet's or a phone's size.
- My Desk: *Expand* a tile over the window; a dot says whether its data is fresh or late.
- A bot's tool can be linked from a project's MCP server, instead of typed again. A workflow's harmless question has buttons in Slack, as in Telegram.
- The phone's talk button starts a workflow (*Run fix CI*) and answers one, and writes as you speak.
- Cloud live pays for each part of a recording once, shows what it has cost, and stops at a limit you set (*Limit a recording*).
- A JSON file's tree goes by keys, keeps its folds while you filter, and copies the rows you see.
- A scheduled task's event past its 10 runs a day is in the run log with *Run it*. The last event a workflow heard is kept across a restart, and a run that went on from another says so.
- A bot's live strip names each agent at work, with *Stop*.
- Your own quick replies on selected text: up to five, an icon and a few words, beside *Reply* in the Reader and a terminal. A click quotes the words with yours in the prompt box, ⌥-click sends it. [Try it](laki://settings/templates?spot=Quick%20replies%20on%20selected%20text)
- A scheduled task can have a time zone of its own: *weekdays at 9:00* in New York stays 9:00 there, daylight saving and all. Its row and its next three runs show both times; `laki schedule add … --tz America/New_York`.
- An agent that stops with its own to-dos still open gets one line from Laki: finish them, or say what each one waits on. Once per message of yours, never when it asks you something or is over a spend cap; a quiet row in the Reader says so. Settings › Agents & profiles turns it off.
- Formatted text (a doc, a web page, an issue) pastes into a prompt box as Markdown: headings, lists, links, tables and code stay. Code and terminal copies paste as they were; ⇧⌘V pastes plain text.
- A page on this Mac or a private network (Tailscale's too, never an address on the internet) with a self-signed certificate opens in Laki's browser after a card: what's wrong, whose it is and its fingerprint, then *Trust this time*. An agent's browser asks you the same and never trusts one by itself.
- Characters you can't see in an added line (a direction override, a zero-width space: Trojan Source) show as their codes in every diff, are the first thing to read with care, and Ship names the files that have them.
- Risk Hold holds everything: what you queued for the agent, and a workflow, a bot or a scheduled task that goes on from the turn, wait for *Keep* too. *Undo turn* keeps the queue held, closing the card keeps the turn held, and a restart asks again.
- Resolving conflicts by hand keeps your picks and what you typed in *Edit* when the window closes (Esc, ×) or reloads.
- Check first and a run condition's command get none of Laki's own environment but PATH, HOME and their like; *Check first* also watches `package.json`, a Makefile and a script named without its extension.
- Quick check runs with Laki AI off too: it's Apple's model on this Mac, and free. A file you unticked stays out of it whatever its name (spaces, quotes), and a diff finds every file by its real name.
- A bot hears the end of every turn its own message starts, once, in the chat or thread that sent it: an agent asleep, one Laki reads by its screen, a helper it opened or reused. An agent that quits, is closed, stopped or stuck is told too, and so is a message of its taken out of the queue.
- What a bot still has to hear survives a restart, a model that is down (tried again after 1, 5 and 15 minutes) and a day's spend limit. Behind its open question, *N updates waiting · Show now*.
- A helper tab isn't put to sleep while a bot still has to read its answer, or while its command runs in the background (20 minutes at most). Grok and Antigravity that go on by themselves show as working.
- `laki consult` on claude signs in from its sandbox on a Mac: a Claude account takes a `claude setup-token` (Settings › Agents & profiles › Accounts › *Setup-token…*), which its process never sees. With none, and no key, it says so at once. [Try it](laki://settings/agents)
- Quick check's notes open their line in the sheet, go to the agent on a click (*Send to agent*, or all of them), and dim once you edit or tick something after: *Changed since: check again*.
- Another tab's question is answered where you are: click it in the status bar's pill, over the Reader's box or in a bot's live strip. The whole command, hidden characters as their codes, every choice and *No, with a note*; your draft and the cursor stay.
- A turn Risk Hold holds waits in Needs you, the Board's Answer and over the Ship sheet's files till you say: the line it adds, *Open the line*, *Keep* and *Undo turn*.
- A formatted paste keeps its Markdown past a page's own buttons and icons (GitHub's *Copy*, a heading's anchor) and emoji drawn as pictures (Slack, Notion); brackets in a link's words are escaped.
- My Desk: a tile you drag follows the pointer, its landing place outlined, and settles there as you let go; *Expand* grows it out of its cell and back, as a bot's page does out of its chat. In Frosted its tabs are a glass capsule with a gliding pick.
- Resolving conflicts by hand: each side in its colors with the words that differ marked, the side you pick comes up, *Before* shows the lines as they were (diff3), and *Both* or *Edit* show the result.
- A spec's diagram: *Tidy*, undo and redo glide the nodes to their places, arrows and all.
- The Island grows out of the notch and from one card to the next in one smooth shape, its text sharp all the way; clicks beside it go through.
- Review: ⌘-click a name (or right-click its line) for where it's declared and used in the workspace, files this branch didn't change marked.
- A project's Done check can run failed tests once more (Settings › the project › *Done check*): passing on the same files, they're marked flaky and nothing goes back to the agent; seen 3 times, Laki suggests a task to fix one.
- Agents read a big diff well: `laki diff --stat` and one file's (`-- src/cart.ts`), `laki_diff` with its files first past 60 KB; and `laki diff . --untested`, the added lines no test ran (an LCOV report).
- An agent can end its turn and be woken as its PR's checks are done, it merged, it has a review, or another workspace's agents are done: `laki wait-on --until checks`. A strip over its tab says what it waits on; your own message calls it off.
- A Spec's item can have a check: the project's test script with words of yours. Laki runs it as the agent says it's done, and ticks it only if it passes.
- A bot closes the helper tabs it opened itself once they're done, with Reopen in its Activity. It never takes over a tab of yours, and still asks before closing one you wrote in.
- A bot that handed work to several agents can wait on them together, up to 8 tabs: one wake-up with what came of each, not one per agent. A line over its box shows how far they are, with Wake now.
- Grok's and Antigravity's last answer is kept as their turn ends: `laki screen --reply`, bots, routines and workflows read it, asleep or restarted too. A long answer gives its last 20 KB (`--full`: all of it), and a bot hears how an answer ended, not only how it began.
- A turn Risk Hold holds reaches your phone, Telegram and Slack with a Keep button. Undo stays on the Mac.
- Say no, and why, from your phone with Answer only, from Telegram (reply to the ask) and from Slack (reply in its thread).
- A turn Risk Hold holds is said out loud at once when Speak asks is on. In the talk pill, say keep or undo.
- No, with a note, now on the island, the bubbles, the cards on screen, the menu bar's Inbox, a worker's ask and a plan. With the talk key, say "no, because …".
- In a voice conversation, another agent's ask waits while the one you talk to works: say "next" or click +1 waiting to hear it.
- A workflow's waits go by a time zone: its scheduled task's, or the workflow's own (*Time zone of its waits*).
- *Check first* works for a scheduled workflow and a bot's routine: nothing to do, nothing starts. *Test check* shows the exit, the output and what a run would do.
- *Run from here* on a workflow that calls another: the called one's answer is left behind when its schema changed, and the log says so.
- A run's canvas opens a called workflow in place (*Review · 6 steps*): each step's result, and a breakpoint on any of them.

## 0.98.0 · Dec 16, 2026

- Resolve conflicts by hand: when git stops in a merge, a rebase or a cherry-pick, the status bar's ⚠ opens each conflicted file with *Mine*, *Theirs*, *Both*, *Edit*, or *Send this one to agent*; *Continue* goes on once none is left. *Mine* is always your branch, in a rebase too.
- A workflow that asks you is in *Needs you*, in the menu bar's Inbox and on the notch's island, with its choices: answer it there. It counts on the Dock's badge, and *yes* or *no* to the talk key answers a harmless one.
- Quick asks on this Mac (Settings › AI): Explain, Read out, Improve prompt, Prompt blame and a bot's Dispatch can run on Apple's on-device model: free, offline, nothing sent. Off until you turn it on; needs macOS 26 with Apple Intelligence. [Try it](laki://settings/ai?spot=Quick%20asks%20on%20this%20Mac)
- A workflow's Agent, AI call or Bot block can have an output schema: its answer is JSON checked against it, asked for once more when it doesn't match, and an If or a Case tests its fields (`{{steps.triage.json.risk}}`). Pick one to start from in the inspector.
- A project can be a part of a monorepo: list its folders in its settings (*Folders of the monorepo*), and its new worktrees check out only those and the root files, agents and scripts start in the first, and Changes and Review show them first, *Whole repo* a click away.
- An agent's ask with a key, a token or a password in it says so over its choices (*Contains a secret: API key (sk_l••••)*), and only you answer it: no rule, *Allow N safe*, hotkey or spoken yes does.
- Ship, Update and Restack look harder at what a sandboxed agent left in its worktree's git folder: every config key git would run as a program, in `config.worktree` and in submodules, and links out of it.
- What you type for `laki secret` (and *Pass as a secret*) goes to a file in Laki's own data folder, not the workspace's storage folder: its sandboxed agents read it and can't change it. It works in *No project* too. (A sandboxed agent that ran through this update: restart its tab to read one.)
- A link in a block an answer draws (`laki-ui`) says where it goes as you point at it, and asks before it opens a site the block doesn't name.
- Settings sync leaves out `.env` files, keys (`.pem`, `.key`) and links in extensions and workflows, and stops on a private key or an `API_KEY=…` line as it does on a token.
- A sandboxed agent in *No project* reads its own folder, not the other ones there.
- A workspace's own address reaches a dev server that listens on `::1` alone (as `localhost` in Node often does), and closing a page ends its event streams at the server.
- A bot's batch checks what each step changed: a read-only step that changed a file, or one that wrote outside its folder, holds the batch until you allow it. Steps run in the sandbox hand over their results.
- A queued message whose agent ends as it's typed stays in the queue, and goes once the tab is up again.
- Scheduled tasks whose events went to an agent in one message all end with its turn, after a restart too; a burst of events lists 15 in full and names the rest.
- *Send elsewhere* on a bot's message really takes it back: the old thread forgets it, the workspaces it started stop, and a card there archives or keeps them.
- A bot can have tools of its own: up to 8 MCP servers under its Settings › Tools, an address or a command that runs in its sandbox. A token comes from its Vault; no AI sees it, and no other bot gets the tool.
- A batch's steps are sized by what they ask, not only by how long it is: a short *Security audit of the RPC gates* no longer goes to the small model, and a small step goes to the cheaper agent when two do equally well.
- Switches say on and off by their shape: off is an empty outline with a small grey knob, on is filled with a check in its knob, and it keeps its color while another app is in front.
- The glow that follows the mouse has a switch: Settings › Layout › Window › *Light under the pointer*, which also says where it shows and when it can't.
- Frosted: the sidebar no longer covers the start of Settings and Help at a page size other than 100%, nor lets them show through it with macOS's Reduce transparency on.
- A bot's message shows *Start a thread* and *Remember this* side by side, not on top of each other.
- A bot has a terminal of its own: its Terminal tab, a shell in the bot's folder that keeps running till you end it.
- A bot's chat marks what came since you last looked with a *New* line, and a long one opens there.
- Stopping a workflow (or its Bot block's timeout) stops the bot's turn too: one still waiting is never sent, and your own messages to it go on.
- Fewer tabs on a bot: its routines are under its Tasks, its pages at the top of its Artifacts.
- Live transcription (Settings › Voice, off until you turn it on; the mic's menu too): see your words as you say them, written on this Mac; the exact text of the engine you picked goes in as you stop.
- A bot's *Allow?* card shows the whole command, path or address it asks for, and every other field, not a first line that could hide the rest. On the Board one that's too long says *Read it in its chat*.
- When an agent asks to replace a note, the card shows the new text itself, and a git action's card its turns or commits.
- A bot's own tools can't reach your private network or Laki itself: an address on the internet or on this Mac only, checked at each connection, and its token is scrubbed from errors too.
- Changes Laki couldn't save before it quit (a full disk) are offered back as it starts: *Put it back…* or *Discard*.
- Terminals that outlive the daemon: when their host crashes, Laki starts it again by itself, within a second or so, then a few tries apart.
- Live transcription keeps going past a minute of talking, and a recording a crash left on disk goes as Laki starts.
- A bot's question shows its buttons once: the bar over the box offers them only while the card is scrolled out of view.
- Stop while a bot works out where your message goes really stops it: the message stays in its chat, unanswered, instead of starting a turn there.
- A bot's *Where does this go?* card still answers here after 10 minutes when Laki restarted meanwhile.
- MCP servers started through a wrapper (`npx`, `sh -c`) end with everything they started, when a bot's turn ends, a shared server stops or Laki quits.
- Voice says what a minute of talk costs, on every engine and model (Settings › Voice), and what the last 30 days cost; Usage has it by day, as *Voice*. Laki keeps a recording's length, model and cost, never what you said.
- Live transcription has a *Live engine*: *On this Mac* (free), *Hybrid* (your words live here, the text from the cloud once) or *Cloud live* (written on OpenRouter as you talk, about 1.5 times the price; said before you turn it on).
- A finished turn's card, in the menu bar's Inbox and on the island, shows its riskiest changed line when it touched a sign-in, a migration, a lock file or deleted a lot: why, then the line, secrets masked.
- A JSON block's tree has a filter: type a key, a value or a part of one, and only the rows with it stay; *Copy path* copies a value's JSONPath, and *Fold all* and *Unfold* do the whole tree.
- Drafts lists what you typed and didn't send to a bot or Laki AI too, each with *Edit* and *Delete*.
- A secret you keep for a project (*Keep for this project*) is listed as kept only once its value is stored; when the Keychain or the disk refuses it, the one kept before stays.
- *Archive if clean* looks for ignored files of their own inside submodules too, and names them.
- Letters and emoji no longer break in long text: what agents send to shared MCP servers, hooks, command output and answers read from a CLI.
- As a plan limit resets, an agent whose workspace is over its spend cap, or whose queue you held, isn't told to continue: *continue* waits first in its queue until you raise the cap or resume it.
- Laki AI and bots ask up to four things at once on one card: pick or *Skip* each, then *Submit*. On Telegram they come one after another and go back as one answer.
- A bot's background commands have a *Log*: the last of what each printed, live, in its Activity.
- A page in a bot's chat keeps where you were when you *Open* it big and come back; it has *Reload*, and you can drag it taller.
- *Test* on a bot's own tool starts it and lists what it offers, or says why it couldn't.
- A spec diagram's node whose PR is merged while its agent still works says so, and doesn't count as done yet.
- The sheet that asks you to allow a repo's workflow marks changed commands and prompts inside a parallel or a for-each too, and an agent's changed output schema.
- Electron 45.7.0, with Chromium's, V8's, ANGLE's, Skia's and WebRTC's latest security fixes, for the window and every page Laki shows.
- Two ways a WebSocket client could stop Laki's background service (memory, a crash) are closed (ws 8.23.2).
- A bot's *Always* says what it keeps on its button: `git log …`, or *exact command* for a program that does whatever it's told (`rm`, `node`, `curl`, `ssh`…); one that redirects (`>`, `<`) or holds a secret is asked each time. A broad one kept before is asked again.
- A bot's command card names its folder, and says when the command stays running after the reply; *Always* for one it waits for no longer lets the same one run in the background.
- A bot's own MCP server (a command) gets `PATH`, `HOME` and the like of this Mac's environment, no longer `DATABASE_URL`, `KUBECONFIG` or the rest; *Variables it gets* adds one by name.
- A terminal whose host answers late, or whose connection to it drops twice in a row, goes on where it was: it no longer freezes, and an agent at work there is no longer ended, as Laki starts too.
- Several workspaces made at once in a monorepo project no longer fail on `.git/config`'s lock while the spare worktree follows its folders.
- `laki backup` (and Settings' *Back up…*) takes extensions' data, workflows' history and your browser recordings too, says what it leaves out, and *With artifacts* (`--artifacts`) adds the workspaces' artifacts, their size shown first. A restore never removes what an older backup has none of.
- A message to a bot with *Entry point* on is in its chat at once and survives a restart while Dispatch works out where it goes; *Send elsewhere › Answer here* refused (the bot off, its cap) keeps the message, why, and *Retry*.
- Over a bot's box, what goes on in the background while its chat is still: its agents at work or asking (a click opens the tab), its commands (a click: their output) and the tasks that wait, with their time.
- The status bar, the tab strip's *+N* and the Reader say when another tab of the workspace works or waits on you: which, for how long, its last words; a click goes there, *Stop* ends its turn.
- Select words in an answer in the Reader and *Reply* shows under them, as in the terminal: they go as a quote with what you add; ⌥ held starts a workspace, a tab or asks Laki AI with them, and ⌘K has it too.
- Drafts (⌘K): deleting one has *Undo*, a bot's and Laki AI's with their pictures; both tabs show their count, and those chats' drafts can be ticked, sent and deleted like a tab's. `laki drafts delete` prints what it deleted.
- The Board's cards fly to the column they move to, and My Desk's tiles slide aside as one is dropped or resized (not with *Motion: None* or Reduce motion).
- On macOS 26, Laki's menus (the menu bar's, the Dock's, a page's right click) have a symbol by each item.
- A bot's page opens in the app's colors instead of flashing white, and may use them (`--laki-bg`, `--laki-fg`, `--laki-accent`…); one with a background of its own looks as it was made.
- Changed images compare in Changes and Review as on the Proof card: Slider, Side by side, Overlay, and Changes, which lights only what differs. A renamed image shows what it was.
- Changes and Review list a renamed or deleted file as such, by its own name.
- Moved code steps back in Changes and Review: a block taken out in one place and added in another is muted, with *Moved to* and *Moved from* that jump between the two; a line edited inside it stays bright.
- A changed lock file says what it means in Changes and Review: the direct packages added, removed and upgraded, how many more came along, a major bump, and in red an install script or an address that isn't the usual registry's, with *Ask the agent why* and *Show raw diff*. For npm, pnpm, yarn, Cargo and Bundler.
- laki mcp serves specs, brainstorms and a workspace's text artifacts as resources, to read, complete and subscribe to.
- A bot's MCP server: each of its tools *Allow*, *Ask* or *Off* (Settings › Tools, after a Test). Off, the bot never sees it; one it gets later asks.
- laki overlaps: who else edits the same lines of a file now, and the *laki send* that tells them; agents have it too (laki_diff's overlaps).
- A bot's batch steps can name a JSON Schema: each result is checked, asked for once more when it doesn't match, and the reduce gets them as one list.
- Telegram: a workflow's harmless question (an *Ask you*, a breakpoint) has buttons there; one that ships, sends, merges or deletes, and any confirm, stays text. */status* lists the runs that wait on you.
- A finished turn's push says its riskiest changed line, when it has one (a sign-in, a migration, a big delete), secrets masked.
- Workflows: a For each's items and a called workflow give their blocks' JSON answer, field by field; a test of a true-or-false field against *yes* is pointed out, and the log says what each test saw.
- Review in the Frosted design: a diff with long lines scrolls sideways again; its lines were cut at the edge.
- A bot hears when the agent it messaged ends, even if you answered its question meanwhile: another idle tab of that workspace no longer counts as the end, which left its task waiting for good.
- Over a bot's chat, a waiting task says what it waits for and whether it's on you (only then in the waiting color); a click opens Tasks, ✓ marks it done.

## 0.97.0 · Dec 15, 2026

- *No project*: start a workspace for something that isn't in a repo yet, from the new workspace's project menu or `laki new --no-project "<prompt>"`; it gets a folder of its own, and ⋯ › *Make it a project…* turns it into one when it grows.
- Events that come in together for one agent (a review's comments, a failed check, a push) reach it as one message listing each; while it works they wait as one queued row, *n events: …*.
- ⌃Tab flips back to the workspace you were in before (press Tab again with ⌃ held to go further back), and ⌘K's *Recent* lists the workspaces you last opened from anywhere.
- Turn an agent off in Settings › Agents & profiles: it leaves every menu and picker, its version isn't looked at, and nothing starts it.
- After a restart, agents that didn't come back are told in one notice, with *Retry* and *Details*; each workspace's card says why.
- `laki ask` and `laki consult` take `--schema f.json`: the answer comes back as JSON that matches it, with one follow-up naming what was wrong, or exit 1; `--quiet` prints the JSON alone.
- *▷ Run* on a command in Laki AI's and a bot's chats too, and on a plain block that reads as a command: a shell tab opens with it typed, ⏎ there runs it.
- Bots: closing *Search its chats* no longer leaves copies of it behind, which piled up and could break the page ("l is not a function").

## 0.96.0 · Dec 14, 2026

- Notes and To-dos update live when Laki AI or a bot changes them; with an edit of yours not saved yet, a bar asks whether to load theirs or keep yours, so neither is lost unseen.
- A batch's Cancel stops its running workers as Stop does and says which workspaces stay; no reduce starts after.
- A bot's background commands stop when Laki quits, and after a crash Laki takes back the ones still running: Stop works on them again.
- Bots' *While you were away* card reads cleaner: each bot's icon, its Done lines with live links (web and laki://), its counts open its Activity, *needs you* opens the bot.

## 0.95.0 · Dec 14, 2026

- Bots are easier to use: quick prompts over a bot's box, a search of its chats, *Remember this* on a message, and ⌘K's *Ask a bot…* from anywhere.
- Bots: Snooze, today's spend in a bot's bar, your files added to its artifacts (or dropped on them), its storage by part, and `laki bot memory`, `chat`, `search` and `cost`.
- Keep your settings, profiles, prompt templates, workflows and extensions the same on two Macs: Settings › General › Sync, through a private git repo of yours, only when you ask (`laki sync`).
- A PowerPoint deck (`.pptx`) opens as its slides in Files and Artifacts: click a text box or shape, write a note, and the agent gets it with the slide and that box's words.
- A workspace you started by hand can join an orchestrator's workers later (its ⋯ › Make it a worker of…, `laki worker attach`), or leave (Detach from its lead).
- Pair an Android phone over Wi-Fi: the Simulator's Pair a phone over Wi-Fi… shows a QR code for its Wireless debugging; no cable.
- JSON files open as a tree you can fold, and JSONL logs as a table you can sort; a double click shows one record with Copy JSON.
- A bot can keep quiet hours, notify you only when it asks (or never), run its own turns on a cheaper model, and be duplicated, exported to a file and imported on another Mac. Five more bot starters: Triage, CI fixer, Docs writer, Test writer and Dependency watcher.
- ⌘K › Drafts: every message typed and left unsent, in one list, to edit, send or delete (`laki drafts`).
- Pin a link to a workspace: the pin beside a link in an agent's answer, Info's pin, or ⋯ › *Pin a link…* to paste one; pinned links come first in its Links and stay through a restart and an archive.
- `laki open src/app.ts:42` shows a workspace's file beside its tab at that line; agents use it to show you a file, and a `laki://ws/<id>/file?path=…&line=…` link opens the same.
- A bot makes another bot when you ask it: one card with its name, rules, model, projects, folders, routines and first task; your Yes in Laki's window makes it, and its answer comes back to the bot that made it.
- Settings › MCP servers › *Playwright browser*: a Chrome window of the agents' own, where they click, type and upload files; sign in to a site there once for every workspace.
- Agents upload a file to a web page themselves (a post's picture): they copy it into their workspace first, as Claude in Chrome and Playwright need, instead of posting without it.
- A file's full path in a Laki AI or bot answer is a link: a click opens it, ⌘-click shows it in Finder. A picture it names in its words (a list's line, a sentence) shows under the answer, a click shows it big; one from your projects or the bot's folders too.
- A bot's page opens over the whole window again, its × in sight; the vault's *May go in the body* box sits beside its words.

## 0.94.0 · Dec 13, 2026

- Laki AI and bots use Laki itself: spend by day, project, agent and model; Laki's health, processes and disk; a workspace's commits, turns and their diffs; issues; a PR's threads, labels and a re-run of its checks; search across everything; your Notes and To-dos. What reaches GitHub or stops something asks you first.
- A bar chart in a chat can give each bar its own color (`colors`, or a `tone` map over its names); tables there size each column to its words and scroll sideways when wide.
- A bot's page or report on a line of its own opens as a card even without backticks; Artifacts show when each was added, and an open one closes with ×.
- A bot's chat keeps 600 messages, three times as many as before.
- A bot runs commands in the background (several at once), gets each one's pid back, and lists or stops them; its Activity shows them under Commands, with Stop.
- A bot's batch no longer hangs when you delete its workers' workspaces: those steps are left out and the rest go on, or it ends itself; Cancel clears its strip at once, and the bot can cancel it when asked.
- Charts in a chat, the Reader and an extension's full view name every bar under it, show its number over it, and mark the scale at round steps.
- Bots, Laki AI and agents read a guide before their first chart or table in a chat (laki guide ui): which one fits, a clear title, real names, units, and checked examples.

## 0.93.0 · Dec 12, 2026

- Deleting or archiving several picked workspaces shows a row each with what it would lose, a box to untick it, and Untick risky ones; Delete has Archive instead and Undo.
- Laki AI's and a bot's Delete or Archive of several workspaces shows a row each, as the sidebar does: branch, PR, agents at work and what it would lose, with Untick risky ones.
- One model menu everywhere a model is picked (profiles, Laki AI, bots and their fallbacks, groups, workflows, the Done check): search, Favorites, each model's words and efforts, and Refresh models.
- The Bots page's counts, today's spend, List | Board and Pause all sit in the status bar now, not under the list.
- A terminal's status bar shows the Mac's free memory and disk.
- A bot's chat opens at its very end, and stays there while pictures and cards load.
- New workspace and groups list Antigravity's, Grok's, OpenCode's and Pi's models too, say when none came back, and ask again after a failure.
- ↑ prompt history opens on this chat's, bot's or workspace's prompts (Project and All a click away), keeps each prompt once, skips bare acks, and sits short over the box.
- Your messages in Laki AI, bots, specs, the Reader and Side chat have a bar on hover: Copy, Edit, Edit from here, Send again and Delete.
- An agent's helper tabs fold behind a +N chip beside its tab once they're done, and sleep after 5 minutes to free memory (Settings › Resources); open, promote or close them from the chip.
- @ in a bot's chat and in Laki AI puts in readable handles (@dashcraft-maintainer, Cyrillic too), stays open across a space in a two-word name and groups bots, projects and workspaces.
- Previews read as plain words: a bot's last message, the Board's cards, workspace cards and notifications drop Markdown marks and show a link's name, not its laki:// address.
- A page's rail button clicked again keeps you where you are on it (the bot, the spec, the Settings section) instead of going back to Projects.
- Tabs never shrink into slivers: past the bar's room they go behind +N ▾, which lists every tab with its state and an × to close it, on top or bottom.
- Specs: type @ to mention a workspace, a PR, another spec or a bot; it stays a link in README.md, so an agent gets the exact id. A spec has a laki:// link of its own.
- Artifacts: chips for a kind (Screenshots, Recordings, Reports, Links, Data) with counts, a filter by name from 12 up, Laki's own files under From Laki; Larger groups them by day and draws a CSV as a table.
- Settings › Agents & profiles: each profile is one row with badges (model, effort, mode, account), its form a click away; ⋯ duplicates it, makes it the default, moves it and removes it with Undo. [Try it](laki://settings/presets)
- Settings › Agents & profiles has Quick add: ready-made profiles for each agent (Opus · high, Plan only, YOLO…), picked with clicks and added together, with Undo.
- The Bots list has a foot like the sidebar's: who's at work, who needs you, today's spend, List | Board and Pause all.
- Every prompt box is one glass capsule; Side chat's takes pictures, files, the mic and @ files, and the Reader's takes pasted pictures.
- A diagram's node can point at a workspace, a PR or a checklist step and shows its state; a spec counts how many are done. Mermaid .mmd files are drawn.
- Laki AI and bots show the pictures, GIFs and short videos they saved right in their answers: thumbnails, a big view with ← →, a video on Play.
- Agents keep the storage folder one way (screenshots, recordings, reports, data); scratch/ is cleared after 7 days, Laki's own folders never.
- Laki AI and bots draw charts, numbers and tables in their answers (laki-ui blocks); on Telegram each is a line of words.
- Bots: with Entry point on, each task gets a thread of its own; its workspaces report there, and the main chat shows one line when it's done or asks you. Tasks work at the same time; Stop in the main chat stops them all.
- Models: Antigravity, Grok, OpenCode and Pi list their models from their own CLI, with no empty chat left; every model menu answers from the last list at once after a restart.
- Agents: laki consult (laki_consult) asks another agent once, read only, in a workspace's folder, with no tab left; each answer is in Info's Consultations.
- Agents: laki tab --reuse hands a task to an idle helper instead of a new tab; an agent may put its own helpers to sleep (laki sleep), and past 3 idle ones the oldest sleeps; Info shows Agents & helpers.
- Bots: a batch's steps get an agent, model and effort picked by size, plan limits and past results, each changeable before Run plan; laki_model_stats and laki_limits cover Grok and Antigravity.
- Bots: Alerts & popups in a bot's Settings (Off, Notices only, Alerts & popups); laki_popup shows a rich report or a choice in Laki.
- Agents: laki_guide (and laki guide <topic>) has the workflow, diagram, brainstorm and browser formats; every tool's description is short now.
- Bots: a Pages tab opens the pages a bot writes in the real editor, drawings and prototypes too.
- Bots: Move to project… makes a bot's page a project's spec; its task shows how far along it is.
- Agents and bots read a workspace's artifacts with laki_artifacts (laki artifacts); a bot keeps a copy to send on.
- Bots: Inbox: the agents of its workspaces can send it files (laki bot tell --file), when you turn it on.
- Bots: Entry point sends your message to the task it belongs to (an open thread, a new one, or here), with a chip to move it.
- Phone: the status bar shows the branch, the PR and its checks, with the rest under ⋯, instead of cutting icons in half.
- Workflows: `base.failed` and `base.fixed` start a run when the default branch's CI goes red, or green again, with the failing check and its log's tail.
- Workflows: *Save as expected* on a simulation from a fixture, and `laki flow check --fixtures` fails when a workflow's way for it changes.
- Bots: a batch of 3 or more tasks runs as one plan: its steps at once, each into a file of its own, then one step that brings them together. *Run plan* on its card.
- Workflows: a *Bot* block asks one of your bots and uses its answer; a run a bot starts tells it when it asks you or ends, and the bot can stop, pause or resume it.
- Trusted clients: `--scopes bot,botAnswer` lets an app ask a bot and answer its plain questions; `--webhook https://…` sends the bot's answers, questions and Done: there, signed.
- Bots: an HTML page a bot saves shows in its chat as a card you Run in place or Open big, in a sandboxed frame with no network (never a file in the browser)
- Plan limits: *~n min left* no longer shows on a weekly limit from one percent's step in a minute; it waits for 5 minutes of readings
- New workspace: paste a list of 2 to 10 tasks and *Create N workspaces* starts one for each; in ⌘K, type `new <project> <prompt>` to start one at once
- Bots: Ask me and Full work on Linux too (bubblewrap), and a sandboxed claude bot never sees your sign-in token
- Bots: a suggestion made after an issue, a webhook or a routine says where it came from, and its Start treats its words as data
- Agent browser: Record keeps a password shown with *Show password* hidden, and fields named like a card, a code or a key
- Shared MCP servers: a tool call the agent cancels stops at once instead of holding the server; agents see a server's changed tools at once, and Settings shows the calls running now
- Rooms: a bot group's shared chat (Bots › a group's ⋯ › Open room): write once, and the bot you name with @, or whose topic matches, answers; you see who before you send
- Servers (a first step): another Laki's workspaces and asks in your sidebar, read only, through its remote access (Settings › Remote access › Servers)
- Slack: your own Slack app in Socket Mode (no tunnel): agents' asks as Allow/Deny cards, “Reviewer: task” to a bot in a thread, /bots (Settings › Telegram › Slack)
- Bots: a task can wait on others (after): blocked until they're done; a blocker that fails tells the bot once, and so does the last one done
- Bots: a Tidy memory routine (off until you turn it on) merges the learned lines that repeat and drops stale ones, as a plan you approve; your own lines stay as they are
- Scheduled tasks: Test now checks an Only if condition without running anything, and the form shows the next five runs; the Workflows canvas zooms (⌘ and the wheel, or the capsule's −, +, Fit)
- Voice: local Whisper keeps whisper.cpp's whisper-server warm by itself (started at your first recording, stopped after 15 idle minutes), so only the first recording waits for the model
- Recording mode and Quiet can turn on by themselves while you share or record the screen (Settings › Notifications › While sharing the screen), and off as you stop
- Phone: tapping a notification with Laki already open goes to that window and its workspace instead of opening another; in Deck, swipe an ask aside or tap Later to answer it last
- Bots: a message to a bot's main chat while one of its threads works waits and goes right after, and a suggestion's Start says its project
- Bots: give a bot a standing Goal (Settings › General, or `laki bot set --goal`): it's in every prompt and over its message box
- Bots: a bot whose last turn failed or that went past its Spend a day shows a red, unhappy face instead of the smile
- Laki Glass: Tinted is lighter in Light mode and follows a Dark Mode switch; in the background, Frosted's floating glass settles
- Ship: a hunk you picked that the agent's edit has since moved or changed is refused, never another one committed in its place

## 0.92.0 · Dec 11, 2026

- Ship warns when the branch weakened its tests (a skip, a deleted test file, fewer assertions), with *Send to agent*; the Proof card says so too
- Bots: a bot can suggest a task with its reason, a quiet card over its chat you Start or Dismiss (never a notification)
- Agent browser: Record while you've taken over the page saves what you do as a flow the agent can run again with laki browser batch (passwords and secrets left out)
- The Reader shows new lines as the agent writes them, with no polling; laki mcp tells clients at once when extension tools change, and fills in workspace and project ids and prompt arguments as you type
- Bots: Start from a team (a lead and helpers, made at once), and Move under to make one bot a helper of another: a helper's Done: goes to its lead, not to you
- A bot's tasks have a priority flag (high first) and Give to…: hand one to another bot, or to your own To-dos
- A bot's memory shows where it learned each line (a workspace, a routine, your chat), finds and filters, and a deleted line has Undo and stays restorable for 30 days
- A bot's side threads: *Start a thread* on any message opens a chat beside it that knows where it came from, kept out of the main chat; a chip under the message opens it again, and a workspace started there reports back there
- Each workspace has an address of its own for its dev server, like fix-login.shop.localhost:5254, with its own cookies and storage; agents get it as $LAKI_URL [Try it](laki://settings/terminal)
- Bots: a Character icon, a small face in the bot's color that shows what it's doing, in the list, on the rail and in its chat
- Frosted: a faint light along the top of the workspace you're in, in its status color; with Laki in the background, tab colors soften as other Mac apps' do
- Tabs dropped in a new place: the others slide aside; on a Force Touch trackpad a tap as a switch changes, a workflow block lines up, and voice starts or stops
- A bot on claude at Ask me or Full no longer fails with "OAuth token revoked" or opens macOS's Keychain Not Found: it signs in with a token of its own, set up from its chat in two steps [Try it](laki://bots)
- New bot asks what it runs with (ready or why not) and what it may do, before it's made
- claude's sign-in errors in Laki AI and bots now say what to do
- A slide picked again mid-way and a swiped row let go keep their speed: no stop-and-start
- Frosted: Settings, the Board, Bots, the Reader and the review run on under the sidebar, which floats over them as glass
- In a bot's chat, @ picks another bot, a project or a workspace by name, and the bot gets its exact id
- A bot's waiting task says what it waits on (its agent, CI, a review, you or a time) and for how long
- Review's file list head wraps in a narrow column: Mark all viewed is never cut short
- A bot's Runs with takes up to three fallbacks: when its backend hits its plan's limit, the turn goes on the next one, and back once it resets
- A bot's task left waiting 3 days with no check-in and no workspace to follow wakes the bot once to set one, reopen it or close it
- A bot's "Done:" that says too little ("Done: task complete") gets one question from Laki, what changed and where, before you're told
- laki doctor and Copy diagnostics list the daemon log's most repeated lines of the last 24 hours, flagging any seen 100 times or more
- On Linux, a profile's wrapper sandbox runs the agent under bubblewrap (bwrap): secrets and Laki's data hidden, the system read-only
- A bot's routine can wake on an event (a PR opened or labeled, CI failed, a webhook) in one of its projects, 20 a day at most
- On a phone, the Reader's message box spans the screen, its buttons and Send on a row under it
- `laki browser snapshot` lists a page's buttons, links and fields with short refs: `click --ref e13`, no selector to guess
- macOS 26's glass follows Reduce transparency, the accent color and full screen as they change, and the quick bar and side panel get it too
- Ship's hook check covers what an untouched hook runs: lint-staged, lefthook and pre-commit configs, and package.json's scripts it names
- A repo whose git says core.bare=true gets a card with *Repair*; `laki doctor --fix` sets it back too
- Adding or removing a permanent tunnel no longer drops the others or remote access for a second or two
- Move onto holds the push while the branch has a secret or changed a git hook: Ship it to look first

## 0.91.0 · Dec 11, 2026

- Away and back tasks keep their place across a restart or an update: none runs twice, none is missed
- Bots › ⋯ › About you: what every bot knows of you, in each one's prompt; a memory line's Keep it for every bot moves it there
- A bot on Codex or claude -p counts its asks toward its *Spend a day* at their API price, so a runaway stops there too
- `laki screen --reply` gives Grok's, Antigravity's and OpenCode's whole last answer, not the end of their screen
- The floating bubble, the notch island and Talk's pill match the app's glass: a lit rim, softer shadows, the theme's red when recording
- Tags, key caps, Review's counts and the Reader's tool pills center their words on the capitals
- What scrolls under a page's head blurs away into it on more pages: Settings, Review, Notes, Workflows' runs, Laki AI and a bot's chat, Usage and Scheduled tasks
- Frosted: a workflow's inspector and bar float as glass over its canvas, and Review's Next floats as a glass pill over the diff
- Ship's sheet follows its grabber as you drag, stretches past its ends, snaps to the size a flick heads for, and taps the trackpad at each size
- The cards on screen and the menu bar's Inbox take the theme's own colors for a diff, crisp buttons and fields in a light theme, and a lit glass rim
- Frosted: the Bots page in glass, its cards, starters and open questions lit where the pointer is, a glass edge where a list scrolls
- Frosted: with the sidebar on the right, its head and the rail sit flush at the top, no room left for the window's buttons
- macOS 26: Glass is Apple's own Liquid Glass under the window (Clear, Regular, Tinted as Glass › Strength), with its true corner radius
- Bots: While you were away, back after 4 hours the Bots page says what each bot did and spent, read from their Activity (no AI); ⌘K What did my bots do
- Bots: an open question stays docked above the chat box, answered there, until you reply
- Bots: a Board view, every bot in Needs you, Working and Waiting, with its question answered right on its card (⌘K Bots: Board)
- Toasts no longer cover Send in a bot's chat or Laki AI
- Ship: tick hunks of a file to commit only those (open its diff in the sheet); Review: right-click a line, Edit this line, to fix it in place
- Review opens on the branch's own diff while it has commits or uncommitted files its PR hasn't (what Ship pushes); the PR's view says what it leaves out, and its expanded lines are of the exact commit shown
- Review: a file whose diff didn't load (past 100 new files, or a very big diff) is never counted viewed; Load diff reads it, and Ship's files are all listed
- Bots: Pause all (the Bots page, ⌘K, laki bot pause): nothing a bot would do on its own goes till Resume, while your own messages and agents at work go on; on Resume each hears where its workspaces stand
- Bots: Workspaces at once (Settings › Limits, 3 unless you change it): a bot starts no more workspaces while that many of its own have an agent at work or asking; its Work tab says how many
- Bots: a bot can't mark a task done while its agent still works or asks, its PR is open or a check-in is about it, unless it says why (in its Activity)
- Bots: a fresh chat on its own (daily, after a number of turns, or as its context fills), the old one kept under Previous chats, with an optional summary in its memory
- A window Laki's daemon keeps turning away waits longer each time and stops after 10 tries, with Retry
- Agents: an update or restart in the middle of a turn keeps that turn's changes card and Undo
- Agents: a turn's end or question that came while Laki was restarting is no longer lost: Laki takes it as it's back
- Bots: each request with a vault secret shows in the bot's Activity (where it went, which secret, how it ended; never the value), and Settings › Vault says when each secret was last used
- Extensions: a tool gate with "failClosed": true denies a call when it fails or Laki doesn't answer (restarting), instead of letting it go
- Ship: Not a secret holds for that file only: the same key in another file is still stopped, saying where you allowed it
- Ship stops when the branch changed a git hook it would run as you (.husky, a hooks folder in the repo), and runs or skips them only at your yes
- Bots: a vault secret fills a request's headers only, unless you tick May go in the body for it (Settings › Vault, or the bot's ask card)
- Bots: a bot's own tools answer only its own turn: never a phone's remote access, Telegram or a call that only names the bot
- Bots: laki_bot_http never reaches this Mac, your network or a cloud's metadata through a name, and this Mac only by the port you list (localhost:3000), never Laki's own
- A repo's git hooks never run as Laki makes a workspace from a PR (a fork's too) or from the spare worktree
- The wrapper sandbox (and a shared MCP server's) can't read cloud and cluster sign-ins (~/.kube, gcloud, Azure, 1Password's CLI), registry passwords (~/.npmrc, ~/.netrc, ~/.docker/config.json…) or browsers' cookies
- Bots at Ask me and Full: their tools' socket takes only the turn's own key, so another process that finds it gets nothing
- Ship: the secret check reads the branch's own commits too (a key added, then taken out, is still in its history), names a text file too big to read, and commits exactly what it checked, even while the agent keeps working
- Keys still in a plain file (from before the Keychain, or one it refused) move into it as Laki starts; one that can't shows in Settings › Security with Try again, and in laki doctor
- Backups carry your bots (their chats, Activity and artifacts), never their vault's secrets: those stay on this Mac, by name in the backup
- Laki AI and bots on Antigravity get Laki's key tools up front (the rest as they need them), and the Model field lists what agy, Grok and OpenCode have: type a name (Neon) and it takes the id
- A bot that sends a task to one of your sessions hears when it's done, no waiting or check-ins; the session's agent can tell it too (`laki bot tell`)
- A bot's chat shows each message's time as you point at it

## 0.90.0 · Dec 10, 2026

- Haptics: on a Force Touch trackpad, a light tap as a swipe arms its action, a split snaps to a third or a half, and you Allow an ask (Settings › Layout › Haptics)
- Frosted: with full glass, menus, dialogs and ⌘K blur what's under them again (no more near-solid sheets); the tab bar's capsules share one height and centerline; the rim takes your theme's accent and lights up under the pointer on dialogs and cards; buttons and tab names sit on their optical middle
- Workflows: Simulate works out a case from the event, shows its path on the canvas and fades the blocks it skipped; events saved as fixtures in `.laki/workflows/fixtures`; Compare with… puts two runs side by side
- New session and Trim and fork take what you'd typed in the Reader's box (and its attached files) to the new tab
- `laki mcp`: a long `laki_wait`, `laki_browser` or `laki_ask` tells the client it's still working (MCP progress), and laki_state's and laki_wait's answers come as structured data too
- Webhooks: a new "Anything else" hook is signed (the secret never travels, a copy runs nothing), and Expose to the internet asks first while a hook takes its key alone
- Bots: a bot's Activity tab lists what it did on its own (a routine, a check-in, a wake-up), by day, with Restore on an archive; the list says "3 on its own today"
- Bots merge, ship and archive on their own only the workspaces they started; another one asks you first, and with Never ask me it is left alone

## 0.89.0 · Dec 10, 2026

- Settings › Terminal › Predict typing on SSH tabs: on a slow link what you type shows at once, underlined, until the host echoes it (Auto: past 30 ms)
- Live view of the agent browser: a card shows the page after each of an agent's steps, Take over gives you the page, ← → go through its last steps
- An agent on an SSH host can finish an MCP sign-in: click its link in the tab and the page's callback to localhost reaches the host instead of a dead page
- Import sign-ins from Chrome, Arc, Brave, Edge, Safari or Firefox (a Browser page's ⋯, Settings › Security, or laki browser import): the sites you're signed in to there are signed in in Laki's Browsers and the Preview too
- Settings › Appearance › Side panel: Bottom puts Changes, Files, Review and the Preview under the terminals (a portrait monitor), Auto does it while the window is taller than wide; its height is kept on its own
- Laki replaced while it runs (brew upgrade --cask laki, a dmg copied over it): it says so and offers Restart, and a page that couldn't load because of it offers Restart instead of an error
- ⌘Z brings back a picture or file you removed from a prompt box, where it was; ⇧⌘Z removes it again
- Text pasted or dropped into a prompt box loses its hidden characters (they can carry instructions you can't see), and the box says how many; Keep them puts them back. `laki send` from another agent is cleaned too
- Bots: Settings is a tab of its own (out of ⋯), and the rail's Bots opens on the bot you had last
- Bots ship, merge green PRs and archive on their own, from a routine or a check-in too; Settings › General › Never ask me (or "never ask me" in its chat) stops a bot asking at all: it decides by its instructions and memory
- Bots: the list beside a bot's chat resizes: drag its edge (double-click: back to its width; ← → when focused); kept
- Frosted: the glass rim's colors follow your theme's accent; the Reader's question is a card of its own; Ship's sheet has a grabber (click: Half or Full; drag down or up); a swiped row springs back as fast as you let it go; the auto-hide rail springs; a window in the background fades its chrome and drops the workspace tints
- Frosted in light themes: shadows take the theme's own color (no blue cast) and the tab bar's and status bar's capsules get a fine edge against a pale desktop; Settings' headings and hints wrap evenly
- Peek on a finished agent's card in the menu bar's Inbox and the island: its last answer and the files it changed most, without leaving the app you're in
- Hold Fn to talk ends cleanly when a menu opens or the window hides, instead of recording on; Follow active display looks at the pointer less often while it's still or the Mac is idle
- A project's Settings › Skills: the skills its new workspaces start without, or all the ones unused in 30 days at a click; a `.laki.json` can set them too (`skills.deny`, `skills.allow`)
- `laki screen <ws> --reply` (and laki_screen's reply): an agent's whole last answer from its chat, however long, where a TUI's screen (Grok, Antigravity) shows only its end
- Laki AI and bots run on Grok, Antigravity and OpenCode too, on your plan through their own CLIs, each with Laki's tools; a bot can run as any of your profiles, its account its own [Try it](laki://settings/ai?spot=Backends)
- Bots (Labs) read like workspaces: rows with a status mark and the time, groups that fold, Pin to the top and to the rail, a Memory tab, Instructions (its rules), and its settings tidy behind ⋯
- Bots (Labs): what each one costs in Usage and its Limits (its asks and its workspaces'), its Spend a day over both, and a vault of tokens no AI sees, used only in requests Laki makes to the sites you list; `laki bot`
- Bots get more done: a task list and check-ins of their own, routines you approve, artifacts and pages (specs and brainstorms), folders you give them, messages between bots, files sent along; *Name: task* from Telegram, `/bots`
- Bots act at your word: "merge it" merges, ship and merge when you said so (or Without asking), one question at a time and never twice, your words relayed to an agent as yours
- A bot can work itself (Labs): Settings › Permissions' Ask me or Full runs its CLI's own tools in Laki's sandbox, in its work folder, your projects read only; Always for this bot keeps an answer
- Settings › AI › Backends: every way Laki AI can run, whether it's ready (or why not), who pays, what Telegram may use, which bots use it, and a Test for each; `laki backends`
- Safer: making a workspace's worktree runs none of the repo's git hooks, an SSH workspace's file preview no longer reads through a link out of the workspace, and a workflow's webhook never reaches this Mac or your network by a name
- Recording mode hides a private project's specs and brainstorms, and the kept artifacts of its deleted workspaces; an agent reads and writes its own project's specs only
- Bots (Labs): one kept to its projects can no longer change another project's notes, memory, scheduled tasks or workspaces by their ids, nor act where it names none of them
- `laki mcp`: a tool of a group not opened yet says to call `laki_more` with its group first, as it isn't listed
- A brainstorm's prototype pages no longer load fonts from Google: nothing on the web is reached when you open one
- ⌘K: ⇥ opens the highlighted item's actions in a wide window too; → at the end of the text goes to the preview's buttons
- Telegram: a workspace's topic takes the nearest of Telegram's colors to the workspace's own, and an Edit's line numbers stay right after a masked key
- Workflows (Labs): an agent step's timeout starts when its prompt is typed in, not while it waits behind your message; a workflow's last events stay after a restart
- An agent mid-turn when Laki restarts reads as working after it, so what you send still waits for its turn to end
- Bots (Labs): a bot's Work tab lists the workspaces it started, each with its status, PR and wake-ups, and Stop following or Follow again; after a restart a bot hears where its workspaces stand
- A shared MCP server you add on a Mac runs in macOS's sandbox by default (*Sandbox it* turns it off); one shared before says *Not sandboxed*
- A tab started while the Keychain was locked says *Secrets unlocked · Restart* once it unlocks, and a shared MCP server restarts with its secrets on its own
- Bots (Labs): a scheduled task can ask a bot at its times, and a task's run can report to a bot (`laki schedule add --bot`)

## 0.88.0 · Dec 9, 2026

- Bots (Labs): named assistants that start workspaces for a task and follow them to the end. Settings › General › Pages
- Spec (Labs): an agent ticks its Spec's checklist as it works (`laki spec done 2`), and the Spec button says how far along it is (2/3)
- Settings › Agents & profiles › Versions and laki doctor say when an installed agent is newer than the version Laki was checked with
- Desktops (Labs): the desktop menu says which one asks you, finished or is working, and its button shows a dot when another desktop needs you
- Safer: Update and Move onto run none of a repo's git hooks, and an agent can no longer edit a tab's queue or resume one Stop all held
- When Laki can't save its state (a read-only disk, not just a full one), a bar says so, with *Retry save*, and it keeps trying every 30 seconds
- A phone on Answer only no longer wakes a sleeping agent by looking at it, and in Recording mode a private workspace's terminal can't be opened from a phone
- A sandboxed agent can no longer read another tab's keys: they're private files now, not in its environment
- A worktree you locked (`git worktree lock`) is never deleted: deleting or archiving its workspace says it's locked and leaves everything as it was
- `laki rm` right after a Restore no longer misses the workspace's uncommitted files: it says what would go, as ever

## 0.87.0 · Dec 9, 2026

- Sidebar on the right (Settings › Layout): the rail and the sidebar move to the right edge and the side panel to the left, at once, nothing restarted
- Settings › Resources › Disk can clear the build output of idle workspaces (ios/build, .next, target, Xcode's DerivedData), now or daily, so old worktrees stop filling the disk
- A scheduled task can report each run to an agent tab, Laki AI or the agent that made it, so a lead agent can act on it; Nothing to report stays quiet
- Scheduled tasks can start when you step away (locked, asleep or idle) or when you're back, with {{away.minutes}} in the prompt
- Browsers pages and the Preview: a page with unsaved changes asks Leave this page? when you go back, reload or type an address
- A workspace's scheduled tasks on its tab: 2 scheduled · next 8:00, and a click to Run now, Pause or Edit
- Several questions at once: Skip one you don't care about, see how many are answered and skipped, and Change a skipped one before you submit.
- Spec in the tab bar (Labs): write an agent a page with checklists and diagrams and send it, instead of plain text. Settings › General › Pages
- Desktops (Labs): group projects into desktops and switch between them. Settings › General › Pages
- Laki's own work (Settings › Resources): the programs Laki started itself in the last hour, git and gh by command
- After a crash or a power cut, a shell tab comes back in its folder with what ran in it typed, and a running Run tab starts again
- Skip next run: a scheduled task's ⏭ skips only that one (`laki schedule skip <id>`)
- Commit trailers (a project's settings): lines like `Signed-off-by:` that Ship adds to its commits, shown in its sheet
- Ship's PR title starts with the linked ticket's key (`ENG-412: …`), so Linear or Jira links the PR; the commit message stays plain
- A workspace started from an issue ships a PR that closes it when merged (*Close #n when merged* in Ship; `laki ship --no-close`)
- A button or command that fails says why
- `laki send <ws> -` and `laki new … --prompt -` take the text from stdin: `npm test 2>&1 | laki send a1b2 -`
- Notifications turned off for Laki in macOS: Settings › Notifications says so, with *Open System Settings*, and a toast tells you once
- Deleting a desktop asks where its projects go in a dropdown, then Move
- Placeholder text in fields is fainter, so it no longer looks like a value you typed; New desktop's name field starts empty
- A project's Move to desktop shows with only one desktop too: its New desktop… makes one and moves the project there
- Restart the daemon takes one click, no second click to confirm

## 0.86.0 · Dec 8, 2026

- Upkeep: test and release fixes, nothing new to try

## 0.85.0 · Dec 8, 2026

- The workspace you pick has its PR status asked at once, not at the next check
- The menu bar's Inbox: *Allow N safe* answers the plain permission asks at once (never a risky or an always-allow one), and a *Filter* with four cards or more
- Settings › Voice › *Sounds*: a soft chime as Fn or the talk key starts listening and a tick as it sends; never in Quiet
- A shared MCP server's row in Settings shows whether it runs, its calls and failed ones, with *Restart*; one with no call in 30 minutes stops until the next
- Usage › *Models*: each project's agents and models by how often their work passed the Done check on the first try, the retries it took, and what a merged PR cost
- The rail shows icons only to start, narrower; Settings › Layout › Rail › *Labels* brings the words back
- Dialogs are the system's own: the window behind can't be clicked or tabbed into while one is open, and screen readers know it
- An HTML artifact's *Open in the browser* opens the file itself (asked once per file), not a page on a local port
- The Artifacts strip shows an HTML page as itself, live and scaled down, as *Larger* does, not its source
- A picture's hover card in a terminal stays 1.5 s after the pointer leaves its link (and a moment after it leaves the card): time to reach its ⤢
- A trusted client's `laki mcp` gets *laki_memory* and *laki_schedules*, and tells its MCP client when its tools change (its scopes asked again every 30 seconds)
- Share my skills: Codex and Grok tabs get a list of your other agents' skills (name, what it's for, its SKILL.md) to read when one fits; the sandbox lets them read those folders
- A message, an answer or a new workspace sent while Laki's daemon restarts (an update) waits up to 2 minutes and goes once it's back (*Reconnecting · n actions queued*); anything else says the daemon is reconnecting
- Your skills: the load counts survive a restart, with when each skill last loaded; the ones not loaded in 30 days are marked, with what they cost every start
- Optional checks: a PR whose only failed checks are ones its base branch doesn't require shows amber, *optional failed*, and Fix CI leaves them alone; Settings › the project › Pull requests › *Fix optional checks* sends them too
- Update description: when a PR's diff grows by a third, the Ship sheet offers a new description, shown against the PR's; one someone edited stays unless you pick (`laki ship --update-body`)
- Copied files: a workspace whose `.env` (or another copied file) the checkout changed since says so in Info, with *Update*; the project's page has *Update all*; one changed in both is overwritten only after you say so, an `.env`'s differing keys by name
- Re-run: a failed check's *Re-run* beside its *Log*, and *Re-run failed checks* in the PR menu (GitHub Actions runs, their failed jobs only; GitLab jobs)
- Cache went cold: a muted line under a big Claude Code or Codex chat idle past its prompt cache, what the next message costs more, with *Trim and fork* or *New session*; Settings › Notifications turns it off
- Where the time went: a Reader turn's card has a folded *Time* line, each command with its runs and seconds and the rest as one, with a hint when one command took over half; `laki spend <ws> --time`
- Side panel: its tabs fit again as you change the text size, font or density in Appearance (a word no longer cut off)
- Second opinion: the last one is kept, after a restart too; greyed with *Ask again* once the diff changed, the findings you sent marked *sent*
- Diffs: lock files and generated files (`linguist-generated` in `.gitattributes`) fold to one row with *Show*; *Show generated* opens them all
- Diffs: *Hide whitespace* in Changes and Review (and ⌘K), kept per project: an indented block shows only its real change, a file of only whitespace changes says so
- A deleted workspace takes its branch with it once it's merged (never one with work of its own); Settings › Resources › Disk lists the merged branches left from before, *Clean up merged…*
- Webhooks: a new *Anything else* hook is *Signed only* unless you untick it, with a ready `curl` example that signs a request; an unsigned one says its key goes in every request

## 0.84.0 · Dec 8, 2026

- Scheduled tasks: *Spread tasks due together by up to N min* starts tasks due at the same minute a few minutes apart, in the list's order, and the list says when each starts (*9:00, starts 9:04 (spread)*); a task marked important keeps its minute, and a new task's suggested times are on a random minute
- Ask cards show the whole command an agent asks to run, its lines as written, and the folder it runs in, amber when that's outside the workspace; a command too long to show says *cut short*
- PRs: *1 failing · 5 running* instead of *checks failing*, and a hover on the checks says how many passed, failed, run and were skipped
- Auto fallback: *Pause* takes an account out of the order for a while, keeping its place, and a tab that stays at its plan limit says why it didn't switch
- Second opinion: pick its model and effort (Settings › the project › Done check)
- Reader: *Send* reads *Queue*, with a clock, while what you send would wait for the turn to end
- Notifications: *An agent waits for you* is three rows, *Asks permission*, *Asks a question* and *Waits*, each with its own macOS, phone and sound
- *Hide the rail* (its right click, Settings › Appearance): it slides out as the pointer reaches the window's left edge, with a pin to dock it again
- ＋ › *Artifacts…* in a prompt box adds this workspace's artifacts (or another's) to the prompt; *Add to prompt* on an artifact's right click
- A file too big to attach (over 25 MB) goes as its path when the agent is on this Mac

- Frosted: the Reader sits under the tab bar in its own well, as the terminal, not under the bar's glass; the Terminal / Reader switch shows its pick again after you switch
- Workflows: a run parked at a breakpoint or a step pushes to your phone, with *Continue*, *Step* and *Stop*
- Scheduled tasks: a project's tasks due together can go 2, 3 or 5 minutes apart; a waiting row says what it's queued behind, and tasks due within 5 minutes of each other are marked *near*
- Workflows: *History…* shows what putting a version back would change, its commands, agent prompts, permissions and budgets marked
- Scheduled tasks: *On a low battery too*, for a run the Mac slept through that shouldn't wait for power
- Bubbles and the island: each card shows a chip of its diff and what its agents cost so far (`+12 −3 · $0.42`); *Follow active display* moves the edge's bubbles to the screen you're on
- Ship sheet: *Peek*, *Half* or *Full* (⌥↑ ⌥↓): Peek is a strip with the title, the secret check, reviewers and the main button, the Review tab still in reach under it
- A window 641 to 960px wide (Split View) opens its sidebar over the main area, terminals untouched; the sidebar slides in as you open it
- Frosted: every select's list is the glass menu, as wide as its longest choice so it never jumps as you pick
- Artifacts: *Larger* (⤢ in the strip's head) shows every artifact big in a window of its own, pages live, each with its kind, size, lines and age
- Frosted: glass edges catch the light at two corners, the far one a faint cool and warm; tabs, segments and Send give a little as you click and spring back
- Frosted: glass starts with the sidebar see-through and the main card opaque, so menus, ⌘K and dialogs keep their blur; *Window* past 0 makes the window see-through, its floats tinted glass with a lit rim
- Frosted: every card's corner follows the window's, the sidebar and rail as round as the main card
- The Review tab's next step (Open PR, Push, Merge…) is in its head from the start, with how many files you viewed, and ⇧⏎ opens it
- `laki split <ws> --apply` and Ship's *Split into stack…* turn a big diff into stacked workspaces, a layer each, each one commit on the one below and the last the same as yours
- The empty window of a new install shows only the welcome: no tab bar over it
- A deleted workspace restored from the trash brings its agents back as they were: model, effort, mode, sandbox, fast, the Reader draft, and their queue, held until *Resume queue*; the Delete dialog says a submodule's changes aren't kept
- Linux: a project's own extensions still go and come back as you switch to a branch without them and back, when its `.laki` folder was deleted and made again
- Voice, Local Whisper: a *Language* of its own, and a *Server on this Mac* (whisper-server) asked first, so no model loads per recording
- Phone: Needs you's *Deck* shows one ask at a time at the bottom with thumb-sized buttons, the next one springing in as you answer
- Settings › Agent skill: your skills' audit, each with its token cost at every start and whole, the agents that see it, how often it loaded, and a mark on a name two folders share or a missing description
- *Second opinion* in the Review tab and on a Reader turn's card: another agent reads the diff, read-only, and lists problems; send the ones you tick to the agent
- Prompt templates and actions read as their names, big, and their text; ✎ edits one, ✓ (⌘⏎) saves it, × (Esc) cancels
- Reader: a turn quiet for 15 s says *Thinking · 23s · last: Read cart.ts* over the box, with *Stop (Esc)*
- Reader: prose keeps to about 74 characters a line, wide code, tables and diagrams grow to the pane's width, and a long code block's head stays in view
- The sliding highlight on tabs and segments takes longer the further it goes and picks up mid-way on a quick second click; a swiped row gives a little as each action arms
- Frosted in light mode: buttons, Settings groups and the picked tab, row and rail icon are a bright white glass held off the ground by a hairline and a soft shadow; segmented controls and switches keep a grey track
- Continuous corners on the bubbles' and island's cards and buttons, the screen asks and the menu bar's Inbox, Side chat, Ship's notes and Usage's cards
- `laki doctor --fix` makes the safe repairs, each said: Laki's skills and command where an update left them out of date, and worktrees whose links went stale
- Menu bar Inbox: ↑ and ↓ pick a card, and 1–9, E, R (Reply) and ⏎ (Open tab) go to it; its mic says to turn on Cloud or Local Whisper when neither is
- Memory holds 100: Global memory's rules, and a project's own and what its agents learned, 100 each (were 50)

## 0.83.0 · Dec 7, 2026

- Calendar: a reminder's words in a week's narrow day wrap whole, under its time when they don't fit beside it
- Usage: a chat's answers stay its own when a fork of it is read at the same time, so they no longer show as outside Laki
- A message sent to a sleeping agent whose project has a Resume script no longer stays queued once the agent is back up
- Your long message in the Reader folds only when it doesn't fit in 10 lines as wrapped, so a long line that fits stays open
- A Browsers page you close comes back with its name, color, group and pin, from Undo or ⇧⌘T on a Browsers page (the last 10)
- Settings › Appearance › Time: 12- or 24-hour times everywhere, by default as your Mac's 24-hour switch; the Calendar's weeks start on your Mac's first day of the week
- Settings opens with less to load: the release notes load only when you open them
- Laki AI's long answers stream as they're written with a small part of the traffic to each window
- A Claude Code agent team's lead stays working (*team 2/3 working*) until its teammates are done, so `laki wait`, workflows and the done notice wait for the whole team
- Sending review comments to the agent now includes a reviewer's summary of their review and plain comments on the PR, each once
- `laki path <ws>` prints a workspace's folder (`--storage`: its storage folder), `laki search <words>` searches everywhere from a terminal, and `laki logs` shows the end of Laki's log, redacted (`-f` follows it)
- A new worktree in a repo with submodules gets them checked out before its setup, from your checkout's copies where it has them (Project settings › Worktrees turns it off)
- Search everywhere finds words in the files an agent just made, not only in what changed in tracked ones
- Send later: a message for an agent goes with Laki's window closed and after a restart; one whose tab closed stays with why, to try again
- Cloud workspaces: a week before GitHub deletes an archived one's codespace, Needs you says so, with *Start and stop* to keep it and *Delete now*; an archived codespace is no longer started again by a turn that ends after the archive
- Pull requests: when GitHub doesn't answer three checks in a row, the PR's mark dims and says when it was last read; the merge queue waits for it
- Plan limits: a Codex account with limit resets to use says how many, and *Use reset* spends one after your yes on a card that names the account; a tab stopped at its limit gets *Use reset* on its Needs you card and goes on (`laki limits --use-reset`)
- Send and next (⌥⌘⏎): sends what you typed in the Reader's box or an agent's terminal, then opens the next tab that needs you; also in the Reader's send menu
- Webhooks: an *Anything else* hook takes a signed request (`X-Laki-Signature`, an HMAC of the timestamp and the body), so its secret never travels; *Signed only* refuses the plain key
- Frosted: a select's list opens as a glass menu, and the Board's columns, a spec's head and the Schedules and Workflows sections keep their heads in glass at the top as you scroll
- A Board card grows into its workspace as it opens
- A floated simulator's window is glass on a Mac, as the other small windows are
- Tooltips show over Settings' help cards and a diagram's full view
- A project can set its own branch prefix for new workspaces (Project settings, or `branchPrefix` in its `.laki.json`), over the one in Settings
- `laki browser upload <css> <file>…` puts files from the workspace into a page's file input, for an agent testing an upload form
- Remote access at Answer and Telegram refuse a ! line hidden behind control keys, a message to a tab that never asks, and a new agent from a profile that never asks or runs outside its sandbox
- A terminal you haven't allowed gets nothing from Laki's live stream until you allow it, and loses it when you revoke it
- GitHub webhooks: a delivery with no X-GitHub-Delivery, or a captured one sent again under a new id, is refused
- Webhooks: after 30 failed checks in a minute a hook refuses every request till the minute ends, without reading it
- Settings › Webhooks: each hook says what its last request got, or why it was refused
- Go back stops Laki's daemon before swapping versions (agents' terminals go on), and removes the old copy only once nothing runs from it
- An Android emulator gets a typed %s as written, not as a space
- A slow or failing login shell no longer leaves Laki with a bare PATH: it uses the one read last time, and the doctor and first-run screen say so
- An agent installed while Laki runs shows in the pickers within seconds, and a project's changed logo shows without a restart
- Changes: Undo of a revert still works after Laki restarts or updates

## 0.82.0 · Dec 7, 2026

- Over a spend cap (a workspace's or today's), a new workspace, a scheduled task or a workflow block no longer starts a paid turn: its first prompt waits in its tab's queue until the cap is raised or the day ends
- A scheduled task waiting for locked secrets shows in Needs you, with the runs it missed and *Run without them*; a task can be set to never wait (*runs without locked secrets*, `--no-secrets`)
- Search everywhere keeps what it found when a chat or a workspace's diff is slow, says *Still searching…* and fills in the rest, instead of showing nothing for that kind
- `laki split <workspace> --dry` plans how to split a big diff into a stack of small ones: up to 5 layers by imports, docs and config first, tests last (a plan only)
- Workflows: a parallel block's agents go on in their own tabs after Laki restarts (no new tabs), and one at its usage limit waits and continues instead of failing the block
- `laki mcp`: a client subscribed to a workspace's diff is told of every edit, also one that keeps the diff's size
- `laki can agent` (or `phone`, `telegram`, `client`) lists what that caller may call, and why not

## 0.81.0 · Dec 6, 2026

- A second copy of Laki opened over another's daemon shows *Restart Laki's daemon* on its splash, instead of waiting there
- The app is 1.2 MB smaller: the Nerd Font icons ship as WOFF2
- Frosted: Settings' search fields, subgroups and theme cards are glass too
- Frosted: the tab bar's buttons, the bottom Terminals strip and ⌘K's rows match the tab capsules
- Frosted: Settings' theme search turns to glass once the themes scroll under it
- Frosted reaches extensions, starters, Watch, a project's page and the schedule's stats; a tab's own window is glass on a Mac
- Frosted: the rail and the list sit under the window's buttons as cards, the list's buttons up beside them, so no edge runs through them
- The island's card has Explain (?) on a command ask, and its pill shows the workflows running, amber when one asks you
- A three-finger swipe on the trackpad goes back and forward, as ⌘[ and ⌘]; the full review's Keys menu lists Space, Quick Look
- The full review's ⌘F counts the word in each file's row, and Matching files only narrows the list to those files
- Updates go through your Outbound proxy, the download on a Mac too, with a proxy's name and password; a proxy that's down fails the update and says so
- Workflows: breakpoints (a block's corner dot), Step one block at a time, and change a paused run's variables before it goes on
- Spend caps: a default for every workspace and a daily cap across all agents (Settings › Notifications); a card over its cap has Raise $5 and continue
- Laki AI: Stop ends a read tool's git and network calls at once; Settings › AI › Fast model picks a cheaper model for Explain, Improve prompt, Read out and Prompt blame
- Safe mode turns on while Laki runs too, after an extension, workflow or task crashes it three times in five minutes; quitting gives agents a moment longer to end cleanly
- An agent's screenshot of another app's window takes the very window you allowed, never one opened since; Always holds for an app named by its name, not a window found by its title

## 0.80.0 · Dec 6, 2026

- 14 more terminal fonts built in, Omarchy's among them (iA Writer Mono, Cascadia Mono, Noto Sans Mono, DejaVu Sans Mono, Commit Mono, Monaspace Neon, Maple Mono…), and Nerd Fonts' icons draw in every font: a prompt's powerline arrows and file icons, with no Nerd Font to install
- Search (⌥⌘F) looks everywhere at once: chats, specs, notes and every workspace's changes, with a pill for each kind
- Voice can write you down on this Mac, nothing sent anywhere: Settings › Voice › Engine › On this Mac: Whisper (local), with whisper.cpp or mlx_whisper
- On your phone, what you send while the Mac is out of reach waits in a queue (a new workspace too) and goes once it's back, even after the page was closed
- The phone has a talk button: say an agent's name, "New task" or Laki AI first; it shows where it goes for 2 seconds, with Cancel
- Telegram: an Edit ask shows its change, narrow enough for a phone, with line numbers, − and +, the shared indent trimmed (full detail only)
- `laki watch [workspace]` prints turns, asks and PRs as they happen; `--events turn,ask,pr,ship` picks which
- The Ship sheet's ✨ Draft from diff writes the PR's title and body from the branch's changes
- The new workspace page shows a chip for each GitHub or GitLab issue or PR link in the prompt
- The full review has an Agent tab: the workspace's agents, and their asks answered right there
- While a workspace's setup script runs, its agent's tab shows the script's last lines
- Removing a workspace with uncommitted work keeps it in the trash, or says why it can't
- Space on an artifact's card opens Quick Look; a file held over a workspace's row opens that workspace, and over a folded project unfolds it
- Frosted: softer shadows in light themes, a rounder lens, springy presses and page switches, the Reader's box glowing while its agent works, the side panel's window on macOS's sidebar material
- The Window menu is macOS's own: Minimize, Zoom and the list of windows
- With Glass on, the picked segment (a project's Notes, Scheduled tasks, Memory…) shows as picked again
- Clicking Laki's Dock icon while another copy of Laki runs no longer greys the window and flashes the bubbles: the second start hands over at once
- Plan limits: hover a row's time to read all of it, with the day and hour it resets
- Remote access over a quick tunnel: a page waits for your Allow on the Mac, a six-digit code on both to compare, before it sees anything
- The full review's Keys menu runs what you pick (next file, next change, viewed, blame, pin, comment, send); once every file is viewed, its bar says how many files conflict and how many comments wait to go
- On a Mac, Laki on Classic offers Frosted once; a new install starts on Frosted with Quiet diffs
- A terminal brought back after a restart says so when its start was trimmed (past 2 MB), above what's left
- Trusted clients: one run by node, python and the like shows its script beside it, and says the binding is to the interpreter
- Settings › Security › With Laki closed: turning a secret on asks first (Touch ID when it's on); off is one click
- Codex: a profile's system prompt goes in the tab's private file with your memory, and a side chat's question on stdin, never on the command line
- Needs you shows a workflow its failed runs paused, with why: View last run, or Turn back on
- A scheduled task whose secrets are locked in the Keychain waits for them and starts once you open Laki, instead of running without them
- Menu Bar Inbox: a finished turn's card lists the files it changed, a click away, above Reply
- Workflows: each block of a run shows its time and cost under it; Run's sheet has Simulate, and `laki flow run --dry-run` simulates too
- Comments in a diff take dictation: the mic beside Cancel
- Push-to-talk on Right Option: a key pressed with it cancels it, so a shortcut doesn't start dictation
- Frosted: each changed file is its own card, opening and closing with a spring; the terminal sits below the top bar's glass; a menu closed as it opens shrinks back from where it was

## 0.79.0 · Dec 5, 2026

- A picture opened big (Artifacts, the Reader, Laki AI, a terminal link) zooms: + − Fit at its corner, a pinch or ⌘-scroll, a double click; zoomed, drag or scroll to move it
- Frosted: a new tab's highlight lands on it whole, no longer sticking out to its left
- Pill tabs (Cards, Sections, Tiles, Soft): the open tab stands out, filled with its color and ringed, when other tabs have colors too
- An agent's look at another app's window (laki screen) asks you first: once, or Always for that app; none in Recording mode, and a phone on USB is never an agent's
- New workspace keeps a draft per project: starting one in another project leaves this one's prompt where it was
- The / menu in a prompt box lists the agent's built-in commands and Claude Code's installed plugins' too
- Needs you: Reply on a finished turn (or R) sends it a message right there, without leaving where you are
- Workflows: a parallel block runs agents too, each in a tab of its own, with a hint when two could edit the same worktree at once
- The island at the notch shows your voice as you talk (a level meter on the left, who gets it on the right), and Settings › Extras › Floating bubbles has a Notch width to line its wings up
- Review on a phone: a bar at your thumb steps through the files, marks each viewed (then the next), comments, and once every file is viewed ships or opens the next workspace
- MCP: a workspace's plan or diff an MCP client follows is told as it changes, not up to 5 s later; a shared MCP server's progress reaches the agent as its tool runs
- ⌘K has no title bar: its search field is its top, with the workspace you're in (or where ⇥ went) as a pill and its keys as chips; ⇥'s actions on another workspace's tab no longer do nothing
- Frosted: the rail and list are one glass panel the window's height with the traffic lights inside its top; a page's top blurs what scrolls under it; the Reader's box floats over the chat; the Reader switch and rail picks stretch as they slide; an away window dims its accents instead of fading; menus blur over an opaque window too
- Swipes on a row rubber-band past their last action, and its word pops as an action arms. Contextual dialogs (New timer, Remind me, Send later, Add project, Workflows' Share and Import…) drop from the toolbar as sheets
- My Desk is on for everyone, out of Labs. A new install's rail: Schedule, Workflows, My Desk, Notes and Terminal, with Board and Browser in ⋯ More

## 0.78.0 · Dec 5, 2026

- Closing a terminal's last tab, or typing `exit` in it, closes the terminal too: no empty row left in the sidebar
- Workflows, Notes and the rail's Terminal and Browser are on for everyone, out of Labs; each still has its own switch
- Prompt? on a diff hunk (Laki AI on): which sentence of yours asked for that change, and Revise & send fix to correct just that
- The menu bar's Inbox: Quiet for 30 minutes or an hour in a click, and Reply to an agent that finished (a mic too, with Cloud voice) without opening Laki
- Ship suggests reviewers from the repo's CODEOWNERS: the owners of what the PR changes, as chips you can take out (GitHub)
- `laki mcp` tells its client when your extensions' tools change, and when a workspace's diff or plan it subscribed to does
- A scheduled task or the Telegram bot that ran with Laki's window closed and needed a locked secret now says so when you open Laki; Settings › Security › With Laki closed keeps chosen ones readable then
- Watch (⌘K, View › Watch): a calm board for the whole window, to read from across the room: each agent that asks, failed, works or just finished, asks first
- Ship, Tools and Check overlaps open as a sheet that slides down from under the toolbar, as macOS's do; on a phone, a drawer from the bottom
- With more than one window (File › New Window), a notification or a laki:// link opens in the window that shows it, else the one you used last
- After skipping updates, What's new names each version you missed: their Try lines and headlines first, and how many more are in Release notes
- A workflow run that waits for your answer, is paused or waits for a time no longer takes one of its Runs at once: another run goes meanwhile
- A deleted workspace restored from the trash gets its agent tabs back, asleep: each picks up its old chat when you look at it
- With an Outbound proxy set, pictures in pages and quota sources go through it too, never direct
- An Outbound proxy's password is kept in the Keychain, not in Laki's state file; backups made before this update may still hold it
- Frosted: the rail and the list start under the title row, so the window's buttons no longer sit across their edge; the sidebar button and its tools stay in that row
- Welcome no longer offers *Try it on a sample repo*: open, clone or start a project of your own

## 0.77.0 · Dec 4, 2026

- Markdown files as a rendered diff: in Changes and the Review tab, the eye on a `.md` file shows the page as it reads, added blocks green, removed ones red and changed words marked inside the sentence; comments still work
- Agents read the agent browser's console and network log: `laki browser console`, `laki browser network --failed` and `--id` for one request's headers and bodies, with cookies, auth headers and passwords redacted
- Questions an agent moved past stay answerable: turn it on in a project's settings and Needs you keeps them under Unanswered, where a choice or your own words still go to that agent
- Wait for background work (Settings › Notifications, off by default): a turn that ends while its background shells still run says Working in the background and tells you it's done once they end
- Message several workspaces at once: pick them in the sidebar (⌘-click, ⇧-click), then Message N workspaces sends one follow-up to each agent; `laki send --to ws1,ws2` too
- Listen to a Walk through: ▶ Play in the Review tab reads each step aloud and shows its changes as it goes, with pause and previous or next step
- Math in answers: LaTeX between `$$` shows as a typeset formula with Copy LaTeX, and `$…$` inside a sentence; prices like "$5 and $10" stay text
- Outbound proxy (Settings › General): Laki's own requests (plan limits, prices, Laki AI, update checks, phone pushes) go through a proxy you type in, at once, without starting Laki again; if it's down they fail and say so
- A project whose folder was moved or renamed says so, with Change folder (its worktrees and chats kept), Check again and Remove project; a moved worktree gets Choose folder
- Menus and modals now open cleanly above pages and the status bar without clipping at the left or bottom edge, including the agent and template pickers on New workspace in Frosted
- Faster startup and smoother 60fps rendering: smaller first load, GPU-composited glows, paused background canvas work when hidden or covered, and lower daemon and menu-bar CPU use while agents work

## 0.76.0 · Dec 3, 2026

- Scheduled tasks on GitHub events (CI failing, a PR opened or reviewed, an issue opened, a push, a `/laki` comment) work for a project on an SSH host too: GitHub is asked from this Mac, and the run's workspace is on the host
- A task on a `/laki` comment also starts on a review comment on a PR's diff lines (its file and lines go to the agent with it), and a busy repo's comments are read page by page, so none are missed past 100 between two reads
- With the menu bar set to hide on its own, the notch island no longer opens a card over a full-screen app or video: its pill stays, and a hover or click opens it
- A workflow's question with more than 3 choices pushed to ntfy lists them all and shows the first 2 as buttons and *More* opening remote access's page (when it's on), instead of quietly leaving out the rest
- While an agent works, its row shows how many files it has changed so far (*3 files*): a click opens Changes
- A workflow's command on an SSH host connects to it first when the connection went (one that can't be reached waits for *Try again*), and Stop now ends the command there too, not only the connection
- When your shell's alias for an agent sets its permission mode or turns its sandbox off (`alias codex='codex --yolo'`), its terminal says so as it starts and Reader shows an *Alias mode* chip
- Claude Code and Laki AI get Laki's note and your memory from a private file instead of their command line, where other accounts on the Mac could read it (with a Claude Code that takes `--append-system-prompt-file`)
- A workflow hides your env's secrets in what it keeps and sends even when a step prints them base64-encoded, URL-encoded, as hex or split over lines
- In Reader, PR and issue numbers in an agent's answer (#812, owner/repo#12, *PR 812*, *PRs 812 and 815*) are links to GitHub, and hovering one shows its state, checks and author
- A new Browsers page lists the dev servers running in your workspaces, by project, with each one's workspace, port and process: a click opens it
- When an agent asks to use an MCP tool, Needs you, the notification and the notch list its arguments one per line (`channel: #eng`, `text: Deploy is done…`), a long one folded till *Show all*, instead of one line of JSON cut off
- Settings › Voice › *What Conversation reads*: for questions and their options, changes, commands, code and long answers, pick *Whole*, *Summary* or *Skip*; with questions on *Whole* a hands-free conversation reads an ask's options so you answer by voice, and a turn's changes as one line (it changed 3 files in src/cart)
- A PR that just sits gets a mark on its row and in the status bar: a review asked for over a day ago with no answer (*Nudge reviewers* asks them again) or a check running over 2 hours (*Open the slow check*); a notification says so once, and Settings › Pull requests sets both times
- When git stops in the middle of a rebase, merge, cherry-pick or revert, the workspace's row and its agent tabs say so (*Rebasing feature/x: 2 conflicted files*) with one button: *Resolve* sends the conflicts to the agent, *Continue* finishes it once none are left; *Abort* is in its ⋯
- Labs: File › New Window (⌥⌘N) opens another window on the same projects, each with its own workspace and tab; turn it on in Settings › General › Pages
- Frosted: the segmented control's blue pick leaves a drop behind as it slides, which snaps off like liquid
- Screen readers hear when an agent needs you (its workspace and choices) and when agents finish, at most once every 5 seconds; Needs you's cards are labeled groups
- On your phone, Laki installed from remote access is in the Share menu: a link or text shared to it opens New task with it in the prompt, and a new ask buzzes while the page is open
- `laki mcp` in an app of yours asks you there first (MCP elicitation) before a tool that deletes or writes over something, when the app can ask.
- An agent asks you before it stops or deletes another workspace's workflow run, clears an extension's log or saves over a spec, and stops only its own workspace's shares and tunnels and reads only its own logs.
- Usage has *Cost per merged PR*: how many PRs merged in the days shown, what the middle one cost and how long it took from its workspace to the merge, and what the workspaces archived or deleted without one cost, by agent too.
- A stacked workspace with more stacked on it reads *Move stack (n)* once the PR under it merges: each moves onto the one below and its PR's base follows, stopping at the first conflict (that agent gets it). `laki restack <workspace> --all` does the same; its ⋯ keeps *Move onto … only*.

## 0.75.0 · Dec 2, 2026

- The Board has a *Map* and a *Village*: every workspace as a planet around its project's sun (or a house on its street) that grows with its change, moves while its agent works and rings when it needs you, with *Needs you* in the corner to open or answer one. [Try it](laki://board)
- A *Canvas* tab for screens an agent draws: real HTML pages at real sizes (a phone screen, a desktop page, each state of a flow) side by side, to pan and zoom like a design tool, double-click to use one live, right click › *Keep as artifact*. Ask for "three onboarding screens and the landing page" and review them all at once.
- Simulators and emulators you used through Laki go to sleep after 15 minutes nobody looked (sooner when the Mac is short on memory) and wake as you look; starting one keeps the running ones within half the memory (Settings › Simulators › *Sleep*). One a build is using stays awake.
- A workspace started from a GitHub issue has an *Issue* tab in the side panel: the issue, its labels and comments, pictures full size a click away, a box to comment as you, and *Send to the agent* to put the thread (or one comment) in its prompt.
- A Codex chat's subagents show in the Reader the way Claude Code's do: each one a row titled by its task, with its steps and its report a click away (*Failed* or *Stopped* when it didn't finish), *Subagents · n* over the box, and the turn stays running while they work.
- Browsers pages and the Preview ask for a username and password when a site needs one (a staging site, a router), instead of a dead 401 page; a page's `prompt()` asks in the same kind of card.
- New workspace says when your local main has commits origin/main hasn't (a new worktree would carry them), with *Sync*: they move to `main-backup` and main matches origin's, with *Undo*.
- Settings › Phone pushes › *What a push says*: *Everything*, *Only which workspace* or *Nothing but "An agent needs you"*: no repo, branch, path, command or answer leaves the Mac, for a public ntfy server, a shared Slack or a lock screen others see. Telegram has the same.
- New workspace is tidier: the row over the prompt is only where the work goes (project, worktree, branch, name) and fits one line; the agent, its model, effort and template sit together in the prompt's toolbar, and what a template sends shows inside the prompt card. [Try it](laki://new)
- Star a model in New workspace's model menu: your favorites sit at the top under *Favorites*, so the three you use are one click away in a long list.
- ⌘-click a file path in a terminal opens it from the folder the shell is in now, where you cd'd, not the workspace's: no more *no such file* for a path git or a test printed.
- Settings lines up: a card's one choice (Cost warning, Idle agents, New workspaces…) sits beside its words, a field's select stays on its line, and the rows for adding a rule or a webhook read left to right again.
- Usage has *Custom* beside 7, 30 and 90 days: pick a first and a last day and the chart and totals cover exactly those (`laki usage --from 2026-11-01 --to 2026-11-30`).

## 0.74.0 · Dec 2, 2026

- Stacked workspaces: start one *On top of* another (the base menu, `laki new --on`); its PR goes against that one's branch, and once that PR merges, its next step *Move onto main* rebases it and moves its PR's base. Drawn indented under it.
- Deleting a workspace with uncommitted files or unpushed commits has *Undo*: they're kept 30 days (Settings › General › Storage: *Keep deleted workspaces*), and Settings › Resources › *Deleted workspaces* brings one back.
- *Continue on phone*: a QR code in a workspace's ⋯ menu and Review's head opens the same workspace, tab and panel on your phone while remote access is on.
- Frosted: the Reader scrolls under a glass tab bar, lists fade at their edges, and panels, menus and buttons catch the light on a 135° rim.
- The selection slides between a project's workspaces (and, in Frosted, between tabs); Needs you, projects and tool runs fold open and shut smoothly, and the side panel slides out.
- The sidebar and side panel settle on a few clean widths as you drag (hold ⌥ to skip), with a grab pill on the edge.
- On a phone, the Reader offers quick replies (Run the tests, Explain the diff, Retry…) and shows messages waiting to send, with Cancel.
- A project's page starts at the top on every tab (a short one sat at the bottom), and its Scheduled tasks tab has *New task*, which opens the form for that project.
- The bubbles' Say it uses Cloud voice when that's your engine.
- Frosted: the fill under Settings' section and a segmented control's pick sits on the one you picked at any text or page size; it landed a row or two off.
- A Claude Code tab with an agent team ends its turn when its answer is done: teammates sitting idle kept it spinning for up to an hour.
- New workspace has more room: a wider column, the template and agent on a second row when they don't fit (no more project name cut to "cha…"), and the template's text as a quote under the prompt.
- An agent reads only its own workspace's files, diffs and turns through Laki (and its workers'), the way its sandbox keeps it out of other worktrees.
- Claude Code chats started in Laki are kept a year, not Claude Code's 30 days, so the Reader, resume and search still find them (Settings › Layout: *Keep Claude Code chats*).
- *Open in* Cursor keeps working as Cursor moves to its new name (its shell command is `grok-build` now): Laki opens the app by either name.
- The Done check names the tests that failed (node, Jest, Vitest, pytest, RSpec, Go): on its card under the tab, a click opens each at its line, and the agent gets the list first.
- Ship works with thousands of changed files: it failed with *spawn E2BIG* past the system's argument limit.
- A sleeping agent in a suspended workspace waits for its Resume script before it starts, so Docker or a database is up before it runs a command.
- Remote access on a quick tunnel says *Page not pinned*, with a way to Tailscale or a permanent address, and shows the page's fingerprint on the Mac and on the phone to compare.
- *Save as a workflow…* in a finished workspace's menu: a workflow from what happened there (its task, agent, checks, PR and CI) opens in the editor, to change and save.
- Text sizes are easier to find: *Find a setting* finds the tabs' and the terminal's (try *tab font size*), Interface's Text size links to the sidebar's and the terminal's, and the sidebar's Text size sits right under its Font.
- Plan limits forecast: the status bar's ring shows *~25 min left* when a limit runs out within 45 minutes at your pace, and its popup names the two tabs using the most.
- A scheduled task can run *Only if enough of the plan limit is left* (5-hour or weekly, a % you pick); with less, it waits for the reset and starts then (`--only-if limit:5h:50`).
- A workflow's Run dialog and editor show what its last 10 runs took and cost (the usual and the most); a budget under a usual run warns, and *Set it to…* doubles it.
- Menus grow out of the button that opened them (a workspace's ⋯, Run, the model on New workspace), and back as they close; the button dims while its menu is open.
- Lists blur softly under their edge as they scroll (the Reader, the sidebar, long menus), as macOS 26 does.
- The Reader's answer comes in block by block while the agent writes, and the view glides along at the bottom.
- macOS's Increase contrast: solid surfaces, stronger lines and hints, a 2px focus ring.
- Status marks move as they change: a finish draws its check, an ask bounces, an error shakes. A merged PR's row gets a light sweep.
- The Board: a dragged card leaves a dashed slot and settles as you drop it.
- Floating bubbles show the agent's plan as a ring (asking: pulsing; done: full for a moment).
- Settings › Terminal › *Smooth cursor*: the cursor glides to where it goes (off by default).
- Quiet can follow macOS Focus: Settings › Notifications › *Follow macOS Focus* sets up a Shortcuts automation that runs the new `laki quiet on` and `laki quiet off`.
- Recording mode hides a private workspace's files, database, commits, artifacts and terminal from other workspaces' agents too: to them it doesn't exist.
- The phone page reconnects at once when you come back to it, instead of after a wait or with a frozen connection.

## 0.73.0 · Dec 1, 2026

- An MCP server's question in the middle of a tool call (a form, or a link to sign in) shows as a card under the tab and in Needs you, with real fields and Accept, Decline, Cancel.
- Agents on an SSH host can keep working when the connection drops: the project's *Keep tabs running when the connection drops* runs each tab in tmux there, and the tab says *Reconnecting…* and attaches again.
- Workflows start on more GitHub events: a PR labelled or unlabelled, your review asked on a PR, new commits on a PR (once pushes stop for 5 minutes); `except: @dependabot` skips chosen accounts. A *Review requested* template comes with them.
- ⌥⌘↑ / ⌥⌘↓ (and the Reader's ▲▼) step between your own prompts in a long chat.
- *Share my skills between agents* (Settings › Agent skill): a skill you wrote for one agent works in Claude Code and Pi tabs too, for that session only.
- A workspace's ⋯ › Workspace › *Tools…* picks which MCP servers and skills its agents get; workers its agents start take the same (`laki new --mcp/--no-mcp/--no-skill`).
- *Suspend* and *Resume* project scripts run as a worktree's agents all go to sleep and as one wakes: `docker compose stop` and `start`, so sleeping workspaces stop their services.
- An agent's risky step in `laki browser` (pay, send or post, delete, change an account) waits for your Allow once, Always on this site or Deny, with a log in Settings › Security.
- After a crash or a dead battery, the agents you used in the last minutes come back at once in their chats, not asleep as if unused since an older save.
- A Laki window opened beside a daemon from another copy of Laki says which is which and to restart the daemon, instead of *couldn't tell who's calling*.
- The status bar's memory warning is off unless you turn it on (Settings › Layout › *Memory warning*); agents still check `laki load`.
- *Your words* (Settings › Voice): a vocabulary for dictation, with `term = heard as`, suggestions from your projects and prompts, and an optional Laki AI fix of the heard text.
- Specs and brainstorms: ask Laki AI to change the text itself, in a chat beside each one (*What's missing?*, *Tighten it*, *Break into steps*, *Add a diagram*, or your own words). The change shows in the editor at once, with *Undo*; agents tick a spec's steps as they finish them (`laki plan edit`), and the list shows *3/7 steps*.
- Six new diagrams in a spec's `/` menu: sequence, class, mind map, tree, roadmap board (Now, Next, Later) and priority matrix; a brainstorm's *What next?* draws the last two for you.
- Diagram editor: select an arrow to flip it, pick what's at each end (arrow, hollow arrow, diamond, one, many, nothing) and how it runs (stepped, straight, curved); drag its end onto another node and its middle where you want it. *Tidy* lays everything out again, ⌘Z undoes, ⌘D duplicates.
- A brainstorm's diagram files have *Edit* and a trash; Accent and fills show on every shape again.

## 0.72.0 · Dec 1, 2026

- Cut a Claude Code chat's biggest tool outputs from a copy of it: Info › *Where it went* › *Heavy tool outputs*, tick the ones the agent no longer needs, *Trim and fork*, and it goes on in a new tab with less context.
- When the Mac runs short on memory or is overloaded, the status bar says so and names the agents holding the most memory, each one click from sleep; agents can ask `laki load` before a heavy build or test run.
- Draw on a picture in the prompt box before sending: its pencil opens the screenshot editor (crop, arrows, text, boxes) and *Done* puts the marked-up one in its place.
- A card above an agent's prompt says when its workspace's branch changed since its last turn (*Branch changed: feature → main*), with *Switch back* and *Keep*.
- Each added Claude or Codex account gets two letters and a color of its own on its tabs (Settings › Agents & profiles to change them), so you see which account a tab spends.
- The Reader lists a web search's pages and a file search's files under the step that found them: a click opens the page, or the file at its first match.
- Diagrams zoom with ⌘-scroll or a pinch, pan with a drag, and their corner drags them taller; a double click fits them again.
- A Browsers page that plays sound shows a speaker on its row: a click mutes just that page.
- *Needs you sound* (Settings › Notifications): a sound of its own for an ask or a permission, so you can tell by ear whether to come now.
- `laki browser batch` runs a browser flow (fill, click, wait, read) in one call from a list of steps, stopping at the first that fails.
- Laki's MCP tools say which only read and which delete or overwrite, so agents' apps can run the read ones without asking.
- Push to talk: hold Right Option in any app to talk to an agent, let go to send (Settings › Voice › Talk key). [Try it](laki://settings/voice)
- The Reader's *Load earlier messages* shows a long chat past its newest 400, without the page jumping.
- Hold Fn to talk listens for the key instead of checking it 25 times a second: no CPU while you're not talking.
- The menu bar's Inbox ends with what agents cost today; a click opens Usage.
- View › Hide Sidebar says Show Sidebar while it's hidden.
- Linux: an update's download shows its progress, in percent and MB.
- Laki AI keeps what a long chat decided: once its earlier turns no longer fit, it writes a short summary of them (one call every few turns, in the call log with its cost) instead of their first words.
- Pi's own cost of each answer counts in Usage, so a model Laki has no price for is priced too.
- issue.labeled works for a project on an SSH host: its extensions hear GitHub's labels.
- Ask Laki AI to change a scheduled task (its times, prompt, agent, where it runs, time limit…) or a workflow's settings (budget, inputs' defaults, timeouts, model): a settings-only change keeps the workflow running, no new *Save* needed.
- An extension's button in the top bar is as high as the buttons beside it.
- Telegram's `/find <words>` searches what you and your agents said in every chat: each hit's workspace, date and words, *Show more* for the lines around it.
- On a phone the sidebar drawer follows your finger as you swipe it, and a flick opens or closes it.
- A diagram's corner has + − and *Fit*: zoom with a click or a tap, on a phone too.
- An account's badge is also on its row in the plan limits' popup, in *Restart on another account* and on the profiles that use it.
- A shared MCP server's *Logs* (Settings › MCP servers) show what it printed, secrets masked; a call it ends on says its last lines.
- *Copy diagnostics* right after `daemon.log` rotates still shows what came before.
- GitLab merge requests get their discussion threads (read, reply, resolve) and *Let the agent fix › failing CI*, with the failed jobs' logs.
- Say "Run <workflow>." to the talk key's pill to start a workflow by its name: it shows what it starts for 2 s, so you can stop it.
- Workflows run in an SSH host's workspaces too: their commands run on the host.

## 0.71.0 · Nov 29, 2026

- Search (⇧⌘P) looks in your chats, notes and memory too: *Files*, *Chats*, *Notes & Memory* or *All* in one list, and Enter opens the chat in the Reader, the note or the Memory.
- Pi tabs get the Reader: your words, its answers and its tools from its session file, as Claude Code's and Codex's.
- Notices and questions agents left you survive a restart or an update: one that was waiting for your answer comes back as a notice that says Laki restarted, its Open going to the tab.
- On an SSH host or a codespace, the Done check runs its scripts there and a turn's changes card has Undo, as on this Mac.
- Review's bar, once every file is viewed, has the workspace's next step beside *Review it*: Open PR, Push to PR or Merge.
- Scheduled tasks that *Start fresh* keep their last 3 tabs (its chip: 1 to 10, or all), closing older ones it opened, never one you typed in or answered.
- A shared MCP server can run sandboxed on macOS (*Sandbox it*): it can't read your keys, tokens or Laki's data.
- Stop in Laki AI ends the ask at once, in the middle of a tool too.
- Webhooks over Tailscale Funnel use port 8443, so remote access over Tailscale keeps working beside them.
- A key you type in (Laki AI's, the Telegram bot's) is wrapped before it reaches the Keychain, never stored there plain; remote access's link secret moved out of state.json into the Keychain.
- A terminal taken back after a restart whose output passed 2 MB starts clean (no garbled colors), and a full-screen agent draws itself again.
- Frosted: segmented controls and Settings' sections slide their pick, a working agent's row has a soft light on its edge, and the bar's cards, menu and voice window are glass; the talk pill and voice bar show a 5-bar level.
- macOS: the window's close button has a dot while its workspace has uncommitted changes, and the window tells macOS which folder it shows.

- On Linux, the release key is built in: from this version on, Laki updates itself from each signed release. 0.70.0 was made without it and can't: download this version once.

## 0.70.0 · Nov 28, 2026

- An Antigravity chat resumed after a restart no longer shows as waiting for you: its start's sign-in check counts as an ask only while its login menu is on screen.
- Telegram names a workspace you never named by its words (do-we-need-to is *do we need to*), in its pushes too, and `/screen` takes those words; a screen sent there drops its rule lines, so it wraps less on a phone.
- A quota source's token goes to its own address only: a redirect to another host is an error on its row (*the source moved to …*), and any other redirect Laki follows to another host drops credentials.
- Text a program copied in one terminal tab (vim, tmux, ssh) is shown before it's pasted into another with a line break in it: paste it without running it, as it is, or not.
- On Linux, Laki updates itself only from a release whose checksums carry Laki's own signature; a missing or wrong one stops the update and says why.
- Settings › Security › What's open: everything that can reach Laki from outside the window, the riskiest first, when each was last used, and one button that closes it. [Try it](laki://settings/security)
- A profile whose agent has no plan limits Laki reads says why: OpenCode and Pi run on many providers, a quota source covers them.
- Search in files (⇧⌘P) can search every workspace of the project at once: matches under each workspace, a file it changed marked, Enter opens it there.
- Usage, Workflows, Specs, Notes and an extension's page get the large title that shrinks into the head as you scroll, as Schedule, Board and Settings have.
- Usage counts your SSH hosts' Claude Code and Codex chats too, read once an hour through Laki's connection to each; *Hosts* filters by machine.
- Lists and tables that load (Usage, Workflows, Specs, the side panel's Changes, Settings' lists) show faint rows that shimmer until they're in, instead of a *Loading…* line.
- On Linux, Laki's head is the window's title bar, with its own minimize, maximize and close buttons; Settings › Appearance › Window brings the system's back. [Try it](laki://settings/appearance?spot=Use%20the%20system's%20title%20bar)
- The sidebar and the head's and status bar's capsules take a little of the open project's color, so you can tell projects apart at a glance; Settings › Appearance › Window turns it off. [Try it](laki://settings/appearance?spot=Tint%20with%20the%20project's%20color)
- The status bar shows `$PORT` as its globe alone (its popup says the port, whether it listens, and opens it), and all its text in one font and size; Needs you's ✕ and Snooze take no room until you point at the card.

## 0.69.0 · Nov 28, 2026

- Usage counts every agent chat on this Mac, Claude Code, Codex, Grok, OpenCode and Antigravity, the ones you ran outside Laki too, each answer once: In Laki, Outside Laki or All. [Try it](laki://settings/usage)
- Claude's plan limits come from Claude Code itself, the per-model weeks too, with no sign-in read by Laki; any other provider's from a quota source (Settings › Usage).
- Set your own price for a model Laki has none for; Claude's advisor calls, Codex's long prompts and Antigravity's cache count at their exact prices.
- A project's badge finds its sharpest logo, icon or favicon: an SVG first, then a PNG of 128 px or more, in public/ and the like, or one folder down (web/public/).
- The talk key can hold a conversation: it sends when you pause, reads the answer out (Laki AI's, or the agent's when it finishes) and listens again until you say stop. [Try it](laki://settings/voice)
- On Linux, the AppImage updates itself in place (checked against the release's checksums) and can go back one version; on Ubuntu 23.10 and later, Settings says when Chromium's sandbox is off and how one AppArmor profile turns it on.
- Pi is a known agent: its model and thinking level, its turns and answers from Laki's own extension (nothing written to ~/.pi), its cost and context, its chat resumed after sleep or a restart.

## 0.68.0 · Nov 28, 2026

- A worker that can't go on (its plan limit, a failed turn, its process gone, silent for 10 minutes) tells the agent that started it, once, with what to do next; `laki wait` says *stuck*.
- Search the text of a workspace's files: ⇧⌘P (or Tab in ⌘P), with match case, whole words and regex; Enter opens the file at the line.
- Reply to, resolve and unresolve a PR's review threads from the side panel's GitHub tab, or *Fixed in <commit>* in one click.
- Comment on a screenshot or a screen recording in Artifacts: mark a spot or a box (a video's at its time), and the notes go to the agent with the frames.
- An MCP server can run as one process for every agent (Settings › Agents & profiles › MCP servers).
- A profile can carry a system prompt of its own, on top of the project's memory, for each new tab (`laki preset set <name> --system "…"`).
- Scheduled tasks open in a panel at the right of the page, the list beside it, in parts: What, When, Where, Options, Name.
- The emoji picker has 400 more emojis (or paste your own), and a project's icon no longer shows twice in its settings.
- A project's badge picks up a `favicon.ico` too, and a plain folder's logo.
- Costs count a Claude chat's subagents and a Codex chat's spawned threads, 1-hour cache writes, long prompts and fast mode at their own prices, and an answer a forked chat copied only once.
- A model Laki has no price for says *no price for <model>* on the Usage page, in Today and in a spend cap's tip, instead of $0; the Usage page shows how much of each model's input came from the cache.
- Codex's plan limits come from Codex itself (its app server), with no sign-in read by Laki; an account's limits no longer go back to an idle tab's older numbers.
- OpenCode tabs show what they used, at OpenCode's own price, on the Usage page and in Today.
- Edit group picks from the group's agent's own models (its names shown, its id used), the efforts that model takes and that agent's permission modes; `laki new --group` starts them too.
- An agent whose shell alias already sets its permissions (`alias codex='codex --dangerously-bypass-approvals-and-sandbox'`) starts, instead of refusing Laki's mode beside it.

## 0.67.0 · Nov 27, 2026

- Frosted's menus, dialogs and toasts let the window's glass through more, by Glass › Strength (solid under Reduce transparency).
- On Linux, Settings › Updates says when a newer Laki is out and that you replace the AppImage with it.
- A huge SQLite table opens at once, its count shown as *10,000+ rows*, and a shell tab's screen brought back after a restart starts at a whole line, with no stray characters at its top.
- Laki starts without waiting on the Keychain one value at a time, and an `X-Laki-Key` webhook may send `X-Laki-Timestamp` and `X-Laki-Id` so a copy of a request runs nothing.
- The daemon's log is cut back past 10 MB every half hour while it runs, not every hour.
- A restore that fails midway puts your data back as it was, and a hung daemon no longer makes the terminals' host hold their output in memory without end.
- A closed agent tab's cost stays in its workspace's spend cap and cost warning.
- Settings say a little more on security: remote access's page comes through its tunnel too, an extension's gate holds Laki's Ship and Merge (not an agent's own git or gh), and the terminal that started Laki stays allowed.
- Safe mode: after the daemon stops three times in a row in its first minute, Laki starts no extensions, scheduled tasks, workflows or scans on its own; a banner turns them on, with or without what ran before the crash.
- Settings › Agents & profiles › What agents call: what agents asked of Laki this week through the laki command and its MCP server, with what was refused or failed and the last error.
- Two fingers across a workspace's row or a Needs you card: left snoozes it (further left archives), right marks it seen (Settings › Layout › Swipe on rows).
- Schedule, Board and Settings show their title large at the top, and small in the glass head as you scroll (a Design other than Classic).
- A copy inside vim, tmux or an ssh session reaches your Mac's clipboard: a terminal asks once (Settings › Terminal › Programs may copy to the clipboard).
- An agent that keeps failing the same command shows *looping ×n* on its row and in Needs you, with Nudge, Stop and Let it work (Settings › Notifications › An agent loops).
- Settings › Layout › Project badges turns the badges off: a project with no icon of its own shows a plain mark again.

## 0.66.0 · Nov 26, 2026

- Phone pushes wait while you're at the Mac: a finished turn shows here only, and an ask reaches the phone only if nobody answers it here in 90 s (Settings › Phone pushes).
- An HTML report from an agent has Comment: click parts of the page, write a note on each, and send them all to the agent with where each one is.
- Projects get a badge: their repo's logo, or two letters of their own on their color; a click changes it.
- New project… on Welcome and ⌘K: a folder with git and a first commit, its first workspace a click away.
- File paths in an agent's answers in the Reader open the file at that line; a whole HTML page in a code block has Preview.
- Files can show what git ignores (.env, build output), dimmed.
- An agent can ask for a whole sign-in on one card (email and password), each in a file of its own.
- Workers an agent starts begin in its permission mode, unless it picks another.
- Delete (⌫) with several workspaces picked deletes them, their artifacts too if you tick it.
- Today's spend names a workspace removed since, instead of "a removed workspace".
- The Laki AI window scrolls again, its box back at the bottom; a long branch name in the status bar has no gap before it.

## 0.65.0 · Nov 26, 2026

- Remote access at a stable address pins the page's code on your phone: a file the tunnel changed is refused, the page warns and your Mac offers to stop remote access.
- The rail's selection slides to the page you pick, as the Terminal | Reader switch does (Motion: None and Reduce motion keep it still).
- An update went wrong? Settings › Updates' Go back to <version> restarts Laki as the version you had before, kept and checked when the update downloaded.
- A shell tab shows its last screen after a Mac restart or a crash, dimmed above a line with when; never a Private workspace's.
- Every window has a real title, the workspace and project it shows (a floated tab's, the side panel's too), for Mission Control, the Window menu and screen-share pickers.
- Telegram: 📺 Screen and 📝 Diff open in the card's place with ⬅ Back to the workspace and 🔄 Again, so the menu never starts over.
- Hide secret-looking variables from agents also catches secrets by their value: a password in a URL or a key's shape under any name; Settings says why for each.
- Out loud can speak only on headphones (Settings › Voice): never out of the Mac's speakers or a display's.
- Voice knows your project's words: workspace, branch and file names go to the model as a hint and are put back in the text (“checkout flow” becomes checkout-flow); a click on an underlined one undoes it.
- Conflicts with the base say where: *2 files, 3 places* in the status bar, each file a click from the Review tab, and the agent's message names them.
- Back up every week (Settings › General › Backup): a backup into a folder you pick, the newest four kept; offered once after your first backup.
- The Update delay applies to agent CLIs too: a version younger than it waits (its age and the day it's offered shown), and Update installs the exact version shown.
- `laki client add --bind`: a trusted client's token works only from the program that first uses it; another program's call is refused, with Revoke or Allow this program in the window.
- Fewer tooltips in the sidebar: none on projects, groups, Show more and a workspace being made, where the row says it already.
- Secrets in the Keychain are stored encrypted with Laki's own key while its window is open, so a plain `security` call from an agent's tab can't read them.
- A file path the terminal wrapped over two or more rows opens from any of them, not only the row with its extension.
- One MCP server list for every project's agents (Settings › Agents & profiles), with Import from Claude Code, Codex, Antigravity and OpenCode's own configs; OpenCode gets them too, and a Claude Code profile can take only Laki's.
- A SQLite database in Files opens as its tables: each table's rows (sort, filter), its schema, and a read-only SQL query with Copy as CSV.
- Agents suggest a task they noticed (a flaky test, a bug next door) instead of starting it: a card under their tab to Start, Edit first or Dismiss (`laki suggest`).
- The Preview keeps a size per workspace, says it with the scale (*390 × 844 · 80%*) and in the screenshots it sends, and has a Desktop size; agents set theirs with `laki browser viewport phone`.
- A long paste (a log, a stack trace) becomes a file chip in the prompt box, *pasted-text.txt · 312 lines*: the agent gets the file, a click reads or edits it, ⇧⌘V pastes as text.
- The sidebar's Recent view: a button at its head lists every workspace by when it last worked (Running, Today, Yesterday, Last 7 days…), across projects.
- Show › Workers off: workspaces an orchestrating agent started stay out of the sidebar, counted on their lead's row and reached through its workers dock.
- Warn when a workspace gets expensive: past your yellow and red amounts ($5 and $20 to start) its cost turns yellow, then red, and Laki tells you once at each (Settings › Notifications; a project can set its own).
- `laki send` to a working agent queues it for after its turn by default; `--steer` puts it into the running turn, `--interrupt` stops the turn first, and the reply says which happened.

## 0.64.0 · Nov 25, 2026

- Comment on any code in Files, not only the diff: a line's number or a selection, into your review or straight to the agent.
- Mark a workspace Waiting on… (a deploy, a reply): a quiet ring on its row, its own Board column, out of Needs you until its agent asks or starts again; agents can say it too (`laki wait-on`).
- Needs you: ✕ takes a row out till it asks something new, its clock snoozes it (an hour, this evening, tomorrow, next week), and finishes nobody opened for a day fold under Probably done, counted nowhere.
- Laki AI from Telegram gets its own backend (Settings › AI › From Telegram), so it can answer and start work there while the Mac's runs claude or codex; full access as on the Mac takes a typed confirm.
- Paste or drop a screenshot or a file into a review comment: the agent gets it with your words.
- Save a Walk through as Markdown or HTML, or copy it as Markdown for a PR description.
- Copy a table from an answer as Markdown, CSV or HTML: its button shows on hover.
- Hide tests in Changes and Review: read the product code first; the choice is kept per project.
- Mute a whole project from its ⋯ menu: none of its workspaces notifies you, new ones included.
- The talk key can answer the ask card on your screen: say its number, its words, yes, or no and why (Settings › Voice › Answer cards).
- Laki can say out loud when an agent asks or finishes: Settings › Voice › Out loud.
- GitHub Copilot's CLI as a ready-made profile (over ACP): Settings › Agents & profiles › Add a profile for…, or found on its own when it's installed.
- The Proof card compares the Preview's before and after with a slider, side by side or overlaid, and says how much of the picture changed.
- The side panel in its own window has your extensions' tabs, and the Preview's pick and screenshot there go to the agent you're looking at.
- *What will this do?* explains Codex's, Antigravity's and Grok's command asks and bigger file changes too.
- Frosted: the terminal sits in a rounded well that fades under the tab bar, the rail and sidebar catch the pointer's light, and the selected rail icon is drawn a little bolder.
- Messages waiting for Laki AI's answer are kept through a restart and go once Laki is back.
- A secret under a plain name (a `DATABASE_URL` with a password, a token) is kept in the Keychain too, and values a locked Keychain held back at start are read as you come back to Laki.
- The talk pill is glass on a Mac, as the quick bar and New workspace windows are (solid with Reduce transparency).
- Glass with the Window slider at 0 keeps the blur on menus, ⌘K, capsules and page heads: only a see-through main area turns it off.
- A spend cap for a workspace: past it Laki stops its agents and asks whether to add more, stay stopped or remove it.
- Scheduled tasks can start on a `/laki` comment on an issue or PR (`/laki fix`), by you or the logins you list, and reply with the agent's answer.
- Antigravity, Grok and OpenCode get your project's memory at start too, as Claude Code and Codex do; What it sees says how each one gets it.
- Labs: HDR glow lights the edge glow and the newest Needs you card brighter than white on an HDR display, with a probe in Appearance to see whether yours can.
- On a phone, the bottom bar is a floating glass capsule that folds to its icons as you scroll down and comes back as you scroll up.
- Dragging a sidebar row, a tab or a Board card lifts it, tilted with a shadow, a gap left where it was.
- Opening a Needs you card flies it into its tab, where the ask is.
- Terminals scroll smoothly as you scroll them, new output still following at once (Settings › Terminal › Smooth scrolling).
- Counts roll digit by digit as they change (Needs you, the rail, the Review tab's +/−), and keep their width while they do.
- Glass has a Strength, as macOS 26: Clear, Regular or Tinted, each with a sample (Settings › Layout › Glass). [Try it](laki://settings/layout?spot=Strength)
- Glass reads over any wallpaper: the sidebar, the rail and the tab bar stay strong enough, and the hints a step lighter than the text, so a dark theme over a bright desktop (or a light one over a dark desktop) no longer fades out.
- The Review tab's head on the Default and Frosted designs: two capsules (which changes; the actions), as the window's top bar, the diff fading under it.
- A file's head in the Review tab is quieter: pin, blame and its open buttons show as you point at it or reach it by keyboard (always for a pinned file and the one you're on); a touch screen gets one ⋯ instead.
- A Review tab comment sent to an agent stays, with what its next turn did: *changed here* (What changed lights it) or *not changed* (Remind the agent sends those again); Accept puts it under Done.

## 0.63.0 · Nov 24, 2026

- Telegram at Control: `/stop` and a workspace's ⏹ Stop end a turn, and 🔀 Merge on a green PR asks once more before it merges; Laki AI's questions come with a button per answer.
- Telegram › What it sends › Only when I ask: nothing comes on its own; `/status`, `/screen` and the menu show what's going on, and the workspace you talk to there still sends its asks and when its turn ends.
- The workers dock says what its workers spent, and has Allow N safe (their plain permission asks), Archive N done (the finished ones with nothing uncommitted) and Stop all, each asking first.
- A scheduled task can run when one of your webhooks gets a signed POST (Or on an event › When a webhook comes), its body given to the agent as data, fenced.
- The menu bar's Inbox shows an edit's diff, a *don't ask again* choice's rule (in the warning color when broad) and a command's *?*, as the cards on screen do.
- The notch island can sit on the main screen or the screen your pointer is on (Settings › Extras › Floating bubbles › Screen), not only the built-in one.
- The Reader's message box has a mic, on your phone's page too: an Answer only device may dictate now.
- Allow all, Deny all and the hotkeys never pick Antigravity's choices that hold for the whole conversation or persist ("always grant", "always deny … (Persist to …)", Auto mode), and OpenCode's skills go under `$XDG_CONFIG_HOME` when you set it.
- A Markdown file's hover card in a terminal is twice as wide, its text at the size you read elsewhere.
- The bars' capsules light softly around the pointer, with their rim lit near it; ⌘K, Find a file and Search chats get the lit rim too, and ⌘K bends what's under its edges like a menu (Refraction).
- Ship and Update refuse a worktree whose git folder holds a rebase step that runs a command or a submodule setting that names a program (what an agent's sandbox could leave there), and say which file to look at.
- `laki restore` refuses a backup with a link, a hard link or a special file in it before it unpacks anything, and a webhook delivery sent again is still refused after Laki restarts.
- Extensions' secret settings (tokens, API keys) are kept in the macOS Keychain too, moved out of their file as Laki starts; a secret with a line break stays in its own file.
- Recording mode keeps a private workspace's activity (its turns, asks and terminal output) off agents' and your phone's connections too, not only its rows.
- A message sent to Laki AI from your phone (remote access) while it was answering you now runs with your phone's limits, not with the rights of the ask it waited behind.
- Laki's window and the phone page start lighter: each look's styles load when it's picked, so the first load's CSS went from 596 KB to 358 KB.
- Needs you groups the same ask from several agents: one card with *×n*, each workspace's name, and each choice *for all n*; *Separately* splits it again. A risky command, a question, a plan or a secret always stays on its own card.
- ✨ Improve my prompt on the New workspace page knows the project's files: it names real paths from the repo (an outline of its folders and key files) instead of guessing one.
- Ship can add a reading order to the PR: *Add reading order* puts the Review tab's Walk through at the description's end (*How to read this*: each step, why, and its files, the risky ones marked), so reviewers on GitHub read it in the same order. `laki ship --walk` does it too.
- A kept secret's card says when it was last given and to which workspace, and *First time this workspace asks for it* when that workspace never got it; Settings › General › Kept secrets shows how many times each was given and to whom last.
- With *Confirm risky actions with Touch ID* on, pairing a Telegram chat and letting Telegram start workspaces (*Control*) ask for Touch ID first, as pairing a remote access device does.
- Secret values you give Laki stay in the macOS Keychain: a variable named like a token, key or secret in Settings' env, a profile's or a project's, and the phone push's URL, out of Laki's state file and its backups, which keep only their names. Your tabs and scripts get them as before.
- A terminal resized just as it starts keeps its new size: a shell still starting could put its first size back (bash's line editor reads and writes the size as it sets up), so its lines wrapped at the old width until the next resize.

## 0.61.0 · Nov 24, 2026

- Telegram works with buttons: /menu lists your projects, then a project's workspaces, then a workspace's card (its agents, what its agent said last, Screen, Diff, ⬆ ⬇ to the next one). *Talk here* sends whatever you type, or say in a voice note, to that agent with no reply needed; at Control, *New task* starts a workspace from your next message, a screenshot or a file with it. 🤖 *Laki AI* (or /ai) talks to Laki AI from the chat: it looks at your workspaces, messages their agents and starts new ones, nothing the chat itself may not do. Agents' Markdown comes through as bold, code and links.
- *Move to group › New group…* names a group and moves the workspace (or the picked ones) into it, in one step; a project with no groups yet has it too.
- Big PRs open fast: the Review tab and a commit's diff draw only the files near what you see, so a 20,000-line change opens in under a second and scrolls smoothly; the change map still shows every file, and find and a click on a comment draw the files they need.
- ✨ Improve my prompt, in the Reader's box and the New workspace page: Laki AI rewrites your rough draft into a clear, specific prompt with what the chat already knows, then leaves it in the box for you; Restore or ⌘Z brings yours back.
- Laki AI without an OpenRouter key: its notice has *claude -p* and *codex exec*, a click each, to run it on your plan instead.
- A row, a page or a card that comes in while Laki isn't the front app now shows: the sidebar after a filter, or the New workspace page, could stay blank yet take clicks and typing. Only the endless animations (spinners, a look's effects) wait while you're away.
- A contributor's PR from a fork whose CI GitHub holds for approval shows *CI waits for approval* with **Approve and run** in Info, instead of counting those checks as failed.
- Laki warns before the disk fills up: when a disk holding your worktrees drops under 5 GB free, a notice says so once, and *Make room…* opens Settings › Resources › Disk. The threshold is there too. [Try it](laki://settings/resources?spot=Disk)
- Prompt templates can live in the repo: each Markdown file in `.laki/prompts/` is one for everyone on the project, reviewed in PRs and trusted with its `.laki.json`; one of yours with the same name overrides it.
- The side panel can move to a window of its own (its head's window button, or ⌘K): the diff on the big screen, the agents on the laptop. It follows Laki's workspace and comes back when you close it.
- An agent that starts workers (`/laki:orchestrate`, `laki new`) shows a workers dock under its tab: how many work, wait on you or failed at a glance, their questions answered in place, each one a click away.
- A project with many workspaces shows its first 10, plus any working, waiting on you or open, and *Show N more* for the rest (Sidebar rows › Fold long projects).
- A secret an agent asks for (`laki secret`) can be kept for the project or all projects: next time its card says *Saved for this project* and one click hands it over. Settings › General › Kept secrets lists them, with Remove.
- An MCP server that needs a sign-in shows a band on its agent's tab with *Sign in* (Codex's `codex mcp login`, then the tab reconnects it; Claude Code's `/mcp`), instead of the agent quietly going without its tools.
- The window's buttons no longer sit on a line: the one between the rail and the sidebar (or Terminals' and Browsers' strip) starts under the title bar, and on Frosted a rail alone beside a page (Board, Schedule) starts under the title row, level with the page's first row (the Board's columns, the Calendar's bar, Schedule, My Desk…). Frosted on glass: the terminals and the side panel get rounded corners, the sidebar shown or hidden.
- The plan limits' popup lines up every section on one set of columns, with the OpenRouter credits as a used share and dollars left, and no dot on the ring.
- A new install opens on the Welcome page alone: the rail and the sidebar show up once there's a project, the status bar once there's a workspace. Get started sits at the sidebar's very bottom then, with no empty row under it. Its checks line up, and run again as you come back to Laki's window (no more Check again).
- A new install starts on Laki's own look: the Frosted design in Laki's orange (macOS's accent color is in Settings › Appearance). On Frosted, a page's title (Scheduled tasks, Settings) no longer sits on a dark band of its own.

## 0.60.0 · Nov 23, 2026

- Telegram has its own section: make a bot in @BotFather, paste its token, scan a one-time QR, and Laki's pushes reach your phone, with a tap on a button answering the agent and a reply to a push (a photo or a file too) going to it; /status, /screen, /diff and /quiet from the chat. Only your account in its private chat counts; the token stays in the Keychain. [Try it](laki://settings/telegram)
- Do not disturb also holds a long turn's and a workflow's phone pushes (an important workspace's asks still come), and remote access at Answer refuses a message or a new workspace's prompt with a line that starts with `!` anywhere in it, not only the first.

## 0.59.0 · Nov 22, 2026

- The window, and a phone over remote access, get only what changed with each update from Laki's background service: a tab's status is under 1 KB, where the whole state was about 40 KB with 60 workspaces.
- Settings › *Notifications*, after General: Quiet, macOS notifications and a table of what tells you where (macOS, a card on screen, the phone, the sound) for each event, where General held them before; old links still land there. [Try it](laki://settings/notifications)
- A report opened in Laki's viewer can't send what it knows to a host of its choosing: it loads scripts from cdnjs, jsDelivr and unpkg (Chart.js works as before) and pictures from its own folder, and a bar names any other host it wanted, with *Allow for this report*, *Always allow* and *Keep blocked*.
- An extension's URL source can't be redirected to this Mac or your network: a host other than `localhost` (your own service, read as before) must be https on the internet, and so must every redirect it gives.
- The Review tab and the Ship sheet mark a file to read with care (a migration, auth, a lockfile, deletes) after its name, from the diff alone, Laki AI on or off; *Read with care (n)* over the Review tab's files shows only those.
- Ship's top line: *Update from main* when the branch is behind (merged in, or its agent asked to when it conflicts), the sheet staying open; *N overlaps* opens Check overlaps over it.
- `laki backup` (Settings › General › Backup) carries the Review tab's unsent comments too, and says that kept turns (Undo and rewind history) stay on this Mac.
- The Review tab's *Walk through*: Laki AI puts a workspace's changes in 3 to 7 steps to read in order, each saying why it comes there and marking what to read with care; click a step to see only its changes, tick it to mark its files viewed.
- *Walk through* reads past a change too big for it (a new `package-lock.json`, a generated file): the code and tests after it are still put in steps, and *Everything else* says how many changes Laki AI did not read.
- Electron 45.4.1: Chromium 156.0.8078.100 with its security fixes (and V8's, ANGLE's, PDFium's and FFmpeg's), for the window and every page Laki shows.
- A dropped connection to the terminals' own process no longer ends your tabs: Laki reconnects within 3 seconds and each tab goes on where it was, with what it printed meanwhile and what you typed.
- Frosted's panels have macOS 26's continuous corners, glass or not (18px inside the window's), and more cards and controls take them: the side panel, profiles, accounts, themes, segmented buttons, Run, the rail's icons.
- Settings › Appearance › *Diff style*: *Quiet* keeps the code's own color on a light tint with a bar at the line's edge, instead of coloring the whole line (*Filled*, the default).
- Plan limits: an agent's own numbers older than 20 minutes are dimmed and say how old they are and what they miss (use since, outside Laki too), with *Ask api.anthropic.com* (or chatgpt.com) beside them to read the current ones; model names in the popup show whole.
- New workspace's agent picker shows what's left of each profile's plan after its name (*62% of week*), in the warning color with its reset at 10% or under.
- The wrapper sandbox's *Listed hosts* network refuses a listed name that points at this Mac, your network or a cloud's metadata address, and connects to the address it checked, so a name can't be switched after the check.
- With *Confirm risky actions with Touch ID* on, Laki also asks before a new workspace, tab, race or scheduled task starts an agent that never asks (Bypass permissions, or Codex with approvals off).
- The wrapper sandbox keeps an agent out of git's settings: in a worktree it writes only the files git commit writes in its git folder, and the worktree's `.git` is read-only to it (one it rewrote could make Laki's own git run a program of its choosing).
- On macOS 27, Laki's window opened again onto a daemon that was still running (after Quit, or an update) is recognized as the app again: its terminals attach instead of saying *couldn't tell who's calling*.
- Plan limits for Grok and Antigravity: Antigravity's 5-hour and weekly windows per model group from agy's own /usage (on by default, no turn, no quota), Grok's week from grok.com with its own sign-in (Settings › Layout › Ask grok.com, off by default); a workspace can start when their limit resets.
- Grok, Antigravity and OpenCode tabs go to sleep when idle, as Claude Code's and Codex's do, and resume their chat on a look or a message; scheduled tasks and workflow blocks on them are tested end to end.
- The Usage page and Today count Grok's and Antigravity's tabs too: tokens by day and model (Grok's with its own price), with their own filters; a Grok or Antigravity tab that hits its plan's limit shows when it resets, as Claude's and Codex's do.
- What it sees lists every agent's skills with their size and rough tokens, marking the large ones and ones only one agent has; `laki skills audit` prints the same.
- Laki AI on an Anthropic model reads a long chat back from its cache each round (cheaper and quicker), and in a chat too long to send whole it still sees the first words of what was left out.
- The island on a MacBook with a notch: its card grows out of the pill as one black shape instead of floating under it.
- The status bar is quieter: its groups' edges and fills soften at rest and come up on a hover, its numbers line up, and capsules have one crisp top edge instead of two.
- The Reader: a run of tool calls is one pill that says what it did (*Read 2 files · Edit auth.ts*) and shimmers while it runs; a code block has a head with its language, lines and Copy; new turns fade in, and long answers keep a readable line length.
- An open dialog sinks the window behind it a little, as macOS 26's sheets do, and the side panel and sidebar come in on a soft spring.
- A new install on a Mac takes macOS's accent color (Settings › Appearance › Accent color › System); where it wouldn't show against the theme (yellow on a light one), the theme's own stays.
- Ship's main button follows the PR: *Push to PR* when one is open, *Merge* once it's green with nothing left to send, *Merge when green* while checks run; ⌘↵ does the same.
- A repo's workflow that changed since you allowed it shows what changed before you allow it again: a line diff with changed commands and agent prompts marked and counted.
- Safety fix: a project's MCP server secrets no longer show in Codex's command line (`ps`): they go in its environment instead.
- The quick bar and the new-workspace window are see-through glass on a Mac (solid with Reduce transparency), and a double click on the tab bar's empty room zooms or minimizes the window as macOS's setting says. The window's glass dims when it's in the background, as macOS's own windows do.
- Switching the theme, its look or light and dark (yours or the system's) cross-fades instead of flashing the whole window (not with Motion › None or Reduce motion).
- A workspace named in Cyrillic (or from a Cyrillic prompt) shows its name as you wrote it in the sidebar, and its branch and folder get it in Latin letters (`laki/perevirka-lohina`) instead of `ws-k3x9`.
- The Review tab: *Unviewed n / m* over the files shows only the ones you haven't viewed (the filter works among them), and ] and [ jump to the next and last change, across files.
- *What will this do?* on a command over 2,000 characters says *Not the whole command was read* (in red) and never that it can be undone, and the same command in another workspace is read again.
- Antigravity replaces Gemini CLI, which Google deprecated: the Gemini agent now runs `agy` (install: `curl -fsSL https://antigravity.google/cli/install.sh | bash`), with its models, effort and permission modes, its status from what it tells the terminal, and its chat resumed. Your Gemini profiles and tabs carry over. Gemini CLI's plan-limit meter is gone.
- Specs & Brainstorms: the list's header says one thing for every kind, so the page no longer jumps as you switch between All, Specs and Brainstorms.
- A tab's tooltip is a card now: its name in its color, one row per fact (model, context, what it used, queued, progress…) and the hints under a line, instead of one long line. The Usage page's chart and a workflow's runs show theirs the same way.
- Duplicate a scheduled task: the copy button on its row or *Duplicate* in its form makes one with the same settings, off until you turn it on (`laki schedule copy`). A reminder's copy button opens a new one filled in.
- ⌘F starts with the text you selected, in a terminal, a diff or the Reader.
- A terminal shows its last 4 dropped or pasted pictures as chips at its top right: the picture on hover, *Open*, *Copy path*, *Reveal in Finder* (Settings › Terminal › *Recent pictures on a terminal*). A pasted screenshot is saved and its path typed in.
- The plan limits' popup shows Laki AI's OpenRouter credits left and the key's spend today, this week and this month; under $1 or 10% left, an amber dot on the ring. `laki limits` too.
- Excel workbooks (`.xlsx`) open as tables in the side panel's Files, a tab per sheet. One too big to show says so on its file card.
- The dot on the rail's Settings when a newer agent CLI is out is off now: Settings › Agents & profiles › Versions › *A dot on Settings when an agent update is out* turns it on (its tooltip says so either way). [Try it](laki://settings/presets?spot=A%20dot%20on%20Settings%20when%20an%20agent%20update%20is%20out)
- Extensions can run in the background: *Show in › Nowhere* (`"place": "none"`) shows one nowhere, and what it prints can be a notification (`notify`) or a card on your screen over every app (`alert`), beside toasts and dialogs. `laki widget new --kind background` starts one.
- Settings › Extensions › UI kit › *What it can do*: everything an extension can do (show where you work, run in the background, notify, dialogs, a card on your screen, control Laki, answer events, tools for agents, gates), each with what to write and *Try it*. [Try it](laki://uikit/can)
- Usage (⌘K): each day's bar is stacked by agent, Laki AI among them, and *Where it went* shows what used the tokens: each workspace and Laki AI's chats, extensions, workflows, memory compaction and Done check reviews. Its table's figures line up again.
- The PR's switches moved from the status bar's *Auto n/3* into the PR's ⋯ beside it (and the workspace's ⋯ › *PR #n*): fix failing CI, address new review comments, fix merge conflicts and merge when green, each with a switch that shows on or off, and how many are on over them; the ⋯ is brighter while one is.
- The keyboard's focus ring settles onto its control as macOS's does (not with Motion › None or Reduce motion).
- Tooltips warm up as macOS's do: moving from one to the next shows it at once, and the keyboard's focus shows a control's tooltip too.
- The Review tab says what to review next: once every file is viewed, a bar names the next workspace (a PR with green checks first, then the oldest change) and ⌘⏎ opens it; ⌘K has *Review next* too.
- The Review tab's files show as a tree by folder (List | Tree over them): each folder says how many of its files are viewed and has a Viewed box for all of them; the diffs follow the tree's order.
- Settings › Security › *Terminals*: the terminals you allowed to run laki as you, with what started each and its last call; *Revoke* makes it ask again. One with no call for 12 hours asks again too. [Try it](laki://settings/security?spot=Terminals)
- *What will this do?*: the ? beside a command an agent asks to run (or E on its card) has Laki AI say in a sentence what it does, and whether it can't be undone or reaches outside the workspace. Only on your click; it answers nothing.
- Safety fix: a project's notes and memory kept in its repo (`.laki/`) are read only when the file is still a plain one as it's opened, and at 1 MB at most, so a file swapped for a link to one elsewhere (your SSH key) is never read and handed to agents.
- Laki's background service no longer runs a core at full speed when the pipe its log goes to closes (`laki serve` piped into a command that ended): those log lines are dropped.

## 0.58.0 · Nov 20, 2026

- Extensions can sit in the sidebar foot's ⋯ menu, with Video, Meme and Timer (place `more`, or *Show in › ⋯ menu*): an item that runs an action, opens its full view or a link.
- A tab's context line runs along its straight bottom edge as a faint track, filled as far as the chat's context is: no stray mark under a round tab.
- Pick the shell your terminals start: Settings › Terminal › *Shell* (your login shell, fish, bash, nushell or another path, checked). Agents and project scripts keep your login shell. [Try it](laki://settings/terminal?spot=Shell)
- Terminals kept alive across a restart stay kept when the new daemon starts quickly (a restart from Settings or an update no longer starts fresh shells).
- *Ask me first* on New workspace (⌥⏎): Laki AI asks up to three questions your task leaves open, with choices; your picks go with the prompt. Never automatic.
- A working agent's bubble fills a ring as its turn goes, against how long its turns usually take in the project; it turns the waiting color once it runs long, and its card says *about 2 min left* or *running long*.
- Spoken answers: ask Laki AI with the talk key and the pill reads out the first two sentences of its answer (Settings › Voice › *Speak Laki AI's answers*, with *Try*; Esc stops it; never in Quiet or Recording mode). [Try it](laki://settings/voice?spot=Speak)
- MCP servers per project: Settings › the project › *MCP servers* gives this project's Claude Code and Codex tabs your tools (a command or a URL, its env, on for the profiles you pick), by flags as they start, never written into their config.
- More lists fade under their head as you scroll: the side panel's Files and Commits, Notes' list, a workflow's runs; ⌘K and long menus fade at the bottom while more is below.
- Badges' words and counts sit in their middle, not low: a group's name, the rail's count, a row's PR pill and plan chip (trimmed to their capitals, same size).
- Rows glide to their new place: a workspace moving in its project, a card in Needs you; a menu grows from what you clicked, its items and ⌘K's come in one after another, and a switch's knob stretches as you press it (none with Motion: None or Reduce motion).
- Refraction: a menu bends what's under its edges, as thick glass does (Settings › Layout, on unless you turn it off; where menus blur: not with Glass, a flat look, Reduce transparency or Motion: None). [Try it](laki://settings/layout?spot=Refraction)
- Frosted's sidebar floats: the rail and the list are one glass panel over the window's background, which now runs edge to edge behind them; your terminals keep their size. Off with Reduce transparency.
- Needs you's cards are lighter: no outlines, the choices filled and the first tinted with your accent, the newest card ringed in its color (Default and Frosted designs; outlines stay with Reduce transparency or more contrast).
- *No, and say why*: ⌥-click or long-press an ask's No (or press N on its card) in Needs you, the Reader or the bar under a tab, type why or what to do instead, ⏎: the agent gets the no and your words.
- Terminals that outlive Laki's restarts and updates, for installs from before too: one notice asks *Keep terminals alive when Laki restarts?* (*Turn on* or *Not now*).
- Start Laki at login: Settings › General › *Startup* starts it in the menu bar with no window, so scheduled tasks and reminders run after a restart; your first scheduled task asks once. [Try it](laki://settings/general?spot=Startup)
- The Dock icon's menu: *New Task…*, the agents waiting (a click opens that tab) and *Quiet for an Hour*; its recent items are your projects, and opening one goes to its workspace.
- The wrapper sandbox (macOS) has a *Network* too: *Listed hosts* lets a Gemini, Grok or OpenCode profile reach only the project's registries, GitHub, its model and what you allowed, through Laki; another host gets a card with *Allow this domain in this project*.
- Agents can change only how Laki looks (theme, fonts, glass, the sidebar's and rail's layout); every other setting, Global memory and where worktrees go among them, is yours alone.
- An extension's picture from the web is fetched only when its site's address is on the internet: a name that points at this Mac or your network is refused.
- Laki started from a git hook, `npm run` or a test no longer keeps that start's `GIT_DIR`, color and npm variables for days: its own git and every new tab go without them, and `laki doctor` names what it left out.

## 0.57.0 · Nov 19, 2026

- Back up and restore: Settings › General › *Backup* (or `laki backup` and `laki restore <file.tgz>`) puts your projects, settings, notes, specs, workflows, extensions and Laki AI chats in one file, without keys, sign-ins or logs, and brings them back on another Mac; a restore says what changes first and keeps what was there. [Try it](laki://settings/general?spot=Backup)
- Workflows can wait: a *Wait* block for a time (*For* 2h, *Until* 18:00, or your *Hours*: until work starts or ends) holds no agent or budget meanwhile, shows hatched in the run's timeline with its end, and its row has *Continue now* and *Cancel*; a wait of more than a day shows in the Calendar.
- Share a workflow: its ⋯ › *Share…* saves or copies a clean file (your projects, profiles, paths and secrets become inputs), and *New workflow* › *Import…* reads one, says what it does and asks for its inputs; it comes in off.
- Always ask for: list paths in Settings › the project (migrations, `.github/**`, lockfiles…) and an edit of one, or a command that names one, is always asked, whatever your auto-answer rules say; its card says why. And after you allow the same kind of ask 5 times in a row, Laki offers to make it a rule.
- Fixed: hovering a finished row in Needs you drew *Changes* and *Seen* over the workspace's name; the name now gives way (cut with …) and the buttons sit beside it.
- Fixed: making several workspaces at once in one repo could fail with git's "failed to read …/commondir"; Laki now adds their worktrees one at a time.
- Fixed: recording into Laki AI's box (and Specs', an extension's and the Board's) showed two send buttons; now *Stop and send* takes the send button's place.
- A scheduled task can run after another one ends: *Or after another task ends…* (or *after Nightly deps* as its time), when it ended done or however it ended, in a new workspace or on in that run's own; it shows under that task and on its days in the Calendar. [Try it](laki://schedules)
- Fixed on a phone: Needs you's counts (*3 to answer · 2 finished*) get a line of their own under its name instead of being cut beside Allow all, and the sidebar button sits at the left edge instead of 76px in.
- A goal for Gemini, OpenCode, Grok and other agents with no `/goal`: the tab's menu › *Set goal › Until test passes…*; Laki runs the script after each turn and sends back what fails, until it passes, 12 turns go by or the same failure comes back 3 times.
- A status mark moves once as it changes: a finished one ticks in, and with Motion: high one that needs you nods and one that failed shakes; never with Motion off or Reduce motion.
- Needs you's finished rows never show a stub of the agent's last words (*Bu…*): where fewer than a dozen characters fit, the words don't show, and the name and time keep their room.
- Laki tidies each project's git once a week while its agents rest (`git worktree prune`, `git maintenance run --auto`; never a branch, tag, stash or kept turn): Settings › Resources › Disk shows each `.git`'s size, loose objects and last tidy, with *Tidy now*; `laki doctor` names one with over 20,000 loose objects.

## 0.56.0 · Nov 19, 2026

- Goals: give Claude Code or Codex a `/goal` and the tab shows it with *Pause*, *Resume* and *Clear*; it stays running until the goal stops, with one notification then: *Goal reached*.
- Signed out mid-turn? The tab says so in a band with *Sign in*, which runs Claude Code's or Codex's own login for that tab's account; once you're in (there or anywhere), your message goes by itself.
- Empty pages come alive: a workspace with no tabs, Welcome, *No workspace selected* and New workspace show stars that stir as you move the pointer; Settings › Appearance › *Empty page background* picks Stardust, Dots, a Net, a Grid or Fireflies instead, each live in its tile, or none. [Try it](laki://settings/appearance?spot=Empty%20page%20background)
- Laki AI's chat button starts minimized: *AI* at the status bar's end, out of your terminal's corner. Its right click floats it at the bottom right again, and its – puts it back.
- Cursor is a ready-made agent: *Add a profile for…* › *Cursor* (there already when `cursor-agent` is installed). Its models and effort are in the new-workspace menus, its chats come back after a restart, and *Sign in* runs its login.
- Deleting a workspace keeps the screenshots and reports its agents made: Settings › Resources › *Artifacts of deleted workspaces* opens them, starts a new workspace with one, or deletes them. Tick *Also delete its artifacts* in the Delete dialog to drop them with it. [Try it](laki://settings/resources)
- Settings › Versions shows each agent CLI's version and the newest; *Update* (or *Update all*) runs the update in a terminal tab, and Settings gets a dot when one is out of date.
- Fixed: a page or dialog opened from a menu (*New workspace* from a project's or group's +, a row's *Rename…*) could leave the window or a sidebar row black until a reload: its opening animation failed.
- Security: a remote call can't be replayed by spelling its salt another way; the macOS wrapper sandbox hides Laki's whole data folder (trusted clients' tokens too); a repo's `.laki/memory.md` or `notes.md` as a link is never read or written through.
- Drag a file from the side panel, the Review tab, Artifacts or a turn's files straight to Finder or any app. Agents' browser does more: hover, keys, scroll, select, check, drag, back and forward, and tabs.
- The skills a chat loaded: the status bar's context meter lists them, the Reader marks each; a click opens its SKILL.md.
- A project can keep its notes and memory in the repo (`.laki/notes.md`, `.laki/memory.md`), shared with your team through git: the project page's *Keep notes and memory in the repo*.
- Uninstall Laki: Settings › General › Developer (or `laki uninstall`) removes the laki command, its agent skills and the daemon, and your data if you tick it, then moves the app to the Trash.
- Toasts stack as macOS's notifications do, the newest (or an error, or an Undo) in front; point at them to see them all and *Close all*. Moving toward a submenu across other items no longer closes it.
- Density: Settings › Appearance › *Density* makes the space and controls Compact or Roomy.
- Scrollbars follow macOS's habit: they show only while you scroll, point at or work in a list, unless macOS is set to always show them. Want the arrow over buttons, tabs and rows, as macOS's own apps? Settings › Appearance › *Pointing hand over buttons* off.
- The picked segment (Terminal | Reader, the side panel's tabs) slides to the next; segmented choices (All | Specs | Brainstorms, Branch | Uncommitted) show their pick as a solid fill. The terminal, the Done check and the tab bar start on one left edge; Frosted's status bar draws its two groups without a second outline, its context meter with a track; Laki's own grey lines in a terminal no longer sit on a dark patch.
- Needs you shows a finished turn as one line (Changes and Seen on hover; a click opens its card), so asks stand out; Settings › Layout › Sidebar › *Finished turns as rows* turns it off. Project names stick to the sidebar's top as you scroll their workspaces.
- Long names are cut at their dashes and dots (`fix…total`) and keep at least 10 characters in a row: the next-step chip shows just its icon when it needs the room.
- The tab bar's buttons sit in groups, fold into ⋯ when the bar is narrow, and can be picked and ordered: right click the bar › *Customize toolbar…* (or View › Customize Toolbar…). Tabs that don't fit go behind a *+n* button that shows the most urgent of them. [Try it](laki://toolbar)
- ⌘K shows a preview beside the list in a wide window: a workspace's agents, plan, PR, diff and next step, or what an action does and its key. ⇥ goes to its buttons (Open, Changes, Ship).
- Paste a token or key into a prompt box and a line under it says so, masked: *Pass as a secret* puts it in a file only you and the agent read and its path in the prompt. Checked in the window; ⏎ twice sends it as it is.
- A *don't ask again* choice shows the whole rule it grants on a line of its own (`npm init *`), in Needs you, the Reader, the ask bar, the cards on screen and notifications. A broad one (a wildcard, a folder, a whole tool) is amber and says what it covers: *every command that starts with npm init*. Allow all and the answer keys never pick it.
- *Where it went*: a workspace's Info (and the Proof card) shows where its tokens went, by file read, command output, the carried conversation and more, with a hint when one file is read again and again or a command prints too much. `laki spend <ws>` too.
- `laki mcp` serves resources (a workspace's diff and live plan, a project's memory) and your prompt templates as MCP prompts, behind the same rules as its tools.
- Trusted clients have ready-made setups: `laki client add "Claude Desktop" --for mcp` (also raycast, launchd, shortcuts, script) gives the narrowest scopes and prints the config to paste, naming the token's file, never the token. *Copy config for…* in Settings › Security does the same.
- A wrapper sandbox for agents without one of their own (OpenCode, or Gemini and Grok with theirs off) on a Mac: it writes only in its worktree, git's folder, temp folders and its own settings, and can't read your keys. A new profile of those agents suggests it; a refused write offers *Restart without the wrapper*.
- The talk key takes two words more: “Note: …” adds a line to the note named Voice, “To-do in Shop: …” adds it to that project's Backlog (Settings › Voice turns each off; Undo on the pill).
- A scheduled task's *When* takes a cron expression too (`*/20 9-17 * * 1-5`, `@daily`), read back in words with its next three runs; `laki schedule add … --at "…"`.
- Remote access on an iPhone in landscape keeps text at its size: Safari no longer enlarges it.
- On a phone, a bar at the bottom: Projects (with the Needs you count), your next three pages and More (the rest, Settings, Quiet). The workspaces slide in as a drawer (swipe from the left edge); Needs you puts asks first, finished turns as rows you swipe away as seen.
- Drop text, files or pictures on Laki's menu bar icon: the quick bar opens with them (a project's file by its path, a small text file by its text, a picture as a picture), and nothing goes until ⏎.
- The talk key can take what's selected in the app you're in along with your words: Settings › Voice › Talk key › *Include the selected text*. The pill shows *+ selection · 3 lines*; × leaves it out. Never from a password manager; secrets masked.
- Do not disturb is now *Quiet*, and it's in the menu bar's menu (its mark gets a slash), `laki quiet 1h` and Settings › Notifications with a default length. As it ends, one notification sums it up (*2 agents are waiting, 3 finished, 1 check failed*) and opens Needs you; nothing when nothing happened.
- Worktrees stay out of Time Machine and Spotlight on a Mac (Settings › General › Storage; on for new installs). Settings › Resources › Disk says how much that keeps out of your backups.
- A link to a picture on the web shows no hover card any more; a picture's path in a terminal still does
- The status bar across the window's foot is a little taller, with room above and below its groups

## 0.55.0 · Nov 18, 2026

- @ in a prompt box offers folders too (with a slash), bolds what matched, stays out of `code` and emails, and keeps up in big repos; screen readers follow the highlighted file.
- Diffs in two columns have a key (⇧⌘D, Settings › Keys), stay one column when there's under 900px of room (the button says why), and a selection copies only the side it began on.
- Long names in the sidebar, tab titles and the status bar's branch are cut in the middle (`fix-c…total`), so both ends stay readable. Needs you's title is never cut: its Allow all and Deny all become icons when the sidebar is narrow, and an agent's name in a card is whole or on a line of its own.
- The floating AI button rises above the Done check, the queue and the other strips under a terminal instead of covering them, fades while the pointer is far from it, and pages keep room for it at their bottom.
- Remote access on an iPhone: the bars clear the notch and the home indicator, in Safari and from the Home Screen.
- A worktree whose folder was deleted, or that lost its link to the repo, shows a red mark in the sidebar and a card with *Recreate* (its branch checked out again; what was lost said), *Relink*, or *Archive, keep the branch*. On SSH hosts and codespaces Laki says so; repair it there.
- A one-time bell: *Tell me when it finishes* in a tab's or a workspace's menu (⌘K too, `laki bell`) tells you once when it next finishes, asks, fails or hits a plan limit, even with finish notifications off. A bell on the tab and the row while it's set; a click turns it off.
- Security: an agent, or a phone over remote access, can no longer turn on or rebind the keys that allow or deny the newest ask from any app, nor the talk key. An agent can't change scheduled runs' limits, Labs, Workflows or how many turns are kept either.
- Security: a call from remote access's page can't be replayed: a flood of junk from the tunnel no longer pushes out the record of calls seen, a restart keeps it, and an address whose calls keep failing is refused for a minute.
- Remote access turns itself off after 12 hours without a device (2 at most when anyone with the link gets in; never only for one email or Tailscale; laki serve never). Ten minutes before, a push and a line in the window offer *Keep*; once off, a notice offers *Turn on again* and paired devices stay paired.
- Settings › Security › Trusted clients: each client with Rotate, Revoke and its log (refusals with why, a polled read as one counted line, never what it sent), calls with an unknown token today, and *Show its workspaces*. `laki client log <name>`.
- Trusted clients' tokens end after 90 days (`--expires`, or *never* when you pick it on the card), and each client has limits: workspaces an hour, agents at once, messages a minute (`--limits`). `laki client ls` shows its last call, calls, days left and use. `--scopes` and `--projects` on `laki client add` work again.
- Agents no longer get the secret-looking variables Laki was started with (`…_TOKEN`, `…_SECRET`, `…_KEY`…): on for new installs, one card asks an existing install. Their own sign-in key and what you set in Settings, a project or a profile still go through; What it sees lists what's kept, with *Allow for this profile*.
- A sandboxed profile has a *Network* setting: Claude Code to a list of hosts (the project's package registries, GitHub, its model, this Mac and what you allow), Codex on or off. A host the sandbox refused gets *Allow this domain in this project* on its card.
- New installs start Claude and Codex in their own sandbox. When the sandbox stops a command, its card in Needs you says so, with *Restart without sandbox* for that tab. Existing installs keep their profiles as they are.
- Esc on Claude's question menu now ends the wait: the tab goes idle and its card leaves Needs you, instead of asking for permission until its next turn.
- The buttons under the terminal for an agent's question or permission ask hide while the sidebar's Needs you list shows the same card; with the sidebar closed they're back. A question's line there reads as its question, not JSON.
- Plan limits show Claude's per-model weeks (Fable's) while a tab works, when Laki asks Anthropic for them (Settings › Layout); off, the popup says where they come from. The popup, and the status bar's tunnel and background tasks popups, open in every design again, not only Frosted.
- Trusted clients: an app outside Laki (a desktop app's MCP server, a script) drives it with a token of its own. `laki client add "Grok Bot"` asks you in the window, then `LAKI_CLIENT_TOKEN_FILE` lets it start workspaces and agents and message them, within its scopes, never answering an agent's question for you; what it starts says *Created by Grok Bot*; `laki client revoke` stops it at once.

## 0.54.0 · Nov 15, 2026

- Charts in extensions show a point's exact number on hover, can draw round-numbered ticks, axis labels and dashed threshold lines, place a line's points by their time, and run an action on a click on a point.
- The UI kit draws diagrams (`diagram`: mermaid's flowcharts, sequences and Gantt charts, in the theme's colors) and QR codes (`qr`: a link to open on a phone).
- Tables in an extension's full view sort by a click on a header (numbers and dates as such), can pick rows for its bulk buttons, keep their header in sight and show long lists as you scroll. A click in a table after *+N more* works again.
- The UI kit has a `term` element: a live terminal running a command in an extension's cell, typed into from its full view (Settings › Resources lists it).
- Each extension has a store of its own for what it remembers between runs: `laki.store` in a JS page, `store` in a script, `laki widget store` in a command; the inspector's Data tab shows it.
- Extensions can put notes on lines of a workspace's diff (`annotations`: a linter's, a coverage tool's): the Review tab and Changes mark each line and show them; *Add to comments* sends them to the agent with your own.
- An extension can put a chip under each agent turn (place *Agent turns*): what its `turn.done` handler found then, such as the new starter *After each turn*'s files and lines. A click shows that turn's data; the Reader and Needs you show them.
- ⌘K › *Edit extensions' layout*: drag extensions to reorder them or move them between the sidebar, the bars, the rail and the foot, resize a sidebar tile from its corner. Hovering one in a bar, on the rail or on a row peeks at its full view.
- An extension can show only when it matters: Settings' *Show when…* (or widget.json's `when`) by the selected workspace's project, branch, PR and agent state.
- An extension's page has a *Build* tab: add the UI kit's elements, drag them in place, set their props, and bind them to its data with a click on a path; each change saved, Undo puts it back. The UI kit's cards are editable, and *Make an extension from this* keeps one.
- Needs you stays collapsed once you collapse it: new asks and finishes add to its count, and ⌘K's *Collapse all projects* and *Expand all projects* leave it as it is.
- Right click a terminal tab › *Make a tile from this command*: the selected command (or the last one, with shell integration) becomes an extension that runs it, its output as a table, a number or a list. *Improve with AI* gives it a look of its own.
- An extension can say what it needs (`"needs": { "bins": ["jq"], "laki": "0.54" }`): its cell says *Needs jq* when this Mac doesn't have it, the turn-on sheet ticks each, and *Check* asks for the programs its commands run.
- An extension that fails says why in plain words with one fix: *Install* or *Sign in* opens a terminal with the command typed, *Retry*, or *Look*. Offline, it keeps its last data, *offline · 12 min old*, and isn't marked failing.

## 0.53.0 · Nov 14, 2026

- The rail's buttons click again with Glass's *Grain* on, as in the Frosted design: its grain made the rail a place to drag the window from.
- Laki AI gives up on a server that never answers after its 5 minutes again, and a workflow block's time limit ends it: either could wait forever.

## 0.52.0 · Nov 14, 2026

- Ship looks for secrets before it commits: an API key, a private key or a password in a URL in the lines it would add stops it, each shown by file and line, masked. Untick the file, or say *Not a secret* (remembered for that workspace). `laki ship` exits 1 unless `--allow-secrets`; an agent can't pass it.
- Confirm risky actions with Touch ID (Settings › General, off until you turn it on): starting remote access, pairing a device, Bypass permissions, a webhook's secret and Reset the interface ask for your finger first, and only Laki's window can do them then. [Try it](laki://settings/general?spot=Confirm%20risky%20actions%20with%20Touch%20ID)
- Workflows have a *For each* block: its blocks run once per item of a list (an earlier step's JSON list, or a line each), the item as `{{item}}`, up to 50 items; a failing item stops it unless *continue: yes*.
- A workflow run's page has a *Time* tab: each block's bar on one time line, what waited on you or on CI in its own color, tries and costs, with a line for the whole run.
- *Hide bubbles and cards from screen recording* (Settings › Extras, on for new installs): screen sharing, recordings and screenshots leave out the bubbles, Laki's cards on screen and the quick bar. Recording mode does it too.
- Long-press Laki's icon on an Android Home Screen for *New task*, *Needs you* and *Last workspace*.
- Laki on your phone's Home Screen shows a count on its icon: the agents that wait for you, kept up to date by each push even with the page closed.
- The text cursor and selected text take your accent color everywhere, a bit lighter where the text over it wouldn't read, and grey while Laki isn't the app in use.
- Glass has a fine grain over menus, dialogs and the sidebar, as frosted glass has; Settings › Appearance › Window › *Grain* turns it off.
- The window's edge glows softly while an agent in another tab waits for you (on for new installs). Settings › General › *Glow the window's edge when an agent waits*. [Try it](laki://settings/general?spot=Glow%20the%20window's%20edge%20when%20an%20agent%20waits)
- A PR opened with Ship ends with *Checked by Laki*: each script the last Done check ran, pass or fail and how long, the second opinion's verdict and what the change touches, there to edit in the Ship sheet. Untick *Add what Laki checked*, or `laki ship --no-proof`.
- A change map beside the diff in Changes and the Review tab: where each change, comment and review thread is in the whole of it, and where you are. A click or a drag goes there.
- Settings › Resources › Disk shows what each workspace takes on disk (its worktree and dependencies, kept turns, storage, archives) and the free space, with three ways to make room. `laki doctor --disk` prints it. [Try it](laki://settings/resources?spot=Disk)
- An archived workspace keeps its agents' chats: when Claude Code or Codex deletes its old sessions, the Reader and Search chats still read them (*Kept by Laki*), and a restore starts a new session under the old chat.
- A deleted note goes to the trash for 30 days: *Undo* in the toast brings it back with its pictures and files.
- Laki AI's keys (OpenRouter's and your endpoint's) live in the macOS Keychain now, out of Laki's data folder; the old file moves in by itself once the Keychain has it. Copy diagnostics says where they are.
- A workspace's Info shows *What its agents did*: each change its agents made through Laki and each thing Laki refused them, newest first, with names and ids only. `laki agent log <ws>` prints it.
- Remote access through Tailscale: stopping it now stops `tailscale serve` too. With Tailscale's command-line tool installed from its app, the serve kept running and the next start failed with *listener already exists for port 443*; that error now says how to find the old one.

## 0.51.0 · Nov 14, 2026

- After updating to this version, Laki restarts its daemon once as it opens: your agents pick up where they were.
- A checked turn gets a Proof card under it, in the Reader and Needs you: each script Laki ran with its end (a click opens its output), the Preview's before and after pictures when it's open, and whether the turn touched tests, CI, migrations or lockfiles. Only what Laki saw itself, never the agent's words.
- On remote access's page, a message or an answer sent while your Mac is out of reach waits with *Not sent yet* (Cancel takes it back) and goes once it's back; an answer to a question that was answered meanwhile is dropped, and said.
- Remote access can show up on your iPhone, iPad or other Mac through Handoff while Laki is in front (Settings › Remote access › *Offer on my nearby devices*, off until you turn it on): only at a Tailscale or My domain address, and only the address, never its PIN.
- Labs: a command profile can speak ACP, the Agent Client Protocol (Settings › Agents & profiles › *Speaks ACP*, e.g. `gemini --experimental-acp`): its tabs open in the Reader with no terminal, and its permission asks, plan and turn ends work as for any agent.
- Workflows run steps at once: a *Parallel* block runs 2 to 6 commands, AI calls or webhooks together and goes on when all pass, or with the first that does. A *Run workflow* block runs another of your workflows inside the run, with its own task and values, and gets its outputs back.
- Allow or deny the newest ask from any app with a hotkey (Settings › General, off until you turn it on): a card shows what it answers, Esc stops it. Risky or chained commands, questions, plans and secrets stay for Laki's window. [Try it](laki://settings/general?spot=Allow%20the%20newest%20ask)
- Say just *yes* or *no* to the talk key while an agent waits on a permission: the pill shows what it answers and ⏎ answers it (a plain command, by itself in a moment). Questions, plans, secrets and risky commands stay for Laki's window. Settings › Voice › Talk key › *Answer asks*. [Try it](laki://settings/voice?spot=Answer%20asks)
- The talk key can write down what you say on this Mac: Settings › Voice › Talk key › *Writes it down: On this Mac*, in a language your Mac recognizes on its own. Nothing leaves it, no key needed. [Try it](laki://settings/voice)
- `laki events` prints Laki's events as they happen, one line each (JSON with `--json`): `laki events --type turn.done --once` waits for the next finished turn. In an agent's tab, only its own workspace's.
- A working agent's tab says how long its turns usually take in this project, *4 min · usually 6*, once five have ended; its timer takes the waiting color when it runs past twice that (and 5 minutes).
- Search chats (⌥⌘F): find words in what you and your agents said, in every workspace, archived ones too; Enter opens the Reader at that message.
- Resize edges snap softly: the sidebar, the side panel, split panes and the Review tab's columns stick to their usual width, and the side panel and splits to a third, a half and two thirds. Hold ⌥ while you drag for none.
- A picture you open large grows out of its thumbnail and goes back into it: artifacts, a link's preview in the terminal, an image diff, Laki AI's pictures. Pictures in the Reader open large on a click.
- *Tint with the workspace's color* (Settings › Extras): a little of the open workspace's color in the tab bar's glass and the selected tab, fading as you switch. On for new installs. [Try it](laki://settings/extras?spot=Tint)
- Page headers, the Review tab's file headers and the side panel's tabs blur what scrolls under them more at the top than at the bottom, as macOS 26 does, with no line under them. Reduce transparency and the flat looks keep them solid.
- Merge in order: the Board's Merge column merges your open PRs one after another, each once its checks pass; a conflict, a failing check or a gate stops it and says why. [Try it](laki://board)
- Ship fills in your repo's pull request template (GitLab's merge request one too): Laki's summary goes under its Summary or Description heading, its checklists stay for you to tick. `laki ship` without `--body` does the same.
- When Laki's background process stops answering, the window says so, with *Restart the daemon* and *Wait*; its log says how long it was stuck and on what.
- Laki's own binary no longer runs other programs' scripts: the background process, the `laki` command, hooks and the MCP server run on Laki Node, a helper inside the app, so no program can borrow the permissions you gave Laki. The app is about 210 MB larger for it. Added Laki's MCP server to an agent by hand? Add it again: Settings › Agents & profiles shows the command.
- Laki AI does several at once: *archive every workspace whose PR is merged* is one list with a box for each and one Yes, and each line says what became of it (Stop ends a long one). Its questions stay open until you answer them, in any order. [Try it](laki://ai)
- Laki AI looks at your screen when you ask: a screenshot of an app you name, the iOS Simulator or the whole screen, shown in the chat. It opens apps and the web addresses you name, starts a project's scripts (never deploy) and restores archived workspaces.
- Laki AI answers how Laki works from its own guide: *how do I get an archived workspace back?*
- Voice: ⏎ ends a recording the mic button started, and in Laki AI's box (or any prompt) ⏎ or Send sends what you said. Text no longer ends on the clipboard when its box closed meanwhile: it goes to the field you're in.
- Settings › Layout has the window's glass, see-through sliders (with *Reset*) and background picture, right under *Design*; they were in Extras. A new install on a Mac starts in the Frosted design. [Try it](laki://settings/layout?spot=Design)
- A page's title is the same size on every page (Schedule's and Settings' were larger than Board's), and Schedule's header says what it is in one line.
- Back from Board, Schedule or another rail page, the sidebar is there at once, as you left it: no fade, no page fading out over it, its scroll kept.
- *Group counts* (Settings › Layout › Sidebar rows, or a right click › Show): off hides the number after a group's name; Custom CSS styles it as `.group-count`.
- Frosted: a hairline between the rail and the sidebar.
- A see-through sidebar on a Mac (Frosted, Glass, the translucent sidebar, *Sidebar see-through*) no longer flashes as a page changes or keeps traces of what was drawn there before.
- Sections, Tiles and Soft: a project's box keeps its round corners when *Corners* is set.
- Revert a merged PR: *Revert…* in a merged PR's menu opens a new PR that undoes it (GitLab too), then offers it as a workspace. Each project allows it in its settings › Pull requests.
- Settings › Voice: *Test the microphone* (talk for 10 seconds, hear it back, see what the speech model wrote) and *Stop after silence* (30 seconds, 1 or 2 minutes).
- Changes › *Since ▾*: only what changed after a commit of the branch, to review what an agent did since you last looked or your layer of a stack.
- *Outline* on a Markdown file in Files (⌘⇧O): its headings under *Go to heading…*, type to filter, ⏎ to go there.
- *View as page* on a changed HTML file (Changes, the Review tab, Files): the worktree's file in a sandboxed frame, with the CSS and scripts beside it, no server needed.
- ▷ Run on a shell block in the Reader opens a new shell tab with the command typed (⌥-click: the last shell tab), several lines as one paste, `$ ` prompts left out; `console` blocks have it too.

## 0.50.0 · Nov 12, 2026

- Remote access is end to end: what the phone and the Mac say is sealed between them, so the tunnel's provider can't read or log it. Pages opened before need a new link.
- Laki AI on your own endpoint (Settings › AI › Runs with: Your endpoint): any OpenAI-compatible server, a local one or a provider, with its own key and a Test button.
- Tab completion for the CLI: `laki completion zsh|bash|fish`, with your workspaces', projects' and profiles' names.
- `laki mcp` lists its core tools and `laki_more`, which adds a group (sessions, PRs, schedule, widgets…): far less in an agent's context. `laki mcp --all` lists every one.
- Menu bar click: Inbox (Settings › General › Menu bar): a click on Laki's menu bar icon opens what waits on you with its choices (1–9), what's at work, and New task…; a right click, the menu.
- Laki opens on your last layout (the sidebar's rows, the tabs, the widths), dimmed until your workspaces load, instead of the splash.
- Menus: macOS (Settings › Layout): a workspace's and a tab's menu drawn by macOS itself, its look, keys and VoiceOver; the colors as a submenu.
- Pages (Settings, Board, Schedule, Workflows, Notes, To-dos, a project's) start with a large title that shrinks into a glass header as you scroll.
- Nested corners line up: buttons in the capsules, menu and ⌘K items, dialog cards and Needs you buttons round to their container less its padding (Square stays square).
- The glass capsules (tab bar buttons, Terminal / Reader, the Reader's box, the status bar) have depth: a lit top edge, a soft shade below and a light that follows the pointer. Flat looks, Reduce transparency and Motion off keep them flat.
- Folds open smoothly: a project's workspaces, Needs you and its Earlier, a long message's Show more and a setting's ? card grow to their height, the chevron turning with them (not with Motion off or Reduce motion).
- Counts and meters slide to their new number (the rail, Needs you, a row's plan and changes, the context meter); not with Motion off or Reduce motion.
- *Dim other panes* is gentler: a split's other panes keep most of their color, their cursor shows as an outline, and nothing dims while Laki is in the background.
- Titles, toasts and card questions break into even lines, and longer text no longer leaves one word alone on its last line.
- On a wide-gamut screen, a theme's accent and status colors are a little more vivid (the same hue and lightness).
- Diffs mark the words that changed inside a line, in Changes, the Review tab and every other diff.
- Agents' hooks run on a small helper inside the app (Laki Hook) instead of Laki itself, a first step toward closing the gap where any program could run as Laki with its privacy permissions.
- No stray colored line between the sidebar and the terminal while you type.
- Changes has *Since I reviewed*: only what changed after you last sent review comments, posted a review or viewed every file in the Review tab.
- Review tab comments you haven't sent are kept by Laki itself, not just this window: they survive a cleared cache, show on your phone, and go with the workspace when it's deleted.
- New installs keep terminals running when Laki's background process restarts or crashes (Settings › Git & worktrees › *Terminals outlive the daemon*, now on by default there). If that can't start, Settings says why in one line and tabs run as before.
- *Delete archived workspaces after* no longer loses work: a day before one goes, Laki says so (Keep / OK), and its uncommitted changes (as a patch) and its storage folder go to the Trash instead of away.
- The first `laki` command from a terminal outside Laki now asks once in Laki's window: *Allow this terminal*. It closes a way for an agent to pass as you by giving itself a terminal. The terminal that started Laki is allowed from the start.
- Safer by default: every daemon call is now marked as an agent's or not, and as a phone's or not. An agent can no longer add or rename your accounts, turn skills off, put a tab to sleep or run Laki's tidies early; a phone at Full can't change accounts, reset settings or change an extension's files.
- Settings › Pull requests › *Check a quiet PR every*: how soon the sidebar sees an open PR with nothing running merged, closed or reviewed (5 minutes by default, was 10; down to 1).
- Voice: Fn stops a recording the mic or a screenshot started (it did nothing there before), and holding Fn works in the AI and new-workspace windows when they open over another app. The bar says which ends it: *let go of Fn*, *Fn or the mic*, or *Locked*.
- An extension's page is easier to manage: its settings come first, with a red Delete beside its name, and *Manage ▾* at the top has Rename, Edit settings, Edit files, Open folder, Logs, Show in, Size, Remix and Delete from any tab.
- Video, Meme and Timer moved into a ⋯ menu at the bottom left; a playing video or a running timer still shows its own button. Hover cards in a terminal are half again as big, show JSON (pretty-printed), logs, CSV, YAML and other plain text too (files up to 50 KB), wait longer as you move onto them, and open larger with a click anywhere on them.
- 👀 is back beside a workspace whose PR you commented on, instead of the line eye.
- Voice: tap Fn twice to keep the mic on hands free (Fn again types it), a level meter that tells you when it can't hear you and names the input, a countdown before the 5-minute cap, Undo after it types, and your last 10 transcripts on ⌥Fn to type again, copy or send to another agent. The OpenRouter key now sits right under the engine choice.
- Remote access can start by itself as you lock your Mac and stop a minute after you're back (Settings › Remote access › Start it), and its Activity list shows what each device did: messages and answers to agents, pairings, wrong PINs. `laki remote log` prints it.
- Remote access stays reachable: the Mac is kept awake while it runs (on power, or always), Laki checks its address from outside every few minutes (*Check* in Settings for one now), and if it can't be reached the status bar badge turns yellow, you're notified and its tunnel starts again.
- Workspaces stay apart: each gets ten ports, a slot number, a database suffix and a compose project name in its environment (Settings › a project › Isolation has examples to copy), and a dev server on another workspace's port is flagged on both.
- On macOS 26 the app icon follows your icon style: light, dark, tinted and clear, built from layers.
- Things move on springs: switches, the picked row, a Needs you card and the bubbles' buttons settle with a little bounce, and menus, popovers and dialogs ease in.
- Pages cross-fade, Ship, New workspace and Rename grow from the button that opened them and shrink back into it, and a workspace you pin slides into Pinned.
- Corners are continuous, as macOS draws them: dialogs, menus, cards, buttons and fields round off like a squircle instead of a quarter circle.
- The tab bar's buttons, the Terminal / Reader switch, the Reader's message box and the status bar's groups float as glass capsules, as in macOS 26; a list scrolled under its header fades into it instead of a line.
- Answer an agent's question from the notification: its Reply field sends your words to that tab. The Dock icon shows a Ship's or a workflow run's progress, and bounces once when a workspace starts waiting on you while Laki is in the background (Settings › Notifications). *Share…* on a PR and on a shared tab's link opens macOS's Share menu.
- Space on a file shows it in Quick Look, as in Finder: Changes, the Review tab's files, Files and Artifacts (and *Quick Look* in a file's right click).

## 0.49.1 · Nov 12, 2026

- Updating from 0.48 no longer leaves the window on its splash: the old daemon, which turned down the new app's restart, is stopped and a new one started. *Quit Laki Completely* stops a daemon another copy of Laki (or the app before an update) started, instead of leaving it running.
- A new install's *Try it on a sample repo* no longer ends on "Laki hit an error": the New workspace page opened before its first project was there.

## 0.49.0 · Nov 12, 2026

- Laki AI drives the app: "show me the checkout session", "open Settings › Voice", "full screen", "show the changes", "close this", "open it in my editor", "delete dark mode" (it says what would be lost and asks first), "run git status in the last 3 sessions" (one Yes, each one's output in the chat). It finds a session by what you call it and asks which when two fit, and knows every project's groups and actions.
- See what Laki AI did: a command it runs at your Yes shows its tab and puts what it printed in the chat, and asking it with the talk key or *Say it* opens its window (Settings › AI › *Show its work*).

- The talk key can go to Laki AI (Settings › Voice › Talk key › *It goes to*): say what you want done and Laki AI does it; say "screenshot" or "my screen" and your screen goes with it. Tab in the pill reaches Laki AI either way, and "Laki AI, …" said first is understood even when it's written down as "Lucky AI". [Try it](laki://settings/voice?spot=Talk%20key)
- Laki AI controls your sessions: "stop the Rails agent" stops its turn, and "close that worktree" asks, then archives the workspace on your Yes (its uncommitted changes kept for Restore).
- Settings › Voice shows each speech-to-text model's price, OpenRouter's current one (and its other models under *More on OpenRouter*), or the date of the prices Laki knows when it can't reach OpenRouter.
- Hold Fn to talk works now: macOS never passed the Fn key itself to Laki's window, so holding it did nothing.
- The new-workspace window looks like Laki AI's, with the project under its title, and no longer scrolls sideways when its chips don't fit: they take a second row.
- Settings' hotkeys line up on the right, as the rest of the keys do.

- *Simulate* a workflow (next to *Run*, or `laki flow run … --simulate`): it walks the blocks with nothing run, shows what each would be sent, and goes the way you pick, or the way an earlier run went, so you see its path, loops and limits before anything happens. It counts in no stats and notifies no one.
- Scheduled tasks stop at a time limit and take turns: a run stops after 60 minutes of its agent's working time (waiting for you isn't counted; its chat stays, to go on), told like a failure, and at most 2 run at once, the rest waiting their turn in order. Change both on a task's clock chip, for it or for every task.
- Drop files, a picture, text or a link on a bubble: its card asks what to do with it and sends that with the files' paths to the agent (Laki never reads or uploads them); on the + the quick bar opens with them.
- Say who it's for first: in the talk key's pill and the bubbles' *Say it*, "Checkout flow, fix the button" goes to that workspace's agent, "New task in Shop: …" to a new task there, and "Laki, …" to Laki AI. It shows where it goes for a moment (Tab changes it, Esc stops it). Settings › Voice › *Route by first words*.
- Answer an agent from its bubble: a click on a waiting circle (the edge's) pins its card, with its options as buttons (or 1–9), a line to answer in words, and *Open tab*. A permission shows the tool and the first lines of the command; a longer one only opens, so you read all of it first. A second click opens the tab as before.
- Talk to an agent from any app with one key (Settings › Voice › *Talk key*, Cloud engine): press it, talk, press it again. A small pill at the pointer shows it's recording, how loud, and who gets it: the agent that asked last, else the one you last sent to, else a new task (Tab picks another); *Undo* takes back a message still waiting in a queue. [Try it](laki://settings/voice?spot=Talk%20key)
- *What it sees* (Settings › Agents & profiles › Claude Code or Codex, and a workspace's Info): the rule files the agent loads in a project, in order with their sizes, Laki's memory it gets, and its MCP servers with secrets hidden. Add or remove a server, or check their health, with the agent's own command typed in a terminal for you. [Try it](laki://settings/presets)
- Safer data: notes, Laki AI's chats, your prompt history, workflow and extension files and the file editor's saves are written whole or not at all, and one that can't be read is kept as `.broken-<time>` instead of being replaced. Laki keeps a backup of its state for each of the last 7 days, and data written by a newer Laki is copied aside (with a bar saying so) before this one saves.
- *Copy diagnostics* (Help, About, ⌘K) and `laki doctor --bundle`: Laki's and each agent's versions, the checks and the logs' last lines for a bug report, with your home folder, tokens, keys and prompts masked. When something goes wrong inside Laki's daemon, a bar says so, with Copy diagnostics and Restart the daemon (your terminals stay).
- Security: Laki AI on Claude Code or Codex no longer puts an agent tab's token on the command line, where any program of yours could read it with `ps`: it goes in a file only you can read, gone as the run ends.
- More room for the terminal: an agent's turns are the status bar's *Turns* (a clock and a count; hover for the last, click for all of them with their changes, rewind and New workspace) instead of a row under each tab, and Full screen moved into the tab bar's ⋯ menu (⌘⇧⏎ as before).
- Square themes are square throughout: with Llama Amp, Brutalist, Receipt and the other square looks, a Design's cards and pill tabs are square like their dialogs and buttons (they stayed round before), and Appearance › Corners rounds them all alike. The Cards, Inset and Tiles designs' terminal and side panel cards, and Sections' project boxes, have their round corners again (a CSS slip dropped them). The Terminal/Reader switch sits in line with the tab bar's buttons in Classic and Inset, and a Delete button's focus ring is red.
- A Markdown file's path or link in a terminal shows the file drawn on hover, as a picture's does (the workspace's files and its storage folder's: an agent's report.md).
- Workflows: *Run* in a workspace you have can pick one of its agent tabs (*Agent tab*): the workflow's blocks of that agent go to that chat, as it is, instead of a new tab. Start's *Task* says whether a run needs one: *Required*, *Optional* or *None* (no Task box; `input: task`, `task?`, `none` in the file). *New workflow ▾ › With Laki AI…* opens a modal with room to say what it should do.
- Back from a workflow's run you opened the workspace from shows the run again, not its Run sheet.
- The Reply pill shows only in an agent's terminal (or a shell running an agent), not in a plain shell.
- Laki on your phone as an app: at a stable remote access address (Tailscale or My domain) the page adds to the Home Screen, opens full screen and shows *Offline: your Mac is not reachable* when it can't reach the Mac. Settings › Phone pushes › *This phone (Web Push)* sends its notifications there, encrypted on your Mac for each paired phone, with the first and last choice as buttons that answer the agent (where the browser shows them: Android's Chrome does, an iPhone's Safari doesn't). A quick tunnel's page says why it can't be added.
- A trust page, [docs/trust.md](trust.md) (About › *No account, no telemetry*): what stays on your Mac and where, every host Laki connects to with what it sends, when and how to turn it off, how to check the build's signature, notarization and fuses, and who maintains Laki.
- Workflows' *Ask you* blocks can have a deadline: *No answer within* `2h` and *Then take* one of its options go on that way when no one answers, freeing the run's slot and the queue behind it; the option must be the safe one (Laki refuses one that leads to a PR, merge or archive). *Remind me before* sends a notification, and with `phone: yes` a push with the choices. The run's page counts down and says what it will pick; its row says *waits for you · 1h 12m left*.
- A workflow's $ budget and its cost count its agents' turns: what each Claude or Codex turn used (at API prices, as the cost meters) goes into the run's cost, the block's `{{steps.<id>.cost}}` and the workflow's stats, and a turn that passes the budget asks you while it works (*Stop the run* stops it; at twice the budget Laki stops it). Agents Laki can't price, such as Gemini, show as *+ agents not counted*.
- After an update, *New in <version>* shows its three biggest changes once, each with *Try* where there's something to open; *All changes* opens Settings › Release notes, now there for everyone (and in ⌘K). A new install sees none. [Try it](laki://settings/notes)
- Orange now means *needs you*: Needs you's cards stand out over a quieter sidebar, and the accent is gone from project names, switches, tabs and settled chips. Tabs, side panel tabs and segmented buttons all mark the open one with a line under it; project names are in sentence case; status marks are drawn in your icon pack instead of text characters.
- Laki AI costs less with Claude models on OpenRouter: its tools and instructions are cached between rounds and asks, and the AI page's Calls tab and `laki ai log` say how many tokens came from the cache.
- A mistyped command no longer prints the CLI's whole help: `laki sned` says *Did you mean: send, new?* and where to look, and a mistyped subcommand (`laki widget reloda`) prints only that command's lines.
- Laki AI's answers (OpenRouter) appear as they're written instead of all at once at the end of each step, and a long answer is no longer cut off at 2 minutes while it's still coming.
- A long Laki AI chat no longer sends all of itself with each ask: the newest turns go, up to a size, and the AI page marks where Laki AI's view of the chat starts, with *New chat* beside it.
- Remote access can send its link to your phone (Settings › Remote access › *Send the link to my phone*, off until you turn it on): when it starts or gets a new address, a push you tap to open it, and a word when it stops on its own or a new device joins. Only with a PIN, an email or Tailscale, never its PIN; Settings says whose server sees the link.
- The menu bar icon shows how things stand: its outline when nothing runs, a dot under it while an agent works, filled when one needs you, a bar under it (and ! by the count) when one is blocked by a plan limit or an error; its tooltip says it in words (*Laki: 2 need you, 3 working*). Settings › General › Menu bar › *Show state* turns it off.
- Show and tell: one gesture for a screenshot and what you say about it. Its key (Settings › General, off until you turn it on), the menu bar's *Show and Tell…* or the bubbles' + pick a part of the screen, then the quick bar opens with the picture and the mic on; ⏎ sends both to an agent or a new task, E draws on it first, Esc drops both. If Screen Recording or the Microphone is off for Laki, it says which and opens its pane.
- Remote access has *Answer only*: a phone that reads, answers asks, messages agents and starts new ones, and nothing else (no typing in a terminal, merge, ship, archive or delete). Set it for the link and each new device in Settings › Remote access, or per device under Devices; the phone's page shows only what it may do.
- Remote access can ask for Face ID or Touch ID: a paired phone is offered a passkey, then each time it opens Laki (and after 15 minutes without use) it unlocks with it, or with *Use PIN instead*. Settings › Remote access › Devices turns it off, the PIN off or picks the minutes.
- Workflows keep secrets out of what they pass on: a token from Settings', the project's or a profile's env that a command prints shows as •••• in its output, the run's log, an agent's answer and a webhook's response, so it never reaches an AI call's prompt or a webhook's body. The command itself still gets it.

## 0.48.0 · Nov 11, 2026

- *Restart the daemon* works when another copy of Laki started the daemon, and says why when it can't. A menu's highlight moves at once as you hover, with no fade leaving the last item lit.
- The tab bar is quieter: *Layout* moved into its ⋯ menu, and the info and ⌘K buttons are gone (the side panel and ⌘K still have them).
- Workflows pass text from outside to agents as data: an issue's title or body, a webhook's JSON, an extension's event or a command's output reaches an agent block's (or an AI call's) prompt fenced under a line saying whose it is and that it's not instructions; a number or a branch name stays inline. The editor says so when such text goes to an agent that acts without asking.
- Scheduled tasks on events: *Or on an event* runs a task when CI fails on a branch, a PR is opened or reviewed, an issue is opened or someone pushes, with `{{event.url}}` and the rest in the prompt (a title passed as the outsider's text). At least 30 minutes apart, 10 a day; a fork's PR waits for your *Run it*. Repeating tasks tidy up after themselves: a task keeps its last 5 run workspaces (older ones with nothing to lose are archived) and a run that changed nothing is archived as it ends. A run that fails on the network or a lock is tried again 5 minutes later, one at a plan limit starts as it resets, and a task that failed 3 times in a row turns off, tells you, and shows on top of the page with *Fix*.
- Scheduled tasks say how each run ended: done (the agent's last line, its PR, diff and cost), waiting for you, or failed, in Runs, the Calendar and `laki schedule log`; *Tell me* picks when you hear about it (when it needs you or fails, always, never). A run the Mac slept through now runs once it wakes (for tasks that run at most twice a day; until a time you pick), and *Only if* runs a task only when there's something to do: new commits, failing PRs, PRs to review, new issues or a command of yours.
- A quick bar from any app (Settings › Keys › Global hotkey, off until you turn it on; ⌥Space suggested): one line to a new workspace in your last project, an agent that waits, or Laki AI, Tab to change where, ⏎ to send and get back to what you were doing. The mic and a screenshot are on it, *More…* opens the whole new-workspace page, and the menu bar's and the bubbles' *New task* open it too.
- Trusted devices for remote access: at a stable address (Tailscale or My domain) the phone that opens the link is paired and gets back in by itself for 30 days (1 to 90), a closed tab or a restart notwithstanding. Settings › Remote access › Devices lists them with when each was last seen; *Add a device* for another, *Revoke* drops one at once, and the Mac says when a new one joins.
- Wrong PINs no longer lock you out: after the tries, remote access takes no PIN for 1 minute, then 5, then 30, and tells you each time with the address it came from; 20 in a day stop it. *After wrong PINs* › *Stop remote access* keeps the old way.
- Remote access keeps its address and stays up: Settings › Remote access › *Address* picks Tailscale, *My domain* (a name on your own named tunnel, with a PIN) or a quick tunnel, and says which keep a bookmark working. If its tunnel drops, the Mac wakes from sleep or Laki restarts, it starts again by itself, with the same time left; a quick tunnel comes back with a new link, and Laki says so.
- The CLI catches typos: an option a command doesn't have stops it with the nearest one (*unknown option --promt (did you mean --prompt?)*) instead of typing it into the agent; a text that starts with `--` goes after `--`. New: `laki wait <ws>…` waits until those agents finish (exit 0, 2 when one asks something, 3 on `--timeout`; MCP's `laki_wait`), `laki --version` and `laki doctor`.
- Laki's agent skills cost far fewer tokens: the laki skill's main file is about 6 KB (was 33) and laki-widget's 7 KB (was 63), the rest in files beside them that agents read only when needed. Claude and Codex no longer load the whole laki skill just to report progress on tabs. Update them in Settings › Agent skill (Laki does it on its own for ones it installed).
- Auto-answer rules: *Always allow in this project* on a permission ask turns its command or path into a project rule, and from then on the same ask from any agent there is answered Allow for you. Commands match by their first words (or a `*`), files by a glob inside the worktree; risky or chained commands, paths outside the worktree, questions, plans and secrets are always asked. Manage them in Settings › the project; agents can't add any.
- Design mode in the Preview: *Pick* (⌥⌘P with the Preview focused) an element of your dev server's page, and a small composer opens by it with its selector, text, a screenshot and the file it likely comes from; say what to change and send it to the workspace's agent. Only on this Mac's pages.
- On a Mac, Settings › Appearance › Accent color › *System* follows macOS's accent color as you change it. Behind another app, Laki's accent fills, selected row and focus rings turn grey as macOS's own apps do; status colors stay.
- Menus, ⌘K, dialogs, tooltips, popovers and toasts share one floating surface: the panel's color over a soft blur of what's behind, a hairline edge and two shadows, and a lighter dim behind dialogs. Solid with Reduce transparency, with glass, and in looks drawn on paper or a bitmap screen (Brutalist, Blueprint, Classic and others).
- The window moves a little: menus, ⌘K and dialogs scale in and fade out, a new workspace row or tab grows in, rows, tabs and buttons give when pressed, a workspace that needs you breathes softly so you see it from the corner of your eye, and one that finishes ticks once. Settings › Appearance › *Motion* (was *Animations*): *Off* stops it all, as macOS's Reduce motion does.
- Settings › Theme & type › *Vertical text*: every sideways label (the Board's empty columns, the workspace and file strips, a diagram's lanes) reads top to bottom or bottom to top, or as each place does by default.
- Settings' list scrolls when it's taller than the window, instead of squeezing its rows together; the Ship sheet's form scrolls too, so Base, Reviewers and its switches stay reachable in a short window.
- On macOS the sidebar is translucent: the rail and sidebar sit on macOS's sidebar material, and the terminals and pages are a rounded card on top, with the status bar under it. Words on the sidebar stay readable over any wallpaper. Turn it off in Settings › Appearance › Extras › *Translucent sidebar* (Classic design; off with Reduce transparency).
- Rounder, calmer selection: sidebar rows, ⌘K's items and menu items sit inset with rounded corners and a soft accent fill (no side bar), dialogs and menus have matching corners, and Classic's tabs are rounded segments, the open one filled instead of a top line.
- A tidier window: spacing, corners, shadows and text sizes on one scale, the heads and the tab bar 40px tall, rows and bars 28, the status bar in the interface font (the branch and the port stay monospace), and a toast gets a red edge only for an error.
- The sidebar works from the keyboard: one Tab stop, arrows move and fold, Enter opens, Space picks, ⇧F10 opens a row's menu, and a row's ⋯ shows as it gets the focus. Rows, cells and pictures you click are reachable by keyboard too, fields ring as they get the focus, a PR's mark has a shape per state (merged, closed ×, a dashed draft), and the context meter says its level in words.
- Settings has *Basic | All*: Basic is the settings most people change, in four parts (Agents, Notifications, Look, Git & PRs). Appearance is now *Theme & type*, *Layout* and *Extras*, the Theme first. Long hints are one line, with the rest in a ? card. *Reset the interface* has its own group at the end of General and asks you to type reset. New installs fetch the base from origin before a worktree, show the row's next-step chip, keep memory compaction off until you turn it on, and don't notify as a turn finishes (Needs you still has it).
- One word per thing: Needs you's *Review* button is *Changes* (what it opens), the Board's first column is *Backlog*, the side panel's PR tab is *PR comments*, the Done check's reviewer is *Second opinion*, Check overlaps opens the *Collision radar*, and *side panel* and *My Desk* everywhere. `laki ext` is `laki widget`, `--race` is `--fan`. The words: docs/glossary.md.
- Needs you answers in bulk: with two or more permission asks waiting, *Allow all (n)* lists each (the same command in several workspaces on one line) and asks first; *Deny all* is beside it. Risky commands, questions, secrets and paths outside the worktree stay on their cards. ⇧A with a card focused.
- Ship is a sheet now: tick the files that go in (the rest stay uncommitted), see each one's diff, edit the commit message, the PR's title and body (drafted from the task and the agent's last answer), base and reviewers, and turn on Draft, Merge when green or Send CI failures to the agent. A line on top says how the Done check went, any overlaps and how far behind its base the branch is. Commit only, Push or Open PR (⌘↵). `laki ship` takes `--title`, `--body`, `--draft`, `--base` and `--files`.
- Welcome fixes what it finds: Install and Sign in buttons (a terminal with the command typed), each agent's sign-in checked, what's ready on one line; and *Try it on a sample repo* to take Laki for a spin on a tiny project with a failing test.
- Get started is the loop now: add a project, start a task, answer the agent, review its changes, ship or archive (the rest under Explore more). It no longer opens by itself: its bar at the sidebar's foot does.
- Nothing sits on your work: the Terminal | Reader switch moved to the tab bar (or a split pane's header), the AI button rises over the Reader's box, Scheduled's examples are examples (a click fills in New task), and the Review tab's keys are behind a Keys button.
- The window starts with about 0.9 MB less code: Settings, Help, the AI page, the board, Scheduled, a project's and an extension's page load as you open them (or point at their rail button).
- Archiving a workspace with uncommitted changes names the files that would go, and a turn's dot under its tab shows as soon as the turn ends.
- Plan limits now come from what Claude Code and Codex report themselves; Laki no longer asks Anthropic's or OpenAI's servers with your sign-in unless you turn on *Ask … for plan limits* in Settings › Appearance (Gemini's need it).
- Safer: an agent's prompt and note no longer reach every program it starts, the agent browser keeps its cookies apart from the Preview's, and a repo's `.laki.json` env can't set git's ssh command, Python's, Ruby's, Perl's or npm's start-up hooks.
- Safer remote access: the link's key is in its `#` part (never sent to a server or kept in a log), the page's connection sends its token in its first message, and a phone can't expose a port, schedule a task, share a tab for good or change a project's scripts. A webhook delivery sent twice runs once.
- Safer: a `laki alert` card always says who sent it (agent, project, workspace, tab) on its first line and no longer looks like a permission ask; a repo extension's turn-on sheet says when it cut a file and has you open it whole first; `laki secret` won't write through a link.
- Safer: a sandboxed Claude can't read Laki's data folder (its keys, state and accounts), only pasted images and files, storage folders and worktrees.
- Safer: a repo's extension is checked by its files' contents before every run, so an edit that keeps its size and date still turns it off.
- Safer: an agent can't open a page it wrote in a browser, and its *Expose to the world* asks you first; a project's *Expose* list (who gets in) now holds for every tunnel to it, yours too.
- Safer: agents can no longer read or change your notes and To-dos, Laki AI's key, the `laki` command on PATH, remote access or Settings › Resources; their deletes of a spec, a note or an extension ask you first.
- Safer: `laki` in a Laki tab never starts a daemon (`laki daemon`, `laki serve`, or a call when none runs): an agent can't start a second, unsandboxed one in a folder of its own.
- Safer: a process that leaves its agent's tab (`setsid`, a launchd job) no longer counts as you: only Laki's window (a token of its own, never on disk) and `laki` from a terminal of yours do. `laki` from a cron job or another app's MCP server is refused what only you may do.
- Archive keeps uncommitted work: what a worktree hadn't committed is saved with the archive and comes back with *Restore* (local projects; gone once the archive is deleted).
- Safer: `laki archive`, a workflow's Archive and an agent's archive stop on uncommitted work (`laki archive --force` goes on); `laki rm` refuses when uncommitted or unpushed work would go with it (`--force`).
- Safer: a merge from Laki (the button, Merge when green) only merges the commit whose checks it saw; a push in between refuses it, and the checks run again.
- Safer: Laki AI asked by an agent acts with that agent's rights, not yours, in a chat of its own (yours stay yours); remote access's link and PIN, the phone webhook and env values no longer go to agents' or shared pages' copies of the view (`laki remote` still prints the link for you).
- Safer: an agent can no longer switch its own permission mode, or type a `!` command from its sandbox, by sending keys as bytes.
- Safer: an agent's `laki rm` (a workspace, a project, a scheduled task) asks you first; it changes files and closes tabs only in its own workspace, can't share a tab's page, and can't merge a PR or flip a PR switch as you.
- Safer: agents can't change your voice dictionary, Laki AI's instructions or your keys; a ⌘K command's key never takes over ⌘C, ⌘V or ⌘Q.
- Safer: an agent's `laki rename --asked` of a workspace you named asks you; an HTML artifact opened in your browser asks once first, with *Open in the viewer instead*.
- Auto-continue after an API error no longer types over a prompt you're writing.
- A Claude tab's mode chip says *Mode unknown* when Claude's footer isn't on screen, instead of *Ask*.
- Tool gates: Claude tabs started before a gate was turned on are marked *No gate*, and the extension's page offers *Restart the idle ones* (their chats resume).
- A window that stops responding offers *Wait* or *Reload* after 10 seconds; the app keeps its own log (`app.log`, next to `daemon.log`), and `daemon.log` no longer grows without bound while the daemon runs.
- A full disk no longer breaks Laki: a bar says so, the state is kept in memory and saved once there's room, and a new worktree isn't started with under 500 MB free.
- Updates: *Skip this version*, and an *Earlier versions* link to go back one.
- An agent that isn't installed: its tab shows the install command (Copy, *Install in a terminal*, *Check again*) instead of only `command not found`; Welcome lists the commands and checks again without a restart.
- Recording mode now hides private workspaces from agents, Laki AI and remote access too, not only from the window.
- A new install starts simpler: Projects, Board, Schedule, AI and Settings. Everything else is in *Labs* (Settings › General › Pages), one switch or each on its own; your install keeps what it has.
- Achievements are off for a new install; on, at most one *Unlocked* toast every 10 minutes, the rest count on the trophy.
- The status bar: branch, PR and checks first, one *Auto n/3* chip instead of three switches, ports and plan limits at the right end.
- The Board's columns follow the next step, as the sidebar does: Working, Answer, Review, Fix, Merge, Done; an empty column folds to a strip.
- The Review tab keeps its diff at least 480px wide: in a narrow window the comments fold to a strip, then the side panel steps aside until you leave the tab.
- *Clone a repository…* on the Welcome screen and in ⌘K: a URL or `owner/repo`, cloned with your git or gh and added as a project; the dialog shows git's progress as it goes.
- *Stop all agents* (⌘K, the File menu, a key of yours in Settings › Keys): every turn under way is interrupted after one question; queued prompts wait for *Resume queue*.
- *Do not disturb* (⌘K): 30 minutes, an hour or until tomorrow 9:00 without notifications, sounds or phone pushes, except an important workspace's ask; a moon in the status bar ends it, and a *While you were away* card lists what waits, what finished and which PRs moved, each a click from its tab.
- A new install starts on the *Laki* theme pair and follows the system's light or dark; an install from before keeps its theme.
- One type scale: five text sizes (11, 12, 13, 15, 20) instead of fourteen; body text is 13px.
- Small, even motion: hover colors, menus, dialogs, the side panel and a row that starts to need you ease in (off with *Animations: none* or the system's Reduce motion).
- *Follow the system* (Settings › Appearance › Theme, Get started's *Match the system*): a light theme while macOS is light, a dark one while it's dark, each your pick.
- *Simple row* (Settings › Appearance › Sidebar rows, off by default): a workspace's row is its name and one next-step chip; the other marks show on hover.
- Laki's own theme pair, *Laki* and *Laki Light* (the mark's orange as the accent), first in Get started's themes; the default theme is unchanged.
- Empty pages show what they will hold: faint sample rows on Schedule, Workflows, Notes and My Desk; the Reader's empty chat offers three prompts that fill the box.
- Every turn that changed files is kept, across restarts: dots under an agent's tab, each with *Show its changes*, *Rewind files to before it…* (itself undoable) and *New workspace from here*; Changes › *This turn* picks any of them. Settings › Git & worktrees › *Turns kept* (50).
- The Reader shows when each message was sent and, under a finished answer, when it ended, how long the turn took and about what it cost (Settings › Appearance › *Times in the Reader*). Code blocks have *Copy*, and shell blocks *▷ Run*: the command is typed into the workspace's terminal and waits for your ⏎.
- *Terminals outlive the daemon* (Settings › Git & worktrees › In the background, experimental, off): new tabs' terminals run in a small process of their own, so a daemon that crashes or is restarted after an update finds agents and shells still running, their screens as they were. `laki stop --keep` leaves them too.
- Safer: an agent's `laki` calls carry its tab's own token, so a process it detaches (setsid, a background job) is still that agent's; a sandboxed Claude can't read the daemon's token.
- Accessibility: every button has a name for a screen reader, a status mark says its state in words, the side panel's tabs move with ← →, and a column's resize edge takes the arrow keys (Enter resets).
- Files copied into a new worktree (`.worktreeinclude`, *Copy ignored files*) are cloned where the disk can (APFS): no extra space until one is changed.
- Settings › Git › *Clone dependency folders*: node_modules, .venv and the like go into a new worktree as one clone (`.laki.json`'s `clone` names a repo's own); *Keep a spare worktree* has the next workspace's worktree ready before you ask.
- A branch behind its base shows *↓n* beside it in the status bar: *Update* merges the base in when that's clean, or asks the agent to when it conflicts; *Rebase* too. Nothing is fetched or pushed for you.
- *Archive if clean* counts a submodule's uncommitted work and ignored files that aren't rebuilt (not `node_modules`), and says what it would lose.
- Safer Ship: `gh pr create` always gets `--head` (and the base), the ship tab's git never runs a repo's fsmonitor program, a submodule whose `.git` was swapped is refused, and a host's commit is built from Laki's own tree as on this Mac.

## 0.47.0 · Nov 9, 2026

- A comment or review someone hid on GitHub no longer goes to the agent or shows in Laki's Review, and hiding one doesn't
  send its thread again.
- A cancelled CI check is its own state: grey, not *CI failing*, no *Fix CI*, and never green, so *Merge when green* waits
  for a re-run or a push. On GitLab a canceled job no longer reads as a pass.
- *Ship* refuses a workspace with a git repo inside it that its base branch and your checkout don't both have, and names
  it: a repo an agent made could run a program as you when the PR opens. A submodule they both have still ships.
- Settings › Appearance › Design › *Frosted*: a macOS look over any theme. The window is glass, the sidebar
  and the terminals float over your desktop as rounded panels, with capsule tabs, segmented controls and Mac menus.
  Two neutral themes made for it: Frosted and Frosted Light.
- Settings › Keys: any ⌘K command (*Ship*, *Check overlaps*, *Recording mode*, *Share live view*, a layout…) can get its own key.
  Search the list by name or by pressing a key, or show only the assigned ones; the palette shows each command's key.
- A turn that ends on an API error (overloaded, a 500, a dropped connection) says why, with *Continue* and *Dismiss*, in the
  Reader and Needs you; One next step offers it. Settings › General › *Continue after an API error by itself* (off) does it once, a minute later.
- Change a running Claude Code tab's permission mode without restarting it, mid-turn too: the chip on the Reader's box, or
  the tab's right click (*Ask*, *Accept edits*, *Plan*, *Bypass*).
- Text typed in an agent's Reader box and not sent stays: through switching tabs, closing the tab and ⇧⌘T, a restart or
  an archive. A tab with some shows *Draft*.
- Settings › Voice › *Remove filler words* (on): "um", "uh" and their like in other languages come out of what you dictate.
- `laki limits [--agent claude] [--json]`, and `laki_limits` for agents and Laki AI: how much of each Claude, Codex and
  Gemini plan is used and when it resets, so an agent can pick where to start long work.
- Settings › Git & worktrees › *Archive workspaces untouched for*: 3, 7, 14 or 30 days (off by default). Laki archives
  a worktree nobody has touched, with Undo, and never one with unsaved work, an agent or dev server running, a queued
  message, a pin or an Important mark.
- Settings › General › *Tell me when a turn runs longer than*: a notification (Open, Stop) and a phone push when an agent
  has been working on one turn for that long; time waiting on you doesn't count. Extensions and workflows get `turn.long`.

## 0.46.0 · Nov 9, 2026

- Security: a sandboxed agent's nested git repo can no longer run a program of its own through Laki's git (scans, diffs,
  Ship) or by adding a project. Uncommitted work inside a submodule no longer counts as a change in Laki.

- Settings › Resources › *Hidden browser pages*: a memory budget (off unless you turn it on). Over it, the oldest Browsers
  page you aren't on is unloaded and loads its address again when you open it. Never one playing, downloading, being
  inspected, or with typing or form edits; if every page is held, it says why.

- Settings › Agents & profiles shows how an agent's own terminal status (OSC 7501) compares with its hooks. Only counted
  for now: what a tab shows still comes from hooks.

- Settings › Voice › *Word fixes* (Cloud): a line each, what it writes → what you meant (`lucky → Laki`), so
  dictated prompts keep your repo, model and CLI names; the bar says what it changed.

- A fork with several GitHub remotes (`origin` and `upstream`): `#` in a prompt lists every repo's open PRs and
  issues, each with its `owner/repo`, so upstream's #42 is never your fork's #42. Starting upstream's PR on a branch
  your fork has too gets its own branch (`acme/feature`).

- Workflows: *Pause after this block* on a run's page (`laki flow pause <run>`). The block it's on finishes, the run
  parks before the next one (no next block, try again or archive), and *Resume* goes on from there, even after a
  restart.

- GitLab merge requests through `glab`: a project on gitlab.com (or a GitLab of yours glab is signed in to) shows its
  MR (`!12`) with its pipeline's jobs as checks; Ship opens one, and merge, approve, close, draft and issues (`--issue
  12`, the `#` list) go through glab. Review threads and the PR switches are GitHub's only for now.

- Workflows and extensions start on events from outside: `issue.labeled` (someone labels a GitHub issue) and
  `webhook` (a POST from GitHub, Linear, a CI job…, its signature checked; Settings › Tunnels › *Webhooks*, *Expose to
  the internet* through Cloudflare or Tailscale Funnel). A new template: *Issue labelled → a workspace with an agent*.

- Cloud workspaces are out of Experimental: *In a codespace* on the new-workspace page for any project on GitHub,
  each machine type with its cores, memory, disk and about its price an hour, a missing gh scope said up front with
  the command to copy, and your `.worktreeinclude` files (an `.env`) copied in before setup. Settings › General ›
  *Cloud workspaces* turns it off.

- Gemini CLI's quota in the plan-limit ring: each model's quota with its reset, read with Gemini CLI's own Google
  sign-in (nothing written to it), the models your Gemini tabs use first. Settings › Appearance › *Gemini CLI plan limits*.

- *Continue in Codex / Claude Code* brings the chat's pictures and files along: the screenshots you pasted and the
  files you pointed it at are copied beside the handover, and the next agent is told to open them first.

- ⇧⌘T reopens the tab you closed, the way a browser does: an agent's chat resumed, a shell in its folder.
  The tab bar's + menu lists the last 10 (File › *Reopen Closed Tab*), and ⌘W's note says how to bring it back.

- The Reader can hide tool calls: Settings › Appearance › *Tool calls in the Reader*: *Hide successful* (steps that all
  worked fold to one line; a failed one still shows) or *Final answer only*. *Scroll to latest when sending* can be
  turned off to stay where you were reading.
- Settings › Keys › *Send with*: ⏎ or ⌘⏎ sends in the Reader and every chat box.
- `/clear` in a Claude Code tab keeps the earlier chat in the Reader above a *New session* line. A prompt you stopped
  before any answer offers *Edit and resend*.
- While Claude Code waits out a rate limit or an overloaded server, the Reader and the tab say so: its try, the wait
  left, why.
- When Claude Code asks several questions at once, ← and → go between them on the Reader's and Needs you's cards.
- In Reader view an agent's question shows once, on the Reader's card (with a permission ask's tool and command), not also on the bar under it.
- The status bar's Background tasks card: *Clear* hides the finished ones, and a finished one's *Run again* (on hover) asks the agent to run it again.
- An open artifact (HTML, Markdown, a picture) updates by itself when its file changes.
- Settings shows *new* by sections with settings you haven't seen since the last version, and on those settings.
- The sidebar filter keeps one project or several (Shift-click) in view.
- Hovering a picture's full path in a terminal (a screenshot in `/tmp`, a scratchpad) shows it, anywhere on this Mac.
- Important alerts: links open in your browser, Markdown shows as such, and one that only tells you something closes
  once you look at the tab it came from. Agents and Laki AI send them only when you ask (Settings › AI › *Important
  alerts on its own* to let Laki AI decide).
- Fixed: hovering a floating bubble after using the notch could show a cut-off session list under its card.

- The archive, delete and close asks show a workspace's PR in its state's color, as the sidebar does: merged purple,
  closed red, draft gray, open green. The status bar's PR number is purple once merged and red once closed.
- Archiving a cloud workspace says its codespace keeps your uncommitted files and unpushed commits only until GitHub
  deletes the stopped codespace (30 days by default).
- Fixed: the cost meter and today's spend counted a Claude answer twice when a subagent wrote between its blocks.

- A managed policy also holds for tabs made before it: one it refuses (an agent turned off, *Bypass permissions* when
  approvals are required) doesn't start again after a restart, a wake or Enter.

- Shared tabs and phone pushes mask more secrets: Stripe, Google, npm and Hugging Face keys, private keys, a
  password in a URL, and `NAME=value` lines whose name says secret, token, password or API key.

- A `laki-ui` copy button in an agent's answer that would copy something other than what the block shows asks first,
  with the text it would copy.

- After Laki's daemon restarts (an update, *Update when idle*, a crash) or a tab wakes from sleep, a Claude Code tab
  whose dev server, watcher or background subagent that stopped is told so once it's back, by name, instead of waiting
  for output that never comes.

- *Sandbox* for Claude Code and Codex profiles (Settings › Agents & profiles, 🔒 on the new-workspace page, `laki preset
  set <name> --sandbox`): the agent runs in its own sandbox, its commands writing only in the worktree and what `git
  commit` writes in the repo's git folder (never its hooks or config), so one left alone can't touch the rest of your Mac. Codex keeps its network; Claude Code runs `laki`
  outside it. Not with *Bypass permissions*, which turns the sandbox off. What a sandboxed agent starts is sandboxed
  too, and it can't open a terminal, run a Run ▾ action or type into a terminal, so nothing of its runs outside it.

- Claude Code waits less on Laki: its hooks before and after each tool call run in the background, so a tool call no
  longer waits for Laki's hook to start twice (about 0.1 s to 0.4 s each, more on a busy Mac). A tab started while an
  extension's tool gate is on still waits on it, as the gate may answer.

- Background tasks in the status bar: *3 running* while a Claude Code tab of the workspace has a dev server, a test run
  or a background subagent going, in a terminal or the Reader; a click lists them with *Output* and *Stop*, and the
  finished ones (*Done*, *n finished*).

- Settings › General › Updates: the update delay is a row of day buttons (None, 1d … 30d), and the section lays out
  cleanly in a narrow window.

- Fewer gh calls: a PR that hasn't changed and has nothing running is checked every 10 minutes instead of every minute
  (merged or closed ones every 30), and the background checks pause while GitHub's quota is nearly spent, so your own
  gh and extensions keep working. A turn's end, a push or Refresh still checks at once.
- Extensions' logs and Runs say how many times each run called gh (`gh 3×`); a run turned away by GitHub's rate limit
  gets a line with Laki's own gh calls this hour. Laki's log counts its own each hour.

- Agents can no longer move a tab to another of your accounts, remove an account, or change which account new tabs
  use, Auto fallback or MCP Apps: those stay yours.
- MCP Apps leave alone a server you turned off in Claude for that folder, and start a server only for a call Claude ran.

## 0.45.0 · Nov 5, 2026

- `laki notice "<text>" --to <session>` (MCP's `laki_notice`): a card at the bottom right of Laki's window, over
  whatever page is open, until you close it; *Open* goes to the session it names, and `--choice` waits for your pick as
  `laki alert` does. For news that belongs in Laki rather than over every app, such as one agent telling you about
  another session.
- Merging a PR says plainly what it comes to, as Delete does: a line on top (*Checks pass, no conflicts* in green, *No
  checks ran on it* or *A review is required first* in amber, conflicts or failing checks in red), its checks, review
  and conflicts in their colors, its size as green and red. A PR without checks no longer says *checks pass* on its
  *Merge* step.
- A PR's ⋯ says *Convert to draft*, as GitHub does. Copy path keeps its name beside a long path. The Terminal/Reader
  switch, and Reader view itself, no longer show over the full review.
- Auto fallback: in Settings › Agents & profiles, number two or more of an agent's accounts, and a Claude Code or Codex
  tab at its plan limit restarts on the next one (its chat resumes there) and goes on, instead of waiting for the
  reset. A workflow step at its limit goes on with it.
- When the API says the installed Claude Code is too old for a model, the turn says so in words (the version it
  needs), that model leaves the model menus, and the new-workspace page warns on it, with *Update Claude Code*.
- Archive a scheduled task instead of deleting it: it leaves the list and never runs; *Archived* at the bottom of the
  page restores it as it was, or deletes it permanently. The toast has Undo; `laki schedule archive|restore <id>`.
- Change a worktree's base from Changes: click the branch after *changed vs* and pick another (local or origin's), for
  a base that was deleted or wrong. The diff, its size and later compares use it; the worktree and its PR stay.
- Reader view shows *Subagents · n* and *Background · n* over its box while a Claude Code chat has them running; a
  click lists them, each with *Show output* and *Stop* (it asks the agent to stop it).
- MCP Apps in Reader view: a Claude Code tool call whose MCP server has an app for it shows the app under the call.
  Its links, tool calls and messages ask you first; Settings › Appearance turns it off.
- An agent can answer with a small `laki-ui` block (a table, stats, a checklist, choices) that Reader view draws with
  Laki's own controls; a choice's button sends your pick back to it.
- Mark what matters as important, and it comes as a card at the bottom right, over every app and Space, until you
  close it, instead of a notification: a workspace (⋯ › Workspace › *Important: cards on screen*: its agents' asks,
  with the change's diff and a button per choice, and their finishes), a timer (*Important* as you start it, or its
  menu), a reminder (Calendar's *Important*, `laki remind … --important`, or ask Laki AI). Everything else notifies as
  before; several cards stack, with *Close all*. The Timer menu has *Important timer…*, and Laki AI sets important
  timers and reminders when you say so.
- Ask an agent to show you an important alert ("ask me this with a Laki alert"): `laki alert "<question>" --choice A
  --choice B` puts the question on a card over every app, and your pick goes back to the agent.
- An agent can no longer change Run ▾'s actions, prompt templates, the PR switches' prompts and trusted review bots,
  or which files new worktrees copy (as with a project's own), nor update Laki when idle while *Check for updates* is
  off or an *Update delay* is set.
- The floating bubbles' card and reply window offer no Yes on a permission ask too long to show whole (or with an
  invisible character), as notifications already do: you answer it in the tab.
- Delete and Archive say plainly what it comes to: *Safe to delete* in green when its PR is merged or it has nothing of
  its own, *Mind* in amber (commits not pushed, a PR not merged, agents at work), *Check first* in red when
  uncommitted files would be lost; each line's icon in its color, and the PR's state as a pill (Merged, Open, Draft).
- In Reader view's box, `@` picks one of your other workspaces or projects; the message goes with a line saying
  what it is (folder, branch, agents) and how the agent can reach it. Context only: nothing starts by itself.
- A scheduled task can run in *A new workspace, then the same one each run*: its first run makes the worktree, the
  rest go there. Tasks that share a workspace pick *Continue* (its agent gets the prompt) or *Start fresh* (a new agent
  tab each run).
- A queued workflow run has *Run First*: it takes the workflow's next free slot, ahead of the others waiting,
  without stopping any or raising *Runs at once*.
- Before you approve an edit, see it: when Claude asks to edit or write a file, Reader view, the sidebar's Needs you
  card and the floating bubbles' notch card show the change in red and green (the first lines, *Expand* for the rest),
  the bar under the terminal a *+N −M* chip that opens it, and the notification its counts.
- Reader view folds a long message of yours (a pasted log) to 10 lines under a fade: *Show more* opens it.
- The floating bubbles can live in the notch: Settings › Appearance › Floating bubbles › *Where* › *Notch* shows a
  pill at the top of the screen that opens into a card when an agent asks (answer there) or finishes (reply there,
  or open its changes).
- Reply to an agent from the floating bubbles: right-click a circle (or ⌥-click it) for a small reply window with its
  last answer; a waiting one shows its options as buttons.
- Claude's permission asks say what it wants to do: the tool and its command, file or address show on the ask bar,
  in the notification (with *Always: <rule>* for its don't-ask-again choice), on the floating bubbles' card and in
  phone pushes (tokens masked). One too long for the notification is cut with … there and gets no buttons (as one
  with an invisible or right-to-left character): you answer it in the tab.
- Needs you puts what just finished first: done agents newest first, and ones done more than 30 minutes ago fold
  under *Earlier*, dimmed, with *Seen all* (Settings › Needs you sets how long, or never). Each card has a chevron to
  show or hide its detail; the rest of the card always opens the tab. ⌘J and the floating bubbles take older finishes
  last too.
- When an agent's hooks don't reach Laki (Claude Code, Gemini, OpenCode), its tab says so a couple of minutes after a
  prompt, with the likely cause (`"disableAllHooks": true` in a settings file, a profile's own `--settings`,
  `CLAUDE_CONFIG_DIR`, a moved app) to look at. Settings › Agents & profiles says when each agent's hooks were last heard,
  and the first-run checks try Laki's hook command.
- Claude Code tabs read Claude's own status line: the context meter knows each chat's real window (200K or 1M), and
  the plan limits ring takes Claude's numbers instead of asking Anthropic while a tab is busy. Your own status line
  shows as before. Settings › Appearance › *Read Claude's status line* (on).
- An agent's command for a new terminal tab is refused when it hides its end: blank-looking characters (no-break
  spaces, Hangul fillers, the braille blank), blank lines, or more lines than the approval shows.
- Menus open and close at once: a right click no longer redraws the whole window, and a theme's look no longer slows
  every change on screen (only the look you use is matched).
- Brainstorms draw their mind map and diagrams as Laki's own diagrams (edit them as in a spec) instead of mermaid
  blocks.
- The Review tab shows for a workspace with an open PR and no changes of its own (someone else's PR you review); it and
  Changes open on the PR's diff, and the Review tab reads it again as the PR gets new commits.
- A brainstorm with long files no longer slows Laki down: once a spec or note had been open, every change on screen
  restyled the whole window (90 ms each, the app nearly stuck); now under a millisecond.
- Plan limits are checked less often (Claude's every 7.5 minutes), and when a server asks Laki to wait, the popup keeps
  the last numbers and says when it checks again instead of going blank.
- Linked tickets: a project's *Ticket* script (Linear, Jira or any CLI) prints each workspace's ticket; its key and
  status show on the workspace's row, its title on the Board and the hover card.
- A managed policy for teams: an admin can lock settings, turn off remote access, require approvals and pick the
  agents, through MDM or a policy file (the guide's *Managed policy*). Settings says what's managed.
- The new-workspace page's model menu lists the models Claude Code and Codex say they have (a gateway's or custom
  ones too), each with its own efforts, instead of a fixed list.
- *Update when idle* (Settings › Updates): Laki waits until no agent works or asks you, then updates and restarts,
  and restarts its daemon once all are idle. Agents can ask for it too: `laki update --when-idle`.
- Archive a project you're done with (its ⋯ › *Archive project…*): it leaves the sidebar, the pickers and ⌘K, its
  agents sleep and its history stays; Settings › *Archived projects* brings it back with one click.
- Drop a folder on Laki's Dock icon to add it as a project (or open it, if it's one already), even when Laki isn't
  running.
- The prompt box's `#` list shows who is assigned to each issue and the PRs that close it (open, draft, merged or
  closed), so you don't start work someone already has.
- A scheduled task can run at several times: `weekdays at 9am; fri at 4pm` (or *and* before the next days). The
  calendar and *Next runs* show all of them; a time two of them share runs once.
- Settings › General › Updates: *Update delay*'s menu is its usual size again, not as tall as the words beside it.
- Review fixes: Claude's status line runs a project's own from its folder only, never a worktree's; a notification's
  or the bubbles' Yes is left out for a no-break space or a line separator too, as for the other invisible
  characters; `laki alert` drops invisible characters and takes 5 a minute from each tab; an agent can't mark a
  workspace important; a managed policy's `remote: false` also turns off public addresses and shared tabs, and its
  `agents` covers a command tab that starts one; the model menus ask an agent that said none, or failed, again after
  5 minutes, not a day later or at every menu; a *same workspace* scheduled task edited while its first run makes the
  workspace keeps it.
- A picture's name in a terminal (`1-sessions-index.png`) shows it on hover, and opens on ⌘-click, when it's in the
  workspace's storage folder too, not only its worktree: the screenshots agents keep there.

## 0.44.0 · Nov 4, 2026

- No extensions come with Laki any more: *Links* and *My PRs* are gone (one you turned on goes too). Make your own
  from a starter (Settings › Extensions › *New ▾*) or ask Laki AI for one like them.
- Settings › Remote access with a PIN: *Copy all* puts the link and the PIN in one message to send; the link and the
  PIN each still copy alone.
- Safer with agents: they can't set *When everything is done* (sleep, lock or shut down), the Done check, Recording
  mode (or what it hides), *Guess my next prompt*, keep awake, how long files are kept, updates or the background
  picture, reset the interface, nor import worktrees; a tab's turns come only from its own agent (a key
  of its own each start), and deleting an imported worktree never removes a folder git doesn't call its worktree.
- An agent's profile change no longer has *Allow* on its notification (open Laki to see what changes), and an
  agent's command has *Run it* there only when it's one short line; one with hidden characters (direction, zero-width,
  controls) is refused.
- Big specs and brainstorms open at once: charts, mind maps, diagrams and prototypes are drawn as you scroll to them,
  and the app stays responsive meanwhile (a brainstorm of 56 charts froze it for about 40 seconds). Laki AI's chat and
  the Reader no longer draw every message again as you type or as an agent writes.

## 0.43.0 · Nov 3, 2026

- *Usage* (the plan ring's popup › *By day and model*, ⌘K): tokens and ≈ cost a day for the last 7, 30 or 90 days,
  by agent and model, from Laki's Claude Code and Codex tabs.
- A PR's ⋯ › *Mark as draft* (it went ready too early) or *Ready for review*; `laki pr . --draft` / `--ready`, and
  agents may for their own workspace's PR.
- The side panel's *Commits* tab: what the branch adds over its base, each pushed or not, a click for its diff.
- Scheduled tasks and Workflows in groups: drag rows onto a group, fold it, ⌘-click or ⇧-click to pick several and
  turn them on or off or move them. A workflow keeps its group in its file (`group: Release`).
- A ```` ```diff ```` block in an agent's or Laki AI's answer is drawn as a red and green diff, marked *Proposal*.
- Extensions can see every tool call Claude makes (`tool.call`), and a gate `"tool"` can refuse one or change its
  input (Claude then asks you); 3 seconds at most, then it goes.
- A workspace another agent started says *Created by @lead* in its tab bar (a click goes to that tab), in Info and in
  `laki ls`; when it waits on a question, the asking tab shows it with its buttons, so you answer it there.
- Font pickers (interface, sidebar, project names, terminal) show each font in its own typeface, with a filter.
- *Empty projects* (Settings › Appearance › Sidebar rows, or a right click › Show): off hides projects with no
  workspace to show.
- A workspace you named (a rename, or the name typed as you made it) keeps its name: agents no longer rename it unless
  you ask them to, and a Browsers page's title doesn't either.

- Settings › Updates › *Update delay*: offer a release only once it's 1, 3, 7, 14 or 30 days old; *Skip the delay once*
  lets one in now.
- `laki browser … --expect-url /login`: a click or fill meant for one page is refused, nothing done, on any other.
- The new-workspace page remembers the effort you last picked for each model: pick Opus again and its usual effort
  comes back.
- A ? beside settings that assume agent know-how (Done check, Collision radar, permission modes, Merge when green…)
  opens a card: what it does, when to turn it on, what it costs. Laki AI can quote it.
- Side chat (a tab's right click, the right panel): ask about what an agent is doing while it works; a copy of its chat
  answers, its own stays clean, and *Send to main chat* passes an answer on.
- Prompt history: ↑ in an empty prompt box (or ⌥↑) searches every prompt you've sent; a pick fills the box to edit.
- Recording mode (⌘K, the menu bar): workspaces and projects marked *Private* disappear from the sidebar, Board, bubbles,
  counts, notifications and phone pushes while they keep running.
- A project's ⋯ › *Import chats…*: Claude Code and Codex chats run in the project from a plain terminal open as tabs
  that resume them.
- Settings › Appearance › *Background image*: a picture behind the sidebar and terminals, in any theme, with Dim and Blur.
- A group's *Edit…* sets more defaults for a new workspace there: where it's made (worktree, no setup, the project's
  folder), permission mode, model, effort and base branch.
- Laki AI's *Back to the top* button no longer covers the send button.
- A PR menu's *Approve…* is green, as *Remove* is red.
- A sidebar row's PR marks (its avatar, checks, state) no longer vanish when GitHub turns gh away for a while (its
  rate limit, the network): the last PR stays shown. Branches with no PR are asked every 5 minutes, not every minute, and
  a rate limit pauses the scans 5 minutes, so Laki spends less of your GitHub quota. PR authors' pictures are kept a day,
  and one that fails to load is tried again instead of staying hidden.

## 0.42.0 · Nov 3, 2026

- When everything is done (Settings › Git & worktrees): sleep, lock or shut down the Mac once every agent, workflow run
  and scheduled task that was going is done, after a minute's countdown you can cancel. Once, then it's off again.
- Each turn's changes: under a Claude Code or Codex turn that changed files, the Reader shows *Edited 3 files +42 −7*,
  *Review* (Changes › *This turn*) and *Undo* (the files back as they were before the turn).
- Continue in Codex / Claude Code (a tab's right click): the other agent takes over in the same worktree, with a
  handover of the chat and the changes so far.
- `laki secret "Stripe key"`: an agent asks you for a token on a masked card under its tab and gets only a 0600 file's
  path (gone after 24 hours), so the value never goes into its chat.
- Guess my next prompt (Settings › AI, off): as a turn ends, the Reader's empty box shows what you'd likely send next;
  Tab takes it.
- A project's ⋯ › *Import worktrees…*: worktrees made outside Laki become workspaces.
- Changes and the Review tab list files as a tree by folder, or as a list.
- A tab and its row say *Compacting…* while Claude Code compacts a long chat.

- Scheduled tasks: a new workspace each run can skip the project's setup script (Where › *no setup*, `laki schedule add
  --no-setup`).
- Changes, Review and Revert read every file's name when your git config sets `diff.mnemonicPrefix` or `diff.noprefix`.
- `laki new --tab` takes a profile whose name has a space, and refuses `--at` / `--after-limit` (its tabs start now).
- opencode's model is checked with your Settings, project and profile env, so a provider set up there isn't refused.
- Menu shortcuts are no longer cut short; ⌘S in a spec says *saved* only once it is.
- An agent's command longer than the dialog can show is refused, never shown cut short.

## 0.41.0 · Nov 2, 2026

- Specs & Brainstorms: ⌘S saves at once; a width button (normal, wide, full); Esc no longer closes the page (Board's
  neither). The brainstorm chat types without lag and takes more messages while Laki AI answers (sent together after).
- Spell check: right-click a red-underlined word in a spec, a note or any text box for suggestions and *Learn*.
- Diagrams: every toolbar button clicks (the window's title bar took some), the toolbar clears the window's buttons,
  Esc no longer closes the editor, and *Close* asks before dropping unsaved changes; ⌘S saves.
- Overlaps (Collision radar) are off by default: a worktree's ⋯ › Workspace › *Check overlaps…* looks once, in a dialog.
  Settings › Git & worktrees turns the automatic scan back on.
- `laki new --tab codex --tab "npm run dev"`: more agents or commands in a new workspace at once. An agent's command
  tab asks you first instead of being refused; the orchestrate skill knows both.
- OpenCode models: Laki checks the name against `opencode models` and refuses one OpenCode doesn't know (it would have
  started on its last used model, saying nothing), naming the close ones.
- The Needs you card opens its tab from anywhere on it. Long menu hints (a path) give way to the label. The status
  bar's *linked PR* says plainly what it means. A numbered list typed into Codex's prompt no longer shows as a question.
- Security: another agent's messages queue instead of typing into a running turn; `.fileloc`, `.inetloc` and
  `.webloc` files are shown in Finder, not opened.

## 0.40.0 · Nov 1, 2026

- Audio and video play in Laki: the file preview and the Artifacts viewer get a player (up to 25 MB). A file Laki can't
  show gets a card with *Open*, *Open in editor* and *Show in Finder* instead of a bare extension.
- Send into the running turn: what you send a working Claude or Codex agent (Send later, the Reader's box, a reply, a
  review comment) goes in at once and it reads it mid-turn, instead of waiting in the queue. A profile's switch turns
  it off; Laki's own messages (PR fixes, workflows) still wait for the turn to end.
- The `/` menu in prompt boxes lists the agent's own commands and skills under your templates (Claude Code's, your
  project's `.claude`, Laki's `/laki:…`; Codex's prompts and skills).
- *Specs & brainstorms* skill (Settings › Agent skill): an agent brainstorms with you one question at a time, offers
  approaches, plays the design back and writes it into Laki as a spec or brainstorm for you to approve. Laki AI's
  brainstorm chats work the same way. `laki plan` lists, reads and writes specs and brainstorms.
- Project settings › *Applicable for Workflows* (off by default): only then does a workspace's menu offer *Run workflow*.
- Settings › Terminal › *Inset panes*: each pane a rounded card with a margin around it.
- Appearance › *High contrast mode* (off by default): hints, labels and lines nearly as strong as the text, and the
  accent as text made to read at 7:1, in every theme.
- Project names in the sidebar take the theme's accent color in every theme, but the few whose look draws the
  project row as a band of its own (Appearance › Project names › Color: the theme's, or each project's own).
- With the status bar hidden, Laki AI's button minimizes to a small *AI* pill in its corner.
- Deleting a project's last workspace keeps you on Projects, with the empty view, instead of jumping to Browsers.
- A picture's name in an agent's answer (`og.png`) previews on hover when the repo has exactly one file of that name;
  Claude and Codex are asked to write paths from the workspace's root.
- Electron 45.2.1 (Chromium and V8 security fixes for every page Laki shows).

## 0.39.0 · Nov 1, 2026

- A workspace's right click is shorter: *Workspace ›* holds Rename, Info, the copies (branch, path), Mute, Remind me,
  the pins, Logs and *Show ›*; Archive shows once, at the bottom. A double-click on a row renames it.
- Sidebar rows in every style use their whole width: the ⋯ grows in as you rest on a row, and the marks slide left.
- Closing a tab, or archiving or deleting the workspace you're on, leaves you on the next one, not the first.
- Calendar's *+ Reminder* is a dialog that takes words (*tomorrow at 9am*, *in 30m*) and repeats (*every weekday at
  9:30*, *mondays at 10am*): a reminder that rings each time, shown at every time; `laki remind` and Laki AI take them too.
- A file path in a terminal (`src/app.ts:42`) is a link: ⌘-click opens Laki's preview at that line, ⌘⌥-click your
  editor (Settings › Terminal swaps them).
- Text selected in a terminal, ⌥ held: the pill offers a new workspace, a new agent tab or Laki AI with it.
- Browsers: a camera button takes what's in sight or the whole page, copied or saved in Downloads.
- A row's hover card says how many files changed, new and deleted ones too; resting on the status bar's PR shows its card.
- A diff's +added −deleted is green and red in tooltips (the Review tab's, the status bar's).
- Long pages (Settings, Help, Calendar…) get a ↑ back to the top; a terminal scrolled up keeps ↓ to the newest in sight.
- Laki AI says where a setting is, with a link that opens it lit; the line under its box opens Settings › AI; Ask later
  works with an empty box; its earlier chats keep their order as you open one.
- The mic's ⌄ has *Voice settings…*; a project page's *Specs & Brainstorms* tab; the project color picker lines up.

## 0.38.0 · Oct 31, 2026

- One next step moved into the ⋯ menus (the toolbar's, a row's, its right click: first there; ⌘G still does it), and
  the toolbar has its buttons back: Layout, Full screen, Open in, Info, Preview, the panel, Ship, Commands.
- Sidebar rows: a right click › *Show ›*, or Settings › Appearance › *Sidebar rows*, turns each mark on or off: the
  next step's chip (off now), the PR, its author's picture, ✓, ✓✓, 👀, conflicts, failing checks, overlaps, the plan,
  the diff size.
- Archive asks first, saying what goes (the worktree, uncommitted changes) and what stays.
- Ship says *nothing to ship* when there's nothing to commit or push, and opens the PR on origin's repo when gh can't
  tell which (a fork with no `gh repo set-default`).
- A project's name can differ from its folder: its ⋯ › *Rename…*, or its page's Settings › *Name* (empty: the folder's).
- A project's color sits at the top of its ⋯, as a workspace's, and tints its head; *Sort workspaces* is a submenu.
- Reader view links web addresses in your messages and its steps, and one in backticks anywhere Markdown shows.
- A right click on a picture in a viewer (a link's hover card, its larger view, the file preview) copies it.
- Settings › Appearance › *Buttons and bars*: the Video, Meme and Timer buttons each on or off, and the status bar
  itself (off: its buttons at the sidebar's foot).

## 0.37.0 · Oct 31, 2026

- A long menu (a workspace's right click) uses the window's whole height and packs its rows before it scrolls, so
  *Delete workspace* at its end is in sight; *Run workflow* answers W again.
- A picture's hover card in a terminal opens it larger: click the picture or its ⤢.
- The status bar is always full width, under the sidebar too, on every page (the Appearance switch is gone); phones
  keep it under the main area.
- Done check: tick a project's lint, test and format scripts (its settings › *Done check*), and a second agent's review,
  and they run as each agent's turn ends having changed files. A failure goes back to the agent with its output, a
  strip under the terminal shows each step, and the notification says *done and checked*. The scripts run as you, on
  whatever the agent changed; the reviewer gets no tools and none of your MCP servers.
- Reader view: a *Terminal | Reader* switch on each Claude Code and Codex tab shows its chat as a conversation, its
  tool calls folded, with buttons for its questions and a box to reply; phones open in it.
- One next step: the toolbar's first button is what the workspace needs from you now (answer, fix CI, resolve
  conflicts, merge, review changes, ship, archive), ⌘G, and each sidebar row says it too. The other toolbar buttons
  moved into its ⋯; their keys still work.
- The agent's plan, live: Claude Code's and Codex's own to-do lists show under the tab as they work, the step under way
  in bold and *2/5* on the sidebar row; a plan Claude asks you to approve is a card you can edit and send back.
- Collision radar: two worktrees that change the same lines (or a base that changed them since one branched) get an
  orange ⇄ on their rows, with the files and lines; open the other, tell either agent, or ask it to merge the base in.
  Settings › Git & worktrees turns it off.
- A Claude tab no longer flashes *Needs you* while subagents it started in the background still work (a code review's reviewers): it stays working until they're done.
- The ✕ on an agent's card under its terminal, and on the Done check's strip, is a full-size button again: it was squeezed to a sliver.
- New worktrees are ready sooner in a big repo: git writes their files with every CPU core (unless your git config sets
  `checkout.workers`), on SSH hosts too.
- A scheduled task that makes a new workspace each run can start it off another branch (a release branch, develop):
  the form's base chip, `laki schedule add --base`. A branch gone by then fails that run, saying so.
- Send as you stop talking (Settings › Voice, Cloud): letting go of Fn, or the mic's stop, sends what you said to the
  prompt box or the idle agent you're talking to; Esc still drops it.
- `laki browser` says what a click, a fill or an open did: the page it moved to, a popup or a link off localhost it
  refused, the page's console errors, and the lines of text added and gone (or *(no changes)*).

## 0.36.0 · Oct 31, 2026

- Settings › General › Storage's *Delete files after* is *Never* unless you pick a time (0.35 deleted after 90 days).
- Safer with agents: a caller can't move the daemon's clock any more (a date years ahead would have tidied every
  storage folder at once); an agent can't remove a workspace's kept links or change what Open in editor runs; a profile
  change an agent asks for shows in full.
- *Review a PR…* is gone from a project's + and ⋯ and ⌘K: Changes' *PR #n* shows any attached PR's changes, yours
  or not (`laki new --pr` still checks one out).
- Agents talk by name: `laki name backend` in an agent's tab makes it `@backend` for every other agent (`laki agents`
  lists them), `laki ask @backend "…"` asks it and prints its reply, `laki send @backend` tells it something (MCP's
  `laki_name`, `laki_ask_agent`). Another workspace's agent: Laki asks you first, as before.
- A terminal tab's scroll button (on hover, top right): to the top of what scrolled away, then back to the end.
- The floating Laki AI button keeps to the terminals' corner: the side panel's and the file preview's last rows show.
- ⌘F in Changes and the Review tab opens the folded files that match.
- A rail pin takes an icon or emoji of its own (its right click › *Rail icon*), a terminal's too.
- Custom CSS wins over Appearance › Project names (`.project-name { font-size: 30px }` works; the head grows with it).
- Settings: a group inside a group (Appearance › Sidebar › Project names) is a card of its own.
- A GitHub link's card shows while an agent's screen keeps redrawing (Claude's and Codex's spinners started its wait over).
- Settings › Appearance › Design: how the window's parts sit together (Classic, Sections, Cards, Inset, Tiles, Soft),
  over any theme; a theme's own painted bars and selected tab still win.
- Pages (Settings, Help, Scheduled tasks, Workflows, Specs…): even titles, bigger and more colorful lists, *Pages size*
  in Appearance, and ⌘± / ⌘0 per page.
- Notes and Laki AI hide their lists from a header button; Terminals and Browsers keep their own sidebar width and
  fold to a strip on either side; the Review tab's files list folds to the left.
- ⌘-click or ⌘⏎ on an item of the tab bar's + menu: always a tab of its own.
- Themes read better: hints and status colors at 4.5:1 everywhere, no faded marks, a diff's +/− clear, fixes for
  Pocket, Quest, Transit, Diner, Luna, Starship, Aqua, Cassette, Workshop and Riso; the window's blur follows a light or
  dark theme.
- Menus say what each item does in a tooltip beside the menu.

## 0.35.0 · Oct 29, 2026

- Settings › Appearance › Interface: one *Text size* (9–16) for tabs, menus, dropdowns, the status bar and tooltips, and
  the font: Laki's own, the developer fonts (the terminal's) or any on your Mac, with a live preview. *Sidebar*: its own font, the project names' font, sizes 9
  and 10, rows set out like the terminal's, and a preview.
- *Full-width status bar* (Appearance › Interface): one bar under the sidebar too, on every page (the sidebar's bottom
  buttons first, with their words, AI and Settings at its end; the workspace's branch, ports and PR only on the
  workspace), as Zed's.
- Custom CSS has a guide: the variables worth changing (in this theme's colors), where things are, examples to add.
- Settings › General › Storage: how much it holds, *Show in Finder*, and *Delete files after* 7–180 days, a year or
  never (90 by default; only the workspaces' own folders).
- Links agents publish live in one hidden file per workspace instead of `.url` files (old ones move in); a right click
  in the Artifacts strip removes one. HTML in Files › Artifacts opens as a page (*Source* for its text).
- `laki show "<text>" --open <folder|file|url>`: an agent puts a card under its tab with buttons you click (Finder, the
  file's app, the browser). Claude and Codex are told about it.
- A workspace's ⋯: *Rename with AI* (its agent names it from its PR), and its PR's actions in one *PR #n ›* submenu,
  as on the status bar PR's right click, with *Detach PR #n* in both (any PR, kept off until you attach it again;
  `laki pr . --detach`).
- *Review a PR…* (a project's + and ⋯, ⌘K): any PR, yours or not, in a workspace of its own on the Review tab, no agent.
- `laki preset ls|add|set|on|off|rm`: agent profiles from the command line (an agent's change asks you first).
- ⇧⌘F filters the sidebar, its box focused (Settings › Keys).
- Laki AI and agents' `laki new` put a new workspace in the group its task belongs to by what the groups' names mean (a
  PR review in *On review*, a spike in *POC*), or in none when none plainly fits.
- A right click on a done bubble marks it seen. Needs you's *Review* only when there are changes to look at, and the
  bars show no per-workspace extension where there's no workspace (a terminal).
- Select text in a terminal and *Reply*: the quote and your words go to the agent (⏎ into its prompt, ⌘⏎ sent); from a
  shell, to the workspace's agent.
- Hover a GitHub PR or issue link in a terminal for its card (title, state, author, size), or a picture's path or link
  (the workspace's, a pasted screenshot, the web's) to see it.
- *Keep the Mac awake while agents work* (Settings › Git & worktrees, off by default): no sleep while an agent works or
  waits for you; the screen still sleeps.
- *Screenshot to Laki AI* is on by default (⌃⌥⌘S, and the menu bar's item with its keys): a part of the screen to Laki
  AI with the mic listening. Settings › Keys shows the global hotkeys too, and Help the keys you set, not the defaults.
- ⌥-click and ⌥-drag select in a terminal even where the app has the mouse (Claude Code's fullscreen mode, whose own
  double-click keeps the dot): ⌥-double-click `it.` and `it` is copied; the selection stays as the mouse moves, for ⌘C
  and *Reply*.

## 0.34.0 · Oct 29, 2026

- Send later's messages show under the tab they go to, each with its time left: *Send now*, *Edit*, *Cancel*.
- Changes and the Review tab: *Branch* / *Uncommitted* switch between everything against the base and only what isn't
  committed yet (its Revert goes back to the last commit); each remembers yours. `laki diff --uncommitted` too.
- Each project its own editor: the one you pick in *Open in* for a project's folder is ⌘E's there (Xcode for the iOS
  repo); Settings › Open in › *Per project*.
- The sidebar: more text and project name sizes, the space between rows and between projects, a project's row height;
  and *Custom CSS* (Settings › Appearance) for anything else.
- The *Orchestrator* skill (Settings › Agent skill) and `/laki:orchestrate` in Claude Code (`/laki-orchestrate` in OpenCode): one agent splits work across
  several, a workspace each, follows them up and brings their reports together.
- The CLI: `laki new` takes `--perm`, `--fast`, `--template`, `--action` and `--group`; `laki tab` a `--prompt`
  (with `--name`, `--model`, `--effort`, `--perm`, `--fast`): an agent in a workspace that exists, in one call.
- Fixed: an agent action from a workspace's right click (Run ›) when that workspace isn't the selected one did nothing.
- Fixed: OpenCode with a model (`--model openrouter/…`) exited at once on versions whose TUI refuses `-m`.
- Fixed: the *Restart to update* button filled half the status bar, and Settings › Updates' buttons grew with the text.
- Fixed: `laki new --link <pr>` put the flag into the prompt.
- A double-click in a terminal selects a word without the punctuation after it (`it.` is `it`).

## 0.33.0 · Oct 28, 2026

- A faster start after a restart: agents unused for longer than *Sleep idle agents after* (8 hours) stay asleep until you open
  them, type in them or send them something.
- ⌘K finds a workspace by its PR link pasted whole (a `/files` or `#comment` tail too).
- Development mode keeps what setup and teardown printed for the last 30 workspaces, deleted ones too: Settings ›
  General › Development › *Setup & teardown*.
- Artifacts: an HTML report reads the files beside it (its JSON) in Laki's viewer; *Open file* opens the file itself
  in your browser.
- The Simulator: an Android emulator Laki starts has no window of its own, the side panel is its screen (Settings ›
  Simulators › *Emulator window* brings it back); a floated device leaves the panel instead of showing twice; an
  Android screen about 3 times quicker (a JPEG from Android 14 on, two frames on their way).
- An Android emulator an agent starts no longer fills the status bar with its ports (5554, 5555, 8554, netsimd's).
- *New worktree, no setup* in the new-workspace page's where menu (it was *More* › *Skip the setup script*).
- ⌘F in Changes and the Review tab finds words in the diff.
- Select several workspaces in the sidebar (⌘-click, ⇧-click): archive, mute, move to a group or delete them at once,
  or drag them together.
- Laki AI: what you send while it answers waits over the box and goes as one message when the answer ends.
- Reply on a PR's conversation from the Review tab's GitHub side (*Comment*, posted as you).
- Security: when Laki AI changes what an extension runs, it stays on only if you asked in that extension's own chat;
  from any other chat it turns off until you look (0.32 kept it on).
- A drawing error shows a message with *Reload* instead of a blank window, and a crashed window reloads itself.
- The Board's failing checks and conflicts are red; the plan-limits ring hides until there is a reading; Get started
  waits for your first project; the achievements trophy shows from the first one.
- ⌘K: a page named as typed comes first (*Board*, *Laki AI*); the rail says *Workflows*.
- Empty To-dos and Specs say what they are for, with a button to start.
- *Check for updates* is on for everyone: one turned off before is on again, once.

## 0.32.0 · Oct 27, 2026

- Icons from Tabler, Lucide or Laki's own (Settings › Appearance › *Icons*, Tabler by default), with a line width and
  a size; the icon picker and extensions' icons follow it, and an icon you picked keeps its name in any pack.
- The new-workspace page in color: a heading that names the agent and project, tinted by the agent; the agent menu
  links to *Manage agents…* (Settings › Agents & profiles).
- A group's default agent: *New group…* and its settings pick a template and an agent; *+* in that group starts with it,
  and Laki AI's new workspaces in the group use it too.
- A new terminal tab opened from a shell (+, a split) starts in that shell's folder.
- Review: a line's number shows `+` on hover to comment; a comment goes to the PR or to an agent you pick (the
  arrow beside *Send*); every comment has a copy button. Changes has line numbers too, and the arrows that show more of
  the file around a change, in both the workspace's diff and a PR's.
- Every git action asks first: Merge and Approve show the PR's facts (checks, reviews, conflicts, size) like the
  delete question; Ship says what it commits and pushes; Revert asks each time; *Pull main* asks before it pulls.
- Laki AI knows the workspace you're in: its branch and base, the diff's size, the PR with its checks and reviews,
  ports and tabs.
- Laki AI sets up agent profiles ("add me 3 agents: …"), asking before it saves them.
- Extensions: one that's on stays on after you or Laki AI change it (an agent's change, or an MCP client's, still turns
  it off when what it runs changes); Network access always shows on its page, and says how to get it when it can't; the
  Data tab says data can come any way (a command, a file, a URL, a push); no *by Laki AI* tag; bots' GitHub pictures
  show, and pictures show in the new-task and AI windows too.
- PR descriptions and comments read GitHub's HTML as GitHub shows it: dependabot's *Release notes* and *Commits* fold
  open on a click, its lists and links are lists and links (no more raw tags); a repo's `.md` files too.
- Bird view is no longer experimental.
- Opening a workspace from outside the window (a bubble, a notification) scrolls the sidebar to it.
- Fixed: after adding a folder, the new-workspace page showed the previous project; switching away from a workspace
  you just made no longer jumps back to it.
- The floating bubbles' circles no longer pulse in step.

## 0.31.0 · Oct 26, 2026

- Extensions: one page to make, change and set one up. *New ▾ › With Laki AI…* opens a new extension's page with
  Laki AI's chat (its starters and examples, where you left off); once it's written the same page shows its preview,
  settings, data, runs, logs and files beside the chat, with *Undo*, *Try it live* and *Turn on* at the top. The
  separate studio is gone.
- An extension's page: *Places* draws a small Laki window with where it shows lit; *Auto* in its sizes; *Preview* and
  *Full view* say which is which (the full view drawn as the window it opens in); *On* / *Off* in its head; a
  per-workspace one shows the selected workspace's, no picker.
- Extensions: their own *Working hours* over Settings' (`always` too); *Show a tooltip* (or `"tip": false`); workspace
  facts (`"facts": ["pr", "changed_files", "diff", …]`: its PR, files, diff, commits, agents and ports, kept current,
  fetched again as they change); and a message to the workspace's agent (`{"send": …}`, `laki.send()`), asked first.
- Laki AI asks before it makes an extension (its data, its look, an icon or words, rich text), each answer drawn as it
  would look, and leaves short words beside icons out unless you ask.
- A new extension's page shows the UI kit (every element an extension can be made of, with samples); the prompt for
  another AI chat only while Laki AI is off.
- *Icon…* menus have *Emoji…*: a grid of common ones, found by a word.
- Calendar, Notes and To-dos are on for everyone (Settings › General › *Pages* turns them off), no longer experimental.
- Settings: `{{variables}}` stand out in explanations; *Needs you* has a heading like the others; Tunnels and Remote
  access link to each other as cards; *Find an extension* no longer floats over the list.
- Menus on Settings and Help stay inside the window at any text size (New ▾ in Extensions was cut off).

## 0.30.0 · Oct 25, 2026

- The Review tab is on for everyone (Settings › *Pull requests* › *Review tab* turns it off), no longer experimental.
- Review: the arrows by a change show more of the file around it, as on GitHub; pin files (p) to keep them at the top;
  a *PR* tab beside the comments with the pull request's description.
- On a phone: an extension's page puts its tabs in a ⋯ menu, the top bar's extensions are in the workspace's ⋯, and
  the screen to start an agent no longer slides under the tab bar.
- Settings: *Pull requests* sits after *Git & worktrees*; tab options (*Close tabs without asking*, *Progress on tabs*)
  moved to *Terminal* › *Panes and tabs*.
- About no longer links the security policy.

## 0.29.0 · Oct 25, 2026

- A rail button's color (its right click) colors only its icon; a color you hover keeps its color, with a ring.
- Settings › *Needs you*: the sidebar's list of agents waiting for you, on by default, and where else they reach you.
- Settings › *Tunnels* and *Remote access* say how the two differ, each with a link to the other.
- Memory's compaction is on by default (Settings › *Global memory* › *On its own*), with Laki AI on and able to answer.
- Themes tuned: Dawn, Velvet, Nightfall, Fjord, Ember, Forest and Mist closer to Rosé Pine Dawn, Catppuccin, Tokyo Night,
  Nord, Gruvbox and Everforest (the theme finder finds them by those names); Groovy, Phantom, Topo, Sakura and Vapor's
  labels and buttons easier to read.

## 0.28.0 · Oct 25, 2026

- The *Review* tab: blame for each file (who last changed each line, the base's for lines taken out), every
  file on GitHub, GitLab or Bitbucket at the base or your branch, a filter (`spec/**`) whose matches one click marks
  viewed (or a folder's from the right click), Collapse all / Expand all, columns you drag wider, and the comments
  hidden to a strip at the edge. With a PR, a *GitHub* tab shows everyone's comments: the threads, the conversation
  and each review's summary.
- A right click on a rail button gives its icon a color.
- An agent can't post a PR review or a line comment as you any more (the app's Review and Changes still do), nor
  open a tunnel to Laki's own port.
- The Homebrew cask quits the app before an uninstall (the daemon and your agents keep running: *Quit Laki
  Completely* first stops them) and lets Laki update itself. About links to laki.sh.
- About › *Open-source licenses*: the license of every package and font the app carries. Mermaid diagrams' sanitizer
  (DOMPurify) is patched.

## 0.27.0 · Oct 24, 2026

- Tunnels stay up: when cloudflared drops, Laki starts it again (a toast gives a random address's new link), and
  they come back after a daemon restart. With your own Cloudflare domain (Settings › Tunnels), a permanent address
  like `https://shop.example.com` that keeps its name until you stop it.
- Start a new workspace's agent later: at a date and time, or after your plan limit resets (the new-workspace
  page's clock, `laki new --at` / `--after-limit`). The workspace is made at once; only the agent waits.
- In the prompt boxes, `@` puts in a file's path, `#` an open PR or issue's link, `/` a prompt template.
- A *Review* tab (experimental: Settings › General): every changed file's diff with Viewed boxes, comments
  gathered on lines and ranges, then sent to the agent as one message or posted on the PR as one review.
- Drop files, an image or text on a workspace's row to hand them to its agent (queued while it works, with Undo; ⌥
  to add a line first).
- One-click layouts in the tab bar: the agent beside Preview, Changes, the dev server or a shell, all agents at
  once, or your own saved ones; a project can start each new workspace in one.
- Hold ⌘ for a moment to see every key: a badge beside each tab, button and row that has one, the rest in a strip.
- ⌘K starts with what the workspace needs next (answer its agent, Fix CI, Merge when green, Ship…), then every
  other tab that needs you, recent picks, workspaces, tabs and actions under headings. ⇥ on a workspace or tab lists
  its actions in the palette.
- A sixth sidebar style, *Words*: a second line that says what needs doing (*Asks: …*, *CI failing · test*,
  *Conflicts with main*, *Working 2m*, *Done · not looked at*, *Ready to merge*) and one PR pill for the marks.
- *Needs you* at the top of the sidebar: answer a waiting agent's question from its card, Review or mark seen the
  ones that are done. ⌘J goes through it in the same order.
- What's queued for an agent shows in a strip under its terminal: edit a message, drag it into another place,
  remove it (with Undo), or *Send now*, which stops the turn under way and types the first.
- Bird view: a card whose agent waits for you has an amber border with a slow glow, one that's done and not looked
  at a green one.
- A newer Laki shows in the status bar (*Update to x.y*) until you update, after a restart too; Laki checks every 4
  hours instead of once a day.
- The interface is SF Pro by default, whatever the theme: a theme's own fonts (typewriter, chalk, pixel…) only with
  Settings › Appearance › Interface font › *The theme's own*. Placeholders read on every theme.
- After a daemon restart (an update) agents come back a few seconds apart instead of all at once; the workspace you
  open comes back first.

## 0.26.0 · Oct 24, 2026

- A project's or group's ＋ (and its ⋯) also opens a *Terminal*: a shell in the project's folder, no agent, no
  worktree. A terminal's menu closes it instead of deleting a workspace.
- A livelier loading screen: what it waits for, and a tip.
- ⌘K › *Themes* opens Settings at the themes.
- Back and Forward go through Workflows: a workflow or a run, then the list again.
- Workflows' list shows the templates only until you have a workflow (New ▾ has them).
- An extension's button never gets its words selected, and a JS page in a bar has no hover box around it. Its Auto width follows a theme or font change.
- The sidebar, Board and Bird view show a workspace named after its PR number (`pr-14885-…`, *Review PR 14810 …*) by
  the PR's title.
- The context meter reads Claude's own settings: `opus[1m]` there counts against 1M, not 200K.
- Deleting a workspace with a PR names the PR's author.
- A Local session is named after its prompt, not the folder; one started without a prompt or a name takes its agent's
  first prompt's words, until you rename it.
- Extensions: *Auto* size in the top or status bar (as wide as its words need); data with `"hidden": true` hides one
  everywhere until it changes; a Laki AI edit that only changes its look keeps it on; Laki AI's chat and the studio
  link the extension's page.

## 0.25.0 · Oct 23, 2026

- Linux: the AppImage starts on a plain Ubuntu, arm64 too: no libfuse2 or zlib1g-dev to install first.
- Laki runs on Electron 45 (Chromium 156, Node 24.22). Mermaid 12 lays out flowcharts, state, class and ER diagrams
  with ELK; one that says `layout: dagre` keeps the old look.
- Agents: an agent can't change a project's scripts, env, trust or memory list (it adds to memory with `laki memory
  add`), and can't start a workspace or a race whose agent never asks, whatever its call says. *Update* never
  installs a version older than the one running.
- Updates: Laki checks for a new version at launch and once a day, and tells you once per version. Settings ›
  General › *Updates* shows its notes, *Update* (download, then *Restart to update*; your agents keep running) or
  *Download*, and *Check now*; the app menu has *Check for Updates…*.
- Extensions: a gate's *Checking…* is on the Ship and Merge buttons (an archive's row says it), the held dialog
  shows each extension's icon, and *Ask the agent to fix it* shows the fix to change before it's sent.
- Extensions: a project's `.laki/extensions` is read again after a branch without it and back; `laki widget log`
  keeps `-n`, `-f` and `--level` after the text as words; an emit just under 64 KB arrives whole; Remix of a repo
  folder named with capitals, `_` or `.` works.
- Extensions: a file opener's view opens as a tab beside the file's preview, and file actions show on an
  artifact's right click too, with the artifact's path.
- Extensions: Settings › Extensions has a search (name, id, place, project) and lists the ones failing first, with
  a red dot. ⌘K opens the UI kit, its icons and the starters; `laki://uikit`, `laki://uikit/icons`, `laki://starters`
  and `laki://desk` link to them.
- Extensions: the *Insert* menu is in Laki AI's box (its page, the floating chat, the AI window), the new-workspace
  window and Send later's message too, for the workspace and tab it's about.
- Extensions: a workspace row's mark takes its color from its data's `tone`, a click opens that workspace's full
  view, and the workspace's card (hover a row) shows its marks.
- Extensions: a right click on any of them (a cell, a rail or foot button, a My Desk tile) turns it off, moves it
  (*Show in ›*), sizes it, opens it in the studio, remixes or deletes it (with Undo).
- Extensions: a kit button's `do: new` can set the agent's `model`, `effort`, `perm` (auto, acceptEdits, plan) and
  `fast`, named in the app's ask. One that would never ask first is an error in the check, and the app refuses it.
- The Pull main starter fetches the base branch itself (once per repo every 15 minutes), so its badge sees new
  commits without anyone fetching; a failed fetch says so in its tip.
- Extensions: an action can print `"open": "https://…"` (opened after it runs; `laki://` links too) and `"files": […]`
  (attached to the prompt it was picked in, images as images, or given to the agent as paths).
- An agent's or extension's ask no longer counts as a *Deny* when another dialog or page opens over it: it waits and
  comes back as that closes. Only Esc, Deny, a click outside or its time running out deny it.
- Laki tells an agent's commands apart better: one that double-forks out of its tab is still its tab's (by its
  terminal), and an agent in a shell tab counts under npx or a wrapper, with no window open. An agent's revert, delete or
  restore of a workflow leaves it the agent's: not trusted to start on its own until you save it.
- An agent's `laki widget dev` can't link a folder with the id of an extension you have: it would share its settings
  and secrets. Its other extensions come in off before anything runs.
- `laki widget restore` from an agent says the extension came back off, as `laki widget new` does.
- Extensions: an agent can't change a setting an extension's source or AI prompt reads (`{{config.x}}`): it would
  steer what runs with your tools. Plain settings still change.
- Extensions: an AI extension's *Always* covers the prompt it was given for; a changed prompt asks again. An ask in an
  extension's name while none of its runs is going is refused.
- Workflows: what a run does itself (its archive when it's done, its ship, its tabs) never starts it again, and counts
  as a hop: an `on: workspace.archived` workflow no longer restarts on its own archive.
- A repo's extension is trusted as every file in its folder now, a submodule's and ignored ones too, so a pull or an
  agent that changes code it runs turns it off; widget.json's `"state": ["last.txt", "cache/"]` names what it writes there.
- An agent's event never starts a workflow whose agent never asks by its flags either (codex's `-a never`, its
  *Accept edits*, claude's skip-permissions args), and an agent's event for another workspace asks you first.
- Gates: one that fails (an error, past its 30 s, a repo's that changed) now holds an agent's ship, merge or archive
  and a workflow's; only a step you start goes ahead, with a toast.
- An agent's `laki send` reaches other agents, or a terminal of its own workspace; what it runs there is the agent's
  (no turning extensions on or shipping past a gate as you) until you type there yourself. Another workspace's terminal
  is refused.
- Workflows: a budget, `budget: 60 min, $5` (its settings, or Run's for one run): past its working time or AI cost a
  run asks, *Give it more* or *Stop*; a run shows its turns, time and cost (`--budget` on `laki flow run`).
- Phone pushes: a workflow's questions (*Ask you*, a confirm, a stuck block, an unsure decision) reach the phone, and
  *Answer from the phone* puts a button per choice on them.
- Workflows: *Run* › *As if on an event* tries one with the last event heard or a sample, showing its variables and
  *Only when* tests first (`laki flow run --event`); its settings list the last 5 events and why each didn't start it.
- Workflows: six templates come with Laki (fix CI, review a PR, feature to PR, triage an issue, nightly dependency
  bumps, release notes), under *Start from a template*; *Use this…* copies one into yours or a project's.
- Workflows: each row shows its runs, success rate, median time and AI cost; one that starts by itself and fails 5
  times in a row pauses, with *Turn on again* (`laki flow on`).
- Workflows: a repo's workflow that isn't allowed yet (or changed since) tells you the first time an event or its
  schedule doesn't start it, with *Look…*, and its row counts what it skipped.
- Workflows: a *Wait* on CI that fails gives the next block the end of the failed GitHub Actions logs,
  `{{steps.<id>.log}}`, as *fix CI* sends them, so an agent sees why, not only which check.
- Workflows: *Only when* tests filter the event that starts one (`only when: event.pr.draft equals "false"`), a
  workspace's events start one run at a time, and a chain of events stops after three hops.
- A notification as a plan limit nears its end: Claude's or Codex's 5-hour or weekly limit at 90% (Settings ›
  General › *Plan limit at*: 75, 90 or 95), once per reset, while Laki is open.
- Review's suggestions: a reviewer's ```` ```suggestion ```` shows as a small diff with *Apply* (and *Apply all* for a
  file's), written into the workspace's file only while its lines are as reviewed, with Undo; nothing is committed.
- The new-workspace page's *More* › *Skip the setup script*: a worktree whose agent starts at once (`laki new
  --no-setup`); Run ▾ › *Run the setup script* runs it later.
- A color and an icon or emoji per project (its ⋯ › *Color* and *Icon…*, or Settings › the project): before its name in
  the sidebar, menus, the palette and the window's title; its color on its workspaces' bar, rail pins and bubbles.
- Attach any file to a prompt, not only screenshots: paste, drop or pick a PDF, a log, a zip (up to 25 MB) on the
  new-workspace page or a to-do. It shows as a chip and its path goes to the agent; a folder dropped in is its path.
- Settings › *Keys*: Laki's main keys (⌘N, ⌘T, ⌘W, ⌘K, ⌘P, ⌘J, ⌘B, ⌥⌘B…) take other keys, with a warning when
  another action, a global hotkey or a key of macOS's has them. The menu bar and Help show the ones you set.
- **Workflows are on for everyone**, out of Experimental: the rail's Flows, ⌘K and a workspace's *Run workflow ›*.
  Settings › General › *Pages* turns them off.
- **Specs & Brainstorms are on for everyone**, out of Experimental: the rail's Specs and a project's Specs tab. The
  editor still loads only as the page opens. Settings › General › *Pages* turns them off.
- A profile (Settings › Agents & profiles) can carry a permission mode and fast mode for Claude Code and Codex. New
  workspaces start with them picked, still yours to change; workflows' agent blocks take them when they say none.
- A context meter on Claude Code and Codex tabs: a line along the tab's bottom edge and a bar in the status bar fill as
  the chat's context does, amber past 70%, red past 90% (*142K of 200K tokens · 71%*). Settings › Appearance › *Context
  meter*: a line under the tab, a ring on it, the status bar only, or off.
- What each Claude Code and Codex chat used, on its tab's tooltip (*≈ $0.42 · 1.2M tokens*), and today's in the plan
  limits' popup with the workspaces that used most: an estimate at API prices. Settings › Appearance › *Tokens and
  cost* hides it.
- Cloud workspaces (experimental, Settings › General): the new-workspace page's *In a codespace* runs a workspace in a
  GitHub Codespace of its own, with a machine type, through your `gh`. Archive stops it, Restore starts it again,
  Delete deletes it.
- The Simulator tab takes your keyboard: click its screen and type (a paste, Return, Delete and the arrows too; Esc lets
  go).
- Settings › Simulators › *Devices*: every iPhone and iPad simulator and Android virtual device on this Mac, with
  *Start* and *Stop*. Each workspace keeps the device it shows, and the window button floats one over every app.
- Settings › Appearance › *Animations*: High, Low (as before) or None.
- My Desk's tabs take a color (right click): their icon in it, else a dot.
- `/laki:extension` in Claude Code tabs makes or changes a Laki extension, as `/laki:new` starts a session.
- 12 more achievements (54): an action, a project's own template and action, a reviewed file, a file edited in Laki,
  the global hotkey, a bubble's click, Resources, the Simulators, an experimental feature, a meme and a video.
- Fixed: Laki AI showed as on (its default) but refused every ask until you turned its switch off and on again.
- Compacting agents' memories on their own (Settings › Global memory) is off until you turn it on: it sends each
  project's learned memories to Laki AI's model. It was on for anyone with Laki AI able to answer; turn it on again
  there if you want it.
- An agent's extensions stay off until you turn them on: `laki widget new` and `laki widget restore` from an agent's
  tab, and a folder an agent links with `laki widget dev` turns on only after you look at what it runs, and goes off
  again when its files change. `/laki:extension` is yours to start, and asks you before it makes, links or turns on one.
- An agent can't pass for you any more by sending the app's Origin with the daemon's token: every local call is checked
  against the tabs' processes (on Linux too, without lsof), and one Laki can't place is refused. Agents can't answer
  Laki's or Laki AI's questions or another agent's menu, type into a tab that asks something, edit an extension's files,
  start remote access or change its settings, or compact memories; typing into or watching another workspace's terminal asks you first.

## 0.24.0 · Oct 21, 2026

- *Screenshot to Laki AI* (Settings › General › Global hotkey, off by default): ⌃⌥⌘S from any app, or the menu bar's
  item, picks a part of the screen and opens Laki AI's window with it attached and the mic listening; say what to do,
  then send.
- Achievements: 42 small things to do, one action each, to get to know Laki. The trophy at the status bar's end
  counts them and opens the list (⌘K and Settings › Achievements too); each has *Show me*, unlocks with a small toast as
  you do it, and can be hidden, or all of them turned off.
- Settings › General › *Menu bar icon* shows or hides Laki's mark in the menu bar (it was under Appearance), and the
  mark's *Open Laki* shows the global hotkey.
- The window's title says where you are: the page (*Settings — Laki*) or the workspace and tab (*fix-login · claude —
  Laki*), so a screen share's picker, the Window menu and a browser's tab (remote access) name it.
- My Desk: drag a tile anywhere on the grid; gaps stay where you leave them and a tile in the way moves down (Esc
  puts it back).
- To-dos (experimental, Settings › General): one checklist of your own, Notion's way: headings, to-dos under others,
  dragged into order. The rail's To-dos, or in its ⋯ More.
- The chat button at the bottom right minimizes into the status bar (the – on its corner, or its right click), so it
  covers nothing; it stays there until its right click floats it again.
- The side panel's Simulator: a booted iOS Simulator, an Android emulator or a phone on adb live in the panel; click
  to tap, drag to swipe, type, Home, Back, Lock, and a screenshot into the agent's prompt. Taps and typing on iOS need
  idb; a phone that waits for you to allow USB debugging is named. Off until Settings › Simulators turns it on (a project's
  settings can turn it on or off there alone), which also checks what iOS and Android need on this Mac (Xcode, its license, an iOS runtime, idb; adb, an emulator, a
  device) and gives the command for each missing one; adb and the emulator are found in Android Studio's SDK, no PATH
  needed.
- `laki screen shot` draws the simulator's screen in points without idb too (simctl says its size), so a spot in the
  picture is where to tap, iOS 27's home screen too.
- A workspace or tab an agent made (`laki new`, `laki run`, `laki ship`, MCP, Laki AI, a workflow run it started), and
  an agent's ship and archive, are the agent's events too: a workflow that runs commands doesn't start on their
  `workspace.new`, `tab.new`, `ship.done` or `workspace.archived`.
- A repo's extension that writes a file the repo ignores (a `last.txt`, `__pycache__`) stays on, and when one
  turns off as changed, the notice names the files that changed.
- An agent's event stays the agent's on the way: what an extension sends while handling one, an agent's workflow
  run's end and every MCP event count as an agent's, and an extension's action for one asks you first.
- An extension's gate that says no and exits 1 now holds the ship, merge or archive, and `laki archive` prints why
  a gate held it and exits 1, like `laki ship`.
- A workflow that starts on a new workspace or a new tab no longer starts itself again from its own run's
  workspace (its worktree, or the project's folder for a local run).
- A repo's workflow says which event it starts on and that it changed since you allowed it, and only you can
  allow it: an agent can't.
- The app window loads pictures only from GitHub's avatars: an extension's https pictures come through Laki's daemon
  (a public site's only, never this Mac's or your network's), and Settings › Appearance › GitHub pictures turns the
  avatars off too.
- A page that keeps knocking on Laki's daemon without its key no longer fills daemon.log: the first refusal is logged,
  then a count once a minute.
- A tunnel, shared tab or remote access link left running by a daemon that crashed is stopped as Laki's daemon starts
  again.
- A link behind words in a terminal (Claude Code's) opens on ⌘-click only, and hovering any link shows where it goes.
- A laki://new link fills in only the prompt and the name, never the agent, and the page says the prompt came from a
  link.
- Opening files is more careful: an HTML file from a terminal link or a kept `file:///` link is shown in Finder (an
  HTML artifact opens in the browser through Laki's sandboxed page), Xcode projects and playgrounds are shown, not
  opened, and Open in › its default app shows a .command, an app or an executable in Finder instead of running it.
- A shared tab masks what looks like a token or a key (sk-…, ghp_…, a Bearer token, a JWT, ?token= in a URL) and shows
  pictures as links, and its popover says commands and output are shared as they are.
- Phone pushes can send only who needs you (Settings › Phone pushes › What it sends): no question, choices or command
  from the agent's screen.
- The app can't be started with --inspect or NODE_OPTIONS any more (Electron's fuses), so another program can't run
  its own code as Laki and use what you allowed Laki (the microphone, screen recording, files).
- Laki tells an agent by the tab its process runs in, not by its environment: an agent that hides its variables still
  can't turn an extension on, force a held ship, run a scheduled task now or answer a workflow's question. A task an
  agent schedules is saved off, and an agent's send to, or screen read of, another workspace's tab asks you first.
- Remote access's link opens once, in one tab (the page keeps a key of its own), and from the browser it can't start
  remote access again, install the laki command, change phone pushes, presets, env or extension folders, sign in
  accounts, turn an extension on or quit the daemon. Without an email it runs 24 hours at most; laki serve
  --cloudflare --open needs --hours, and laki serve keeps the PIN out of a service's log.
- Answer from the phone signs each ntfy tap, so a made-up tap is ignored, and needs a topic only you can read (your
  own ntfy server, or ntfy.sh with ?auth=). Where it was on with a plain ntfy.sh topic, the upgrade turns it off and
  Settings says why.
- Expose to the world warns when *Only these emails* names a webmail domain (`*@gmail.com`, Outlook, iCloud, Proton…):
  anyone can get an address there. *Anyone with the link* says what a dev server trusts from localhost is open too.
- An artifact's, a spec's prototype's or an extension's page link opens only that workspace's artifacts, that plan or
  that extension: each has its own key now.
- Pull requests: *fix CI* sends failing logs fenced and marked as the PR's own output, and asks before turning on for
  a PR from a fork. *review* sends only the bots in Settings › Pull requests' new *Review bots* (GitHub Actions,
  Copilot's reviewer, CodeRabbit): any other bot's comments are skipped.
- Workflows: a Run command's `{{…}}` (a PR's title, an event's field, an agent's answer) go in as environment
  variables, never as text the shell reads. One inside single quotes is now a problem the editor shows.
- An agent's prompt reaches it through an environment variable, never quoted into a shell line: a prompt can't break
  out under fish. Variables typed into a fish shell tab are quoted fish's way.
- Workflows: a project's workflow that came with the repo (or changed since) starts on an event, a schedule or an
  agent's ask only once you Save it in its editor or *Allow…* it. Your own Start still runs it. A repo workflow you
  used before this version: save it once.
- A repo's `.laki.json` runs nothing until you trust it: the status bar says *.laki.json waits for you*, a click shows
  the file and *Trust this repo's .laki.json*, and an edit to it waits again. Projects you had before this version are
  trusted as their file is now. Env that changes how programs start (`PATH`, `ZDOTDIR`, `NODE_OPTIONS`, `DYLD_*`…)
  never comes from the file.
- A repo's `.laki.json` comes from the project's own folder only, never a workspace's branch: a PR's checkout or a
  fork can't bring its own setup, env or scripts.
- An extension that's off (Laki AI's new ones, in the studio's preview) can't open links, copy or show dialogs from its
  page until you turn it on.
- Extensions: a secret setting's value is masked (••••) in an extension's error and its Runs, not only in its log.
- Settings' Export no longer carries remote access's and tunnels' emails or workflows' variables, and Import keeps this
  Mac's. The worktrees folder Laki makes is yours alone (0700).
- Turning on an extension shows its `widget.json` as it is on disk now, even one changed a moment before.
- A repo's extension: its turn-on sheet lists every file it's trusted as and the scripts it runs; one with a link out
  of its folder, or past 2,000 files, can't be turned on, and a link to a folder inside it is checked like the folder.
  Linked with `laki widget dev` (or a Settings folder), it stays the repo's: off until you look.
- Laki AI shows you a command before it runs in a shell, with *Yes, run it* / *No*: it no longer runs one on its own.
  Typed for you (Enter yours) and messages to agents need no Yes.
- An agent's `laki new` and `laki tab` (and MCP's) can't start a command of its own (`--cmd`, a command preset): only
  an agent or a shell. Yours still can.
- Extensions: an agent's event (`laki widget emit` in its tab, Laki AI's) runs an extension's action only once you
  allow it in the app (*Always in <workspace>* keeps it, with *Revoke* in its Settings card); a fetch isn't asked.
- The *Pull main* starter's `claude -p` may run only the git commands a merge takes (fetch, merge, status, diff, log,
  add, commit): no push, reset or clean.
- Workflows: an AI call or AI decision block (and memory's compaction) gives up after 5 minutes, and a *matches* test
  that runs past 200 ms stops the run on its block, saying why, instead of holding up Laki's daemon.
- Workflows: one an agent wrote runs only from its editor's *Start* until you save it: not on a schedule, an event,
  Run again or the CLI. Deleting it and Undo keep it marked.
- A failing check in Info and Review has **Log**: the end of its failed steps, so you see why CI is red before you
  decide who fixes it. *Send to the agent* sends that check alone, *Copy*, *Open on GitHub*.
- **Laki AI, Voice, My Desk, Bird view and Laki AI's glow are no longer experimental**: on by default. Turn one off in
  Settings › AI (Laki AI, its glow), Settings › Voice, or Settings › General › Pages (My Desk, Bird view).

## 0.23.0 · Oct 21, 2026

- Workflows: an Agent block can say how freely its agent acts (auto, accept edits, plan, bypass) and use fast mode;
  the workflow's head sets one for all its agents. A workflow whose agent never asks is yours to start, not an agent's.
- Workflows run in a workspace you have: its ⋯ › **Run workflow**, ⌘K's *Run workflow: …*, `laki flow run … --ws .`;
  `runs in: here` for one that always does.
- Workflows: **Run again** on an ended run (its task and inputs, the workflow as it is now), and a block's **Run from
  here**: on from that block in the same workspace, the agent work before it kept. `laki flow again <run> [--from]`.
- Workflows: a deleted one goes to the trash (Undo, `laki flow restore`), and each save keeps the one before: ⋯ ›
  **History…** to look at the last 20 and bring one back.
- Workflows after a restart: an agent whose chat came back is told to finish its step, not handed the whole prompt again.
- Workflows clean up: a done run's worktree is archived when nothing is left uncommitted (`when done: keep` keeps it).
- `laki flow check [file.md… | folder]`: a workflow file's problems without Laki running, for a hook or CI; exit 1 on one.
- A *Context* starter (`laki widget new Context --kind context`): actions in ⌘K, a file's right click and the prompt's
  Insert menu, to copy from.
- Extensions can come with a repo (`.laki/extensions/`): off until you look at what they run, off again when the repo
  changes them, and shown only in that project's workspaces.
- Gates: an extension's action can hold a ship, a merge or an archive with its reason (`"gate"` in widget.json); you
  can do it anyway, or send the agent its fix. Merge when green waits on them too.
- More events for extensions: a ship's end, a workflow's end, a usage limit, a new tab, a port starting to listen. Send
  your own with `laki widget emit <name>`; a workflow can start on any of them (`on:` in its head).
- Extensions keep logs, off until you turn them on (Settings › Extensions for all, or one's *Keep a log*): Laki's lines,
  each run and its stderr, secrets masked. Its page's **Logs** tab follows them; `laki widget logs <id> -f` too, and
  `laki widget log` adds a line from a script.
- Extensions: a Yes holds only for the files you were shown. Laki AI's *Turn on*, the studio's and a tool's ask refuse
  when the extension changed while you were asked (Laki AI asks again). `laki widget what <id>` says what it runs.
- Security: an extension's HTML can't add a web view, and every web view runs with web security on.
- Security: Laki's daemon answers only requests addressed to it (127.0.0.1, localhost, or remote access's link), so
  a web page can't reach it by renaming itself (DNS rebinding).
- Settings › General › **Export** leaves out env, presets' env and the phone webhook (secrets); Laki's state file and
  the workspaces' storage folders are yours alone (0600, 0700).
- Security: the installed app ignores development settings in its environment, and a page inside it (an extension, an
  artifact) gets no permission beyond full screen and copying.
- Workflows' webhooks go to https URLs only (plain http to this Mac) and don't follow redirects: a 3xx is the
  answer.
- **Expose to the world** asks for how long: 1, 8 (the default) or 24 hours, or until you stop it. A tunnel left
  open stops on its own.
- Deleting an extension asks first.
- Deleting a workspace says what goes with it: its branch and folder, uncommitted files, commits not pushed, its PR,
  agents at work, servers and artifacts.
- Laki AI keeps what you typed and pasted and didn't send (text and screenshots), per chat (the AI page, the floating
  chat, the extension studio, a brainstorm's chat, My Desk's *Build with AI*), until you send it, after a restart too.
- Back and forward (‹ › on the rail, ⌘[ ⌘]) are on for everyone, out of experimental, and go 25 places back (was 10);
  Settings › Appearance › Rail turns them off.
- The rail is yours to arrange, like Slack's: Settings › Appearance › Rail picks its buttons and their order (drag
  them), the rest go into ⋯ More; a right click on a button moves it there.
- The extension studio goes on when you close it: Settings › Extensions › *In the studio* (and a new studio) lists
  what Laki AI is building or you left unsaved, a click goes back to it. Laki AI works in up to 4 chats at once, so a
  new extension (or a brainstorm) starts while another builds.

## 0.22.0 · Oct 20, 2026

- GitHub labels on a pull request: the PR section (Info, Review) shows its labels, and its tag button lists the
  repository's: a click puts one on or takes it off.
- The sidebar's extensions sit in a grid 4 cells across instead of 3; sizes go up to 4 across, and Links, My PRs
  and the starters take the whole row.

## 0.21.0 · Oct 19, 2026

- Extensions' dialogs: up to 6 buttons styled primary, danger or quiet, a UI kit element inside (a table, a toggle,
  a form), a button that keeps it open while its action runs, and an id an action updates or closes it by.
- My Desk's **Build with AI** is a dialog now: a text area, screenshots (paste, drop, attach, or take one) and text
  files; **Build it** opens the extension studio, where Laki AI builds it.
- The floating **Laki AI** chat resizes from its edges and corners, and keeps its size.
- An extension's AI agent asks in Laki before a tool it may not use (a Slack read, say): **Allow once**, **Always**
  (its page lists them, with Revoke) or **Deny**, as a dialog and a notification.
- Rename an extension from its page: click its name.
- Thin, rounded scrollbars everywhere, Settings included.
- 16 new UI kit elements, after DaisyUI's: hero, mockup (browser, window, terminal, phone), filter (chips that keep
  the rows with their words), rotate (words that take turns), compare (two pictures, a divider to drag), skeleton,
  radial, indicator, avatar (sizes, shapes, a ring), range (a slider), select, input (a box and a button), swap,
  pagination, menu and dropdown.
- The UI kit's elements in 13 groups by kind (Layout, Navigation, Text, Code, Numbers, Charts, Status, Lists, Media,
  People, Developer, Buttons, Inputs): a section each in the gallery, and chips to show one.
- 20 more UI kit elements, for developers (after shadcn/ui's and the dev tools people use): popover, command (a
  palette: ↑ ↓ and Enter), combobox, datepicker, split button, radio cards, textarea (an action, or a prompt for a new
  workspace, the agent or Laki AI), snippet (npm / pnpm / yarn tabs), env (secrets behind dots, copy as .env), uptime,
  deploys, issues (Linear's look), endpoints, changelog (conventional commits), clock (time zones), funnel, swatches,
  CI matrix, marquee and bento.
- The rail with labels puts its least used pages (Calendar, Flows, Specs, Board) in a ⋯ More menu once they don't fit.
- Fixes: ⌘P no longer leaves an empty window.

## 0.20.0 · Oct 19, 2026

- Fixes: **Always in this chat** stays with its chat when you open an earlier one; a note's pin and color follow a
  right click in the list; **Back** skips the extension studio while Laki AI is off.

## 0.19.0 · Oct 19, 2026

- **Notes** (experimental: Settings › General): your own notes, one list for every project, on the rail's Notes:
  written like a Notion page (headings, checklists, tables, code, images, diagrams), each with a color, pinned or not,
  found by search, with the start of its text in the list.
- **Back and forward** (experimental): ‹ › at the rail's top, ⌘[ and ⌘], go back through the pages and workspaces you
  were on, the last 10, as in a browser; a right click lists them.
- **Laki AI asks before a tool it may not use**: with the claude backend, a file outside its folder (say) is a question
  in the chat, *Allow once*, *Always in this chat* or *Deny*, where it used to give up.
- **A new remote access PIN page**: one solid card, a ring that fills as you type the PIN and turns green as it opens,
  and *Unlock* is always a button.
- **Desk is My Desk**, and its tabs no longer show a count; an extension's *Its page* is now *Edit*.
- **More for extensions' UI kit**: a table's column can show a picture with a name and a line under it, a progress bar,
  a badge, a sparkline, a copy button and buttons; a list row can end in a small bar. New elements: `accordion` (panels
  that fold, one open at a time, other elements inside), `breadcrumbs`, `gallery` (pictures in a row that scrolls) and
  `loading` (a spinner, dots or a moving bar).
- My Desk keeps room under the last row, so a bottom tile's corner is clear of the AI button for resizing.
- Extensions scroll with a slim scrollbar, as the sidebar does.
- The new-workspace page keeps its top row on one line: a long project, branch or name gets cut with … instead of the
  template and agent wrapping to a row of their own.

## 0.18.0 · Oct 19, 2026

- **Workflows: tell me your way**: an End or a Show you block shows in a window, a popover in the corner, a macOS
  notification, or any of them together.
- **A new New workspace page**: where it goes in a row over the prompt, and the agent's model, effort,
  permission mode (*Auto mode*, *Accept edits*, *Plan mode*, *Bypass permissions*) and ⚡ fast mode in the prompt's
  toolbar, with a round button that creates it. Kept for its restarts and forks.
- **Browsers: Google sign-in**: Google accounts sign in inside Laki's browser (Gmail, Docs, YouTube); if Google turns
  it down anyway, the sign-in opens in your own browser.
- **Remote access: Tailscale with a PIN, and Funnel**: *Ask for a PIN as well* on the tailnet, or *Funnel* for the
  public internet (always with a PIN; `laki serve --tailscale --funnel`). Laki now says when no other device is on
  your tailnet: a Mac can't open its own Tailscale link.
- **Changes: Revert**: take back the agent's edit in one click: a hunk (its header's *Revert*), a few lines of one
  (⌥-click, ⇧-click a range, then *Revert these*) or a whole file (its right click), with *Undo* in the toast.
- **Workflows: a colored File view**: the file is colored as you type it (headings, keys, prompts, options,
  `{{variables}}`).
- **Get started has 5 more steps**: Experimental, Agents & profiles, remote access, Scheduled tasks and Workflows, each
  ticked as you look at it.
- **A *Pull main* starter**: Settings › Extensions › New ▾ › From a starter: a status bar button per workspace that
  merges the base branch in, through its agent, git (claude -p for conflicts) or claude -p; a template to make yours.
- **Desk tabs with icons**: a tab's right click › *Icon…* puts one of Laki's icons, or an emoji you type or paste,
  before its name.
- Resizing a Desk tile always ends as you let go, even outside the window or over its title bar (Esc too); before,
  it could stay in its resizing look.
- **Workflows: an agent's question stops the run, not just its tab**: a permission prompt in an Agent block shows on
  the run with the agent's choices as buttons; a pick answers it in the tab.
- **Workflows: no more agents that hang forever**: an Agent block's turn has a timeout (an hour unless set: then Esc
  and its error way); one that prints nothing for 10 minutes gets a nudge, then the run asks you (Nudge again, Try
  again, Skip it, Stop the run).
- **Workflows: inputs**: Start can ask for more than the task (`inputs: issue:number, base:branch=main`): a field
  each in *Run*, `--set issue=1423` on `laki flow run`, `{{inputs.issue}}` in any block.
- **Workflows: a queue past *Runs at once***: a run started (or scheduled) while the workflow has its runs going
  waits its turn instead of failing, and starts by itself as one ends.
- **Workflows: tries again**: `retry: 2` on an Agent, Run command, AI call, AI decision or Extension block runs it again
  after a failure (10 s, then a minute) before its error way; a command can retry only some exit codes.
- **`laki help <command>`**: a command's options, what it prints and examples (`laki <command> --help` too, and
  `laki --help`); the agent skill tells agents to ask it.
- **Copy a tab's contents**: a tab's right click › *Copy contents* (⌘K too): its whole terminal as text, the
  scrollback too.
- **Skills out of date**: when the skill your agents have differs from this Laki's, a bar says so with *Update*;
  Settings › Agent skill has *Update all*.
- An extension's Settings card in sections (where it shows, updates, its settings), each field saying what it does.
- Specs & Brainstorms, Workflows and the extension studio open without a flash of the workspace under them.
- The floating Laki AI chat moves: drag it by its head; it stays where you leave it (a double-click puts it back).
- **Laki AI arranges your extensions**: ask it to put one on the Desk, resize it, fetch it less often or change a
  setting; to turn one on it asks you, with what it runs, and a Yes turns it on. Agents get `laki widget set` for the same
  (never on, a secret, its source or network access).

- **Secret settings for extensions**: a token or a key is a `secret`: a password box in Settings, kept apart and given
  only to its fetch and actions, never to its page, the app, `laki ls` or MCP. A value saved as text moves over.
- **Undo for deleting an extension**: Delete moves it to a trash, with Undo in the toast; `laki widget trash` and
  `laki widget restore` for 30 days.
- **Agents can't skip your OK**: `laki widget action` from an agent asks you first, `laki widget on` is yours only,
  and `laki widget dev` from an agent leaves the extensions off. *Always* for a tool holds only while its command and
  files stay as they were.
- An extension's fetch that times out, or a stream you stop, ends what it started too.
- The checker takes `refresh` on an event for a file or URL source.
- **Remix without Laki AI**: any extension, a built-in too, copied to change, from its row, its Files (*Remix it…*) or
  `laki widget remix <id> [new-id]`.
- **Settings an extension needs**: `"required": true` on one; My PRs needs its Repo: turned on without it, its page
  opens at that field, and its cell says *Set Repo*.
- **Per-workspace extensions on the Desk** show the workspace you picked last, named on the tile.
- **Extensions where you work**: an extension's actions can show up in ⌘K, a workspace's, tab's or file's right
  click, a shortcut of their own, and the new-workspace prompt's *Insert* menu; they can ask first, confirm, put their
  text in the prompt, or open their full view (a file opener).
- **Two more places for extensions**: a tab of the right panel, and a mark on each workspace's row (a per-workspace
  one's count for that workspace).
- Extensions fixed: an agent's source runs at most every few minutes whatever asks; a burst of events fetches once; a
  fetch that keeps failing waits longer each time; a notice isn't lost while the app is closed; a workspace's archive
  and removal reach its per-workspace extensions; agents' tool asks wait their turn instead of denying each other; the
  extension page's chat is its own; Settings tags every place; *Check* warns at data fields Laki's own names hide;
  MCP's extension tool names stay unique.

- **Extensions in scheduled tasks and workflows**: a task can fetch an extension or run one of its actions at its
  times; a workflow's Extension block fetches one and hands its data to the next blocks.
- **Hide an extension's refresh button and when it was fetched**: two switches on its page, for the sidebar, the
  Desk and its full view alike.
- **Two more dark themes**: Hallownest (Hollow Knight: a cavern's pale motes, carved small-caps headings, a soul's
  glow on what's picked) and Upside Down (Stranger Things: falling ash, a red title-card glow, Christmas lights over the
  status bar).
- **Stop an extension's agent**: an AI extension's run (its data, or a button an agent answers) has a Stop in its
  page and in Settings › Resources; turning it off or deleting it stops it too. Its last data stays.
- **Eleven more UI kit elements**: kbd (shortcuts), secret (a key behind dots, copied whole), rating (stars), calendar
  (a month with its days dotted), people, inbox, chat (bubbles), prs (GitHub style), commits, segmented (pick one,
  runs an action) and stepper (− and +).
- **The UI kit's Typography and Colors**: every text style and color as an extension draws it, with its JSON a click
  away; the tones, the palette and the theme's variables as swatches in this theme.
- **252 more icons** for extensions: arrows, files, messages, people, media, devices, weather, money, time, places,
  tools and shapes, grouped in Settings › Extensions › *Icons* (search finds a group too: *weather*).
- An extension's Examples have *Copy*; its Data's first choice is now called *Own script*.
- **AI as an extension's data**: an extension's Data can be *AI*: an agent (Settings › Extensions › *Agent profile*,
  claude or codex) finds it with your own MCP servers and sums it up, every hour: Slack's new messages, Linear's
  tickets, anything an MCP server reaches. It's told to change nothing; each run shows in Laki AI's Calls.
- **Agents in extensions' buttons, and notifications**: an action can be a prompt an agent answers (*Draft a reply*,
  *Explain this failure*), its answer in a dialog; `notify` posts a notification when an extension's data says
  something new (*3 new mentions*).
- **New extension**: *With Laki AI*, or *From a starter*: every starter shown on its sample data. The UI kit is first
  on Settings › Extensions (*Browse 60 elements*). The studio's preview has the Desk view too.
- **Desk**: resizing a tile at the bottom of a scrolled Desk no longer jumps; dragging near the edge scrolls.
- **Pick an element** (development mode) knows extensions: which one, its view, the UI kit's element, its data and folder.
- **Ten more UI kit elements**: quote, diff, countdown, steps (a pipeline), meter (one bar in parts), board (cards in
  columns), tree (rows that fold), log, json and toggle (a switch that runs an action). An example: a deploy.
- **Icons**: Settings › Extensions › *Icons* shows every icon an extension can use, with a search; a click copies its
  name (`laki widget kit icons` in a terminal).
- **Desk tabs**: keep tiles apart in tabs; drag a tile's head onto a tab, or use its ⋯ › *Move to tab*.
- **Edit an extension in Laki**: its page's Files tab edits its files (⌘S saves; JSON is checked, it reloads at once),
  and *Edit* in its head goes to its settings. The Data tab has where its data comes from, its data and its examples;
  the preview's *Sample* picks one of them. Every starter, and My PRs, comes with three more made-up variants.
- **More for extensions**: pick where one's data comes from on its card: its fetch, a text you type (JSON, or a
  Markdown note), a file or a URL. The UI kit gets headers, footers, toolbars, callouts, icons, gauges, heatmaps,
  status lists, checklists, avatars and cards; charts as stacked or horizontal bars, pie, donut and scatter; colors from
  the theme's palette or a hex; buttons that ask Laki to start a workspace, send a prompt to an agent or Laki AI, run a
  command in a terminal or open a page. The UI kit page has 13 examples and every color, and an extension's Files tab
  shows its files. New starters: a note and a launcher.
- **The UI kit for extensions**: draw one with JSON in its widget.json (`ui`): stats, lists, tables, charts, forms,
  tabs and more, in the app's theme and at any size, no HTML. Settings › Extensions › *UI kit* shows every element with
  its sample and the JSON to copy (`laki widget kit` in a terminal); Laki AI and the Extension creator skill use it.
  My PRs is built with it.
- **Dev mode for extensions**: `laki widget dev` in your extension's folder links it: on, reloaded as you save (a file
  that doesn't read keeps the last good version running), each fetch printed as it runs. Its page gets Data (edit it, or
  pick a fixture, to see it with that data), Runs (why each ran, its stderr), Env and Files tabs; a right click on an
  extension › *Inspect* opens them.
- **Extension starters and a checker**: Settings › Extensions › *New ▾* (or `laki widget new`) makes a number, list,
  table, chart, button, form, JS page or one-file extension that runs at once on sample data. `laki widget check` (its
  page's *Check* tab) finds unknown keys with a guess, bad places, missing actions and fields its rows use that the data
  hasn't. Editors complete widget.json from its schema, and one script named `prs.5m.sh` is a whole extension.
- **Extensions per workspace**: `"scope": "workspace"` makes one show the selected workspace's own data (its branch, PR,
  port, path as `$LAKI_BRANCH`, `$PORT`…, and `{{workspace.branch}}` in its look), fetched while it's selected; the
  *This branch* starter is one. `--ws` picks the instance in `laki widget run|render|action|check`.
- **Extensions that answer events, stream and take pushes**: `"on": { "turn.done": "an action" }` runs one as an agent's
  turn ends or asks something, a PR's checks fail or pass, it merges, a workspace is made or archived, a scheduled task
  runs; the action gets the event as JSON and can set the data itself. `"stream": true` keeps its command running, each
  line of JSON shown as it comes. `laki widget push <id> '<json>'` puts data in one from a cron job, a git hook or CI.
- **Extensions give your agents tools**: an action with a `"tool"` (what it does, its input) is one your agents can
  call, through `laki widget tool` or MCP, Laki AI too; Laki shows you the command first (once per workspace, every
  time, or never, as the tool says), and Settings › Extensions lists where you allowed it with *Revoke*. The *A tool for
  agents* starter keeps notes your agents add.
- **The extension studio**: with Laki AI on, *New ▾ › Make with Laki AI* (⌘K *New extension…*) opens a chat beside
  the extension's preview: say what it should show, see it on sample data at once, try it live once (after a look at
  what it runs), undo any change, then turn it on. *Remix* copies any extension, built-in ones too, as yours to change.
- **A tab in its own window**: a tab's right click › *Float in its own window* (or ⌘K): its terminal, live, in a window over
  every app, as big as you like; its ✕ (or *Bring it back* in its pane) puts it back.
- **Headless**: `./Laki.AppImage --headless --tailscale` (or `laki serve`) runs Laki on a server with no screen, used
  in a browser through remote access: [docs/headless.md](https://github.com/igorkasyanchuk/laki/blob/main/docs/headless.md).
  `laki remote` prints the link.
- **Remote access through Tailscale**: Settings › Remote access › *Sign in with* › *Tailscale*: your tailnet's
  devices only, at this Mac's `ts.net` name.
- **Test, Lint, Format and Deploy scripts**: set them beside Run in a project's settings (or `.laki.json`); Run ▾ runs
  each in a tab of its own (Deploy asks first). `laki run <ws> test`.
- **The iOS Simulator and app windows for agents**: `laki screen shot` (the booted simulator, or `laki screen shot
  Safari`: an app's window), and with idb `laki screen tap`, `swipe`, `type`, `describe`; MCP's `laki_device`.
- **Global hotkey**: ⌃⌥⌘L brings Laki forward from any app (Settings › General: off, or record other keys).
- **Worktrees**: copy every ignored file, or the untracked ones, into new worktrees; *Refresh PR status in the
  background* can go off; archived workspaces can delete themselves after a day to a month (Settings › Git & worktrees).
- **Settings › General › Developer**: the command line tool, with links to the CLI reference and the agent skill.

- **Calendar** (experimental: Settings › General › Experimental): a week or a month of scheduled tasks at their times,
  their runs and your reminders. Click a day to add one; Laki AI and agents add them too (`laki remind "tomorrow at
  9am" …`, MCP's `laki_reminder`). A reminder notifies you as it's due.
- **Desk** (experimental): your extensions as tiles on a page of their own, dragged to move and resized by the corner.
  *Build with AI* has Laki AI make one for it in the floating chat: a tile at once, with made-up data, off until you
  turn it on.
- **An extension's own page**: its preview where it sits and its full view, live or with made-up data, its settings,
  and Laki AI's chat beside them to change it until you like it; back goes where you came from (closing an
  extension's view no longer closes Settings). *New extension* in *Yours* makes one with Laki AI there.
- **Every extension previews with made-up data** (`sample` in widget.json) before it ever runs. Team PRs is gone.
- **Calendar**: ‹ *Today* › and Week / Month on the page; a day's click shows its overview on the right. Calendar and
  Desk stay open on Esc.
- **Workflows**: *New workflow* ▾ makes one from scratch or with Laki AI (it opens as it's written); several blocks
  picked (⇧-click, a box on the canvas) move and delete together; Delete or ⌫ deletes, ⌘Z undoes; your own variables,
  a workflow's or global, as `{{vars.NAME}}`; deleting a workflow is in its ⋯ menu.
- **Laki AI's effort** for claude -p and codex exec (Settings › AI).
- **A workspace with no tabs** shows its starts as cards, with tips.
- **Defaults**: *Dim other panes* and *Focus the pane under the mouse* are on; the sidebar's guide line is off;
  *Diff size in the sidebar* moved to Settings › Appearance.
- **Extensions in several places at once**: the sidebar and the Desk, the rail and the top bar… (Settings › Extensions'
  place menu ticks each).
- **Memory compaction**: Laki AI merges each project's learned memories (never yours) into a shorter list every 7 days
  and as they fill up; a project's Memory tab has *Compact now* and a log of what changed. Settings › Global memory sets
  how often.
- **The laki command in any terminal**: Settings › General › Command line installs it (Homebrew's bin, /usr/local/bin or
  ~/.local/bin).
- **Changes**: a file's header stays at the top while you scroll through its diff, as on GitHub; its head stays one
  line in a narrow panel.
- **Board**: a to-do takes screenshots pasted or dropped in; they go to the agent with it.
- **A PR's failing CI has its own mark**: a red ⊗ beside the GitHub mark, which keeps the PR's color (red: closed).
- **Get started** picks a theme from a dropdown. Dialogs have a ✕ and take the keyboard as they open, so Esc closes
  them (About Laki sent Esc to the agent). The AI page stays open on Esc. A group's menu says *Edit…*.
- **Development mode's element picker**: the rail's *Pick* (or the crosshair beside Help) points at anything in Laki's
  window, on any page and over dialogs, and tells what it is (selector, React components, classes, styles, a
  screenshot), to copy into a prompt. ⇧⌘C starts it; Settings › General › Development records another key.
- **Remote access's PIN page** is new: the PIN in six boxes (sent as you type the last), over a moving gradient.
- **Specs**: *Copy for a prompt* on a spec or brainstorm copies a line naming its README.md for any agent's prompt; the
  new-workspace page's *Spec* picker is gone. The list's hint is a line of its own under All / Specs / Brainstorms,
  whole, for each of them.

## 0.17.0 · Oct 16, 2026

- **Laki AI: past chats in a sidebar**: New chat keeps the one it ends; a click on an earlier chat takes it up again
  (its claude or codex session goes on), the trash deletes one.
- **Laki AI: images as thumbnails**: a pasted screenshot shows in the chat, a click shows it big. Settings › AI ›
  *Keep pasted images* (30 days by default).
- **Laki AI in Settings › General › Experimental**: the same switch as Settings › AI; off, its ⌘K entry goes too.
- **Laki AI picks a group's template**: a new workspace in a group with a prompt template starts with it; with none,
  a template that plainly fits the task.
- **Global memory** (Settings › Global memory): your own rules for Claude and Codex in every project, given with each
  project's memory. Settings › a project shows its memory's count and *Manage*. The section head is *Project settings*.
- **Info in the right panel**: the workspace's info is the panel's first tab (⌘I), beside Files, Changes, Review and Preview.
- **Files open as tabs**: the file preview keeps several files open, each with its unsaved edit; drag its left edge to resize it.
- **Artifacts in the app**: an HTML or Markdown artifact opens in a viewer over the app (HTML sandboxed, its own CSS and
  pictures load); Settings › General › Storage can send them to the browser instead.
- **Workflows: a sidebar of blocks and variables**: click a block to add it after the picked one, or drag it onto the
  canvas; Variables copies one on a click, or drag it into a field.
- **Run ▾: what an action sends**: rest on one to see its prompt or command. Terminal actions are now *Shell actions*,
  run in a shell at its prompt (a busy one, vim or a server, is skipped).
- **Shell spinners stop after 5 seconds**: a command that runs on (vim, a server, a REPL) no longer spins forever.
- **Rail: Terminal and Browser switches** (Settings › Appearance › Rail): off, Terminals or Browsers is a project in Projects' list.
- **Extensions: Yours and Built in**, two lists; *Edit with Laki AI* on one of yours; the AI prompt folded away (*Copy the prompt*).
- **Share live view** (was *Share read-only link*), and a new look for its page: chat bubbles, a LIVE badge, *New below*,
  light or dark as the reader's system is.
- **Release notes only in development mode** (Settings › General › Development).
- **Codex and Claude chats come back more often**: a resume drops its chat id only when it fails as it starts, not
  because the chat's own text says "session not found"; development mode logs why an agent ended.

## 0.16.0 · Oct 15, 2026

- **Workflows: a way out per answer**: an AI decision's *Ways out* › *A line per answer of* a question: yes and no, each
  option of a choice or each level of a score goes to its own block (three options, three arrows), plus *error*.
- **Workflows: question kinds as cards**: + *Question* shows Jev's three, *How true* (`noul`), *Choice* and *Score*,
  with what each does and an example.
- **Workflows: block IDs and a variables list**: change a block's *ID* and every arrow and `{{steps.<id>.…}}` follows;
  *{{ }} Variables* lists all a workflow has, the run's and each block's, a click copies one. New blocks use the block
  before's answer (`{{steps.<id>.answer}}`), not a made-up name.
- **Workflows: clearer Notify me**: it says what it sends and when; an End's *What it says* is the notification's words
  (with variables), and *And on my phone* sends it to your phone pushes too.
- **Workflows: JSON mode** on an AI call (its answer one JSON object; on by itself when it names outputs) and on an
  agent block (told to end with one JSON object or list; its answer is that JSON, for a decision's state or a Case's JS).
- **Workflows: a block's right click** on the canvas: *Add a block after it*, *Duplicate*, *Delete*. Deletes are red,
  and the trash in a block's panel outlines that block in red while the pointer is on it.
- **Laki AI on the Workflows page**: ✦ in a workflow (or the chat button) opens its chat with the workflow, your unsaved
  changes too, to change it; *Make it with Laki AI* on the list makes one, after asking you a few questions.
- The workflow canvas lays blocks out by their steps, branches side by side, and its list follows files Laki AI or an
  agent writes.
- A block's limit reads *at most [∞] times, then…* (∞: no limit), no longer “at most ∞ then times”.
- **Reset the interface resets everything it can**: Settings › General › Development › *Reset the interface* puts every
  setting back to its default (the theme, the rail and sidebar, the terminal, notifications, the experimental features),
  turns every extension off and shows Get started again, as well as the window's layout. What you set up stays:
  projects, workspaces, sessions, profiles and accounts, Laki AI, phone pushes, remote access, env, actions, templates.
- Extensions start off, yours too: turn one on in Settings › Extensions.
- **Laki AI's glow** (experimental, Settings › General › *Experimental*, off by default): as Laki AI reads a tab's
  screen or uses the agent browser, a rainbow edge turns once around that tab with a soft light inside, then fades (the
  whole window when the tab isn't shown).
- Settings › Appearance › *Your picture on your PRs* (under *Pull requests in the sidebar*, on by default): off, your own
  PRs show GitHub's mark alone.

## 0.15.0 · Oct 14, 2026

- Your own PRs show your GitHub picture in the sidebar, the hover card and the info panel, as others' show theirs.
- A new workspace (yours, an agent's, a scheduled one) no longer takes the place of the one you're looking at, even
  after the one you had picked was archived.
- The status bar PR's right click: *Copy PR link* and *Copy #n*.
- ⌘K and the sidebar's filter find a workspace by its PR's number.
- **Artifacts in folders**: the Artifacts strip shows the storage folder's folders first; click one to go in, its path
  to go back. Agents are told to group related files in subfolders.
- A `.url` artifact with a `file:///` link (a page an agent made elsewhere on this Mac) opens that page in the browser.
- The status bar leaves out what an agent listens on itself (its browser bridge, an MCP server) and browsers it tests
  in; dev servers it starts still show.
- Agents are told to attach a PR they open on another branch (`laki pr . <url>`) so it shows on the workspace.
- **Remote access with a PIN**: Settings › Remote access › *Sign in with* › *PIN (Laki)*: no Cloudflare email; the
  page asks for a PIN Laki shows next to the QR code, a new one each start. A wrong PIN twice (or as many as you pick)
  stops remote access. Cloudflare's email stays the default.
  ⌘K's *Start remote access* uses the way you picked.
- **Specs & Brainstorms in one list**: newest first, each row says its kind; *All* / *Specs* / *Brainstorms* filter it,
  and one *New* ▾ starts either kind, empty or from a template (*Edit templates…* at its foot).
- **Extensions as buttons, on the rail and in the sidebar's foot**: two more places (*Rail*, *Sidebar foot*), and
  `widget.json`'s `icon`, `label`, `badge`, `tip` and `click`: a button whose label and count its fetch keeps up to date
  in the background, and a click that runs one of its actions (or opens its full view). One without a preview is a
  button wherever it sits. The Extension creator skill knows it all.
- A brainstorm's or spec's chat with Laki AI has its brief in every ask, as it is then (your edits too), and its files
  by name; it reads one (ideas.md, a prototype) when it needs to, on any backend.
- Idle agents now sleep after 8 hours by default (Settings › Resources; *Never* is still there). Asleep, an agent
  frees its memory and resumes its chat as you look at it.
- **Settings › Terminal, redone**: the preview on top (with *Reset to defaults*), then Text, Cursor, Panes and tabs, and
  Keyboard, mouse and clipboard, each setting with what it does; the cursor and padding as buttons.
- **Make an extension with Laki AI**: Settings › Extensions › *Make one with AI* › type what you want › *Make it with
  Laki AI*: its chat opens, asks you at least two questions about it, then writes it (saved off until you turn it on).
  Laki AI asks first for any new extension.
- **Workflows: AI call and Webhook blocks, and outputs**: an *AI call* sends one prompt to a model on OpenRouter (Laki
  AI's key); a *Webhook* sends a request to another system (method, headers with `{{env.NAME}}` secrets that never
  reach the log, a body from your text, a file, or the run's variables). Any agent, AI call, command or webhook can name
  its outputs (`out: title, files`), each a `{{steps.<block>.<name>}}` for the blocks after it.
- A workflow run started after you turned Workflows on no longer starts its step over 8 seconds in.
- **Share a tab**: a tab's right click › *Share read-only link* copies a link to a page anyone can read: an agent's
  chat (Claude Code, Codex: prompts, answers, tool calls) or the terminal's text, kept up to date as you go on, with
  *Copy as Markdown* and *Download .md*. A globe marks a shared tab; its right click copies, opens or stops it. Needs
  cloudflared, like Expose to the world. *Share read-only link…* asks for how long (1, 8 or 24 hours, or until you stop
  it) and shows a QR code with the link; past its hours the link is dead. The page's *Tool calls* switch hides them.
- **Workflows: AI decision block**: asks a decision model on OpenRouter (Jev, GPT-6 Luna Decisions,
  Microsoft-Decision-1, Perplexity Decider, Cloudflare Clef, or any model id) yes/no, choice or score questions about a
  JSON state built from the run's variables. Each answer is a variable (`{{steps.triage.urgent}}`, its `.p`); when the
  model isn't sure enough (*Sure from*, 70% by default) the run asks you. Questions as cards or as the API's JSON.
- **Workflows: Show you block**: a window over Laki with what the run made (HTML or Markdown, scrollable; links open in
  your browser), and a notification if you like. The run keeps what it showed: reopen it from the run.
- **Workflows: Case branches on numbers and JS**: `>=`, `<=`, `>`, `<` (a decision's `.p` ≥ 0.8), or a JS expression
  over the run's variables.
- **Workflows: a Test button** on AI call, AI decision and Webhook blocks: one call with sample values, its outputs and
  log, without a run.
- Workflows: an AI call takes a system prompt and a temperature, and answers in JSON when it names outputs; a webhook
  tries again on 429 and 5xx (twice, after its Retry-After).
- **Scheduled workflows**: a scheduled task can start a workflow (its prompt is the run's task); one still running
  skips the next time.
- Workflows' notifications and asks reach the app again (they were dropped on the way).
- Help (⌘/) has a *Specs & Brainstorms* section, and says what's new above; so do the README and the guide.

## 0.14.0 · Oct 14, 2026

- **Voice in the cloud, hold Fn to talk** (experimental: Settings › General › *Experimental*): Settings › Voice picks
  how the mic turns speech into text: macOS dictation
  as before, or *Cloud*, a speech-to-text model on OpenRouter with Laki AI's key (MAI-Transcribe 2 by default: 60
  languages, mixed in one sentence too; Whisper, Parakeet, GPT-4o Transcribe and more in its list, or any id). In
  the cloud, hold Fn anywhere in Laki, talk, let go: the text is typed where your cursor is, a prompt or a terminal.
  A model that's busy is tried again twice before Laki says so.
- Opening your first project from the welcome screen no longer leaves the window black.
- **Agents & profiles**: Settings' agent presets are profiles now, grouped by agent, each with its model, effort and
  account besides its flags and env; the new-workspace page's agent menu says them.
- **Accounts**: more than one Claude Code or Codex sign-in (*Add account* signs it in, in a terminal). Settings, skills,
  plugins and chats are shared, so a tab's right click › *Restart on another account* resumes its chat there. New
  sessions start on the default (the circle, ⌘K's *Switch …*, the plan limits' *Use*); the ring's popup shows every
  account's limits and marks the one with the most room.
- **Splits kept by Laki**: how a workspace's tabs are split lives in the daemon, so every window, the phone, the CLI
  and Laki AI see the same thing, and Laki AI can arrange them (*put codex beside claude*, *open a shell under it*).
  Settings › Terminal › *New tabs open as a split* puts a new tab beside the pane you're on.
- **Agent variables**: `{{branch}}`, `{{path}}`, `{{port}}`, `{{pr}}`, `{{tab}}`, `{{workspace}}`, `{{date}}` and more
  become the workspace's and the tab's in actions, templates, scheduled prompts and workflows (the chips under an
  action or a template in Settings list them).
- Settings › General › Development › *Reset the interface*: the window's layout back to how Laki starts (widths, open
  panels, folded projects, text sizes); projects, workspaces, sessions and settings stay.
- The right panel and the info panel drag as wide as you like (they stopped at 760px); the terminals keep 280px.
- Workflows: a space (or a new line in a prompt) typed in a name, a description or a block's field stays; it used to
  vanish as you typed it.
- **Text size per tab**: ⌘+ / ⌘− make the text bigger or smaller in the tab with the keyboard only, and it keeps
  its size; ⌘0 puts it back to Settings' size, which is every other tab's. Settings and Help keep their own ⌘± size.
- **Laki AI everywhere**: a chat button at the bottom right of every page but AI, Settings, Help, Specs and Workflows
  opens a small chat that knows where you are (the page, the workspace, the tab, its status and its last 40 lines);
  Settings › AI › *Chat button* turns it off. Laki AI now knows the built-in tools too and can start a timer, a
  stopwatch, a reminder or a Send later for you.
- **Laki AI runs commands where you are**: *fix this and run it here* in the chat button's chat types the command into
  the tab you're on and runs it (a shell), or sends it (an agent), then reads what happened; name another tab, or ask for
  a new shell, to run it there. It asks first before anything that deletes, resets or force-pushes.
- **Laki AI's chat, redone**: the small chat and its window get a lighter head that names how it runs, a glow and
  a circling mark while it works, a spinner on its tools until it answers, workspaces as chips you click, your messages
  in the theme's color and a thin scrollbar.
- **Progress in the sidebar**: Settings › General's *Show progress*: on the tab, in the sidebar, or both; the sidebar's
  as a percentage, a line under the row, or both.
- **Pin specs and brainstorms** to the rail (the pin in a spec's header, or a right click in the list): five pins in
  all, workspaces and specs together. Pinned workspaces on the rail take their color.
- **Changes in two columns**: the side panel's Changes shows a file side by side, old and new, like GitHub; the
  button beside Expand all switches, and Laki remembers it.
- **Artifacts**: a bigger view, and a right click on one to copy the file itself (a picture as a picture), its text or
  its path, open it or show it in Finder.
- **Bird view** lays its cards out in columns of their own heights, each workspace tinted with its color.
- A new workspace made while you're elsewhere no longer takes you there: a toast says it's ready, with *Open*.
- **Scheduled tasks** is a page of its own: Esc no longer closes it.
- **Resources** shows CPU next to memory, a graph of the last minutes, and sorts by memory or CPU.
- Lighter in the background: the window repaints only when something changed, its animations pause while Laki
  isn't in front, and the floating bubbles' glows and spins run on the GPU.
- Codex: a turn with sub-agents keeps its spinner until the chat itself is done.
- Polish: the Board's columns run the page's height (an empty one is still a place to drop a to-do), the status bar
  and Board draw their checks, conflicts and branch marks as icons, menus in Settings get the theme's chevron, the
  new-workspace prompt grows as you type, selected text takes the accent, and Get started lights only the next step.
- Polish on every page: one filled button per view (a skill's Install, the brainstorm chat's start), Bird view's cards
  with the sidebar's marks, Bird view and Specs tagged *experimental*, Laki AI's Calls with drawn marks and an empty
  state, Scheduled tasks without an empty Tasks head over the form and with switched-off tasks dimmed but readable,
  Settings' *Phone pushes*, and close buttons drawn as icons.

## 0.13.0 · Oct 13, 2026

- **Project memory for agents**: Claude and Codex get a project's memory at every start there. It has two lists of 50:
  *yours*, and *learned by agents* (auto-memory), which agents add to as they find things worth keeping (`laki memory
  add`); the oldest learned one goes past 50, and a pin keeps one as yours.
- **Workflows** (experimental: Settings › General): graphs of blocks Laki runs for a task (agents, commands,
  choices, questions for you, a PR, CI checks), drawn on a canvas or written as Markdown. Each run gets its own
  worktree, asks before it opens a PR, approves or merges, keeps its decisions, variables and log, and goes on at its
  block after a restart. None come with it: yours, or a project's in its repo; `laki flow` and MCP's `laki_workflow_*` too.
  Its page lists them and their runs like Scheduled tasks and stays open on Esc; an agent block can use one of Run ▾'s
  agent actions; *Save* keeps text, a file or a link in the workspace's Artifacts; a run's *Log* shows everything it
  sent, got and ran; a run can be deleted; a workflow has 100 blocks at most; Laki AI and the agent skill know how to
  write and change workflows.
- The rail's **AI** sits at its bottom, over Settings.
- **Bird view** (experimental: Settings › General): the eye beside Help shows every live session at once, a card each
  under its workspace with its screen as it is now; *All*, *Working* or *Needs you*; a click opens it.
- With the rail, the sidebar keeps a **width per kind** (Projects, Terminals, Browsers); a pinned rail item isn't lit
  as the open one.
- Workflows: a **Case** block (if / elsif / else: branches in order, each on a variable, else last) beside *If / else*;
  a running run shows its working block's turning gear and the arrow it took flowing; a run and its sessions link both
  ways (the status bar shows the run, the run opens an agent block's tab).
- Each action (Settings › Actions, and a project's) has a **slug**, unique and kept through a rename: a workflow's
  agent block uses the action by it. A workflow now finds a project's own actions (it saw only the global ones).
- *Restart Laki's daemon* shows after any app update whose daemon is from an older build, not only a lower API.
- A link clicked in Codex (or another app that takes the mouse) opens one browser tab, not two; ⌘-click opens it
  in Laki, a plain click is the app's.
- **Pin to the rail**: a workspace's menu puts it (a terminal or a browser too) on the rail below a line, a click away;
  5 at most, with a count when one needs you.
- A workspace's right click has **Run ›**, the toolbar's Run ▾ for it (its script, localhost, your actions), and
  **Move to group ›** is a submenu.
- **Settings › Git & worktrees**: *Sync the base branch* (off by default) fetches it from origin before a new worktree
  starts off it; the branch prefix, the worktrees folder, diff size and archive on merge moved there.
- The new-workspace page starts off the repo's **main branch**, not whatever the repo has checked out; its ⌄ lists every
  branch (the box filtered them by what was in it). Opened for another project than your draft's, it starts empty there.
- A group's head has a **+** on hover, as a project's has: a new workspace in that group. A group without a template
  starts it with none, not the last one used elsewhere.
- A workspace whose prompt names a PR (*review https://github.com/…/pull/12*) shows the PR's status and author at
  once, and keeps it when its agent checks the PR out to review it (the link was lost then).
- **A workspace's PR and related links**: once its own branch is pushed with a PR, that's its PR, and one its prompt
  named moves to *related* in the info panel. A session an agent starts (`/laki:new`) keeps the PRs its prompt names as
  related, so the PR it opens is its own (`laki new --link` for one it's about). The info panel also says which
  workspace started it and which ones it started; *Not this workspace's PR* in the PR's ⋯ moves a wrong one off.
- The status bar's branch is short (no `laki/`, cut): hover for all of it and its base, click to show it whole.
- Specs: ↑ from the start of a check list item goes to the item above (it skipped it, to the heading over the list).
- **Laki AI** puts a new workspace in the project's group that fits it (a review in *Reviews*); the bubbles' AI window
  is the chat alone, with a cleaner head.

## 0.12.0 · Oct 12, 2026

- **Specs & Brainstorms** (experimental, Settings › General): write a project's requirements like a Notion page
  (checklists, images, diagrams: flowcharts, architecture, ER, screen flows, wireframes), then *Start* a workspace
  from one; or write an idea and *Brainstorm with Laki AI*, which writes options, a mind map, diagrams and clickable
  prototypes beside it. Each is a folder outside the repo with a README.md any agent can read; the rail's *Specs*, a
  project's *Specs* tab, the new-workspace page's *Spec* picker and MCP's `laki_plan_*` tools. The page goes from both
  lists to one kind's to the spec alone, with breadcrumbs back, and full screen (⌘⇧⏎) for writing.
- A brainstorm has its **own chat with Laki AI**, in a panel beside it; unused for 12 hours it ends, and what you type
  next starts a new one (*Continue it* takes it up again).
- **Templates** for specs and brainstorms (New ▾, *Templates*): two come with Laki, *Feature* and *Idea*; a new one
  starts empty unless you pick one.

## 0.11.0 · Oct 11, 2026

- **Linux and Windows through WSL (preview)**: `npm run pack:linux` builds an AppImage in Docker and runs the tests and
  a smoke test against it; the window has the system's title bar, and closing it quits (the daemon and its agents keep
  running). The guide says what to install.
- **The menu bar has Laki's commands**: Laki › Settings… (⌘,), File (new workspace, new tab, open a project,
  go to a file, close tab), Edit › Find…, View (sidebar, info, changes, palette, font size) and Go (the next that
  needs you, previous and next workspace, Board, Scheduled tasks).
- Laki follows macOS's *Increase contrast* (stronger hints and lines), *Reduce transparency* (no glass: the window
  stays solid) and *Reduce motion* (no animations).
- The keyboard's focus is a ring in the theme's accent, and the status bar's and tabs' small buttons are easier to
  hit.
- **Open in** is a submenu in a workspace's and a project's ⋯ menu: hover it, or → / ⏎.
- **Three more colors** for workspaces, groups and tabs: lime, brown and gray.
- **PR marks in the sidebar**: ✓ an open PR approved, ✓✓ approved by you too, 👀 you commented; each can be turned off,
  and they go by the status circle, after the name or with GitHub's mark (Settings › Appearance › Pull request marks).
- A workspace's ⋯ closes its hover card.
- Settings › Appearance holds what the window shows (plan limits, PR marks, the menu bar item, the fun button, turn
  timers, diff size), out of General.
- A project's ⋯ › *Settings* opens its page at the Settings tab.
- The agent skills know an extension and a widget are one thing, and an installed skill is brought up to date as Laki
  starts.
- **Laki AI makes extensions**: ask for one (*a clock with the time in New York*) and it writes it in Laki's extensions
  folder, saved off; turn it on in Settings › Extensions after a look (*by Laki AI* on its row).
- **Extensions in the top bar or the status bar**: each one's *Sidebar / Top bar / Status bar* in Settings › Extensions;
  in a bar it's a line high.
- **Network access for an extension**: a switch per JS extension (off by default) lets its page fetch from https sites.
- **Delete an extension** (or plugin: search finds it by either word) from Settings › Extensions: its folder and
  settings, for good, after a confirm.
- **The extensions SDK** in one page: `docs/extensions.md`.
- **Laki's skill for Laki AI** (Settings › AI, on by default): your open PRs and others' in your repos, projects' notes
  and memory, renaming and pinning, shells, your actions and prompt templates (*the review action on each PR in this
  screenshot*), to-dos and scheduled tasks. It asks you with options as buttons when unsure, and removes a memory item,
  task, tab or to-do only when you press Yes.
- **Show costs ($)** (Settings › AI): off hides the money on the AI page.
- **Your instructions** (Settings › AI): your own context for Laki AI, added to its instructions at every ask.
- **Artifacts**: the status bar's *Artifacts* opens the previews at once; their ⋯ has *Show in Finder* and *Open in
  Files* (the side panel's Files has an *Artifacts* tab now).
- **New workspace**: *worktree* is a switch; the template, agent and model pickers are words with a ⌄, not buttons; the
  prompt's top corners no longer poke out of its card (on the AI page too).
- **PR marks** go with GitHub's mark by default.

## 0.10.0 · Oct 10, 2026

- **Send later, to Laki AI too**: ⌘L, the toolbar's clock, a tab's right click or ⌘K pick an agent or Laki AI, a
  message (or one of Run ▾'s actions: *Review the code*) and a time; the AI page's clock asks it later. A timer bar
  in the sidebar until then: *Send now*, *Edit…*, *Cancel it*.
- **Extensions**: widgets are called extensions now; Settings › Extensions lists them a row each with its switch, and a
  click sets one up in a dialog.
- **⌘⇧A** shows or hides the workspace's artifacts over the status bar.
- **A page for each project**: a click on its name (the arrow still folds it) opens its Notes, Scheduled tasks, Memory
  (things to keep about it: add, edit, delete) and Settings.
- **Full screen for a tab**: ⌘⇧⏎ or the tab bar's ⤢ leaves only the tab's content, the window full screen; ⌘⇧⏎ again or the ⤡ in the corner brings the rest back.
- **Laki AI** (optional, Settings › AI): ask in plain words, or paste a screenshot of PR links, and it works Laki for
  you: starts workspaces (PR reviews in their own worktrees), opens agent tabs, sends prompts, attaches PRs, schedules
  tasks and tells you what your agents are doing. It runs on OpenRouter with your API key, or on `claude -p` /
  `codex exec`, and never archives, deletes, ships or merges.
- **AI page**: a chat like Claude's (⏎ asks, the tools it ran folded into a line), the workspaces and tabs it names as
  links that open them, a Calls tab with every ask's tokens, cost and time, and an Info tab with how it runs and is paid
  for and what it spent today and this month. Also `laki ai` in a terminal.
- **Laki AI on your agent presets**: a claude or codex preset (its env: another account) as the AI's backend.
- **Ask Laki AI from the bubbles**: the floating bubbles' + (with Laki AI on) opens the AI chat in a small window over
  any app.
- **Release notes** in Settings: this page.
- **Themes, easier to read**: every theme checked for contrast; links and picked items in a light theme's accent read
  on the page, status marks, the terminal's colors and dim text show in all 86, and a few looks have new fonts (Geist,
  IBM Plex Sans, Roboto, Manrope, Source Sans 3, Fira Sans).
- **More interface fonts**: Geist, IBM Plex Sans, Roboto, Source Sans 3, Fira Sans and Manrope, and the developer
  fonts Geist Mono, IBM Plex Mono, Fira Code, Cascadia Code, Source Code Pro and Roboto Mono (Settings › Appearance).
- **Resources counts everything Laki runs**: Laki AI's agent, tunnels, remote access, SSH connections and widgets'
  fetches each get a row (Stop ends the AI's answer, a tunnel or remote access).
- **Find a theme by game or film**: *winamp*, *halo*, *fallout*, *star wars*… in Settings › Appearance's theme finder.
- **12 new themes after games and films**: Llama Amp (a 1998 music player), Spartan (a power-armour HUD), Vault
  Dweller (a wrist computer's green screen), Overworld (a block world), Rip & Tear (hell's red), Warp Pipe (a plumber's
  sky), Power Pellet (a maze arcade), Hyperspace (a space opera), Spice (a desert planet), Outatime (a time machine),
  Grand Hotel (a pink mountain hotel) and Replicant (orange smog), each with its own look.
- **The rail only**: *One sidebar* is gone from Settings › Appearance; the rail's *Labels* switch stays (a phone still has
  its one drawer).
- **Tabs named by their task**: another agent tab in a workspace is named by its prompt's first words (`claude: fix
  the cart total`), or by the first prompt you type in it; a name you give it stays.
- `laki_send` (MCP's and the AI's) reaches agents only, never a shell or a question an agent asks you; new MCP tools
  `laki_new_tab` and `laki_attach_pr`.
- **PR review**: Viewed boxes in Changes (synced with GitHub), who approved or asked for changes.
- **Artifacts**: links your agents publish are kept with the workspace, first in the gallery and in the info panel.
- **Shells come back** after a restart with what ran in them; an ended agent keeps its tab.
- **New workspace window**: the bubbles' + menu (New task, Say it, screenshots) opens the page over any app.
- Glass that shows the desktop, terminal padding, a wider screenshot editor, a filterable picker look.

## 0.9.0 · Oct 9, 2026

- **Rail layout** by default: Projects, Board, Schedule, Terminals and Browsers on a narrow rail, like Slack.
- **A composer for new workspaces**: the prompt first, agent, model and effort as pickers, the rest as chips.
- A compact **Scheduled tasks** page.
- ⌘W / ⌘T in browser pages; groups from a workspace's menu (*Move to group*).
- A hard-to-miss **Restart Laki's daemon** bar when the daemon is older than the app.

## 0.8.0 · Oct 8, 2026

- **Get started**: the first steps, ticked as you do them.
- **Terminals and Browsers** in the sidebar: plain shells and web pages as workspaces, browser tabs of their own.
- A spinner while a shell runs a command; drag projects to reorder them.
- Bubble cards that work; six Dock icons.
- Remote access without an email (anyone with the link, after a typed confirm).
- Shift+Enter makes a new line in every tab; Claude started in a terminal tab is tracked too.

## 0.7.0 · Oct 8, 2026

- A release build of 0.6.0's work.

## 0.6.0 · Oct 8, 2026

- **Floating bubbles**: recent sessions, + Session and a voice prompt, three new styles.
- A workspace's **hover card**: state, last answer, PR, checks.
- PRs an agent names are linked to its workspace.
- Timer messages, nicer PR buttons, a resizable info panel, drafts that survive closing, ⌘-click file links.

## 0.5.0 · Oct 8, 2026

- **Merge from the app**, and **merge when green**; PR permissions per project.
- **Answers from notifications and the phone**: Allow / Deny, a menu's choices.
- **Send later**; a worktrees folder of your choice; Stop in Resources; corners for every theme.
- Mac editing keys in the terminal; floating bubbles; group templates.

## 0.4.0 · Oct 7, 2026

- **CSV editor** and **Mermaid** diagrams in the preview.
- **Agent progress**: how far along an agent is, on its tab.
- Sidebar styles, a screenshot editor, widget toasts and dialogs, working hours, development logs.

## 0.3.0 · Oct 7, 2026

- **Resources**: memory and CPU by tab, and idle agents put to sleep.
- The Team PRs widget's review command.

## 0.2.0 · Oct 7, 2026

- **Widgets** in the sidebar; **groups** of workspaces; VS Code-style pane drag; a Review tab; Help's contents; dmg builds.
- Actions (duplicate, filter, any agent); PRs named and linked from prompts; Approve / Close PR.
- The new-workspace page; sidebar video, timers, separators, file editing, more looks and fonts.
- **Projects over SSH**; pinned workspaces; phone pushes; archive when a PR merges; start a workspace from a PR;
  `.env` and other ignored files copied into new worktrees; image diffs; the menu bar item; a meme button.

## 0.1.0 · Oct 5, 2026

- **The first Laki**: coding agents (Claude Code, Codex, Gemini, Grok, OpenCode) side by side, each task in its own
  git worktree, with tabs, splits, a status bar, a side panel (files, changes, review) and a preview.
- PR auto-fix (CI, reviews, conflicts), races and Compare, the Board, scheduled tasks, remote access from a phone,
  plan limits, an MCP server, `laki://` links, themes, the agent skill and the `laki` CLI.
