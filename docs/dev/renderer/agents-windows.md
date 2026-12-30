# What agents put on your screen

`popupShow` (laki_show, laki_popup of before, `laki show --view`, a workflow's Show you block) ends in a window or a corner
card of the app's. The queue is `shared/showQueue.ts`, pure; its state is App's `showQ`, fed by `useDaemon.ts`' `show`.

- **The queue (U56)**: `{ up, next, cards }`. One window is up; the ones that come meanwhile wait in `next`, in turn. A window
  that comes while you type (`TYPING_MS`, 1.5 s since the last key that writes, heard on `window` before xterm.js) or over
  another dialog (`dialog[open], .overlay`) is a card with *Show* instead. Nothing that asks (`choices`, or the event's
  `waits`) is ever dropped; cards that only tell are capped at 50. `showCards` draws three, the asking ones first, and
  *+N more: <who>* for the rest. Opening a run (`showAside`) turns what waited into cards.
- **The keyboard**: `ShownDialog` is a `Modal` (showModal, the top layer). Nothing in it takes the focus but the window
  itself, so a ⏎ meant for a terminal picks no choice; Esc is Modal's, for the top dialog alone. The next window uses the
  same Modal, so the focus goes back where it was once the last closes; one opened from its card, or a card answered, goes
  back to `before` (the last place outside them).
- **What it shows** (F34, F35, A45): `ShownBody.tsx`, loaded with the first one that has more than words. A file comes as
  its name, kind and path in its workspace; the bytes by `popupFile`. Two pictures: `ImageCompare` (V43: its divider on
  them, dragged with pointer capture, text.ts `compareAt` and `compareFade`; 1-4, ← →, Space with the focus in it). A page or Markdown:
  `ArtifactPane`, the artifact viewer's inside (`Artifacts.tsx`, out of panels.tsx and loaded as one opens), its props from
  Dialogs.tsx' `artProps`. A PDF, a Word document, slides (F67: `PdfView`, `DocView`, `SlidesView`, lazy; a PDF's notes go
  to the agent's tab while it's open), a workbook's sheets (`Sheets`), a sound: shownView.ts picks by what `popupFile`
  read. Anything without a viewer, or one that can't be read (why: locked, too big): a card with Quick Look, Open, Show in Finder.
- **Recently shown** (U60, `RecentShown.tsx`): `showsRecent`, a click `showAgain` and `showAdd` with what comes back: no
  `waits`, no `choices`, an id the daemon has no popup for, so nothing can be answered.
- **One picture or video alone** (V48): the window is as big as it needs (`fitShowBox`: never larger than the picture, 88% of
  the window at most), set as `--show-w` and `--show-h` once its size is known; anything else keeps the full size.
- **Several files** (V52): a strip of 56px thumbnails (`Thumb`, a picture read after the one shown, over 4 MB its icon),
  ← → between them, its ring slid by slide.ts. A file is read once while its window is up (`useFile`).
