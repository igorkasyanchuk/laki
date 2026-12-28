// shared/testFails.ts: a failing test script's tests, one real-looking sample per runner (test:fast: no daemon)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FAILS_MAX, failsLine, oneLine, testFails, unnamed } from '../src/shared/testFails.ts'
import { testCmd } from '../src/shared/testOne.ts'

const NODE_TAP = `TAP version 13
# Subtest: cart: totals
ok 1 - cart: totals
  ---
  duration_ms: 0.391625
  type: 'test'
  ...
# Subtest: cart: discount
    # Subtest: rounds down
    not ok 1 - rounds down
      ---
      duration_ms: 0.471
      type: 'test'
      location: '/Users/me/shop/test/cart.test.ts:5:11'
      failureType: 'testCodeFailure'
      error: |-
        Expected values to be strictly equal:
        
        2 !== 3
        
      code: 'ERR_ASSERTION'
      name: 'AssertionError'
      expected: 3
      actual: 2
      operator: 'strictEqual'
      stack: |-
        TestContext.<anonymous> (file:///Users/me/shop/test/cart.test.ts:5:46)
        Test.runInAsyncScope (node:async_hooks:226:14)
        Test.run (node:internal/test_runner/test:1402:25)
        Test.start (node:internal/test_runner/test:1262:17)
        TestContext.test (node:internal/test_runner/test:400:20)
        TestContext.<anonymous> (file:///Users/me/shop/test/cart.test.ts:5:11)
        Test.runInAsyncScope (node:async_hooks:226:14)
        Test.run (node:internal/test_runner/test:1402:25)
        Test.processPendingSubtests (node:internal/test_runner/test:974:18)
        Test.postRun (node:internal/test_runner/test:1542:19)
      ...
    # Subtest: applies once
    ok 2 - applies once
      ---
      duration_ms: 0.063167
      type: 'test'
      ...
    1..2
not ok 2 - cart: discount
  ---
  duration_ms: 0.797875
  type: 'test'
  location: '/Users/me/shop/test/cart.test.ts:4:1'
  failureType: 'subtestsFailed'
  error: '1 subtest failed'
  code: 'ERR_TEST_FAILURE'
  ...
1..2
# tests 4
# suites 0
# pass 2
# fail 2
# cancelled 0
# skipped 0
`

const NODE_SPEC = `✔ cart: totals (0.32125ms)
▶ cart: discount
  ✖ rounds down (0.413083ms)
  ✔ applies once (0.045583ms)
✖ cart: discount (0.681833ms)
ℹ tests 4
ℹ suites 0
ℹ pass 2
ℹ fail 2
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 91.312292

✖ failing tests:

test at test/cart.test.ts:5:11
✖ rounds down (0.413083ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly equal:
  
  2 !== 3
  
      at TestContext.<anonymous> (file:///Users/me/shop/test/cart.test.ts:5:46)
      at Test.runInAsyncScope (node:async_hooks:226:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.start (node:internal/test_runner/test:1262:17)
      at TestContext.test (node:internal/test_runner/test:400:20)
      at TestContext.<anonymous> (file:///Users/me/shop/test/cart.test.ts:5:11)
      at Test.runInAsyncScope (node:async_hooks:226:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: 2,
    expected: 3,
    operator: 'strictEqual',
    diff: 'simple'
  }
`

const JEST = `
 PASS  src/cart/total.test.ts
 FAIL  src/cart/discount.test.ts
  ● Discount › rounds to the cent

    expect(received).toBe(expected) // Object.is equality

    Expected: 9.99
    Received: 9.989999

      12 |   it('rounds to the cent', () => {
    > 13 |     expect(discount(11.1, 0.1)).toBe(9.99)
         |                                 ^
      14 |   })

      at Object.<anonymous> (src/cart/discount.test.ts:13:33)

  ● Discount › never below zero

    expect(received).toBeGreaterThanOrEqual(expected)

      at Object.<anonymous> (src/cart/discount.test.ts:21:30)

Test Suites: 1 failed, 1 passed, 2 total
Tests:       2 failed, 14 passed, 16 total
Snapshots:   0 total
Time:        1.204 s
`

const VITEST = `
 ✓ src/cart/total.test.ts (6 tests) 4ms
 ❯ src/cart/discount.test.ts (3 tests | 1 failed) 7ms
   × Discount > rounds to the cent 3ms
     → expected 9.989999 to be 9.99 // Object.is equality

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  src/cart/discount.test.ts > Discount > rounds to the cent
AssertionError: expected 9.989999 to be 9.99 // Object.is equality
 ❯ src/cart/discount.test.ts:13:33
     11|   it('rounds to the cent', () => {
     12|     expect(discount(11.1, 0.1)).toBe(9.99)

 Test Files  1 failed | 1 passed (2)
      Tests  1 failed | 8 passed (9)
`

