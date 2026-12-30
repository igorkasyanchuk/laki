# Prompts, PDFs and follow-ups (Dec 2026)

Seven small features that share the prompt box, the queue and a workspace's branch.

- **Attach a secret** (#1): PromptInput's + menu (a menu whenever `local` and not a bot's `vault`) has *Secret…*;
  `/secret` (or `/secret NAME`) sent from the box, or its row in the `/` list (text.ts `completions`' `secret`, picked
  through `useComplete`'s `onSecret`), opens the same two asks: a name (text.ts `secretName`; named already: none, U97; what looks
  like a secret itself is never taken as a name), then the value (ui.tsx `askText`'s `secret`: a
  password field). The value goes to the daemon's `secretKeep` (a 0600 file, as a pasted one's *Pass as a secret*);
  the box holds an `Img` with `secret: <name>` (a `SecretChip`), and `withImages` writes shared/secrets.ts'
  `secretNamed(path, name)` for it instead of a path. The value is never in the box, a draft or the view.
- **Blocked issues** (#2): pr.ts `ghIssues` asks GraphQL for `issueDependenciesSummary { blockedBy }` in the same query;
  a server that refuses the field (an older GitHub Enterprise) is asked again without it. `IssueItem.blocked` (only when
  above 0) rides `Ref.blocked` into the `#` rows, a `pi-off` pill with its count in the tip. GitLab's issues have none.
- **Continue on a fresh branch** (#3): daemon/followup.ts `wsFollowup` (API 390, cap `ws.followup`); panels.tsx
  `FollowupStrip` over each agent tab's prompt while the view's `pr.state` is MERGED or CLOSED. *Keep this branch* is
  the renderer's own (`laki.followupKept`: workspace → the PR number hidden). The branch's name: shared/types.ts
  `followupOf`, `-2`, `-3`… when taken. R106 (`switching`: pr.ts' `syncBranches` leaves the workspace till it's done, so a rollback keeps its PR): held while a tracked agent runs or waits for you, one at a time a
  workspace; branch, HEAD, `git status` and the agents looked at again after the fetches, right before the checkout (the
  carried commits listed from the HEAD it started on); a commit that doesn't apply is taken back, and when git refuses
  that the error names the branch it's really on and the paused cherry-pick. Its base becomes the one it starts from (`origin/<base>` once fetched), so its
  diff isn't a stale local base's; a merged PR's head not here is fetched (`refs/pull/<n>/head`), and commits it can't
  list or apply refuse the move.
- **Send all** (#4): queue.ts `queueSendAll` (cap `queue.all`): every queued message joined by a blank line and typed
  as one (steer, as `send`'s), only into a running turn of a `steerable` tab; refused when it waits, is at a limit, held
  by Risk Hold or Stop all, over its cap or asleep. Each bot follow of them is armed (`followTyped`).
  R104, R118: what's being typed into an agent's tab (Send all's, one message `deliver` types, one `send` types straight in)
  is a `Flight` in queue.ts till its
  Enter is written: each message as it was with the follow it armed. *Stop all* cancels it (`typeInto` looks before the paste
  and before the Enter), and a session that ends does too: `undelivered` puts the messages back first in the queue, apart and
  in order, and exactly those follows to `queued` with their `nth`. Stop all holds that queue, so after the paste nothing is
  typed again while the text is still in the prompt; a message that would have started a turn gets no Esc: none began.
  A session that ends by itself puts them back before anyone hears of it (core's `onExit`: `sessionEnded`), so a bot waits
  on its queued message, not on that end. A write the terminal drops (`HostPty.write` false: over 64 KB while the pty host's
  connection is down) counts as not typed, its Enter not sent. A shell tab's text and one left in the prompt
  (`enter: false`) are never kept: a command must not run later by surprise.
- **PDF notes** (#5): daemon/pdf.ts draws pages with PDFKit through `osascript -l JavaScript` (macOS only; no package),
  two PDFs at a time and the rest in line, the same one asked twice drawn once, finished ones kept up to 64 MB (R108),
  `readHere`'s `pdf: PdfDoc`; renderer/PdfView.tsx (lazy, pdfView.css) in SidePanel's preview and Artifacts' big view
  (the strip shows the first page). Each page's lines are spans laid over its picture (`TextLayer`: font size from the
  line's height in `cqw`, `scaleX` to its width), so a native selection quotes the PDF's own words; Box mode quotes the
  lines whose middles a box covers. shared/artPick.ts `pdfNotes` makes the one message: the
  user's notes by number, each with its page and place, then the quoted words by the same numbers in one block headed by
  `untrusted` and `fenced` (S79; none quoted: no block), each cut at 300 characters (`pdfQuote`, what the note's row shows
  too: one line, a click opens it, its x drops it and keeps the box). F59: a page with a note on no words (`pdfShotPages`)
  goes as a picture with its notes' boxes drawn on (noteShot.ts `markedShot`, MediaNotes' too; `shot`: imageSave), named
  in the message; one that can't be saved: the error, the notes kept. Unsent notes (and the one being
  written) outlive a switch of file, tab or workspace (U101, noteKeep.ts, MediaNotes.tsx' too): a Map by workspace,
  storage or workspace, and path, until they're sent or removed, a window's reload too (U302, `keptMap.ts`: localStorage, the newest 20); a PDF that got shorter loses only the notes on
  pages it no longer has. A saved note's number and page is a button that scrolls its mark into view and lights it
  (`goTo`, `.pdf-mark.lit`). Keys on its root (U96, `keys`; focused as it opens in a dialog, never beside a terminal, and again when a note
  added or taken out leaves nothing focused): ⌘⏎
  sends (once: `sending`), t and b, + − 0, none of them with ⌘, ⌃ or ⌥ or from a field; Esc in a field with words leaves
  it and keeps them, the next one (`left`) takes the note out, any other is the big view's, the note kept.
- **Named from its picture** (#7): daemon/naming.ts (`titleFrom` moved there from core.ts): `noPics` takes pictures'
  paths out of a new workspace's words; `picShort` (pictures and 3 words or fewer, no name typed) sets `picName`, and
  agentCmd.ts adds `PIC_NOTE` to its agent's start note; core's `wsSet`, on an agent's rename while `picName`, calls
  `picBranch` (`git branch -m`, then pr.ts `moveBranch`) when the branch is still Laki's `<prefix><id>`, unpushed, with
  no PR.
- **Your prompts** (#8): Reader.tsx `PromptPeek` beside the `.rd-jump` ▲▼ (a hover opens it after 300 ms, the list
  button with its search focused); text.ts `promptsOf(said, q)`, newest first, each prompt's first agent answer as its
  reply. A pick scrolls to `.rd-you[data-i]` and lights it (`rd-hit`); the chat doesn't move while you browse. Pinned, a
  click anywhere else closes it (its search's blur); one on its own empty area doesn't take the focus (U95). F57: ⇧⏎, or the lit row's pencil, puts it in
  the box whole (`typedOf(said[i].text)`, never the list's 300 characters; text.ts `reusePrompt`: after what's typed).

V75 (pdfView.css): a mark's number has a white ring (paper is white in every theme), so it reads on a colored page; in Frosted the bar is one `--f-fill` pill, no blur, `--panel` under Reduce transparency.

**What a model button says** (C30, shared/modelLabel.ts `runsLabel`, pure): the new-workspace page's two buttons and the
Reader's chip: the pick for this message, else the tab's, else its profile's (as agentCmd.ts gives `--model`), by the
name its agent gave it (`agentModels`, an exact id only) else the id, *Agent picks* and *Default effort* with none; the
tip has the id and *from its profile*. The Reader asks no agent for its list on its own (`modelsNow`): its menu does.

**A tool step's output** (C31, API 411): `chatOf` keeps, for the Reader's read alone (`think`; `sansThoughts` takes them
out), a run's `ids` (each line's call) and `bad` (the lines that failed); ToolSteps.tsx draws each line with an id as one
that opens, a run with a failed one at its first. The daemon's `chatStep { tab, id }` (gates as `chatRead`'s) reads the
output from the chat's file then, by daemon/stepOut.ts (claude, codex, pi): secrets out (`redact`), 100 lines and 10 KB
from each end at most, the middle left out and counted; `gone` when the file has none (still running, compacted). Lines
of a chat Laki kept, and an ACP agent's, have no id: text alone. Nothing in it scrolls by itself (V99, renderer
stepLines.ts, pure): 12 lines of an output (a failed step's last 12) and 40 steps of a run (and every failed one), the rest
with a click; Show less keeps the step's line in sight; it opens and shuts by ui.tsx' `Fold`.

**Parsed chats in memory** (R138, meters.ts `readers`, `readersOld`): one goes 10 minutes after its last `chatRead` with its
tab at rest, and the one read longest ago past 8, looked at in each read; the next read parses its file again, its `v` past
the last (`readerV`), so a window never takes it for what it has. Kept: one with an earlier chat (`past`), a shown card or
MCP calls. Its file stays watched.

**How the Files viewer shows a file** (C32): text.ts `viewModes(path)`: the switch in its head (Rendered, Table, Tree or
Page beside Raw or Source), the localStorage key of the last one picked and what it opens as. HTML opens as Source; Page
is an `<iframe sandbox="">` of text.ts `sealed` (no script, nothing from the network, data: only), made only then, and
`pageAsks` says when the page wants files it can't load there. A cut file (past 512 KB) shows its source alone. *View as
page* (the menu, Changes) is another thing: the page live, with its scripts and files, in the artifacts' viewer.
**A chat read on by what changed** (U123): with `tail: true` `chatRead` sends `said` from the window's `[tail]` on (meters.ts
`tailSince`: each line's hash as last sent, the first changed since each of the last 32 versions), else all of it; places.ts
`joinTail` puts it onto the Reader's lines, the ones before the same objects. No capability: an older daemon sends it whole. Its lines
are `ReaderRows` (memo, U124): the box's draft, a quote and the tab's progress draw none again; what a line does goes through
`acts` and `tabOf` (the latest render's), an extension's chips through the `Chips` context.

**A chat past 400 messages** (U164): `ReaderRows` gets how many messages are above the window (`earlier`) and keys each row by its
message's place in the whole chat (places.ts `rowKey`), so as the window slides the rows left are the same nodes and the
browser's scroll anchoring holds what you read; the opened hidden runs are kept by those places too. A chat's code blocks
have *Wrap* (MarkdownView.tsx, one choice for all, `laki.codeWrap`), and its table is 70% of the pane at most
(`.md-table.in-chat`, `cqb`: `.reader-scroll` is a size container) and scrolls under its header.

**Your message** (V111): `You` draws it with `UserText` (MarkdownView.tsx): text.ts `userParts` takes fenced blocks and `inline` code
out, the rest stays as typed (no headings, tables, pictures; a fence never closed is text); a block is the answers' `Code`, with no
Run. Copy, Edit and Send again take the raw text. The bubble on its way and Laki AI's own are plain still.

**A message on its way** (U132): the box's `send` draws it at the chat's end at once (`.rd-way`: *Sending…*, *Sent*, *<agent> reads it at its
next step*), till a later line of yours in the transcript holds its words (readerTurns.ts `landed`, by places in the whole chat; without its pictures' paths, `words`: the agent takes those out);
the render that has the real one leaves `.rd-live` off, so it takes the bubble's place with no entrance. Queued by Laki: the
queue's strip has it. What's left 5 s after the turn is over goes. claude writes a message typed into a running turn as a
`queued_command` attachment: share.ts `chatOf` reads it as a line of yours.

**A long answer from its start** (U133, `ReaderBar.tsx`, readerTurns.ts `readingAt`): an answer of 1.3 panes or more. At the chat's end
(its turn over) `.rd-end.rd-start` offers *Read from the start* (`holdAt` its first line, unpinned); *New reply* and *Latest* go
before it. Inside it `.rd-read` lies over the chat, no height of its own: your question (`toMsg`), the section
(`outlineItems`), a line that fills. `readStore` measures only the row under the top edge, once a frame, from the Reader's own
`onScroll` and as a turn ends, and is a store of its own: a scroll draws the bar, never the chat. A phone has no sections.

**A file's hover card in the Reader** (U165): an answer's file link has the terminal's card (LinkPeek.tsx `usePeek`, a PR link's too), read
by `ReaderApi.peek` (App's `peekImage`, `peekDoc`), for a picture, a Markdown file or a plain text (peek.ts `peekOf`: never
`.env`); a click on the card opens the file. From the keyboard the focused link shows it, Tab goes in, Esc closes it. A touch
screen has no hover: a tap opens the file.
