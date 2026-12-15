// R24, R25: what's typed into a tab: a queued message whose session ends on the way is kept, first in the queue; a
// failed one never stops the next (daemon/queue.ts typeInto, deliver)
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { until } from './helpers.ts'

const home = mkdtempSync(join(tmpdir(), 'laki-queue-'))
Object.assign(process.env, { HOME: home, LAKI_HOME: join(home, 'data') }) // core reads them as it loads: never yours
mkdirSync(join(home, 'data'))
const core = await import('../src/daemon/core.ts')
core.load()
const { rtOf, sessions, state } = core // state: as loaded
const { deliver, typeInto } = await import('../src/daemon/queue.ts')
const { Session } = await import('../src/daemon/session.ts')
const unhandled: unknown[] = []
process.on('unhandledRejection', e => unhandled.push(e))

// an agent's stand-in: cat says back each line it's given
const start = (tab: string) => {
  const s = new Session(tab, '/bin/sh', ['-c', 'echo ready; exec cat'], { cwd: '/tmp', env: { PATH: process.env.PATH ?? '' }, cols: 80, rows: 12 })
  sessions.set(tab, s)
  return s
}
const ready = (s: InstanceType<typeof Session>) => until(() => s.screenText(12).includes('ready'), 'it runs')
test.after(() => [...sessions.values()].forEach(s => s.pty.kill('SIGKILL')))
process.on('exit', () => rmSync(home, { recursive: true, force: true })) // after its last save

test('R25: a message that fails (its text, the terminal) resolves false and the next one is typed; nothing unhandled', async () => {
  const s = start('t-fail')
  await ready(s)
  assert.equal(await typeInto(s, Promise.reject(new Error('boom'))), false)
  assert.equal(await typeInto(s, 'second'), true)
  await until(() => s.screenText(12).split('second').length > 2, 'typed, and said back by cat')
  const write = s.pty.write
  s.pty.write = () => {
    s.pty.write = write
    throw new Error('EIO')
  }
  assert.deepEqual(await Promise.all([typeInto(s, 'lost'), typeInto(s, 'third')]), [false, true])
  await until(() => s.screenText(12).split('third').length > 2, 'the one after it')
  assert.ok(!s.screenText(12).includes('lost'))
  s.pty.kill('SIGKILL')
  await until(() => s.exited, 'ended')
  assert.equal(await typeInto(s, 'nobody'), false)
  assert.equal(s.write('x'), false)
  assert.deepEqual(unhandled, [])
})

test('R24: a queued message whose session ends while it is typed stays first in the queue, and goes once the tab is up again', async () => {
  state.workspaces.push({ id: 'w', project: 'p', path: '/tmp', branch: '', base: '', kind: 'local', created: 1, port: 0 } as (typeof state.workspaces)[number])
  const tab = { id: 't-queue', workspace: 'w', kind: 'agent', preset: 'claude', name: 'claude', queue: ['first', 'then this'] } as (typeof state.tabs)[number]
  state.tabs.push(tab)
  const r = rtOf(tab.id)
  Object.assign(r, { status: 'idle', noteDue: 'a note' })
  const s = start(tab.id)
  await ready(s)
  assert.equal(deliver(tab.id), true)
  assert.deepEqual([tab.queue, r.status, r.noteDue], [['then this'], 'running', undefined])
  r.status = 'idle'
  assert.equal(deliver(tab.id), false, 'one at a time')
  r.status = 'running'
  s.pty.kill('SIGKILL') // within the wait before its Enter
  await until(() => tab.queue?.length === 2, 'kept')
  assert.deepEqual([tab.queue, r.status, r.noteDue], [['first', 'then this'], 'idle', 'a note'])
  assert.equal(deliver(tab.id), false, 'no session: it waits')
  const again = start(tab.id)
  await ready(again)
  assert.equal(deliver(tab.id), true)
  await until(() => again.screenText(12).split('first').length > 2, 'typed in')
  assert.deepEqual(tab.queue, ['then this'])
  // closed meanwhile: nothing to put it back in
  await until(() => ((r.status = 'idle'), deliver(tab.id)), 'the next')
  state.tabs.splice(state.tabs.indexOf(tab), 1)
  again.kill()
  await until(() => again.exited, 'ended')
  assert.equal(tab.queue, undefined)
  assert.deepEqual(unhandled, [])
})
