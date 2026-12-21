// C6: the model servers on this Mac (daemon/localModels.ts): a fake one answering as Ollama on a free port, read and
// sized against the memory given; no server at a port: an empty list, never an error. No daemon: in test:fast
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import { existsSync } from 'node:fs'
import { localModels } from '../src/daemon/localModels.ts'
import { fresh, until } from './helpers.ts'

const listen = (f: (path: string) => unknown) =>
  new Promise<{ port: number; close: () => void }>(ok => {
    const s = createServer((req, res) => (b => (b === undefined ? (res.writeHead(404), res.end()) : (res.writeHead(200, { 'content-type': 'application/json' }), res.end(JSON.stringify(b)))))(f(req.url ?? '')))
    s.listen(0, '127.0.0.1', () => ok({ port: (s.address() as AddressInfo).port, close: () => s.close() }))
  })
const freePort = async () => (s => (s.close(), s.port))(await listen(() => undefined))

test('localModels: an Ollama-like server parsed, each sized against memory; LM Studio-like too; none answering: an empty list', async t => {
  const ol = await listen(p => (p === '/api/tags' ? { models: [{ name: 'llama3.1:8b', size: 4.9e9 }, { name: 'qwen3:235b', size: 140e9 }, { name: 42 }] } : undefined))
  const lm = await listen(p => (p === '/v1/models' ? { object: 'list', data: [{ id: 'mistral-small' }] } : undefined))
  t.after(() => (ol.close(), lm.close()))
  assert.deepEqual(await localModels({ ollama: ol.port, lmstudio: lm.port, mem: 64e9 }), [
    { server: 'ollama', id: 'llama3.1:8b', endpoint: `http://127.0.0.1:${ol.port}/v1`, size: 4.9e9, fit: 'fits' },
    { server: 'ollama', id: 'qwen3:235b', endpoint: `http://127.0.0.1:${ol.port}/v1`, size: 140e9, fit: 'tight' },
    { server: 'lmstudio', id: 'mistral-small', endpoint: `http://127.0.0.1:${lm.port}/v1` },
  ])
  assert.deepEqual(await localModels({ ollama: await freePort(), lmstudio: await freePort() }), [], 'no server: none, no error')
})

// C17: Settings' pull (Ollama's /api/pull, its progress as events) and unload (keep_alive 0) on 127.0.0.1, never for an
// agent; a codex profile's context window goes on its argv
test('C17: a fake Ollama gets the pull and the unload; the profile carries the context', async t => {
  const hits: { path: string; body: any }[] = []
  const s = createServer((req, res) => {
    let b = ''
    req.on('data', c => (b += c)).on('end', () => {
      hits.push({ path: req.url ?? '', body: b ? JSON.parse(b) : undefined })
      if (req.url === '/api/pull') return void (res.writeHead(200, { 'content-type': 'application/x-ndjson' }), res.end(['{"status":"pulling manifest"}', '{"status":"downloading","completed":50,"total":100}', '{"status":"success"}', ''].join('\n')))
      res.writeHead(200, { 'content-type': 'application/json' }).end(req.url === '/api/tags' ? '{"models":[]}' : '{}')
    })
  })
  await new Promise<void>(ok => s.listen(0, '127.0.0.1', ok))
  t.after(() => s.close())
  const rig = await fresh(t, { env: { LAKI_OLLAMA_PORT: String((s.address() as AddressInfo).port) } })
  const app = await rig.connect()
  t.after(() => app.close())
  await rig.rpc('localPull', { model: 'llama3.1:8b' })
  await until(() => app.events.some(e => e.ev === 'localPull' && e.done), 'pulled')
  assert.ok(app.events.some(e => e.ev === 'localPull' && e.pct === 50), 'its progress')
  await rig.rpc('localUnload', { model: 'llama3.1:8b' })
  assert.deepEqual(hits.map(h => [h.path, h.body]), [['/api/pull', { model: 'llama3.1:8b', stream: true }], ['/api/generate', { model: 'llama3.1:8b', keep_alive: 0 }]])
  await assert.rejects(rig.rpc('localPull', { model: 'x; rm -rf /' }), /a model's name/)
  // the context: a codex profile's, on its argv
  await assert.rejects(rig.rpc('presetSave', { name: 'tiny', add: true, set: { agent: 'codex', ctx: 100 } }), /2,048 to 2,000,000/)
  await rig.rpc('presetSave', { name: 'local', add: true, set: { agent: 'codex', ctx: 32768 } })
  assert.equal((await rig.rpc('state')).settings.presets.find((x: any) => x.name === 'local').ctx, 32768)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('wsNew', { project: p.id, preset: 'local', prompt: 'hi', local: true })
  const run = await until(() => existsSync(rig.env.FAKE_LOG) && rig.fakeLog().find(l => l.bin === 'codex'), 'codex up')
  assert.ok(run!.args.join(' ').includes('-c model_context_window=32768'), run!.args.join(' '))
})
