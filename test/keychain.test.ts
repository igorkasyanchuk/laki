// keychain.ts with no window to unwrap: a wrapped secret is named in the view (secretsLocked, names only, never its
// value), a scheduled task that runs then says so in daemon.log and in a notice the next window gets; one you let be
// read with Laki closed (settings.allowHeadless) is kept plain in the Keychain and read with no window, wrapped again
// once taken out. Through the daemon, on the fake security (test/fakes/keychain-security, LAKI_KEYCHAIN=1)
import assert from 'node:assert/strict'
import { chmodSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { AGENT_SETTINGS_NO, REMOTE_KEYS } from '../src/daemon/gates.ts'
import { doctorRows, doctorText } from '../src/shared/types.ts'
import { connect, fresh, openrouter, reply, seen, until } from './helpers.ts'

const SECURITY = readFileSync(new URL('./fakes/keychain-security', import.meta.url), 'utf8')
// main's safeStorage, faked: the text reversed, in base64
const fake = (op: string, v: string) => (op === 'wrap' ? Buffer.from([...v].reverse().join('')).toString('base64') : [...Buffer.from(v, 'base64').toString()].reverse().join(''))
type Rig = Awaited<ReturnType<typeof fresh>>
const wrapper = async (rig: Rig) => {
  const app = await connect(rig)
  app.ws.on('message', raw => (m => m.ev === 'kcWrap' && void app.call('kcWrapped', { req: m.req, value: fake(m.op, m.value) }))(JSON.parse(String(raw))))
  await app.call('kcWrapper', { on: true })
  return app
}
const SECRET = 'ghp_fake_locked_secret'
const setUp = async (t: Parameters<typeof fresh>[0]) => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1' } })
  writeFileSync(join(rig.home, 'bin', 'security'), SECURITY, { mode: 0o755 })
  const item = () => readFileSync(join(rig.home, 'keychain', 'Laki AI__env:GH_TOKEN'), 'utf8')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const app = await wrapper(rig)
  await rig.rpc('settingsSet', { env: { GH_TOKEN: SECRET } })
  await until(() => item().startsWith('v10:'), 'wrapped')
  return { rig, item, p, app }
}
const restartAlone = async (rig: Rig, app: { ws: { close: () => void } }) => {
  app.ws.close()
  await rig.stop()
  await rig.start()
}

test("a wrapped secret with no window: named in the view (never its value); a scheduled task run then says so, in daemon.log and a notice the next window gets; the window unlocks it", async t => {
  const { rig, p, app } = await setUp(t)
  await restartAlone(rig, app)
  const v = await rig.rpc('stateOwn')
  assert.deepEqual(v.secretsLocked, ['env:GH_TOKEN'], 'its name only')
  assert.ok(v.secretsHeld.includes('env:GH_TOKEN'))
  assert.equal(v.settings.env.GH_TOKEN, '', 'not read')
  const task = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', prompt: 'deploy', when: 'every day at 2am', name: 'Nightly deploy' })
  await rig.rpc('scheduleRun', { id: task.id })
  await rig.rpc('scheduleRun', { id: task.id })
  await until(() => /keychain: Scheduled task "Nightly deploy" ran without them: GH_TOKEN was locked in the Keychain.*Settings › Security/.test(rig.out), 'daemon.log says why and what to do')
  assert.equal(rig.out.match(/keychain: Scheduled task "Nightly deploy"/g)?.length, 1, 'once until a window connects')
  // the next window: the notice, then the secret unlocked by it
  const win = await wrapper(rig)
  t.after(() => win.ws.close())
  const n = await until(() => win.events.find(e => e.ev === 'notice' && e.title === 'Secrets locked'), 'the notice, as the window connects')
  assert.match(n.text, /Nightly deploy.*GH_TOKEN/)
  await until(async () => !(await rig.rpc('stateOwn')).secretsLocked, 'unlocked by the window')
  assert.equal((await rig.rpc('stateOwn')).settings.env.GH_TOKEN, SECRET)
  assert.ok(!rig.out.includes(SECRET), 'in no log')
})

