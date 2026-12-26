### Terminals that outlive the daemon (R6, `settings.ptyHost`; on for a new install, R9)

node-pty's children belong to the daemon (session.ts), so a crash or a restart ends every turn. With
*Terminals outlive the daemon* on (Settings › General › Power), new tabs' terminals live in a pty host.

- **The pty host** (`src/ptyhost/main.ts`, its own build entry `out/main/ptyhost.js`): one small process that owns the
  ptys and the last 2 MB each printed. No state.json, no git, no hooks; it reads no file. The daemon starts it detached
  when missing (`daemon/ptyHost.ts` `ptyUp`: as the setting is turned on, and as a daemon starts with it on: then from
  `daemon/ptyEarly.ts`, main.ts' second import, as the daemon's other modules load, so its ~100 ms run beside theirs and
  `ptyAdopt` dials it; only the daemon's own entry, with state.json's setting on or no state.json, no socket there and no
  other daemon's lock; dialed every 10 ms for its first 200 ms, then every 100, 5 s in all); its log is
  `<data>/ptyhost.log`. It ends with `quit` (a stop), with no live terminal and no daemon for 10 minutes
  (`LAKI_PTY_IDLE_MS`), with no daemon at all for 3 days whatever still runs (`LAKI_PTY_ORPHAN_MS`), or in tests once
  `LAKI_TEST_PARENT` is gone.
  A daemon that stops reading (a hung one) is dropped once 16 MB wait to go out to it (`send`'s `SEND_MAX`, at least
  3 rings: an attach's reply; `LAKI_PTY_SEND_MAX`: tests'): its terminals go on, the next connection attaches from the
  ring (`test/ptyhost.test.ts`).
- **Protocol** (`src/ptyhost/proto.ts`): a unix socket `<data>/pty.sock` (0600; in the temp folder by the data folder's
  hash when that path is too long for a socket), frames of a 4-byte length and JSON. Ops: `hello`, `list`, `spawn`,
  `attach { id, from }`, `write`, `resize`, `kill { id, signal }`, `forget` (one still running: SIGHUP, R26: SIGKILL 5 s later if it's still there), `quit`; events: `spawned`, `data` (`at`: its
  offset in that pty's output), `exit`, `quitting { why }` (R175: a SIGTERM, not the daemon's own `quit`; its `hello` says `tells`), and the replies by `re`. Anything else is nothing. A connection's first frame
  must be `hello { token }`, the host's secret (`ptySecret`: `<data>/pty.secret`, 32 random bytes as hex, 0600, written
  atomically as it starts listening, removed as it quits; always in the data folder), compared with `timingSafeEqual`;
  anything else, a wrong token or 64 KB or 5 s without it, closes it before any op runs, and one not in yet holds no
  place. One daemon at a time: while one is connected every other connection is closed at once. A daemon turned away (its `hello` answered with no version) tries again for 3 s (`up`'s tries): the one before it, on its way out (`laki stop --keep`, an update, a crash), lets go a moment after its `daemon.json` goes, and the data folder's lock never has two live.
- **The daemon's side.** `Session` takes a `Pty` (node-pty's, or `HostPty`): `spawnTab` gives it a `HostPty` when the
  setting is on and the host is up; a `HostPty`'s pid is -1 until the host says, and the host signals the job (`group`).
  A host that goes ends its terminals (their tabs come back by themselves: R175, below), and is started again for the next ones: one that doesn't
  start (or turns this daemon away) is tried again after 1, 5 and 15 s, then every minute while the setting is on
  (`retry`; `LAKI_PTY_RETRY_MS`), and at once as a new terminal starts (`ptyWake`; that one runs in the daemon). Once one is up no wait is left (a turned-away
  first try begins one), and the early host is waited for once (`up`): after it died, one is started here.
