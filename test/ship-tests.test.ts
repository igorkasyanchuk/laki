// U3: weakened tests in a diff (shared/shipTests.ts): a deleted test file, a skip or only added, assertions gone well
// past the ones added; a move or a rewrite isn't one. No daemon
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findWeakenedTests, weakenedLine } from '../src/shared/shipTests.ts'

const file = (path: string, hunk: string, head = '') => `diff --git a/${path} b/${path}\n${head}index 1111111..2222222 100644\n--- a/${path}\n+++ b/${path}\n@@ -1,0 +10,0 @@\n${hunk}`
const deleted = (path: string) => `diff --git a/${path} b/${path}\ndeleted file mode 100644\nindex 1111111..0000000\n`

test('U3: JS and TS skips and focus, Python, Go and a deleted test file', () => {
  const diff = [
    file('src/a.test.ts', "+it.skip('works', () => {\n+describe.only('x', () => {\n+  xit('old', () => {})\n"),
    file('tests/test_api.py', '+@pytest.mark.skip(reason="flaky")\n+def test_x():\n'),
    file('pkg/api_test.go', '+\tt.Skip("later")\n'),
    file('src/app.ts', "+it.skip('not a test file')\n"),
    deleted('src/__tests__/b.js'),
  ].join('\n')
  const w = findWeakenedTests(diff)
  assert.deepEqual(w.map(weakenedLine), ["src/a.test.ts:10: it.skip('works', () => {", "src/a.test.ts:11: describe.only('x', () => {", "src/a.test.ts:12: xit('old', () => {})", 'tests/test_api.py:10: @pytest.mark.skip(reason="flaky")', 'pkg/api_test.go:10: t.Skip("later")', 'src/__tests__/b.js: deleted'])
})

test('U3: assertions gone past those added; a move to another file and an even rewrite are fine', () => {
  const gone = file('src/c.spec.ts', "-  expect(a).toBe(1)\n-  expect(b).toBe(2)\n-  expect(c).toBe(3)\n-  expect(d).toBe(4)\n+  expect(true).toBe(true)\n")
  assert.deepEqual(findWeakenedTests(gone), [{ file: 'src/c.spec.ts', kind: 'asserts', lost: 3 }])
  // the same lines moved to another test file
  const moved = [file('src/c.spec.ts', '-  expect(a).toBe(1)\n-  expect(b).toBe(2)\n-  expect(c).toBe(3)\n-  expect(d).toBe(4)\n'), file('src/d.spec.ts', '+  expect(a).toBe(1)\n+  expect(b).toBe(2)\n+  expect(c).toBe(3)\n+  expect(d).toBe(4)\n')].join('\n')
  assert.deepEqual(findWeakenedTests(moved), [])
  // rewritten one for one
  const even = file('tests/test_m.py', '-    assert x == 1\n-    assert y == 2\n-    assertEqual(z, 3)\n+    assert x == 2\n+    assert y == 3\n+    self.assertEqual(z, 4)\n')
  assert.deepEqual(findWeakenedTests(even), [])
  // a removed SQL comment line ("-- x") inside a hunk isn't a header
  assert.deepEqual(findWeakenedTests(file('db/q.test.sql', '--- a comment\n')), [])
  assert.deepEqual(findWeakenedTests(''), [])
})

test('U3: a test file moved (git diff -M) is no deleted one; model.fit( is no focus; a move out of the tests is', () => {
  const moved = 'diff --git a/src/a.test.ts b/test/a.test.ts\nsimilarity index 100%\nrename from src/a.test.ts\nrename to test/a.test.ts\n'
  assert.deepEqual(findWeakenedTests(moved), [])
  assert.deepEqual(findWeakenedTests(file('tests/test_ml.py', '+    model.fit(X, y)\n+    net.xit(1)\n')), [])
  assert.deepEqual(findWeakenedTests(file('src/a.test.ts', "+fit('only this', () => {})\n")).map(w => w.kind), ['skip'])
  const out = 'diff --git a/src/a.test.ts b/src/a.ts\nsimilarity index 90%\nrename from src/a.test.ts\nrename to src/a.ts\n'
  assert.deepEqual(findWeakenedTests(out), [{ file: 'src/a.test.ts', kind: 'deleted' }])
})