test('With Laki closed (settings.allowHeadless): kept plain in the Keychain, read with no window; taken out, wrapped again', async t => {
  const { rig, item, app } = await setUp(t)
  await rig.rpc('settingsSet', { allowHeadless: ['env:GH_TOKEN'] })
  await until(() => item() === SECRET, 'written back plain')
  await restartAlone(rig, app)
  const v = await rig.rpc('stateOwn')
  assert.equal(v.secretsLocked, undefined, 'nothing locked')
  assert.equal(v.settings.env.GH_TOKEN, SECRET, 'read with no window')
  assert.deepEqual(v.settings.allowHeadless, ['env:GH_TOKEN'])
  // a new value saved with a window open stays plain too
  const win = await wrapper(rig)
  await rig.rpc('settingsSet', { env: { GH_TOKEN: 'ghp_fake_headless_two' } })
  assert.equal(item(), 'ghp_fake_headless_two')
  // taken out: wrapped again
  await rig.rpc('settingsSet', { allowHeadless: [] })
  await until(() => item().startsWith('v10:') && fake('unwrap', item().slice(4)) === 'ghp_fake_headless_two', 'wrapped again')
  assert.equal((await rig.rpc('stateOwn')).settings.allowHeadless, undefined)
  win.ws.close()
  assert.ok(AGENT_SETTINGS_NO.has('allowHeadless') && REMOTE_KEYS.test('allowHeadless'), "the user's alone: no agent, no remote page changes it")
})

// keychain.ts keySweep: a key's file still in plain text as the daemon starts goes into the Keychain then (not at its
// first read), removed once the Keychain reads it back; one that can't: in the view and laki doctor by name, file and
// why (never its value), Settings › Security's Try again (keySweep: the user's, never an agent's) moves it later
test('key files in plain text: moved into the Keychain as the daemon starts; one it refuses named (never its value), Try again moves it', async t => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1' } })
  writeFileSync(join(rig.home, 'bin', 'security'), SECURITY, { mode: 0o755 })
  await rig.stop()
  const KEY = 'sk-or-fake-plain-key', EP = 'fake-endpoint-key'
  writeFileSync(join(rig.data, 'ai-key'), `${KEY}\n`, { mode: 0o600 })
  writeFileSync(join(rig.data, 'ai-endpoint-key'), `${EP}\n`, { mode: 0o600 })
  writeFileSync(join(rig.data, 'telegram-token'), 'fake-line-one\nfake-line-two\n', { mode: 0o600 }) // two lines: security -i takes one
  writeFileSync(join(rig.home, 'security-fails'), '')
  await rig.start()
  const v = await rig.rpc('stateOwn')
  assert.deepEqual(v.secretsLeft.map((k: any) => [k.name, k.file, k.why]).sort(), [['endpoint', 'ai-endpoint-key', 'not asked: the Keychain refused one before it'], ['openrouter', 'ai-key', "the Keychain didn't take it"], ['telegram', 'telegram-token', 'it has more than one line']])
  assert.match(doctorText(doctorRows(await rig.rpc('doctor'))), /3 keys in plain text, not in the Keychain: .*ai-key \(the Keychain didn't take it\)[^]*fix: Settings › Security: Try again/)
  assert.ok(existsSync(join(rig.data, 'ai-key')), 'kept while the Keychain refuses it')
  // the Keychain back: Try again moves them; the file gone only once it's there
  rmSync(join(rig.home, 'security-fails'))
  const r = await rig.rpc('keySweep', {})
  assert.deepEqual(r.left.map((k: any) => k.name), ['telegram'])
  assert.equal(existsSync(join(rig.data, 'ai-key')), false)
  assert.equal(existsSync(join(rig.data, 'ai-endpoint-key')), false)
  assert.equal(readFileSync(join(rig.home, 'keychain', 'Laki AI__openrouter'), 'utf8'), KEY)
  assert.deepEqual((await rig.rpc('stateOwn')).secretsLeft.map((k: any) => k.name), ['telegram'])
  for (const said of [JSON.stringify(await rig.rpc('stateOwn')), JSON.stringify(await rig.rpc('doctor')), rig.out]) for (const s of [KEY, EP, 'fake-line-one']) assert.equal(said.includes(s), false, 'never a value')
})

// R27: secrets.ts keep() names a kept secret in the state only once keychain.ts has its value stored; a store that fails
// (the Keychain refuses, then the disk) leaves both the state and the value in memory as they were
test("a laki secret kept for next time: named only once its value is stored; a store that fails keeps the one before, and the ask open", async t => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1' } })
  writeFileSync(join(rig.home, 'bin', 'security'), SECURITY, { mode: 0o755 })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const app = await connect(rig)
  t.after(() => app.ws.close())
  let go = () => {}
  const wraps: string[] = []
  app.ws.on('message', raw => (m => m.ev === 'kcWrap' && (wraps.push(m.op), (go = () => void app.call('kcWrapped', { req: m.req, value: fake(m.op, m.value) }))))(JSON.parse(String(raw))))
  await app.call('kcWrapper', { on: true })
  const ask = async () => {
    const asked = rig.rpc('secretAsk', { label: 'Stripe key', from: { tab: tab.id } }) as Promise<{ path: string }>
    return { asked, id: (await until(async () => (await rig.tab(ws.id)).secret, 'the card')).id }
  }
  const kept = async () => (await rig.rpc('stateOwn')).secretsKept as { at: number }[] | undefined
  const one = await ask()
  let given = false
  const give = rig.rpc('secretGive', { id: one.id, value: 'fake-secret-one', keep: 'project' }).then(() => (given = true))
  await until(() => wraps.length, 'the app asked to wrap it')
  assert.equal(await kept(), undefined, 'not named while its value is in memory only')
  assert.equal(given, false, 'nor given yet')
  go()
  await give
  assert.equal(readFileSync((await one.asked).path, 'utf8'), 'fake-secret-one')
  const was = (await kept())!
  assert.equal(was.length, 1)
  // another value in its place: the Keychain refuses it and its folder can't be written
  const two = await ask()
  writeFileSync(join(rig.home, 'security-fails'), '')
  chmodSync(join(rig.data, 'secrets'), 0o500)
  const no = assert.rejects(rig.rpc('secretGive', { id: two.id, value: 'fake-secret-two', keep: 'project' }), /EACCES|permission/)
  await until(() => wraps.length > 1, 'its wrap')
  go()
  await no.finally(() => chmodSync(join(rig.data, 'secrets'), 0o700))
  assert.deepEqual(await kept(), was, 'the state as it was')
  // the ask still waits, and the one kept before is what it gives
  await rig.rpc('secretGive', { id: two.id, saved: true })
  assert.equal(readFileSync((await two.asked).path, 'utf8'), 'fake-secret-one')
  assert.ok(!rig.out.includes('fake-secret'), 'in no log')
})

