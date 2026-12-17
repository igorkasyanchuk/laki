// A21: laki_guide and laki guide <topic>: the formats tool descriptions used to carry, the same text both ways; no daemon
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { DIAGRAM_FORMAT, BRAINSTORM_OUTPUT } from '../src/shared/plans.ts'
import { GUIDES, guideOf, tools } from '../src/shared/tools.ts'
import { WORKFLOW_FORMAT } from '../src/shared/workflow.ts'

test('A21: laki_guide gives each format, laki guide prints the same, an unknown topic is refused', async t => {
  assert.deepEqual(Object.keys(GUIDES), ['workflow', 'diagram', 'brainstorm', 'browser', 'ui', 'show'])
  assert.equal(guideOf('workflow'), WORKFLOW_FORMAT)
  assert.ok(guideOf('diagram').startsWith(DIAGRAM_FORMAT))
  assert.equal(guideOf('Brainstorm'), BRAINSTORM_OUTPUT)
  assert.match(guideOf('browser'), /snapshot: its interactive elements/)
  assert.throws(() => guideOf('nope'), /topic: workflow, diagram, brainstorm, browser/)
  const tool = tools((() => Promise.reject(new Error('no daemon'))) as never).find(x => x.name === 'laki_guide')!
  assert.equal(tool.does, 'read')
  assert.equal(await tool.run({ topic: 'workflow' }), WORKFLOW_FORMAT, 'no daemon call')
  // the tools that carried a format name it instead
  for (const [name, topic] of [['laki_workflow_write', 'workflow'], ['laki_plan_write', 'brainstorm'], ['laki_plan_edit', 'diagram'], ['laki_browser', 'browser']])
    assert.match(tools((() => Promise.resolve()) as never).find(x => x.name === name)!.description, new RegExp(`laki_guide\\('${topic}'\\)`), name)
  const home = mkdtempSync(join(tmpdir(), 'laki-guide-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const cli = (...args: string[]) => {
    try {
      return { code: 0, out: execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', join(import.meta.dirname, '..', 'src', 'cli', 'main.ts'), ...args], { env: { ...process.env, HOME: home, LAKI_HOME: join(home, '.laki') }, encoding: 'utf8' }) }
    } catch (e) {
      const x = e as { status: number; stdout: string; stderr: string }
      return { code: x.status, out: x.stdout + x.stderr }
    }
  }
  assert.equal(cli('guide', 'diagram').out.trim(), guideOf('diagram').trim())
  assert.equal(existsSync(join(home, '.laki', 'daemon.json')), false, 'no daemon started')
  const bad = cli('guide')
  assert.equal(bad.code, 1)
  assert.match(bad.out, /usage: laki guide <workflow\|diagram\|brainstorm\|browser\|ui\|show>/)
})
