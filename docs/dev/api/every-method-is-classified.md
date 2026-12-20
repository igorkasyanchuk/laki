### Every method is classified (S5)

**A new method must be classified**, in one place: `src/daemon/gates.ts` `GATES` (data only), a row per method of `api`:

| field | values | the gate |
|---|---|---|
| `who` (S5, M5) | `from`, `caller`, `open` | whose call: the daemon fills in `from` (the caller's tab: `agentNo` and the asks read it) or `caller` by the caller's process (`whoCalls`); `open`: anyone's, as it is (reads of the view and a workspace's facts, a connection's own `view`, `resize` and `detach`, `hook`, which `hookWho` checks) |
| `agent` (M5, S5) | `ok`, `own`, `{ no: why }` | an agent's call: as it is (a handler's own checks still hold), decided by a branch of `agentNo`'s or `boxNo`'s (`input`, `tabSet`, `tabClose`, `openIn`, `wsUpdate`, the file edits…), or the user's alone, with why (`notAgent` reads `from`) |
| `remote` (M4, D7) | `answer`, `full`, `no` | remote access: at the answer level too (main.ts' `ANSWER_SAYS` checks what `send`, `answer`, `wsNew`, `tabNew`, `wsSet`, `alertAnswer`, `unanswered` say), at Full only (`remoteNo` still refuses some by what they say), never |
| `read` (D9) | `true` | changes nothing: left out of remote access's activity log and an agent's; answer level only |
| `telegram` (P3) | `answer`, `control` | what the paired chat may do, at that level (main.ts' `TG_SAYS` checks some); none: refused |
| `client` (T1) | `{ scope, ws }` | a trusted client's: `scope` `read` (always) or one of `CLIENT_SCOPES`; `ws` the parameter its handler reads for its workspace (`null`: none); none: never a client's |

E19: `who: 'open'` is chosen on purpose only: test/agent-gates.test.ts' `OPEN_OK` lists each open method with why, and
fails on one it doesn't list (use `from`, or add it there with why); a method that writes what an agent or Laki acts on
next (`WRITES`: progress, todoAdd, todoRm, memoryRm) never says `read: true`. Two of 0.104.0's holes came in as open reads
(S64's `progress`, S68's `reviewAgentNotes`).

The ticks and tidies (`TICKS`: a far-off `now` ran them all) are one row each, made from `TICKS`. The sets each gate reads
are made from it, by the names they had: `FROM`, `CALLER`, `OPEN`, `AGENT_OK`, `AGENT_OWN`, `AGENT_NO`, `REMOTE_OK`,
`REMOTE_NO`, `ANSWER_OK` (main.ts' `ANSWER` with its checks), `ANSWER_NO`, `READS`, `TELEGRAM_OK`, `CLIENT_READ`,
`CLIENT_SCOPE`, `CLIENT_WS`; `FROM` also holds `attach`, a WebSocket's message (no method of `api`). A value outside its
field's lands in none of its gate's sets, and main.ts throws as the daemon loads when a key of `api` is in none of
`FROM`/`CALLER`/`OPEN`, of the agent classes (`classed`), of the remote ones or of `ANSWER`/`ANSWER_NO`; when a listed
name isn't a method; when an `AGENT_NO` or `AGENT_OWN` method isn't `FROM` or `CALLER` (an agent that left its `from`
out would pass as you); when a `READS` one isn't `ANSWER`'s, or an `ANSWER_SAYS` one isn't. So a method is never open by
default. `test/gates-snapshot.test.ts` holds every set, sorted, to `test/fixtures/gates-snapshot.json` (`UPDATE_SNAPSHOT=1`
writes it again on purpose); `test/agent-gates.test.ts`, `test/api-remote.test.ts` and `test/client-gates.test.ts` read
them against `api`'s names. `READ_METHODS` (what an MCP tool marked read may call) stays a list of its own. Placed
when the agent gate came: the ticks and tidies, `accountAdd`, `accountSet`, `accountLogin`, `skillSet`, `tabSleep` (A18: `AGENT_OWN` now, rpcGates' own check: an agent its own helpers only),
`prViewed`, `sideState`, `studioChats`, `aiImage` and the passkey calls are `AGENT_NO` (moved from `OPEN` to `FROM`). `pushSub` (M4) too, and only from a paired device's own unlocked socket. `wsRestore` moved too (FROM, AGENT_OWN): a sandboxed agent's refused (boxNo), another's asked as a removal is (`restoreAsk`: its tabs start again, terminals too) unless it's a worker it started, Recording mode's hidden one none.

S16: what an agent reads of a workspace through the daemon is its own, or a worker's it started (`ws.from`: crossAsk's
rule, so an orchestrator's `laki diff <worker>` still works): `files` (never a project's root), `fileSearch`,
`fileRead` and `dbRead` (its storage folder's too), `artifactList`, `diff`, `commits`, `commitDiff`, `blame`, `turnList`, `turnDiff` (its
`tab` checked as well as its `ws`), `prFile`, `prDiff`, `prFiles` (main.ts' `OWN_READS`, one branch of `agentNo`:
`readsOwn`; Recording mode's hidden workspace is "no workspace" first). Development mode's logs too: `logs` with a
`ws:<id>` key (its own branch of `agentNo`, `ownWs`: an unknown id is findWs' "no workspace", a hidden one's the same
words; `widget:` and other keys as before). `scriptLogs` (every workspace's setup and teardown runs) is the user's
(`AGENT_NO`). The reads that were `OPEN` are `OWN_READS` too: `sourceGuess`, `wsPeek` (its `id`), `wsStat`, `splitPlan`,
`overlapCheck` (an agent's: Recording mode's hidden workspaces left out of what it meets), `prLog` and `fileWeb`; an
agent's `laki rm` of another workspace goes on past the refused `wsPeek` (`wsRmAsk` names what goes in its question).
`test/docs.test.ts` holds it: an `OPEN` handler naming `p.ws`, `p.tab`, or `p.id` with a `findWs` or `core.ws…` call is
moved to `FROM` or named in its `OPEN_NAMES` with why (`unread`, `seen`, `showDone`, `baseBranches`, `prLabels`,
`tabWake`, `resize`, `detach`, `widgetTools`, `wsRestore`). A sandboxed agent's sandbox denies the data
folder where worktrees live; these went round it. They moved from `OPEN` to `FROM` (`AGENT_OK` to `AGENT_OWN`), so the
caller is its process's (`whoCalls`), never a `from` it typed; the app's own token is still never looked up, and a
terminal Laki hasn't seen is asked about once (*Allow this terminal*) as for any other `FROM` call. As the daemon loads,
every `AGENT_OWN` method must be in `FROM` or `CALLER` (else it throws: a read with no `from` would pass as yours).
Recording mode: a private workspace is "no workspace <ref>" to another workspace's agent for all of these, and for
`screen` and `send` too (crossAsk's `hiddenNo`, before any question names it); a trusted client can call none of the
file reads (`CLIENT_READ`), and `clientHidden` covers its `screen` and `diff`. Tested in `test/agent-read.test.ts`
(an agent's token with no `from`) and `test/recording.test.ts`.

S5 classified what had been missed: `aiKey`, `cliInstall`, `cliRemove`, `remoteStop`, `webhookTest`, `resourceStop`,
`flowTest`, and the notes and To-dos (`noteList`, `noteGet`, `noteFile`, `noteNew`, `noteSave`, `noteUpload`,
`todoListGet`, `todoListSave`) are `AGENT_NO`; `prAttach`, `prDetach`, `prLabel` and `portKill` only in the agent's own
workspace; `quickNew`'s Terminals workspace is a terminal for `boxNo`; `planRm`, `noteRm` and `widgetRm` from an agent
ask in the app (`rmAsk`), as `wsRm` does (`aiChatRm` stays `AGENT_NO`); `aiState` already gave an agent its own chat.
`webhookTest` also refuses an https address on your network (`PRIVATE_HOST`, as `/img`'s `webOk`), not this Mac's own
relay (`webhookUrl`'s http exception).

What any agent could stop or change for any workspace (all `OPEN` until then, so no `from` reached `agentNo`), each
handler read first: none checked the caller. Now in `FROM`: `shareStop` (its `tab`), `tunnelStop` and `widgetGrantRm`
(their `ws`) only for the agent's own workspace or a worker it started (`ownWs`: `hiddenNo` first, so a Recording mode
workspace is "no workspace"; `AGENT_OK` to `AGENT_OWN`); `flowStop` and `flowForget` pass for its own workspace's run
(`ws`, else the picked one) and ask in the app for any other, a queued one with none yet too (`runAsk`, `rmAsk`'s
card; a hidden workspace's run is "no workflow run"); `widgetLogClear` (no workspace: an extension's) and `planSave`
(the spec editor's save, which drops `planEdit`'s undo; an agent writes with `planWrite`, `planEdit`) always ask
(`rmAsk`). The window, the CLI and remote access as before. Tested in `test/agent-gates.test.ts`.
