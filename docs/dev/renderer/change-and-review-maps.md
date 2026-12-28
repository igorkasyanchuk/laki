### The maps beside a diff

- **The review's map** (V30, `ReviewMap.tsx`, in FullReview's chunk): with two files drawn or more, it's there in the change
  map's place: a segment a file (text.ts `reviewMap`: its share of the lines, none under `SEG_MIN`), how much of it is
  added and deleted, dots for risk, comments and find's matches, and the part in view, measured from the sections' boxes. A
  press is FullReview's `go(path)`, further into a file taller than the view.
  Under the pointer (V42): that file's bar wider and `.fr-map-tip` beside it, at once (text.ts `reviewSegSays`; a sibling
  of the map, as a blur in a blur sees nothing behind it); a drag taps the trackpad (`haptic`) at each file it crosses.
- **The change map** (Diff.tsx `ChangeMap`, Changes' `sp-body` and the full review's `.fr-diff`): a `--cmap-w` strip at
  the scroller's right edge (a sibling, absolutely placed by the scroller's offsets; the scroller gets `cmap-on`, its
  padding for it). Each hunk (`hunkSpans`: a `.dl-hunk` head to its last row before the next, adding, taking out or
  both), `.fr-inline` (a comment not sent yet: `--waiting`) and `.fr-thread` (a review thread: `--hunk`) measured as the scroller resizes or its DOM changes (a ResizeObserver, a MutationObserver,
  one frame each; never on a scroll), then text.ts `marksOf`: scaled to the strip, at least 2px, a lane's marks closer
  than 2px one (a hunk with both: `cmap-both`, two halves); past `MAP_MAX` (400) each lane's marks merge two by two
  until it fits. A frame shows what's in view; a click or a drag scrolls there (pointer capture, when the pointer is
  still there). None while it all fits, in a window under 600px or with a coarse pointer (a phone); `aria-hidden` (the
  keys and ⌘F do the same). test:ui's `review-map`: the demo's diff drawn 4× tall in a 460px window, a press near the
  strip's bottom scrolls.

**Agents' notes on lines** (F47, `daemon/reviewNotes.ts`): an agent's `laki_review_note` (sessions group; `reviewNote`,
its own workspace only by `agentCaller`, the path inside it, the line there now) keeps `{path, line, text (400), kind:
why | risk | question, hash, tab, agent}` in `<data>/agent-notes/<ws>.json` (0600, 50 a workspace, the newest; dropped with
the workspace by `widgetsGone`); `hash` is its line and the 3 on each side as the file was (ponytail: not the hunk), so
`reviewAgentNotes` (S68: `FROM`, agent `own`, `OWN_READS`: an agent reads its own workspace's or a worker's, and Recording
mode's hidden one is *no workspace*; the window any) marks one `stale` once they change. Each write moves `annotAt`, so FullReview's `useAgentNotes`
reads them again (cap `review.notes`; a PR's diff: none). `AgentNoteRows` draws them under the line apart from the
extensions' notes (`.fr-agent-note`, its kind's color), stale ones folded in a `<details>`; *Reply* sends the user's
words to the agent's tab (`send`, with the file and line), *Got it* is `reviewNoteHide` (AGENT_NO).
U81: grouped once (shared/reviewNotes.ts `agentNotesBy`: by `path:line` for the rows; per file its not stale ones), each
file's row in the list has their count (`.fr-anotes`: amber with a risk, accent with a question), and *N agent notes ›*
over the list scrolls to the next one in the diff and focuses it.
U105: the agent pane's message (`AgentPane`) is in paneDraft.ts by workspace: kept as the side column shows another tab and past a reload (U302), sent
once while a send is on its way (*Sending…*, also after the pane was closed and opened), dropped once sent unless you went
on typing.

**The Review tab's line comment, viewed files, hunk jumps** (FullReview.tsx). U63: a line's comment box (Diff.tsx'
`CommentBox`, its c key and voice as ever) is off the diff's flow, so its rows never move as you type: `CommentPop`
leaves a mark of no height on the line (`.fr-cmark`) and puts the box in the comments column level with it (a portal
into `.fr-notes`, following the diff's scroll), or, the column folded, in a popover under the line (`.fr-cpop`, fixed,
on `document.body`); Frosted gives it the menus' glass (review.css). `review-comment` in `npm run test:ui` checks the
diff's `scrollHeight` doesn't grow. U345: its words are in lineDraft.ts from the first key (Diff.tsx `useLineBox`, the side panel's Changes too), so only
Cancel, or a send that went, drops them; `LineDrafts` marks the closed ones. U64: `mark` of one file on a wide window goes on to the next not viewed (the phone's
thumb bar does it there): with Unviewed on, its row folds out of the list (`.fr-fold`, `grid-template-rows` to 0,
`FOLD_MS`), else it keeps a moment's tint (`fr-just`, 400 ms); Motion: None or Reduce motion, at once. GitHub's viewed
mark is as ever. U65: `[` and `]` landing on a hunk: one `haptic('alignment')` (wheel and mouse scrolls none) and, in
Frosted, its @@ row's sheen (`data-land`, 700 ms); Motion: None or Reduce motion, the instant jump and no sheen. V54: each row of the files list has a 36px bar (`weight`, `.fr-weight`): its `add` green and its `del` red, by the
heaviest file listed (no new diff read); a picture or an empty diff none.
