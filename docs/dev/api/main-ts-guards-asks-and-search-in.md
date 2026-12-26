### main.ts' guards, asks and search, in modules of their own

- `wsGuard.ts`: the sockets' and sealed calls' guards; main.ts' upgrade and `/rpc` still make the checks. A sealed call's
  salt once (`saltOf` reserves it while its body streams, `saltKeep` keeps it in `<data>/e2e-salts.json` before the call
  runs: a line appended a call, compacted at the start, every 10 minutes and each 1,000 lines; a failed write refuses the
  call, 503, never runs it unguarded: `docs/dev/remote.md`), an address's failed ones (`sealedFailed`, `FAILS_MAX` a
  minute), a refused WebSocket logged once per address and Origin (`refusedWs`, L15; main.ts' `whoLine` does the same for a call refused as `core.WHO`: its first line per method, then one count line a minute, a client's apart), paired devices' sockets (`devSocks`,
  closed as one is revoked), a passkey device's lock (D6: `lock`, `unlocked`, `idleLock`, `lockOk`), remote access's
  sockets (`farSocks`, closed as it stops).
- `agentAsks.ts`: an agent's asks of the user before its call runs: a profile changed (`presetAsk`), something removed or
  exposed (`rmAsk`, `exposeAsk`, `wsRmAsk`), a workspace you named renamed (`renameAsk`), another app's window looked at
  (`windowAsk`), a command in a new terminal tab (`cmdAsk`: no hidden characters, short enough to show whole). Each is a
  card in Laki's window (widgets.ts `answered`); no window, no answer or a no: refused. A call with no agent caller (yours)
  never asks.
- `omni.ts`: `omniSearch` (⌥⌘F's All): the chats (meters.ts `chatSearch`), Notes, Specs & Brainstorms (their README.md), Artifacts (`omniArt.ts` `artHits`: storage folders' text and Word files, live, archived and kept; the newest 300, 16 MB of text kept 5 minutes)
  and each live worktree's diff against its base (a path, or a line it adds or takes out; `diffHits`), `OMNI_EACH` (20) of
  each at most (`more`: a kind with more), the whole within `OMNI_MS` (200 ms) or the `wait` asked for, up to `OMNI_WAIT`
  (3 s): a kind cut by time comes back `late`, with what it had by then (the window asks those once more, longer). Recording mode:
  nothing of a Private project or workspace. The user's alone (gates.ts). A worktree's new (untracked) files go in as
  added ones (`newAsDiff`: the first 100, each up to 1 MB, a binary's path only; files.ts `newText`, as the sidebar's
  +/- reads them), kept with its diff (`diffKept`).
