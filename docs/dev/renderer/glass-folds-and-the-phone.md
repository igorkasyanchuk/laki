## Glass, folds and the phone (Dec 2026, second batch)

- **The pick slides in the tab bar and a project's rows** (slide.ts): `.tab-list` and `.project-ws` are groups too,
  their pick `.sel`; a project's rows in the default look and Frosted (`LISTS_IN`: every other look styles `.ws.sel` its
  own way), not with the sidebar's cards; the tab bar's in Frosted only (the default's open tab is an underline in the
  tab's own color, no fill to slide). The fill is the group's `::before` (styles.css; Frosted's capsule in
  looks/frosted.css, with the stretch as it travels), its corners the pick's own (`--ind-r`, their shape `--ind-c`). A tab or row come, gone or
  moved (a drag, another workspace's tabs) puts it back without moving, once rows gliding there (useFlip's animate())
  have landed, so it never flies across lists; so does an item's own size (a tab's new title: `ro` watches each).
- **Liquid thumb** (Frosted, looks/frosted.css `f-drip`): mid-move (slide.ts' `data-moving`, 180 ms) the segmented
  control's and Settings' sections' thumb leaves a drop of the accent where it was (a box-shadow at `--ind-dx`/`--ind-dy`,
  slide.ts' old place less the new, on the same spring as the move, so it stays put while it shrinks); main.tsx'
  `#laki-goo` (the thumb's alpha blurred 3px and cut back to a hard edge, the accent through it, the thumb over it) on the
  `::before` alone, never the labels over it, joins the two within a few px and they snap apart. At rest there's no
  filter: test:sheet's frosted stills are as before (the same 7 of 37 differ by under 0.2% between two runs of one
  build). Off with Motion: None, Reduce motion, the window away, Reduce transparency and Increase contrast. Not the tab
  bar's capsule (ponytail: a see-through fill, alpha ~0.15, under the threshold; its own gain once measured with 12 tabs).
- **Fades** (Frosted): `.reader-scroll` and `.page-body` fade at an edge once there's more past it (scroll-driven
  `--fade-t` / `--fade-b`, `@property`). Reduce transparency: none. The Reader stays in its well under the tab bar, as
  the terminal (an edge-to-edge Reader under a glass bar, `main[data-edge]`, went: it read as a band over the window).
- **The specular rim** (looks/frosted.css `--lg-rim`, 135°, `light-dark()`): the sidebar and main panels, menus,
  dialogs, capsules (not a terminal's or the status bar's, which have fills of their own) and primary buttons draw it
  as a second background on the border box under the fill's padding box. Kept with glass-full; Reduce transparency:
  the flat edge.
  Its far corner's tints are the accent's (`oklch(from var(--accent) …)`), so a warm, green, rose or grey theme's rim
  is its own. The pointer lights the rim alone (a 1px ring, `mask-composite: exclude`) on capsules, ⌘K, dialogs and a
  board's cards, the Bots page's starters, cards and artifact views (ui.tsx `LIT_FROST`; V3: bots.css' Frosted glass,
  squircle corners 1.25× where `corner-shape` is drawn); none on a touch screen or with Reduce motion (ui.tsx stops following the pointer,
  `--glass-light` none), Reduce transparency, Motion: None or the window away.
