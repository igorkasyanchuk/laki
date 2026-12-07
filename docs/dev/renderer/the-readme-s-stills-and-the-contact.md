## The README's stills and the contact sheet

`LAKI_DEMO_RICH=1 npm run test:ui` takes the README's six stills (main's `uiSmoke` readme steps) in a demo world whose
fake agents talk like the real ones: `scripts/demo.ts` writes `scripts.json` (per workspace: tool lines and the summary
its finished card shows) and sets `FAKE_SCRIPT` to it (`test/fakes/script.cjs`; not `LAKI_…`, which the daemon keeps
from tabs). Each still fails when its words, or the screens of the two workspaces it shows (a canvas: not in its words),
have `fake`, `/private/tmp` or `laki-ui-` (`leftovers`). A row's click scrolls the sidebar; the stills scroll it back,
since a capture doesn't advance the sticky heads' scroll timeline (`ph-stuck`), and the cards would pass over a clear head.

`npm run test:sheet` (`scripts/ui-sheet.ts`, after `npm run build`): the same walk with `LAKI_SHEET` (`{ looks, themes }`):
its pages in every look × the dark and light defaults (`LAKI_SHEET_THEMES=all`: every theme), at 1440×900 and then the
phone's 390×844 for `SHEET_PHONE`'s pages; no flows. Each page (`src/shared/sheetPages.ts` `sheetSel`) names what must
show (some match visible) and what must not (none visible: what the page before it can leave over it, the Review tab on
Projects and the Reader once did), checked before its picture; a page that fails either fails the run, its page, look
and theme named (`test/sheet-pages.test.ts` holds every page to both). Needs you is the sidebar's cards (on the phone, in its drawer,
which the Reader's step shuts), the Calendar a week with a reminder 10 minutes ahead (its Labs switch on for the
picture, put back by Usage's step), Usage the chat `scripts/demo.ts` writes outside Laki (three days of answers). Projects again (`back`) closes a rail page by its
× and the Review tab by its agent's tab, as you would, before the workspace's row and its Terminal. `dist/ui-sheet/<look>-<theme>-<page>.png` and `index.html`: looks as
columns, pages as rows, lazy thumbnails, a click for full size, arrows to step, a filter by page, and each picture's
layout facts (`facts`: words cut short under `text-overflow: clip`, boxes past the window's sides), a report, not a gate.
Each picture against the last run's (`dist/ui-sheet/prev`) or, with `LAKI_SHEET_BASE`, a folder's (release.sh: the last
release's): the same bytes are unchanged, else `pixelDiff.ts` `fileDiff` reads both (`pngPixels`) for the share of pixels moved.
