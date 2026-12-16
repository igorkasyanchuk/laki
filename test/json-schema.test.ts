// --schema's check (shared/jsonSchema.ts): the part of JSON Schema it reads, the JSON found in an answer, the follow-up
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { askJson, jsonFields, jsonIn, SCHEMA_STARTERS, schemaCheck, schemaErrors, schemaFields, schemaGiven, schemaProblems } from '../src/shared/jsonSchema.ts'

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
  // a link, code or another fence before it
  assert.deepEqual(jsonIn('I read [cart.ts](src/cart.ts). {"risk": {"of": "low"}}').value, { risk: { of: 'low' } })
  assert.deepEqual(jsonIn('It was:\n```json\n{"a": 1}\n```\nand is:\n```json\n{"a": 2}\n```').value, { a: 2 })
  assert.deepEqual(jsonIn('Use:\n```js\nif (x) { y() }\n```\n{"a": 3}').value, { a: 3 })
  assert.deepEqual(schemaCheck({ type: 'array' }, 'See [a](b). [{"n": 1}, {"n": 2}]').value, [{ n: 1 }, { n: 2 }])
})

test("schemaErrors: many slow patterns, a long list and many options stay bounded; --schema's refused before it's asked", () => {
  const names = Array.from({ length: 60 }, (_, i) => `k${i}`)
  const t = Date.now()
  const slow = schemaErrors({ properties: Object.fromEntries(names.map((k, i) => [k, { pattern: `^(a+)+${i}$` }])) }, Object.fromEntries(names.map(k => [k, `${'a'.repeat(40)}!`])))
  assert.equal(slow.length, 60)
  assert.ok(Date.now() - t < 3000, 'not 100 ms for each pattern')
  const many = schemaErrors({ type: 'array', items: { enum: names } }, Array(10_000).fill('x'))
  assert.equal(many.length, 100)
  assert.match(many[0], /"k19", … \(40 more\) expected$/)
  assert.throws(() => schemaGiven('{"properties": {"a": {"enum": "high"}}}'), /^Error: the schema: \$\.properties\.a\.enum|^Error: the schema: \$\.a\.enum/)
  assert.throws(() => schemaGiven('{"pattern": "("}'), /isn't a regular expression/)
  assert.ok(schemaGiven(`{"$ref": "#/x", "items": [{}], "description": "${'x'.repeat(30_000)}"}`), "what Laki doesn't check is passed over")
})

test('askJson: one follow-up naming what was wrong, its errors when it still fails', async () => {
  const said: string[] = []
  const ok = await askJson(async q => (said.push(q), said.length === 1 ? '{"n": "x"}' : '{"n": 2}'), 'How many?', { type: 'object', properties: { n: { type: 'integer' } } })
  assert.deepEqual([ok.value, ok.errors, ok.tries, ok.first], [{ n: 2 }, [], 2, ['$.n: integer expected, got string']])
  assert.match(said[1], /didn't match the schema: \$\.n: integer expected, got string/)
  const bad = await askJson(async () => 'nope', 'Q', { type: 'object' }, true)
  assert.deepEqual([bad.errors, bad.tries], [['$: no JSON in it'], 2])
})

test('schemaErrors: anyOf takes one that matches, oneOf exactly one; what each option lacks is said', () => {
  const any = { anyOf: [{ type: 'string' }, { type: 'object', required: ['id'] }] }
  assert.deepEqual(schemaErrors(any, 'x'), [])
  assert.deepEqual(schemaErrors(any, { id: 1 }), [])
  assert.deepEqual(schemaErrors({ type: 'object', properties: { who: any } }, { who: {} }), ['$.who: matches none of its 2 options (anyOf): 1) $.who: string expected, got object; 2) $.who.id: missing'])
  const one = { oneOf: [{ type: 'integer' }, { type: 'number', minimum: 3 }] }
  assert.deepEqual(schemaErrors(one, 2), [])
  assert.deepEqual(schemaErrors(one, 3.5), [])
  assert.deepEqual(schemaErrors(one, 5), ['$: matches 2 of its 2 options, only one may (oneOf)'])
  assert.match(schemaErrors(one, 'x')[0], /none of its 2 options \(oneOf\)/)
  assert.deepEqual(schemaErrors({ type: 'array', items: false as never }, [1]), ['$[0]: not allowed'], "JSON Schema's own true and false")
})

test('schemaErrors: pattern; one that backtracks for ever is stopped and said, once for all its texts', () => {
  const slug = { pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$' }
  assert.deepEqual(schemaErrors(slug, 'a-good-slug'), [])
  assert.deepEqual(schemaErrors(slug, 'Not one'), ["$: doesn't match ^[a-z0-9]+(?:-[a-z0-9]+)*$"])
  assert.deepEqual(schemaErrors({ pattern: '^\\p{Lu}' }, 'Їжак'), [], 'Unicode')
  assert.deepEqual(schemaErrors(slug, 3), [], "a text's only")
  const bad = `${'a'.repeat(40)}!`
  const t = Date.now()
  const errors = schemaErrors({ type: 'array', items: { pattern: '^(a+)+$' } }, Array(50).fill(bad))
  assert.equal(errors.length, 50)
  assert.match(errors[49], /^\$\[49\]: its pattern .* takes too long to check$/)
  assert.ok(Date.now() - t < 2000, 'not 100 ms for each')
  assert.match(schemaErrors({ pattern: '(' }, 'x')[0], /isn't a regular expression/)
  assert.match(schemaErrors({ pattern: 'a'.repeat(501) }, 'x')[0], /over 500 characters/)
  assert.match(schemaErrors({ pattern: 'a' }, 'a'.repeat(20_001))[0], /too long to check/)
})

test('schemaErrors: format: date-time, uri, email; another name is not checked', () => {
  const ok = (format: string, v: string) => !schemaErrors({ format }, v).length
  for (const v of ['2026-12-15T10:00:00Z', '2026-12-15t10:00:00.123+02:00', '2024-02-29T23:59:60Z']) assert.ok(ok('date-time', v), v)
  for (const v of ['2026-02-30T00:00:00Z', '2026-13-01T00:00:00Z', '2026-12-15T24:00:00Z', '2026-12-15T10:00:00', '2026-12-15', 'soon']) assert.ok(!ok('date-time', v), v)
  for (const v of ['https://example.com/a?b=1', 'mailto:a@example.com']) assert.ok(ok('uri', v), v)
  for (const v of ['example.com', 'http://', 'https://a b.com', '']) assert.ok(!ok('uri', v), v)
  for (const v of ['a@example.com', 'a.b+c@mail.example.co.uk']) assert.ok(ok('email', v), v)
  for (const v of ['a@b', '@example.com', 'a b@example.com', 'a@example..com']) assert.ok(!ok('email', v), v)
  assert.deepEqual(schemaErrors({ format: 'email' }, 'x'), ['$: an email expected'])
  assert.ok(ok('color', 'x') && ok('constructor', 'x'))
})

test('schemaProblems: a schema that reads; what is wrong with one, at its path; what Laki does not check is said', () => {
  for (const s of SCHEMA_STARTERS) assert.deepEqual(schemaProblems(s.schema), [], s.name)
  assert.deepEqual(schemaProblems({ type: 'object', properties: { a: { type: 'text' }, b: { pattern: '(' }, c: { $ref: '#/x' }, d: true }, required: 'a', anyOf: [] }), [
    '$.required: a list of names expected',
    '$.a.type: string, number, integer, boolean, null, array, object, or a list of them',
    "$.b.pattern: ( isn't a regular expression",
    "$.c.$ref: Laki doesn't check it: write it out",
    '$.anyOf: a list of schemas expected',
  ])
  assert.match(schemaProblems({ description: 'x'.repeat(20_000) })[0], /over 20000/)
  assert.deepEqual(schemaProblems([]), ['$: a JSON object expected'])
})

test("X22: an answer's fields by name, and the ones a schema names", () => {
  assert.deepEqual(jsonFields({ risk: 'high', n: 2, ok: false, none: null, who: { name: 'x', 'a b': 1 }, list: [1] }), {
    json: '{"risk":"high","n":2,"ok":false,"none":null,"who":{"name":"x","a b":1},"list":[1]}',
    'json.risk': 'high', 'json.n': '2', 'json.ok': 'false', 'json.none': '', 'json.who': '{"name":"x","a b":1}', 'json.who.name': 'x', 'json.list': '[1]',
  })
  assert.deepEqual(jsonFields([1]), { json: '[1]' })
  assert.ok(Object.keys(jsonFields(Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`k${i}`, i])))).length <= 101)
  assert.deepEqual(schemaFields({ type: 'object', required: ['risk'], properties: { risk: { enum: ['low', 'high'] }, who: { type: 'object', properties: { name: { type: 'string' } } } }, oneOf: [{ properties: { url: { type: ['string', 'null'] } } }] }), [
    { name: 'json', what: 'its answer, all of it as JSON' },
    { name: 'json.url', what: 'string or null, optional' },
    { name: 'json.risk', what: 'one of low, high' },
    { name: 'json.who', what: 'an object, as JSON, optional' },
    { name: 'json.who.name', what: 'string, optional' },
  ])
  assert.deepEqual(schemaCheck({ type: 'object' }, '{"a": "xxxx"}', 5).errors, ['$: 12 characters of JSON, 5 at most'])
})

test("W16: a test of a schema's true-or-false field against yes or no, in any of its languages, is said; a word field's, or one against true, isn't", async () => {
  const { hints, parse } = await import('../src/shared/workflow.ts')
  const said = (test: string, schema = '{"type":"object","properties":{"ok":{"type":["boolean","null"]},"word":{"enum":["yes","no"]}}}') =>
    hints(parse(`# X\n## start\nnext: a\n\n## a\nllm: x\nschema: ${schema}\n> hi\nok: c\nerror: e\n\n## c\ncase: steps.a.json.ok\n- ${test} \u2192 e\n- else \u2192 e\n\n## e\nend: success\n`, 'x').workflow)
  for (const [t, want] of [['equals "Yes"', 'true'], ['equals "no"', 'false'], ['equals "\u0422\u0430\u043a"', 'true'], ['matches "nein"', 'false'], ['steps.a.json.ok contains "\u043d\u0456"', 'false']]) assert.match(said(t).join(), new RegExp(`true or false, never ".+": test it with equals "${want}"`), t)
  for (const t of ['equals "true"', 'equals "false"', 'steps.a.json.word equals "yes"', 'steps.b.json.ok equals "yes"', 'steps.a.answer equals "yes"', 'js: vars.x == "yes"']) assert.deepEqual(said(t), [], t)
})
