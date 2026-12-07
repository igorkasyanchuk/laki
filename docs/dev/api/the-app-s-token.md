### The app's token (S1)

daemon.json's token says nothing of who calls: an agent that `setsid`s and double-forks out of its tab used to count as
you (`if (!tab) return p`). Now only two kinds of caller in no tab are you.

- **The app.** main.ts' `appToken`: 32 random bytes per daemon start, never on disk. The starter that asks for it
  (`ensureDaemon(env, true)`: the app's main, `scripts/demo.ts`; the test rig) spawns the daemon with a pipe on fd 3 and
  `LAKI_APP_PIPE=3`, and the daemon writes it there once daemon.json is written. An app that finds a daemon running (the
  CLI's, or one an earlier app left) sends `appPair` with daemon.json's token: `core.appPeer` gives it only to a GUI app
  on the daemon's own binary that LaunchServices knows finished launching (`lsappinfo info -long`'s
  `LSApplicationHasSignalledItIsReady`, read by helper.ts' `lsAppExe`; macOS 27's `-only` prints no keys: Electron as node, `open --env ELECTRON_RUN_AS_NODE=1` too, never says so), in no
  tab; Linux: `/proc/<pid>/exe` and no `ELECTRON_RUN_AS_NODE` in its first environment. A daemon on plain node (no
  `process.versions.electron`: from source, the test rig) gives it to none: no app runs on its binary, any node script does. conn.ts keeps it in memory
  (`appToken()`, paired again when the daemon's pid changes) and main's `conn` IPC gives it to the app's pages, whose
  WebSocket sends it. A call or socket with it is yours with no lookup (`whoCalls`' `app`, `apps`); a `from` it says
  still makes it stricter. `LAKI_APP_TOKEN` in the environment is read once and deleted (a test's CLI, the UI smoke's
  app); the daemon deletes it from its own. main quits when started with Chromium's `--remote-debugging-*` switches.
- **A terminal of yours.** With daemon.json's token, `core.tabOfPeer` (`peerInfo`) returns no tab for a process whose
  controlling terminal (`ps -o tty=`; Linux: `/proc/<pid>/stat`'s `tty_nr`, `peer.ts` `procTty`) is none of Laki's
  ptys, or one under the daemon's own process (Laki AI's `laki mcp`, an extension's script); anything else in no tab
  throws `core.WHO`, and `FROM` and `CALLER` methods (and a hook without its key) are refused. A WebSocket of such a
  process gets the masked view. Methods outside `FROM`/`CALLER` (`ping`, `state`) still answer.
- **What stops working.** `laki` from a launchd or cron job, an app's MCP server (`laki mcp` in another app) or
  `ssh -T`: refused what asks who. A process with a terminal of its own that isn't a tab's (`script`, `expect`, a tmux
  server it starts, but your Terminal's too) is asked about once: core.ts `Term` (its tty and its session's leader: pid
  and start time; macOS: the `s` row of `ps -t`, Linux: `/proc/<pid>/stat`, peer.ts `procSession`), `termOk`/`termAllow`
  (in memory: each entry's leader, tty, cmd, chain, `at`, `lastAt`, set by `termSeen` as `termAsk` passes it; gone with
  its leader or after `TERM_IDLE`, 12 hours, with no call), `termStart` (the daemon's own terminal and `LAKI_START_PID`'s,
  which conn.ts sets as it spawns one: allowed from the start, `start: true`, never timed out). `termList` (the entries,
  last call first) and `termRevoke { key }` (not a `start` one: *started Laki stays*) are the app's window's alone, as
  `termAnswer` (`AGENT_NO`, `REMOTE_NO`, `ANSWER_NO`, no client scope): Settings › Security › *Terminals*. main.ts `termAsk` (from `callerOf`, so only `FROM`/`CALLER`
  methods and a keyless hook): no app window, refused at once; else the event `termAsk { req, tty, cmd, chain }` to the
  app's windows only, the call held up to 60 s (`LAKI_TERM_WAIT`), calls from the same terminal sharing the one ask;
  `termAnswer { req, allow }` is the app's token's alone (checked in `call` before anyone is looked up; `AGENT_NO`,
  `REMOTE_NO`, `ANSWER_NO`), then `termDone { req }`. The window's card is the tool ask's (`toolLine`: *Allow this
  terminal* / *Deny*). The CLI (conn.ts `post`, a tty outside a tab) asks `termHeld` over `/rpc` a second in and prints
  *Approve this terminal in Laki's window…*, waiting 70 s then. A WebSocket from a terminal not allowed yet gets nothing
  (no view, no event, its messages held) while `termAsk` waits: Deny or no window closes it 4403. Allowed, then past
  `TERM_IDLE`: the masked view, and in Recording mode an agent's filter (`recorded`, `isHiddenEvent`); `termRevoke`
  closes its sockets at once (`termSocks`). ponytail: you can allow the wrong terminal; a native addon in Electron run as node could pass `appPeer`.
- **Tests.** `test/agent-gates.test.ts` (S1): a detached child with daemon.json's token is refused `tabNew` with `cmd`,
  `settingsSet`, `answer`, `prAct` merge, `wsSet` and `appPair`; the CLI under `script` (a terminal) and the app's
  WebSocket aren't. The rig's `rpc` and `connect` use the app's token, `rig.cli` passes it as `LAKI_APP_TOKEN`.
