// #7: a JSON file's tree and a JSONL log's table (text.ts jsonOf), and Load all (files.ts fileRead's all: 32 MB, JSON alone)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { FOUND_MAX, jsonFind, jsonPath, rowsWith, unfoldAll, within } from '../src/renderer/src/jsonTree.ts'
import { nextRow } from '../src/renderer/src/roving.ts'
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

test("U35: a value's JSONPath, what a filter keeps of a tree and of a log's rows, what Unfold opens", () => {
  assert.equal(jsonPath('$', 'dependencies', false), '$.dependencies')
  assert.equal(jsonPath(jsonPath(jsonPath('$', 'a', false), 'b', false), '2', true), '$.a.b[2]')
  assert.equal(jsonPath('$.deps', '@scope/a "b"', false), '$.deps["@scope/a \\"b\\""]')
  assert.equal(jsonPath('$', '2', false), '$["2"]', "an object's number key is no index")
  assert.equal(jsonPath('$', '', false), '$[""]')
  const root = { name: 'laki', deps: { react: '19', next: { of: 'React DOM' } }, list: [1, { v: 'x' }, 'react'], none: null }
  const f = jsonFind(root, ' REACT ')
  assert.equal(f.hits, 3, 'a key, and two values')
  assert.deepEqual([...f.keep.get(root)!], ['deps', 'list'])
  assert.deepEqual([...f.keep.get(root.deps)!], ['react', 'next'], 'the way to a nested one kept')
  assert.deepEqual([...f.keep.get(root.list)!], ['2'])
  assert.equal(f.keep.has(root.list[1] as object), false)
  assert.equal(jsonFind(root, 'nothing').hits, 0)
  assert.equal(jsonFind({ a: 'a' }, 'a').hits, 1, 'one a row: its key or its value')
  assert.deepEqual([...jsonFind({ deps: { x: 1 } }, 'deps').keep.values()].map(s => [...s]), [['deps']], "a key's own: what's under it isn't picked out")
  const many = jsonFind(Array.from({ length: FOUND_MAX + 50 }, () => 'hit'), 'hit')
  assert.equal(many.hits, FOUND_MAX + 50)
  assert.equal([...many.keep.values()][0].size, FOUND_MAX, 'the first ones shown, all counted')
  let deep: unknown = 'needle'
  for (let i = 0; i < 5000; i++) deep = [deep]
  assert.equal(jsonFind(deep, 'needle').hits, 0, 'very deep: not looked at, and no stack overflow')
  const rows = [{ id: 1, msg: 'Hello' }, { id: 2, at: { city: 'Lviv' } }, { id: 31, msg: null }]
  assert.deepEqual(rowsWith(rows, 'LVIV').map(r => r.id), [2])
  assert.deepEqual(rowsWith(rows, '1').map(r => r.id), [1, 31])
  assert.equal(rowsWith(rows, '  '), rows)
  assert.equal(unfoldAll(root).size, 5)
  assert.ok(unfoldAll(Array.from({ length: 100 }, () => Array.from({ length: 100 }, () => [1])), 2000).size < 30, 'a big one stops at about 2,000 rows')
  assert.equal(unfoldAll(3).size, 0)
})

test('U42: the tree by keys: a row up or down, → opens then goes in, ← folds then goes to the one it is in; what folds away with a row', () => {
  // $ > a (folded), b > (b.x, b.y), c
  const rows = [{ level: 1, open: true }, { level: 2, open: false }, { level: 2, open: true }, { level: 3 }, { level: 3 }, { level: 2 }]
  const go = (i: number, key: string) => nextRow(rows, i, key)
  assert.deepEqual([go(0, 'ArrowDown'), go(5, 'ArrowDown'), go(1, 'ArrowUp'), go(0, 'ArrowUp'), go(3, 'Home'), go(0, 'End')], [1, 5, 0, 0, 0, 5])
  assert.deepEqual([go(1, 'ArrowRight'), go(2, 'ArrowRight'), go(3, 'ArrowRight')], ['flip', 3, 3], 'folded: opened; open: its first; a value: stays')
  assert.deepEqual([go(2, 'ArrowLeft'), go(4, 'ArrowLeft'), go(1, 'ArrowLeft'), go(5, 'ArrowLeft')], ['flip', 2, 0, 0])
  assert.equal(nextRow([{ level: 1 }], 0, 'ArrowLeft'), 0)
  assert.equal(nextRow([{ level: 1, open: true }], 0, 'ArrowRight'), 0, 'an empty one')
  assert.equal(go(0, 'a'), undefined)
  assert.equal(nextRow(rows, -1, 'ArrowDown'), undefined)
  assert.deepEqual([within('$.a.b', '$.a'), within('$.a[0]', '$.a'), within('$.ab', '$.a'), within('$.a', '$.a')], [true, true, false, false])
})
