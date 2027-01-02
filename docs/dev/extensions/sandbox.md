F302 (`widgetBox.ts`, `test/wrap.test.ts`, `test/widget-repo.test.ts`): `boxRun` wraps a command as it starts, in widgets.ts `exec` (fetch, actions, gates, tools),
widgetEvents.ts `startStream` and `widgetTerm`. `boxedOf`: `Store.sandbox`, else `guarded`.

- **Rules**: shared/wrap.ts `extProfile` (Seatbelt: the last match wins) and `extBwrapArgv` (mounts in order), in a 0600 file of `run/`, never in argv (wrapBox.ts `sbFile`, `argsFile`), gone as
  the command ends. Reads as a shared MCP server's (`mcpProfile`), and of the data folder what's its own and the workspace it runs for (`$LAKI_PATH`, its storage folder, its repo); writes denied but for its folder (a one-file one: its
  file), the temp folders, its store (a prefix: the lock and the file renamed over it) and its instances. Its folder is opened again only when it's in the data folder: one that holds that or `~` opens neither.
- **What Laki does for it, outside the sandbox**: its store and instances are named, never followed: no link may be made in their place (`vnode-type SYMLINK`), nor the instances' folder swapped, and kvFile.ts opens
  with `O_NOFOLLOW` and `O_NONBLOCK` (a pipe there would hold the daemon). A *file* source is read by `cat` in its sandbox (`sourceText`). An extension called `<id>.kv` isn't listed, in any case (a Mac's disk) nor as a project's own `kv`: its settings file would be `<id>`'s store.
  bubblewrap can't refuse a link, so its instances' files are read and written by widgetPoints.ts `ownRead` and `ownWrite`, never through one.
- **Its environment** has no secret-looking variable but `needs.env`'s, Hide secrets on or off (`widgetEnv`), nor your ssh-agent (`socks`; launchd's whatever `$SSH_AUTH_SOCK` says). A socket in a folder it can't read is shut by itself: a read's deny doesn't stop a connect (gpg-agent's in `~/.gnupg`, ssh's open connections).
- **Nothing is started for it outside**: no launchd job, app opened or AppleEvent (`job-creation`, `lsopen`, `appleevent-send`), on Linux neither the user's D-Bus nor systemd's socket (`socks`).
  ponytail: Docker's socket is left, as many read `docker ps`; the agents' own wrapper (`wrapProfile`, `mcpProfile`) has none of these denies.
- **Its settings file is read only** (`<data>/widget-data/<id>.json`, `$LAKI_WIDGET_FILE`): it has `on`, `trusted`, `origin` and `sandbox`, so one that could write it would let itself out.
- **gh**: its config and the Keychain are shut, so with `gh` in `needs.bins` it gets `GH_TOKEN` (the project's account, else the environment's own, else ghAccount.ts `ghBox`: the one gh uses) and a config folder of its own beside its
  instances (`gh/`: one in the temp folder is any extension's to write, and gh's `http_unix_socket` there would send it the token); the token is masked in what it says. A gh that says no, or nothing in 5 s, isn't asked again for a minute (`ghBox` holds the daemon), but at your Retry. `boxSaid` tells the turn-on sheet.
- **No `laki` in it**: conn.ts `ensureDaemon` refuses with `$LAKI_WIDGET` set (`NO_EXT`; yours, outside one, waits 10 s for a busy daemon), never a second daemon: on Linux the data folder there is empty, so one would start and answer with nothing.
- **Refused**: no sandbox program, no run (a stream's card has it as its error). A path it was refused (`wrapRefused`) is its failure's hint. `widgetSet`'s `sandbox` is never an agent's; a change stops its stream and terminals, which
  start again as it is now.
- **Linux**: the store of one that isn't per workspace is a file bound alone, and a rename over a bind mount fails. In a container with no bwrap the rig has a pass-through one (test/helpers.ts).
