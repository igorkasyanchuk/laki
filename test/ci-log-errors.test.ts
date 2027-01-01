// V109: where the CI log's dialog goes in a log (shared/ciLog.ts ciErrors: three real-looking ones), its colors (sgr.ts), the
// files its lines name (logPaths.ts), and the whole log as the daemon gives it: cut in words, secrets masked (ciWhole.ts)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ciWhole, WHOLE_BYTES, WHOLE_LINES } from '../src/daemon/ciWhole.ts'
import { ciErrors } from '../src/shared/ciLog.ts'
import { keepSgr, noEsc, sgrParts } from '../src/shared/sgr.ts'
import { fileIn, logPaths } from '../src/renderer/src/logPaths.ts'

const NODE = `▸ Run npm test
##[group]Run npm test
echo "error: never this one"
npm test
shell: /usr/bin/bash -e {0}
##[endgroup]
✔ adds (0.4ms)
✖ rounds to cents (1.2ms)
ℹ tests 2
ℹ fail 1

✖ failing tests:

test at test/cart.test.ts:12:1
✖ rounds to cents (1.2ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  0.30000000000000004 !== 0.3
      at TestContext.<anonymous> (/home/runner/work/shop/shop/test/cart.test.ts:14:10)
##[error]Process completed with exit code 1.
Post job cleanup.
error: never this one either`.split('\n')
const JEST = `▸ Test
PASS src/util.test.js
FAIL src/cart.test.js
  Cart
    ✓ adds (2 ms)
    ✕ rounds (5 ms)

  ● Cart › rounds

    expect(received).toBe(expected)

      at Object.toBe (src/cart.test.js:9:19)

Tests:       1 failed, 1 passed, 2 total
npm ERR! Test failed.  See above for more details.`.split('\n')
const TSC = `▸ Typecheck
Found 0 errors. Watching for file changes.
src/cart.ts(12,5): error TS2322: Type 'string' is not assignable to type 'number'.
src/cart.ts(13,5): error TS2322: Type 'string' is not assignable to type 'number'.

Found 2 errors in the same file, starting at: src/cart.ts:12
Error: Process completed with exit code 2.`.split('\n')

test('V109: the errors of a node:test, a jest and a tsc log: a run is one place, a step’s own script, a count of none and the cleanup are none', () => {
  const said = (l: string[]) => ciErrors(l).map(i => l[i].trim())
  assert.deepEqual(said(NODE), ['✖ rounds to cents (1.2ms)', '✖ failing tests:', '✖ rounds to cents (1.2ms)', '##[error]Process completed with exit code 1.'])
  assert.deepEqual(said(JEST), ['FAIL src/cart.test.js', '✕ rounds (5 ms)', 'npm ERR! Test failed.  See above for more details.'])
  assert.deepEqual(said(TSC), ["src/cart.ts(12,5): error TS2322: Type 'string' is not assignable to type 'number'.", 'Error: Process completed with exit code 2.'])
  assert.deepEqual(ciErrors(['all good', '0 errors']), [])
  assert.equal(ciErrors(Array.from({ length: 300 }, (_, i) => (i % 2 ? 'ok' : 'Error: x'))).length, 50)
})

test('V109: a line’s colors as classes, every other escape out', () => {
  assert.deepEqual(sgrParts('a \x1b[31;1mred\x1b[22m still\x1b[0m b'), [{ t: 'a ', c: '' }, { t: 'red', c: 'sg-red sg-b' }, { t: ' still', c: 'sg-red' }, { t: ' b', c: '' }])
  assert.deepEqual(sgrParts('\x1b[38;5;196mx\x1b[92my\x1b[m'), [{ t: 'x', c: '' }, { t: 'y', c: 'sg-green' }], 'a 256 color: none, its numbers no codes')
  assert.equal(keepSgr('\x1b[2K\x1b[1Gab\x1b[32mc\x1b]8;;https://x\x07d'), 'ab\x1b[32mcd')
  assert.equal(noEsc('\x1b[32mc\x1b[0m'), 'c')
})

test('V109: a file a line names: as it’s said, or under a runner’s own folder, its line with it; no file of the workspace: none', () => {
  const files = new Set(['src/cart.ts', 'test/cart.test.ts', 'package.json'])
  const of = (l: string) => logPaths(l).flatMap(p => (f => (f ? [[f, p.line, l.slice(p.at, p.at + p.len)]] : []))(fileIn(files, p.path)))
  assert.deepEqual(of('      at TestContext.<anonymous> (/home/runner/work/shop/shop/test/cart.test.ts:14:10)').map(x => x.slice(0, 2)), [['test/cart.test.ts', 14]])
  assert.deepEqual(of("src/cart.ts(12,5): error TS2322"), [['src/cart.ts', 12, 'src/cart.ts(12,5)']])
  assert.deepEqual(of('see ./src/cart.ts and package.json, not other.ts:3 or https://example.com/a.ts').map(x => x.slice(0, 2)), [['src/cart.ts', undefined], ['package.json', undefined]])
  assert.deepEqual(of('/tmp/other/package.json'), [], 'a bare name is that file only as it’s said')
  const t0 = performance.now()
  for (let i = 0; i < 500; i++) logPaths('aB3+/xY9'.repeat(250))
  assert.ok(performance.now() - t0 < 2000, 'a megabyte of base64 never holds the window')
})

test('V109: the whole log: its colors kept, a secret masked though a color cuts it, past 5,000 lines or 1 MB its end, said', () => {
  const key = `ghp_${'a1B2'.repeat(9)}`
  const r = ciWhole(['\x1b[32mok\x1b[0m', `token ${key.slice(0, 9)}\x1b[1m${key.slice(9)}\x1b[0m`, 'x'])
  assert.equal(r.cut, undefined)
  assert.ok(!noEsc(r.text).includes(key.slice(9)), r.text)
  assert.ok(r.text.startsWith('\x1b[32mok\x1b[0m\ntoken '))
  const many = ciWhole(Array.from({ length: WHOLE_LINES + 7 }, (_, i) => `l${i}`))
  assert.deepEqual([many.text.split('\n').length, many.text.slice(0, 3), many.cut], [WHOLE_LINES, 'l7\n', "The last 5,000 of its failed steps' 5,007 lines"])
  const big = ciWhole(Array.from({ length: 300 }, () => 'y'.repeat(10_000)))
  assert.ok(Buffer.byteLength(big.text) <= WHOLE_BYTES && big.text.length > WHOLE_BYTES * 0.98 && /^The last \d+ of/.test(big.cut!))
})
