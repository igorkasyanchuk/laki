## Toasts and submenus

- **A menu grows out of its control** (ui.tsx `growFrom`, `Opened.from`): a menu opened from a control marked
  `data-grow-menu` or `.grow-menu` (a workspace row's ⋯, Run's capsule, the new-workspace page's model; a key's open
  too, from the focused control) animates by script (Web Animations): from the control's size at the menu's corner by
  it (`scale`, `transform-origin`) and its corners (`clip-path: inset(0 round r/sx / r/sy)`) to the menu's own
  (`inset(-48px round …)`: its shadow unclipped), over `--t-spring-soft` on `--spring-soft`; its `.menu-list` fades in
  over the second half. `data-grow` keeps the first frame: `motion.ts` `exits` plays its leaving copy backwards (120 ms).
  The opener has `data-menu-open` while it's open (dimmed to 0.55). None under Motion: None or Reduce motion (`still`).

- **Toasts** (ui.tsx `Toasts`, App's `notes`): a list, each with its own timer (6 s, 8 s with an action); the same
  words again replace the older one, a busy one (an action running) goes as the next comes. `text.ts` `stackOrder`:
  errors first, then an Undo's (a deadline), then the rest, the newest first within each. Past two, `.stacked`: the
  front whole with `+n`, two behind it (`--i`: smaller, lower by `--sp-3`, fainter), the rest hidden; all but the front
  `inert`. The mouse on it or the keyboard in it opens the column with *Close all*, closing 600 ms after it leaves. A
  polite live region (each read once as it comes); Motion: Off, the plain column. Tested in `test/units-more.test.ts`.
  A failure: App's `call` toasts its own (`fail`, then rejects: a caller's `.catch(() => {})` only ends it); a click's
  call outside it (`api.call`, the clipboard) goes through `text.ts` `said(p, what?)`, whose sink `useToasts` sets: the
  error's words, `what: ` before them. The renderer's empty catches are counted (`test/quiet-catch-baseline.txt`).
- **A submenu's safe triangle** (ui.tsx `Menu`, `text.ts` `inAim`): with a submenu open, the menu's pointermoves
  (capture) keep the last two positions; an item's hover or highlight while the pointer is inside the triangle from
  the last position to the submenu's near edge's corners (its side: left where it flipped) waits, run when the pointer
  leaves it or rests 300 ms, dropped as it enters the submenu. Touch and the keys never wait; macOS's own menus aren't
  Laki's. Tested in `test/units-more.test.ts`.
