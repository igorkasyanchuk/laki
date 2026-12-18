### ACP agents (Labs, `daemon/acp.ts`)

A command profile with `acp: true` (Settings › Agents & profiles, its *Speaks ACP* switch, shown with Labs on) is an
agent spoken to over the Agent Client Protocol, version 1 (agentclientprotocol.com, `protocolVersion: 1`): newline-
delimited JSON-RPC 2.0 on its stdio. Its tabs' preset is `acp` (`addTab`), `tracked` like any agent's, never on an SSH
host or in the pty host. `spawnTab` runs its command with `-lc` (no interactive shell writing to its stdout) and gives
the Session an `AcpPty` for a pty, so the rest of Laki goes as for any agent:

- what's typed (`send`, the Reader's box, a queue's `deliver`, its start's prompt) is a prompt: Enter sends
  `session/prompt`, one at a time (one typed meanwhile waits for it); its start: `initialize` with no client
  capabilities (`fs` and `terminal` false, said outright: Gemini CLI 0.4 refuses an `initialize` without `fs`), then
  `session/new` in the workspace's folder, no MCP servers (C6: `session/load` of `tab.resumeId` instead on a restart, when
  the agent says `loadSession`: its chat replays as `user_message_chunk`s and message chunks, no hooks meanwhile;
  `resumeId` kept only for such an agent, so `tabSleep` takes it). Then the tab's model and effort (else its profile's):
  `session/set_config_option` on configOptions' `model` and `thought_level`, else the older `session/set_model`; one it
  refuses is said, not fatal; the session id is the pty's only after that, so what's typed meanwhile waits. A pasted
  message's lines are one prompt (bracketed paste). A `-32000` (or words of a sign-in) marks the tab signed out when its login is known
  (Cursor's: `signin.ts` `acpSignedOut`), the prompt kept (`acpWaiting`); else said, none run;
- `session/update`: message chunks to the Reader (`acpChat`, `chatRead`'s shapes: you, agent, tool) and the mirror as
  plain text; a tool call a tool line (`failed` counts on it); a plan the live plan (`r.plan`, whole each time);
- `session/request_permission`: an extension's gate first (`toolGate`: its no picks a reject option), then a numbered
  menu on the mirror (`askOf` reads it) and a `PermissionRequest` hook with the tool named as Laki's rules name it
  (execute is Bash, edit Edit…: `TOOLS`), so a project's auto-answer rule, the cards, Needs you and `answer` (its arrows
  and Enter) pick an option, sent back as `selected`;
- the prompt's answer is the turn's end: a `Stop` hook with its words (`stopReason` refusal: failed), so Done check and
  kept turns run; `cancelled` is `interrupted` (no turn end);
- Esc or ⌃C (Stop) is `session/cancel`, a pending permission answered `cancelled` first; an agent's request Laki doesn't
  offer (`fs/*`, `terminal/*`) gets `-32601`.

`sweepRunning` leaves its turns alone (its prompt's answer ends them). The renderer shows such a tab in the Reader only
(`inReader`; no Terminal | Reader switch). Laki's permission modes and sandbox aren't applied (its settings say so);
tried with the fakes in `test/fakes/acp-agent`, `test/fakes/cursor-agent` and Gemini CLI 0.4.1's `--experimental-acp` handshake.

**Cursor** (C6, `shared/install.ts` `CURSOR`, `isCursor`): a profile, `cursor-agent acp` with `acp: true`; no longer
the ready-made one (a fresh install's list and *Quick add* make the cursor agent now: cursor-agent in its terminal,
agents-and-hooks.md), a profile made before still runs as it did. Its
models (`accounts.ts` `agentModels` with `agent: 'acp'`: `acpAsk` runs its command, `initialize` and a `session/new` in
the home folder, `acp.ts` `acpModels` reads the model select and `thought_level`'s efforts, kept a day, 5 minutes after
none) fill the new-workspace page's model and effort menus (panels.tsx `acpPro`). Laki AI's own ACP backends are asked
the same way (`acpBuiltIn`: `agy acp --disable-telemetry`, `grok agent --no-leader stdio`, `opencode acp`; aiAcp.ts
`ACP_LIST`), for Settings › AI's and a bot's model field (ModelPicker.tsx: Laki's menu of them, a name saved before the list came
swapped for its id, shared/types.ts `modelOf`; a model's efforts its Effort menu, `effortsFor`); `tabSpec` takes a model and effort
for an `acp` tab (its effort unchecked: the agent's own to refuse, said on the tab). Its skills go to `~/.cursor/skills` (skill.ts `AGENTS`; its
MCP server: `~/.cursor/mcp.json`'s `mcpServers`, shown to paste). Not installed: the tab's 127, *Install in a terminal*
(`CURSOR_INSTALL`).

**GitHub Copilot** (`shared/install.ts` `COPILOT`, `isCopilot`): a ready-made profile as Cursor's, `copilot --acp`
with `acp: true`, in a fresh install's list when `copilot` is on PATH and in Settings' *Quick add*. From its
docs (Nov 2026): Copilot CLI's ACP server is `copilot --acp` (stdio by default; public preview,
https://docs.github.com/en/copilot/reference/acp-server); one-shot runs are `-p`, a session resumes with `--resume` /
`--continue`, `--model`, permission flags (`--allow-tool`, `--allow-all-tools`…), hooks only from its own files
(`~/.copilot/hooks/*.json`, a repo's `.github/hooks`: never written by Laki), its version by `copilot version` (agentCli.ts'
`ver`), its update `copilot update`, npm's `@github/copilot` for the newest; skills in `~/.copilot/skills`, its MCP
servers in `~/.copilot/mcp-config.json`'s `mcpServers` (skill.ts). Over ACP it's an ACP tab like any (its turns, asks,
Stop, `session/load` on a restart). ponytail: no sign-in band (its login is in its own TUI: run `copilot` once) and no
model menu until its ACP server says its models. `test/copilot.test.ts` (fake: `test/fakes/copilot`).
