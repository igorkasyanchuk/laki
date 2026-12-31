// A21: laki_guide and laki guide <topic>: the formats tool descriptions used to carry, the same text both ways; no daemon
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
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
  // A74: 0.104.0's ops and window fields, named
  for (const w of ['- wait:', '- mock:', '- measure:', 'timedOut', 'act: clear']) assert.ok(guideOf('browser').includes(w), `browser: ${w}`)
  for (const w of ['stay: true', 'laki.action(name, value)', 'wait: false', 'open: true']) assert.ok(guideOf('show').includes(w), `show: ${w}`)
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

test('A51: the specs skill shows a choice made by eye (option cards, a live page) and records the pick', () => {
  const src = readFileSync(new URL('../src/daemon/skill.ts', import.meta.url), 'utf8')
  const specs = src.slice(src.indexOf('const specsSkill'), src.indexOf('const orchestrateSkill'))
  for (const is of [/laki show "Which look\?" --form <file\.json>/, /laki show --view <page\.html>/, /laki\.answer/, /Write what they picked, and why, into the\s+spec or the brainstorm/]) assert.match(specs, is)
})

test('E141: the specs skill names both ways a step is ticked: a Spec sent to the workspace, a page of the project', () => {
  const src = readFileSync(new URL('../src/daemon/skill.ts', import.meta.url), 'utf8')
  const work = src.slice(src.indexOf('## Working from one', src.indexOf('const specsSkill')), src.indexOf('## Brainstorming with the user'))
  for (const is of ['laki spec done', 'laki_spec_done', 'laki spec undo', 'done: false', '/briefs/', 'laki plan edit', 'laki_plan_edit', 'done runs']) assert.ok(work.includes(is), is)
})

test('A49: laki_show to the phone: its files one by one, the words with the first; one refused says which went; a form or no file: refused', async () => {
  const sent: any[] = []
  const show = tools(async (m, p: any) => {
    if (/key/.test(p.path)) throw new Error('not sent: a key in it')
    return sent.push([m, p.path, p.caption]) as never
  }).find(x => x.name === 'laki_show')!
  await show.run({ to: 'phone', files: ['a.png', 'b.png'], title: 'Week', body: 'Up' })
  assert.deepEqual(sent, [['phoneSend', 'a.png', 'Week\nUp'], ['phoneSend', 'b.png', undefined]])
  await assert.rejects(Promise.resolve(show.run({ to: 'phone', files: ['a.png', 'key.txt'] })), /not sent: a key in it\. Sent already, not again: a\.png/)
  await assert.rejects(Promise.resolve(show.run({ to: 'phone', files: ['key.txt'] })), /^Error: not sent: a key in it$/)
  for (const bad of [{}, { files: ['a.png'], choices: ['Yes'] }]) await assert.rejects(Promise.resolve(show.run({ to: 'phone', ...bad })), /files alone/)
})
