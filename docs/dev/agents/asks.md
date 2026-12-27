### Asks

A waiting tab's view has `ask` (`shared/ask.ts` `askOf`, over the bottom 16 lines of its screen): numbered options
(`1.`, `2)`…), consecutive, at least two, one of them marked (❯ › > ▶ ● →), box borders stripped; the last such menu
wins (tested in `test/ask.test.ts`). `answer` reads it again, then sends ↑/↓ one at a time, 40 ms apart (a TUI reads
a burst as one key; `Session.appCursor` picks `ESC O` or `ESC [`), then ⏎. The renderer's ask bar (App.tsx) shows
them as buttons for the tab with the keyboard (not in Reader view: the Reader's card has them, with the tool, what and rule (shared/ask.ts `optLabel`), and answers with
the label too; the bar comes back while the full review or a phone's panel covers the Reader); a permission prompt's notification gets *Allow* / *Deny* (main's
`Notification` `actions`; main calls `answer` itself, `pick` first / last, so a closed window doesn't matter). `answer`
needs the tab waiting and takes one at a time (a second after its Enter too). A waiting tab's output has its menu read
again 300 ms later (`spawnTab`'s `onOutput`), and a view goes out when it isn't the ask the last pushed view gave (`askKey`, set in `changed`).
Several questions at once (claude's AskUserQuestion: a line of tabs over the menu, `← ☒ Database ☐ Auth ✔ Submit →`):
`steps`, `qs` (`stepsOf`: each tab's name and `done` for a ticked box; Submit, the review tab, isn't one) and `cur`, the
current one (`Session.ask` → `stepsLit`: that line's highlighted cells, inverse or a background color, matched by
`stepAt`; Submit: `qs.length`; nothing highlighted: none). `Session.ask` reads a hooked agent's screen as lines with
the rows the terminal wrapped joined again (`logical`): the tabs line of a narrow tab is one line. Diff.tsx `AskSteps` (Needs you's card, the Reader's): ← →,
*2 of 4 · 1 answered, 1 skipped* (skipped: one before `cur` with no answer), *Skip* (→, as its own TUI skips
one: no answer, it decides that one itself) and each skipped one's *Change* (← back to it, a key each 60 ms). Claude
reviews the answers on its Submit tab before they go, so a skip can be changed there too. Tested in `test/ask.test.ts`
and `test/snapshot.test.ts`.
A choice that grants a standing permission (`askScope(choice, agent)`: claude's *don't ask again for: npm init \**,
*always allow access to src/*, *allow all edits*; codex's and gemini's equivalents) is drawn with its rule on its own
line, whole, in the mono font (Diff.tsx `Choice`, `choiceProps`; ask.ts' and floater.ts' `scoped`): in Needs you, the
Reader, the ask bar (never cut there), the cards on screen and the island; `broad` (a wildcard, a folder, a whole tool)
in the warning color with `plain`'s words where they're safe. claude's hook's rule (`permOf`'s `rule`) keeps its
wildcard (`npm init *`, not `npm init`). An MCP tool's ask carries `args` too (`argsOf`: a row per argument, a string
as it is, else its JSON, a value cut at 2,000; none past 20 arguments or 12,000 characters, `what` alone then; `what`
stays, rules and auto-answers match it): Needs you (Diff.tsx `AskArgs`) and the island (floater.ts `argsEl`) draw them
a row each, two lines till *Show all*, one with a HIDDEN character marked *hidden characters* (and no buttons on the
island, `whole`); a notification's body is `server: tool` then a line each (text.ts `argsBody`), under `noteWhole`'s rule. A notification's action stays *Allow always* (`NotifyAction.scope` carries the
choice to the card); its body names the rule, and the body must fit whole for any action to show. `standing` marks
such a choice (agy's too: *… in this conversation*, *always grant*, *always deny … (Persist to …)*, *Use Auto mode until
you exit*, read from its binary's strings): `bulkPick` (Allow all, Deny all, the global hotkeys) never sends one, Deny
all and `denyOf` take the last plain no (`plainNo`), and `yesNo` refuses a menu whose first choice is one or that has no
plain no.

#1 MCP forms and links: claude's `Elicitation` hook (this Mac's only, timeout 11 minutes) runs `laki hook elicit`, which
waits up to `ELICIT_WAIT` (10 minutes) for the daemon's answer (`daemon/elicit.ts` `elicitWait`: the tab waiting, its
`elicit` in the view: `shared/elicit.ts` reads the form's flat fields; a nested one, or a link that isn't http(s), goes to
claude's own dialog). The card (`Elicit.tsx`, under the tab and in Needs you) answers with `elicitAnswer`: accept with
values checked as their fields say, decline, cancel, or terminal (nothing printed: claude's own dialog). A newer one
drops the older; the user's alone (AGENT_NO), remote access's page may answer.

Needs you › Unanswered (`daemon/unanswered.ts`, API 257): `unansweredTick` (ticks, 2 s; only projects with
`Project.unanswered`, the days kept) notes a waiting tab's question on screen (`s.ask()`'s `question` over its menu; a
PermissionRequest only for claude's `AskUserQuestion`; never a plan, a secret or another tool's permission prompt); when
the tab stops waiting with no `input` or `answer` meanwhile (`unansweredHeard`, main.ts) and is still alive, it goes into
`state.unanswered` (the view's as is, at most 200; the same question in that workspace replaces the older, asked again
drops it; an archived or gone workspace, a project's setting off or past its days: tidied away). `unanswered { id,
answer }` sends *Earlier you asked: "…" My answer: …* to the tab (gone: its workspace's agent) as `send` with `whenIdle`
and `steer`, then drops it; `{ id, dismiss }`; `{ project, days }` (0 off) is the project's setting. The user's alone
(AGENT_NO); remote access's answer level takes Dismiss and one of its choices (main.ts' ANSWER), not your own words.

A Bash ask's whole command and folder (`permOf`'s `bashOf`): `cmd`, the command as written when `what` (one line, 300
characters) isn't all of it, 2,000 characters at most (`cut` past them); `cwd`, the hook's `cwd` as `nearPath` has it
(`.` the workspace's root; only with a root, so in or out is known), `out` when it's outside the root. They ride in
the view's `ask` (core's `{ ...menu, ...r.perm }`); Diff.tsx `AskCmd` draws them on Needs you and the Reader (amber
`.ask-out`), the ask bar shows *outside this workspace* and the whole command in its tip.

X1, a secret in an ask: at claude's PermissionRequest, `share.ts` `permSecrets(tool_input, prior)` looks through every
text its tool is given (a command whole, an Edit's `new_string`, a Write's content, an MCP tool's arguments however
deep; 500 KB at most) by `secrets.ts`' shapes, and puts `secrets: { kind, redacted }[]` on `Perm` (so on the view's
`ask`): masked, never the match. None for one the file had already (`old_string`, a Write's `prior`), one read from the
environment or a command (`ENV_READ`: `$TOKEN`, `$(…)`, `process.env.X`), nor for a type or a call in code (`API_KEY:
string`, `readToken()`; what's inside the call is looked at). `secretText(ask)` says it (*Contains a secret: API key
(sk_l••••)*) over the choices: Diff.tsx `AskSecretStrip` (Needs you, the Reader, the ask bar), the cards on screen, the
island, a notification's first line and a phone push's. `letsSecret(ask, label)` marks the choices that let it through
(`choiceProps`' `data-risk='secret'`, red). Only the user answers such an ask, on its card: `bulkOk`, `groupAsks`,
`allowRuleOf` (through `ruleable`), `ruleFrom`, `streakOf`, `hotkeyAnswer`, `spokenMode` and talk.ts `cardPick` refuse
it, and its Slack push has no buttons (`slTaps`); Telegram's stay: they're the user's own tap, with the line over them.
The daemon's log has the command through `redact`. `test/perm-secrets.test.ts`.

**A rule for the night** (X32, S60; `daemon/tempGuards.ts`): "Until 09:00, don't push" (⌘K's *Temporary rule…*, the
talk pill), `state.tempGuards`, a day at most. `guardFor(ask)` runs shared/talk.ts `guardHits` over a permission ask's
tool, command and question (`waitKind` `perm`) and returns the first live rule: `TabView.ask.guard` (`{ id, note, until }`,
core.ts `tabView`), which Needs you's card reads (Deny with note, Allow anyway, Clear rule). A push (phone.ts `phone`)
gets `guardLine` first ("Your rule until 09:00: don't push") and `Push.guard`: its buttons are *Allow anyway* (the first
option's n) and the no; any yes from Telegram, Slack or ntfy takes a second tap within a minute (`takeTap`: `Awaits.armed`),
a no one. `bulkOk` refuses a guarded ask (Allow all, the Inbox's Allow safe, the menu bar's safe mark), main's Allow key
(`hotAnswer`) answers nothing and its card says "Held by your rule until …"; a bot's `allowTools` and Allow once in a chat
(ai.ts `aiPermission`) ask instead. `guardAdd` returns `silent`: the running agent tabs that never ask (`tabNeverAsks`),
said by ⌘K's toast and the pill (talk.ts `neverAsk`). Nothing is refused on its own. `test/permission.test.ts`,
`test/telegram.test.ts`.

**Untrusted text just before a Bash ask** (S56): core.ts `tabView` runs shared/fence.ts `looksInjected` over the tab's
last screen (`screenText(60)`: the last ~2 KB, fenced blocks out: the agent's own quote of one doesn't count) for a Bash
permission ask; coarse words (*ignore previous*, *you are now*, *system prompt*, *disregard*, any case, nothing
decoded) set `Ask.injected` and drop its standing choices (`standing`: *don't ask again*) from the view, and `ruleFrom`
offers no *Always allow* for it. Needs you, the ask bar and the Reader say *Untrusted text was just in the terminal*. A
hint, never a guarantee (claude folds a tool's output on its screen) and never a refusal: Allow and Deny stay, saved rules
stay. Pushes are as ever. Laki AI's own cards (permCard.ts) have no terminal. `test/permission.test.ts`.

**A star on a waiting tab** (U67): Needs you's ☆ on a waiting card (`NeedsApi.star`, Sidebar's: `tabSet { starred }`,
the user's alone: main.ts refuses it from an agent) sets `Tab.starred` while it waits; text.ts `needsSorted` puts the
starred waiting ones first, the oldest of them first, and ⌘J (App.tsx `needAfter`) walks that same list. core.ts
`sweepRunning` drops a star once its tab waits no more. Not a sidebar group's pin, nor a menu's Favorites.
`test/ask.test.ts`.

A67: a bot may answer an ask of its own agent (daemon/botAnswer.ts `botAgentAnswer`, a bot's `laki_answer`, out of
`ALWAYS_LOAD`: its group through `laki_more`): `Bot.answerAgents` on (botSet, the user's switch), a workspace whose
`fromBot` is that bot, and a choice question only (shared/ask.ts `waitKind` 'ask', not ExitPlanMode's plan, a secret or
a form); `core.answer` with the option's label checked. A permission stays the user's.

A132: a tab a bot opened (`byBot`), in any workspace, is its bot's to hear till you touch or promote it (phone.ts `delegated`; not once
the bot is off, deleted or out of that project, nor in a workspace it started and follows no more: `unfollowed`, your Stop following or a
batch's, nor while its Done check is over to you: its card and count are back). Touched (core's `touched`): typed in, messaged (Send later, Drafts, a late answer and a goal too), answered or marked unread.
Its turn's end or API error sets no `done` in the view (`TabView.delegated` says why; signed out: `done`, for the Inbox's row),
no push, no Quiet log line, and the window tells nothing (useDaemon.ts), so no card, count, Inbox row, Continue (nextStep) or notification. An ask, a secret, a
sign-in, a loop, Risk Hold's Keep, a Done check that's over to you and a bell you set on it still come. A question its bot may answer waits as in *its workspace*, below.

A workspace a bot started is muted for the user (daemon/phone.ts `botQuiet`, through `mutedWs` and wsView's `muted`,
`mutedBy: 'bot'`): while its bot follows it (`fromBot` not stopped or unfollowed, a batch step's (`batch`) while its batch runs (`batchHooks`); the bot not off; Bots and Laki AI on), the bot's
`muteWs` isn't false and its `muted` is unset (Unmute stores `false`, wsSet). Not while one of its agents waits on what
the bot can't answer (shared/ask.ts `botCant`, botAgentAnswer's rule: a permission, its hook's too before the menu is
read, a plan, a secret, a form, a wait whose menu wasn't read, a choice with `answerAgents` off): the view says unmuted then, so its notification, Needs
you, the Dock count and the phone push go as any other's. The wait card (agentWaits.ts) looks only at the user's mutes: a choice the bot let wait `waitCardAfter` shows too. A window it puts up (`phonePopup`)
and the bot's own `phoneFile` look only at the user's mutes (`ownMute`). `test/bot-follow.test.ts`. Each one is an Activity row
(`BotAct` kind `answer`, its `tab` and `q`) whose *Change* drafts the question into the tab's box (`tabDraft`) and
opens it.

An app's window (`laki screen`, `laki_device`; device.ts, agentAsks.ts `windowAsk`): an agent's list or picture of other
apps' windows is asked for once, or Always for that app's exact name (from that workspace, until Laki restarts). Its click
or keys there (C22, `handAsk`) are asked apart from a picture's, with the app, the window's title and the point or the
whole text (an Allow on the notification only when it shows all of it). `handWindow` checks before the ask and again after
it: the window is one this tab shot in the last 2 minutes (`shotsOf`), the same app and size, the point inside it, keys only
to that app's front window; never Laki, a terminal, System Settings, a password manager, the login window or a system
prompt (`HAND_NO` by name, `HAND_NO_ID` by bundle id: names are in the Mac's language), whoever asks; never in Recording
mode, never from remote access (`gates.ts`) or a sandboxed agent (`boxNo`). The events go to that app's process alone
(CoreGraphics' `CGEventPostToPid`, by JXA), what's sent on osascript's stdin (an argument shows in `ps`), a text as
`handStrokes`: one event per character, an emoji's two units together (R133). The daemon's log
and the workspace's say *clicked in Notes*, *typed in Notes*, never the text.

An agent's delete of a workspace (`laki rm`; agentAsks.ts `wsRmAsk`): a card names what goes with it, once only. Its own
worker (`ws.from`) goes unasked, only when nothing would. What goes is one list for every delete's question (R145,
shared/tools.ts `loseWords`, from `wsPeek`): the card, the CLI's `rm` (which stops with exit 1, `--force` past it) and
Laki AI's (`wsLose`). It names up to 5 submodules and ignored files, one with more than a plain path's characters in
quotes (an agent picks the name). A look that failed is `unseen`, *work Laki could not check*: asked about, never taken for
nothing. `trashLoses` says what the trash doesn't keep: submodule changes, ignored files, a paused merge or rebase; all of
it where `wsPeek` has `noTrash` (an SSH host, a codespace, the trash off, its folder not there). Tested in `test/worktrees.test.ts`.

**From a terminal** (A122, `src/cli/answer.ts`): `laki answer <ws>` shows the ask as the view has it (an agent's control characters out,
a hidden one by its code) and keeps its `askMark` (shared/ask.ts: the question, what it touches and where, its choices) in `<data>/cli-asks.json`,
one for each open tab; with a number, `answer { tab, n,
label, seen, say }`: core refuses when the mark of what's on screen is another. The mark stays after an answer (the same command again never
answers the next question unseen), and an agent's look doesn't move it. A command cut short or run outside the workspace says so. A plan, a secret, a form, several questions, one a rule for
the night holds: the window's. Yours only (gates.ts); no MCP tool.

**A note with any answer** (C48): Needs you and the Reader draw *Add a note* under an ask's choices (`useSayWhy`'s `notes`): with words
in it each choice that may carry them (`shared/ask.ts` `notable`: not a standing one, one that lets a secret through, nor one that opens
a text of its own) sends them with `answer { say, note: true }`. A yes's go as `sayAfter` sends a plain no's: one message once the ask is
gone, into the running turn, or queued for an agent that takes none (never stopped for it). Without `note` (the CLI, the bubbles, the
island, Slack, Telegram, a bot, a rule) words go with a no only. A question that changed meanwhile: refused, the words stay in the box.

An ask for a secret over a restart (R193, `secrets.ts`): each open one is in `<data>/secret-asks.json` (0600: names and which fields are plain,
never a value); `secretsBack`, after the tabs are back, shows its card again (`restarted`) for what's left of SECRET_WAIT, if its tab
is an agent's and runs (a shell's is dropped). Its `laki secret` is gone, so the answer (or the refusal) is one message queued to the agent, with the file's path (its
agent ended: refused, the file goes, the card stays till it runs again); asked again under the same
name, the new card takes its place. It holds nothing else back (`shared/ask.ts` `secretHolds`): the agent went on, so its next permission is
a rule's or yours to answer; Needs you says the secret while the tab asks nothing else. `test/secrets-kept.test.ts`.
