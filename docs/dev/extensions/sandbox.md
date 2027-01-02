F302 (`widgetBox.ts`, `test/wrap.test.ts`, `test/widget-repo.test.ts`): `boxRun` wraps a command as it starts, in widgets.ts `exec` (fetch, actions, gates, tools),
widgetEvents.ts `startStream` and `widgetTerm`. `boxedOf`: `Store.sandbox`, else `guarded`.

- **Rules**: shared/wrap.ts `extProfile` (Seatbelt: the last match wins) and `extBwrapArgv` (mounts in order), in a 0600 file of `run/`, never in argv (wrapBox.ts `sbFile`, `argsFile`), gone as
  the command ends. Reads as a shared MCP server's (`mcpProfile`); writes denied but for its folder, the temp folders, its store (a prefix: the lock and the file renamed over it) and its instances.
- **Its settings file is read only** (`<data>/widget-data/<id>.json`, `$LAKI_WIDGET_FILE`): it has `on`, `trusted`, `origin` and `sandbox`, so one that could write it would let itself out.
- **gh**: its config and the Keychain are shut, so with `gh` in `needs.bins` it gets `GH_TOKEN` (ghAccount.ts `ghBox`: the project's account, else the one gh uses) and a config folder of its own in the
  temp one; the token is masked in what it says. `boxSaid` tells the turn-on sheet.
- **Refused**: no sandbox program, no run. A path it was refused (`wrapRefused`) is its failure's hint. `widgetSet`'s `sandbox` is never an agent's; a change stops its stream and terminals, which
  start again as it is now.
- **Linux**: the store of one that isn't per workspace is a file bound alone, and a rename over a bind mount fails. In a container with no bwrap the rig has a pass-through one (test/helpers.ts).
