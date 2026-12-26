# Bots: what waits for you, and what waits for their limits

## A card kept for the Inbox (A130)

What needs the user's Yes all the same (A130, `askWay.ts`: a delete, a relay's card, an archive or a tab of another's
workspace on its own turn) is `ownerAsk.ts`' `inboxCard`: an `AiAsk` with `inbox` and `until` (`INBOX_TTL`, 4 h) in
its chat (kept past `KEEP`, by a typed yes and by a wake-up; it holds no rotation back but its own), `BotView.cards`,
counted by `botCards` (the badge, the menu bar's Inbox, Needs you). The same act and ids (`askKey`): the same card; 3
open a bot. `aiAnswer` hands it to `inboxAnswer`: its time, a delete and a relay by Laki's window alone, Telegram
none; `doItems` looks at each again (`inboxStill`: gone, archived, an agent at work that wasn't as it was shown;
`doOne`'s own look at a delete's losses), saves after each, and `inboxBack` goes on with the rest after a restart;
`botReport` tells the bot once. A call from a chat with no turn at work stays refused (`asking`): its key went with
its turn, so nobody can tell whose it is. `ASKS_ITSELF`: these tools are listed as writes to Laki AI's own backends
(codex exec refuses what it can't ask about; not tried with a real codex).

## A task past its bot's spend or plan (A131)

A131: a kept ask whose bot is past its spend a day, or whose backend's plan is at its limit (`botHold.ts` `holdNow`;
the plan as the scheduled tasks read it, `planLook`, before any kept ask may start, one back from a restart too; none for a bot with fallbacks), is `held` in that line
(`holdLine`): first in line, with why and till when, in `BotView.tasksHeld`; `botMessage` answers `held`, and the same
words from the same sender, with the same files by what's in them (`key`), are one. `botsWake` looks again at each turn's end, each tick (`heldTick`) and as
the cap is set: past the hold it drops what is over (`aboutOver`: the workspaces, PRs and tasks its text names, open
as it was given, a PR not scanned yet since a start still open; its sender gone) and gives the rest one by one, `holdNow` before each; no room is reserved.
`botHeldDrop` is the user's Cancel (its routine's run is stopped, not failed). A routine's run waits as `running`, its start
said with the same words (`botHooks.held`); while it does, its next due ones are skipped. A workflow's and a room's
asks aren't kept: refused as before; so is the user's own message (`botMay`).

**Followed by** (V103): a workspace you gave to a bot says it in the status bar in the place of *Created by*
(`StatusBar.tsx`, `followedBy` in shared/types.ts: the bot there and on; its follow stopped: muted); its menu has the bot's
chat, menus.ts' own *Take back* (`botItems`) and the maker. `test/creator.test.ts`.

**A batch's workspace** (A126): its bot's for its steps' own tabs alone (phone.ts `botQuiet`'s `of`, `batchHooks.at`): a tab of
yours there that asks is pushed and lifts the workspace's mute in the view; the worker's own question stays the bot's.

**A held batch on the phone** (M42): `botBatch.ts` `heldPhone` pushes it as an ask (phone.ts `phoneBatchHeld`: Quiet, a muted
or hidden workspace or project: none; at the Mac: after pushAfter), with `phoneDo`'s choices (*Retry failed*, *Reduce with n* or *Run reduce
again*, *Cancel*; never *Allow the changes*). A tap acts while the batch is held as it was pushed (`batchHooks.held`, its steps'
states and tries); it goes on any other way: the buttons go (`stillAsks`). Not pushed again after a restart.

**What changed, in a turn end's line** (A120): bots.ts `changedIn` reads the workspace's diff then (`wsStat` `fresh`, never the last scan's), says it
(shared/botDone.ts `changedLine`: the branch against its base) after *ended its turn* or its passed Done check, before the quote; the bot's wake-up
waits for it (`reading`), 2 s at most, then goes without. None on an error, a limit, a failed check or with no git;
the project's own folder (against HEAD, so a commit isn't seen) never says *no file changed*.
