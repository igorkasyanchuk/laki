// #5: Share my skills between agents: another agent's skills given to a Claude Code or Pi tab for its session only
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readlinkSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test('#5 shared skills: off, nothing; on, codex\'s skills reach claude by a plugin of links (not one it has, not Laki\'s own), its folder untouched', async t => {
  const rig = await fresh(t)
  const skill = (home: string, name: string) => (mkdirSync(join(rig.home, home, name), { recursive: true }), writeFileSync(join(rig.home, home, name, 'SKILL.md'), `---\nname: ${name}\n---\n`))
  skill('.codex/skills', 'deploy')
  skill('.codex/skills', 'review')
  skill('.codex/skills', 'laki') // Laki's own: every agent has it
  skill('.agents/skills', 'pgvector')
  skill('.claude/skills', 'review') // claude has its own review
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const args = (id: string) => rig.fakeLog().filter(l => l.bin === 'claude' && l.tab === id).at(-1)?.args as string[] | undefined
  const dirs = (a: string[]) => a.flatMap((x, i) => (x === '--plugin-dir' ? [a[i + 1]] : []))
  const off = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', local: true })
  const a0 = (await until(async () => args((await rig.tab(off.id)).id), 'claude started')) as string[]
  assert.equal(dirs(a0).length, 1, "Laki's own plugin only")
  await rig.rpc('settingsSet', { shareSkills: true })
  const on = await rig.rpc('tabNew', { ws: off.id, preset: 'claude' })
  const a1 = (await until(() => args(on.id), 'the second claude started')) as string[]
  const shared = dirs(a1)[1]
  assert.equal(shared, join(rig.data, 'shared-skills'))
  assert.deepEqual(['deploy', 'pgvector', 'review', 'laki'].map(n => existsSync(join(shared, 'skills', n))), [true, true, false, false])
  assert.equal(readlinkSync(join(shared, 'skills', 'deploy')), join(rig.home, '.codex/skills/deploy'))
  assert.ok(!existsSync(join(rig.home, '.claude/skills/deploy')), "claude's folder untouched")
})

test("skillAudit: every skill in the agents' folders once (a link or a shared folder adds its agents), the same name twice flagged, read only", async t => {
  const rig = await fresh(t)
  const skill = (home: string, name: string, text: string) => (mkdirSync(join(rig.home, home, name), { recursive: true }), writeFileSync(join(rig.home, home, name, 'SKILL.md'), text))
  skill('.claude/skills', 'deploy', '---\nname: deploy\ndescription: Ship the app to fly.io\n---\nRun fly deploy.\n')
  skill('.codex/skills', 'deploy', '---\nname: deploy\ndescription: >\n  Deploy it\n  somewhere\n---\n')
  skill('.agents/skills', 'notes', 'no front matter here')
  skill('.codex/skills', 'laki', '---\nname: laki\ndescription: Laki\n---\n') // Laki's own: left out
  mkdirSync(join(rig.home, '.grok/skills'), { recursive: true })
  symlinkSync(join(rig.home, '.agents/skills/notes'), join(rig.home, '.grok/skills/notes')) // grok's link to the same one
  const a = await rig.rpc('skillAudit')
  assert.deepEqual(
    a.skills.map((s: { name: string; agents: string[]; desc: string; flags: string[]; loads: number }) => [s.name, s.agents.sort(), s.desc, s.flags, s.loads]),
    [
      ['deploy', ['claude', 'opencode'], 'Ship the app to fly.io', ['duplicate', 'unused'], 0], // opencode reads ~/.claude/skills too
      ['deploy', ['codex'], 'Deploy it somewhere', ['duplicate', 'unused'], 0],
      ['notes', ['codex', 'grok', 'pi'], '', ['no-front-matter', 'unused'], 0],
    ],
  )
  assert.equal(a.tokens, a.skills.reduce((n: number, s: { tokens: number }) => n + s.tokens, 0))
  assert.ok(a.meta > 0 && a.meta < a.tokens)
})
