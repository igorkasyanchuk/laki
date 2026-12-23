### Bulk Delete and Archive

U29: the sidebar's picked rows (⌘-click, ⇧-click) deleted or archived at once (the pick bar's trash or archive, or ⌫)
are asked about with a row each. ui.tsx `chooseRows` puts `rows` on the ask (`Asking.rows`, `AskRowView`): a tick box
each, all ticked (`ids`, kept as the user ticks), *n of m ticked*, the primary button's `{n}` the count and off at none;
Space ticks the focused row, Tab goes through the rows; the box is `.ask-box.wide`. Each row is WsRemove.tsx `rmRow`:
its peek (`peekWs`, 1.5 s at most, all at once) through wsRow.ts `wsRiskRow` (branch → base, the project in its color,
the PR's state and author, the bot that made it, agents at work or tabs, artifacts, workspaces on top, what it would
lose) and its `RmState`, the row's tone from `rmVerdict`. text.ts `bulkRisk` sums them up in the ask's verdict (lost
work first, then what to mind) and names the risky rows (a verdict other than Safe) for *Untick risky ones*. One `wsPeek`
couldn't look in, or not within the 1.5 s (`unseen`), says so and is never Safe (R145).

Delete's *Archive instead* archives the ticked worktrees. Archive's second ask (wsArchive `ifClean`'s `{ dirty }`)
says their uncommitted files are kept for Restore (R2, `archiveKeep`) and names per row what isn't (a submodule's own
changes, ignored files, a host's worktree): `danger` only then. Delete keeps each `wsRm`'s `{ trashed }`: the toast's
Undo is `wsTrashRestore` for each; the ones git couldn't keep (`TRASH_FAILED`) are asked about once, together, and
go with `allowLose` only on that Yes. Laki AI's and a bot's bulk card draws the same rows (U30, docs/dev/ai-and-notes/laki-ai.md).
