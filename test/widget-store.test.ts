// M1: an extension's own key-value store: widgetStore's ops, its limits, a per-workspace one's per workspace, a
// script's store helper, laki widget store, the trash taking it, an agent's write asked
import { strict as assert } from 'node:assert'
import { execFileSync, spawnSync } from 'node:child_process'
import * as fs from 'node:fs'
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { kvFile } from '../src/shared/kvFile.ts'
import { storeLine } from '../src/shared/widgetWords.ts'
import { connect, fresh, sleep, until } from './helpers.ts'
import { tmp } from './tmp.ts'

const make = (rig: any, id: string, m: object, files: Record<string, string> = {}) => {
  const d = join(rig.data, 'widgets', id)
  mkdirSync(d, { recursive: true })
  writeFileSync(join(d, 'widget.json'), JSON.stringify(m))
  for (const [f, t] of Object.entries(files)) writeFileSync(join(d, f), t)
}

test('a store file follows no link its sandboxed script left: neither read, nor written through', t => {
  const d = tmp(t, 'kv')
  const [file, other] = [join(d, 'a.kv.json'), join(d, 'other.json')]
  writeFileSync(other, '{"token":"fake"}')
  const kv = kvFile(fs, file, 1000)
  symlinkSync(other, `${file}.${process.pid}`) // where edit writes first
  kv.edit(o => void (o.n = 1))
  assert.deepEqual([kv.read(), readFileSync(other, 'utf8')], [{ n: 1 }, '{"token":"fake"}'])
  rmSync(file), symlinkSync(other, file)
  assert.throws(() => kv.read(), /ELOOP/)
  // nor does a pipe left there, or in its lock's place, hold who reads it
  const held = (at: string) => spawnSync(process.execPath, ['--input-type=module', '-e', `import * as fs from 'node:fs'; const kv = (${kvFile.toString()})(fs, process.argv[1], 1000); try { kv.take(); kv.read() } catch {}`, at], { timeout: 10_000 }).status
  rmSync(file), execFileSync('mkfifo', [file])
  assert.equal(held(file), 0)
  const b = join(d, 'b.kv.json')
  execFileSync('mkfifo', [`${b}.lock`])
  assert.equal(held(b), 0)
})

