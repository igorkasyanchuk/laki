### SSH hosts

A project with `host` (`projectAdd` `host:path`, `REMOTE` in `shared/types.ts`: a `~/.ssh/config` name or
`user@host`; `hostProjectAdd`) is a folder on that machine; its workspaces copy `host`. `hosts.ts`' SSH hosts section:

- One connection per host (`hostUp`, `connect`): a ControlMaster the daemon spawns (`-M -N`, socket at
  `<data>/ssh/<hash>`, `BatchMode`: keys or agent, no prompts; a failure stands 10 s), then `$HOME` and the login
  shell's PATH there, then `hostFiles` (heredocs over `sh -s`) puts `~/.laki-host/<mac>/` (`mac()`: the hostname when
  first asked, kept in `<data>/ssh/mac`, since macOS's changes with the network): the `hook` script
  and the agents' hook files (`hookFiles`, as here, their command `<dir>/hook <state>`). Its `exit` drops it: the next
  use connects again. `stopHosts` at shutdown.
- `exec(at, cmd, args)` / `git(at, …)`: here, or `ssh host 'export PATH=…; cd <path> && exec <cmd>'` through the
  master. Every git and gh call takes an `At` (a project or workspace). `sshIn` sends a script or a file on stdin
  (never on a command line: `ps` there shows those). Both go 8 at a time per host (`slot`): sshd takes 10 sessions
  per connection (MaxSessions).
- A tab (`spawnTab` → `hostTab`): its PTY here runs a `/bin/sh` that waits for `<run>/<key>.go` (or prints
  `<key>.err`), then `ssh -tt … 'exec sh ~/.laki-host/<mac>/run/<key>.sh'` on a connection of its own (`TAB_SSH`:
  not the master's sessions; `spaced`: 300 ms apart per host, sshd's MaxStartups drops handshakes past 10). Meanwhile the daemon puts that script
  there: `rm -f "$0"`, `LAKI_TTY=$(tty)`, the folder, `lakiEnv` exported (with `LAKI_HOOK`, a key per start), then
  `exec "$SHELL" -lic <cmd>`. A shell that loses its connection (255) stays; Enter starts it again, like an agent.
- Hooks: the host's `hook` prints `OSC 7717 ; <key> ; <state> ; <base64 JSON> BEL` to `$LAKI_TTY`; the Session's
  headless terminal (`onHook`) hands it to `hook()` when the key is this start's (`running` sends `{}`: PreToolUse's
  payload holds whole files). Nothing listens on the host, and nothing there reaches the daemon.
- `forward`: each live workspace's `$PORT` (`ssh -O forward -L port:localhost:port`) when the host connects and in
  `wsNew`/`wsRestore`; cancelled in `teardown`.
