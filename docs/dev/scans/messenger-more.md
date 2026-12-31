# Telegram and Slack: what came late, albums, bots

[notifications.md](notifications.md) has the rest: the loop, topics, the gate, the levels.

**Late messages (M48, `tgLate.ts`).** A message older than `STALE` (2 minutes: the Mac slept, Laki was off) waits in memory
(`lateAdd`; the newest 20, a day), and once the backlog is read (`behind` over) `lateTell` answers once for all of them, *Laki
was off when you sent…*, each one's time and first 60 characters, with *Send now* and *Drop* (`nav:ls`, `nav:ld` and the
list's id: a newer list's answer makes an older one's buttons say *Done already*). Each then goes through `taken`, take's path
past the age check, oldest first. `/new`, `/stop` and `/stopall` are only named. Unpair, another person, Telegram off or a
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
