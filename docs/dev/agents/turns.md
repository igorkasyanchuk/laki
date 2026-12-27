### Turns

**Goals (A1).** A claude or codex chat's `/goal` comes from its transcript (`share.ts` `goalIn`, in `meterOf`): claude's
`goal_status` attachments (a `sentinel` as it's set, `met: true` with it as it's cleared; `met` or `failed` at each
check), codex's `thread_goal_updated` events (`goal.status`: active, paused, budget_limited, usage_limited, blocked,
complete; `goal: null` cleared), kept as `Meter.goal` and given as the view's `tab.goal` (`Goal`, `GOAL_SAYS`). A turn
end while it's `working` (`goalOf` reads the transcript on at once) is held (core's `goalHold`): the tab stays running,
no `turn` event, phone push, `turnEnds` (Done check, workflows) or next step; `goalTick` (every 2 s, `LAKI_GOAL_MS`)
lets the newest held end go once the goal stops, its words `Goal reached: …` (`r.goalEnd`). An Esc or a failure ends
the hold; your next prompt (`UserPromptSubmit`) drops it and a reached or failed goal (`goalSeen`). The band
(panels.tsx `GoalStrip`) types `/goal pause`, `/goal resume` (codex) and `/goal clear` through `send`. ponytail: read
with the meters (off when both the context meter and costs are off); Grok's goals aren't read.

