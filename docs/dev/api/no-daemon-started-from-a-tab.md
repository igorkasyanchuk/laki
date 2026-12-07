### No daemon started from a tab (S4)

A sandboxed claude runs `laki *` outside its sandbox (core.ts' `excludedCommands`), and the CLI honours `LAKI_HOME`: an
agent could write a state.json in a folder of its own and have the CLI start a second daemon there, unsandboxed. With
`LAKI_TAB` or `LAKI_TAB_TOKEN` in the environment at all (an empty one too: `LAKI_TAB= laki …`), conn.ts' `inTab`:
`ensureDaemon` only finds a running daemon (`NO_START` otherwise), and `laki daemon` and `laki serve` are refused. The
launcher on PATH (`cliText`) pins `LAKI_HOME` to its daemon's anyway; one set by hand is still read, and with no daemon
there the call fails. The rig sets `LAKI_HOME` without `LAKI_TAB`, so its own CLI calls start one as before. Tested in
`test/cli-agents.test.ts` (S4).
