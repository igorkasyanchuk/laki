## #5: shared MCP servers (`POST /mcp/<id>/<tab>`)

`daemon/mcpShare.ts`: an MCP server marked `shared` (a command's) runs once; each agent's config names
`http://127.0.0.1:<port>/mcp/<id>/<tab>` instead of its command (`sharedFor` in agentCmd), with `Authorization: Bearer
<key>` (claude's 0600 file's headers, codex's `bearer_token_env_var` from its environment, OpenCode's inline config's
headers: never argv): `id` the server's command, args and env hashed, `key` an HMAC of the tab's id
(`<data>/mcp-share.key`, 0600). Its process gets an agent's environment (Hide secrets' filter when on). Before the GET pages and the
Origin check: any Origin is refused (403), a key that isn't the tab's or a server this tab isn't given is 404, GET is
405 unless it takes `text/event-stream` (A14: then a stream kept open, a comment every 25 s, 64 a server at
most, 503 past that; the server's `tools/list_changed` and `resources/list_changed` go to every agent's stream of it,
by the server's id so a restart of its process keeps them, ended as it stops being shared), DELETE 200. A POST's JSON-RPC message or batch: `initialize` answered from the daemon's own initialize of the
server (once per process), `ping` here, `notifications/initialized` dropped, any other request passed on with an id of
the daemon's and answered `application/json` (`mcp-session-id: laki-<tab>`), an agent's notification dropped (202), but its `notifications/cancelled` (R23): by the tab and the agent's own id (`Child.owners`), sent on to the server with Laki's id and the wait answered -32800 at once; another tab's ids never match. A request's connection gone (`res` closed before its answer) cancels its calls still running the same way. A
`tools/call` alone with `_meta.progressToken`, from an agent that accepts `text/event-stream`: answered as an SSE stream
(`event: message`, one JSON-RPC message per `data:`), the server's `notifications/progress` for it (sent on with a token of
the daemon's, `laki-<n>`, the agent's put back) and its `notifications/message` while it runs (only while it's the one such call running: a log line names
no call, and could be another agent's), then the answer, and the stream ends (`test/mcp-share.test.ts`). The
server's own requests are refused (-32601), its other notifications dropped (`tools/list_changed` logged). `sandbox` (a shared one's, macOS; on for one made shared on a Mac with sandbox-exec and no `sandbox` sent, mcpOk's
`boxNew`; `false` is the opt-out; unset, shared before that default: off, Settings' *Not sandboxed*): its process
under `sandbox-exec` with shared/wrap.ts' `mcpProfile` (no read of `SECRET_HOME`, other agents' settings or a file in
the data folder, no unix socket there), so a wrapped agent can't reach those through it; the profile, its paths
written in, goes in `<data>/run/mcp-<hex>.sb` (0600) and `sandbox-exec -f` reads it, never `-p`/`-D` in argv (which
`ps` shows every process); removed as the process ends, and by `restoreAll`'s sweep of `run/` at the start; switched, the process starts
again at the same URL. S18: on Linux under bubblewrap (`mcpBwrapArgv`: `/` as it is, the data folder a tmpfs, the secrets and agents' settings hidden, the pty host's socket under /dev/null), its arguments NUL-separated in `<data>/run/mcp-<hex>.args` (0600; wrapBox.ts `argsFile`) handed as fd 3 (`--args 3`) and removed once it's started; neither there (no bwrap, no sandbox-exec), it doesn't start (502). Diagnostics' *Shared MCP servers* line
says each running one and whether it's sandboxed. Its stderr: the last 200 lines per server (by `id`), masked as the
diagnostics are (share.ts `redact`) and its own env's values too, kept past its end; a call waiting as it ends gets the
last 5 in its error; `mcpShareLogs { name, project? }` (the user's: AGENT_NO, REMOTE_NO) gives them and whether it runs,
for Settings' *Logs* on a shared row. Its stats (`stats`, by `id`, since the daemon started, past a process's end): the
agents' calls (`ask`'s, never Laki's own initialize), those answered with an error, their total time, the last one's
time; `mcpShareStats { project? }` (the user's) gives each shared server of Settings' or a project's by name, with its
pid and start while it runs: Settings' status line, read every 5 s while shown. Idle (`mcpShareIdle`, its own tick:
LAKI_MCP_IDLE_TICK_MS, a minute; `IDLE_MS`: LAKI_MCP_IDLE_MS, 30 minutes): no call since then and none waiting or
streaming, it's stopped; the next call starts and initializes it again, the agent's session as it was (its initialize
was answered from Laki's). `mcpShareRestart { name, project? }` (the user's): stopped (a call waiting gets the end's
error) and started now; Settings' *Restart*.
C5: a server's `wake` (a notification's method, `mcpOk` checks it; Settings' *Wakes agents on*): as the server sends it
(no id), `woke` logs a line in daemon.log for each agent tab given that server (`mcpOf`, its config now) and sends each
idle one, `LAKI_MCP_WAKE_MS` (a minute) apart at most, one line: *[Laki] The MCP server <name> sent <method>*, its params'
first 400 characters `redact`ed and fenced as untrusted data (queue.ts `send`, `whenIdle`). A running tab gets none; any
other notification of its own stays ignored.
C55: the server's `tools/list`, `prompts/list`, `resources/list` and `resources/templates/list` answers (and its
`instructions`) go to an agent through `mcpClean.ts` `cleanList`: `stripHidden` over every `description` and `title`,
nested ones too, never over a name (the agent calls back with it) nor a schema's `default`, `const`, `enum` or `examples`.
What went, by item, is the stat's `hidden` (`HiddenIn`, since its process started; an item once, however many agents
ask), Settings' line (`hiddenSays`) and one line in daemon.log per new count. A bot's tools' *Test* (`botToolTest`) runs the same, and its turns get them so (`toolGate`, `cleanAnswer`).
- C36: a `notifications/progress` on its way to the agent whose call it is (one with a progressToken) is also on that tab's view while its turn
  runs: `TabView.mcpNow` (`shared/mcpNow.ts` `mcpNowOf`: the tool, how far, one plain line of the server's message), the last word, a push in 250 ms at
  most (`far`), gone with the answer. The Reader's quiet line draws it (`mcpNowText`); nothing said: the line as ever.
