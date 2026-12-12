// W4: workflow fixtures as regression tests: shared simPath (a fixture's event through a workflow, nothing run, a
// model's pick marked) and laki flow check --fixtures with no daemon: a matching one passes, a changed condition fails
// with where the ways part, one with no expect is skipped and counted
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fixtureVars, parse, pathDiff, simPath } from '../src/shared/workflow.ts'

const FLOW = (test: string) => `# Triage
on: pr.opened

## start
next: c

## c
choice: event.pr.title ${test}
- Yes → fix
- No → think

## fix
agent: claude
> Fix it
next: done

## think
decide:
> {{event.pr.title}}
question: urgent · yes/no · Is it urgent?
  yes: someone is blocked
  no: chatter
ok: route

## route
case: steps.think.urgent
- equals "yes" → fix
- else → done

## done
end: success
`

test('W4: simPath: the way a fixture takes, its one good way, an evaluated choice, a model pick marked and ended', async () => {
  const wf = parse(FLOW('contains "fix"'), 'triage').workflow
  assert.deepEqual(parse(FLOW('contains "fix"'), 'triage').problems, [])
  const fix = { event: 'pr.opened', pr: { title: 'fix: the login' }, expect: { workflow: 'triage', path: [] } }
  assert.deepEqual(await simPath(wf, fixtureVars(wf, fix)), { path: ['start', 'c', 'fix', 'done'], end: 'end' })
  const other = await simPath(wf, fixtureVars(wf, { pr: { title: 'docs' } }))
  assert.deepEqual(other.path, ['start', 'c', 'think', 'route?'], 'the model answers think: route is its pick')
  assert.match(other.end, /route: a model's or your pick/)
  assert.deepEqual((await simPath(wf, { task: '' })).path, ['start', 'c?'], 'a value nothing set: yours to pick')
  assert.equal(fixtureVars(wf, fix)['event.expect'], undefined, 'its expect is no event field')
  assert.equal(pathDiff(['a', 'b'], ['a', 'b']), undefined)
  assert.equal(pathDiff(['a', 'b', 'c'], ['a', 'x']), 'from step 2: expected b → c, got x')
  assert.equal(pathDiff(['a'], ['a', 'b']), 'from step 2: expected (the end), got b')
})

test('W4: laki flow check --fixtures, no daemon: ✓ a matching one, ✗ a changed condition with its diff and exit 1, one with no expect skipped and counted', t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-fx-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const dir = join(home, 'repo', '.laki', 'workflows')
  mkdirSync(join(dir, 'fixtures'), { recursive: true })
  writeFileSync(join(dir, 'triage.md'), FLOW('contains "fix"'))
  writeFileSync(join(dir, 'fixtures', 'fix-pr.json'), JSON.stringify({ event: 'pr.opened', pr: { title: 'fix: login' }, expect: { workflow: 'triage', path: ['start', 'c', 'fix', 'done'] } }))
  writeFileSync(join(dir, 'fixtures', 'docs-pr.json'), JSON.stringify({ event: 'pr.opened', pr: { title: 'docs' }, expect: { workflow: 'Triage', path: ['start', 'c', 'think', 'route?'] } }))
  writeFileSync(join(dir, 'fixtures', 'plain.json'), JSON.stringify({ event: 'pr.opened', pr: { title: 'x' } }))
  const cli = (...args: string[]) => {
    try {
      return { code: 0, out: execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', join(import.meta.dirname, '..', 'src', 'cli', 'main.ts'), ...args], { cwd: join(home, 'repo'), env: { ...process.env, HOME: home, LAKI_HOME: join(home, '.laki') }, encoding: 'utf8' }) }
    } catch (e) {
      const x = e as { status: number; stdout: string; stderr: string }
      return { code: x.status, out: x.stdout + x.stderr }
    }
  }
  const ok = cli('flow', 'check', '--fixtures')
  assert.equal(ok.code, 0, ok.out)
  assert.match(ok.out, /✓ docs-pr {2}triage {2}start → c → think → route\?/)
  assert.match(ok.out, /✓ fix-pr {2}triage {2}start → c → fix → done/)
  assert.match(ok.out, /2 checked, 1 without expect skipped/)

  writeFileSync(join(dir, 'triage.md'), FLOW('contains "bug"')) // its condition changed: fix-pr now goes to think
  const bad = cli('flow', 'check', '--fixtures', dir)
  assert.equal(bad.code, 1, bad.out)
  assert.match(bad.out, /✗ fix-pr {2}triage\n {2}from step 3: expected fix → done, got think → route\?/)
  assert.match(bad.out, /✓ docs-pr/)
  const j = JSON.parse(cli('flow', 'check', '--fixtures', '--json').out)
  assert.deepEqual(j.map((x: { fixture: string; ok?: boolean; skipped?: boolean }) => [x.fixture, x.ok ?? null, x.skipped ?? false]), [['docs-pr', true, false], ['fix-pr', false, false], ['plain', null, true]])
})
