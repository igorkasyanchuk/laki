// A23: planCopy: a bot's page into one of its projects as a spec (README.md, spec.json, files; no chat, undo or
// history), the source kept; outside its Projects refused, an agent's tab refused; laki_plan_new's from copies; a
// task's spec shows its progress
import assert from 'node:assert/strict'
import { cpSync, existsSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { tools } from '../src/shared/tools.ts'
import { BOT_KEY, fresh, until } from './helpers.ts'

test('A23: a bot copies its page into its project (no chat), not into another; an agent can’t; laki_plan_new from; the task shows the spec', async t => {
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { bots: true, specs: true })
  const repo2 = join(rig.home, 'repo2')
  cpSync(rig.repo, repo2, { recursive: true })
  const pa = await rig.rpc('projectAdd', { path: rig.repo })
  const pb = await rig.rpc('projectAdd', { path: repo2 })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  await rig.rpc('botSet', { id: bot.id, projects: [pa.id] })
  const asBot = { bot: bot.id, botKey: BOT_KEY }
  const page = await rig.rpc('planNew', { kind: 'spec', title: 'Map view', text: '- [x] draw it\n- [ ] wire it', ...asBot })
  assert.equal(page.project, `bot:${bot.id}`)
  writeFileSync(join(page.path, '.chat.json'), '{"chat":[]}')
  writeFileSync(join(page.path, '.undo.json'), '{}')
  await rig.rpc('planUpload', { kind: 'spec', slug: page.slug, name: 'map.png', data: Buffer.from('png').toString('base64'), ...asBot })

  // into its project: the same README.md and files, no chat; the page stays; a spec's prompt
  const copy = await rig.rpc('planCopy', { page: { kind: 'spec', slug: page.slug }, to: pa.id, ...asBot })
  assert.equal(copy.project, pa.id)
  assert.equal(copy.title, 'Map view')
  assert.equal(readFileSync(join(copy.path, 'README.md'), 'utf8'), readFileSync(join(page.path, 'README.md'), 'utf8'))
  assert.deepEqual(readdirSync(join(copy.path, 'files')), readdirSync(join(page.path, 'files')))
  assert.ok(!existsSync(join(copy.path, '.chat.json')) && !existsSync(join(copy.path, '.undo.json')), 'no chat, no undo')
  assert.ok(existsSync(join(page.path, 'README.md')), 'the page stays')
  assert.match(copy.prompt, /Implement the spec "Map view"/)
  // outside its Projects: refused; another bot's page: its own only (a bot's page is its own's to name)
  await assert.rejects(rig.rpc('planCopy', { page: { kind: 'spec', slug: page.slug }, to: pb.id, ...asBot }), /works in repo only, not in repo2/)
  const other = await rig.rpc('botAdd', { name: 'Other' })
  await assert.rejects(rig.rpc('planCopy', { page: { project: `bot:${bot.id}`, kind: 'spec', slug: page.slug }, to: pa.id, bot: other.id, botKey: BOT_KEY }), /no spec/)
  // an agent's tab: refused
  const ws = await rig.rpc('wsNew', { project: pa.id, preset: 'claude', name: 'a' })
  const tab = (await until(() => rig.tab(ws.id), 'its agent')).id
  await assert.rejects(rig.rpc('planCopy', { page: { project: `bot:${bot.id}`, kind: 'spec', slug: page.slug }, to: pa.id, from: { ws: ws.id, tab } }), /copy a page into a project|an agent/)

  // laki_plan_new with from (the bot's tool): one more spec, the page left as it was
  const before = (await rig.rpc('planList', { project: pa.id })).length
  const tool = tools((m: string, p: object) => rig.rpc(m, { ...p, ...asBot })).find(x => x.name === 'laki_plan_new')!
  const made: any = await tool.run({ project: pa.id, kind: 'spec', from: { kind: 'spec', slug: page.slug } })
  assert.equal(made.title, 'Map view')
  assert.notEqual(made.slug, copy.slug, 'a fresh slug')
  assert.equal((await rig.rpc('planList', { project: pa.id })).length, before + 1)
  assert.equal((await rig.rpc('planList', { project: `bot:${bot.id}` })).length, 1, 'the page stays one')

  // a task with its spec: the view shows its title and ticked items
  await rig.rpc('botTasks', { op: 'add', text: 'Build the map', spec: `${pa.id}/${copy.slug}`, ...asBot })
  await assert.rejects(rig.rpc('botTasks', { op: 'add', text: 'x', spec: `${pa.id}/nope`, ...asBot }), /no spec nope/)
  const v = await rig.rpc('state')
  assert.deepEqual(v.bots.find((b: any) => b.id === bot.id).tasks[0].specShown, { title: 'Map view', steps: [1, 2] })
})

