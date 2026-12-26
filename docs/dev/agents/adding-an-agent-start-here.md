### Adding an agent: start here

`src/shared/agentCaps.ts` `AGENT_CAPS` is the map: one row per `Agent` (`AGENTS` in `shared/types.ts`), each
capability `true` or why not. A new agent in `AGENTS` is a type error until its row is written; `test/agent-caps.test.ts`
(test:fast) holds each column to the list the code decides by, so a flag that disagrees fails it. Call sites still go by
name (Pi's took 39 files): the row says which of them a new agent needs.

| | start | resume | cost | context | hooks | loop | skills | usageScan | limits | permissionModes | subagents |
|---|---|---|---|---|---|---|---|---|---|---|---|
| claude | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| codex | ✓ | ✓ | ✓ | ✓ | ✓ | no: notify only at a turn's end | ✓ | ✓ | ✓ | ✓ | ✓ (its threads) |
| gemini (agy) | ✓ | ✓ | ✓ | no: steps' use only | no: OSC 7501 | no | ✓ | ✓ | ✓ | ✓ | no |
| grok | ✓ | ✓ | ✓ | no: answers' use only | no: the screen | no | ✓ | ✓ | ✓ | ✓ (`--permission-mode`, by its `--help`) | no |
| opencode | ✓ | ✓ | ✓ | no: answers' use only | ✓ (plugin) | no | ✓ | ✓ | no: a quota source | no | no: sessions of their own |
| pi | ✓ | ✓ | ✓ | ✓ (extension) | ✓ (extension) | no | ✓ (`--skill`) | ✓ | no: a quota source | no | no |
| cursor | ✓ | ✓ | no: tokens only | ✓ (its footer's share) | ✓ (plugin) | ✓ | ✓ | no: no tokens in its chats | no | ✓ | no |

Codex's subagents (#2): each `spawn_agent` call is a Reader line of its own (`share.ts` `chatOf`: `Said.kid`, the
thread its call's output names); `meters.ts` `kidsInto` puts the thread's rollout on it (`kidOf`: its first message the
task, its tool calls the steps, `task_complete`'s message the report, `error` failed, `turn_aborted` stopped), matched by
id, else in order, and the ones at work (no end, written in the last 15 minutes) are the Reader's *Subagents · n*.
`core.ts` holds a Codex turn's end while `kidsAtWork` (as claude's Stop with `background_tasks`), drops a notify from a
child thread (`isKid`: never the chat's end or its `resumeId`), and `sweepRunning` ends the held turn once none is.

Where each is decided, and what the test checks it against: start, `core.ts` `agentCmd` (every agent); resume,
`resources.ts` `resumable` (agy by its id or `-c`); cost and context, `meters.ts` (claude, codex), `agentUsage.ts`
(grok, agy, opencode: what each answer used), Pi's session file and extension; hooks, `core.ts` `HOOKED`; loop,
`shared/loop.ts` through `core.ts` `loopCount` (claude's PostToolUse: needs hooks); skills, `skill.ts`' `AGENTS` and
Pi's `--skill`; usageScan, `usageScanWorker.ts`' `Job`; limits, `LIMIT_AGENTS` (`usage.ts`); permissionModes,
`PERMS`. `capOf` reads a row; panels.tsx' plan-limit tooltip (`noLimitOf`) says a row's reason.
