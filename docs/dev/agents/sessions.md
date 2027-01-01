### Sessions

- **Closed tabs** (⇧⌘T): `tabClose` (yours, the app's ⌘W, `laki tab close`) keeps the tab on its workspace's `closed`
  (`ClosedTab`: name, kind, preset, profile, resumeId, model, effort, perm, fast, sandbox, account, cmd, a shell's `cwd`
  from `shellCwd`; newest first, `CLOSED_MAX` 10, in state.json); an exit, a Run ▾ tab's or a workflow's cleanup
  (`closeTab` without `keep`) isn't kept. Archive drops the list. `tabReopen({ ws, index? })` brings one back through
  `addTab` with `resume` (and `account`), taking it off the list; a claude or codex chat whose transcript isn't there
  (`transcriptOf`) starts a new one and says `fresh` (the app's toast); a refusal (a policy, a profile's check) leaves it
  listed. An agent reopens only in its own workspace (`agentNo`), and only what it could start itself (`agentNoCmd`: no
  command of its own, none that never asks; none outside its profile's sandbox), the tab then the agent's (its
  `tab.new` too); a sandboxed one not at all (`boxNo`). ponytail: a
  Browsers page's ⇧⌘T does nothing.

`src/daemon/session.ts`: every PTY is mirrored into an `@xterm/headless` terminal.

- **Attach** sends a snapshot, built with `@xterm/addon-serialize`, plus what serialize leaves out:
  cursor visibility and style, mouse encoding, scroll region. `lines` (E33: a phone's 1,000) caps its scrollback, not the mirror's: the
  Mac's window takes it all (6 MB at 50,000 lines, 0.3 s of the daemon's thread).
- The live stream follows on the same socket, in order.
- Any number of clients can attach. The PTY takes the size of the one that typed or resized last (`resizeFor`,
  `follow`: a phone, then the Mac).
- **A size before the first output** (`begin`): the mirror takes it at once, the PTY as its program first prints (a shell's marks alone, `MARKS`, aren't that: bash says them before it reads the size; or
  `START_WAIT`, 1 s, for one that prints nothing). A shell still starting reads the size and writes it back as its line
  editor sets up (bash's readline: a get, then a set, before its first prompt), so a size set in between was lost: plain
  node-pty, bash resized 5 to 13 ms after its start, lost 5 of 3,000 under load (none at 0 ms). E6: what's typed before
  the first output is held too and sent after the size (`typed`): the terminal's own echo of it is output, and taken for
  the program's start it let a size land in that gap (1 run of 8 of the 50-shell test under load; none of 16 since); one
  begun by `START_WAIT` gets its size once more at its first output (`early`). `test/shells.test.ts` resizes 50 new
  shells at once.
- **Exit**: a signal reports code 128+signal. A shell's exit, or a command's with code 0, closes its tab (`core.ts`
  `onExit`); an AI agent's (`tracked`), any code, leaves it with its screen and *press Enter to start it again* (a
  resume; the tab bar dims it, ✓), unless the daemon ended it: closing, archiving and shutdown drop the session from `sessions`
  first, restarting replaces it.

Kept chats (storage.ts `keepChats`, at `wsArchive`): each claude or codex tab's transcript (share.ts `transcriptOf`) as
`<storage>/chats/<tab id>.jsonl`, a hard link where the volume allows (`linkSync`), else a copy; past 50 MB its newest
part from a line's start; a transcript whose real path isn't inside the agent's folder (its own or the account's,
`realpathSync`) isn't copied, nor into a `chats/` that is a link (`lstat`); `tab.kept` is the chat's id. `chatFile(tab)`: the agent's own file, else that copy (a
plain file, `lstat`: not a link the agent's shell put there), `kept: true`; meters.ts `tailOf` (the Reader, the meters,
shares: a file gone is looked for again at once) and `chatSearch` read through it, and a restored tab's old chat too
(`keptOnly`). `chatRead`'s `kept`: the Reader's *Kept by Laki*. `wsRestore` starts a tab whose chat is only in the copy
as a new session (`resumeId` dropped: resume needs the agent's own file); the Reader shows the copy above its New
session line (`fresh(was)`, `Reader.old`). The copies are in the storage folder: removed with it (`rmStorage`) or in the
trash with it (`trashSaved`); `storageFull` and `storageTidy` leave `chats/` out (Laki's own record); `storageInfo`'s du
counts them. Tested in `test/reader.test.ts`.
