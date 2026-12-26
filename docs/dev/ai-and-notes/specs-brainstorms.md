### Specs & Brainstorms

On unless `settings.specs` is false (`shared/types.ts` `specsOn`, Settings › General › *Pages*; kept by `uiReset`,
`SETTINGS_KEPT`; off: no rail button, foot button, ⌘K item, project tab, and the daemon's `plan*` methods and `GET
/plan/` refuse; the page's BlockNote, Mantine and React Flow still load only as it opens). `daemon/plans.ts`: a folder each, outside
the repo and its worktrees, `<data>/plans/<project>/specs|brainstorms/<slug>/` (the project's folder: `Project.plans`,
`<name>-<id>` or `<id>`, made with the first; kept when the project goes): `spec.json` (`{ title, blocks }`, BlockNote's),
`README.md` (`# title` and the blocks as Markdown, `specmd.ts` `blocksToMarkdown`, headings a level down; what agents
read), `files/` (pasted and dropped files, a diagram's PNG: `planUpload`, 10 MB each, `UPLOAD_MAX`, a brief's `briefUpload` too) and anything else (a brainstorm's output).
An agent's `plan*` calls are its own project's (main.ts `PLAN_OWN`: `planList` with none named lists its own); in
Recording mode a private project's are none (`planList`, `planGet`, `planFile`; Settings' kept artifacts too).
`planGet`'s `outside`: README.md newer than spec.json by a second, or no spec.json (a new one: `planNew` writes only
README.md, its title and `text`: a template's (`settings.planTemplates`, unset: `PLAN_TEMPLATES`, Feature and Idea) or
none, empty); the page then loads README.md (`readmeBody`, `tryParseMarkdownToBlocks`), or asks
*Load it* / *Keep mine* when there's a doc and no undo. A plan's `steps`: its checklists' boxes, `[ticked, all]` (the list's
*3/7 steps*).

The text itself changed for the user (`planEdit`: Laki AI's `laki_plan_edit`, `laki plan edit`; README.md's body with each
`find`, there exactly once, replaced, or all of it as `text`; a `title`): what it was (the doc and README.md) goes to
`.undo.json` unless one is there (several edits: back to before the first), README.md is dated past `outside`'s second.
The open page sees README.md's time move (`planGet`'s `readmeAt` against `seen`, the time it last loaded or saved): with
nothing of the user's unsaved it loads it at once (`reload`, `rev`: the editor drawn again) and saves it as the doc
(`planSave` `keepUndo`, `own`), a bar offers *Undo* (`planUndo`: the doc and README.md back, `.undo.json` gone) until
the user's next save of their own drops `.undo.json`; with an edit unsaved, `clash`: *Load theirs* / *Keep mine*, and
`planSave`'s `seen` refuses to write over a newer README.md meanwhile (leaving the page forces it: what was typed is
never dropped). Back into blocks (`specmd.ts`): `liftDiagrams` takes each ```` ```diagram ```` block (the diagram's JSON,
an agent's way to draw into the text: `DIAGRAM_IN_DOC`) out for a marker line, `restoreBlocks` makes each marker a
diagram block and puts back every old block whose Markdown came back the same (`keyOf`: a drawing with its places and
picture, an attachment, colors), so only what changed is new. `laki_plan_read` gives the doc's drawings as JSON
(`diagrams`) to change one from. `planFileRm`: one file of it gone (the page's trash; an agent's asks: `rmAsk`). `inside` keeps paths in the folder, links followed. `GET /plan/<project>/<kind>/<slug>/<file>.html?key=<planGet's key>`
(`planPage`): a prototype with a JS widget page's CSP (sandboxed, inline scripts and styles, data: images and fonts;
nothing out, no web font: test/trust.test.ts).

