## A page's head turns to glass

A list's scroll edge (ui.tsx `ScrollEdge glass`: the Reader, the sidebar's list with Needs you, a menu's bottom past the
window, the Bots page's list and its tabs (V3); V9: Settings, Review's diff, Notes' list, a workflow's runs, Laki AI's
and a bot's chat, Usage and Scheduled tasks; V60: My Desk under its tabs; V62: the Specs list and a spec's chat thread (its width, 300 to 640 px, an Edge in the gap, `laki.planChatW`); V61: Review's comments column, under its
sticky head (Yours · PR · GitHub · Agent; review.css: the edge's `top` is the head's height; Frosted: the column a
translucent panel, the head glass (V63: only where its neighbours blur: never in Glass full, Opaque or Increase contrast, solid `--panel` there), solid under Reduce transparency)) gets `.edge-glass`: sticky, 48px, its height given back by a margin, three `<i>` layers of `backdrop-filter`
blur at 0.15, 0.45 and 1 times `--glass-blur`, each masked shorter, the first with a fade to `--surface-bg`; shown while
the sentinel says content is under it (`data-glass-top` + `data-scrolled`, `data-glass-end` + `data-more`), the list's
own mask fade off then. html.opaque, full glass, Reduce transparency and Increase contrast: none, the mask fade. Never
over a terminal's canvas (WebGL under a backdrop-filter repaints every frame).

styles.css: `.settings-page` (ui.tsx `Page` and Settings) is `timeline-scope: --page`; its scroller (`> .page-body`, Settings'
`.settings-body > .settings-main`) is `scroll-timeline: --page block`. Inside `@supports (animation-timeline: scroll())`,
over `animation-range: 0 60px`: `page-head` (`--edge-o` 0 to 1: the head's `.edge-blur` coming in). The head's own
`--edge-o` is 0 there: a page too short to scroll (New workspace) has an inactive timeline, so no animation applies, and
`@property`'s initial 1 drew the band at full, square over the main area's corner. The title is
one size on every page (a large one that shrank, `page-title`, showed only where the page's body scrolls: Schedule and
Settings, not Board: gone). Motion: None and Reduce motion: the glass head always. Settings'
scroll-edge fade (`mask-image`) is off, this replaces it. Only one scroller per page names `--page` (two would make the
timeline inactive: a project's embedded `.settings-main` doesn't).
The workspace's tint (settings `wsTint`, Extras' *Tint with the workspace's color*; a new install: on, core.ts
`NEW_DEFAULTS`): App puts `--ws` (`var(--tc-<its color>)`) and `.ws-tint` on `.main` when the open workspace has a color;
a capsule's fill and the selected tab's are `color-mix(in srgb, var(--ws) var(--ws-mix), <the fill as it was>)`, a
capsule's rim mixes `--ws-rim`. `--ws-mix` (8%) and `--ws-rim` (20%) are 0% unless `.ws-tint` (and not
`[data-pages]`, `html.opaque`, Reduce transparency; the rim not in `html.away`), so the fill is exactly as before
otherwise; never in a text color, but a tinted capsule's `--muted` goes 35% toward `--fg` so hints still read
(test/contrast.test.ts `WS_MIX`, `WS_HINT`, every theme and color). The three are `@property` (a color, two
percentages), so a workspace switch cross-fades them at `--t-slow`.
The project's tint (settings `projTint`, Appearance › Window's *Tint with the project's color*, under Glass; unset:
on): Chrome.tsx `projTint` is the open project's badge color, or `autoColor` of its id for a letters badge with none
picked (a picture or an icon with no color: none); App puts `--proj` (`var(--tc-<color>)`) on `.app` and `.proj-tint`.
The sidebar's fill and every capsule's (the head's, the status bar's at rest and on a hover) are
`color-mix(in srgb, var(--proj) var(--proj-mix), <the fill as it was>)`, under the workspace's own mix. `--proj-mix` is
5% on `.app.proj-tint` except in `html.opaque` (the flat looks), `html.glass-full` and Reduce transparency, else 0%, so
every fill is exactly as before; never a text color. A tinted capsule's `--muted` goes 35% toward `--fg`, as the
workspace's; a capsule the workspace tints zeroes `--proj-mix` (two tints stacked failed contrast on Forest).
test/contrast.test.ts `PROJ_MIX`: the sidebar's text and hints, and a capsule's hints, on every color's tint in every
theme. Both are `@property`, so a project switch cross-fades at `--t-slow` (Motion: None: at once).
`.edge-blur` (macOS 26's scroll edge): on a page's head (ui.tsx `Page`, Settings, Help), the Review tab's sticky file
rows and the side panel's tabs. No background or rule of their own; two layers behind their content (`::before`: a
`--edge-blur-1` blur and `--edge-tint`, the floating surface's color, fading over its upper two thirds; `::after`: a
`--edge-blur-2` blur fading over the whole; the side panel's tabs' `::before` is their sliding underline once they've slid, so only `::after` there), reaching `--edge-fade` below the box (the layers, not the box: a head's drag
area and clicks unchanged), `--edge-o` their opacity (`@property`, a number, so the page head's scroll animation
moves it). Solid `--panel` and the rule back where the floating surface is: Reduce transparency, `html.opaque`,
`html.glass-full` (themes.ts: glass in the app with the Window slider over 0, the main area see-through over the
window's native blur, where a backdrop-filter flickers; at 0 the main area is an opaque canvas and every blur stays:
the floats' `--surface-blur`, the lens, capsules, these heads). Not on the tab bar: under it is a terminal's WebGL canvas, which a blur would repaint each frame.

V67: V63's glass guard on the other blurred surfaces (the Board's, Schedules', Plans' and Workflows' stuck heads, the minimap, Workflows' zoom, inspector and bar, the Bots page foot, a dragged Desk tile): their blur only under `prefers-reduced-transparency: no-preference` and not `prefers-contrast: more`, never with Glass full or Opaque (`:not(.glass-full, .opaque)`); elsewhere a solid fill. test/css.test.ts finds an unguarded one.

V69: in Frosted the Scheduled tasks side panel (`.sched-side`) and a phone's Workflows inspector take Review's notes column's glass (`--panel` at 62%, `--f-edge`, `--f-hi`), solid under Reduce transparency and in Opaque; the Scheduled tasks panel slides in on `--spring-soft`, none with motion off.

V72: FullReview's Next pill (`.fr-next`, Frosted's glass) is solid `--panel` with a `--line` edge under Increase contrast (`prefers-contrast: more`) and in Opaque (`html.opaque`).
