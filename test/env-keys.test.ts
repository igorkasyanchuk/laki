// Secret values out of state.json (daemon/envKeys.ts): Settings' env, a profile's, a project's, the phone push's URL,
// in the Keychain (test/fakes/keychain-security, LAKI_KEYCHAIN=1) or 0600 files of their own; tabs still get them; an
// old state.json migrates
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { connect, fresh, until } from './helpers.ts'

const SECURITY = readFileSync(new URL('./fakes/keychain-security', import.meta.url), 'utf8')
const SECRETS = ['ghp_fake_secret_one', 'proj_fake_secret_two', 'profile_fake_secret_three', 'push_fake_token_four']
const onDisk = (data: string) =>
  readdirSync(data)
    .filter(f => f.startsWith('state.json'))
    .map(f => readFileSync(join(data, f), 'utf8'))
    .join('\n')
const echoed = async (rig: Awaited<ReturnType<typeof fresh>>, ws: string, line: string) => {
  const sh = await rig.rpc('tabNew', { ws })
  await rig.rpc('send', { target: sh.id, text: 'echo "[$GH_TOKEN|$API_KEY]"' })
  await until(async () => (await rig.screen(sh.id)).includes(line), `a tab with ${line}`)
}

test('secret values in Settings, a profile, a project and the push URL: in the Keychain, only their names in state.json; tabs get them; removed with their names', async t => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1' } })
  writeFileSync(join(rig.home, 'bin', 'security'), SECURITY, { mode: 0o755 })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', {
    env: { GH_TOKEN: SECRETS[0], PLAIN_NAME: 'plain-value' },
    presets: [{ name: 'tests', agent: 'command', cmd: 'exec cat', env: { OTHER_SECRET: SECRETS[2] } }],
    webhook: { url: `https://ntfy.example.com/laki-topic?auth=${SECRETS[3]}`, format: 'ntfy', answer: true, replyTopic: 'r1' },
  })
  await rig.rpc('projectSet', { id: p.id, config: { env: { API_KEY: SECRETS[1] } } })
  const disk = JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8'))
  for (const s of SECRETS) assert.ok(!onDisk(rig.data).includes(s), `${s} is not in state.json`)
  assert.equal(disk.settings.env.GH_TOKEN, null, 'its name stays')
  assert.equal(disk.settings.env.PLAIN_NAME, 'plain-value', 'a plain one stays as it is')
  assert.equal(disk.projects[0].config.env.API_KEY, null)
  assert.equal(disk.settings.presets[0].env.OTHER_SECRET, null)
  assert.equal(disk.settings.webhook.url, null)
  assert.equal(readFileSync(join(rig.home, 'keychain', 'Laki AI__env:GH_TOKEN'), 'utf8'), SECRETS[0])
  assert.equal(readFileSync(join(rig.home, 'keychain', `Laki AI__env:project:${p.id}:API_KEY`), 'utf8'), SECRETS[1])
  const log = readFileSync(rig.env.FAKE_LOG, 'utf8')
  for (const s of SECRETS) assert.ok(!log.includes(s), `${s} on no command line`)
  // a tab gets them, now and after a restart (read back from the Keychain)
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'tests' })
  await echoed(rig, ws.id, `[${SECRETS[0]}|${SECRETS[1]}]`)
  // twice: the first start after it was written (the values null in state.json from then on) and one more
  for (const _ of [1, 2]) {
    await rig.stop()
    await rig.start()
    const hook = (await rig.rpc('stateOwn')).settings.webhook
    assert.equal(hook.answer, true, "the push's answers stay on: its URL read back before it's checked")
    assert.equal(hook.answerOff, undefined)
  }
  await echoed(rig, ws.id, `[${SECRETS[0]}|${SECRETS[1]}]`)
  assert.match(await rig.rpc('diagnostics'), /env:GH_TOKEN in Keychain/)
  for (const s of SECRETS) assert.ok(!onDisk(rig.data).includes(s), `${s} still not in state.json after a restart`)
  const daemonLog = rig.out
  for (const s of SECRETS) assert.ok(!daemonLog.includes(s), `${s} in no log`)
  // laki backup: the archive's state.json has the names, not the values; its manifest says where they are
  const tgz = join(rig.home, 'b.tgz')
  const { manifest } = await rig.rpc('dataBackup', { file: tgz })
  assert.ok(manifest.secrets.names.includes('env:GH_TOKEN'))
  assert.match(manifest.secrets.note, /Keychain/)
  const out = mkdtempSync(join(rig.home, 'x-'))
  execFileSync('tar', ['-xzf', tgz, '-C', out])
  for (const s of SECRETS) assert.ok(!readFileSync(join(out, 'state.json'), 'utf8').includes(s), `${s} not in the backup`)
  // a changed value replaces it; a removed name takes its value with it
  await rig.rpc('settingsSet', { env: { GH_TOKEN: 'ghp_fake_changed' } })
  assert.equal(readFileSync(join(rig.home, 'keychain', 'Laki AI__env:GH_TOKEN'), 'utf8'), 'ghp_fake_changed')
  await rig.rpc('settingsSet', { env: {} })
  assert.throws(() => statSync(join(rig.home, 'keychain', 'Laki AI__env:GH_TOKEN')))
})

