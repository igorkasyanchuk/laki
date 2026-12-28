import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { artMarkCard, artPick } from '../src/renderer/src/artChips.ts'
import { BOT_KEY, fresh, openrouter, reply, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const LINK = 'https://example.com/backlog'

test('F171, U312: an important file or link comes first in every list and over its bot’s chat; 12 at most; an agent marks only its own workspace’s', async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Coordinator', projects: [p.id] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one', bot: bot.id, botKey: BOT_KEY })
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'two' })
  await rig.rpc('botFollow', { id: bot.id, ws: ws.id, on: false })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const at = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id)
  const store = (await at(ws.id)).storage
  const put = (name: string, days = 0, text = 'words of it') => {
    mkdirSync(join(store, name, '..'), { recursive: true })
    writeFileSync(join(store, name), text)
    utimesSync(join(store, name), new Date(), new Date(Date.now() - days * 86_400_000))
  }
  put('reports/plan.md', 9)
  for (let i = 0; i < 100; i++) put(`reports/idea-${i}.md`)
  const from = { tab: tab.id }

  // its agent marks its own; another workspace's, a hidden one, one that isn't there: refused
  await rig.rpc('artMark', { ws: ws.id, path: 'reports/plan.md', from })
  await assert.rejects(rig.rpc('artMark', { ws: other.id, path: 'x.md', from }), /own workspace|only/)
  await assert.rejects(rig.rpc('botArtMark', { id: bot.id, path: 'x.md', from }), /agent/)
  for (const bad of ['.laki-links.json', '../x', 'reports/none.md']) await assert.rejects(rig.rpc('artMark', { ws: ws.id, path: bad }), /not one of its artifacts/)

  // the four lists
  const first = async () => [
    (await rig.rpc('artifactList', { ws: ws.id }))[0],
    (await rig.rpc('botArtifacts', { id: bot.id }))[0],
    (await rig.rpc('artifactPick', { ws: other.id }))[0],
    (await rig.rpc('omniSearch', { q: 'words', kinds: ['artifact'] })).hits[0],
  ]
  for (const f of await first()) assert.deepEqual([(f.name ?? f.path).endsWith('plan.md') || f.path.endsWith('plan.md'), f.important], [true, true])
  assert.deepEqual((await rig.rpc('artifactsFor', { ws: ws.id, only: 'important' })).files.map((f: any) => f.path), ['reports/plan.md'])
  put('reports/plan.md', 0, 'words written again')
  assert.equal((await rig.rpc('artifactList', { ws: ws.id }))[0].path, 'reports/plan.md', 'written over: still')

  // a link: its pin, the one mark; first in the bot's list too
  await rig.rpc('artMark', { ws: ws.id, url: LINK, title: 'Backlog' })
  assert.deepEqual((await at(ws.id)).links.map((l: any) => [l.url, l.title, l.pin]), [[LINK, 'Backlog', true]])
  assert.ok((await rig.rpc('botArtifacts', { id: bot.id })).slice(0, 2).some((a: any) => a.url === LINK && a.important))

  // the shelf over its bot's chat: both, by the view, no reload
  const shelf = async () => ((await rig.rpc('state')).bots.find((b: any) => b.id === bot.id).shelf ?? []).map((s: any) => s.name).sort()
  assert.deepEqual(await shelf(), ['Backlog', 'plan.md'])

  // the bot itself: a report kept important, a link, a mark off and on by words alone
  or.answers.push(call('laki_bot_artifact', { name: 'batch.md', text: '# Batch', important: true }), call('laki_bot_artifact', { name: 'Board', url: 'https://example.com/board' }), call('laki_bot_artifact', { name: 'draft.md', text: 'x' }), call('laki_artifacts', { ws: ws.id, unmark: 'reports/plan.md' }), reply({ content: 'Kept.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'keep it' })
  assert.deepEqual(await shelf(), ['Backlog', 'Board', 'batch.md'])
  or.answers.push(call('laki_bot_artifact', { name: 'batch.md', important: false }), reply({ content: 'Off.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'not important' })
  assert.deepEqual(await shelf(), ['Backlog', 'Board'])
  assert.ok((await rig.rpc('botArtifacts', { id: bot.id })).some((a: any) => a.name === 'batch.md' && !a.important), 'the file stays')

  // the window's; a deleted file goes from it, its mark too
  const mine = (await rig.rpc('botArtifacts', { id: bot.id })).find((a: any) => a.name === 'draft.md')
  await rig.rpc('botArtMark', { id: bot.id, path: 'draft.md' })
  assert.ok((await shelf()).includes('draft.md'))
  await rig.rpc('botArtifactRm', { id: bot.id, path: mine.path })
  assert.ok(!(await shelf()).includes('draft.md'))

  // a link's mark off: the link stays, to mark again
  const link = async () => (await at(ws.id)).links.map((l: any) => [l.url, l.pin])
  await rig.rpc('artMark', { ws: ws.id, url: LINK, important: false })
  assert.deepEqual(await link(), [[LINK, undefined]])
  await rig.rpc('artMark', { ws: ws.id, url: LINK })
  assert.deepEqual(await link(), [[LINK, true]])

  // a restart, an archive and a Restore keep them
  await rig.rpc('artMark', { ws: ws.id, path: 'reports/plan.md' })
  await rig.stop()
  await rig.start()
  await until(async () => (await shelf()).length === 3, 'the shelf after a restart')
  await rig.rpc('wsArchive', { id: ws.id })
  await rig.rpc('wsRestore', { id: ws.id })
  assert.equal((await rig.rpc('artifactList', { ws: ws.id }))[0].path, 'reports/plan.md')

  // 12 at most, links too; one that's gone makes room
  for (let i = 0; i < 10; i++) await rig.rpc('artMark', { ws: ws.id, path: `reports/idea-${i}.md` })
  await assert.rejects(rig.rpc('artMark', { ws: ws.id, path: 'reports/idea-50.md' }), /12 important ones at most/)
  await rig.rpc('artMark', { ws: ws.id, path: 'reports/idea-3.md' }) // one marked already: no thirteenth
  rmSync(join(store, 'reports/idea-0.md'))
  await rig.rpc('artMark', { ws: ws.id, path: 'reports/idea-50.md' })
  assert.ok(!JSON.parse(readFileSync(join(store, '.laki-important.json'), 'utf8')).includes('reports/idea-0.md'))
  assert.ok(existsSync(store))
})

test('F171: the strip’s Important chip and its cards first', () => {
  const files = [{ path: 'a.md', size: 1, at: 3 }, { path: 'old.md', size: 1, at: 1, important: true as const }]
  const links = [{ path: 'link:x', title: 'X', at: 2 }, { path: 'link:y', title: 'Y', at: 1, pin: true as const }]
  const all = artPick(files, links, 'all')
  assert.deepEqual(all.cards.map(c => c.path), ['link:y', 'old.md', 'link:x', 'a.md'])
  assert.equal(all.counts.important, 2)
  assert.deepEqual(artPick(files, links, 'important').cards.map(c => c.path), ['link:y', 'old.md'])
  assert.equal(artPick(files.slice(0, 1), [], 'all').counts.important, undefined, 'none: no chip')
  assert.deepEqual([artMarkCard(files, links, 'old.md'), artMarkCard(files, links, 'link:y'), artMarkCard(files, links, 'a.md')], [true, true, false])
})
