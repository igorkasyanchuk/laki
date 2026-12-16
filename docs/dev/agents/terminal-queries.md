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
