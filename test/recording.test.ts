import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { veiled, type View } from '../src/shared/types.ts'
import { BOT_KEY, until, sleep, shared } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

test('prompts: yours through Laki, newest first, the same text moved up, a /command left out', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'fix the cart total' })
  const tab = await until(() => rig.tab(ws.id), 'agent tab')
  await rig.rpc('send', { target: tab.id, text: 'now add a test', whenIdle: true })
  await rig.rpc('send', { target: tab.id, text: '/compact', whenIdle: true })
  await rig.rpc('send', { target: tab.id, text: 'fix the cart total', whenIdle: true })
  const list = await rig.rpc('prompts')
  assert.deepEqual(list.map((x: any) => x.text), ['fix the cart total', 'now add a test'])
  assert.equal(list[1].ws, ws.id)
  assert.equal(list[1].project, p.id) // U18: its project, from its workspace
  await rig.rpc('send', { target: tab.id, text: '  Fix the   CART total ', whenIdle: true })
  await rig.rpc('send', { target: tab.id, text: 'ok!', whenIdle: true })
  assert.deepEqual((await rig.rpc('prompts')).map((x: any) => x.text), ['Fix the   CART total', 'now add a test'], 'U18: the same words once (the newest), a bare ack never')
  await rig.rpc('send', { target: tab.id, text: 'an insert, no Enter', enter: false })
  await rig.rpc('send', { target: tab.id, text: 'what Laki AI sends', whenIdle: true, by: 'ai' }) // aiRpc's
  await rig.rpc('send', { target: tab.id, text: 'From a side question: …', whenIdle: true, by: 'side' }) // Side chat's Send to main chat
  assert.deepEqual((await rig.rpc('prompts')).map((x: any) => x.text), ['Fix the   CART total', 'now add a test'], "an insert, Laki AI's and a side chat's aren't yours")
})

test('background image: kept in its folder, read back as a data URL, the one before gone; none clears it', async t => {
  const rig = await world(t)
  const png = Buffer.from('89504e470d0a1a0a', 'hex').toString('base64')
  await assert.rejects(rig.rpc('bgSet', { data: png, ext: 'exe' }), /PNG, JPEG, GIF or WebP/)
  const a = await rig.rpc('bgSet', { data: png, ext: 'png' })
  assert.equal((await rig.rpc('state')).settings.background.file, a.file)
  assert.match(await rig.rpc('bgGet'), /^data:image\/png;base64,/)
  await sleep(5) // a new name: its ms
  const b = await rig.rpc('bgSet', { data: png, ext: 'jpg' })
  assert.deepEqual(readdirSync(join(rig.data, 'background')), [b.file])
  assert.match(await rig.rpc('bgGet'), /^data:image\/jpeg;base64,/)
  await rig.rpc('settingsSet', { background: { ...(await rig.rpc('state')).settings.background, dim: 40 } })
  await rig.rpc('bgSet', {})
  assert.equal((await rig.rpc('state')).settings.background.file, undefined)
  assert.equal((await rig.rpc('state')).settings.background.dim, 40, 'its sliders stay')
  assert.equal(await rig.rpc('bgGet'), null)
  assert.equal(existsSync(join(rig.data, 'background', b.file)), false)
})

test('Recording mode: private workspaces and projects kept by the daemon, out of a window\'s view while it is on', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'open-work' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'secret-work' })
  await rig.rpc('wsSet', { id: b.id, private: true })
  let v: View = await rig.rpc('state')
  assert.equal(v.workspaces.find(w => w.id === b.id)?.private, true)
  assert.equal(veiled(v), v, 'off: everything')
  await rig.rpc('settingsSet', { recording: true })
  v = await rig.rpc('state')
  assert.deepEqual(veiled(v).workspaces.map(w => w.id).sort(), v.workspaces.filter(w => w.id !== b.id).map(w => w.id).sort())
  assert.ok(veiled(v).workspaces.some(w => w.id === a.id))
  await rig.rpc('projectSet', { id: p.id, private: true })
  v = await rig.rpc('state')
  assert.deepEqual(veiled(v).projects.filter(x => x.id === p.id), [])
  assert.deepEqual(veiled(v).workspaces.filter(w => w.project === p.id), [])
  await rig.rpc('projectSet', { id: p.id, private: false })
  await rig.rpc('wsSet', { id: b.id, private: false })
  v = await rig.rpc('state')
  assert.equal(v.projects.find(x => x.id === p.id)?.private, undefined)
  assert.equal(veiled(v).workspaces.length, v.workspaces.length)
})

