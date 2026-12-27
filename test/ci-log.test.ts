import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CI_TEXTS, ciExcerpt, ciTexts } from '../src/shared/ciLog.ts'

const fill = (n: number, w: string) => Array.from({ length: n }, (_, i) => `${w} ${i}`)
const jest = (node = 22) =>
  [...fill(300, 'installing'), 'PASS test/user.test.ts', 'FAIL test/cart.test.ts', '  ● cart › rounds totals', '', '    Expected: 10.01', `    Received: 10.00 on node ${node}`, '', '      at Object.<anonymous> (test/cart.test.ts:41:18)', '', ...fill(90, 'cart.ts | 98.1 |'), 'Tests:       1 failed, 814 passed, 815 total'].join('\n')

test('R305: jest with a coverage table under it: the test and its file, the lines around the failure, a short end', () => {
  const x = ciExcerpt(jest())
  assert.deepEqual(x.tests?.tests.map(t => [t.name, t.file, t.line]), [['cart › rounds totals', 'test/cart.test.ts', 41]])
  assert.match(x.first!.text, /Received: 10\.00/)
  assert.equal(x.first!.line, 302)
  assert.ok(x.tail.split('\n').length <= 20 && x.tail.endsWith('815 total'))
})

test('R305: tsc, pytest, go, a workflow command; "0 errors" and what runs after the failure are no error; nothing recognized: the last 80 lines', () => {
  assert.match(ciExcerpt(['Found 0 errors.', ...fill(100, 'ok'), "src/a.ts(3,1): error TS2322: Type 'x'", ...fill(200, 'later')].join('\n')).first!.text, /TS2322/)
  assert.equal(ciExcerpt(['0 errors', '✔ no failures', ...fill(100, 'x')].join('\n')).first, undefined)
  assert.equal(ciExcerpt(['all fine', 'Post job cleanup.', 'fatal: not a git repository'].join('\n')).first, undefined)
  assert.equal(ciExcerpt(['=== FAILURES ===', 'FAILED test_a.py::test_x - AssertionError: 1 != 2', '=== 1 failed, 3 passed in 0.1s ==='].join('\n')).tests?.tests[0].name, 'test_x')
  assert.equal(ciExcerpt(['--- FAIL: TestSum (0.00s)', '    sum_test.go:12: got 3'].join('\n')).tests?.tests[0].line, 12)
  assert.match(ciExcerpt(['##[error]Process completed with exit code 1.'].join('\n')).first!.text, /exit code 1/)
  const none = ciExcerpt(fill(200, 'line').join('\n'))
  assert.deepEqual([none.tests, none.first, none.tail.split('\n').length, none.tail.split('\n')[0]], [undefined, undefined, 80, 'line 120'])
  assert.ok(JSON.stringify(ciExcerpt(['error: x', ...fill(50, 'y'.repeat(5000))].join('\n'))).length < 13_000, 'a long line cut')
})

test('R305: three jobs that fail alike and one other: both failures told, the alike ones named once; two logs at a time, six at most', async () => {
  let at = 0
  let most = 0
  const read = (log: string) => async () => ((most = Math.max(most, ++at)), await new Promise(r => setTimeout(r, 5)), at--, log)
  const logs: Record<string, () => Promise<string>> = { a: read(jest(22)), b: read(jest(24)), c: read(jest(26)), lint: read('src/a.ts(3,1): error TS2322: no'), d: read('error: d'), e: read('error: e'), f: read('error: f') }
  const jobs = [...Object.keys(logs), 'plain'].map(name => ({ name, link: `https://x/${name}` }))
  const r = await ciTexts(jobs, c => logs[c.name]?.(), c => `the log of ${c.name}`)
  assert.match(r.text, /^\n## a, also b, c: the same\nhttps:\/\/x\/a\nFailed tests \(1 of 815\): cart › rounds totals \(test\/cart\.test\.ts:41\)\nAround the first error, line 302 of \d+ of the log of a\n```text\n/)
  assert.match(r.text, /## lint\n[\s\S]*TS2322/)
  assert.ok(r.text.includes('\n## plain\nhttps://x/plain\n') && !r.text.includes('## b\n'))
  assert.deepEqual([r.logs, most], [CI_TEXTS, 2])
  assert.ok(!r.text.includes('error: f'), 'past six: its name alone')
  assert.ok(r.text.includes('\n## f\n'))
})
