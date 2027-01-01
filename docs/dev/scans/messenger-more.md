# Telegram and Slack: what came late, albums, bots

[notifications.md](notifications.md) has the rest: the loop, topics, the gate, the levels.

**Late messages (M48, `tgLate.ts`).** A message older than `STALE` (2 minutes: the Mac slept, Laki was off) waits in memory
(`lateAdd`; the newest 20, a day), and once the backlog is read (`behind` over) `lateTell` answers once for all of them, *Laki
was off when you sent…*, each one's time and first 60 characters, with *Send now* and *Drop* (`nav:ls`, `nav:ld` and the
list's id: a newer list's answer makes an older one's buttons say *Done already*). Each then goes through `taken`, take's path
past the age check, oldest first; one for Laki AI or a bot goes once the one before is answered. `/new`, `/stop` and `/stopall` are only named. Unpair, another person, Telegram off or a
restart empties it.

**Albums (M49, `tgAlbum.ts`).** Telegram sends an album as messages of their own with one `media_group_id`, the words on one
of them. `albumAdd` gathers them by chat, topic and group (1.5 s after the last, `LAKI_TG_ALBUM_MS`; ten at once) and `taken`
gets one message: the first part's reply and topic, whichever words there are, `album` its parts in order. `filesIn` saves
each part's file: one that fails is named (*Not taken: 2 of 3 (…)*), the rest go on; none: nothing is sent. Late ones are one
line of the late list. A restart within that moment loses the album.

**Bots in /status and /bots (M50, `botLines.ts`).** `statusGroups` (Telegram's /status, Slack's status) has *Bots that ask*
after the workflows: name, how long, and the question (`redact`ed, 200 characters; none with titles only, nor in Recording
mode when the bot works in a private project or in every one and one is private). /bots' line (`botLine`): off, paused, asks
you, working or idle and how long, `$x of $y today` with a cap or a spend. It only reads.

**The bots' day (M52, `botsDaily.ts`, `shared/botsDaily.ts`).** `settings.botsDaily` `{ at, to, spend? }` (Laki's window's
alone: AGENT_SETTINGS_NO). `botsDailyTick`, on the schedule's tick (botWork.ts `botsTick`): the last due time (today's or
yesterday's, local), not sent yet (`state.botsDailyDay`, on disk before it goes) nor due before its time was set (`state.botsDailyFrom`: 18:00 set at 19:00
is from tomorrow), 3 hours late at most, not while Do not
disturb is on. `dailyText`: `botsDigest` since the day before's time, six bots, each one's numbers and first Done, then who
asks; 10 lines, 1,500 characters, `redact`ed; nothing: no message. In Recording mode a bot that may work in a private project
is left out whole. It goes as a push (`phone.ts` `send`), so titles only and M38's failures hold. `botsDailyNow`: Send now.

**A tap after a restart** (M47, `phoneAsks.ts`, phone.ts `asksBack`): a tab's menu or a run's wait pushed with buttons is
kept in `<data>/phone-asks.json` (0600, no backup): its nonce, the tab or run, a sha256 of its choices, the no's number,
its message ids, until when; never the question, a label or a command. The next daemon holds them in `late` (`prune`
doesn't see them) till its terminals are taken back (`ptyAdopt`) and drawn: the same choices, and it's in `awaiting`
again, its card as it was; others, none or past its day: the card says *It moved on while Laki restarted*, and a tab that
still waits is pushed anew, once. A menu not drawn is looked for twice a second, 60 s at most; a tap meanwhile waits 10 s
(`asksSettled`). A grouped ask's, an extension's, a held turn's, a popup's and remote access's Keep are only ended. After
one, the card's words are the menu's question: the command isn't kept. `ponytail:` ntfy taps made while no daemon ran
aren't read (its cursor starts as it does).