const PYTEST = `
============================= test session starts ==============================
collected 12 items

tests/test_cart.py ..F.........                                          [100%]

=================================== FAILURES ===================================
_________________________ TestDiscount.test_rounds _________________________

self = <tests.test_cart.TestDiscount object at 0x104b2a5d0>

    def test_rounds(self):
>       assert discount(11.1, 0.1) == 9.99
E       assert 9.989999 == 9.99

tests/test_cart.py:14: AssertionError
=========================== short test summary info ============================
FAILED tests/test_cart.py::TestDiscount::test_rounds - assert 9.989999 == 9.99
========================= 1 failed, 11 passed in 0.08s =========================
`

const RSPEC = `
..F..

Failures:

  1) Cart discount rounds to the cent
     Failure/Error: expect(cart.discount).to eq(9.99)

       expected: 9.99
            got: 9.989999

     # ./spec/models/cart_spec.rb:14:in \`block (3 levels) in <top (required)>'

Finished in 0.0213 seconds (files took 0.31 seconds to load)
5 examples, 1 failure

Failed examples:

rspec ./spec/models/cart_spec.rb:12 # Cart discount rounds to the cent
`

const GO = `
=== RUN   TestTotal
--- PASS: TestTotal (0.00s)
=== RUN   TestDiscount
    cart_test.go:21: discount(11.1, 0.1) = 9.989999, want 9.99
--- FAIL: TestDiscount (0.00s)
FAIL
FAIL\texample.com/shop/cart\t0.004s
`

// F122: and which runner it was
const RUNS: Record<string, string> = { node: NODE_TAP + NODE_SPEC, jest: JEST, vitest: VITEST, pytest: PYTEST, rspec: RSPEC, go: GO }
const fails = (out: string) => (({ runner, ...f }) => (assert.ok(RUNS[runner!].includes(out), runner), f))(testFails(out)!)
test('testFails: one sample per runner', () => {
  assert.deepEqual(fails(NODE_TAP), { failed: 2, total: 4, tests: [{ name: 'rounds down', file: '/Users/me/shop/test/cart.test.ts', line: 5 }] }, 'TAP: the subtest, not its parent')
  assert.deepEqual(fails(NODE_SPEC), { failed: 2, total: 4, tests: [{ name: 'rounds down', file: 'test/cart.test.ts', line: 5 }] })
  assert.deepEqual(fails(JEST), {
    failed: 2,
    total: 16,
    tests: [
      { name: 'Discount › rounds to the cent', file: 'src/cart/discount.test.ts', line: 13 },
      { name: 'Discount › never below zero', file: 'src/cart/discount.test.ts', line: 21 },
    ],
  })
  assert.deepEqual(fails(VITEST), { failed: 1, total: 9, tests: [{ name: 'Discount › rounds to the cent', file: 'src/cart/discount.test.ts', line: 13 }] })
  assert.deepEqual(fails(PYTEST), { failed: 1, total: 12, tests: [{ name: 'TestDiscount::test_rounds', file: 'tests/test_cart.py', line: 14 }] })
  assert.deepEqual(fails(RSPEC), { failed: 1, total: 5, tests: [{ name: 'Cart discount rounds to the cent', file: 'spec/models/cart_spec.rb', line: 12 }] })
  assert.deepEqual(fails(GO), { failed: 1, total: 2, tests: [{ name: 'TestDiscount', file: 'cart_test.go', line: 21 }] })
})

test('F172: unnamed: a test file that never ran, a fixture’s error or a threshold beside the failed tests it names', () => {
  const more = (out: string) => unnamed(out, testFails(out)!)
  for (const out of [VITEST, PYTEST, RSPEC, GO]) assert.equal(more(out), false, out.slice(0, 200))
  const jest = ' FAIL  src/a.test.ts\n  ● adds\n\n    at a (src/a.test.ts:3:1)\n\nTest Suites: 1 failed, 1 total\nTests:       1 failed, 1 total\n'
  assert.equal(more(jest), false)
  assert.equal(more(jest.replace('Suites: 1 failed', 'Suites: 2 failed')), true)
  assert.equal(more(`${jest} FAIL  src/b.test.ts\n  ● Test suite failed to run\n`), true)
  assert.equal(more('FAILED tests/test_a.py::test_x - assert 1\nERROR tests/test_a.py::test_y - fixture\n==== 1 failed, 1 error in 0.1s ====\n'), true)
  assert.equal(more(`${GO}FAIL\texample.com/shop/tax [build failed]\n`), true)
})

