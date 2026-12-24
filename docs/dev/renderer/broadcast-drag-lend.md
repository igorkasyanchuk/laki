# Broadcast mode, workspace drags, Lend to agent, Run in background

**Broadcast mode** (`broadcast.ts`, `settings.broadcast`): `setBroadcast` (App and each New Window, from the view; the
cards on screen and the menu bar's Inbox, from `ask-cards`' `bc`, sent again as it goes on or off: `floatHooks.bc`, B30)
puts `html.broadcast` on and a MutationObserver (and input, scroll, resize, focus) that repaints in the next frame:
every text node but scripts, styles, textareas and terminals (R72: a line's nodes together, by the nearest ancestor
that isn't an inline element, `lineOf`, through `spansAcross`, so highlighted code's `password`, `: ` and value tokens
make one span, a Range from its first piece's node to its last's; a group of one or past 400 nodes node by node) through `shared/secrets.ts` `privateSpans` (`secretsIn`'s
spans, emails, IPv4, IPv6 with a hex letter and three groups, the account in `/Users/<name>`), each span a Range in the
`laki-broadcast` CSS highlight (`::highlight(laki-broadcast)`: see-through letters on a solid bar). Nothing in the DOM
changes, so Copy and selection copy the real words and React never sees it. A text box with a span in it gets a copy of
its text over it (`.bc-mirror` on the body: its box less its scrollbar (R164: it wraps as the text under it, so the caret sits by its letters), font and padding copied, its scroll followed, its z-index over its
ancestors'), highlighted the same, and its own letters go see-through (`.bc-see-through`, the caret stays).
`[data-private]` (remote access's link and QR code) is blurred. The talk pill hears it change while it's open (B36: `talk-bc`), as the cards and the Inbox do. Its switch is set at once (⌘K, the menu bar, Settings ›
Notifications), never by Settings' Save (Dialogs' onSave leaves it out, as Recording mode). Main's `shareLook` turns it
on with a share when it was off and off as the share ends or pauses (guards.ts `shareStep`, as Recording mode). U68: a terminal draws on a canvas, so
`termBc.ts` (`termBroadcast`, each terminal Term.tsx and Settings' preview make) reads the rows in view at most every
120 ms as it renders (`lineCells`: a line's wrapped rows joined, cells by their widths), and puts an xterm decoration
(top layer, `.bc-term`: `--muted`, opaque) over each span's cells (`spanBars`, a piece per row); a bar stays while its row
says the same, goes as it changes, and all go as Broadcast mode goes off (`onBroadcast`). Selection and Copy: the real
text. `term-broadcast` in `npm run test:ui`.
S59: the bubbles' windows too (`floater.ts`): the bar and the island by their `floats` (`bc`, main's from the window's
settings), the card, menu and voice windows (the bar's window.open) as the bar's `html.broadcast` (a MutationObserver
on it), the talk pill (its own renderer) by its `talk` message; their `--muted` is floater.html's (`paint`, the theme's).
`bubble-broadcast` in `npm run test:ui` checks the card window's highlight over a fake token.

**A workspace dragged onto a prompt box** (`refDrop.ts`): `useRowDrag` (the sidebar's pointer drag, reorder unchanged)
lights the `[data-ref-drop]` box under the pointer for a `ws` row (`refOver`) and, let go off any row, sends it
`laki-ref` (`refDrop`); the box (PromptInput with an @ list, the Reader's) puts in `mentionText`: the @ list's token
for that id, as picking it there would. A PR's chip (`Info.tsx` PRStatus) is `draggable` with its URL; an artifact's
card drags its file (Electron's startDrag): the box's own drop takes them.

**Lend to agent** (`Browser.tsx`, main's `agentBrowser.ts`, `daemon/browse.ts` `browserLend`): the page's webview by its
webContents id to `browser-lend` (the app window's only; a webview of `persist:browser` hosted by it); main keeps it by
the agent's workspace (one tab each, a tab lent again moves) and tells the daemon (`browserLend`: the site's origin, the
Browsers workspace; again as you navigate it; off as it's taken back or destroyed). The daemon lets `laki browser`'s
URLs of that origin through for that workspace alone and logs both; `View.lends` gives the page its row (*Take back*).
Main's `browse` runs ops on the lent webContents (`lentOp` → `browseIn`, `entry.lend`): pages of its own origin only;
`tabs`, `viewport`, `console`, `network` and `upload` refused there; the risky-step check as ever; no live frame.
S57: main keeps the lent site's origin (`Lent`: its op running, `busy`, and when one last ended, `opEnd`). `back` and
`forward` read the entry they'd land on (`navigationHistory.getEntryAtIndex`: Electron sends no will-navigate for a
history step) and refuse one of another origin (guards.ts `lendStep`); a `did-navigate` off the site while an op runs
or within `LEND_GRACE` (5 s) of its end is the agent's: the lend ends (`lendNav` `end`, `browserLend` with `tried`,
logged with the origin it went to); later it's yours and the site moves with you (`move`).
S61: a lend has an end (`Lend.until`): `turn` (the default; main.ts adds `lendTurnEnd` to core's `turnEnds`), a time
`LEND_MS` (30 minutes) on that each op moves on (checked by `snoozeTick`'s `lendTick` and before each op, `lendDue`), or
`none` (Take back only); the menu's three items per agent (Browser.tsx `FOR`), the row says which. `lendEnd` logs *went
back: <why>* and changes the view; main lets go at the next op, which carries the daemon's `lent` (false: it throws, its
debugger detached as Take back does). Each op on a lent tab is a line in the workspace's log (shared/browserRisk.ts
`opLine`: a fill's text never). `test/browser-lend.test.ts`.

**Run in background** (`Reader.tsx`): while a Claude Code tab's turn runs and its last step is `Bash`, the working row's
*Run in background (⌃B)* and ⌃B in its box send `\x02` to its terminal (`api.keys`), as Claude Code's own key.
