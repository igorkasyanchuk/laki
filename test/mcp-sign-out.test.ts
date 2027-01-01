// C37: Sign out of one MCP server (mcpAuth.ts): the agent's own logout in a script tab, only when its CLI's help lists one
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { shared, until } from './helpers.ts'

const world = shared()
const cli = (rig: { home: string }, help: string) => {
  mkdirSync(join(rig.home, 'bin'), { recursive: true })
  writeFileSync(join(rig.home, 'bin/codex'), `#!/bin/sh\necho "codex $*" >> "$HOME/codex-ran"\n[ "$2" = --help ] && printf '${help}'\nexit 0\n`)
  chmodSync(join(rig.home, 'bin/codex'), 0o755)
}

test('C37: its help lists logout: that command, for that server, in a tab; never an agent’s call', async t => {
  const rig = await world(t)
  cli(rig, 'Commands:\\n  list\\n  login\\n  logout  Deauthenticate\\n')
  const r = await rig.rpc('mcpSignIn', { agent: 'codex', name: 'linear', act: 'out' })
  assert.equal(r.cmd, "codex mcp logout 'linear'")
  const tab = (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === r.tab)
  assert.deepEqual([tab.kind, tab.cmd, tab.name], ['script', r.cmd, 'sign out linear'])
  await until(() => /^codex mcp logout linear$/m.test(readFileSync(join(rig.home, 'codex-ran'), 'utf8')), 'it ran')
  for (const name of ['a b', '$(x)', '--all', '']) await assert.rejects(rig.rpc('mcpSignIn', { agent: 'codex', name, act: 'out' }), /not a server name/)
  await assert.rejects(rig.rpc('mcpSignIn', { agent: 'gemini', name: 'linear', act: 'out' }), /Claude Code and Codex only/)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', noSetup: true })
  await assert.rejects(rig.rpc('mcpSignIn', { agent: 'codex', name: 'linear', act: 'out', from: { ws: ws.id, tab: (await rig.tab(ws.id)).id } }), /is yours/)
})

test('C37: its help lists none: said why, no tab, no file of the agent’s changed', async t => {
  const rig = await world(t)
  cli(rig, 'Commands:\\n  list\\n  login   Sign in (logout is not here)\\n')
  mkdirSync(join(rig.home, '.codex'), { recursive: true })
  writeFileSync(join(rig.home, '.codex/config.toml'), '[mcp_servers.linear]\nurl = "https://example.invalid/mcp"\n')
  const was = (await rig.rpc('state')).tabs.length
  const r = await rig.rpc('mcpSignIn', { agent: 'codex', name: 'linear', act: 'out' })
  assert.match(r.none, /no sign-out for one MCP server/)
  assert.equal((await rig.rpc('state')).tabs.length, was)
  assert.deepEqual([readdirSync(join(rig.home, '.codex')), readFileSync(join(rig.home, '.codex/config.toml'), 'utf8')], [['config.toml'], '[mcp_servers.linear]\nurl = "https://example.invalid/mcp"\n'])
  assert.ok(!existsSync(join(rig.home, 'codex-ran')) || !/logout/.test(readFileSync(join(rig.home, 'codex-ran'), 'utf8')))
})