- **A lost connection** (`regain`: a bad frame or a refused one closes it while the host runs on): with terminals open,
  they're kept, nothing told exited, while it's dialed again at 0.1, 0.4, 1.2 and 2.2 s, then every 2 s (`GRACE`, 15 s:
  a Mac waking from sleep; `LAKI_PTY_GRACE_MS`), and on past it while the host's process lives (`alive`; `LONG`, 5
  minutes, at most) (`up`'s `start` false: a host is never started for it). Back on the same host (its pid), each `HostPty` attaches again from its
  `offset` (where its output got to here: the `attach` reply's and every `data` frame's `at`; `again`), what it printed
  meanwhile drawn in order, then what was typed meanwhile (held, 64 KB a terminal, past that dropped and said once in
  daemon.log), the last resize and a kill (a tab closed meanwhile); one the host no longer has ends. Then `orphans`
  forgets what the host runs that this daemon doesn't hold, but one a live tab still holds (`ptyHooks`' `keep`, core's
  `ptyHeld`: told gone for a lost connection, `ptyLost`, its pty.json entry kept): core takes it back (`regained`,
  `adoptPty`, as a restart's). No host there (refused, its socket gone, its process gone), another pid, or none in time:
  as before (`gone`). No answer is never "gone" (R41, R42): `ask` throws `Lost` when the connection closes or 5 s pass
  (`LAKI_PTY_ASK_MS`), and only the host's own `gone` ends a terminal. A `HostPty` that `waiting` is attached again by
  `takeBack`, one at a time, from the same offset, after 0.5, 1, 2, 5 and then every 15 s, its screen saying so after the
  third (`slow`); a connection dropped again leaves them to the next `regain`. What's told gone for a lost connection is
  never sent `forget`. While it's down, new tabs' terminals run in the daemon (`ptyTakes`). A test's
  daemon drops it on SIGUSR2 (main.ts, `inRig` only; test/ptyhost.test.ts).
- **The host dies** (R175, `daemon/ptyDied.ts`): a SIGTERM taken (R176: the second; it says `quitting`, then waits up to 2 s, `LEAVE`, for the
  daemon to let go: `shellCwds` reads the shells' folders while they run) or a connection closed with its process gone
  (`regain`; the folders are then the last minute's). `gone(dead)` calls the `died` hook before any tab is told: the
  shells' screens saved, then each `HostPty.died` is `back` or `stays`, which core's `onExit` reads: no `closeTab`, no
  `stuck`. `back`: agents, shells and a Run tab that ran are `queued` and asleep but held (`restoreHold`: a look starts
  none) until what still runs of the old terminals has ended (SIGHUP, SIGKILL 2 s later: two agents never write one
  chat) and a new host is up (none: in the daemon), then go in turn as after a restart (`restoreLost`, `restoreNow`),
  their queues and follows as they were. A setup, Ship, Deploy or other script's tab stays ended. A second death within
  60 s is `stays`: nothing starts, the screens stay, Enter brings one back the same way. One notice says how many came
  back, its Details why and which. A host from before R175 says nothing: a terminal that ends of a SIGHUP that isn't the
  daemon's is told half a second later, in case its host goes too. An asked `quit` (a stop, the setting off) is as before.
- **A daemon that starts** (`core.ptyAdopt`, before `restoreAll`): lists the host's terminals; each live one whose tab
  is still here gets its `Session` back (`spawnTab`'s `adopt`: nothing started), the mirror drawn from the host's buffer
  (`Session.replay`: muted, so old queries get no answer and old hooks and OSC 7501 reports aren't heard twice). The
  rest are ended. One the host doesn't answer for yet gets its `Session` empty, its buffer drawn as it comes (`onLate`;
  a window that looks at it gets a snapshot then), so its agent isn't started twice. `restoreAll` leaves adopted tabs alone; the others start again as before (resume). With the setting off,
  a host left from when it was on is quit (`ptyGone`): nothing runs unseen.
- **Keys.** `LAKI_HOOK` and `LAKI_TAB_TOKEN` are per start and live in the program's environment, which survives:
  `<data>/pty.json` (0600) keeps them by tab with the host's id, so hooks and `laki` calls stay the tab's own, and a
  turn under way (`status` running or waiting, `turnAt`: `ptyTurns` in changed()'s flush, written only as it changes),
  so an adopted agent mid-turn reads so (its queue waits for its Stop, workflows don't send) instead of idle. A shell an agent typed into (`typedBy`) has
  `agent` there (S89): under the next daemon its laki calls are still the agent's, till you type in it or it starts anew; an entry
  without `v` (0.112 and older) of a shell beside an agent is taken so too.
- **Stops.** A crash, a kill, `shutdown { keep: true }` (`laki stop --keep`, the app's restart of an older daemon after an
  update) and any plain SIGTERM (R176: a stray one, a logout) leave the host's terminals running. A signal can't say
  which stop it is, so the ones that end them say it apart: `shutdown` without `keep` (`laki stop`, *Quit Laki
  Completely*), SIGINT, and a SIGTERM after `<data>/stop-all` with the daemon's pid (`stopAllMark`, read once by `allAsked`:
  `stopDaemon` with `keep` false, `laki serve`'s under a service manager, the tests' rig). `stopDaemon` still writes
  `stop-keep` for a daemon of 0.112 or older, which ends them without it.
  The host itself doesn't take one SIGTERM while terminals are at work: `ptyhost.log` has how many, and which `kill`,
  `pkill`, `killall` or `launchctl` ran then with its parent (pid and name, never arguments); a second within 10 s ends it
  (R175's way). The log is rotated as a daemon starts a host (`rotateLog`).
- **Versions.** `PTY_PROTO` changes only when an older host can't serve a newer daemon (ops are added, never changed).
  A host of another version is quit and started again only when it holds no live terminal; until then it keeps the
  terminals it has, and new ones run in the daemon (R9: `ptyTakes`, the host's own protocol only). One started anew
  that still speaks another (once: `up(false)`, no loop) is kept the same way.
- **R9: the default and its fallback.** `load()` sets `ptyHost: true` and `ptyHostAsked` for a new install (no
  state.json or backup: test worlds too); one from before keeps what it had and, with the key unset, is asked once
  (`askPty`, main.ts: a notice, *Keep terminals alive when Laki restarts?*, *Turn on* or *Not now*; either sets
  `ptyHostAsked`, a timeout neither; a test's daemon only with `LAKI_TEST_ASK_PTY=1`). `ptyHostAsked` is the user's
  (gates.ts `AGENT_SETTINGS_NO`, `REMOTE_KEYS`). A host that can't start (its log can't be opened, no socket in
  5 s, turned away) or speaks another protocol: `ptyWhy()` says why, the view's `ptyHostOff` (only with the setting
  on), one line under the switch in Settings, and `## Pty host` in the diagnostics (on/off, running, pid, protocol,
  terminals kept; `ptyState`). New tabs then run in the daemon as before.
- **Security.** The socket, pty.secret and pty.json are the user's alone, and a sandboxed claude can't read them (its
  settings' deny rules, with daemon.json). A wrapped agent can't read the data folder nor connect to a unix socket in
  it or to the pty host's in the temp folder, whatever its net (wrap.ts' last rules). PTY_PROTO 2 added the secret: a
  daemon meets a host of 1 as any older one (above); a daemon of 1 is turned away by a host of 2.
- **Tests.** `test/ptyhost.test.ts`: the protocol (no hello, a wrong secret: closed, nothing answered); a host that ends when idle; one of another version started again
  only when idle; a daemon killed mid-command and started again (the shell's output whole, an agent's hooks still
  heard, the tab's token still good), `laki stop --keep`, a plain stop; one killed mid-turn: still running after, what
  you send held till its Stop. `test/ptyhost-died.test.ts`: the host ended by SIGTERM and SIGKILL, one from before
  R175 (`LAKI_PTY_MUTE`), twice in a minute, with a Run and a script tab.
- **Not built.** Resizes in the
  buffer (a replay is drawn at the size the pty has now); a terminal that ended while no daemon ran keeps only its
  tab (restored as before, its last output gone); SSH hosts' tabs go through the host like any other, untested.
  Default off until it has run a while.
