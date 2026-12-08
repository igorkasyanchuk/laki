// #5: Share my skills between agents: another agent's skills given to a Claude Code or Pi tab for its session only
import assert from 'node:assert/strict'
import { appendFileSync, existsSync, mkdirSync, readFileSync, readlinkSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { ymd } from '../src/shared/skillAudit.ts'
import { fresh, sleep, until } from './helpers.ts'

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
  // codex and grok: an index in the tab's 0600 note file (the shared ones they lack: codex has its own review), each
  // SKILL.md by its real path; nothing in their folders
  skill('.claude/skills', 'lint')
  writeFileSync(join(rig.home, '.claude/skills/lint/SKILL.md'), '---\nname: lint\ndescription: Lint a diff | carefully\n---\n')
  const note = async (preset: string) => {
    const tab = await rig.rpc('tabNew', { ws: off.id, preset })
    const run = await until(() => rig.fakeLog().find(l => l.bin === preset && l.tab === tab.id), `${preset} started`)
    return run.noteFile as { text: string; mode: number }
  }
  const cx = await note('codex')
  assert.equal(cx.mode.toString(8), '600')
  assert.ok(cx.text.includes(`| lint | Lint a diff \\| carefully | ${realpathSync(join(rig.home, '.claude/skills/lint/SKILL.md'))} |`), cx.text)
  assert.ok(!/\| (deploy|pgvector|review|laki) \|/.test(cx.text), "codex's own and Laki's: not listed")
  const gk = await note('grok')
  assert.ok(['deploy', 'pgvector', 'review', 'lint'].every(n => gk.text.includes(`| ${n} |`)), gk.text)
  assert.ok(!existsSync(join(rig.home, '.codex/skills/lint')) && !existsSync(join(rig.home, '.grok/skills')), 'their folders untouched')
  await rig.rpc('settingsSet', { shareSkills: false })
  assert.equal((await note('codex'))?.text ?? '', '', 'off: no index')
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

test('skill loads kept: once per chat (read again after a restart too), the last day; the audit says so', async t => {
  const rig = await fresh(t, { env: { LAKI_METER_MS: '200' } })
  mkdirSync(join(rig.home, '.claude/skills/deploy'), { recursive: true })
  writeFileSync(join(rig.home, '.claude/skills/deploy/SKILL.md'), '---\nname: deploy\ndescription: Ship it\n---\n')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'chat-1.jsonl')
  const call = (id: string) => `${JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), message: { id, model: 'claude-opus-4-6', usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'deploy' } }] } })}\n`
  writeFileSync(file, call('a'))
  await rig.rpc('hook', { tab: tab.id, state: 'start', payload: { session_id: 'chat-1' } })
  const deploy = async () => (await rig.rpc('skillAudit')).skills.find((s: { name: string }) => s.name === 'deploy')
  await until(async () => (await deploy()).loads === 1, 'counted')
  const s = await deploy()
  assert.deepEqual([s.last, s.ago, s.flags], [ymd(Date.now()), 0, []])
  // the same chat loading it again: still one
  appendFileSync(file, call('b'))
  await sleep(800)
  assert.equal((await deploy()).loads, 1)
  // a restart: kept, and the chat read again counts nothing
  await rig.stop()
  await rig.start()
  assert.equal((await deploy()).loads, 1, 'kept')
  await until(async () => (await rig.tab(ws.id))?.skills?.some((x: { name: string }) => x.name === 'deploy'), 'the chat read again')
  await sleep(400)
  assert.equal((await deploy()).loads, 1, 'once per chat')
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(rig.env.LAKI_HOME, 'skill-loads.json'), 'utf8')).chats), ['claude:chat-1'])
})
