import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { findSecrets } from '../src/daemon/share.ts'
import { placeholder, reservedHost, testFile } from '../src/shared/fixture.ts'

test('S92: a template, a mask, a call and a type are no value; with anything of their own after them they are', () => {
  for (const s of ['${tok}', '${tok}`)', "${a}/${b}'", '••••', '****', '<your-key>', 'tabToken()', 'await readToken(id),', 'string;', 'process.env.TOKEN', "process.env['TOKEN']", '$API_TOKEN', '$(op read x)', '${pass}@git.acme.test/x']) assert.equal(placeholder(s), true, s)
  for (const s of ['${tok}hunter2', '••••hunter2', 'hunter2', "decode('aGVsbG8')", "process.env.TOKEN||'dev-hunter2'".replace('||', '-'), 'stringent', '$ecretWord', 'Token', 'x()y'.slice(3)]) assert.equal(placeholder(s), false, s)
  assert.equal(placeholder('Tr0ub4dor(3)x'), false, 'a call ends at its bracket')
  assert.equal(placeholder('Tr0ub4dor(3)"', false), false, 'quoted: no call')
})

test('S92: brackets in a quoted password or a URL hide nothing, nor a call a key inside it', () => {
  const found = (s: string) => findSecrets(s, '', 'src/a.ts', m => placeholder(m.rest, m.code)).map(f => f.kind)
  const jwt = ['eyJhbGciOiJI', 'eyJzdWIiOiIx', 'abcdefghijkl'].join('.') // put together here
  const quoted = ['Batt', '3ry-horse', '(3)'].join('') // so are these: this file has no line that looks like one (the last test)
  const tailed = `${quoted}x`
  assert.deepEqual(found(`DB_PASSWORD = "${quoted}"`), ['secret in a variable'])
  assert.deepEqual(found(`DB_PASSWORD=${tailed}`), ['secret in a variable'])
  assert.deepEqual(found(`postgres://ann:${'pa55word(1)'}@db.prod.io/x`), ['password in a URL'])
  assert.deepEqual(found(`AUTH_TOKEN=verify(${jwt})`), ['JWT'])
  for (const s of ['API_TOKEN = readToken()', 'API_TOKEN: string', 'DB_PASSWORD=${pass}']) assert.deepEqual(found(s), [], s)
})

test('S92: a test file by its path; a host nobody has', () => {
  for (const f of ['test/a.ts', 'src/__tests__/a.js', 'packages/x/tests/a.py', 'src/pr.test.ts', 'a.spec.tsx', 'pkg/pay_test.go', 'spec/models/a_spec.rb']) assert.equal(testFile(f), true, f)
  for (const f of ['src/pay.ts', 'src/latest/a.ts', 'contest/a.ts', 'src/test-utils.ts', '.env.test']) assert.equal(testFile(f), false, f)
  for (const h of ['x@git.acme.test/r', 'x@db.example:5432', 'x@localhost:3000', "x@example.com'", 'x@127.0.0.1/']) assert.equal(reservedHost(h), true, h)
  for (const h of ['x@github.com/r', 'x@acme.test.evil.com', 'x@mytest', 'x@testing.io', 'x@example.community']) assert.equal(reservedHost(h), false, h)
})

test("E152: these tests' own files have no line Ship would stop at", () => {
  for (const f of ['test/fixture.test.ts', 'test/ship-fixtures.test.ts']) {
    const text = readFileSync(join(import.meta.dirname, '..', f), 'utf8')
    const skip = (m: { rest: string; code?: boolean; kind: string }) => placeholder(m.rest, m.code) || (testFile(f) && m.kind === 'password in a URL' && reservedHost(m.rest)) // ship.ts secretsIn's
    assert.deepEqual(findSecrets(text, '', f, skip).map(x => `${f}:${x.line} ${x.kind}`), [])
  }
})