- F42, `hostPortsScan` (main.ts' `hostPorts` tick, 15 s, `LAKI_HOST_PORTS_MS`): an agent tab's script there writes its
  pid (`<dir>/pids/<tab>`: `exec` keeps it for the agent; `hostTabGone` removes it); one ssh per host with a live agent
  tab reads those, `ps -axo pid=,ppid=` and `ss -Hltnp` (else `lsof -Fpn`), and `shared/hostListens.ts` keeps a listener
  only under a live tab's pid (an ended tab's pid may be a stranger's). `WorkspaceView.hostPorts` (not `$PORT`) shows in
  the status bar beside this Mac's (Chrome.tsx `ports`); a click is `hostPortOpen` (user only): `sshForward -L` for that
  port, then the window opens it. Nothing is forwarded that nobody clicked.
- `mcpRelay` (#8, `mcpRelay.ts`): a host tab's sign-in link clicked (Term.tsx' `openLink`, before it opens: a link whose
  `redirect_uri` is `http://localhost:<port>`) listens on this Mac's 127.0.0.1:<port> for that path and the link's
  `state`, one callback or 5 minutes; the callback goes to the host's localhost:<port> through a short `-L` from a free
  port here (`sshForward`), and the page says *Signed in on <host>* or why not; a tab closed meanwhile: *Sign-in
  cancelled*. No token (a browser's redirect has none): the state, the path, 127.0.0.1 and the 5 minutes gate it.
  `mcpSignIn`'s codex login runs in the agent's own workspace on a host (its codex home there, not an account's here).
- `.laki.json` there: `hostCfg` (null: none), the project's folder's, read by `readHostCfg`/`readHostCfgs` (project add, `wsNew`, `wsRestore`,
  a tab's start when not read yet, each PR scan: `hostSync`, which also follows the branch); `projectConfig` reads the
  cache. `wsArchive` needs the host up (teardown there would fail quietly); `diff` gets new files' diffs in one call.
- `toHost` copies the images a prompt or `send` names (`<data>/images/[<ws>/]…`) to the host and rewrites their paths, and
  attached files by their folder (`<data>/files/[<ws>/]<id>/`: the one file in it to the same name there, only the folder
  rewritten, so a quoted name with spaces stays whole) (`textFor`, `typeInto` takes a promise). `files`, `fileRead` (`hostFileRead`: base64), `fileNew`, `diff`, stats run
  there; `openIn` opens `vscode|cursor|windsurf://vscode-remote/ssh-remote+<host><path>`, other apps refuse.
- Not there (ponytail): `copyIncludes`, port scans (`scanPorts` sees none), new files' lines in `stat`, a local
  workspace's branch sync, the agent skill. Tested with `test/fakes/ssh` (every host is this machine; `nohost`
  refuses) in `test/ssh.test.ts`.
- `-F <data>/ssh/config` (`codespace.ts` `sshF`: once the file is there, on `sshOpts`, the master's spawn and a tab's
  ssh line): `<data>/ssh/codespaces/*` first (ssh takes an option's first value: a `Host *` of yours never wins over a
  codespace's own; they name only `laki-cs-*`), then `Include ~/.ssh/config`, `/etc/ssh/ssh_config` (-F reads neither),
  so plain hosts read as before.
- Cloud workspaces (`settings.cloud`, on unless false; `hosts.ts`' cloud section, `daemon/codespace.ts`: gh on this Mac): a
  workspace of a local GitHub project (`origin`, `ghRepo`) with a host of its own, `codespace` its codespace's name ('' while
  made), `csState` (gh's word; `Creating`, `Failed` with `csError`). `wsNew` `codespace` (a machine type, '': the repo's
  first; `cloudCheck`: the setting (`false`: off), not an agent's (`from`: GitHub bills it), not a host's or a folder's, not Local, a
  PR or a race) asks `machines` (`gh api repos/<o/r>/codespaces/machines`: the scope, the repo and the type, at once;
  each one's `cpus`, `memory`, `storage` and `perHour` at `CORE_HOUR`, GitHub's price read by hand; `csMachines`, the
  new-workspace page's *In a codespace* picker, asked as the page opens with it picked: `SCOPE` shown with a Copy of
  its fix; offered only for a project the view marks `github`, core.ts' `onGitHub` reading `.git/config`'s origin;
  doctor's `ghCodespace`, the token's scopes by `gh auth status`: Get started's optional line), then answers with the workspace (`cloudNew`: host
  `laki-cs-<id>`, path `<CS_ROOT>/<repo>`, `/workspaces` unless `LAKI_CS_ROOT`, tests'; branch `laki/<id>` off the base),
  while `csMake` (`making`) runs `gh codespace create -R -b -m --default-permissions`, waits for Available (`until`),
  writes its Host entry (`gh codespace ssh --config`, its `Host` line renamed: `sshEntry`) and makes the branch there (a
  one-off ssh, with the folders of what `.worktreeinclude` names: `includes`, each a file up to 1 MB in the repo, copied
  by `gh codespace cp -e` before it's Available, so before setup; each one in its Logs), then connects. `connect` waits for it (`csUp`: made or its `csError`; a stopped one started:
  `gh api -X POST user/codespaces/<name>/start`, then `until`), so its tabs wait in `hostTab` and print why it failed.
  `away` (made, stopped or not connected: `live`) keeps scans off it (PRs, `stat`, `wsPeek`): none wakes it.
  `csRefresh` (`gh codespace list`, with each `scanPRs` and as its master exits) keeps `csState` current. Archive:
  `gh codespace stop` (no `ifClean`: its files stay; no teardown script) and `csGoneAt`, when GitHub deletes it
  (`keepMs`: `gh api user/codespaces/<name>`'s `retention_period_minutes` from now, else `KEEP_MS`, 30 days). While
  archived, `hostUp` refuses its host (a turn's last snapshot, files.ts `treeOf`, would start it again, billed); Restore:
  `hostUp(host, true)` (starts it). archive.ts' hourly `archivedTidy` sets `csSoon` a week before `csGoneAt` (one
  archived before it: `archivedAt` + 30 days): Needs you's row (Needs.tsx `GoneRow`): *Start and stop* (`csKeep { ws }`:
  `start`, `stop`, `csGoneAt` read again; the user's: `AGENT_NO`) or *Delete now* (`wsRm`, after a confirm); Restore
  clears both. Delete:
  `gh codespace delete --force` first (a failure keeps the workspace), `dropWs`' `csGone` for the rest
  (`archivedTidy`, a project removed); `load` marks one left `Creating` `Failed`. `SCOPE`: gh without the codespace
  scope says `gh auth refresh -s codespace`. Tested with `test/fakes/gh`'s `codespace` (its create clones the
  project into `$LAKI_CS_ROOT/<repo>`, a state file each) and `fakes/ssh` in `test/ssh.test.ts`.

#2 Keep tabs running (`project.keepRunning`, its settings › Connection; `hosts.ts` `keepOn`): `hostTab`'s command runs
in `tmux -L laki new-session -A -s laki-<tab>` there (status off, allow-passthrough on: the host hook wraps its OSC in
tmux's DCS passthrough when `$TMUX` is set), else `dtach -A`, else as before. Here, ssh's exit 255 (its own failure)
prints *Reconnecting…* and attaches again every 3 s; any other exit ends the tab as before. Closing the tab kills its
session there (`hostTabGone`). Hooks need tmux 3.3+ (allow-passthrough). test/host-keep.test.ts drops the fake ssh with
USR1.
