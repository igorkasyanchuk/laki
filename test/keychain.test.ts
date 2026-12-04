// keychain.ts with no window to unwrap: a wrapped secret is named in the view (secretsLocked, names only, never its
// value), a scheduled task that runs then says so in daemon.log and in a notice the next window gets; one you let be
// read with Laki closed (settings.allowHeadless) is kept plain in the Keychain and read with no window, wrapped again
// once taken out. Through the daemon, on the fake security (test/fakes/keychain-security, LAKI_KEYCHAIN=1)
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { AGENT_SETTINGS_NO, REMOTE_KEYS } from '../src/daemon/gates.ts'
import { connect, fresh, until } from './helpers.ts'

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
