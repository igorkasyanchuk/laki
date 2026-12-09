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
several workspaces or `--to`, a CLI command, MCP tools. Tests: `test/briefs.test.ts`, scripts/ui-smoke.ts' `brief`.