test('the store: get, set, delete, keys, all; on ones only; keys and size checked; a script’s store; the trash takes it', async t => {
  const rig = await fresh(t)
  // a script that counts its runs in its store
  make(rig, 'kv', { name: 'KV', every: 1440, script: 'fetch.mjs' }, { 'fetch.mjs': "export default ({ store }) => { const n = (store.get('runs') ?? 0) + 1; store.set('runs', n); return { n, keys: store.keys() } }\n" })
  await rig.rpc('widgetReload')
  const s = (op: string, o: object = {}) => rig.rpc('widgetStore', { id: 'kv', op, ...o })
  await assert.rejects(s('keys'), /off/i, 'off: none')
  await rig.rpc('widgetSet', { id: 'kv', on: true })
  await until(async () => (await s('get', { key: 'runs' })).value === 1, 'its first run counted')
  // that run over first: a widgetRun while it fetches queues one more (again), so polling it under load never got an ok
  await until(async () => !((await rig.rpc('state')).widgets ?? []).find((w: any) => w.id === 'kv')?.running, 'its first run over')
  assert.ok((await rig.rpc('widgetRun', { id: 'kv' })).ok, 'a second fetch')
  assert.equal((await s('get', { key: 'runs' })).value, 2, 'the script read and wrote it')
  await s('set', { key: 'cfg', value: { a: [1, 2] } })
  assert.deepEqual((await s('get', { key: 'cfg' })).value, { a: [1, 2] })
  assert.deepEqual((await s('keys')).keys.sort(), ['cfg', 'runs'])
  assert.deepEqual(await s('get', { key: 'none' }), {}, 'a missing key: no value')
  await s('delete', { key: 'cfg' })
  assert.deepEqual((await s('all')).values, { runs: 2 })
  await assert.rejects(s('set', { key: '', value: 1 }), /1 to 200 characters/)
  await assert.rejects(s('set', { key: '__proto__', value: 1 }), /1 to 200 characters/)
  await assert.rejects(s('set', { key: 'x' }), /a value/)
  await assert.rejects(s('set', { key: 'big', value: 'x'.repeat(1 << 20) }), /store is full: 1 MB/)
  await assert.rejects(s('drop', { key: 'x' }), /no store op drop/)
  // the CLI: its own ($LAKI_WIDGET), JSON or text
  rig.env.LAKI_WIDGET = 'kv'
  t.after(() => delete rig.env.LAKI_WIDGET)
  assert.equal((await rig.cli('widget', 'store', 'set', 'note', 'hello there')).code, 0)
  assert.equal((await rig.cli('widget', 'store', 'get', 'note')).out.trim(), 'hello there', 'text as it is')
  await rig.cli('widget', 'store', 'set', 'obj', '{"b": 2}')
  assert.equal((await rig.cli('widget', 'store', 'get', 'obj')).out.trim(), '{"b":2}')
  assert.equal((await rig.cliIn('[3]', 'widget', 'store', 'set', 'piped', '-')).code, 0)
  assert.deepEqual((await s('get', { key: 'piped' })).value, [3])
  await rig.cli('widget', 'store', 'rm', 'note')
  assert.deepEqual((await rig.cli('widget', 'store', 'keys')).out.trim().split('\n').sort(), ['obj', 'piped', 'runs'])
  assert.match((await rig.cli('widget', 'store', 'nope')).err, /usage: laki widget store/)
  // deleted: its store goes to the trash with it, Restore brings it back
  const kv = join(rig.data, 'widget-data', 'kv.kv.json')
  assert.ok(existsSync(kv))
  const { trash } = await rig.rpc('widgetRm', { id: 'kv' })
  assert.ok(!existsSync(kv), 'gone with it')
  await rig.rpc('widgetRestore', { trash })
  assert.ok(existsSync(kv), 'back with it')
})

test('a per-workspace one’s store is per workspace; an agent’s write is asked (no window: refused)', async t => {
  const rig = await fresh(t)
  make(rig, 'ws-kv', { name: 'WS KV', scope: 'workspace', fetch: 'echo {}' })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'ws-kv', on: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'a' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', name: 'b' })
  const s = (op: string, o: object = {}) => rig.rpc('widgetStore', { id: 'ws-kv', op, ...o })
  await assert.rejects(s('keys'), /workspace/i, 'its workspace is needed')
  await s('set', { key: 'k', value: 'in a', ws: a.id })
  assert.deepEqual(await s('get', { key: 'k', ws: b.id }), {}, 'b has its own')
  assert.equal((await s('get', { key: 'k', ws: a.id })).value, 'in a')
  const agent: any = await until(() => rig.tab(b.id), 'its agent tab')
  await assert.rejects(s('set', { key: 'k', value: 'x', ws: b.id, from: { ws: b.id, tab: agent.id } }), /nobody to approve it/)
  assert.equal((await s('get', { key: 'k', ws: b.id, from: { ws: b.id, tab: agent.id } })).value, undefined, 'its reads aren’t asked')
})

test("an agent's store write waits for your click; a write made meanwhile is kept, not overwritten by it", async t => {
  const rig = await fresh(t)
  make(rig, 'kv', { name: 'KV', fetch: 'echo {}' })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'kv', on: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi' })
  const agent: any = await until(() => rig.tab(ws.id), 'its agent tab')
  const app = await connect(rig)
  t.after(() => app.close())
  const s = (op: string, o: object = {}) => rig.rpc('widgetStore', { id: 'kv', op, ...o })
  const asked = s('set', { key: 'theirs', value: 1, from: { ws: ws.id, tab: agent.id } })
  const ask = await until(() => app.events.find(m => m.ev === 'toolAsk'), 'asked in the app')
  await s('set', { key: 'mine', value: 2 }) // meanwhile: the extension's own, or yours
  await rig.rpc('widgetToolAnswer', { req: ask.req, allow: 'once' })
  await asked
  assert.deepEqual((await s('all')).values, { mine: 2, theirs: 1 })
})