test('an old state.json with secret values migrates: into the Keychain, out of state.json and its backups; without the Keychain, 0600 files of their own', async t => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1' } })
  writeFileSync(join(rig.home, 'bin', 'security'), SECURITY, { mode: 0o755 })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  await rig.stop()
  // as Laki before it wrote them (state v1): the values in state.json
  const file = join(rig.data, 'state.json')
  const old = JSON.parse(readFileSync(file, 'utf8'))
  old.v = 1
  old.settings = { ...old.settings, env: { GH_TOKEN: SECRETS[0] } }
  old.projects[0].config = { env: { API_KEY: SECRETS[1] } }
  writeFileSync(file, JSON.stringify(old, null, 2), { mode: 0o600 })
  await rig.start()
  await until(() => !onDisk(rig.data).includes(SECRETS[0]), 'state.json and its backups without the value')
  assert.ok(!onDisk(rig.data).includes(SECRETS[1]))
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).v, 2)
  assert.equal(readFileSync(join(rig.home, 'keychain', 'Laki AI__env:GH_TOKEN'), 'utf8'), SECRETS[0])
  await echoed(rig, ws.id, `[${SECRETS[0]}|${SECRETS[1]}]`)

  // the Keychain off (a test's daemon without LAKI_KEYCHAIN): each value a 0600 file in <data>/env-keys
  const plain = await fresh(t)
  await plain.rpc('settingsSet', { env: { GH_TOKEN: SECRETS[0] } })
  assert.ok(!onDisk(plain.data).includes(SECRETS[0]))
  const files = readdirSync(join(plain.data, 'env-keys')).map(f => join(plain.data, 'env-keys', f))
  assert.deepEqual(files.map(f => readFileSync(f, 'utf8').trim()), [SECRETS[0]])
  assert.equal(statSync(files[0]).mode & 0o777, 0o600)
})

