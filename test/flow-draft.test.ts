// Save as a workflow (shared/flowDraft.ts): a workspace's facts as a workflow file, in the Feature to PR template's
// shapes, that the workflow checker passes (laki flow check). test:fast: no daemon
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { flowDraft } from '../src/shared/flowDraft.ts'
import { check, parse } from '../src/shared/workflow.ts'

const ok = (text: string) => {
  const { workflow, problems } = parse(text, 'draft')
  assert.deepEqual([...problems, ...check(workflow)], [], text)
  return workflow
}
const kinds = (text: string) => ok(text).blocks.map(b => `${b.id}:${b.kind}`)

test('flowDraft: no checks: a start, its agent and a Done end, kept when done', () => {
  const text = flowDraft({ name: 'Fix the login', prompt: 'fix the login redirect', agent: 'claude', perm: 'acceptEdits' })
  assert.deepEqual(kinds(text), ['start:start', 'build:agent', 'done:end'])
  assert.match(text, /^# Fix the login\n/)
  assert.match(text, /when done: keep/)
  assert.match(text, /agent: claude · perm: acceptEdits · session: new/)
  assert.match(text, /fix the login redirect/)
})

test('flowDraft: checks only: its scripts in one run retried twice, a Stopped end', () => {
  const text = flowDraft({ name: 'Tidy', agent: 'codex', checks: [{ name: 'lint', cmd: 'npm run lint' }, { name: 'test', cmd: 'npm test' }] })
  assert.deepEqual(kinds(text), ['start:start', 'build:agent', 'test:run', 'stopped:end'])
  assert.match(text, /run: npm run lint && npm test\nretry: 2\nfail: stopped/)
})

test('flowDraft: shipped with CI: tests, a PR and CI as the template has them; laki flow check passes it', () => {
  const text = flowDraft({ name: 'Dark mode', prompt: 'add dark mode', agent: 'reviewer', perm: 'plan', checks: [{ name: 'test', cmd: 'npm test' }], shipped: true, ci: true })
  assert.deepEqual(kinds(text), ['start:start', 'build:agent', 'test:run', 'ship:action', 'ci:wait', 'stopped:end'])
  assert.match(text, /when done: archive/)
  assert.match(text, /## ship\nname: Open a PR\naction: ship\n> \{\{task\}\}\nok: ci\nerror: stopped/)
  const d = mkdtempSync(join(tmpdir(), 'laki-draft-'))
  try {
    writeFileSync(join(d, 'dark-mode.md'), text)
    const out = execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(new URL('../src/cli/main.ts', import.meta.url)), 'flow', 'check', join(d, 'dark-mode.md')], { encoding: 'utf8', env: { ...process.env, HOME: d, LAKI_HOME: join(d, 'data') } })
    assert.match(out, /^✓ Dark mode/)
  } finally {
    rmSync(d, { recursive: true, force: true })
  }
})
