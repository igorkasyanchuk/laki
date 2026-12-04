# AGENTS.md: scripts/

What this folder's files are. Read the root [AGENTS.md](../AGENTS.md) first: the commands, the architecture, the invariants, the conventions.

## Notes

- `scripts/pack-smoke.sh` checks the packaged app (daemon, CLI and hooks through Electron's node, plus a
  window screenshot); `APP=$PWD/dist/mac/Laki.app` checks the Intel build (under Rosetta here). `scripts/mem.sh` measures RSS with 3 workspaces × 2 tabs and idle CPU, by hand; `scripts/mem.ts` (npm run mem) is the gate: the demo world on the packaged app, its own `--user-data-dir` (beside an open Laki), the daemon, the largest renderer and the pty host held to package.json's `lakiMem`, 10% allowed (`memCheck`, test/mem.test.ts); release.sh runs it.

## Files

| file | what |
|---|---|
| `scripts/` | `sums-key.ts` (the Linux release key: makes the Ed25519 pair once, the private half in the Keychain, the public half printed for `src/shared/update.ts` `SUMS_KEY`; `sign <SHA256SUMS.txt>`, release.sh's upload: its `.sig`, exit 3 with no key), `dmg.sh` (npm run dmg), `linux-matrix.sh` (the built AppImages on Ubuntu 24.04 and 22.04, Debian 12 and Fedora 40 in Docker under Xvfb: pack-smoke.sh on each, MATRIX= picks), `audit.ts` and `audit-allow.json` (npm run audit:deps), `demo.ts`, `ai-evals.ts` and `ai-evals.json` (npm run eval:ai: Laki AI's tool choice against a real model, in a demo world; CONTRIBUTING.md; --release: the asks marked "release", at most 2 failing, release.sh's gate when OPENROUTER_API_KEY is set), `ui-smoke.ts`, `cov.ts`, `pack-smoke.sh`, `mem.sh`, `mem.ts` (npm run mem), `prices.ts` (npm run prices: LiteLLM's model price table into `src/shared/prices.json`, the claude-*, gpt-5*, grok-*, gemini-*, glm-*, kimi-* and MiniMax-* chat rows (a first party's own, its provider prefix dropped) with their cache, 1-hour write and long-prompt rates, sorted and dated; `-- <file.json>` reads a saved copy; by hand before a release: the app never fetches prices, `types.ts` `PRICE_OWN` wins over a row; dmg.sh warns past 30 days), `usage-check.ts` (npm run usage:check: the usage ledger against a recount of every Claude and Codex chat in it from its transcripts with share.ts' meterOf and the ledger's owners, per chat and in all, failing past 1%, rows from before parts listed; `-- --scan`, `--limits`: the machine scan and Claude Code's get_usage timed; only reads, never in check, test or dmg), `icon.swift`, `widget-schema.ts`, `icon-packs.ts` |
| `scripts/` | `friction.ts` (`npm run friction -- <project> [--days 30] [--json]`: the friction miner's first step, no model: your messages right after an agent's answer that open with a correction (English and Ukrainian openers), normalized and grouped by shared words, the top 10 with a count and a redacted example; only reads state.json and the transcripts; `test/friction.test.ts`) |