test("a value with a line break never goes to security -i (its next line would run as another command): kept in its 0600 file; extensions' secrets move into the Keychain", async t => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1' } })
  writeFileSync(join(rig.home, 'bin', 'security'), SECURITY, { mode: 0o755 })
  const two = 'x\nadd-generic-password -s injected -a evil -w 1'
  await rig.rpc('settingsSet', { env: { PRIVATE_KEY: two } })
  assert.throws(() => statSync(join(rig.home, 'keychain', 'injected__evil')), 'its second line never ran')
  assert.throws(() => statSync(join(rig.home, 'keychain', 'Laki AI__env:PRIVATE_KEY')), 'not in the Keychain')
  assert.ok(!readFileSync(rig.env.FAKE_LOG, 'utf8').includes('-i'), 'security -i never called for it')
  assert.ok(!onDisk(rig.data).includes('add-generic-password'), 'not in state.json either')
  const kept = readdirSync(join(rig.data, 'env-keys')).map(f => readFileSync(join(rig.data, 'env-keys', f), 'utf8'))
  assert.deepEqual(kept, [`${two}\n`], 'its own 0600 file has it whole')
  assert.match(await rig.rpc('diagnostics'), /env:PRIVATE_KEY in file \(the Keychain didn't take it\)/)

  // an extension's secret settings: one Keychain item, an old widget-secrets.json moved in at its first read
  const d = join(rig.data, 'widgets', 'sec')
  mkdirSync(d, { recursive: true })
  writeFileSync(join(d, 'widget.json'), JSON.stringify({ name: 'Sec', config: { apiToken: { type: 'secret' } }, fetch: 'echo {}', sample: {} }))
  writeFileSync(join(d, 'widget.html'), '<template preview>hi</template>')
  const file = join(rig.data, 'widget-secrets.json')
  await rig.stop() // an older Laki's file, there as this one starts
  writeFileSync(file, JSON.stringify({ old: { token: 'fake-old-widget-secret' } }), { mode: 0o600 })
  await rig.start()
  await rig.rpc('widgetSet', { id: 'sec', config: { apiToken: 'fake-new-widget-secret' } })
  assert.equal(existsSync(file), false, 'the file moved into the Keychain')
  assert.deepEqual(JSON.parse(readFileSync(join(rig.home, 'keychain', 'Laki AI__widget-secrets'), 'utf8')), { old: { token: 'fake-old-widget-secret' }, sec: { apiToken: 'fake-new-widget-secret' } })
  assert.ok(!readFileSync(rig.env.FAKE_LOG, 'utf8').includes('fake-new-widget-secret'), 'on no command line')
  // the Keychain not answering as Laki starts: a save refused, not written over the others' (they'd be gone)
  await rig.stop()
  writeFileSync(join(rig.home, 'security-fails'), '')
  await rig.start()
  await assert.rejects(rig.rpc('widgetSet', { id: 'sec', config: { apiToken: 'fake-third-widget-secret' } }), /the Keychain didn't answer/)
  rmSync(join(rig.home, 'security-fails'))
  assert.deepEqual(JSON.parse(readFileSync(join(rig.home, 'keychain', 'Laki AI__widget-secrets'), 'utf8')), { old: { token: 'fake-old-widget-secret' }, sec: { apiToken: 'fake-new-widget-secret' } }, 'every one kept')
})

test('a secret by its value (DATABASE_URL with a password) leaves state.json too; one the Keychain did not give at start is read again once it answers', async t => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1', LAKI_KEYCHAIN_RETRY_MS: '1', LAKI_ENV_AGAIN_MS: '1' } })
  writeFileSync(join(rig.home, 'bin', 'security'), SECURITY, { mode: 0o755 })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const db = 'postgres://app:fake_db_pass@db.example.com:5432/app'
  await rig.rpc('settingsSet', { env: { DATABASE_URL: db, GH_TOKEN: SECRETS[0], HOME_URL: 'https://example.com/a@b', PLAIN_NAME: 'plain-value' } })
  const disk = () => JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).settings.env
  assert.deepEqual(disk(), { DATABASE_URL: null, GH_TOKEN: null, HOME_URL: 'https://example.com/a@b', PLAIN_NAME: 'plain-value' })
  assert.ok(!onDisk(rig.data).includes('fake_db_pass'))
  assert.equal(readFileSync(join(rig.home, 'keychain', 'Laki AI__env:DATABASE_URL'), 'utf8'), db)
  // the Keychain doesn't answer as Laki starts (locked): the names kept, the values missing, said in the view
  await rig.stop()
  writeFileSync(join(rig.home, 'security-fails'), '')
  await rig.start()
  assert.equal((await rig.rpc('state')).envUnread, 2)
  assert.deepEqual(disk(), { DATABASE_URL: null, GH_TOKEN: null, HOME_URL: 'https://example.com/a@b', PLAIN_NAME: 'plain-value' }, 'never wiped while unread')
  assert.equal(readFileSync(join(rig.home, 'keychain', 'Laki AI__env:DATABASE_URL'), 'utf8'), db, 'nor removed from the store')
  // it answers again: a window that connects gets them read back, and tabs have them
  rmSync(join(rig.home, 'security-fails'))
  await rig.connect()
  await until(async () => (await rig.rpc('state')).envUnread === undefined, 'read again')
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const sh = await rig.rpc('tabNew', { ws: ws.id })
  await rig.rpc('send', { target: sh.id, text: 'echo "[$GH_TOKEN|$DATABASE_URL]"' })
  await until(async () => (await rig.screen(sh.id)).includes(`[${SECRETS[0]}|${db}]`), 'a tab with both')
  assert.ok(!onDisk(rig.data).includes('fake_db_pass'), 'still not in state.json')
})