test("Recording mode: a private workspace's files, database, commits, artifacts and screen are none to another workspace's agent", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'a' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'b' })
  const tabA = (await until(() => rig.tab(a.id), "a's agent")).id
  const tabB = (await until(() => rig.tab(b.id), "b's agent")).id
  const from = { ws: a.id, tab: tabA }
  const reads = (ws: string): [string, object][] => [['fileRead', { ws, path: 'README.md' }], ['dbRead', { ws, path: 'x.db' }], ['commits', { ws }], ['artifactList', { ws }], ['files', { ws }], ['fileSearch', { ws, q: 'x' }], ['blame', { ws, path: 'README.md' }],
    ['sourceGuess', { ws, words: ['README'] }], ['wsPeek', { id: ws }], ['wsStat', { ws }], ['splitPlan', { ws }], ['overlapCheck', { ws }], ['prLog', { ws, job: '1' }], ['fileWeb', { ws, path: 'README.md' }], ['logs', { key: `ws:${ws}` }]]
  // not private: S16's refusal, which names it as another workspace's
  await assert.rejects(rig.rpc('fileRead', { ws: b.id, path: 'README.md', from }), /its own workspace's files/)
  await rig.rpc('wsSet', { id: b.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  // private while recording: missing, in a missing one's words, before anything else (its name never in a question)
  for (const [m, q] of reads(b.id)) await assert.rejects(rig.rpc(m, { ...q, from }), new RegExp(`^Error: no workspace ${b.id}$`), m)
  await assert.rejects(rig.rpc('screen', { target: `${b.id}/${tabB}`, from }), new RegExp(`^Error: no workspace ${b.id}$`), 'screen')
  await assert.rejects(rig.rpc('send', { target: `${b.id}/${tabB}`, text: 'hi', from }), new RegExp(`^Error: no workspace ${b.id}$`), 'send')
  // a fork of it, a prompt into its agent (prFix): none either, a sandboxed agent's too
  const boxed = { ws: a.id, tab: (await rig.rpc('tabNew', { ws: a.id, preset: 'claude', sandbox: true, perm: '' })).id }
  for (const by of [from, boxed]) for (const [m, q] of [['wsFork', { id: b.id }], ['prFix', { ws: b.id, what: 'review' }]] as [string, object][]) await assert.rejects(rig.rpc(m, { ...q, from: by }), new RegExp(`^Error: no workspace ${b.id}$`), m)
  // the same with its tab's token and no from said (the process's caller: FROM)
  await until(async () => (await rig.rpc('screen', { target: `${a.id}/${tabA}` })).includes('> '), 'its prompt')
  const said = join(rig.home, 'tab-token')
  await rig.rpc('send', { target: `${a.id}/${tabA}`, text: `run cat "$LAKI_TAB_TOKEN_FILE" > ${said}` })
  const token = (await until(() => existsSync(said) && readFileSync(said, 'utf8').trim(), 'its token', 60000)) as string
  const post = (method: string, params: object) => fetch(`http://127.0.0.1:${rig.info().port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method, params }) }).then(r => r.json() as Promise<{ error?: string }>)
  for (const [m, q] of reads(b.id)) assert.equal((await post(m, q)).error, `no workspace ${b.id}`, `${m}: no from said`)
  // overlaps: a's own, the hidden one's left out of what it meets (yours: there)
  for (const w of [a, b]) writeFileSync(join(w.path, 'README.md'), 'the same line changed in both\n')
  assert.ok((await rig.rpc('overlapCheck', { ws: a.id })).some((c: { ws?: string }) => c.ws === b.id), 'yours: b meets a')
  assert.ok(!(await rig.rpc('overlapCheck', { ws: a.id, from })).some((c: { ws?: string }) => c.ws === b.id), "a's agent: b isn't there")
  // its own: as before; yours: any
  assert.match((await rig.rpc('fileRead', { ws: a.id, path: 'README.md', from })).text, /\w/)
  await rig.rpc('artifactList', { ws: a.id, from })
  assert.match((await rig.rpc('fileRead', { ws: b.id, path: 'README.md' })).text, /\w/)
  await rig.rpc('commits', { ws: b.id })
  // off again: back to S16's
  await rig.rpc('settingsSet', { recording: false })
  await assert.rejects(rig.rpc('artifactList', { ws: b.id, from }), /its own workspace's files/)
})

test("F276: state's pick: only those of the view's keys, cut after everything it hides", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'a' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'b' })
  const from = { ws: a.id, tab: (await until(() => rig.tab(a.id), "a's agent")).id }
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Helper', projects: [p.id] })
  const by = { bot: bot.id, botKey: BOT_KEY }
  assert.deepEqual(Object.keys(await rig.rpc('state', { pick: ['bots'] })).sort(), ['api', 'bots'])
  assert.deepEqual(Object.keys(await rig.rpc('state', { pick: ['__proto__', 'nope', 7] })), ['api'], 'unknown ones: nothing')
  for (const pick of [undefined, [], 'bots', [7]]) assert.ok((await rig.rpc('state', { pick })).workspaces.length === 2, 'none said, or a bad list: all of it')
  await rig.rpc('settingsSet', { env: { SHOP_REGION: 'north' }, recording: true })
  await rig.rpc('wsSet', { id: b.id, private: true })
  const full = await rig.rpc('state', { from })
  const got = await rig.rpc('state', { from, pick: ['settings'] })
  assert.deepEqual(got.settings, full.settings)
  assert.equal(got.settings.env.SHOP_REGION, '•••')
  // Recording mode and a bot's own projects are told by keys it didn't ask for
  const ids = async (o: object) => (await rig.rpc('state', { ...o, pick: ['workspaces'] })).workspaces.map((w: { id: string }) => w.id)
  assert.deepEqual(await ids({ from }), [a.id], "an agent's: not the private one")
  assert.deepEqual(await ids(by), [a.id], "a bot's: nor")
  assert.deepEqual((await ids({})).sort(), [a.id, b.id].sort(), 'yours: both')
})

test("a group's defaults for new workspaces: where, permission mode, model, effort, base kept; bad ones dropped", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, seps: [{ id: 'sep-a', name: 'Fast lane', where: 'local', perm: 'acceptEdits', model: 'opus', effort: 'high', base: 'release/2.0' }, { id: 'sep-b', name: 'Odd', where: 'cloud', model: 'a b; rm -rf', base: '  ' }] })
  const seps = (await rig.rpc('state')).projects.find((x: any) => x.id === p.id).seps
  assert.deepEqual(seps[0], { id: 'sep-a', name: 'Fast lane', where: 'local', perm: 'acceptEdits', model: 'opus', effort: 'high', base: 'release/2.0' })
  assert.deepEqual(seps[1], { id: 'sep-b', name: 'Odd' })
})
