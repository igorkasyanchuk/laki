### Interrupts

Esc or ⌃C ends a Claude/Codex turn without any hook. `input` sees the key and `interrupted` checks the
bottom 15 lines for "Interrupted" or claude's "User declined to answer questions" (an Esc on AskUserQuestion's menu),
below any line that says it still works (`BUSY`) and, for a waiting tab, with no menu left (`Session.ask`), a few times
over 12s; a `running` hook in between cancels it. The ask's `perm` goes with it. A turn can also end
with no hook and no key (a resumed chat's recap): `sweepRunning` (every 2s) sets a running tab idle after 4s
without output when its last 15 lines lack "esc to interrupt" (claude and codex show it, and redraw, while
they work).
An Esc typed before its turn began (a prompt still on its way): that turn's first hook ends those checks, and `sweepRunning` settles it: a quiet screen with
*Interrupted* under an old `esc to interrupt` line is idle (`escEnded`), unless the title says it works. Only after an Esc or ⌃C (`stopKey`), this turn's or up to
30 s before it: a draft or codex's title may say the word under a line that still works. A bot that waits on it is told (`followStopped`), once an Esc (`stopTold`).

`send`'s `mode` (#4, core's `sendMode`; `laki send --queue|--steer|--interrupt`, MCP's `laki_send` `mode`): to an agent
at work (running, no limit, awake, under its cap) `queue` is `whenIdle`, `steer` is `send`'s own `steer` where the
tab's agent reads what's typed while it works (`steerable`: below; one of yours queued ahead of it still queues it; an agent's is `soon`, never yours), else it's interrupted: Esc (`input`), up to 5 s for `idle`, then typed ahead of the
queue (deliver waits 800 ms after a turn's end, and finds it running). An idle agent gets it now; one that asks
something, is at a limit, asleep or over its cap is never stopped (`send`'s rules queue it); a terminal: now. `soon`
(R165) is what `laki send`, `laki_send` and a reply (`laki_inbox`) send when no mode is said: `steer` with nothing ever interrupted.

**Send at once** (R165, queue.ts): your own words (`send`'s `steer`: the Reader, the voice window and the talk pill, a file
dropped on the floating card, the quick bar, Needs you's reply, drafts, a side chat, a review, saved actions, Slack,
Telegram) go into the running turn, past Laki's queue, where `steerable` says so: `AGENT_CAPS`' `steer` true, and the
switch on (the profile's own `steer`, else `settings.steer`, on unless false). `send`'s `soon` goes the same way and is
never yours: another agent's, bot's or client's message (still signed and fenced), and what Laki writes on your click
(*Ask the agent to fix CI*, a conflict, a check's output, Ship's and the quick check's findings, an extension's prompt,
an alert's answer: the renderer's `send` with `soon`, pr.ts `tellAgent`). It waits behind one of yours or another soon
one (`tab.queueSoon`), a held queue and a held turn; `joinTurn` types it in with yours, in the order they came. Laki's
own automatic ones (a PR's fix rounds, workflows, schedules, `laki ask`, a goal, a lead's news) keep the turn's end. What keeps yours in `tab.queue`: an ask, a plan limit, sleep or a start (`joins`: nothing typed in that
session yet), the spend cap, Risk Hold, an older one of yours there. A queue you held (Stop, Stop all, a turn undone:
`queueHeld`) holds none of what you write since: it goes, idle or mid-turn, and the held ones stay till Resume queue. A failed turn
(`rt.failed`, C46) with yours first in the queue holds it the same way, `heldWhy: 'failed'` (`failHold`), till Resume queue or a turn that ends clean;
Settings' *Continue after an API error* goes over it. `tab.queueMine` says which are
yours (by text, state.json), so one of Laki's or another agent's waiting for the turn's end holds none of yours back;
`joinTurn` types yours in, in order, 300 ms after an ask is answered and at each `sweepRunning`. A /command or ! line of
yours that waited keeps the turn's end, and yours after it. `send`'s reply says `why` one waits (`queueWhy`,
shared/queueText.ts: the strip's, the button's and the toasts' words too, `sentWords`).

**What's on its way** (R177): a message that left the queue, or was sent straight, is a flight till its Enter is written; its tab keeps
it (`flying`, never in the view) from the paste to that Enter, which only counts once the pty host's connection took it (`unsent`). A
stop ends every flight before its Enter (`flightsStop`), a crash just leaves them: `flyBack`, as the next daemon has adopted its
terminals, puts them first in the queue as they were (whose, its follow), its text already in a living terminal's box: the Enter alone
(`leftIn`). A resumed agent's queue goes once its prompt is up (`restoreNow`, `deliver`'s rules), as no turn's end is to come; so does
an adopted one's that is idle (`flyBack`), unless a line of yours is half typed in its box (`halfBack`, read off its screen).

**Half a line of yours** (R184): words you typed in its box and haven't sent (`half`, core.ts `youTyped`: keys, or an insert)
hold what Laki would type there: `deliver`, `joins` and any `send` to it wait in the queue (`why`: *you are typing in its
box*, the tab's `typing`), so neither goes with the other. ⏎, ⌃C, ⌃U, a new process, or its box seen empty (`halfScan` each
sweep while something waits: `boxEmpty` of `litText`, an agent's dim hint left out) lets them go 0.8 s later. After 10
minutes with no key the strip says how long. *Send now* goes all the same.

A menu gets no key: right before its paste, and again before its Enter, such a message is checked (`barred`: the tab
waiting, `Session.ask` with no working line under it, `menuUp`); it and the ones after it go back to the queue once, in
order. One whose text is in the box already (`leftIn`) gets its Enter alone later.

*In Laki's queue*: the agent hasn't got it. *Delivered*: typed into its terminal, in the agent's own queue, which Laki
can't take back. *Read*: only a real sign: Claude's chat file has it as a `queued_command` attachment (`ReaderLine.mid`,
share.ts chatOf). Codex gives none, so it stays Delivered till its chat has the line.

| agent | takes a message mid-turn | read when | checked live |
|---|---|---|---|
| Claude Code | yes, by its chat file's `queued_command` | at its next step | not checked for R165 |
| Codex | yes (as before R165) | at its next step | not checked for R165 |
| Grok, Antigravity, OpenCode, Pi | unknown: Laki's queue | | not checked |
| Cursor | unknown (its box says *Add a follow-up* while it works): Laki's queue | | not checked |

An agent goes to true in `AGENT_CAPS` once it's tried live (an isolated `LAKI_HOME`, docs/dev/in-laki.md): several quick
messages mid-turn, in order, none lost or doubled, its work not stopped.

**Suggested tasks** (#5, `daemon/suggest.ts`): `suggest` (an agent's, `laki suggest`, MCP's `laki_suggest`) adds a
`Suggestion` to its tab's workspace (`Workspace.suggests`; no agent caller: `ws`); the same title while open is that
one (`again`), a dismissed one's title is refused, `withdraw` takes back one not answered. `suggestAnswer` (yours:
AGENT_NO, ANSWER_NO) starts it (`wsNew` in its project with its prompt and title, no `fromTab`), dismisses it, or marks
it `started` with the workspace New workspace made (Edit first: the renderer's `newInit.suggested`). The answered stay,
`SUGGEST_MAX` of each, so neither comes back. The card: panels.tsx `SuggestStrip` under the tab that suggested it (gone:
the workspace's first agent's), a bulb on its row.

Risk Hold (`settings.riskHold`, phrases; X26, turns.ts): as a clean claude or codex turn ends, `hold` reads the lines it added
(`heldLine`: its riskiest, else `holdLine`'s first; a file over 5,000 added lines and a read past `HOLD_MS`, 4 s, are said in
the workspace's log). From the turn's end till that's read, and while it's held after, `riskGate.held` is true: `deliver` types
nothing queued, `send` with whenIdle queues (your own message, `steer`, goes on from it), and what goes on from a turn's end
waits (phone.ts `unheld`: the notification, `turn.done`, a workflow, a batch, a schedule's run, a bot's event). A hit is `Tab.riskHeld`
(its line masked, its trees; state.json) and a card: *Keep* tells and delivers, *Undo turn* (`turnUndo`, also from the turn's
card or a rewind) leaves a queue held (`queueHeld`), × leaves it held. Its next turn lets it go. A restart asks again
(`restoreHeldTurns`, R50), unless its files moved on. U50: it waits for you as a question does (nextStep.ts: Needs you,
counted, the Board's Answer, the next step), on its card and over the Ship sheet's files (HeldTurn.tsx): `riskKeep { tab, at }`
(GATES: the user's, at Answer only too; `at` the held turn it was drawn for), Undo turn (`turnUndo`), and its line (`RiskHeld.n`) in Review. A workflow's agent timeout stands still meanwhile.

Wait for background work (`settings.bgHold`, off unless true; bgHold.ts): a claude turn that ends cleanly (not failed, a limit, a sign-out, nor a Done check to follow) with its Stop's `background_tasks` still running (not a teammate's) ends, but its telling (the ●, the `turn` done event's notification and sound, the phone push: core's closure) waits in `Runtime.bgHold` (the tab view's `bgHold`, its start: the renderer's `shownStatus` says running, the Words row *Working in the background*). `bgHoldScan` (sweepRunning's) tells it once the meters' background (its transcript, `meterRead` as it's held) has none running, or `BG_MS` (stuck.ts, 20 minutes) past it; a new turn drops it (that turn's end tells).
U364: the working mark doesn't wait for that setting: an idle tab with `background.now` (the meters') shows as running, *Working in the background* on its row, for as long as it runs (text.ts `bgNow`, `shownStatus`, `rowFact`; `test/bg-spinner.test.ts`).

A turn that ends on an API error (`turn`'s `failed`, not a limit, a refused model or an Esc) keeps its line in `r.failed` (the view's `failed`, only while idle) until a new turn or `failDismiss`: the Reader, Needs you, One next step and the palette offer Continue, which is `send`'s `continue`. `settings.continueOnError`: `continueLater`, once per turn (`autoContinued`, `contSent`: a UserPromptSubmit that isn't its continue starts over), `LAKI_CONTINUE_MS` later, never in a workflow's tab.

R373, this Mac offline (`offline.ts`; `shared/netFail.ts`, the one test of a network failure's words, a schedule's retry and an extension's fetch use it too): known from a turn that failed with nothing reachable (`offlineSaid`),
or from no interface with an address as a prompt is about to go; then `look` every 10 s till a name resolves (or the outbound proxy answers). Nothing is polled while online. Meanwhile `netHolds` keeps `send`, `deliver` and a
new chat's first prompt in the queue (Send now goes anyway), and the failed turn's `turnEnds` say `again`, so a batch's step, a bot that waits and a schedule's run go on. Back: the queues go, and `sayContinue`
(core.ts, `continueLater`'s too) says *continue* once to each, three failures in a row at most (`netOk` as one ends well). Not held: a host's agent, opencode, pi, one whose env names a localhost address. The tab's `offline`
draws a line in `StopStrip.tsx`. Tested in `test/offline.test.ts`, whose rig is offline while its file is there (`LAKI_OFFLINE_FILE`).

A running claude's permission mode: the footer (`claudeMode`), `tabMode`, the chip (`Reader.tsx` `modeItems`, also the tab's menu). S9: `claudeMode` says `default` only with the footer on screen (`FOOT_SEEN`: the input box's rule or `>` prompt, or `? for shortcuts`); without it (a transcript view, a menu, a start not drawn yet) it's `undefined`: the tab keeps the last mode seen with `modeUnknown` (the chip reads *Mode unknown*, its tip the last one), and `tabMode` refuses to press from a mode it can't read. ponytail: the marks are from Claude Code's screens as known in Nov 2026; a build that draws none of them would read as unknown. Not kept across a restart: a resume starts as `t.perm` says. An agent's `tabMode` is refused, and so is the key itself (main.ts `shiftTabNo`, for `input` and `send`: `SHIFT_TAB`, and `keyTail`, per tab, for an Esc in one call and `[Z` in the next, `queueNow`'s Esc too, moved only by `input` as a `send` may just be queued; a plain Esc goes through; `send`'s own escapes are stripped by `typeInto`, `noKeys`). ponytail: only those bytes: a key rebound in claude's `keybindings.json` or a slash command typed isn't.

A workspace made by hand handed to a lead later (`lead.ts` `wsLead`: its ⋯'s *Make it a worker of…* and *Detach from
its lead*, `laki worker attach|detach`): `from` and `fromTab` as `wsNew` from an agent sets them, so its lead's dock,
asks, *Created by* and stuck notes follow, and that agent's `ownWs` powers over it. The user's alone (agents refused).
Refused: an archived one, a lead that isn't a tracked agent or sits in it, one whose lead tab is still there (detach
first), and a cycle (up the lead's own `fromTab` chain, 50 at most). The lead is told once, queued for its turn's end.
`test/ws-lead.test.ts`.

At a plan limit (X49, stuck.ts' `limit` kind): told whoever opened the workspace, a lead or you (`limitTold`, once a
stretch): with no lead its view's `stuck` too (Needs you's card), and `stuckHooks.limit` (main.ts) pushes it to the phone
(phone.ts `limitPhone`: its reset, and *Continue on <the other agent>* while one's profile is on; held while you're at the
Mac, as a turn's end; its tap kept while the tab is at its limit, `stillAsks`). That button, and the card's, is `limitGoOn` (handoff.ts; the user's alone): a tab of the paired agent (claude and codex, each the other's) in
the same workspace and its dirty tree, `perm: ''` (its agent's own mode, which asks), and X40's `handoff` draft of what
was done; never a new workspace, nothing sent. One tab per limit (`Runtime.wentOn`, cleared as the tab works again).