test("the Keychain gives secrets after Laki started: tabs started without them say so (staleSecrets) and Restart gives them; a shared MCP server started without its own starts again with it", async t => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1', LAKI_KEYCHAIN_RETRY_MS: '1', LAKI_ENV_AGAIN_MS: '1' } })
  writeFileSync(join(rig.home, 'bin', 'security'), SECURITY, { mode: 0o755 })
  const server = join(rig.home, 'mcp.cjs')
  const starts = join(rig.home, 'starts.txt')
  // a stdio MCP server: each start a line saying whether it has its token (never the value)
  writeFileSync(server, `require('fs').appendFileSync(process.argv[2], (process.env.MCP_TOKEN ? 'with' : 'without') + '\\n'); let b = ''
process.stdin.on('data', d => { b += d; let i; while ((i = b.indexOf('\\n')) >= 0) { const m = JSON.parse(b.slice(0, i)); b = b.slice(i + 1)
  if (m.id !== undefined) process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: m.method === 'initialize' ? { protocolVersion: '2025-03-26', capabilities: { tools: {} }, serverInfo: { name: 's', version: '1' } } : { tools: [] } }) + '\\n') } })`)
  writeFileSync(starts, '')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { env: { GH_TOKEN: SECRETS[0] }, mcp: [{ name: 'tok', command: process.execPath, args: [server, starts], env: { MCP_TOKEN: 'mcp_fake_secret_five' }, shared: true }] })
  await rig.stop()
  writeFileSync(join(rig.home, 'security-fails'), '')
  await rig.start()
  assert.equal((await rig.rpc('state')).envUnread, 2)
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const sh = await rig.rpc('tabNew', { ws: ws.id })
  const run = await until(() => rig.fakeLog().filter(l => l.bin === 'claude' && l.args.includes('--mcp-config')).at(-1), 'claude up')
  const tok = JSON.parse(readFileSync(run.args[run.args.indexOf('--mcp-config') + 1], 'utf8')).mcpServers.tok
  const init = await fetch(tok.url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', authorization: tok.headers.Authorization }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } } }) })
  assert.equal(init.status, 200)
  await until(() => readFileSync(starts, 'utf8') === 'without\n', 'started without its token')
  const view = async () => (await rig.rpc('state')).tabs as { id: string; staleSecrets?: true }[]
  assert.ok(!(await view()).some(x => x.staleSecrets), 'none stale while the Keychain gave nothing')
  // the Keychain answers: the server again at once, with it; both tabs say Restart
  rmSync(join(rig.home, 'security-fails'))
  await rig.connect()
  await until(async () => (await rig.rpc('state')).envUnread === undefined, 'read again')
  await until(() => readFileSync(starts, 'utf8') === 'without\nwith\n', 'the shared server started again with its token')
  const agent = await rig.tab(ws.id)
  assert.deepEqual((await view()).filter(x => x.staleSecrets).map(x => x.id).sort(), [agent.id, sh.id].sort())
  assert.ok(!rig.out.includes('mcp_fake_secret_five') && !rig.out.includes(SECRETS[0]), 'never in the log')
  await rig.rpc('secretsRestart', { tab: sh.id })
  assert.ok(!(await view()).find(x => x.id === sh.id)!.staleSecrets, 'started again: not stale')
  await rig.rpc('send', { target: sh.id, text: 'echo "[$GH_TOKEN]"' })
  await until(async () => (await rig.screen(sh.id)).includes(`[${SECRETS[0]}]`), 'the restarted shell has it')
  assert.ok((await view()).find(x => x.id === agent.id)!.staleSecrets, 'the agent still says so')
})

test("kcWarm: a start asks the Keychain for its values together (KC_AT_ONCE at a time, async), not one sync spawn each", async t => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1' } })
  writeFileSync(join(rig.home, 'bin', 'security'), SECURITY, { mode: 0o755 })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { env: { GH_TOKEN: SECRETS[0], OTHER_TOKEN: SECRETS[2] } })
  await rig.rpc('projectSet', { id: p.id, config: { env: { API_KEY: SECRETS[1] } } })
  await rig.stop()
  writeFileSync(join(rig.home, 'security-slow'), '300')
  writeFileSync(rig.env.FAKE_LOG, '')
  await rig.start()
  const log = readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n')
  const first = log.findIndex(l => l.startsWith('security found '))
  assert.ok(log.slice(0, first).filter(l => /^security find-generic-password .*-a env:/.test(l)).length >= 3, `asked together: ${log.join(' / ')}`)
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await echoed(rig, ws.id, `[${SECRETS[0]}|${SECRETS[1]}]`)
})

