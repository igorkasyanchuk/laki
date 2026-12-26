// F75: a bot's chat's slash commands (shared/botSlash.ts): which messages are one, and why one can't run
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseSlash, slashNo, snoozeOf } from '../src/shared/botSlash.ts'

test('parseSlash: a known command alone on one line; a path, an unknown one, two lines or a word before it: a message', () => {
  assert.deepEqual(parseSlash('/task Fix the login'), { cmd: 'task', arg: 'Fix the login' })
  assert.deepEqual(parseSlash('  /snooze   2h  '), { cmd: 'snooze', arg: '2h' })
  assert.deepEqual(parseSlash('/tasks'), { cmd: 'tasks', arg: '' })
  for (const text of ['/usr/bin', '/task/x', '/help', '/Task x', '/', '', 'see /tasks', '/task one\ntwo', '/stop.', '/tasksoon']) assert.equal(parseSlash(text), undefined, text)
})

test('slashNo, snoozeOf: what each takes', () => {
  const no = (text: string, thread?: boolean) => slashNo(parseSlash(text)!, thread)
  for (const ok of ['/remember x', '/goal', '/goal off', '/goal Ship it', '/cost', '/task x', '/tasks', '/fresh', '/stop', '/snooze 30m', '/snooze off']) assert.equal(no(ok), undefined, ok)
  for (const [text, why] of [['/remember', /what\?/], ['/cost now', /takes nothing/], ['/task', /which task/], ['/tasks all', /adds one/], ['/fresh now', /takes nothing/], ['/snooze', /30m, 2h or off/], ['/snooze 2', /30m/], ['/snooze 0h', /30m/], ['/snooze -1h', /30m/], ['/snooze 2d', /30m/]] as const) assert.match(no(text) ?? '', why, text)
  assert.match(no('/fresh', true) ?? '', /main chat/)
  assert.deepEqual(['30m', '2h', 'off', '1.5h', 'soon'].map(snoozeOf), [1800e3, 7200e3, 0, undefined, undefined])
})
