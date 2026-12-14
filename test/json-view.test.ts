// #7: a JSON file's tree and a JSONL log's table (text.ts jsonOf), and Load all (files.ts fileRead's all: 32 MB, JSON alone)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { jsonOf } from '../src/renderer/src/text.ts'
import { fresh } from './helpers.ts'

test('jsonOf: a tree, a table of shared keys, none and why', () => {
  assert.deepEqual(jsonOf('{"a":[1,2]}', false), { root: { a: [1, 2] } })
  assert.match(jsonOf('{"a":', false).why!, /Not valid JSON/)
  assert.match(jsonOf('{"a":1}', false, true).why!, /Load all/)
  assert.match(jsonOf('{"a":1}', false, true, true).why!, /Too big to read whole/)
  const t = jsonOf('{"id":1,"msg":"hi"}\n\n{"id":2,"extra":null}\nnot json\n{"id":3,"ms', true, true)
  assert.deepEqual(t, { rows: [{ id: 1, msg: 'hi' }, { id: 2, extra: null }], cols: ['id', 'msg', 'extra'], bad: 1 }, 'a cut log: its partial last line dropped')
  assert.match(jsonOf('{"a":1}\n{"b":2}', true).why!, /share no key/)
  assert.match(jsonOf('{"a":1}\n[1]', true).why!, /Not every line is an object/)
  assert.match(jsonOf('', true).why!, /No lines/)
})

test('fileRead all: a JSONL past 512 KB whole (up to 32 MB), other files their start', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'j' })
  const line = JSON.stringify({ id: 1, text: 'x'.repeat(200) }) + '\n'
  const big = line.repeat(Math.ceil((600 << 10) / line.length))
  writeFileSync(join(ws.path, 'log.jsonl'), big)
  writeFileSync(join(ws.path, 'log.txt'), big)
  const start = await rig.rpc('fileRead', { ws: ws.id, path: 'log.jsonl' })
  assert.equal(start.cut, true)
  assert.equal(start.text.length, 512 << 10)
  const all = await rig.rpc('fileRead', { ws: ws.id, path: 'log.jsonl', all: true })
  assert.ok(!all.cut)
  assert.equal(all.text, big)
  assert.equal((await rig.rpc('fileRead', { ws: ws.id, path: 'log.txt', all: true })).cut, true, 'not JSON: its start only')
})
