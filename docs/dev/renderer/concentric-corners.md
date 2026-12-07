## Concentric corners

styles.css: a container sets `--r-out` (its radius token) and `--pad` (its padding); one rule declares on each
`--r-in: max(var(--r-xs), calc(var(--r-out) - var(--pad)))`, which what sits at its edge inside uses. Containers: `.modal`
(Ship, ⌘K), `.palette-list` (the modal's padding plus the items' margin), `.menu`, the tab bar's and Terminal / Reader
capsules, the status bar's groups, a Needs you card, the sidebar and the side panel (a row's 8px inset), Settings'
groups, a Board column, a Reader turn's card. Frosted sets its sidebar's `--r-out` to its panel's `--f-r` and `--pad: 8px`,
so a workspace row's corners are the panel's less its inset (the floating side panel's: its own corner). Frosted's
cards are one step in from the window: `--f-win-r` (26px, macOS 26's window) less `--f-gap` (8px) is `--f-r`, the rail's,
the list's, Terminals' strip's, the main card's, what's under the tab bar and the terminals' alike (Terminal padding
Tiny: `--r-s`). The --r-* tokens go through `--rs`, so Square stays square.
`test/css.test.ts` checks the inner rules use `var(--r-in)`.