test("the app's window wraps the Keychain's values (keychain.ts): the item holds the wrapped one, a tab still gets the secret; with no window, plain, and diagnostics say so", async t => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1' } })
  writeFileSync(join(rig.home, 'bin', 'security'), SECURITY, { mode: 0o755 })
  const item = join(rig.home, 'keychain', 'Laki AI__env:GH_TOKEN')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  // no window wraps: plain, as before
  await rig.rpc('settingsSet', { env: { GH_TOKEN: SECRETS[0] } })
  assert.equal(readFileSync(item, 'utf8'), SECRETS[0])
  assert.match(await rig.rpc('diagnostics'), /not wrapped: no Laki window that can/)
  // a window that wraps (a fake of main's safeStorage: the text reversed, in base64)
  const fake = (op: string, v: string) => (op === 'wrap' ? Buffer.from([...v].reverse().join('')).toString('base64') : [...Buffer.from(v, 'base64').toString()].reverse().join(''))
  const wrapper = async () => {
    const app = await connect(rig)
    app.ws.on('message', raw => {
      const m = JSON.parse(String(raw))
      if (m.ev === 'kcWrap') void app.call('kcWrapped', { req: m.req, value: fake(m.op, m.value) })
    })
    assert.equal((await app.call('kcWrapper', {})).keychain, true, 'asked first: this daemon keeps values in the Keychain (the window asks main only then)')
    assert.deepEqual(await app.call('kcWrapper', { on: true }), { on: true, keychain: true })
    return app
  }
  await wrapper()
  // the plain one is wrapped now, and a new value goes in wrapped
  await until(() => readFileSync(item, 'utf8').startsWith('v10:'), 'the plain one wrapped')
  assert.ok(!readFileSync(item, 'utf8').includes(SECRETS[0]))
  assert.equal(fake('unwrap', readFileSync(item, 'utf8').slice(4)), SECRETS[0])
  await rig.rpc('settingsSet', { env: { GH_TOKEN: 'ghp_fake_rewrapped' } })
  await until(() => (v => v.startsWith('v10:') && fake('unwrap', v.slice(4)) === 'ghp_fake_rewrapped')(readFileSync(item, 'utf8')), 'the new one wrapped')
  assert.match(await rig.rpc('diagnostics'), /wrapped by the app.*env:GH_TOKEN in Keychain \(wrapped\)/)
  // read back as it was: after a restart, once a window unwraps it, a tab gets the secret
  await rig.stop()
  await rig.start()
  await wrapper()
  await until(async () => /env:GH_TOKEN in Keychain \(wrapped\)/.test(await rig.rpc('diagnostics')), 'unwrapped')
  await echoed(rig, ws.id, '[ghp_fake_rewrapped|]')
  // not an app window: refused
  const { port, token } = rig.info()
  const r = await fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ method: 'kcWrapper', params: { on: true } }) }).then(x => x.json())
  assert.match(String(r.error), /only Laki's window/)
  for (const s of [SECRETS[0], 'ghp_fake_rewrapped']) assert.ok(!rig.out.includes(s), 'in no log')
})

test("a key you save with the app's window open (Laki AI's, keychain.ts keyWriteSafe) is wrapped first: no Keychain write ever has it plain", async t => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1' } })
  // the fake, behind a shim that keeps every security -i's stdin (where a write's value is)
  writeFileSync(join(rig.home, 'bin', 'security-real'), SECURITY, { mode: 0o755 })
  writeFileSync(join(rig.home, 'bin', 'security'), `#!/bin/sh\nif [ "$1" = "-i" ]; then tee -a "$HOME/kc-writes" | "$HOME/bin/security-real" "$@"; else exec "$HOME/bin/security-real" "$@"; fi\n`, { mode: 0o755 })
  const fake = (op: string, v: string) => (op === 'wrap' ? Buffer.from([...v].reverse().join('')).toString('base64') : [...Buffer.from(v, 'base64').toString()].reverse().join(''))
  const app = await connect(rig)
  app.ws.on('message', raw => (m => m.ev === 'kcWrap' && void app.call('kcWrapped', { req: m.req, value: fake(m.op, m.value) }))(JSON.parse(String(raw))))
  await app.call('kcWrapper', { on: true })
  const key = 'sk-or-v1-fake-wrapped-first'
  assert.deepEqual(await rig.rpc('aiKey', { key }), { key: true })
  await rig.rpc('aiEndpointKey', { key: 'fake-endpoint-key-2' })
  const writes = readFileSync(join(rig.home, 'kc-writes'), 'utf8')
  for (const k of [key, 'fake-endpoint-key-2']) assert.ok(!writes.includes(k), `${k} never written plain`)
  const item = readFileSync(join(rig.home, 'keychain', 'Laki AI__openrouter'), 'utf8')
  assert.equal(fake('unwrap', item.replace(/^v10:/, '')), key)
  assert.equal((await rig.rpc('aiState')).key, true, 'read as itself')
  assert.match(await rig.rpc('diagnostics'), /openrouter in Keychain \(wrapped\)/)
  // no window that wraps: plain, as before
  app.ws.close()
  await until(async () => !/wrapped by the app/.test(await rig.rpc('diagnostics')), 'the window gone')
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake-plain-now' })
  assert.equal(readFileSync(join(rig.home, 'keychain', 'Laki AI__openrouter'), 'utf8'), 'sk-or-v1-fake-plain-now')
})

test("a daemon that keeps no value in the Keychain (a test world, another data folder) says so: the window never asks main's safeStorage there (macOS's Keychain dialog in a home with no login keychain)", async t => {
  const rig = await fresh(t)
  const app = await connect(rig)
  assert.deepEqual(await app.call('kcWrapper', {}), { on: false, keychain: false })
})