- **Two blurs** (Frosted): `--panel-blur` (the page's floats; none in glass-full, where a CSS blur over the window's
  native one costs the compositor and flickers) and `--overlay-blur` (`blur(18px) saturate(1.45)`: menus, dialogs, ⌘K,
  toasts and the Reader's box, kept in glass-full over a 78–84% fill, so they read as glass, not a 90% sheet). Reduce
  transparency and Increase contrast: solid, no blur. `html.mac26-glass` (themes.ts `mac26Glass`, the preload's
  `nativeGlass` from main's `--laki-native-glass`: guards.ts `nativeGlass`, Darwin 25+, Reduce transparency off and an
  Liquid Glass material: GLASS_API, V1's Laki Glass) takes `--panel-blur` away too. Laki Glass
  (native/laki-glass.mm, a Node-API addon with no Node headers: its napi_* calls declared, `-undefined dynamic_lookup`,
  `napi_register_module_v1`): after-pack.cjs builds it with Xcode's clang++ into Contents/Resources/native/laki-glass.node
  when the SDK is macOS 26's or newer (else skipped, said in one line); main loads it in the packaged app on Darwin 25+
  only (`available()`: NSGlassEffectView by name, `@available(macOS 26, *)`). The `glass` IPC (now with Glass ›
  Strength, guards.ts `glassStyle`) `attach`es an NSGlassEffectView under the window's content view (clear, regular, or
  regular tinted with the accent; Reduce transparency: no) in place of the vibrancy, and sends its corner radius
  (`glass-r`, the preload's `onGlassR`: themes.ts sets `--f-win-r`); off, the sidebar material, or a failed attach:
  `detach` and the vibrancy as before. V15: main keeps each window's last ask (`glassOpts`) and applies it again
  (`applyGlass`, guards.ts `glassPlan`) as Reduce transparency changes (nativeTheme's `updated`, the workspace's
  accessibility notification: detached and solid `winBg()` at once, attached again after), the accent changes (Tinted's
  tint; V18: its alpha 0.09 in Light, 0.18 in Dark, by the window's `effectiveAppearance`, so a Dark Mode flip applies it
  again too) and the window enters or leaves full screen (radius 0, the addon's third argument, and `glass-r` 0: the page's
  `--f-win-r` drops; null after: the look's own). Another attach sets the same glass view again (no flash). The side
  panel and panelWin's glassy panels (quick, new, ai, tab, sim) get Laki Glass too, in the app window's Strength, else
  their own material (sidebar, popover); floater.ts' panels keep their vibrancy.
- **Concentric capsules** (Frosted, the tab bar): `--cap-h` 32px, `--cap-pad` 3px, `--cap-item-h` (the one less twice
  the other), `--cap-lift`: the tabs, the button groups, and the Terminal / Reader switch one height on one
  centerline, each item a pill inside a pill.
- **Folds** (ui.tsx `Fold`): Needs you and a project's workspaces open and shut on `--spring-soft` (a grid row 0fr to
  1fr: 260 ms open, 180 ms shut), their rows kept while it shuts; between folds `display: contents`, nothing clipped. A
  Reader tool run is a `<details>`: `::details-content` with `interpolate-size`. The side panel slides out in 160 ms
  before it's gone (App's `useKept`, `data-leaving`, inert meanwhile). Motion: None and Reduce motion: at once.
- **Sheet scale**: toasts and tips render beside main, menus and popups in `.app` (ui.tsx Backdrop), so the 0.992 scale
  behind a sheet never moves them.
- **Resize edges**: the sidebar settles on 240, 280 and 340px and its default, the side panel on 380, 480 and 600px, its
  default and thirds, within 6px (⌥: none); a double-click resets; a glass grab pill on hover. The window not the key
  one (`html.away`): the rail, sidebar, side strip and tab bar at 0.72, as a Mac dims its chrome; the status bar as it is.
- **Type**: `font-optical-sizing: auto` on the body; large titles at -0.025em; the agent's prose in the Reader at 1.55
  in full ink, its tool runs' pills muted with tabular numbers.
- **The bubbles' windows** (floater.html): Motion: None reaches the card, menu and voice windows through the bar's
  `data-still` (floater.ts `calmAsBar`, its `window.opener`) and ends every animation as styles.css' catch-all does; the
  idle wobble is a `scale`, the compositor's (a border-radius one repainted every frame); a card, the menu and the voice
  window grow on `--spring-soft` (a card once per tab), with a 135° rim; the island too.
- **Cloud Say it**: voiceRec.ts holds the recorder (the mic, the WAV, the level) for voice.ts and floater.ts. With
  Settings › Voice › Engine: Cloud (App's floats `cloudVoice`), the bubbles' Say it records in its window, main's
  `talk-text` (the voice window allowed beside the talk pill) has the daemon's voiceText write it down, and it goes in
  at the cursor; its mic's ring follows the level. Device: macOS dictation as before.
- **A phone's Reader**: quick replies over the empty box (≤640px; shared/nextStep.ts `quickReplies`: by how the turn
  ended, Laki AI's guess first, none while it works or asks, never a `!` command), and the remote page's outbox inline at
  the end of the chat, *Sending…* or *Queued offline* with Cancel (outbox.ts `sending`); the strip (OutboxStrip.tsx)
  leaves those out while that Reader shows. M4: its box (reader.css `.narrow .rd-box`) wraps: the field the whole top
  row (`order: -1`), the mode chip, the buttons and Send (`margin-left: auto`) under it, 44px each; ui-smoke's sheet
  `facts` say `layout` when a phone's field is under 80% of the box (ui-sheet.ts prints it).
- **Haptics** (haptic.ts, Settings › Layout › Haptics, on unless off; macOS's app only): a swipe's action arming
  (swipe.ts: levelChange, once per crossing), a split or a panel onto a snap point (ui.tsx `snapped`: alignment), an
  ask's Allow or Yes (App's and the tab bar's answer, Needs you's Allow all: generic); V12: another choice of a `.seg`
  picked (slide.ts' capture click: alignment), a workflow block lining up with one it doesn't carry (Workflows.tsx' move),
  voice starting and stopping (voice.ts). One of a kind at most every `HAPTIC_GAP` (60 ms), and a bridge that throws is
  quiet. Main plays them through
  laki-haptic (native/laki-haptic.swift, after-pack.cjs beside laki-speech): one helper, started on the first tap and
  kept till quit, a word a line on its stdin (guards.ts `hapticOf`: a known word, a Mac, the helper there; else nothing).
  Electron has no haptic binding; NSHapticFeedbackManager may play only for the frontmost app's own process, so on a
  macOS that holds to that a helper's taps are dropped, quietly (a native addon would, a new dependency). The strip's
  word still gives a little as an action arms.
- **Continue on phone** (pwa.ts `continueLink`, `spotOf`): docs/dev/remote.md.
- **V6: the bleed** (MainArea.tsx `bleedOf`, `.app[data-bleed]`, looks/frosted.css): in Frosted, with the list open on
  the left (not closed, away behind a rail page or a strip, floating at a middle width, on a phone, full screen or on
  the right), a page that isn't a terminal (Settings, the Board, Bots, the Reader, the full review) has the main card run
  on under the list: the list takes back its width and the gap (`margin-right`, `--side-w`: App's `sideW`) and floats over
  it as glass (`--overlay-blur`, above `--z-page`); every child of the card keeps its place and width (a margin of the
  same), so no terminal under a page or the Reader resizes as the bleed comes and goes; a page (`.settings-page`) runs
  its fill under the glass, its content inset (padding). Reduce transparency or more contrast: the list solid
  (test/css.test.ts).
- **Canvas and Conflicts in Frosted** (V64): canvas.css' `.cv-bar` and `.cv-pin-says`, conflicts.css' `.cf-place` (its
  left edge keeps its state's color) get the edge (`--f-edge`) and lit top (`--f-hi`); a translucent `--panel` (72%)
  and `--overlay-blur` only under `:not(.glass-full, .opaque)`, Reduce transparency off and Increase contrast off;
  squircle corners where `corner-shape` is. ImageCompare's Slider, Side by side, Overlay, Changes say their key (1–4)
  in their tip and `aria-keyshortcuts`.

V73: the pointer's light (ui.tsx `LIT_FROST`) reaches an empty workspace's start cards (`.ready-start`, not the first), My Desk's tiles (`.desk-tile`) and Conflicts' cards (`.cf-place`), each sheet's gradient under the motion and transparency guards; My Desk's resize grip draws its lines in the accent on hover, a drop slot's corners a squircle.

V74: the Reader's prompt list (`.rd-peek`) is in Frosted's lists that draw `.menu` (edge, fill, rim, corners, blur and its guards); its rows and field take `--r-in`, the lit row `--f-well-up` with no bar, the field `--f-well`.

V76: in Frosted the strips over the prompt (`.queue-strip`: the queue, a plan, a check, a sign-in) are inset cards (`--f-fill-up`, `--r-l`, one gap under each, so two stacked never double it), no blur beside a terminal; `--side` with a `--line` border under Reduce transparency, Increase contrast and High contrast.

V78: Frosted's small floats (a link's and a workspace's peek, New workspace's Start menu, `@`'s list, the page picker, an achievement) have the menus' edge, fill, rim and `--f-menu-r`; What's new and a help card the dialogs' and `--f-float-r`. No blur of their own is added: in full glass they are solid under the rim. A workspace's peek keeps its color on its left edge. Laki AI's window takes `--f-float-r`, its fill opaque.

V79: Frosted draws its own checkboxes and radios (`appearance: none`, 14px, `--on-fill` and a mark in `--f-mark`, the accent's text color, a dash while mixed), their baseline the box's bottom edge as the system's (an empty `::after`). Not the hidden `.shown-radio`, not Mantine's; a border in `--fg` with more contrast; forced colors: the system's.

V80: the Reader's ▲▼ and prompt list button (`.rd-jump`) are one upright capsule in Frosted (`--cap-bg`, solid where that is), its buttons concentric; at rest their icons are `--muted`, the group itself never faded, so the list that opens out of it isn't either.

V112: in Frosted the sidebar's extension tiles (`.widget-grid > .widget`) are cards as My Desk's (`--f-fill-up`, its corners and lit top) with
gaps, never a blur (a terminal is beside them); solid with a line in Opaque, Reduce transparency and more contrast. The bars' strips stay.

V131: in Frosted the Calendar's days are glass tiles (calendar.css: `--f-fill`, a lit top, `--lift-1`, 2 under the pointer), today's ringed, a past
day's fill thinner; solid with a line in Opaque, Reduce transparency and more contrast.