test('F69: a brainstorm turned into a spec: its text, files and diagrams, a Source line; it stays as it was; twice, two specs; a link refused', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const b = await rig.rpc('planNew', { project: p.id, kind: 'brainstorm', title: 'Dark mode', text: 'Follow the OS?\n\n![a](files/a.png)' })
  await rig.rpc('planUpload', { project: p.id, kind: 'brainstorm', slug: b.slug, name: 'a.png', data: Buffer.from('png').toString('base64') })
  for (const [f, text] of [['map.diagram.json', '{"nodes":[]}'], ['ideas.md', '# Ideas\n'], ['.chat.json', '{"chat":[]}']]) writeFileSync(join(b.path, f), text)
  const before = Object.fromEntries((readdirSync(b.path, { recursive: true }) as string[]).filter(f => f !== 'files').map(f => [f, readFileSync(join(b.path, f), 'utf8')]))

  const s = await rig.rpc('planPromote', { project: p.id, slug: b.slug })
  assert.deepEqual([s.kind, s.project, s.slug, s.title], ['spec', p.id, 'dark-mode', 'Dark mode'])
  assert.equal(readFileSync(join(s.path, 'README.md'), 'utf8'), `# Dark mode\n\nFollow the OS?\n\n![a](files/a.png)\n\n## Source\n\nThe brainstorm [Dark mode](laki://specs/${p.id}/brainstorm/dark-mode).\n`)
  assert.deepEqual((readdirSync(s.path, { recursive: true }) as string[]).sort(), ['README.md', 'files', ...Object.keys(before).filter(f => f.startsWith('files')), 'map.diagram.json'].sort(), 'no chat, no ideas.md')
  assert.deepEqual(Object.fromEntries(Object.keys(before).map(f => [f, readFileSync(join(b.path, f), 'utf8')])), before, 'the brainstorm as it was')
  // again, under another title: a slug of its own; the same title: the next number
  const two = await rig.rpc('planPromote', { project: p.id, slug: b.slug, title: 'Night colors' })
  assert.deepEqual([two.slug, two.title], ['night-colors', 'Night colors'])
  assert.equal((await rig.rpc('planPromote', { project: p.id, slug: b.slug })).slug, 'dark-mode-2')
  // a link among its files: refused, nothing made; an agent: refused; a spec isn't one to turn
  symlinkSync(join(rig.repo, '.git/config'), join(b.path, 'files', 'x.txt'))
  await assert.rejects(rig.rpc('planPromote', { project: p.id, slug: b.slug }), /files\/x\.txt: a link/)
  assert.equal((await rig.rpc('planList', { project: p.id })).length, 4)
  await assert.rejects(rig.rpc('planPromote', { project: p.id, slug: 'night-colors' }), /no brainstorm/)
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'a' })
  await assert.rejects(rig.rpc('planPromote', { project: p.id, slug: b.slug, from: { ws: ws.id, tab: (await rig.tab(ws.id)).id } }), /promote a brainstorm to a spec/)
})

test('F93: Turn into a Spec takes the .mmd and .svg beside it too, and the other files you pick; an unknown one or a path out is refused', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const b = await rig.rpc('planNew', { project: p.id, kind: 'brainstorm', title: 'Map', text: 'x' })
  for (const f of ['flow.mmd', 'logo.svg', 'costs.csv', 'data.json', 'proto.html']) writeFileSync(join(b.path, f), f)
  const has = (s: { path: string }) => readdirSync(s.path).filter(f => !f.startsWith('.')).sort()
  assert.deepEqual(has(await rig.rpc('planPromote', { project: p.id, slug: b.slug })), ['README.md', 'flow.mmd', 'logo.svg'])
  assert.deepEqual(has(await rig.rpc('planPromote', { project: p.id, slug: b.slug, include: ['costs.csv', 'proto.html'] })), ['README.md', 'costs.csv', 'flow.mmd', 'logo.svg', 'proto.html'])
  symlinkSync(join(rig.repo, '.git/config'), join(b.path, 'link.csv'))
  for (const f of ['../map/costs.csv', '/etc/hosts', 'nope.csv', 'link.csv', '.chat.json', 7]) await assert.rejects(rig.rpc('planPromote', { project: p.id, slug: b.slug, include: [f] }), /include: no file/)
  assert.equal(has(b).length, 7, 'the brainstorm as it was')
  assert.equal((await rig.rpc('planList', { project: p.id })).length, 3, 'nothing made by those refused')
})