test("S14: a stable address's end-to-end secret (state.remote.e2e): in the Keychain, null in state.json and its dated copies; the same after a restart; gone with remote access", async t => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1' } })
  writeFileSync(join(rig.home, 'bin', 'security'), SECURITY, { mode: 0o755 })
  // My domain on the fake cloudflared's named tunnel (remote-access.test.ts' named)
  symlinkSync(join(import.meta.dirname, 'cloudflared'), join(rig.home, 'bin/cloudflared'))
  mkdirSync(join(rig.home, '.cloudflared'), { recursive: true })
  writeFileSync(join(rig.home, '.cloudflared', 'cert.pem'), 'a certificate')
  writeFileSync(join(rig.home, '.cloudflared', '6f1e0c1a-0000-4000-8000-000000000001.json'), '{}')
  await rig.rpc('settingsSet', { tunnel: { name: 'laki', domain: 'example.dev' } })
  const kOf = (link?: string) => /[#&]k=([^&]+)/.exec(link ?? '')?.[1]
  const on = await rig.rpc('remoteStart', { hours: 4, host: '' })
  const secret = Buffer.from(kOf(on.link)!, 'base64url').toString('base64')
  const item = join(rig.home, 'keychain', 'Laki AI__remote:e2e')
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).remote
  await until(() => saved()?.url === 'https://laki.example.dev', 'kept in state.json')
  assert.equal(saved().e2e, null, 'its name only')
  assert.equal(readFileSync(item, 'utf8'), secret)
  assert.ok(!onDisk(rig.data).includes(secret))
  // a dated copy from before (the secret in clear): scrubbed as Laki starts
  await rig.stop()
  const old = JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8'))
  old.remote.e2e = secret
  writeFileSync(join(rig.data, 'state.json.bak-2026-01-01'), JSON.stringify(old, null, 2), { mode: 0o600 })
  writeFileSync(join(rig.data, 'state.json'), JSON.stringify(old, null, 2), { mode: 0o600 })
  await rig.start()
  await until(() => !onDisk(rig.data).includes(secret), 'out of state.json and its copies')
  assert.equal(JSON.parse(readFileSync(join(rig.data, 'state.json.bak-2026-01-01'), 'utf8')).remote.e2e, null)
  await until(async () => (r => r?.url === 'https://laki.example.dev' && !r.down)((await rig.rpc('stateOwn')).remote), 'back at its address')
  assert.equal(kOf((await rig.rpc('stateOwn')).remote.link), kOf(on.link), 'the same secret: its page reconnects')
  assert.ok(!rig.out.includes(secret), 'in no log')
  // stopped: state.remote goes, the secret with it
  await rig.rpc('remoteStop')
  await until(() => !existsSync(item), 'out of the Keychain')
  assert.equal(saved(), undefined)
})

