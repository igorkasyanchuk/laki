# Agents, sessions and projects: how they work

Split by topic, word for word: read the file for the part you change, and keep it up to date with the change.

- [Adding an agent: start here](agents/adding-an-agent-start-here.md): `src/shared/agentCaps.ts` `AGENT_CAPS` is the map:
- [Profiles and accounts](agents/profiles-and-accounts.md): Settings › *Agents & profiles* (the code's word stays *preset*):
- [What it sees (F6)](agents/what-it-sees.md): `sees.ts` `agentContext({ agent, project })`, read only, for claude and codex (refused for an agent's caller, over remote access, and for a …
- [Layouts](agents/layouts.md): A workspace's tabs, each a split tree of sessions (`shared/layout.ts`), are the daemon's:
- [Agent variables](agents/agent-variables.md): Isolation (F7, step 1):
- [Turns](agents/turns.md): **Goals (A1).** A claude or codex chat's `/goal` comes from its transcript (`share.ts` `goalIn`, in `meterOf`):
- [Messages between agents](agents/messages-between-agents.md): a send from an agent's tab, signed and fenced (S63)
- [Asks](agents/asks.md): A waiting tab's view has `ask` (`shared/ask.ts` `askOf`, over the bottom 16 lines of its screen); an agent's delete of a workspace (`wsRmAsk`, R145)
- [Sessions](agents/sessions.md): **Closed tabs** (⇧⌘T):
- [Sleep](agents/sleep.md): `resources.ts` `sleepTick`:
- [Terminal queries](agents/terminal-queries.md): Queries (DA, DSR/CPR, DECRQM, DECRQSS, XTVERSION, OSC color) are answered exactly once.
- [Agents and hooks](agents/agents-and-hooks.md): Commands run as `$SHELL -lic '<cmd>'`.
- [Projects](agents/projects.md): A project is a git repository (its top level) or any other folder (`git:
- [Stacked workspaces (`daemon/stack.ts`)](agents/stacked-workspaces.md): `wsNew`'s `on` (`laki new --on <ws>`, the new-workspace page's base menu *On top of …*, `ws.stack` cap):
- [Presets](agents/presets.md): `settings.presets` (default:
- [Interrupts](agents/interrupts.md): Esc or ⌃C ends a Claude/Codex turn without any hook.
- [Resume](agents/resume.md): Settings › Terminal › *Shell* (`settings.termShell`, core.ts `termShell`, `termShellOk`):
- [Terminals that outlive the daemon (R6, `settings.ptyHost`; on for a new install, R9)](agents/terminals-that-outlive-the-daemon.md): node-pty's children belong to the daemon (session.ts), so a crash or a restart ends every turn.
- [Screen fixtures](agents/screen-fixtures.md): Some agent states are read off the terminal by their words, not a hook (`src/shared/screens.ts`):
- [OSC 7501 (shadow)](agents/osc-7501.md): An agent can say what it's doing through its own terminal:
- [ACP agents (Labs, `daemon/acp.ts`)](agents/acp-agents.md): A command profile with `acp:
- [Signed out (A2, C6: `daemon/signin.ts`)](agents/signed-out.md): A claude or codex turn that ends signed out (`signedOutIn`:
- [Subagents at once, thinking, Codex's compaction](agents/subagents-thinking-compaction.md): the three switches of Settings › Agents, and a chat's session ID