- **Waiting elsewhere** (F36): Needs you's `PopupRow` and the Board's card name each window that waits and how long it still
  does; *Answer* is `showPick` (up now, the one that was next). M22: with `NeedsApi.popupAnswer`, its buttons are there too
  (talk.ts `popupTaps`: its choices or a one-field form's options, `POPUP_TAPS` at most, none with a secret's shape; else
  *Answer* alone), each a `popupAnswer`; the phone's talk button (Phone.tsx, talk.ts `phoneCall` with the waiting `popups`,
  newest first) answers the newest window's choice from a short phrase (`popupPick`: *the left one*), never a form.
  The menu bar (B16, tray.ts `stateOf` and App's `trayItems`) counts and lists them, and a bubble has a *?* under it
  (appFloats.ts `popup`, floater.ts `.fl-ask`): both come back as `focus-tab` with `POPUP` and the id.
  U138: a notification or a card with no tab (a bot, a workflow run, a stuck PR, a scheduled run, a reminder): api.ts `notify` keeps its callback
  (noteClicks.ts `keepClick`, 50) and gives main its id (`CLICK`, the window's load and a number) where a tab's would go; cards.ts takes it as no tab (no Reply, no ask,
  no `tab:` key) but for the click, `show` sends it to the first window alone (it keeps them), and `runClick` runs it once.
- **Stays up** (A69): a popup with `stay` (its `ev.stay`) answered by an action (a ui control's, a live page's
  `laki.action`: shared/showBridge.ts' `action`, its name with the value) settles its wait (alerts.ts `waits`' `settle`)
  with `open: true`; `popupBusy` marks it *Updating…* (showQueue.ts `showBusy`) till the `update` clears it: its choices,
  form and page Send are off meanwhile, and `send` throws (what asked keeps its answer and says why). R80: closed then (its
  agent's `close: true`, your ×: `alertAnswer` with no choice; a choice closes nothing) it leaves `popups` too
  (`popupGone`), so a window that connects later (`noticesTo`) never gets it again. `wait:
  false` (and a caller gone while a tab's card waits): the answer goes to that tab's queue as Laki's line, fenced
  (`toTab`), the call back at once with `{ id, waits: true }`; a call from no tab is refused before it shows.
- **Changed in place** (A46): the `popup` event with `update` is `showPatch`: the item where it is, its key, what you typed and
  your file kept; new choices take no click for `CHANGED_MS`.
- **Draw and reply** (F38): `ShownHost.tab().draw`, only where `bridge.drawOn` is (the app) and an agent's tab showed it: the
  picture (of two compared, the after) as a PNG in the screenshot editor, then `imageSave` and into its Reader's box
  (drafts.ts `giveDraftPic`) or its terminal's prompt (`send` with `enter: false`); never sent.
- **In its chat** (F39): share.ts puts each laki_show call's title, files and your answer on its tool line (`shown`); the
  Reader's `ShowCard` draws it, with *Open again* (`showAgain`).
- **Send to phone** (U61): `ShownHost.phone`, the header's button, and the artifact menu's item: PanelApis' `sendPhone`, only
  where `phoneOn(view)`.
- **A live page's answer**: the page's address has `?show=1` and the theme's colors. `showAnswer` takes a message only from
  that frame's `contentWindow`, while the window is up; it shows as JSON under the page, and *Send* waits half a second after
  each change, so a page can't swap it under your click. A bot's own page (`BotPage.tsx`) has no such bridge.
- **The UI kit**: `UiBlock`'s `onRun` (a form's submit, a select) is a popup's; without it (a chat's answer) those controls
  are off and say why (`runsOff`).
- **Web pictures** (`webPics.ts`): a picture from another site in a chat waits for a click (`WebPic`; a laki-ui block's by
  `gatePics`, before it's in the page), unless `settings.webPics` is `always`. Its way in is the daemon's `/img`.

Tests: `test/show-queue.test.ts`, `test/show.test.ts`, `test/show-page.test.ts`, `test/web-pics.test.ts`.

V58: a `laki_show` window with two to four short choices (each at most `CAPSULE_MAX`, 18, letters) draws them as one
capsule (Shown.tsx `capsule`: `.seg.shown-seg`, the first on; Frosted's thumb slides to the one picked, slide.ts, with
its goo), in the foot's row beside the strip; a longer one or a fifth keeps the column of buttons. 1–9 pick by their
place either way (a field, a box or a picker of the window's has its own keys). `show-choices` in `npm run test:ui`.

R96: a laki_show window with `stay: true` stays after a choice or a form too (alerts.ts: the wait settled with `open: true`, not finished), Updating till its agent's next laki_show with its id; × still closes it. Updating is kept on its popup event (`updating`, cleared by that next laki_show), so a window that connects meanwhile (noticesTo) shows it Updating too (useDaemon.ts reads `m.updating`).

U92: the bot page card (bots.css `.bot-page-card`) and the Canvas (canvas.css `.cv`, inset) draw a `:focus-visible` ring in the accent color: by keyboard only, none on a click.

V70: Conflicts' file tabs (`.cf-files`), Artifacts' kind chips (`.art-chips`) and the Board's project filter (`.board-filter`) are slide.ts groups too (FROSTED_ONLY: they slide in Frosted, their own fills stand elsewhere); each sheet draws its `.slid::before` glass capsule on the spring, as My Desk's tabs.

V71: in Frosted the flat cards beside glass take its tokens (`--f-fill`, `--f-hi`, `--f-edge`): a bot's batch and plan (`.bot-batch`), the Reader's shown card and extension chips (`.rd-shown`, `.rd-ext-item`), a window's answer box (`.shown-answer`, its edge the accent) and Ship's blocks (`.ship-check`, `.ship-split`).

A bot's own window (B40, `src/main/botWindow.ts`, `?window=bot&bot=<id>`): `panelWin`, as a floated tab's, one per bot; its page is `BotAlone` (Bots.tsx, loaded lazily by NewWindow.tsx): the Bots page's `BotChats` alone, so its
cards, steps, threads and box are the same code. An app window says whose chat it shows (`botSeen`); `botHides` (`shared/botWindow.ts`) hides the bot's window while that one is in front. Its bounds and whether it was out at quit:
`bot-windows.json` (userData), opened again as the first app window asks `botsOut`. The draft is one (`useDraft` hears the other window's `storage` event, and never writes back what it only heard). Tested in
`test/bot-window.test.ts` and test:ui's `bots-detach`.