test("a secret you save in Settings' or a project's env with the app's window open (envKeys.ts envPreWrap) is wrapped first: no Keychain write ever has it plain; saves keep their order", async t => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1' } })
  writeFileSync(join(rig.home, 'bin', 'security-real'), SECURITY, { mode: 0o755 })
  writeFileSync(join(rig.home, 'bin', 'security'), `#!/bin/sh\nif [ "$1" = "-i" ]; then tee -a "$HOME/kc-writes" | "$HOME/bin/security-real" "$@"; else exec "$HOME/bin/security-real" "$@"; fi\n`, { mode: 0o755 })
  const fake = (op: string, v: string) => (op === 'wrap' ? Buffer.from([...v].reverse().join('')).toString('base64') : [...Buffer.from(v, 'base64').toString()].reverse().join(''))
  const app = await connect(rig)
  app.ws.on('message', raw => (m => m.ev === 'kcWrap' && void app.call('kcWrapped', { req: m.req, value: fake(m.op, m.value) }))(JSON.parse(String(raw))))
  await app.call('kcWrapper', { on: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  // two saves at once: the first (a secret, waiting on its wrap) lands first, the second after it
  await Promise.all([rig.rpc('settingsSet', { env: { GH_TOKEN: 'ghp_fake_prewrapped_one' }, notifySound: 'Glass' }), rig.rpc('settingsSet', { notifySound: 'Ping' })])
  await rig.rpc('projectSet', { id: p.id, config: { env: { API_KEY: 'fake-project-prewrapped' } } })
  const writes = readFileSync(join(rig.home, 'kc-writes'), 'utf8')
  for (const k of ['ghp_fake_prewrapped_one', 'fake-project-prewrapped']) assert.ok(!writes.includes(k), `${k} never written plain`)
  const item = (n: string) => readFileSync(join(rig.home, 'keychain', `Laki AI__${n}`), 'utf8')
  assert.equal(fake('unwrap', item('env:GH_TOKEN').replace(/^v10:/, '')), 'ghp_fake_prewrapped_one')
  assert.equal(fake('unwrap', item(`env:project:${p.id}:API_KEY`).replace(/^v10:/, '')), 'fake-project-prewrapped')
  const s = await rig.rpc('state')
  assert.equal(s.settings.notifySound, 'Ping', 'the later save stands')
  assert.ok(!readFileSync(join(rig.data, 'state.json'), 'utf8').includes('prewrapped'), 'state.json has their names only')
})

// Settings › General › Outbound proxy with a password (http://user:password@host:port): the whole value in the key store
// (envKeys.ts' proxy:out), null in state.json and the dated backups; after a restart Laki's requests still go through it
// with the password (the fake proxy sees Proxy-Authorization); cleared: gone from the store
test('outbound proxy with a password: kept out of state.json and its backups, through the proxy after a restart', async t => {
  const rig = await fresh(t)
  const seen: string[] = []
  const proxy = net.createServer(c => c.once('data', d => (seen.push(d.toString('latin1')), c.end('HTTP/1.1 403 Forbidden\r\n\r\n'))))
  const port = await new Promise<number>(r => proxy.listen(0, '127.0.0.1', () => r((proxy.address() as net.AddressInfo).port)))
  t.after(() => proxy.close())
  await rig.rpc('settingsSet', { outProxy: `http://u:fake-secret@127.0.0.1:${port}` })
  assert.ok(!onDisk(rig.data).includes('fake-secret'), 'not in state.json')
  assert.equal(JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).settings.outProxy, null)
  for (const _ of [1, 2]) {
    await rig.stop()
    await rig.start()
  }
  assert.ok(readdirSync(rig.data).some(f => /^state\.json\.bak-\d{4}-/.test(f)), 'a dated backup')
  assert.ok(!onDisk(rig.data).includes('fake-secret'), 'nor in a dated backup')
  await rig.rpc('webhookTest', { url: 'https://far.example.invalid/laki', format: 'ntfy' }).catch(() => {}) // the proxy refuses it
  const head = await until(() => seen.find(h => h.startsWith('CONNECT far.example.invalid:443')), 'the push through the proxy')
  assert.equal(Buffer.from(/^Proxy-Authorization: Basic (.+)$/im.exec(head!)![1].trim(), 'base64').toString(), 'u:fake-secret')
  // cleared: gone from the store too
  await rig.rpc('settingsSet', { outProxy: '' })
  assert.ok(!readdirSync(join(rig.data, 'env-keys')).length, 'its stored value gone')
  // the store doesn't give it back as Laki starts (its file gone): its requests fail and say so, never direct
  await rig.rpc('settingsSet', { outProxy: `http://u:fake-secret@127.0.0.1:${port}` })
  await rig.stop()
  for (const f of readdirSync(join(rig.data, 'env-keys'))) rmSync(join(rig.data, 'env-keys', f))
  await rig.start()
  const n = seen.length
  const r = await rig.rpc('webhookTest', { url: 'https://far.example.invalid/laki', format: 'ntfy' }).then(x => JSON.stringify(x), e => (e as Error).message)
  assert.match(r, /couldn't be read back/)
  assert.equal(seen.length, n, 'nothing sent')
})

test('a kept laki secret, an extension secret and a quota token, saved with the window open, are wrapped first (keyWriteSafe): no Keychain write has them plain', async t => {
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1' } })
  writeFileSync(join(rig.home, 'bin', 'security-real'), SECURITY, { mode: 0o755 })
  writeFileSync(join(rig.home, 'bin', 'security'), `#!/bin/sh\nif [ "$1" = "-i" ]; then tee -a "$HOME/kc-writes" | "$HOME/bin/security-real" "$@"; else exec "$HOME/bin/security-real" "$@"; fi\n`, { mode: 0o755 })
  const fake = (op: string, v: string) => (op === 'wrap' ? Buffer.from([...v].reverse().join('')).toString('base64') : [...Buffer.from(v, 'base64').toString()].reverse().join(''))
  const app = await connect(rig)
  app.ws.on('message', raw => (m => m.ev === 'kcWrap' && void app.call('kcWrapped', { req: m.req, value: fake(m.op, m.value) }))(JSON.parse(String(raw))))
  await app.call('kcWrapper', { on: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  await rig.rpc('hook', { tab: tab.id, state: 'running' })
  const asked = rig.rpc('secretAsk', { label: 'Stripe test key', from: { tab: tab.id } })
  const card = await until(async () => (await rig.tab(ws.id)).secret, 'the card')
  await rig.rpc('secretGive', { id: card.id, value: 'fake-secret-kept-value', keep: 'all' })
  await asked
  const d = join(rig.data, 'widgets', 'sec')
  mkdirSync(d, { recursive: true })
  writeFileSync(join(d, 'widget.json'), JSON.stringify({ name: 'Sec', config: { apiToken: { type: 'secret' } }, fetch: 'echo {}', sample: {} }))
  writeFileSync(join(d, 'widget.html'), '<template preview>hi</template>')
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'sec', config: { apiToken: 'fake-secret-widget-value' } })
  await rig.rpc('quotaSourceSet', { name: 'Hub', url: 'https://quota.example/q', token: 'fake-secret-quota-value' })
  const items = () => readdirSync(join(rig.home, 'keychain')).map(f => readFileSync(join(rig.home, 'keychain', f), 'utf8'))
  await until(() => items().length >= 3 && items().every(v => v.startsWith('v10:')), 'all three wrapped')
  const writes = readFileSync(join(rig.home, 'kc-writes'), 'utf8')
  for (const v of ['fake-secret-kept-value', 'fake-secret-widget-value', 'fake-secret-quota-value']) {
    assert.ok(!writes.includes(v), `${v} never written plain`)
    assert.ok(items().some(x => fake('unwrap', x.replace(/^v10:/, '')).includes(v)), `${v} wrapped`)
  }
  app.ws.close()
})

// S26: a patch refused (a bad field, the policy) never reaches the store: not at once, not after a restart with no save
// between (the kept name read back by its null)
test('a refused settingsSet or projectSet leaves the kept secrets as they were, after a restart too; a policy-locked allowHeadless unwraps none', async t => {
  const policy = join(mkdtempSync(join(tmpdir(), 'laki-policy-')), 'policy.json')
  t.after(() => rmSync(dirname(policy), { recursive: true, force: true }))
  writeFileSync(policy, JSON.stringify({ settings: { allowHeadless: [] } }))
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1', LAKI_POLICY: policy } })
  writeFileSync(join(rig.home, 'bin', 'security'), SECURITY, { mode: 0o755 })
  const item = (name: string) => readFileSync(join(rig.home, 'keychain', `Laki AI__${name}`), 'utf8')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  // main's safeStorage, faked: so what's kept is wrapped, and a downgrade would show
  const app = await connect(rig)
  app.ws.on('message', raw => (m => m.ev === 'kcWrap' && void app.call('kcWrapped', { req: m.req, value: m.op === 'wrap' ? Buffer.from(m.value).toString('base64') : Buffer.from(m.value, 'base64').toString() }))(JSON.parse(String(raw))))
  await app.call('kcWrapper', { on: true })
  await rig.rpc('settingsSet', { env: { API_KEY: SECRETS[0] } })
  await rig.rpc('projectSet', { id: p.id, config: { env: { API_KEY: SECRETS[1] } } })
  const kept = () => [item('env:API_KEY'), item(`env:project:${p.id}:API_KEY`)]
  await until(() => kept().every(v => v.startsWith('v10:')), 'both wrapped')
  const was = kept()
  await assert.rejects(rig.rpc('settingsSet', { env: { API_KEY: 'ghp_fake_refused', NEW_KEY: 'ghp_fake_new' }, pushAfter: 5 }), /pushAfter: whole seconds/)
  await assert.rejects(rig.rpc('settingsSet', { env: { API_KEY: 'ghp_fake_refused' }, outProxy: 'not a proxy' }))
  await assert.rejects(rig.rpc('settingsSet', { env: { API_KEY: 'ghp_fake_refused' }, allowHeadless: ['env:API_KEY'] }), /allowHeadless is managed by your organization/)
  await assert.rejects(rig.rpc('projectSet', { id: p.id, config: { env: { API_KEY: 'ghp_fake_refused' } }, color: 'no such color' }), /isn't a color/)
  await assert.rejects(rig.rpc('projectSet', { id: p.id, name: 'renamed', config: { env: { API_KEY: 'ghp_fake_refused' }, trailers: ['no colon'] } }))
  assert.deepEqual(kept(), was, 'the store never saw them, and nothing was unwrapped')
  assert.ok(!existsSync(join(rig.home, 'keychain', 'Laki AI__env:NEW_KEY')))
  assert.equal((await rig.rpc('state')).projects.find((x: any) => x.id === p.id).name, p.name, 'nothing else of a refused one either')
  await rig.rpc('settingsSet', { allowHeadless: [] }) // as the policy has it, as Settings sends it back: taken
  app.ws.close()
  // no save between: what a restart reads back is the store's
  await rig.stop()
  assert.deepEqual(kept(), was)
  await rig.start()
  const win = await connect(rig)
  win.ws.on('message', raw => (m => m.ev === 'kcWrap' && void win.call('kcWrapped', { req: m.req, value: m.op === 'wrap' ? Buffer.from(m.value).toString('base64') : Buffer.from(m.value, 'base64').toString() }))(JSON.parse(String(raw))))
  await win.call('kcWrapper', { on: true })
  t.after(() => win.ws.close())
  const s = await until(async () => (x => x.settings.env.API_KEY && x)(await rig.rpc('stateOwn')), 'read back')
  assert.equal(s.settings.env.API_KEY, SECRETS[0])
})
