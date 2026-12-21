# Workflows: how they work

Split by topic, word for word: read the file for the part you change, and keep it up to date with the change.

- [Workflows (1 of 2)](workflows/workflows-on-unless-settings-workflows-is-false.md): On unless `settings.workflows` is false (`shared/types.ts` `flowsOn`, Settings › General › *Pages*;
- [Workflows: parallel, for-each and call blocks](workflows/workflows-parallel-for-each-call.md): blocks with blocks in them, and a workflow run by another;
- [Workflows (2 of 2)](workflows/workflows-broadcast-flow.md): `broadcast` `flow` (waiting, end with `notify` or a failure, show):

W3: the canvas's zoom (Workflows.tsx `Canvas`' `z`, 0.5 to 1.5, `laki.wfZoom`): CSS `zoom` on `.wf-canvas`, so a
pointer's canvas place is its client offset over `z` (a drag, the box, a dropped block); ⌘ or Ctrl and the wheel (a
native listener, not passive) scales it by `exp(-deltaY / 300)`; the capsule (`.wf-zoom` in `.wf-zoomed`, over the
scroller) steps by 10%, its % goes back to 100%, *Fit* fits every block. The box (marquee) pick was there already.

W34: `RISKY_PICK` (safeFlowButtons, the one gate for a phone's, Telegram's and Slack's buttons) knows the Ukrainian stems of ship, merge, delete, push, send, deploy, publish, release, archive and approve too (written as `\u` escapes in the source): such a choice in Ukrainian gets no buttons either.
