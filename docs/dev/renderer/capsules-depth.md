## Capsules' depth

styles.css `.capsule` (the class is `capsule`, not `glass`: `html.glass` is the window's glass mode): `--glass-hi`,
`--glass-lo`, `--glass-rim` (from `--fg` and #000 by color-mix) as inset shadows, and `::after`'s radial light at `--mx`,
`--my` (`--glass-light`), shown with `[data-lit]`. ui.tsx: one passive `pointermove` on the window marks the capsule under
the pointer and moves its light once a frame; leaving the window unlights it. All four tokens go transparent in
`html.opaque` (flat looks), `html.away` (the window behind another app) and Reduce transparency; the light also with
Motion: None.

**V20, one composer**: `PromptInput.tsx` `Composer` is every prompt box's shell (`nw-card nw-composer composer
capsule`, `compact` or `hero`, `data-run` while a turn works): Laki AI's, a bot's, Side chat's, a spec's, the studio's,
the quick window's and New workspace's; the Reader's form carries `composer capsule` itself. styles.css' `.composer.capsule`
(the capsule's glass, a specular edge, a 2px ring in `--cap-ring`, `--cap-lift`; `.new-ws` sets both to its tint) and
looks/frosted.css (blur, the lens but on hero, the breath on `[data-run]`). `Thumb` and `redrawn` are a pasted
picture's thumbnail and its pencil, the Reader's too (its pictures: `imageSave` to its workspace, paths after the words).
Side chat's box: `useDraft('side:<tab>')`, `completeOf` from Body.

**The Reader's box takes files** (`Reader.tsx` `takeFiles`, U135): each kept as `keepFile` does (text.ts `keepHow`: kept, by
its own path, or why not), a `FileChip` for what isn't a picture, `data-over` while files are over it; a drop there is
always its own, never the window's (a project), and nothing is sent while one is still being kept (`taking`).
