### Sheets, the Reader's polish

The running answer grows softly (`.rd-growing`: the last message while its tab runs, no other): each block added (p, li,
pre, table, blockquote, a heading) fades up 4px over 200 ms by `@starting-style`, the ones there stay put (Markdown keys
its blocks by place); a finished chat has no `.rd-growing`, so a scroll or a load never animates. At the bottom, the
stick-to-bottom glides while it runs (`glide`: a requestAnimationFrame ease-out over `--t-spring-soft`), at once
otherwise or a page or more away; its own scrolls keep it pinned (`glide.at`), one of yours ends it. None under Motion:
None or Reduce motion.

#4 Your prompts in a long chat: `Reader.tsx` `promptJump` (⌥⌘↑ / ⌥⌘↓, Settings › Keys' `prevPrompt`, `nextPrompt`; the
faint ▲▼ `.rd-jump` once you've sent two): up goes to the `.rd-you` cut off at the top or the one before, down to the next
below the top, and with none left to the chat's end (`laki-reader-end`). U102: the end is one place, `pin` (the `pinned` ref and
`away`, its state): scrolled over 40px up, `.rd-end` over the box says *Latest*, or *New reply* once the agent said something
since (text.ts `latestSays`), and a click goes back and stays there (`toEnd`: the glide a running chat has, a jump under
Motion: None or past a page). What you send pins too unless `look.scroll` is false (`sendsToEnd`: the box, ⌥ on a quick reply,
a phone's chips). U104: a send that fails puts its text back before what you typed since (`unsentInto`), its pictures first.
U106: its box grows with what's
typed, wrapped lines too, up to 8 (reader.css `field-sizing`; without it `rows`, its own lines, up to 6), and `fabOver`'s
ResizeObserver keeps a pinned chat at its end as it does; U107: a second one on the chat's frame and column too (a strip
over the box, a picture that loads), until you click in the chat (`touched`: what you opened stays put). Which Reader: the one with the focus, else the first in sight; none, the keys go on. #8's Tools… is
`WsTools.tsx`, #1's card `Elicit.tsx`.

- **A reply's quote** (U109, text.ts): `replyTo` takes a message whole up to 280 characters, a longer one's last paragraph
  outside its fenced code; the strip and a sent message's quote are buttons to the message (`replySource`, the newest
  before it; `toMsg`, a search's jump too).
- **Where you were reading** (U108, `places.ts`, this window's memory only): a Reader going away keeps the first message in
  sight and its offset (`readKeep`; at its end: nothing), with Latest / New reply's count and how much of the chat was loaded;
  the tab's next Reader puts it back with its first words drawn (`readAt`: gone, the end; `holdAt`, a few frames: heights
  above come as they're drawn). A search's jump goes after it, so it wins. FullReview keeps its file at the top the same
  way, by workspace; a file asked for (`reviewFile.ts`) wins (`reviewAt`).
- **What's new since** (U376, `places.ts`, in memory): left at its end (the Reader gone, or the window without the focus), a chat keeps the
  last thing you saw (`seenOf`: its message, its length and blocks drawn). Back, `newFrom` finds where the agent's words since begin (a later
  message, or the next block of that one) and `newIn` whether they're taller than the view: then it opens there, unpinned, `data-since` on
  the element (its *New* line; a hairline inside a message). Else its end. A search's jump and a place you stopped at go first; what the
  first read after the focus brings counts (3 s). The end or a message sent takes the line away. Smoke's `reader-since`.
- **The Ship sheet's words, kept** (U103): what you changed in `Ship.tsx` (the fields that differ from the draft they were
  typed on, the files left out) is kept by workspace, in memory, and laid over the next `shipDraft`: text.ts `shipKept`,
  `shipEdited`, `shipOver`. Never the picks that let a secret or a changed hook through. Dropped by *Use the draft*, or
  once the ship's tab is seen to end well (`shipDone`, Dialogs), so one that fails keeps them, also with its tab closed; a
  file with a hunk left out comes back unticked. The Done check's section in a kept body is swapped for the current one, or
  taken out (`proofRenewed`).
- **A sheet's push-back**: `panels.tsx` `Modal` counts the open ones in `sheets` and sets `html[data-sheet]` (not for a
  Modal inside `.app > aside` or `main`: it would sink with them); styles.css scales `.app > aside` (toward its right
  edge) and `.app > main` (toward its left) to 0.992 with `brightness(0.92)` on `--spring-soft`, inside the
  no-preference media and off with Motion none. The side panel's and the sidebar's entrances take `--spring-soft` too.
