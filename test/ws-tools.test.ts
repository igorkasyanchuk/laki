// #6: a workspace's MCP servers and skills: on or off over the default, at its agents' next start; a worker takes its lead's
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test("#6 tools per workspace: a server off, another on past its profile filter, a skill off for claude; Tools… changes it; a worker copies its lead's", async t => {
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { mcp: [{ name: 'github', command: 'true' }, { name: 'db', command: 'true', presets: ['codex'] }, { name: 'docs', command: 'true' }] })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const args = (id: string) => rig.fakeLog().filter(l => l.bin === 'claude' && l.tab === id).at(-1)?.args as string[] | undefined
  const servers = (a: string[]) => a.flatMap((x, i) => (x === '--mcp-config' ? Object.keys(JSON.parse(readFileSync(a[i + 1], 'utf8')).mcpServers ?? {}) : [])).filter(n => n !== 'laki').sort()
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', local: true, mcp: { github: false, db: true }, skillsOff: ['deploy', '../x'] })
  const tab = await rig.tab(ws.id)
  const a = (await until(() => args(tab.id), 'claude started')) as string[]
  assert.deepEqual(servers(a), ['db', 'docs'])
  assert.equal(a[a.indexOf('--disallowedTools') + 1], 'Skill(deploy)') // ../x: not a skill's name
  // Tools…: docs off too, the skills back; the next start has it
  assert.deepEqual(await rig.rpc('wsTools', { id: ws.id, mcp: { github: false, db: true, docs: false }, skillsOff: null }), { mcp: { github: false, db: true, docs: false }, skillsOff: [] })
  const t2 = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  const b = (await until(() => args(t2.id), 'the next claude')) as string[]
  assert.deepEqual(servers(b), ['db'])
  assert.ok(!b.includes('--disallowedTools'))
  // a worker its agent starts: the lead's choice
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'part 2', local: true, another: true, from: ws.id })
  assert.deepEqual((await rig.rpc('state')).workspaces.find((x: any) => x.id === w.id).mcp, { github: false, db: true, docs: false })
  // an agent's own --mcp only turns servers off: on is the user's (yours with --from: as said)
  rig.env.LAKI_TAB = tab.id
  const by = (await rig.cli('new', p.id, '--local', '--mcp', 'github', '--no-mcp', 'db', '--prompt', 'part 3')).out
  delete rig.env.LAKI_TAB
  const w2 = (await rig.rpc('state')).workspaces.find((x: any) => by.startsWith(x.id))
  assert.deepEqual([w2.from, w2.mcp], [ws.id, { github: false, db: false, docs: false }])
  const w3 = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'part 4', local: true, another: true, from: ws.id, mcp: { github: true } })
  assert.deepEqual((await rig.rpc('state')).workspaces.find((x: any) => x.id === w3.id).mcp, { github: true, db: true, docs: false })
  // laki new's flags reach it (not the prompt)
  const out = (await rig.cli('new', p.id, '--local', '--no-mcp', 'docs,github', '--no-skill', 'deploy', '--prompt', 'flags')).out
  const made = (await rig.rpc('state')).workspaces.find((x: any) => out.startsWith(x.id))
  assert.deepEqual([made.mcp, made.skillsOff], [{ docs: false, github: false }, ['deploy']])
})

test("a project's skills: its new workspaces start without its deny (its .laki.json's once trusted), allow wins; a workspace's own list or its lead's wins over it; Tools…' defaults are its", async t => {
  const rig = await fresh(t)
  writeFileSync(join(rig.repo, '.laki.json'), JSON.stringify({ skills: { deny: ['from-file', 'kept'] } }))
  const p = await rig.rpc('projectAdd', { path: rig.repo, untrusted: true })
  const off = async (id: string) => (await rig.rpc('state')).workspaces.find((x: any) => x.id === id).skillsOff
  assert.deepEqual(await rig.rpc('projectSkills', { id: p.id, deny: ['deploy', 'kept', '../x'], allow: ['kept'] }), { skills: { allow: ['kept'], deny: ['deploy', 'kept'] }, off: ['deploy'] })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', local: true, name: 'a' })
  assert.deepEqual(await off(a.id), ['deploy'], 'its Settings: allow wins; the file not trusted yet')
  await rig.rpc('projectTrust', { id: p.id, hash: (await rig.rpc('projectTrust', { id: p.id })).hash })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', local: true, another: true, name: 'b' })
  assert.deepEqual(await off(b.id), ['deploy', 'from-file'], "the file's too, once trusted; its kept still allowed")
  const c = await rig.rpc('wsNew', { project: p.id, preset: 'none', local: true, another: true, name: 'c', skillsOff: ['other'] })
  assert.deepEqual(await off(c.id), ['other'], 'its own list wins')
  const d = await rig.rpc('wsNew', { project: p.id, preset: 'none', local: true, name: 'd', another: true, from: c.id })
  assert.deepEqual(await off(d.id), ['other'], "a worker: its lead's")
  assert.deepEqual(await rig.rpc('wsTools', { id: c.id, skillsOff: null }), { mcp: {}, skillsOff: ['deploy', 'from-file'] }, "Tools…' defaults: the project's")
  assert.deepEqual((await rig.rpc('wsTools', { id: c.id, skillsOff: [] })).skillsOff, [], 'none, by choice')
  await rig.rpc('projectSkills', { id: p.id, deny: [] })
  assert.equal((await rig.rpc('state')).projects.find((x: any) => x.id === p.id).skills, undefined)
})
