# Telegram and Slack: what came late, albums, bots

[notifications.md](notifications.md) has the rest: the loop, topics, the gate, the levels.

**Late messages (M48, `tgLate.ts`).** A message older than `STALE` (2 minutes: the Mac slept, Laki was off) waits in memory
(`lateAdd`; the newest 20, a day), and once the backlog is read (`behind` over) `lateTell` answers once for all of them, *Laki
was off when you sent…*, each one's time and first 60 characters, with *Send now* and *Drop* (`nav:ls`, `nav:ld` and the
list's id: a newer list's answer makes an older one's buttons say *Done already*). Each then goes through `taken`, take's path
past the age check, oldest first. `/new`, `/stop` and `/stopall` are only named. Unpair, another person, Telegram off or a
restart empties it.
