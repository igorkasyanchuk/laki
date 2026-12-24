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
- **Live regions are there before their words** (U148): Toasts' box and Shown.tsx `Pile` (the corner's cards) stay mounted empty (no room taken, clicks through), so a
  screen reader reads the first one too; each is read once (`aria-atomic` off). A dialog has a Toasts box of its own (`useLayer`).
- **A terminal for a screen reader** (U147): Term.tsx sets xterm's `screenReaderMode` from Settings' Screen reader (`screenReader`) and main's word that one
  is on (`onScreenReader`: `app.accessibilitySupportEnabled`, sent again as it changes; none in a browser elsewhere), by text.ts `screenReaderOn`, live.
- **A tab is two buttons side by side** (U146, TabBar.tsx): the `.tab` box has the mouse (click, drag, middle click, double click, its menu); `.tab-go`
  over it, out of the mouse's way, is the button the keyboard and a screen reader have (its names and state, `aria-current="page"` on the one open), and
  the marks and × are its siblings, not inside it. The Review tab is `act(openReview)` itself.
- **A search's lit row is named from its box** (U145, ui.tsx `useListbox`: ⌘K, Find a file and its text search, Search chats): the box is a combobox
  (`aria-activedescendant`), the list a listbox, a row an option out of the Tab order; a heading in it is its group's name or hidden. A button for
  a row (Search chats' Restore) goes beside the option, not in it. `ResultCount` says how many, 600 ms after you stop typing.
- **The keys' item has the focus** (U144, ui.tsx `Menu`): a screen reader says it as ↑↓ move it, scrolled into sight; Space picks it as ⏎ does. With a
  filter the box keeps the focus and names it (`aria-activedescendant`). The mouse's has none. What had the keyboard (`back`: a terminal, the button) gets
  it back as the menu goes, before a pick runs (`leave`), so a dialog it opens gives it back there too.
- **One highlight** (U18, ui.tsx `Menu`): `.sel` is the only lit row. The menu opens as the keys' (`data-nav="key"`),
  and ↑↓ or the wheel make it so again: a row under a still mouse isn't lit (styles.css: `.menu[data-nav='key']
  .menu-item:hover:not(.sel)`, over every look's hover) and an item's pointermove doesn't move `.sel`; the mouse moved
  2px or more (the menu's pointermoves, capture: `pointerNav`) sets `data-nav="pointer"`, and the row under it is
  `.sel` again. A touch never switches it.
- **Prompt history** (U18, PromptInput.tsx `usePromptHistory(box, pick, scope)`, `src/shared/promptHistory.ts`): the
  daemon's `prompts` (core.ts `promptKeep`: each with where it went, the same words once, acks never; `promptList`
  adds `where` and an older one's project from its workspace), a box's scope (its chat, bot or workspace: `here`, with
  `recent`, the thread's own messages the file doesn't have yet; its project; all), as a `{ seg }` strip under the
  filter, opened on the first that has any (a note says so). Its filter's `cap`: 360px at most (180 at least), above
  the box when there's room. Wired in Laki AI, a bot's chat, a spec's, the studio, Side chat, the Reader, the
  new-workspace page and the quick window. Tested in `test/units-more.test.ts` and `test/recording.test.ts`.
