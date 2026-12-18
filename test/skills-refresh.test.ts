// A new version keeps the installed skills up to date (daemon/skill.ts refreshSkills, as the daemon starts; doctorFix):
// an installed one out of date is written again, ours in ~/.agents/skills too; one not installed stays so; one of
// another Laki's (another data folder) is left; what it did is said (skillsDid: Settings › Agent skill)
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh } from './helpers.ts'

test('skills kept up to date: installed ones rewritten as a version changes them; none installed by it; another Laki\'s left', async t => {
  const rig = await fresh(t)
  await rig.rpc('skillSet', { agent: 'claude', on: true })
  await rig.rpc('skillSet', { agent: 'codex', on: true, skill: 'laki-specs' })
  const claude = join(rig.home, '.claude/skills/laki')
  const fresh1 = readFileSync(join(claude, 'SKILL.md'), 'utf8')
  writeFileSync(join(claude, 'SKILL.md'), 'an older version') // as an update leaves it
  const launcher = readFileSync(join(claude, 'laki'), 'utf8')
  // an older Laki's copy in ~/.agents/skills (Codex and Pi read it): its launcher is this data folder's
  const agents = join(rig.home, '.agents/skills/laki')
  mkdirSync(agents, { recursive: true })
  writeFileSync(join(agents, 'SKILL.md'), 'old')
  writeFileSync(join(agents, 'laki'), launcher)
  // another Laki's (another data folder): left alone
  const other = join(rig.home, '.grok/skills/laki')
  mkdirSync(other, { recursive: true })
  writeFileSync(join(other, 'SKILL.md'), 'theirs')
  writeFileSync(join(other, 'laki'), launcher.replace(/LAKI_HOME=[^' ]+/, 'LAKI_HOME=/elsewhere'))
  assert.equal(await rig.rpc('skillsDid'), null)
  const did = await rig.rpc('doctorFix', {})
  assert.ok(did.includes('updated the laki skill for Claude Code'), JSON.stringify(did))
  assert.ok(did.includes('updated the laki skill in ~/.agents/skills'), JSON.stringify(did))
  assert.equal(readFileSync(join(claude, 'SKILL.md'), 'utf8'), fresh1)
  assert.match(readFileSync(join(agents, 'SKILL.md'), 'utf8'), /^---\nname: laki\n/)
  assert.ok(existsSync(join(agents, 'browser.md')), 'its newer files too')
  assert.equal(readFileSync(join(other, 'SKILL.md'), 'utf8'), 'theirs', "another Laki's: left")
  assert.ok(!existsSync(join(rig.home, '.codex/skills/laki')) && !existsSync(join(rig.home, '.claude/skills/laki-specs')), 'none installed by it')
  const said = await rig.rpc('skillsDid')
  assert.ok(said.version && said.lines.length >= 2)
  assert.deepEqual(await rig.rpc('doctorFix', {}).then((l: string[]) => l.filter(x => /skill/.test(x))), [], 'up to date: nothing to do')
})
