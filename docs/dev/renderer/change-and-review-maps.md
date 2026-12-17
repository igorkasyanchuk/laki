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
