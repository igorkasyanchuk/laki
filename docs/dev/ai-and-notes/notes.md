### Notes

On unless `settings.notes` is false (Settings › General › *Pages*; kept by `uiReset`, `SETTINGS_KEPT`; off: no rail button or ⌘K item, and every `note*`
method refuses). To-dos (`settings.todoList`, likewise; `todoList*` refuse off): one checklist, `<data>/todo-list.json`
(`TodoList`: BlockNote's `blocks`, `md`, `at`), the renderer's `TodoList.tsx` (App's `lazy`, dialog `'todos'`, the
rail's To-dos, `RAIL_MORE`'s first, ⌘K): `SpecEditor`, a new list one `checkListItem`, saved 600 ms after a change and
as it unmounts, no files; the head's *n of m done* from its Markdown (`doneOf`). `daemon/notes.ts`: one list for every project, `<data>/notes/<id>.json` (`Note`: title, `color` of
`TAB_COLORS`, `pinned`, BlockNote's `blocks`, `md`: their Markdown, `created`, `at`), pasted files in `<data>/notes/<id>/`
(`noteUpload`: `files/<name>`, `-2` when taken; `noteFile`: an image as a data URL). `noteList` (`q`: every word in its
title or `md`) gives `NoteItem`s, pinned first, then `at` (a title or text change; a pin or a color doesn't), each a
`preview` (`plain`: Markdown's marks out). The renderer's `Notes.tsx` (App's `lazy`, dialog `{ note: id ('': the
first) }`, the rail's Notes and ⌘K; `listOff`): `Page` with the list (`.notes-side`: search, `.notes-dot` color filter,
`.note-row`s, a right click: pin, color, delete) and `NoteEdit` (title, color, pin, delete; Specs' `SpecEditor`, saved
600 ms after a change and as it unmounts). `noteRm` moves a note to the trash, as workflows go: `<data>/trash/notes/<id>-<ms>/`
(its `<id>.json` and its files' `<id>/`); `noteRestore` (`note.restore`; AGENT_NO, ANSWER_NO, as `noteSave`) moves the
newest of it back, refused while a note of that id is there; `noteTrashTidy` removes one past 30 days as a note goes, at
start and hourly with `flowTrashTidy`. The page's Delete gives App's toast with Undo (`NotesApi.undo`, the `note.restore`
cap). R32: every change is an event to every window (`{ ev: 'notes', id, at }`, `gone: true` for a delete, from
`noteNew`, `noteSave`, `noteRm`, `noteRestore`; `{ ev: 'todos', at }` from `todoListSave`, its `add` and `tick` too), and
a page's full write (a note's text or title, the list's blocks) says the `at` it loaded (`expectedAt`): one past it is
refused with `STALE` ("Updated elsewhere — reload…"); a color, a pin, laki_notes' `add` and `tick` say none. The pages
keep that `at` (a ref, moved on by each save's answer; an event while their own save is out is theirs): another's
change loads at once when nothing of theirs waits, else `StaleBar` (TodoList.tsx, `stale.css`) asks *Reload latest*
(theirs dropped) or *Keep my edits* (saved without `expectedAt`); the same on a refused save. The Notes list reads again
on any other note's event, the note shown as the first kept open. Tested in `test/notes.test.ts`.

### Glance (F283)

Labs, `settings.glance`, off unless true: off, no `glance` in the view (so no rail button, ⌘K item or page) and each `glance*`
method throws *Glance is off*. `daemon/glance.ts`: `GlanceCard[]` in `<data>/glance.json` (0600; DATA_SECRETS and BACKUP_KEEP), written
before it's kept in memory. A card is its author's by key: `by` is `bot:<id>`, `ws:<id>` (an agent's workspace, so the next agent there goes on
with it), `ai` or `you`, from the call's own `from` and main.ts' `byBot`, `byAi`, never the caller's word. `glancePut` replaces the card whole but for its id, pin and
the ticks of steps with the same words; the same content changes nothing. Checked: `GLANCE_MAX`, links only http(s) or `laki://ws/…`,
a laki-ui block by `specOf`; every text through `redact` before it's cut. `glanceList` and `glanceRemove`: an author's own alone, yours all.
`glanceMark` is the user's (gates: agents refused; no tool has it). The view has counts and `at` (moved by each save): `Glance.tsx` reads
the list again as it moves. The page draws a card's words with `Markdown` and `UiBlock` as chats do, with no handlers: a block's send and run
buttons do nothing. Undo's removed cards are in memory, the last 20. Tested in `test/glance.test.ts`, the walk's `glance`.
