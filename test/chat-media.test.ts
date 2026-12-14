import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BOT_KEY, fresh, until } from './helpers.ts'

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
test("V22 aiMedia: a bot's chat shows its own artifacts and its workspaces' pictures; another bot's, its vault, a link out, a page, a 30 MB video and an agent's call are refused", async t => {
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const other = await rig.rpc('botAdd', { name: 'Other' })
  const art = (id: string) => join(rig.data, 'bots', id, 'artifacts')
  for (const id of [bot.id, other.id]) mkdirSync(art(id), { recursive: true }), writeFileSync(join(art(id), 'a.png'), PNG)
  mkdirSync(join(rig.data, 'bots', bot.id, '.vault'), { recursive: true })
  writeFileSync(join(rig.data, 'bots', bot.id, '.vault', 'k.png'), PNG)
  writeFileSync(join(rig.home, 'outside.png'), PNG)
  symlinkSync(join(rig.home, 'outside.png'), join(art(bot.id), 'out.png'))
  writeFileSync(join(art(bot.id), 'page.html'), '<h1>x</h1>')
  writeFileSync(join(art(bot.id), 'big.mp4'), '')
  truncateSync(join(art(bot.id), 'big.mp4'), 30 << 20)
  writeFileSync(join(art(bot.id), 'clip.mp4'), 'mp4')
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'w', bot: bot.id, botKey: BOT_KEY })
  const storage: string = await until(async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === w.id).storage, 'its storage')
  writeFileSync(join(storage, 'shot.png'), PNG)
  const chat = `bot:${bot.id}`
  const media = (path: string, more: object = {}) => rig.rpc('aiMedia', { chat, path, ...more })

  const own = await media('a.png')
  assert.deepEqual([own.kind, own.name, own.size, own.src], ['image', 'a.png', PNG.length, undefined], 'facts first: no data before it is asked')
  assert.equal((await media('a.png', { load: true })).src, `data:image/png;base64,${PNG.toString('base64')}`)
  assert.equal((await media(join(storage, 'shot.png'))).name, 'shot.png', "a workspace it started: its storage folder's")
  assert.equal((await media('shot.png')).kind, 'image', 'a relative path: tried in its roots in order')
  assert.deepEqual([(await media('clip.mp4')).kind, (await media('clip.mp4')).src], ['video', undefined])
  for (const bad of [join(art(other.id), 'a.png'), join(rig.data, 'bots', bot.id, '.vault', 'k.png'), '../.vault/k.png', 'out.png', 'page.html', 'https://example.com/a.png', join(rig.home, 'outside.png'), 'gone.png'])
    await assert.rejects(media(bad), /not a picture or video it may show/, bad)
  await assert.rejects(media('big.mp4'), /over 25 MB/)
  // Laki AI's own chat: live workspaces' storage folders; another bot's chat: not this one's
  assert.equal((await rig.rpc('aiMedia', { chat: '', path: join(storage, 'shot.png') })).name, 'shot.png')
  await assert.rejects(rig.rpc('aiMedia', { chat: `bot:${other.id}`, path: join(storage, 'shot.png') }), /may show/)
  // a picture its words name in a project (a repo's screenshot): a bot's projects (none ticked: every one) and its
  // folders; one kept to another project's, or a dot folder's: refused
  mkdirSync(join(rig.repo, 'docs'), { recursive: true })
  writeFileSync(join(rig.repo, 'docs', 'agent.png'), PNG)
  mkdirSync(join(rig.repo, '.hidden'), { recursive: true })
  writeFileSync(join(rig.repo, '.hidden', 'k.png'), PNG)
  assert.equal((await media(join(rig.repo, 'docs', 'agent.png'))).name, 'agent.png')
  assert.equal((await rig.rpc('aiMedia', { chat: '', path: join(rig.repo, 'docs', 'agent.png') })).name, 'agent.png', "Laki AI's: every local project")
  await assert.rejects(media(join(rig.repo, '.hidden', 'k.png')), /may show/)
  const kept = await rig.rpc('botAdd', { name: 'Kept', projects: [p.id] })
  const shots = join(rig.home, 'shots')
  mkdirSync(shots)
  writeFileSync(join(shots, 's.png'), PNG)
  await assert.rejects(rig.rpc('aiMedia', { chat: `bot:${kept.id}`, path: join(shots, 's.png') }), /may show/)
  await rig.rpc('botSet', { id: kept.id, folders: [{ path: shots }] })
  assert.equal((await rig.rpc('aiMedia', { chat: `bot:${kept.id}`, path: join(shots, 's.png') })).name, 's.png', 'its folders')
  // an agent's tab: never
  const agent = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'ag' })
  const tab = (await until(() => rig.tab(agent.id), 'its agent')).id
  await assert.rejects(rig.rpc('aiMedia', { chat, path: 'a.png', from: { ws: agent.id, tab } }), /read a picture or video/)
})