test("R365: a bot's vault secret says why it has no value: none here (a restore on another Mac says so once), locked with no window, no answer; saved again: nothing", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1', LAKI_AI_API: or.url } })
  writeFileSync(join(rig.home, 'bin', 'security'), SECURITY, { mode: 0o755 })
  let app = await wrapper(rig)
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Keeper' })
  const save = () => rig.rpc('botVaultSet', { id: bot.id, name: 'GH_TOKEN', note: 'repos', sites: ['api.github.com'], value: 'fake-vault-value' })
  await save()
  const file = join(rig.home, 'keychain', `Laki AI__bot:${bot.id}:GH_TOKEN`)
  const item = () => readFileSync(file, 'utf8')
  await until(() => item().startsWith('v10:'), 'wrapped')
  const state = async () => (await rig.rpc('botVault', { id: bot.id })).secrets[0].state
  assert.equal(await state(), undefined)
  // wrapped, and no window
  await restartAlone(rig, app)
  assert.equal(await state(), 'locked')
  // no answer
  writeFileSync(join(rig.home, 'security-fails'), '')
  await rig.stop(), await rig.start()
  assert.equal(await state(), 'unknown')
  rmSync(join(rig.home, 'security-fails'))
  // a backup, put back where its item isn't: one notice, the window's page, its tool's words
  const out = join(rig.home, 'b.tgz')
  await rig.rpc('dataBackup', { file: out })
  await rig.rpc('dataRestore', { file: out, force: true })
  await until(() => !existsSync(join(rig.data, 'daemon.lock')), 'restored')
  rmSync(file)
  await rig.start()
  app = await wrapper(rig)
  const told: any = await seen(app, (e: any) => e.ev === 'notice' && /on this Mac$/.test(e.title), 'said')
  assert.deepEqual([told.title, told.text], ["1 bot secret isn't on this Mac", 'Secrets never go in a backup. Keeper: GH_TOKEN'])
  await app.call('alertAnswer', { id: told.id, choice: 'Enter them' })
  assert.equal((await seen(app, (e: any) => e.ev === 'ui' && e.do === 'link', 'its Vault') as any).link, `laki://bots/${bot.id}?tab=vault`)
  assert.equal(await state(), 'missing')
  const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
  or.answers.push(call('laki_bot_vault', {}), call('laki_bot_http', { url: 'https://api.github.com/user', headers: { authorization: 'Bearer {{vault:GH_TOKEN}}' } }), reply({ content: 'No.' }))
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('botAsk', { id: bot.id, text: 'who am I?' })
  await until(() => or.hits.length === 3, 'its tools called')
  assert.match(JSON.stringify(or.hits[2].body.messages), /GH_TOKEN has no value on this Mac \(its secrets never go in a backup\): ask the user for it \(laki_bot_vault_ask\)/)
  await save()
  assert.equal(await state(), undefined)
  // the next start: nothing more said
  await restartAlone(rig, app)
  app = await wrapper(rig)
  await rig.rpc('ping')
  assert.ok(!app.events.some((e: any) => e.ev === 'notice' && /on this Mac$/.test(e.title)))
  app.ws.close()
})
