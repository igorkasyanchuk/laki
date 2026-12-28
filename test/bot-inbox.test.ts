// A25: a bot's inbox: a workspace's agent sends files of its storage folder with what it tells its bot (botTell files),
// copied to artifacts/inbox/<ws>/<day>/ only for a bot with Inbox on (the window's switch); each refusal refuses the
// whole send before a copy; 50 MB a workspace; a bot's own tools never write there; Keep moves one to its artifacts
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readdirSync, statSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { BOT_KEY, fresh, openrouter, reply, until } from './helpers.ts'

test('A25: inbox off refuses files; on, they land in artifacts/inbox/<ws>/<day>/ and the bot hears it; links, outside, secrets, a sixth, too big and the quota refused whole; only the window turns it on', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Seen.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const yours = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'yours', bot: bot.id, botKey: BOT_KEY })
  const tab = await until(() => rig.tab(yours.id), 'its agent')
  const storage: string = await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === yours.id).storage, 'its storage folder')
  mkdirSync(join(storage, '.laki-secrets'), { recursive: true })
  writeFileSync(join(storage, 'report.md'), '# Done\n')
  writeFileSync(join(storage, 'data.csv'), 'a,b\n')
  writeFileSync(join(storage, '.laki-secrets', 'KEY'), 'fake-secret')
  symlinkSync(join(storage, 'report.md'), join(storage, 'link.md'))
  writeFileSync(join(rig.home, 'outside.txt'), 'x')
  const inbox = join(rig.data, 'bots', bot.id, 'artifacts', 'inbox')
  const tell = (files: string[]) => rig.rpc('botTell', { text: 'Here', files, from: { tab: tab.id } })

  // off: refused, nothing copied
  await assert.rejects(tell(['report.md']), /Helper doesn't take files: tell it in words/)
  assert.ok(!existsSync(inbox))
  // only the window turns it on: the CLI's token, an agent's, a bot's are refused
  const { port, token } = rig.info()
  const plain = (params: object) => fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method: 'botSet', params }) }).then(x => x.json())
  for (const by of [{}, { from: { tab: tab.id } }, { bot: bot.id, botKey: BOT_KEY }]) assert.match(String((await plain({ id: bot.id, inbox: true, ...by })).error), /only Laki's window sets a bot's level, folders, sites, inbox, alerts|change one of the user's bots/, JSON.stringify(by))
  assert.match(String((await plain({ id: bot.id, tools: [{ name: 'x', cmd: 'node' }] })).error), /only Laki's window sets/) // A13
  assert.match(String((await plain({ id: bot.id, acts: { merge: 'self' } })).error), /only Laki's window sets .*what it merges, ships and archives/) // A189
  await rig.rpc('botSet', { id: bot.id, inbox: true })

  // each refused whole, before a copy
  await assert.rejects(tell(['report.md', 'link.md']), /link\.md: a link/)
  await assert.rejects(tell([join(rig.home, 'outside.txt')]), /only a file of your storage folder/)
  await assert.rejects(tell(['report.md', '.laki-secrets/KEY']), /not from \.laki-secrets/)
  await assert.rejects(tell(['report.md', 'report.md', 'report.md', 'report.md', 'report.md', 'report.md']), /5 files a tell at most/)
  writeFileSync(join(storage, 'big.bin'), '')
  truncateSync(join(storage, 'big.bin'), 26 << 20)
  await assert.rejects(tell(['report.md', 'big.bin']), /big\.bin: over 25 MB/)
  assert.ok(!existsSync(inbox) || !readdirSync(inbox).some(d => readdirSync(join(inbox, d)).length), 'nothing copied')

  // sent: copied 0600 under inbox/<ws>-<id>/<day>/, a taken name -2, the bot hears where (fenced)
  const r = await tell(['report.md', 'data.csv', 'report.md'])
  assert.equal(r.told, 'Helper')
  const day = new Date().toISOString().slice(0, 10)
  const box = yours.id === 'yours' ? 'yours' : `yours-${yours.id}` // its name, then its id (one: the id alone)
  assert.deepEqual(r.sent, [`inbox/${box}/${day}/report.md`, `inbox/${box}/${day}/data.csv`, `inbox/${box}/${day}/report-2.md`])
  const at = join(inbox, box, day)
  assert.equal(statSync(join(at, 'report.md')).mode & 0o777, 0o600)
  assert.equal(statSync(at).mode & 0o777, 0o700)
  const heard = await until(async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.find((m: any) => m.laki && /sent 3 files to your inbox/.test(m.text)), 'the bot hears it')
  assert.match(heard.text, /```text\n- report\.md \(md, 7 B\): \/.+\/artifacts\/inbox\/[^/]+\/[\d-]+\/report\.md\n- data\.csv/)

  // the quota: 50 MB a workspace
  writeFileSync(join(storage, 'b1.bin'), '')
  truncateSync(join(storage, 'b1.bin'), 24 << 20)
  writeFileSync(join(storage, 'b2.bin'), '')
  truncateSync(join(storage, 'b2.bin'), 24 << 20)
  await tell(['b1.bin', 'b2.bin'])
  await assert.rejects(tell(['b1.bin']), /its inbox for this workspace is full: 48 MB of 50 MB/)

  // the Artifacts tab: marked by workspace; Keep moves one to its own artifacts
  const arts = await rig.rpc('botArtifacts', { id: bot.id })
  assert.ok(arts.some((a: any) => a.inbox === box && a.name.endsWith('data.csv')))
  const kept = await rig.rpc('botInboxKeep', { id: bot.id, path: join(at, 'data.csv') })
  assert.equal(kept.kept, join(rig.data, 'bots', bot.id, 'artifacts', 'data.csv'))
  assert.ok(!existsSync(join(at, 'data.csv')))
  await assert.rejects(rig.rpc('botInboxKeep', { id: bot.id, path: kept.kept }), /only a file of its inbox/)
  await assert.rejects(rig.rpc('botArtifact', { bot: bot.id, botKey: BOT_KEY, name: 'inbox', text: 'x' }), /not its inbox/, "a bot's own tools never write there")
})