test('U353: a store’s key deleted leaves the others, and another workspace’s store as it is; a value on one line', async t => {
  assert.deepEqual(['2026-12-20T09:00', 418, { a: [1, 2] }, null].map(v => storeLine(v).text), ['"2026-12-20T09:00"', '418', '{"a":[1,2]}', 'null'])
  const long = storeLine('😀'.repeat(200))
  assert.ok(long.cut && long.text.length <= 121 && !/[\ud800-\udbff]…$/.test(long.text), 'never half a character')
  const rig = await fresh(t)
  make(rig, 'per', { name: 'Per', scope: 'workspace', every: 1440, fetch: 'echo {}' })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'per', on: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const [a, b] = [await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'a' }), await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'b' })]
  const s = (ws: string, op: string, o: object = {}) => rig.rpc('widgetStore', { id: 'per', op, ws, ...o })
  for (const ws of [a.id, b.id]) for (const key of ['cursor', 'lastId']) await s(ws, 'set', { key, value: 1 })
  await s(a.id, 'delete', { key: 'cursor' })
  assert.deepEqual([(await s(a.id, 'all')).values, (await s(b.id, 'all')).values], [{ lastId: 1 }, { cursor: 1, lastId: 1 }])
})

test('R370: the daemon and the script write at once: both keys there, a delete beside a set too; a writer that died holds nobody; a file that is no JSON is left as it is', async t => {
  const rig = await fresh(t)
  make(rig, 'two', { name: 'Two', every: 1440, script: 'fetch.mjs' }, { 'fetch.mjs': "export default ({ store }) => { const n = (store.get('n') ?? 0) + 1; n === 3 ? store.delete('old') : store.set('n', n); return { n } }" })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'two', on: true })
  const s = (op: string, o: object = {}) => rig.rpc('widgetStore', { id: 'two', op, ...o })
  await until(async () => (await s('get', { key: 'n' }).catch(() => ({}))).value === 1, 'its first run')
  await until(async () => !((await rig.rpc('state')).widgets ?? []).find((w: any) => w.id === 'two')?.running, 'over')
  const file = join(rig.data, 'widget-data', 'two.kv.json')
  const lock = `${file}.lock`
  assert.ok(!existsSync(lock), 'let go')
  // a barrier: this test holds the file while both come to write it
  const both = async (mine: () => Promise<unknown>) => {
    writeFileSync(lock, String(process.pid), { flag: 'wx' })
    const all = Promise.all([mine(), rig.rpc('widgetRun', { id: 'two' })])
    await sleep(500) // the script is up and waits, as the daemon does
    const was = readFileSync(file, 'utf8')
    rmSync(lock)
    return all.then(([, r]) => (assert.ok((r as { ok: boolean }).ok, JSON.stringify(r)), was))
  }
  assert.equal(await both(() => s('set', { key: 'old', value: 'pin' })), '{"n":1}', 'neither wrote while it was held')
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { n: 2, old: 'pin' })
  await both(() => s('set', { key: 'pin', value: 7 })) // its script deletes old meanwhile
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { n: 2, pin: 7 })
  assert.equal(statSync(file).mode & 0o777, 0o600)
  // a writer killed with it held (its pid gone): the next save goes on
  const { pid } = spawnSync(process.execPath, ['-e', ''])
  writeFileSync(lock, String(pid))
  await s('set', { key: 'after', value: true })
  assert.deepEqual((await s('all')).values, { n: 2, pin: 7, after: true })
  assert.ok(!existsSync(lock))
  // no JSON: refused by both, the file as it was
  writeFileSync(file, '{"n": 2, "pin"')
  await assert.rejects(s('set', { key: 'x', value: 1 }), /Two's store is not JSON any more/)
  assert.match((await rig.rpc('widgetRun', { id: 'two' })).error, /its store is not JSON any more/)
  assert.equal(readFileSync(file, 'utf8'), '{"n": 2, "pin"')
  assert.ok(!existsSync(lock))
})
