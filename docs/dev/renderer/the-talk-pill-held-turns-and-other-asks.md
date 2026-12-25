## The talk pill: held turns, a no with its reason, other agents' asks

**A held turn out loud** (B11): turns.ts `heldCard`'s alert carries `hold` (`tab`, its file and reason; `alertShow` takes it
from Laki only). useDaemon: with *Speak asks* on, shared/speak.ts `heldSpoken` says it at once, "Turn held in ship.ts: npm
publish. Keep or undo?" (never the line, a secret's shape *hidden*; never in Quiet, Recording mode, a private workspace, or on
speakers with Only on headphones). Main's `notify` reads it though the pill is open (`card.held`; any other speech waits for it to
close); a conversation's pill says it itself (`talk-note` with `alert`), whatever *Speak asks* says. The turn's own *finished* comes as
it's kept (phone.ts `riskTold`, as before). Main keeps the held cards' ids (`heldAlerts`, cards.ts: added by `notify`, gone with
`card-gone`) and tells the pill the newest (`talk-held`): with one up, `heldWord` ("keep", "undo", the whole answer) shows
2 s, then `talk-answer` `alert:<id>` sends `alertAnswer`. Off with *Answer asks by voice*.

**No, and why** (B12): talk.ts `spokenNo`, a no word, a pause or a *because*, then its words ("no, because …", "deny, use
vitest"; "no I meant the other file" stays a message): the ask of the agent it goes to gets
its `denyOf` choice with `say`. The small windows (the pinned card, the island, the reply window, the cards on screen, the menu
bar's Inbox) have `sayWhy.ts`: ✎ beside that choice, ⌥-click on it or N, a line, ⏎. `floater-answer`, `talk-answer` and `ask-act`
pass `say` on (ask.ts `sayOf`, tray.ts `answerCall`); core's `answer` takes it with a no only. Windows are panels: typing there never
brings Laki forward. The workers' dock and the plan strip use Diff.tsx `useSayWhy`.

**Other agents' asks in a conversation** (B14): `convo.agent` is who it's with: the agent a message or an answer went to, or
whose ask was read. talk.ts `convoTake` decides each `talk-note`: its finish or ask is read; another's finish is nothing; another's
ask is kept (`convo.later`, one a tab, the oldest first; `+N waiting` on the pill); a held turn is read at once (nothing said to it in a minute: it waits for its agent again). A spoken yes or no never
answers a kept ask: you haven't heard it. "next", a click on
`+N waiting`, or the agent's finish reads the oldest (`later`: one answered meanwhile is skipped, main's `talk-list`) and the conversation
goes on with that agent.

**A reminder said** (W38): `remindCall` (shared/remindSaid.ts) reads "Remind me…", "Reminder: …", "Нагадай…" at the very start,
after the ask cards and a night's rule (X32), before windows, asks and routes; its time words, in English for when.ts
`whenOf`, at the start or the end. The pill shows it 2 s (Tab: a message instead), then `talk-remind` → `reminderAdd`; the
phone's button calls it itself (Answer only too). No time: `remind` holds it, the pill listens once more (`remindWhen`), the
phone's next recording within a minute is the time. Off with *Route by first words*. `test/talk.test.ts`.

B37: with no hour said anywhere, a part of the day gets one (`PART`: morning 9am, afternoon 2pm, evening 6pm, night 8pm; its bare word at the end
doesn't); щопонеділка…, щоранку, опівдні, опівночі, післязавтра are read too. Never guessed, so it asks: one of today's past already (*tonight* at 22:00),
an hour said that isn't read (`HOUR_SAID`: half past nine, PR 12 in the morning), what the text is about (`ITS`: a table for Friday night), a
second time or a day left out (`MORE`: every morning and evening); a question (*what we did this morning*) goes to the agent.
