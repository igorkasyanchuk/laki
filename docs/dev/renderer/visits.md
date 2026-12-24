# Visits: ⌘K's Recent and ⌃Tab

`laki.visits` (localStorage): the workspaces opened, newest first, from wherever (the sidebar, ⌘J, a notification, a
link): App's `visited`, on each change of the workspace in front. ⌘K's *Recent* with nothing typed lists them first
(text.ts `paletteGroups`' `visits`; the workspace in front left out, Palette.tsx `here`), then what was picked in ⌘K
(`laki.recent`); typed, a visit breaks ties as a pick does. ⌃Tab (KEYS' `flipWs`, keydown.ts, App's `flipWs`) walks
them: each Tab while ⌃ is held goes one further, and the visit is kept only as ⌃ comes up (keyup, or the window's
blur), so a flip through three doesn't reorder them. keys.ts `clashOr` leaves a key ending in Tab out of the terminal
clash. Tested in `test/template.test.ts` (*visits*).

**⌘K's Go to** (F79): a project's page, a scheduled task and a workflow (not a built-in one) by name, `kind: 'place'`:
`Project: …`, `Scheduled: …`, `Workflow: …`, from `recorded(view)`; shown only as you type (a picked one under Recent
too), the name after its word matching exactly first, so *Workflow: Release* comes before *Run workflow: Release*.
