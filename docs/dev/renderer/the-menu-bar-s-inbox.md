## The menu bar's Inbox

Settings › General › Menu bar click (`settings.menuBarClick`: `'inbox'`, unset the menu; macOS): App sends
`shared/tray.ts` `inboxOf(view, said, explain)` with the badge (the view as drawn: Recording mode's private workspaces already
out): B23: after them, each agent's window that waits (nextStep.ts `popupWaits`, as the badge counts: its tab `@popup:<id>`,
its safe choices by talk.ts `popupTaps` as `alert` actions, a form none: its click opens it; the app's `popups` in the floats
opts also let the talk pill's spoken pick answer one with no bubble, main's `talkPops`); the agents waiting on you, the oldest first, each with its question (else its last waiting turn's words) and its
menu's choices (9 at most; a standing one's `scope`, its words whole: the card draws its rule, broad in the warning
color), its Edit's or Write's `diff`, `explain` for a command with Laki AI on and the `ask.explain` cap (main's
`inboxCards` cuts the diff to 4,000 characters and keeps an explanation over the list's updates while its ask is the
same; `ask-explain` takes the Inbox's sender as the cards'), then the workflow runs that ask (B8: nextStep.ts
`flowWaits`, 5 at most: `run`, a card with no tab, its choices `flowAnswer`'s with the question as shown; a confirm's
`click`: no key answers it; Open: its run's page, `&open=<run>`), then 3 at work, then 3 finished (`kind: 'done'`: done and
idle, the newest `needAt` first; main's card: tone `ok`, `reply`); muted and archived workspaces aside (`agentShown`, the bubbles', the island's and the talk pill's rule too: B28, appFloats.ts). The badge's `sum`:
`today` (costs on, not in Recording mode) and `quiet` (the view's `dnd`); main adds `voice` (`floats.cloudVoice`). Main (`barInbox`) then sets no context
menu on the tray: its `click` opens `inboxOpen`, its `right-click` pops the menu (`trayBuilt`). The panel is the cards'
page, `ask.html?window=inbox` (`&solid` with Reduce transparency: a solid window, else the `popover` vibrancy), a
non-activating panel under `tray.getBounds()`, hidden on blur and on Esc (a click on the icon that blurred it doesn't open
it again: `inboxHid`). ask.ts in that mode: no ×, no Close all, "Nothing waits on you", then New task… (`inbox-new`: the
quick bar with the words). Over the cards a Quiet row (`inbox-quiet`: the daemon's `dndSet`, 30 or 60 minutes, 0 `{ off }`;
on: until when, End). A finished card's Reply opens a one-line box (`inbox-reply`: the card must be `reply`, the text 20,000
characters at most, the daemon's `send` to its tab with `whenIdle`, `steer` and `agent`: never keys into a permission menu that came up since (queued: *Queued*), never a shell; Laki's window isn't shown or focused. B31: a notification's Reply goes the same way with `words`: a question in words, no menu on screen, gets it now, as its answer; refused, a card keeps what you wrote), with a mic when `voice`
(voiceRec.ts `recordMic`, then `inbox-voice`: the daemon's `voiceText`, only with Cloud on; the mic is let go on blur).
What's typed survives the list being drawn again; a ResizeObserver keeps `ask-size` on the page's height. Its IPC is
ask.html's (`ask-act`, `ask-open`, `ask-size`, `ask-close`) and these, each checked by
`inboxSender` (its window, and `from(e, 'inbox')`: guards.ts `pageIs`); a choice goes through `answer`, as a card's.
Four cards or more: a Filter field (`filterEl`, by title and words, kept across draws; `draw()` redraws from the last
cards without main). Allow N safe: tray.ts `inboxOf` marks an ask `safe` when shared/ask.ts `bulkOk` passes (sandboxed
as Needs you counts it) and it has its own time (`Ask.at`); with two or more, the button calls `inbox-allow-safe`:
main takes the cards marked safe, reads the daemon's view (`state`) and answers each only while it still waits on that
ask (`at`), `bulkOk` still passes and `bulkPick`'s plain yes (never a standing choice) is there, with its words
(`answer`'s label); the rest stay, counted on the page.

B2: *While sharing the screen* (`settings.autoRecording`, the window's `floats` opts' `autoRec`): menu.ts `shareLook`
runs `ps -axco comm` every 5 s (macOS, not while locked) and guards.ts `shareStep` (a pure state machine: what it
turned on, `sure` once the badge shows it, `paused` by Pause Once or one you turned off) says what to set: `settingsSet
{ recording }`, `settingsSet { broadcast }` (B32: by the same rules) and `dndSet { on | off }`. The tray menu shows *Screen
shared: … on* (`shareSays`) and *Pause Once* while it holds, the Inbox a *Screen shared* row with *Pause once* (its sum's `share`; `inbox-share`).
guards.ts `SHARE_PROCS` (CptHost, ScreenSharingAgent, screencapture); a browser's share and mirroring aren't seen.

**Bots that ask** (B38, nextStep.ts `botWaits`): one row a bot, whatever it asks with (botRows.ts: its kept card, A130, or its
question, *And n more*), the longest waiting first; none for one off or with Notifications: Off; in Recording mode its name
alone, and none when all it asks is about a private workspace (`veiled`). The one list behind `badgeOf`, the title bar's
count, `stateOf`, the Dock's count and menu, `inboxOf` and the bubbles. Its tab is `@bot:<id>` (island.ts `BOT_TO`):
main's `show` opens its chat. The Inbox's options are botRows.ts `askPress`'s (none: a kept card, a secret, one to read in
full): `ask-act` calls `aiAnswer` and waits 1.5 s at most, which is when a refusal (answered meanwhile) comes; the call itself
ends with the bot's turn. A bubble (the edge only, after the agents that ask, inside `floaterMax`) opens the chat; it isn't
in the talk pill's list nor *Say it*'s (`sendVoice`: a bot is there by its name), and takes no drop or reply.
