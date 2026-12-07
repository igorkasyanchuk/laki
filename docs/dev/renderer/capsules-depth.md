## Capsules' depth

styles.css `.capsule` (the class is `capsule`, not `glass`: `html.glass` is the window's glass mode): `--glass-hi`,
`--glass-lo`, `--glass-rim` (from `--fg` and #000 by color-mix) as inset shadows, and `::after`'s radial light at `--mx`,
`--my` (`--glass-light`), shown with `[data-lit]`. ui.tsx: one passive `pointermove` on the window marks the capsule under
the pointer and moves its light once a frame; leaving the window unlights it. All four tokens go transparent in
`html.opaque` (flat looks), `html.away` (the window behind another app) and Reduce transparency; the light also with
Motion: None.
