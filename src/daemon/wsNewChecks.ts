// What a new workspace's agent starts with, checked before anything is made (core.ts makeWs, main.ts, schedule.ts): its lead's
// mode, a later start's time. In core's cycle: nothing here reads another module's binding as it loads
import { type Agent, LIMIT_AGENTS, neverAsks, PERMS, sandboxOff } from '../shared/types.ts'
import { presetNamed, rt, state } from './core.ts'
import { ownArgs } from './loginShell.ts'

// #6: a worker an agent starts with no mode of its own starts in its lead's mode now (a claude's as its footer shows it,
// else the one it started in), where the worker's agent has that mode (PERMS share their ids: Claude's auto is Codex's
// auto); never one that never asks (agentNoCmd's rule) or that leaves a sandbox its profile keeps. Else its profile's
export function leadMode(fromTab: string | undefined, agent: Agent, preset: string, sandbox?: boolean) {
  const t = state.tabs.find(x => x.id === fromTab && x.kind === 'agent')
  const perm = t && (rt.get(t.id)?.mode ?? t.perm)
  if (!t || !perm || !PERMS[agent]?.some(x => x[0] === perm)) return undefined
  const prof = presetNamed(preset)
  if (neverAsks(agent, perm, ownArgs(agent, prof?.args)) || ((sandbox ?? prof?.sandbox) && sandboxOff(agent, perm, ownArgs(agent, prof?.args)))) return undefined
  return { perm, from: t.alias ? `@${t.alias}` : t.name }
}

// a later start: a time from now on (a minute's slack), or limit for LIMIT_AGENTS (their plan limits); an agent to
// start, not in a codespace (it may not be up then)
export function startCheck(at: unknown, preset: string, agent: string, codespace?: string) {
  if (preset === 'none') throw new Error('nothing starts later: pick an agent')
  if (codespace !== undefined) throw new Error("a codespace's agent starts now: no later start there")
  if (at === 'limit') {
    if (!LIMIT_AGENTS.includes(agent)) throw new Error(`after the plan limit resets: ${LIMIT_AGENTS.join(', ')} only, not ${agent}`)
    return
  }
  if (typeof at !== 'number' || !Number.isFinite(at)) throw new Error("startAt: a time (ms) or 'limit'")
  if (at < Date.now() - 60_000) throw new Error(`${new Date(at).toLocaleString()} has passed`)
}
