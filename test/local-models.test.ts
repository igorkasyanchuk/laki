// C6: the model servers on this Mac (daemon/localModels.ts): a fake one answering as Ollama on a free port, read and
// sized against the memory given; no server at a port: an empty list, never an error. No daemon: in test:fast
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import { localModels } from '../src/daemon/localModels.ts'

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
