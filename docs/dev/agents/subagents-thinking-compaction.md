# Subagents at once, thinking, Codex's compaction

- **Max subagents at once**: `settings.subagents` (`{ claude, codex }`), a profile's, a tab's (`Tab.subagents`; wsNew,
  tabNew, a workflow's `subagents: n`, `--subagents`); 1 to `SUBAGENTS_MAX` (50), checked by `subagentsCheck`. The tab's wins
  over the profile's, that over Settings'. `agentCmd.ts` gives claude `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` and codex
  `-c agents.max_threads=<n + 1>` (it counts the agent itself). A profile that sets either itself keeps its own.
- **Compact in the background** (`settings.codexCompact`, on unless false): `-c features.async_compaction=true`, with
  `suppress_unstable_features_warning`, for a codex on this Mac whose `codex features list` has it (`codexFeature`,
  agentCli.ts, asked once a binary: an unknown feature key stops codex). Codex does it with OpenAI's provider only; seen on 0.177.4.
- **Thinking** (`settings.thinking`, on unless false): claude's settings file gets `showThinkingSummaries: true`. Its
  transcript has a thinking block once it ends: `chatOf`'s `who: 'think'` lines with `took`, for `chatRead { think: true }` (the
  Reader's alone; every other reader of a chat gets `sansThoughts`). The Reader hides old ones while the switch is off.
- **A chat's id** (`shared/resume.ts`): `resumeCmd` is the command that goes on with it in a plain terminal, an added account's
  folder in front; the tab's menu and `laki tab <tab> --session`.

Tests: `test/agent-switches.test.ts`, `test/resume.test.ts`.
