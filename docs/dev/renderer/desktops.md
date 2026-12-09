### Desktops (Labs)

`settings.desktops` (Labs, on only if true; not in `LABS`: the Labs master switch leaves it as it is, since it changes
what the sidebar lists) and the daemon's `desktops` cap (API 293). Data: `state.desktops` (`{ id, name }[]`) and
`Project.desktop`; `shared/desktops.ts` is the pure part both sides use: `desktopsOf` (none kept: one named Main, id
`main`, written with the first change), `desktopOf` (a project of none, or of one gone: the first; nothing migrated),
`onDesktop` (a desktop's projects, Terminals and Browsers on every one), `desktopName` (trimmed, 1 to 40, unique in any
case), `desktopStatus` (each desktop's `{ projects, asks, done, working }` by the Dock's rules, nextStep.ts' `counted`
and `heard`: Recording mode's hidden, a muted tab, a muted, archived or Waiting on workspace aside, a snoozed or probably
done one counted nowhere; asks: a question or a secret, done: the rest Needs you counts, a finished turn unseen or a
failed one; working: agents running; Terminals and Browsers on none) and `deskSaid` (the strongest only: `1 asks you`,
else `2 done`, else `1 working`). Daemon (`desktops.ts`, the user's alone: an agent, a client and Telegram refused; remote at Full, as
`projectSet`): `desktopAdd { name }`, `desktopSet { id, name }`, `desktopRm { id, to? }` (its projects, archived ones
too, moved to `to` first, required and another while it has any; never the last one), `projectDesktop { id, desktop }`
(Terminals and Browsers refused: they're everywhere); `projectAdd`, `projectNew` and `projectClone` take `desktop`.
The view's `desktops` (none until the first change).

Window (`desktops.tsx`): the current desktop is the window's own, as its selection is: `localStorage['laki.desktop']`
read at start, then a module store (`useSyncExternalStore`), so Labs' New Window keeps its own. Unknown or none: the
first. `useDesktop` (Sidebar.tsx): `listed` and the rail's list, Recent's rows, Pinned and the filter's project chips
show the current desktop's projects only. `useDesktopSync` (Dialogs.tsx: always there, the sidebar isn't while hidden):
the open workspace's desktop is followed (an effect on its id and its project's desktop), so opening one of another desktop from Needs you, the Inbox, a notification, a link, ⌘K or ⌘J,
or moving its project, switches the window there. Not filtered: Needs you, the Inbox, notifications, the Dock's count,
⌘K's search, Board, schedules, usage. `api.desktop` (api.ts, set by `useDesktopSync`) is the current one while on: `call` adds it to
projectAdd, projectNew and projectClone, so every way of adding a project lands it here (a new project only: one added again stays on its own; the daemon ignores an agent's, and one gone meanwhile). The head's `.side-desk`
button (an IconButton, layers, the current one's name in its tip; ToolGroup, before the filter; `desktopElsewhere`: a
dot while another desktop has one that asks you or finished unseen, each such one in the tip, `Work · Personal: 1 asks
you`) opens `desktopMenu`: each desktop (the current checked, its projects' count and its strongest state,
`3 · 1 asks you`), New desktop… and Rename… (`askText`), Delete… (off with one: "There is always one
desktop"; ui.tsx `askPick`: a dropdown of the other desktops for its projects, *Move*). A project's ⋯
*Move to desktop ›* (menus.ts, desktops.tsx `moveItems`: the others, then *New desktop…*, which makes one and moves the
project there, so it shows with only Main too), ⌘K's *Desktop: <name>* and *New desktop…* (Palette.tsx). Tests:
`test/desktops.test.ts`, scripts/ui-smoke.ts' `desktops` … `desktops-off`.
