// --schema's check (shared/jsonSchema.ts): the part of JSON Schema it reads, the JSON found in an answer, the follow-up
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { askJson, jsonIn, schemaErrors } from '../src/shared/jsonSchema.ts'

test('schemaErrors: types, required, extra keys, items, enum, bounds, each at its path', () => {
  const s = { type: 'object', required: ['id', 'tags'], additionalProperties: false, properties: { id: { type: 'integer', minimum: 1 }, kind: { enum: ['bug', 'idea'] }, tags: { type: 'array', maxItems: 2, items: { type: 'string', minLength: 2 } }, at: { type: ['string', 'null'] } } }
  assert.deepEqual(schemaErrors(s, { id: 3, tags: ['ab'], at: null }), [])
  assert.deepEqual(schemaErrors(s, { id: 0, kind: 'x', tags: ['a', 'bb', 'cc'], more: 1 }), ['$.id: at least 1', '$.kind: one of "bug", "idea" expected', '$.tags: 2 items at most', '$.tags[0]: 2 characters at least', '$.more: not in the schema'])
  assert.deepEqual(schemaErrors(s, []), ['$: object expected, got array'])
  assert.deepEqual(schemaErrors({ type: 'number' }, 2), []) // an integer is a number
  assert.deepEqual(schemaErrors({ type: 'object', additionalProperties: { type: 'string' } }, { a: 'x', b: 1 }), ['$.b: string expected, got integer'])
  assert.deepEqual(schemaErrors({ required: ['constructor'], additionalProperties: false }, JSON.parse('{"toString": 1}')), ['$.constructor: missing', '$.toString: not in the schema']) // own keys only
})

test('jsonIn: the whole answer, a fence, or the braces in words; none', () => {
  assert.deepEqual(jsonIn(' {"a": 1} ').value, { a: 1 })
  assert.deepEqual(jsonIn('Sure:\n```json\n[1, 2]\n```\nDone.').value, [1, 2])
  assert.deepEqual(jsonIn('It is {"a": {"b": 2}} as asked').value, { a: { b: 2 } })
  assert.equal(jsonIn('no json here').error, 'no JSON in it')
})

test('askJson: one follow-up naming what was wrong, its errors when it still fails', async () => {
  const said: string[] = []
  const ok = await askJson(async q => (said.push(q), said.length === 1 ? '{"n": "x"}' : '{"n": 2}'), 'How many?', { type: 'object', properties: { n: { type: 'integer' } } })
  assert.deepEqual([ok.value, ok.errors, ok.tries, ok.first], [{ n: 2 }, [], 2, ['$.n: integer expected, got string']])
  assert.match(said[1], /didn't match the schema: \$\.n: integer expected, got string/)
  const bad = await askJson(async () => 'nope', 'Q', { type: 'object' }, true)
  assert.deepEqual([bad.errors, bad.tries], [['$: no JSON in it'], 2])
})
