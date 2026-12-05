// agentCmd.ts on fish (no daemon: test:fast): a value goes in as "$LAKI_ARG_n", copied to a local that isn't exported
// and its global erased before the command, so the agent's children never inherit its prompt, and fish still runs its
// own alias or function for the agent's name (an assignment before the command would empty it first in fish; env -u
// would skip the alias)
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

test("fish: the agent line unexports every LAKI_ARG_ after its values are expanded, the agent's name left to fish", async t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-agentcmd-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  Object.assign(process.env, { SHELL: '/opt/homebrew/bin/fish', HOME: home, LAKI_HOME: join(home, 'data') }) // core reads them as it loads
  const { agentCmd } = await import('../src/daemon/agentCmd.ts')
  const tab = { id: 'ta', workspace: 'wa', kind: 'agent', preset: 'opencode', name: 'oc' } as Parameters<typeof agentCmd>[0]
  const { cmd, env } = agentCmd(tab, 'fix the login bug, quietly', false)
  const keys = Object.keys(env).filter(k => k.startsWith('LAKI_ARG_'))
  assert.ok(keys.length > 0)
  assert.ok(cmd.startsWith(`${keys.map(k => `set -lu ${k} "$${k}"; set -eg ${k}; `).join('')}opencode`), cmd)
  assert.ok(Object.values(env).includes('fix the login bug, quietly'))
  assert.ok(!cmd.includes('fix the login bug'), 'the value itself never on the line')
  assert.ok(!/LAKI_ARG_\d+=/.test(cmd), "no assignment: fish's would empty it first")
  assert.ok(!cmd.includes('/usr/bin/env'), 'env would run the binary, never a fish alias or function')
})
