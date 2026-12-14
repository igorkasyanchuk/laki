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
