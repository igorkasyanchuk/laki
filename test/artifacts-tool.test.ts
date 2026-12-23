// A24: laki_artifacts: a workspace's artifacts (its storage folder) for an agent (its own, a worker's) and a bot (its
// projects'), never .laki-secrets, chats/ or scratch/; read one's text; a bot keeps a copy under from/<ws>/<day>/;
// laki_bot_workspaces counts them; laki artifacts . --json is the tool's list
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { ART_READ } from '../src/daemon/artifacts.ts'
import { docMd } from '../src/daemon/officeText.ts'
import { BOT_KEY, fresh, until } from './helpers.ts'
import { docx, locked, pptx, xlsx } from './office.ts'

test('A24: a kept bot reads its project’s workspace artifacts, not another’s; an agent its own; secrets and chats refused; keep copies, never a link; the CLI lists the same', async t => {
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { bots: true })
  const repo2 = join(rig.home, 'repo2')
  cpSync(rig.repo, repo2, { recursive: true })
  const pa = await rig.rpc('projectAdd', { path: rig.repo })
  const pb = await rig.rpc('projectAdd', { path: repo2 })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  await rig.rpc('botSet', { id: bot.id, projects: [pa.id] })
  const a = await rig.rpc('wsNew', { project: pa.id, preset: 'claude', name: 'a', bot: bot.id, botKey: BOT_KEY })
  const b = await rig.rpc('wsNew', { project: pb.id, preset: 'claude', name: 'b' })
  const tab = (await until(() => rig.tab(a.id), 'its agent')).id
  await until(() => rig.tab(b.id), "b's agent")
  const storage = async (id: string): Promise<string> => until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id).storage, 'its storage')
  const sa = await storage(a.id)
  const sb = await storage(b.id)
  for (const s of [sa, sb]) {
    mkdirSync(join(s, '.laki-secrets'), { recursive: true })
    mkdirSync(join(s, 'chats'), { recursive: true })
    writeFileSync(join(s, 'report.md'), '# Report\nall good\n')
    writeFileSync(join(s, '.laki-secrets', 'KEY'), 'fake-secret')
    writeFileSync(join(s, 'chats', 'x.jsonl'), '{}')
    writeFileSync(join(s, 'shot.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0]))
  }
  symlinkSync(join(sa, 'report.md'), join(sa, 'link.md'))
  const asBot = { bot: bot.id, botKey: BOT_KEY }
  const from = { ws: a.id, tab }

  // a bot kept to A: lists and reads A's workspace, refused for B's
  const list = await rig.rpc('artifactsFor', { ws: a.id, ...asBot })
  assert.deepEqual(list.files.map((f: any) => f.path).sort(), ['report.md', 'shot.png'], 'a link is no file of its own')
  assert.ok(!list.files.some((f: any) => /secrets|chats/.test(f.path)), 'no secret, no chats')
  assert.deepEqual((await rig.rpc('artifactsFor', { ws: a.id, kind: 'png', ...asBot })).files.map((f: any) => f.path), ['shot.png'])
  assert.match((await rig.rpc('artifactRead', { ws: a.id, path: 'report.md', ...asBot })).text, /all good/)
  assert.equal((await rig.rpc('artifactRead', { ws: a.id, path: 'shot.png', ...asBot })).binary, true)
  await assert.rejects(rig.rpc('artifactsFor', { ws: b.id, ...asBot }), /works in repo only, not in repo2/)
  await assert.rejects(rig.rpc('artifactRead', { ws: b.id, path: 'report.md', ...asBot }), /works in repo only/)
  // an agent: its own, not another's
  assert.ok((await rig.rpc('artifactsFor', { ws: a.id, from })).files.some((f: any) => f.path === 'report.md'))
  await assert.rejects(rig.rpc('artifactsFor', { ws: b.id, from }), /an agent can read its own workspace's/)
  await assert.rejects(rig.rpc('artifactRead', { ws: b.id, path: 'report.md', from }), /an agent can read its own workspace's/)
  // .laki-secrets and chats/: refused for both
  for (const who of [asBot, from]) {
    await assert.rejects(rig.rpc('artifactRead', { ws: a.id, path: '.laki-secrets/KEY', ...who }), /not one of its artifacts/)
    await assert.rejects(rig.rpc('artifactRead', { ws: a.id, path: 'chats/x.jsonl', ...who }), /not one of its artifacts/)
    await assert.rejects(rig.rpc('artifactRead', { ws: a.id, path: '../../etc/hosts', ...who }), /not one of its artifacts/)
  }
  // keep: a copy under from/<ws>/<day>/, never a link; an agent has none
  const kept = await rig.rpc('botKeep', { ws: a.id, path: 'report.md', ...asBot })
  assert.match(kept.saved, new RegExp(`/artifacts/from/a/${new Date().toISOString().slice(0, 10)}/report\\.md$`))
  assert.equal(readFileSync(kept.saved, 'utf8'), '# Report\nall good\n')
  await assert.rejects(rig.rpc('botKeep', { ws: a.id, path: 'link.md', ...asBot }), /link\.md: a link/)
  await assert.rejects(rig.rpc('botKeep', { ws: a.id, path: '.laki-secrets/KEY', ...asBot }), /not one of its artifacts/)
  await assert.rejects(rig.rpc('botKeep', { ws: b.id, path: 'report.md', ...asBot }), /works in repo only/)
  await assert.rejects(rig.rpc('botKeep', { ws: a.id, path: 'report.md', from }), /a bot's own|only in a bot's chat|change one of the user's bots|keep a copy/)
  assert.ok(existsSync(kept.saved))

  // laki_bot_workspaces: its count
  await until(async () => (await rig.rpc('botWorkspaces', asBot)).find((w: any) => w.id === a.id)?.artifacts >= 2, 'counted', 30000)

  // the CLI: laki artifacts . --json is the tool's list
  Object.assign(rig.env, { LAKI_WORKSPACE: a.id, LAKI_TAB: tab })
  const r = await rig.cli('artifacts', '.', '--json')
  delete rig.env.LAKI_WORKSPACE, delete rig.env.LAKI_TAB
  assert.equal(r.code, 0, r.err)
  const cli = JSON.parse(r.out)
  assert.deepEqual(cli.files.map((f: any) => f.path), (await rig.rpc('artifactsFor', { ws: a.id, from })).files.map((f: any) => f.path))
})

test('F71: a Word document, a workbook and a deck read as Markdown; a locked one says why; a long one is cut', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'a' })
  const at = await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === w.id).storage as string, 'its storage')
  const read = (path: string, data: Buffer) => (writeFileSync(join(at, path), data), rig.rpc('artifactRead', { ws: w.id, path }))
  const doc = await read('plan.docx', docx('# Plan', 'Ship it.', [['what', 'a|b'], ['cost', '9']]))
  assert.deepEqual([doc.text, doc.extracted, doc.kind, doc.cut, doc.binary], ['# Plan\n\nShip it.\n\n| what | a\\|b |\n| --- | --- |\n| cost | 9 |', true, 'docx', undefined, undefined])
  assert.equal((await read('costs.xlsx', xlsx({ May: [['What', 'USD'], ['Rent', '900']], June: [['What']] }))).text, '## May\n\n| What | USD |\n| --- | --- |\n| Rent | 900 |\n\n## June\n\n| What |\n| --- |')
  assert.equal((await read('deck.pptx', pptx(['Q3', 'Up 4%'], ['Next']))).text, '## Slide 1\n\nQ3\n\nUp 4%\n\n## Slide 2\n\nNext')
  const no = await read('locked.docx', locked)
  assert.deepEqual([no.binary, no.text, /encrypted/.test(no.note)], [true, undefined, true])
  assert.match((await read('fake.xlsx', Buffer.from('just text'))).note, /not a workbook/)
  const long = await read('long.docx', docx(...Array.from({ length: 300 }, () => 'é'.repeat(700))))
  assert.ok(long.extracted && long.cut && Buffer.byteLength(long.text) <= ART_READ && !long.text.includes('\uFFFD'), 'cut on a whole letter')
  assert.equal((await read('notes.md', Buffer.from('# Hi'))).extracted, undefined, 'a text file as before')
  // lists keep their marks, two tables in a row are two
  assert.equal(docMd({ blocks: [{ k: 'li', t: 'one', kind: 'decimal', i: 1 }, { k: 'li', t: 'in', kind: 'bullet', n: 1 }, { k: 'row', cells: ['a'], head: true }, { k: 'row', cells: ['1'] }, { k: 'row', cells: ['b'], head: true }] }), '1. one\n  - in\n\n| a |\n| --- |\n| 1 |\n\n| b |\n| --- |')
})
