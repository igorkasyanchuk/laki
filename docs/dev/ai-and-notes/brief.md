### Brief (Labs)

A page the user writes in the app and sends to an agent as a message, in place of a plain prompt. Off unless
`settings.briefs` is true (Settings › General › *Pages*, beside New Window; in `AGENT_SETTINGS_NO`); the daemon's cap
`briefs` (API 294). The app shows it as *Spec* (Settings: *Spec in the tab bar*): `shared/brief.ts` `BRIEF` (and
`BRIEFS`) is the one word shown, its labels and the message built from them; the code, the methods, the setting and the
`briefs/` folder keep the name brief. In this change agents only read a brief.

**Storage** (`daemon/briefs.ts`): a folder each in the workspace's storage folder (`storage.ts` `storageOf`),
`<storage>/briefs/<slug>/`: `brief.json` (`{ title, blocks, saved, sent? }`: the editor's BlockNote blocks; `sent`: when
and to which tab), `README.md` (`# <title>` and the blocks as Markdown, `specmd.ts`' `blocksToMarkdown`: what the agent
reads) and `files/` (what's pasted or dropped, a diagram's PNG). plans.ts' own code, given this root: `freshSlug` (the
title's slug, a number after it while one is there), `uploadIn` (planUpload's: `files/<time>-<safe name>`), `fileIn`
(planFile's) and `inside` (the realpath check: every path stays inside `<storage>/briefs`). Unlike a spec's, the editor
always loads `brief.json`: README.md is written from it on every save and one changed by someone else is never read back
(`ponytail:` in briefs.ts). A workspace on an SSH host or in the cloud, or a Terminals or Browsers one, has no storage
folder here (`storageOf` is local only): `briefList` answers `{ list: [], notHere }` and the button hides
(`briefs.tsx` `briefsHere`). The workspace removed: its briefs go with its storage folder (`rmStorage`: deleted, or
kept in `.kept` with it).

**Methods** (the user's alone: GATES refuses an agent, has no client or Telegram row; a remote page as the plan
methods): `briefList { ws }` → `{ list: [{ id, title, modified, sent? }], notHere? }` newest first, `briefRead { ws, id }`
(its own title, `''` for none, the blocks, `path`), `briefSave { ws, id?, title, blocks, markdown }` → `{ id, path }` (no
id: a new folder), `briefSent { ws, id, tab }` (the window's mark after its send), `briefUpload { ws, id, name, data }`
(base64), `briefFile { ws, id, path }` (an image as a data URL, as planFile), `briefRm { ws, id }` (the folder, as
planRm: not to the Trash).

**Window**: `briefs.tsx` (first load, small): `briefsHere`, each workspace's list as last read (`briefsLoad`,
`useBriefs`: read again as the workspace or the setting changes, after each save), `briefMenu` (its Delete ›: `briefDelete`, a confirm, then briefRm). The tab bar's `brief`
button (`toolbar.ts`, the Workspace group after the timer; TabBar.tsx `toolbarHere`: an agent's tab, not narrow, where
`briefsHere`), its ⋯ item a submenu: *New brief…*, then the workspace's (title, when changed, *sent*). ⌘K: *New brief…*
and *Briefs: <title>* for the open workspace (Dialogs.tsx reads the list as ⌘K opens). App's dialog `{ brief: { ws, tab?,
id? } }` (`appCtx.ts` `briefOf`) opens `Brief.tsx`, lazy (Dialogs.tsx' `BriefPage`, Pages; BlockNote with it, the
Specs chunk's SpecEditor; a spec's look: plans.css' `.plan`): the title, SpecEditor, saved 600 ms after a change, on
the title's blur and as it closes (a new one's folder made at its first save, or as Send, a file or Copy path needs it).
*Send to <agent>* (the tab it opened from, else the workspace's first agent's): saved, then `briefMessage`'s two lines
through `send` (`whenIdle`: queued while the agent works, as a typed message), then `briefSent`, then the api's `sent`
(Dialogs: the page closed, the agent's tab selected); sent before and changed since: *Spec updated: …*. ⋯: Copy path (README.md's), Show in Artifacts (the workspace's gallery), Delete…. Esc
closes and keeps it. Agents: the laki skill (`skill.ts`, after the Spec sentence) and the message itself say what a
`Brief: <path>/README.md` line means. Not here yet: agents writing one, watching README.md, Send later, a brief for
several workspaces or `--to`. Tests: `test/briefs.test.ts`, smoke.ts' `brief` and `brief-progress`.

**Progress** (`briefCheck`, `laki spec done|undo <n|text> [--ws] [--spec]`, MCP `laki_spec_done`; API 300): an agent
ticks an item of its own workspace's spec (GATES agent `own`: main.ts agentNo refuses another workspace's; its ws unset:
its own), the user any. `id` unset: the one sent last (`sent.at`). `item`: a number among the checklist's items in
document order, nested ones counted (`checks`, as specmd.ts writes them), or the start of an item's text (case aside;
one whose whole text it is wins; two or more: refused, each named with its number). It sets the block's `checked` in
brief.json (`saved` as it was: not *Spec updated* on the next Send), records it in `ticks` (block id → [checked, rev])
under a new `rev`, flips README.md's line in place (`flip`: the nth `- [ ]`/`- [x]` outside a code fence; the daemon
can't write Markdown from blocks, specmd.ts is the renderer's; a paragraph that starts like one makes the counts differ
and the line is left: a `ponytail:`), and broadcasts `{ ev: 'brief', ws, id, block, checked, rev, done, total }`. It
never makes, renames or deletes one, nor touches another block. `briefList`'s and `briefRead`'s items carry `done` and
`total` (a checklist only), briefRead `rev`. The window: briefs.tsx reloads a list it holds on the event; `briefNow`
gives the tab bar's Spec button its label (`2/3`, the sent-last one while items are open) and tip; the menu's rows say
`done/total ·`. An open page (Brief.tsx) keeps the `rev` it heard of (briefRead's, then each event's) and gives
SpecEditor the `tick`: `updateBlock` on that block, not an edit (no save, what's typed kept), onReady with the doc.
`briefSave`'s `rev`: a tick with a higher one (a page that missed it) is set again on the saved blocks and README.md.

**Checks** (A37): `briefCheckSet { ws, id, block, script | null, args }` (the user's alone: GATES; `briefCheck` refuses an agent's that
says one) puts a script of the project (`CHECK_STEPS`, one it has) and args (ten words, nothing hidden) on an item, kept as
`Workspace.specChecks[spec][block]` in state.json: the spec's folder is its agent's to write in too. `briefCheck` on such an item runs it
(verify.ts `step`, not the Done check's: its args are the script's own argv, `"$@"`, never the command's words), one at a time a workspace:
exit 0 ticks it and keeps `run { by: 'laki', at, label }`; else it stays unticked and `ran` brings the end of its output back (the CLI exits 1;
`specRan` fences it). One ticked with none is `by: 'agent'`; the user's own tick has no mark. README.md's line says `(done runs …)`
(`noted`, on each write). SpecChecks.tsx: the list under the page, and `badgeCss` the words after an item in it. `briefSave`
drops the marks of items gone, and an unticked one's pass.

