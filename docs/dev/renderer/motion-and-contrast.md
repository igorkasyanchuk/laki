## Motion and contrast (Dec 2026)

- **Increase contrast** (macOS's, `prefers-contrast: more`): styles.css' one block of tokens: glass solid as Reduce
  transparency makes it (`--surface-*`, `--cap-*`, `--glass-*`), `--disabled-o` 0.7 (a disabled button's opacity, 0.5
  otherwise), a 2px focus ring (`:where(:focus-visible)`); `--muted` and `--line` toward `--fg` stay themes.ts'
  (`MORE_CONTRAST`, html.contrast). Statuses are shapes (Glyph.tsx), a Quiet diff keeps its signs. test:sheet's
  `<page>-contrast` pictures (shared/sheetPages.ts `SHEET_CONTRAST`: Projects, Reader, Settings) emulate it through the
  DevTools protocol (smoke.ts `contrast`, `Emulation.setEmulatedMedia`). V77: there and under `html.contrast`, Frosted's
  picked row, tab and ⌘K item have a 2px ring in the accent, on the `::before` where the pick slides (looks/frosted.css).
- **Status marks** (V7b, Glyph.tsx `data-fx`): done grows in (a stroked check draws itself), needs you bounces 3px on
  `--spring`, an error shakes 3px twice, all three at the default motion.
- **A PR merged** while its row is drawn: `motion.ts` `sweepNow` (a row's first state only noted), Sidebar's `.ws-sweep`
  for 700 ms: a narrow diagonal `--fg` light across the row's background inside its corners; a fine pointer only.
- **The Board's drag** (ui.tsx `useLift`, native drag): its image the `.lift` copy (scaled, turned 2°, `--lift-3`), the
  card itself a dashed slot (board.css `[data-lifted]`), and as it's let go it settles on `--spring` (`data-settle`).
- **The bubbles' plan ring** (floater.ts `plan`, App's from the tab's plan: done and total, not a stale one): a conic ring
  to its share in its status's color, gliding on `--fl-spring-soft` (floater.css' copy of `--spring-soft`); asking, the
  waiting color with a soft pulse; a turn that just ended (`planWas`), full in the done color for 4 s (`planFin`). Over
  the turn's ring (`usual`). `body[data-still]` (Motion: None, App's `still`) and Reduce motion: no pulse, no glide.
- **Smooth cursor** (Settings › Terminal, `termCursorGlide`, off unless true; `termCursor.ts`): Term's `glide` puts a
  `.term-cursor` in `.xterm-screen`, a cell in size (the screen's size over cols and rows: no private xterm fields),
  moved by `transform` on `onCursorMove`, `onRender`, `onScroll`, `onResize`, 70 ms ease-out, snapping when moves come
  under 30 ms apart; `glideTheme` makes xterm's own cursor transparent (its accent the foreground, the letter under it
  readable; the block is blended by `difference`). Hidden without the focus (the textarea is `document.activeElement`),
  after CSI ?25l (a parser hook that doesn't swallow it) and when scrolled away. Off under Motion: None and Reduce
  motion. By hand: at a fractional device pixel ratio it may sit a hair off the WebGL canvas's grid; alternate-screen
  apps (vim, claude's UI) draw their own cursor or hide it. test:ui's `term-cursor` step.
- **Tried, not shipped: vibrant hints on glass** (Dec 2026): Frosted's muted text on a glass surface blended into it
  (`mix-blend-mode: plus-lighter` with a gray in dark themes, `multiply` in light ones), as macOS's vibrant labels.
  Measured as test/contrast.test.ts does (every theme × glass level, the surface and the sidebar, over white, black and
  three wallpaper colors: 3,120 cases): with `--muted` itself as the gray it's never less readable than plain `--muted`
  (better in 3,063) but the hint is as bright as the text (fg over it under 1.1:1) in 943; a darker gray that keeps it a
  step below (`--muted` less 16, 32, 48 a channel) is less readable than plain `--muted` in 305, 683, 871. No gray does
  both, so the hints stay `--muted`. Tried again on the sheet (Dec 2026): `LAKI_SHEET_WALL=bright|dark` paints a
  desktop under the glass (a capture has none: the window's vibrancy isn't in it); with `--muted` as the gray on the
  list's branch, PR and project lines and counts, the status bar's cost and a menu's hints, the frosted sheet's text
  contrast (each changed pixel against its neighborhood's background, the 90th percentile per picture) fell on both:
  to 0.69× on the dark desktop (Settings), 0.91× on the bright one (Settings, light), as well as rising elsewhere. Not
  shipped again.
- **V8: springs that keep their speed** (spring.ts): `springKeyframes` samples scripts/spring.ts' damped spring with a
  start velocity at 60 fps (600 ms at most, the last frame exactly the target); `animateSpring` plays it with
  `Element.animate()` and takes over one still running on the same element and property from its place and speed
  (`springAt`). slide.ts: a pick that moves while its fill still slides cancels the CSS transition the new place
  started and springs from where the fill is at its speed (`speedOf`: the transition stepped back a frame); a click at
  rest keeps the transition (`--spring`). swipe.ts: the let-go springs back over `translate` from where the row was
  drawn at its last speed (`SPRING_SOFT`, `--spring-soft`'s). Motion: None or Reduce motion: none.
