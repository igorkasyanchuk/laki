### Terminal queries

Queries (DA, DSR/CPR, DECRQM, DECRQSS, XTVERSION, OSC color) are answered exactly once.

- The newest attached client is the *responder*.
- Other renderers swallow those queries through xterm.js parser hooks (`Term.tsx`).
- With no client attached, the headless terminal answers.

**A shell's commands** (U43, OSC 133: A a prompt, B the command, C its output, D its end and exit code;
`shared/osc133.ts`): both emulators keep them in a `CmdMarks` (markers: `registerMarker`), the daemon's `Session` all the
while (not an agent's tab; its `lastRun` is C1's last command), and Term.tsx's (`termCmds`, a shell's tab only). A switch of
tabs opens a new terminal, whose snapshot has no OSC 133 in it: `attach`'s answer carries the mirror's as rows from the
cursor (`cmds`, `CmdSent`), set again once the snapshot is drawn. Each has a decoration (`.cmd-bar`) at its prompt;
`stepCmd` (termLines.ts) is ⌘↑ ⌘↓'s rule, which keydown.ts asks before it switches workspaces (held down, it never goes on to
one). The normal screen only: on the alternate one xterm gives no marker.

V55: a finished command's bar (termCmds.ts, its decoration's own element: termLines.ts `barPaint`, never the WebGL
canvas) frames its block as it's picked (⌘↑ ⌘↓) or hovered: components.css `.cmd-bar::after`, a hairline and a soft lift
the block's rows tall (`barRows`) and the screen's width (`--cmd-w`), Frosted's with its top sheen; a failure keeps its red
edge the whole height, a success is quiet. Copy, its exit code and the jumps are as they were. `test/units-more.test.ts`.

**The marks with no setup** (F118, `shellMarks.ts`; `settings.shellMarks`): `spawnTab` starts a local shell tab's zsh with `ZDOTDIR` at `<data>/shell/zsh`, whose only file, `.zshenv`, puts yours back (`LAKI_ZDOTDIR`) and reads your
`.zshenv`; zsh reads the rest itself, so `HISTFILE` and an early `return` are as without it. The hooks go in at the first prompt, after your files, and only when no hook prints `]133;`. bash: `--rcfile` (the login files, then
`PROMPT_COMMAND` and `PS0`; before 4.4 a DEBUG trap, written to `/dev/tty`, never a command's redirected output). fish before 4: `-C`. Tests under the real shells: `test/shell-marks.test.ts`.