**Laki's own goals (A1b).** An agent with no `/goal` (agy, opencode, grok, an ACP agent) gets one from Laki
(verify.ts `goalSet`, the tab's menu › *Set goal › Until test passes…*): `tab.goalRun` (`TabGoal`, kept in state.json)
holds its words, the project's script that says it's met (`check`: format, lint or test), `maxTurns` (unset
`GOAL_TURNS`, 12), `maxUsd`, its turns so far and the chat's cost as it was set (`cost0`). It's sent as a prompt
starting `Goal (Laki): ` (`GOAL_MARK`). Each turn end (`turnEnds`, not a limit or a failure: those stop it, `limit` and
`blocked`) runs the script as the Done check runs one (`step`, not counted as the Done check's own: `own` false), once
per end (`goalBusy`): exit 0 is `reached`; else, under `maxTurns`, `maxUsd` (the meter's cost, an agent Laki prices) and
the same output (its sha-256, `outHash`) `SAME_MAX` (3) turns in a row, the goal and the output (fenced, untrusted)
go back through `send` whenIdle; past one, `failed` or `budget` with `why`. The Done check skips a tab whose goal works
(`wants`), and `checkHooks.will` holds the turn's notification: the goal's end is a `check` event (passed, over), with
its bell and phone push. A prompt the agent takes (core's prompt hook, `checkHooks.prompt`) that doesn't start with
the mark pauses it (`paused`, *you sent it a prompt*); `goalSet` `resume` sends it again. `goalOf` (meters.ts) and
`meterView` give it as `tab.goal` (`ownGoal`: `own`, `turns`, `maxTurns`, `spent`), so the band (panels.tsx
`OwnGoal`: turn n of m, its spend, Resume, Clear) and the tab's target mark draw it; core's `goalHold` never holds
for it. ponytail: maxUsd needs an agent whose chat Laki can price (claude's and codex's meters); gemini's spend isn't
read yet.

`daemon/turns.ts` (main.ts imports it; core's `turnStarts`, claude's UserPromptSubmit, and `turnEnds`), core keeping
what the view shows on the tab's runtime:
- each turn's changes (`settings.turnChanges`, on unless false): the worktree as a tree through an index of its own,
  `<data>/turns/<ws>.index` (`treeOf`: first a copy of the worktree's own index, for git's stat cache; `git add -A`,
  `write-tree`, one at a time per workspace; the worktree's own index never touched; Done check's tree too; Ship's, a
  host's worktree included, there; `turnsTidy`,
  hourly: gone workspaces' indexes, closed tabs' turns), as a claude turn starts (the last turn's card and Undo go then) and as any claude or codex turn ends (codex: the
  last end, or Undo's tree, is its start); a tab's
  `changes` (`TurnChanges`: `n`, `add`, `del`, the first `TURN_FILES` files, git's A/M/D, no renames; `risk`: B1's riskiest changed line, `riskOfTurn` → walk.ts `topRiskLine`, masked over its
  whole hunk before it's cut and before it's in the view; a finished card's Peek carries it, none past *Everything*: tray.ts `plainCards`; B25: `line` on its first `TURN_LINES` files, `linesOfTurn` → walk.ts `turnLines`, for the Inbox card's `changesText`). The Reader's
  `TurnCard` (Review: Changes' *This turn*, `Scope` `turn`, the `laki-scope` event, `turnDiff`, read only; Undo:
  `turnUndo`, after `ask`: refused while it runs or once one of its files changed since (`git diff --name-only` in
  chunks of argv: `gEach`), then `git restore --source=<before> --worktree --pathspec-from-file=- --pathspec-file-nul`,
  the paths on its stdin (`restore`; a host's in chunks: thousands of paths never past E2BIG; `turnRewind` the same)
  and its added files removed, `inside`). ponytail: the card is the last turn per tab,
  in memory; this Mac's git workspaces only. R3: a turn's start, once `treeOf` has it, is in `<data>/turns/inflight.json`
  (0600, `{ [tab]: { ws, before, at, asked } }`, out once `turnEnded` begins; closed tabs' by `turnsTidy`): `turnsAdopt`,
  right after `ptyAdopt`, takes back each kept terminal's still running or asking, so a restart or update mid-turn
  still gives its card, kept turn and Undo (the tree object waits in the repo, git's gc grace);
- a snapshot leaves out untracked files over `SKIP_OVER` (R194, files.ts: 50 MB, `LAKI_TURN_FILE_MAX` in tests), or each
  turn would write them into the user's `.git`: `treeSkipped(ws, tree)` names them (memory, the newest 200 trees), a kept
  turn's are its `skipped`, a held one's `riskHeld.skipped`, and one's under way go with its `before` in `inflight.json`. One that grew past the limit or shrank under it between two trees looks gone or new there:
  `besides` takes it out of the turn's files, so Undo and rewind neither remove it nor put an old one back; what they
  answer says it's left (`left`), or not brought back when the turn deleted it, a fork's log that it isn't there. Ship's tree has them: `staleProof` (ship.ts) doesn't call a check stale for those alone, at the size they were; `reviewDiff` lists one that grew past the limit or shrank under it as changed, without its lines. Tracked files are in it at any size; an archive's,
  Ship's and a batch step's trees are whole. ponytail: a Done check isn't stale by a change in such a file;
- every turn kept (F1, `settings.turnsKept`: 50 unset, 0 none, 500 at most; `KEEP_DAYS` 14): `turnEnded` hands each
  turn that changed files to `turnKeep`: `<data>/turns/<ws>.json` (`{ repo, next, turns: TurnKept[] }`: n, tab, name,
  the prompt's first line (`rt.asked`) and started (both read as `turnEnded` begins, before its snapshots: a queued
  prompt starts the next turn meanwhile, and its start once marked sent comments by this turn's diff), ended, the trees, counts, the first `TURN_FILES` files, claude's cost
  from `chatRead`), one change at a time per workspace (`inLine`). The trees stay alive as commits (`commit-tree` on
  the HEAD of then, Laki as author, never signed) under `refs/laki/turns/<ws>/<n>/before` and `/after`: outside
  refs/heads and refs/tags, and every push in the code names its refs (a `git push --mirror` of the user's takes
  them, `git log --all` lists them). A turn past the count or the days loses its
  refs; `turnsTidy` (hourly, and after `wsRm`) drops a gone workspace's list and refs (`turnsGone`; archived ones
  stay). `turnList { ws | tab }`; `turnDiff { n }` (none in memory: the newest kept); `turnRewind { ws, n }`: refused
  while an agent of the workspace works or waits for you (pr.ts `atWork`, R126: its turn isn't over; Undo, Update, Move
  onto, Fold and Continue on a fresh branch ask the same), `treeOf` now, kept as a turn (`rewind: n`, name You), then `git restore
  --source=<before>` and the files added since removed, every tab's card cleared: rewinding that turn undoes it;
  `turnFork { ws, n }`: `wsNew` with the `after` commit as base, the branch put back to its parent (`reset`: the
  files stay, uncommitted; no commit of Laki's in the branch), then the source's base. Rewind and fork are the user's
  (`AGENT_NO`). `TurnStrip.tsx` (with `turnChanges` on): `TurnButton`, the status bar's
  *Turns* for the focused agent tab (keyed by the tab; its count, the last turn's `turnWords` as its tip, a click: App's
  menu, the newest 30 newest first, each a submenu of the three actions); with the status bar off or in full screen,
  `TurnStrip` in App's pane `foot` instead (a dot
  per kept turn, `turnWords` as its tip and its menu's head); both through `useTurns`, the three actions (`turnApi`: `turnNext.n` and the
  `laki-turn` event open Changes on it); Changes' *This turn* has a `<select>` of the workspace's turns (`PanelApi.turns`,
  `turnChanges(n)`). Tests: `test/turn-history.test.ts`. ponytail: files only, nothing git ignores, no hosts; a turn
  that changed nothing isn't kept; a rewind names every path on one command line;
- the next prompt (`settings.nextPrompt`, off unless true; Settings › AI's *Guess my next prompt*): at a claude or codex
  turn's end with an answer (yours: not a workflow's, nothing queued; Laki AI on, with a key for OpenRouter), `aiOnce`
  with your last message (`Runtime.asked`: UserPromptSubmit's, codex's `input-messages`) and the answer's end; a line
  but NONE is the tab's `suggest` while it's idle; the Reader's box shows it as its placeholder, Tab takes it, Esc hides it;
- `tabHandover` (`tab`, `to`: the other of claude and codex; the tab menu's *Continue in Codex / Claude Code*, refused
  from an agent; `fresh`, API 282: to a new session of the same agent, its own profile when that's still on, named
  `<tab>: new session`, its handover "from an earlier session of": the Reader's Cache went cold line): a handover in the storage folder (`handover-<from>-to-<to>-<stamp>.md`: `chatRead`'s your messages and
  its answers since its last `new` line (`sinceNew`: a `/clear`'s earlier chat stays out, the side chat's too), the newest `HANDOVER_MAX`, and `diff`'s files), then `addTab` of the other agent's first profile told to
  read it (a host's: in the prompt). Its pictures and files (`handoverPics`): Claude's base64 image blocks and Codex's
  `data:` URLs and `local_images` from the tab's transcript (`transcriptOf`), and paths the chat names in `<data>/images`,
  `<data>/files`, the storage folder or the temp folder, copied to `handover-<stamp>/` beside it (0700, files 0600;
  S73: the handover, each copy and a recorded browser flow are new files, `wx` through storageIO.ts `createIn`: a name
  taken or a link put there, even one to nothing, goes on to the next; the folder checked inside the storage folder), each
  path in the text rewritten to its copy, listed under *Pictures and files* and named in the prompt; never one inside
  the worktree, a secret's name (`.env`, `*.pem`, `id_*`, `*key*`), over 10 MB, or past the newest 20. ponytail: a host's
  workspace (no storage folder) carries none. Tested in `test/worktrees.test.ts`, `test/ai.test.ts`, `test/reader.test.ts`.

`daemon/secrets.ts`: `laki secret <what>` (MCP's `laki_secret`; `SECRET_WAIT`, the CLI's rpc waits as long):
`secretAsk` (`from`'s tab; none on a host) puts `secret` (`{ id, label }`; with `fields`, #7: 2 to 8 `name[:plain]`, `fieldsOf`, one card for a sign-in, none
kept offered, `secretGive`'s `values` a file each, `{ paths }` back) on the tab (waiting while
its command runs: Needs you, a notification, a phone push), panels.tsx `SecretStrip` at the pane's foot, a password
field; `secretGive` (`id`, `value` or `refuse`; refused from an agent) writes `<data>/ws-secrets/<ws>/<slug>-<hex>`, 0600
(S25, `secretsDirOf`: Laki's own folder, so no agent can swap a folder on the way for a link; wrapBox.ts makes it before
a wrapped tab starts and lets it read it, never write; the file opened `O_EXCL | O_NOFOLLOW`) and the agent gets its path; `secretsTidy` (hourly) removes the plain files past 24 hours (`lstat`: a link's never followed), but one whose whole path a text not sent yet names (S80, `unsentNames`: `state.laters`, a tab's queue and draft, a start put off, a scheduled task's prompt) has its times set to now instead, so its day starts as the message goes, a storage folder's `.laki-secrets` from before 0.98 too (moved out first), `secretsDropWs` all with the workspace. ponytail: in
memory (a restart drops an ask). Tested in `test/cli-agents.test.ts`.
A kept one (`state.secretsKept`: `{ scope, label, at }`, its value by keychain.ts) also has `given` (each give's
`at`, workspace id and its name as shown then, the newest `GIVEN_MAX`, 20) and `count`, set as `secretGive` gives it (or
keeps it with its first give); never a value or a path. The card (`cardOf`, again on each change: `resaved`) carries
`last` (the newest give's `at` and name) and `first` (none of its gives went to this workspace): the window draws
*Last given … to …* and *First time this workspace asks for it*. `masked` drops `last` with `secretsKept`: an agent,
remote access, a trusted client and Telegram see neither. `test/secrets-kept.test.ts`.

A secret pasted into a prompt box (renderer's `secretHint.tsx`, in `PromptInput` (New workspace, the quick bar, Laki
AI's, the Board's) and the Reader's box, the phone's too): `shared/secrets.ts` `secretsIn` (the share mask's `SECRETS`
plus `PAIR`, the generic `password=` pairs with an entropy check; a UUID, a 40-hex hash, a base64 picture never match)
runs in the window as the text changes; a line under the box names the kind, the value `maskSecret`ed (first 4, last
3), *Send as it is* (that exact text, a `Set` in memory) and *Pass as a secret*: `secretKeep` (`value`, `label`, `ws`;
refused from an agent; a phone's) writes it as it was typed (R107, `asTyped`, `secretGive`'s too: one trailing newline off, blank refused) with `secretGive`'s `writeSecret` beside the workspace's others
(no `ws`, a new workspace's prompt: `ws-secrets/_new`, tidied with the rest; a wrapped tab reads the one its first prompt names, `keptNamed`) and `secretLine` replaces the value
with its path. ⏎ with the line showing arms it (`guard`), ⏎ again sends: never blocked. Drafts are kept
`maskSecrets`ed (`useDraft`'s localStorage, `tabDraft`). `fileRead` with `storage` refuses a `.laki-secrets` path:
nobody reads one through Laki. Off: `settings.secretHint === false` (Settings › Agents & profiles; never an agent's).
Tested in `test/cli-agents.test.ts` and `test/units-more.test.ts`.

`daemon/alerts.ts`: `laki alert <text> [--title t] [--choice A]…` (MCP's `laki_alert`; `ALERT_WAIT`, 30 minutes, the
CLI's rpc waits as long): `alertShow` (refused with no app connected, from a workspace Recording mode hides: phone.ts
`hidden`, or past `RATE`, 5 a minute from each tab or from outside one; its words without `HIDDEN`'s characters) broadcasts `alert` (`id`, `title`: yours or the
caller's workspace · tab, a Markdown link's words only, `text`, `choices` up to 6, `tab`, and S10's `origin`: the
daemon's *message from agent · project › workspace › tab* (a terminal's, a script's in no tab, Laki AI's), never the
caller's); App makes it a card on screen (`notify`'s `card.alert`, a button per choice): main's `alert` tone, not an
ask's (ask.ts: its origin the first line, no *Waiting for you*, no choice styled as the main one). Without choices it returns `{ shown }`; with them it waits for `alertAnswer` (`id`, a `choice` of
its own, or none: the card's ×, Close all; refused from an agent), else `timedOut`, then broadcasts `alertDone` (the card
goes: main's `card-gone`). U57: `image` (showWhat.ts `alertImage`: a PNG or JPEG the caller may show, kept as the
`<id>-pic` popup file; main's `cardPic` reads it through `popupFile` and shrinks it, a click on it is `ask-pic` →
useDaemon's `alertPics`, the whole one in the window), `progress` (`alertProgress`: `"60 Uploading"`, clamped to 0–100) and
`note` (a ✎ by each choice, sayWhy.ts' `WhyWords`; `alertAnswer`'s `note`, `NOTE_MAX` characters, none of `HIDDEN`'s,
refused when the alert took none). The CLI prints the pick (its note on the next line), exit 1 when closed or timed out.
Tested in `test/alerts.test.ts`.
`laki notice <text> [--title t] [--choice A]… [--to <ref>]` (MCP's `laki_alert` with `where: 'window'`; A70: `laki_notice` is gone from the list, its calls still work: tools.ts `toolNow` and `toolArgs`) is `alertShow(p, 'notice')`
(`noticeShow`): the same checks and `RATE` (shared), but no app needed and the `notice` event; the daemon keeps it in
`notices` until it's answered or closed (past `NOTICES`, 20, the oldest without a wait go; one that waits stays, its
caller would hear a close you never made), and `noticesTo` sends them to a window as it connects, none from or about a
workspace Recording mode hides then. `to` (`about`: `resolveTarget`, else a workspace without an agent; Recording mode
hiding it refuses it too) rides as `to: { ws, tab?, name }`. Each window keeps its own (Shown.tsx `useNotices`: a
connection that opens starts over, then the daemon's replay): App's `NoticeCard`s at the top of `ShownPops`' corner
stack, × or a choice calls `alertAnswer`, *Open* leaves any page for `to`'s tab or workspace (else the sender's tab) and
closes one without choices; floated windows (a tab's, Laki AI's, the simulator's: main.tsx' `FloatNotices`) show the
same cards without Open; `alertDone` drops it in every window. Kept across a restart in `<data>/alerts.json` (0600,
`keep` a moment after each change, `alertsLoad` as the daemon starts): the notices up (`KEPT_DAYS`, 7, at most), and
each alert or notice that waited (but Laki's own: their caller asks again) as a notice without choices that says Laki
restarted while it waited, `to` its tab; none from or about a workspace Recording mode hides as it's written. A caller
that goes while it waits (main.ts' `call`: its socket's `close`, as `gone`) closes its card.

**A nudge (nudge.ts, `settings.todoNudge`, on unless false).** As a turn ends (core's `turn`, after `goalHold`),
`nudgeHold` looks at the agent's own list (shared/todos.ts `openTodos`): open items, the list its own since your last
prompt (not `stale`), its answer there and not asking you (`asksYou`), no item that says what it waits on (`planWaits`).
Then the end is held as a goal's is (the tab stays running, nothing told), and 0.8 s later (`LAKI_NUDGE_MS`) `send`
types `To-dos (Laki): …` (`NUDGE_MARK`, `nudgeText`: the open items, five named). Once per prompt of yours
(`r.nudged`): its next end is told whatever the list says, and a prompt that doesn't start with the mark (`nudgeTaken`,
the prompt hook) starts over. Claude that says nothing took it in 20 s: the held end is told after all. Not after a
failure, an Esc, with a secret or a form asked, in plan mode, safe mode, a workflow's tab, a goal's, something queued there or
you're typing (`halfTyped`: not sent yet, looked at again as the line goes; a message of yours sent meanwhile, `sentSince`, goes instead), its background work still going (bgHold.ts `bgBusy`) or over a spend cap (`capOver`). The
Reader draws it as a quiet row (`nudgeSaid`, `.rd-nudge`), not as your message. `test/nudge.test.ts`. The list is the
tab's own: `progress`'s steps come from that tab's agent only (S64, rpcGates' agentNo), or its typed list never sends
another agent's words as Laki's.

### Woken later (A36, `daemon/wakeOn.ts`)

`laki wait-on --until checks|merged|review|ws:<id>[,<id>…]|shared:<key>` (RPC `wakeOn`, MCP `laki_wait_on`) sets `Tab.wakeOn` on the agent's own tab:
one at a time, `WAKE_TTL` (a day) at most, in state.json. `wakeTick` (5 s) compares it with what Laki knows, never with events, so
a restart in between misses nothing: `prCame` (pure) on the last PR scan, `wsCame` on the other workspace's tabs (at work, a queue, a Done
check or a held turn: not yet). `head` is the PR's head as it was set when origin's branch was past it: those checks say nothing of the push
waited for; a PR with not one check after ten minutes (`NO_CHECKS`) has none, said. Only the agent sets one (its words come back to
it as Laki's); a hidden workspace (Recording mode) is none. Its PR is scanned once a minute meanwhile, the background refresh off or not. As it comes, or the PR closes or merges
first, one `send` `whenIdle` (so behind a queue, a held turn, a spend cap), names from GitHub fenced; nothing in Safe mode till it's
left. A79: `ws:` takes up to 8 ids (`allCame`: one that asks the user at once, else once every one is done), each held to Recording
mode; `task:<key>` (A115: its bot task's board, `taskIn`, `taskFact`; one that's there already is met at once, a board gone ends the wait), `shared:<key>` compares the fact (mailbox.ts `factOf`) with its hash from when the wait began (`rev`) and sends the new value
fenced, 4,000 characters at most. `wakeOff` (rpcGates.ts: your send, or ⏎ typed in its idle terminal) and the strip's × (WakeStrip.tsx) end it, with the workspace's
`waitingOn` it set. No command of anyone's runs for it.

### A turn's answer, kept (A43, `daemon/reply.ts`)

Each turn's end leaves its answer in `run/<tab>.last` (`lastKeep`: 0600, `redact`ed; gone with the tab): what the hook said, or for
an agent with no hooks and no chat Laki reads (Grok, Antigravity) its turn off the terminal (`screenSaid`, from `sweepRunning`, as its
quiet screen ends it), which `turnEnds` now has as `last` too, so a routine, a workflow, a batch and a bot get an answer of theirs.
`screenReply` (`laki screen --reply`, `laki_screen`'s `reply`) takes its chat first; with none: that file while it's asleep, then the
turn's rows, then the file again (woken, no turn since), then the screen. `lastCut`: its last 20 KB, said on its first line;
`full` and `offset` (bytes) ask for more. A bot's quote (bots.ts `quoteOf`) is an answer's first 200 and last 600 characters.
A full-screen agent's turn rows (session.ts `turnSnap`, the rows it scrolled off; C14, turnKeep.ts `TurnKeep`): its first
`TURN_HEAD` (64 KB) and its newest up to `TURN_MAX` (512 KB), one line between them, *… skipped n KB, full text:
<path>*, once rows dropped out. Past `TURN_MAX` the dropped rows go (share.ts `redact`ed) to
`<storage>/turns/<tab>.txt.part`, and `turnLines` writes the whole turn, masked, to `<storage>/turns/<tab>.txt` (the
session's `$LAKI_STORAGE_FOLDER`; none: the marker only); a new turn starts both anew. A short turn is as it was.
S65: that folder is its agent's to write too (a sandboxed one's), so every write there (`writeNoFollow`, turnKeep.ts;
botBatch.ts' reduce inputs too) checks the folder's real path is under the storage folder's, opens the file `O_NOFOLLOW`
and refuses one with a second name (a hard link); the whole turn is copied from the `.part` a chunk at a time into a
`.tmp` renamed over `<tab>.txt` (a link there is replaced, never written through). Refused: no more this turn, one log
line, and the marker says only how much was skipped. R85: the copy is `TURN_FILE_MAX` (20 MB) at most: past it one
*[cut at 20 MB]* line and nothing more that turn; the dropped rows go 64 KB at a time; a private key's PEM block is masked
whole (`masked`: its BEGIN row from there on, each row after it to its END row as ••••), its state kept across rows. The
`.part` stays as the turn goes on: `turnLines` (`laki screen --reply`) may write the whole more than once mid-turn.

R92: a long turn's file (turnKeep.ts `lines`) is written whole once; after that a call with nothing new writes nothing, and one with more output cuts the old rest off, adds the `.part`'s new bytes and the new rest (`more`: the file opened O_NOFOLLOW as a plain file of one name, never shorter than what it held), else it's written whole again through a .tmp renamed over it.

R93: a tab's long-turn files (`turns/<tab>.txt`, `.part`, `.tmp`) go once the tab is gone for good (turnKeep.ts `turnDrop`): closed and not reopenable, pushed off ⇧⌘T's list (`ClosedTab.tab` names it), or its workspace archived or removed with closed tabs on its list. Each name is unlinked (a link there: the link goes); none when `turns/` is a link out of the storage folder.
