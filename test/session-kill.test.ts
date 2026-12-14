// R26: a closed tab's program that traps SIGHUP still ends (SIGKILL LAKI_KILL_MS later), its mirror let go once, and
// nothing is written to it after
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Session } from '../src/daemon/session.ts'
import { sleep, until } from './helpers.ts'

const running = (pid: number) => {
  try {
    return process.kill(pid, 0)
  } catch {
    return false
  }
}

test('R26: Session.kill(): a program that traps SIGHUP gets SIGKILL; its exit and late output after the mirror goes throw nothing', async t => {
  process.env.LAKI_KILL_MS = '300'
  t.after(() => delete process.env.LAKI_KILL_MS)
  const s = new Session('k', '/bin/sh', ['-c', "trap '' HUP; echo ready; sleep 60"], { cwd: '/tmp', env: { PATH: process.env.PATH ?? '' }, cols: 60, rows: 12 })
  let code: number | undefined
  s.onExit = c => (code = c)
  const sent: unknown[] = []
  s.attach({ id: 1, send: m => sent.push(m) }, 60, 12, () => {})
  await until(() => sent.some((m: any) => m.ev === 'data' && m.d.includes('ready')), 'it runs, HUP trapped')
  const pid = s.pty.pid
  s.kill()
  assert.deepEqual(sent.at(-1), { ev: 'exit', tab: 'k', code: -1 }, 'its clients told at once')
  await sleep(150)
  assert.ok(running(pid), 'SIGHUP alone leaves it')
  await until(() => code !== undefined, 'SIGKILL ended it')
  assert.equal(code, 128 + 9)
  assert.ok(!running(pid))
  s.output('late\r\n') // after its mirror went: nothing written, nothing thrown
  await s.flushed()
  await sleep(1100) // kill()'s own dispose, a second time: nothing
})
