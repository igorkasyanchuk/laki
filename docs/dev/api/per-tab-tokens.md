### Per-tab tokens (S12)

`whoCalls` names a caller by its socket's process (`peerOf`); a process that leaves its tab's tree (setsid, launchctl,
tmux) used to count as you. A token per tab makes an agent's caller a fact the daemon holds.

- **The token.** `spawnTab` makes 32 random bytes per start (`LAKI_TAB_TOKEN` in the tab's environment, beside
  `LAKI_HOOK`), kept on its `Session` (`tabToken`) in memory only: never in state.json, the view or a log. A restart of
  the tab makes a new one; `core.tabOfToken` finds none once the start ended (exited, restarted, closed, a new daemon).
- **Who sends it.** `src/shared/conn.ts` `rpc` (the CLI, `laki mcp`, `laki hook`) sends `Authorization: Bearer
  <LAKI_TAB_TOKEN>` when the variable is set. A 401 with it (a start that ended, another Laki's tab) is sent again with
  daemon.json's token: as before, by its process.
- **What the daemon does.** `/rpc` takes the main token or a live tab token (never from remote access's page; the
  WebSocket takes the main one only). With an **agent** tab's token the caller is that tab for every `FROM` and `CALLER`
  method and for `hook` when its process is in no tab or can't be found (`callerOf`); a process found in another tab is
  that tab's, so a token read out of another tab's environment gains nothing. The daemon and the app delete an
  inherited `LAKI_TAB_TOKEN` as they start. A **shell** tab's token only lets the call in:
  who typed there is still looked up (`peerOf`, `treeAgent`), since an agent's `ps` can read a shell's environment. The
  main token from a process found in a tab stays an agent's, so reading daemon.json gains nothing while it's in the tree.
- **The sandbox.** A sandboxed claude's generated settings deny reads of the data folder (S6, `docs/dev/agents.md`):
  its Bash commands (`sandbox.filesystem.denyRead`, `allowRead` for what it needs) and its Read tool (`Read(//…)` deny rules). Its `laki` calls run outside the sandbox
  with the tab's token. ponytail: codex's sandbox reads everything, and an agent with no sandbox can still read the
  file, drop its environment and leave its tree: then it's you, as before.
- **SSH hosts** have no token (no CLI there reaches the daemon). **Remote access** keeps its own token and origin.
- **Tests.** `test/caller.test.ts` (S12): a process in no tab with the tab's token is that agent; with daemon.json's
  it's you; a wrong token and an ended start's are 401; the CLI with a stale one still works; the sandbox settings.
- **Not built.** The hook's key folded into the token; `from` filled on methods outside `FROM`/`CALLER`; tokens kept
  across a daemon restart (R6's pty host would need them in state.json).
