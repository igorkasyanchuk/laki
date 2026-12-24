// npm run test:release (scripts/test-rerun.ts): which files of a run go again alone, from .test-history.jsonl's lines,
// and test:report counting a rerun that passed as flaky. No daemon: test:fast
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { toRerun } from '../scripts/test-rerun.ts'
import { parse, report, reportText } from '../scripts/test-report.ts'

const line = (o: object) => JSON.stringify({ ms: 1000, slow: 1, load: 1, ...o })
const history = [
  line({ date: '2026-11-19T09:00:00.000Z', sha: 'abc', file: 'test/pr.test.ts', pass: false }), // before this run
  line({ date: '2026-11-19T10:00:01.000Z', sha: 'old', file: 'test/api.test.ts', pass: false }), // another sha
  line({ date: '2026-11-19T10:00:02.000Z', sha: 'abc', file: 'test/cli.test.ts', pass: true }),
  line({ date: '2026-11-19T10:00:03.000Z', sha: 'abc', file: 'test/widget-events.test.ts', pass: false, failed: ['a PR checks wait'] }),
  'not json',
  line({ date: '2026-11-19T10:00:04.000Z', sha: 'abc', file: 'test/core-b.test.ts', pass: false }),
  line({ date: '2026-11-19T10:00:05.000Z', sha: 'abc', file: 'test/widget-events.test.ts', pass: false }), // twice: once in the list
  line({ date: '2026-11-19T10:00:06.000Z', sha: 'abc', file: 'test/shells.test.ts', pass: false, rerun: true }), // a rerun's own
].join('\n')

test("toRerun: this run's failed files (its sha, since it began), each once, not a rerun's", () => {
  assert.deepEqual(toRerun(parse(history), 'abc', '2026-11-19T10:00:00.000Z'), ['test/widget-events.test.ts', 'test/core-b.test.ts'])
  assert.deepEqual(toRerun(parse(history), 'abc', '2026-11-19T11:00:00.000Z'), [], 'none since then')
  assert.deepEqual(toRerun([], 'abc', ''), [])
  // one that didn't load, or was killed, has no line: it failed too. No line of this run at all: the build failed
  const all = ['test/core-b.test.ts', 'test/never-loaded.test.ts']
  assert.deepEqual(toRerun(parse(history), 'abc', '2026-11-19T10:00:00.000Z', all).filter(f => all.includes(f)), all)
  assert.deepEqual(toRerun(parse(history), 'none', '2026-11-19T10:00:00.000Z', all), [])
})

// the script itself where there's no git, as in linux.sh's container; its npm: two files fail and one leaves
// no line (it didn't load), then each runs alone as it's told
test('npm run test:release: a failed file once more alone; it passes: 0, flaky; one that fails twice: 1; both said, into --said too', t => {
  const dir = mkdtempSync(join(tmpdir(), 'laki-rerun-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'test'))
  for (const f of ['a', 'b', 'c']) writeFileSync(join(dir, `test/${f}.test.ts`), '')
  const failed = (f: string) => JSON.stringify({ date: '2999-01-01T00:00:00.000Z', sha: '?', file: f, ms: 1, pass: false })
  writeFileSync(join(dir, 'npm'), `#!/bin/sh
echo "$*" >> calls
[ "$1" = test ] && { [ "$BAD" = none ] && exit 0; printf '%s\\n' '${failed('test/a.test.ts')}' '${failed('test/b.test.ts')}' > .test-history.jsonl; exit 1; }
[ "$4" != "$BAD" ]
`, { mode: 0o755 })
  const go = (BAD: string) => {
    for (const f of ['said', 'calls', '.test-history.jsonl']) rmSync(join(dir, f), { force: true })
    const r = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(new URL('../scripts/test-rerun.ts', import.meta.url)), '--said=said'], { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CEILING_DIRECTORIES: dirname(dir), PATH: `${dir}:${process.env.PATH}`, BAD } })
    return { code: r.status, out: r.stdout + r.stderr, said: existsSync(join(dir, 'said')) ? readFileSync(join(dir, 'said'), 'utf8') : '', calls: readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n') }
  }
  const ok = go('')
  assert.deepEqual([ok.code, ok.said, ok.calls], [0, 'flaky: test/a.test.ts\nflaky: test/b.test.ts\nflaky: test/c.test.ts\n', ['test', ...['a', 'b', 'c'].map(f => `run test:one -- test/${f}.test.ts`)]])
  assert.match(ok.out, /test\/a\.test\.ts failed: once more, alone/)
  const bad = go('test/b.test.ts')
  assert.deepEqual([bad.code, bad.said], [1, 'flaky: test/a.test.ts\nflaky: test/c.test.ts\nfailed twice: test/b.test.ts\n'])
  assert.match(bad.out, /^failed twice: test\/b\.test\.ts$/m)
  assert.equal(go('test/c.test.ts').code, 1, 'one that never loads stops it, whatever the others do alone')
  assert.deepEqual([go('none').code, go('none').said], [0, ''], 'all passed: nothing again')
})

test("test:report: a file a release's rerun passed is flaky, with how often", () => {
  const runs = parse([history, line({ date: '2026-11-19T10:01:00.000Z', sha: 'abc', file: 'test/core-b.test.ts', pass: true, rerun: true })].join('\n'))
  const f = report(runs).flaky.find(x => x.file === 'test/core-b.test.ts')
  assert.equal(f?.reruns, 1)
  assert.match(reportText(report(runs)), /core-b\.test\.ts: .*passed alone after a release's run 1×/)
})
