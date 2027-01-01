# AGENTS.md: src/cli/

What this folder's files are. Read the root [AGENTS.md](../../AGENTS.md) first: the commands, the architecture, the invariants, the conventions.

## Files

| file | what |
|---|---|
| `src/cli/answer.ts` | A122: `laki answer <ws>`: an agent's question shown and answered from a terminal, refused once it asks something else (`askMark`, `<data>/cli-asks.json`) |
| `src/cli/check.ts` | F91: `laki check <ws>`: a Done check of yours from a terminal (verify.ts `checkAgain`, `quiet`), its steps as they end, its exit code |
| `src/cli/main.ts` | the `laki` CLI; what every command loads is held by `test/cli-size.test.ts` (F270): shared/tools.ts, workflow.ts, the UI kit, mcp.ts and can.ts come by `await import()` in the commands that use them (`lazyTools`, `lazyFlows`), types by `import type` (`laki hook` is `src/cli/hook.ts`, its own build entry); `help`: `laki`, `--help`/`-h`, `laki help <command> [sub]`, `<command> --help` (or after its sub), before any daemon (`usage.ts` `helpFor`: its USAGE lines, its alternatives' else, then `HELP`'s details and examples, for agents) |
| `src/cli/mcp.ts` | `laki mcp`: the MCP server over stdio, its `ext_*` tools; elicitation before a delete or overwrite tool outside a tab (`elicit`) |
| `src/cli/can.ts` | `laki can <agent\|phone\|telegram\|client> [method]`: the daemon's `GATES` (gates.ts, imported: no daemon) as groups per caller, each with what main.ts still checks beyond the table; pure (`test/can.test.ts`) |
| `src/cli/completion.ts` | `laki completion zsh|bash|fish`: scripts from usage.ts' `completionWords`; names through `laki _complete` (main.ts: a running daemon only) |
| `src/cli/next.ts` | F84: `laki next`: `nextRows` (each workspace's nextStep that waits for you, as the window counts; asks, broken, go), `nextText` (its lines, the command where there's one) |
