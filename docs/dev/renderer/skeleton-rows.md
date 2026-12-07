## Skeleton rows

A list or table that loads (Usage, Workflows' list and history and a run, Specs, a project's settings, To-dos, Ship's
files, the side panel's Changes, a commit's files and PR comments, the Review's comments and conversation, Settings'
skills, agent calls, trusted clients, devices and the push log, an extension's files) shows ui.tsx `Ghosts` with
`loading={n}`: n rows of the empty page's ghost (`.ghosts.skel`), two bars each in `--fg` at 16%, `.ai-shimmer` on each
row, in place of the *Loading…* or *Reading…* line it had. Its frame is `role="status"` and `aria-busy`, with a `.num-sr`
*Loading* for the screen reader, its rows `aria-hidden`. Under Reduce motion (`.ai-shimmer`'s override) and Motion: None
(the global animation rule) the bars stand still. Not a skeleton: a single text that loads (a note, a spec, a file's
preview, an output's text, a button's busy word, a lazy page's Suspense), which keeps its word.
