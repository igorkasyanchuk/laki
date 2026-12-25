// The agent capability table (shared/agentCaps.ts) against the lists the code already decides by: a new agent fails the
// typecheck until its row is written, and a flag that disagrees with the code fails here. No daemon: test:fast
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { AGENT_CAPS, type AgentCap, CAPS, capOf } from '../src/shared/agentCaps.ts'
import { AGENTS, LIMIT_AGENTS, PERMS } from '../src/shared/types.ts'

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')
const yes = (cap: AgentCap) => AGENTS.filter(a => AGENT_CAPS[a][cap] === true).sort()
const quoted = (s: string) => [...s.matchAll(/'([a-z]+)'/g)].map(m => m[1])
const known = (xs: string[]) => [...new Set(xs.filter(x => (AGENTS as readonly string[]).includes(x)))].sort()

test('agent caps: every agent, every capability, true or a reason', () => {
  assert.deepEqual(Object.keys(AGENT_CAPS).sort(), [...AGENTS].sort())
  for (const a of AGENTS)
    for (const c of CAPS) {
      const v = AGENT_CAPS[a][c]
      assert.ok(v === true || (typeof v === 'string' && v.length > 10), `${a}.${c}`)
    }
  assert.equal(capOf('acp', 'limits'), undefined)
  assert.equal(capOf('claude', 'limits'), true)
})

test('agent caps: each column as the code decides it', () => {
  assert.deepEqual(yes('limits'), [...LIMIT_AGENTS].sort(), 'usage.ts reads plan limits for LIMIT_AGENTS only')
  assert.deepEqual(yes('permissionModes'), Object.keys(PERMS).sort(), 'PERMS: the modes Laki sets')
  const hooked = /const HOOKED = new Set\(\[([^\]]*)\]\)/.exec(src('daemon/core.ts'))?.[1]
  assert.ok(hooked, 'core.ts HOOKED')
  assert.deepEqual(yes('hooks'), known(quoted(hooked!)), 'core.ts HOOKED')
  const job = /type Job = \{ file: string; agent: ([^;]*);/.exec(src('daemon/usageScanWorker.ts'))?.[1]
  assert.ok(job, "usageScanWorker.ts Job's agent")
  assert.deepEqual(yes('usageScan'), known(quoted(job!)), 'the machine scan reads these')
  const skill = /const AGENTS = \{([\s\S]*?)\n\}/.exec(src('daemon/skill.ts'))?.[1]
  assert.ok(skill, "skill.ts' AGENTS")
  const piSkills = src('daemon/agentCmd.ts').includes("'--skill'") ? ['pi'] : [] // pi's by its own flag (agentCmd)
  assert.deepEqual(yes('skills'), known([...[...skill!.matchAll(/^\s+([a-z]+):/gm)].map(m => m[1]), ...piSkills]), "skill.ts' agents, and pi's --skill")
  const res = /t\.preset === 'gemini' \? [^:]*: (\[[^\]]*\])\.includes/.exec(src('daemon/resources.ts'))?.[1]
  assert.ok(res, "resources.ts' resumable")
  assert.deepEqual(yes('resume'), known([...quoted(res!), 'gemini']), "resources.ts' resumable (agy by its id or -c)")
  assert.deepEqual(yes('start'), [...AGENTS].sort(), 'agentCmd starts every known agent')
  assert.deepEqual(yes('steer'), ['claude', 'codex'], 'R165: the ones a message typed mid-turn reaches; each other row says it was not checked')
  // the loop check is fed by tool-end hooks: only an agent with hooks can have it
  for (const a of yes('loop')) assert.equal(AGENT_CAPS[a].hooks, true, a)
})