The renderer's `Specs.tsx` (`SpecsPage`, App's `lazy` import with its `SpecEditor.tsx`, `diagram.tsx` and `plans.css`:
BlockNote, Mantine and React Flow load only as it opens; meanwhile App's `Waiting`, the page's frame, as for Workflows:
a `null` fallback showed the workspace under it; dialog `{ specs: <project or ''>, kind?, slug? }`; the rail's
*Specs* after Schedule, the foot's without the rail, ⌘K, a project page's *Specs* tab (`ProjectApi.specs`)): two
levels as breadcrumbs in `Page`'s header (`head`; its `tools`: the app's full screen, `toggleFull`): the list (both kinds
in one, newest first, each row's kind a tag; a filter, a project, `only`: All / Specs / Brainstorms, *New* ▾ (`newMenu`:
either kind, empty or from a template; *Edit templates…*, the Templates crumb); refreshed every 5 s while shown), and
the open one alone, 1100px at most: its title (the last crumb, `onTitle`), the editor (saved 600 ms after a
change and as it closes; a title change saves what the editor holds, `onReady`), its files (`OutFile`: `.md` through
`Markdown` (mermaid too), `.html` in an iframe `sandbox="allow-scripts"` from `GET /plan/`, `.diagram.json`
(`normalizeDiagram`) through `DiagramView`, `.mmd` through `Markdown` as a ```` ```mermaid ```` block (its text and
why when Mermaid can't draw it), a `.json` through `JsonView` (broken: its text), a `.csv` through `CsvTable` (its first
200 rows; F70, shownView.ts `outView`), images, text), *Start* (a spec: App's new-workspace page, `specPrompt`) or
*Brainstorm with Laki AI* (`aiAsk` with `brainstormPrompt` in its own chat, `shared/plans.ts`; the files every 2 s
meanwhile; Laki AI off: Settings › AI); beside it *Turn into a Spec* (F69, `planPromote`: README.md, `files/` and the
`*.diagram.json`, `*.mmd` and `*.svg` beside it, and `include`: the files picked in its dialog, F93, under a fresh slug, a *Source* section at the end; not spec.json, so the editor loads the README.md; a
link among them refuses it all; the page saves what's typed first). A `.diagram.json` file has *Edit* (`EditDiagram`: the diagram editor, saved
through `planWrite`) and each file a trash (`planFileRm`). Either kind's chat is `PlanChat`, a panel on its right (`.plan.with-chat`, its
toggle kept as `laki.planChat`, a spec's `laki.specChat`, hidden until asked for; mounted while hidden, so its ask is followed; Ai.tsx's `Message`, `Tools`, `turns`;
`PLAN_ASKS`: the asks in a click over its box):
*New chat*, Stop, an ended one's *Continue it*. New ▾ (`newMenu`) starts one from a template; the index's
*Templates* is a level of its own (`Templates`: name, kind, Markdown, saved 500 ms after typing through `settingsSet`
`planTemplates`; *The ones Laki comes with*). `SpecEditor.tsx` is specdrop's `web/editor.tsx` (the diagram block, its slash items, files pasted and
dropped; `resolveFileUrl` turns `files/…` into data URLs; a block just inserted opens its editor: `openers`, `openOnMount`);
`diagram.tsx` began as specdrop's `web/diagram.tsx` (its styles in `plans.css`, specdrop's tokens as `--sd-*` from the
theme's) and has grown past it: `KINDS` (flowchart, sequence, architecture, state, er, class, swimlane, mindmap, tree,
roadmap, matrix, screenflow, wireframe; each with its shapes, `says`, a new arrow's look `edge`, its layout's way `dir`
and `dirs`, and `seed`: what a new one starts with), an arrow's ends as SVG markers of our own (`Heads`, `HEAD_ART`:
`fromEnd`/`toEnd` of `ENDS`, in the viewport so the PNG has them), its `line` (step, straight, curve) and `bend` (the
middle segment's offset, dragged by `.sd-bend`), ends dragged to another node (`onReconnect`), a sequence's messages
drawn across the lifelines in the edges' order (`LabelEdge`'s `seq`, `SEQ`), the editor's second toolbar row for the
selection (an arrow's *Flip*, ends, line, a message's ↑ ↓; a node's shape, fill, layer), history (`hist`, `travel`: ⌘Z,
⇧⌘Z, a snapshot 250 ms after a change), *Tidy* (`layout(d, true)`). The layout is `specmd.ts` `layoutDiagram`, pure
(`test/plans.test.ts`): `bandLayout` (layers along the arrows, right or down, each level centered; a lane or zone a
band of its own, by a node's `in` or where it sits: `containerOf`), `treeLayout` (a tree top down; a mind map to both
sides), `seqLayout`, `boxLayout` (a roadmap's columns, a matrix's quadrants); `diagramToText` says what sits in which
container and each arrow's way and ends. `useEscape` keeps Esc in a modal from closing the
page. A spec's *Copy for a prompt* (`shared/plans.ts` `planRef`) copies `Spec: <path>/README.md …` for any agent's prompt.
MCP's `laki_plans`, `laki_plan_read` (with `file`: one of its files' text, `planFile`), `laki_plan_new`, `laki_plan_write`
(`BRAINSTORM_OUTPUT`: what to write), `laki_plan_edit` (the text itself: `planEdit`). A plan's chat (`ai.ts` `aboutPlan`) puts its title, README.md (12k characters, read
at each ask) and its files' names into the instructions. Tested in `test/plans.test.ts`.

V21, a node's ref: `DiagramNode.ref` (`specmd.ts` `refOk`: a `laki://` link, a PR's https URL or `step: <text>`, 500
characters at most; anything else is dropped by `normalizeDiagram`, and `diagramToText` says *links to …*). The editor's
node form has a Link field (a `<datalist>` of the page's picks: live workspaces, their PRs, the spec's checklist lines,
`nodeState.ts` `linkOptions`). Nothing is stored about the state: `nodeState(ref, view, steps)` (pure) reads it from the
window's view each draw (a workspace's agents: asks you, failed, working, idle, one at it before its merged PR (V23: *merged · working*, not done yet); archived: done; a PR: merged, closed,
checks failed, open; a step: ticked or not; what's gone: none). Dialogs hands `SpecsApi.links(steps)`; `Specs.tsx` puts it
in `DiagramLinksCtx` around the editor (the README's `- [ ]` lines as steps, `stepsOf`) and the files' diagrams; a node
with a ref draws `.sd-state` (plans.css) in read mode, a click opens it through `openExternal` (laki:// in the app), and
a spec's diagram block's head shows `doneOf` (*2 of 6 done*, merged counting as done).
