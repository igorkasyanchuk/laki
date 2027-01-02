// R384: a stop between two writes of state.json: the one due next is written by the stop itself. In this process, no daemon
// (saveStop ends this process's saves: a file of its own)
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { tmp } from './tmp.ts'

const home = tmp({ after: (f?: unknown) => void process.on('exit', f as () => void) } as Parameters<typeof tmp>[0], 'save-stop')
Object.assign(process.env, { HOME: home, LAKI_HOME: join(home, 'data') }) // core reads them as it loads: never yours
mkdirSync(join(home, 'data'))
const core = await import('../src/daemon/core.ts')
core.load()
const { save, saveFlush, saveStop } = await import('../src/daemon/stateSave.ts')

test('R384: saveStop as one write has ended and the next has not begun: the last change is on disk', async () => {
  const note = (x: string) => ((core.state.settings = { ...core.state.settings, editor: x }), save(), saveFlush()!)
  const first = note('one')
  const stopped = first.then(() => saveStop()) // right as it ends, before the one below starts
  const second = note('two')
  await stopped
  assert.equal(JSON.parse(readFileSync(join(home, 'data', 'state.json'), 'utf8')).settings.editor, 'two')
  await second
})