test('F122: names as the runner has them: TAP escapes # and \\, a pytest parameter has spaces, brackets or a dash', () => {
  const one = (out: string) => (f => [f.tests[0].name, testCmd(f.runner, { ...f.tests[0], file: 'a.test.ts' })])(testFails(out)!)
  assert.deepEqual(one("not ok 1 - \\#12: a\\\\b\n  ---\n  location: '/x/a.test.ts:2:1'\n  ...\n"), ['#12: a\\b', "node --test --test-name-pattern='#12: a\\\\b$' a.test.ts"])
  const py = (l: string) => testFails(`FAILED tests/test_a.py::${l}\n`)!.tests[0].name
  assert.deepEqual(['test_x', 'test_x - assert [1] == [2]', 'TestA::test_x[1-a b] - assert [1] == [2]', 'test_x[a - b]', 'test_x[a::b c] - no'].map(py), ['test_x', 'test_x', 'TestA::test_x[1-a b]', 'test_x[a - b]', 'test_x[a::b c]'])
})

test('testFails: colors stripped, none recognized, capped at 20, the line for the agent', () => {
  assert.equal(testFails('\x1b[31mError: tsc found 3 errors\x1b[0m\nexit 2'), undefined)
  assert.equal(testFails(''), undefined)
  const many = Array.from({ length: 30 }, (_, i) => `rspec ./spec/a_spec.rb:${i + 1} # case ${i}`).join('\n') + '\n30 examples, 30 failures'
  const f = testFails(`\x1b[32m${many}\x1b[0m`)!
  assert.equal(f.tests.length, FAILS_MAX)
  assert.equal(f.failed, 30)
  assert.match(failsLine(f), /^Failed tests \(30 of 30\): case 0 \(spec\/a_spec.rb:1\); .*; and 10 more$/)
  assert.equal(failsLine(testFails(GO)!), 'Failed tests (1 of 2): TestDiscount (cart_test.go:21)')
})

test("F122: testCmd: each runner's one test, quotes and brackets as they are, the project's own; none for what isn't sure", () => {
  const t = { name: "adds (a) it's $5 | \"x\"", file: 'test/cart.test.ts', line: 5 }
  assert.equal(testCmd('node', t), `node --test --test-name-pattern='adds \\(a\\) it'\\''s \\$5 \\| "x"$' test/cart.test.ts`)
  assert.equal(testCmd('jest', { name: 'Cart › rounds', file: 'a b.test.ts' }), "npx jest 'a b.test.ts' -t 'Cart rounds$'")
  assert.equal(testCmd('vitest', { name: 'Cart › rounds', file: '-x.test.ts' }), "npx vitest run ./-x.test.ts -t 'Cart rounds$'")
  assert.equal(testCmd('pytest', { name: 'TestCart::test_a[1-x y]', file: 'tests/test_cart.py' }), "pytest 'tests/test_cart.py::TestCart::test_a[1-x y]'")
  assert.equal(testCmd('rspec', { name: 'x', file: 'spec/a_spec.rb', line: 12 }), 'bundle exec rspec spec/a_spec.rb:12')
  assert.equal(testCmd('go', { name: 'TestA/one_two', file: 'cart/a_test.go' }), "go test ./cart -run '^TestA$/^one_two$'")
  assert.equal(testCmd('go', { name: 'TestA', file: 'a_test.go' }), "go test ./... -run '^TestA$'")
  assert.equal(testCmd(undefined, t, 'npm run one -- --name={name} {file}'), `npm run one -- --name='adds (a) it'\\''s $5 | "x"' test/cart.test.ts`)
  for (const x of [testCmd(undefined, t), testCmd('node', { name: 'a' }), testCmd('node', { ...t, name: 'a\nb' }), testCmd('rspec', { name: 'x', file: 'a_spec.rb' }), testCmd(undefined, { name: 'a' }, 'x {file}')]) assert.equal(x, undefined)
  assert.equal(oneLine({ failed: 2, tests: [{ name: 'a', cmd: 'x' }, { name: 'b' }] }), 'Run one alone: x\n')
  assert.equal(oneLine({ failed: 1, tests: [{ name: 'b' }] }), '')
})
