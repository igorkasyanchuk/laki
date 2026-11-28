// What each known agent can do in Laki, one row per Agent: true, or why not in a few words. Adding an agent starts here:
// its row is a type error until it's written (Record<Agent, …>), and test/agent-caps.test.ts holds each column to the
// list in the code that already decides it (LIMIT_AGENTS, PERMS, core.ts HOOKED, the usage scan's jobs, skill.ts' agents,
// resources.ts' resumable). Call sites aren't read from it: it's the map and the check (docs/dev/agents.md)
import type { Agent } from './types.ts'

export const CAPS = ['start', 'resume', 'cost', 'context', 'hooks', 'loop', 'skills', 'usageScan', 'limits', 'permissionModes'] as const
export type AgentCap = (typeof CAPS)[number]
// start: agentCmd starts it; resume: its chat again after sleep or a restart; cost and context: its meters; hooks: what it
// says as turns start and end; loop: the same command failing (shared/loop.ts, fed by tool-end events); skills: Laki's
// skills reach it; usageScan: the machine scan reads its chats; limits: its plan limits read; permissionModes: PERMS
export const AGENT_CAPS: Record<Agent, Record<AgentCap, true | string>> = {
  claude: { start: true, resume: true, cost: true, context: true, hooks: true, loop: true, skills: true, usageScan: true, limits: true, permissionModes: true },
  codex: {
    ...{ start: true, resume: true, cost: true, context: true, hooks: true, skills: true, usageScan: true, limits: true, permissionModes: true },
    loop: 'Codex says nothing as a command ends: its notify comes as a turn ends',
  },
  gemini: {
    ...{ start: true, resume: true, cost: true, skills: true, usageScan: true, limits: true, permissionModes: true },
    context: "Antigravity's chat says what each step used, not how full its context is",
    hooks: 'Antigravity reads hooks only from files Laki never writes: OSC 7501 says its state instead',
    loop: 'Antigravity has no hooks: nothing says a command failed',
  },
  grok: {
    ...{ start: true, resume: true, cost: true, skills: true, usageScan: true, limits: true },
    context: "Grok's chat says what each answer used, not how full its context is",
    hooks: 'Grok has no hooks: its screen and title say its state',
    loop: 'Grok has no hooks: nothing says a command failed',
    permissionModes: 'Grok has no permission mode Laki sets: its own flags or settings decide',
  },
  opencode: {
    ...{ start: true, resume: true, cost: true, hooks: true, skills: true, usageScan: true },
    context: "OpenCode's session says what each answer used, not how full its context is",
    loop: "OpenCode's plugin says busy, idle, asks and errors, not a command's end",
    limits: 'OpenCode runs on many providers: a quota source (Settings › Usage) covers them',
    permissionModes: 'OpenCode has no permission mode Laki sets: its own config decides',
  },
  pi: {
    ...{ start: true, resume: true, cost: true, context: true, hooks: true, skills: true, usageScan: true },
    loop: "Laki's extension for Pi says turns and answers, not a command's end",
    limits: 'Pi runs on many providers: a quota source (Settings › Usage) covers them',
    permissionModes: 'Pi asks no permission before it acts: there is no mode to set',
  },
}
// an agent's capability (one Laki doesn't know: undefined)
export const capOf = (agent: string | undefined, cap: AgentCap): true | string | undefined => (agent && Object.hasOwn(AGENT_CAPS, agent) ? AGENT_CAPS[agent as Agent][cap] : undefined)
