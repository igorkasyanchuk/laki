## The sidebar behind a rail page

Sidebar.tsx' `<aside>` is `hidden` only when the sidebar is shut (`!sideOpen`: opening it plays its slide-in). Behind a
rail page (`listOff`: Board, Schedule, AI…) or a strip it's `data-away`: `visibility: hidden` (styles.css) and a right
margin of minus its width (inline), so it keeps its own box and the main area lies over it. Not `display: none`, which
restarted every CSS animation in it on the way back (`.sidebar`'s `m-row`, Needs you's `v-rise`, a waiting row's
`b-lit`, the picked row's `v-sel`); not `position: absolute` either: out of the flow it's as tall as its rows, so
`.side-scroll` had nothing to scroll and came back at the top. Its endless animations (a running row's line, the spinner, the
waiting glyph) are paused there. The UI walk's `board-sidebar` step checks the box.

The page going is a view transition (ui.tsx `morph`): its picture, `::view-transition-old(page)`, is as wide as the page
was, so a rail page's faded out over the sidebar's rows, already live under it. `morph` measures `.main`'s left edge
before and after its change and sets `--vt-cut` on the root for the transition; styles.css clips the old picture by it,
so it fades only over the main area.

A transition's pictures belong to the root: while one runs the pointer is over `<html>`, and as it ends a `pointerover`
comes for the button under it again. Tips' `over` (ui.tsx) skips the root as a target, else a rail button just pressed
showed its tip again 350 ms later, over the sidebar's corner.

The main window is `transparent: true` on a Mac (main's `create`), for the see-through looks (Glass, Frosted, the
translucent sidebar, Sidebar see-through: `blurred`). Made opaque and given its blur and a clear background later (the
`glass` IPC), it never cleared what it had drawn where the page is see-through: the sidebar kept copies of its earlier
rows and of a rail page that had been over it (plain at Sidebar see-through near 100%), a translucent tint redrawn
piled up to solid, and while a view transition's picture faded, the desktop behind the sidebar and the rail faded to
flat grey with it and snapped back as it ended, the whole panel flashing on every page change. None of it is in
Chromium's own frames (`capturePage`, a frame subscription): look at the real screen (`screencapture`, `-v` for a
recording of a page change), the page's capture beside it.

How these were seen: `webContents.beginFrameSubscription` in main for every frame Chromium draws (the sidebar's area
of each compared with the one before; a preview pane draws none, and the UI walk turns `morph` off). The glass flash
isn't in those frames: only a recording of the real screen shows it (`screencapture -v -R` on the window's bounds,
`ffmpeg` for its frames).