- **The Reader**: a folded run of tool calls is `.rd-tool-pill` (`text.ts` `toolSummary`: each tool once, a count or
  its file's name, three at most); open, a search step's results (a line's `found`, share.ts `foundOf`: claude's
  WebSearch pages, Grep's and Glob's files) are `FoundList` rows under it: a page opens in the browser, a file in the
  side panel at its first match (`openAt`); `ai-shimmer` on the last row while the tab runs; a chat's code block
  (`MarkdownView.tsx` `Code` with `InChat`) has `.md-code-head` (its language, lines, ▷ Run, Copy with a check; a whole
  HTML page, Code | Preview: `.md-code-page`, `sandbox=""`, `text.ts` `sealed`; a `md`/`markdown` one too: `DocShown`,
  read as a file's preview is, outside `InChat` and `UiBlocks`); its paths (`pathAt`, `BARE_PATH`; none
  in a link's words) are `.md-file` links where `FileRefs` knows the files (the Reader's `ReaderApi.files`, read again
  every 15 s at most as it says more), a click opens the Preview at the line (`openAt`), ⌘-click the editor; a new
  `.rd-agent` or `.rd-you` comes in by `@starting-style` (180 ms); prose keeps 68ch (`.rd-agent .md` p, li…).

A formatted paste in a prompt box or the Reader's goes in as Markdown (paste.ts `richPaste`): the clipboard's
`text/markdown`, else its HTML through mdPaste.ts `mdOf` (pure, over the little of a DOM node it needs:
`test/md-paste.test.ts`). `mdOf` gives nothing, so the plain text goes in as ever, when there's no formatting, when it's
code or when its words aren't the plain text's. Not after ⇧⌘V (`plainAt`), a leading `!`, a spreadsheet's, an editor's or
over `HTML_MAX`.

A tool line that names a picture (C11, text.ts `picsIn`: png, jpeg or webp paths in its steps' text, 4 at most) gets
120 px thumbnails under it (Reader.tsx `ToolPics`, each asked once near, `useNear`): the daemon's `toolPic { ws, path }`
(showFile.ts: `showFile`'s checks for that workspace alone, its worktree or storage folder by real path, no link out, no
secret's file, no secret-looking name, 10 MB at most; R88: else one Laki keeps for that workspace, `keptPic`, in
`<data>/images/<ws>` by real path, laki browser's screenshots and pasted pictures, never another's nor `_global`) gives a data URL and its path from its root; one it refuses shows
nothing. A click opens it in the file view (`ReaderApi.openAt`).

An agent's plan as dots (F46, StepDots.tsx: its Reader, its tab, its Board card): a click asks about that step, *About
step N (its title):*, in the Reader's box (`onPick`), else a `laki-step-ask` event its drawn Reader takes (`readersUp`:
the tabs whose Reader is up); U79: with none drawn, the window's (App.tsx `stepNow`) shows that tab as its Reader and puts
the words after its draft (`draftAppend`). A tab's tooltip has its plan in a line (`tabTip`, shared/todos.ts `planTip`:
*Plan: k/n done · <the step under way, else the first to do>*).

Reply on a whole message (`UserMsgActions`' `onReply`: your messages, and each finished answer, whose bar has Copy and Reply
only; in a pane with no room for it beside the column it has a row under the last line, V84): text.ts `replyTo` makes the quote that names it (*Replying to your earlier message:* and its first 280 characters), and
the draft is the message as it will go (promptHistory.ts `withReply`), so a restart, a carried draft, ⇧⌘T and ⌘K's Drafts keep
it with nothing of their own; `splitReply` takes it apart again for the box's strip (`.rd-re`, which rises in as the chat's *Latest* does, V85) and for a sent message's line
over its words. `typedOf` leaves it out: your prompts' history and the ▲▼ list have your words. A command (`/compact`, `!ls`)
goes without it, the strip staying for the next message.
- **A toast's Open** (U117): one whose words name a setting (*Settings › General › Pages*) gets *Open* after its own
  buttons: AppParts.tsx `useToasts` reads it with settingsMap.ts `settingsLink` (loaded then, out of the first load).
- **Settings in ⌘K** (F61): once something is typed, paletteSettings.ts `settingRows` (loaded as the palette opens) gives
  what settingsMap.ts `settingHits` finds (Settings' Find's own search: every word in a title, its words or its section)
  and the sections by name, 8 at most, under *Settings* (`kind: 'setting'`; `paletteGroups` halves their score, so an
  action that fits as well stays first). settingDefaults.ts `TOGGLES`, DEFAULTS' plain switches (not remote access's, nor
  one under a switch of its own, `PARENTS`), turn in place through `settingsSet`, Undo in the toast; ⇥ has *Open in
  Settings*. A project's own cards (F62): settingsMap.ts `PROJECT_FIND`, found by `projectHits` in Settings' Find (the
  project you're in first) and by `laki_settings_find` (`projects`, `laki://settings/project:<id>?spot=<card>`); a new card on
  a project's page gets its row there. A setting that asks first (Touch ID, bypass) isn't in DEFAULTS, so it only opens.

**A ship's steps** (V106): the ship's script writes each step's name to `$LAKI_STEP` as it starts it (`stp`, ship.ts); shipSteps.ts reads it
while the tab runs (400 ms; an SSH host's 2 s), puts it on the view (`WorkspaceView.ship`) and, as it fails, the terminal's last 12 lines,
redacted. The sheet stays (peek, modeless) and draws ShipSteps.tsx: closing it stops nothing, opening Ship again while one runs shows it,
one that went well closes after 6 s, not under the mouse; *Show output* is the ship's tab, *Back to the form* keeps the words (`shipKept`);
U351: a failed one has *Send to agent* (`shipFixPrompt`, only with an agent running there) and *Copy*, a PR's *Copy link*.
A phone and an older daemon: the ship's tab in front, as before. The Dock's bar uses the steps (`shipPart`, tray.ts).
