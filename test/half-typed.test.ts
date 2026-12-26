// R184: nothing Laki types joins a line you have half typed in an agent's terminal: it waits, says why, and goes alone
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boxEmpty } from '../src/daemon/core.ts'
import { queueWhy } from '../src/shared/queueText.ts'
import { fresh, sleep, until } from './helpers.ts'


test('half a line of yours in its box: a queued message, a send of yours and one into the turn wait; ⏎, ⌃U or an emptied box lets them go, once each; Send now goes at once', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'h' })
  const tab = (await until(() => rig.tab(w.id), 'its agent')).id
  await until(async () => /> $/m.test(await rig.screen(tab)), 'its prompt')
  const at = () => rig.tab(w.id)
  const key = (data: string) => rig.rpc('input', { tab, data })
  const send = (text: string, o = {}) => rig.rpc('send', { target: tab, text, whenIdle: true, ...o })
  const times = async (x: string) => (await rig.screen(tab)).split(`answer: ${x}`).length - 1

  await key('half a li')
  assert.ok((await at()).typing > 0, 'the view says it')
  assert.deepEqual(await send('mine', { steer: true }), { tab, queued: 1, why: 'you are typing in its box' })
  assert.equal((await rig.rpc('send', { target: tab, text: "a bot's", agent: true })).queued, 2, 'sent for now: it waits too')
  await sleep(1200)
  assert.equal((await at()).queue.length, 2)
  assert.ok(!(await rig.screen(tab)).includes('mine'))
  // yours goes with ⏎, alone; then what waited, one a turn
  await key('ne\r')
  await until(async () => (await times('half a line')) === 1, 'yours alone')
  // yours may go into the turn your line began (Send at once): the fake gives a line it reads mid-turn no answer of its own
  await until(async () => ((await times('mine')) === 1 || /^mine$/m.test(await rig.screen(tab))) && (await times("a bot's")) === 1, 'then each alone')
  assert.equal((await at()).typing, undefined)

  // into a running turn too; ⌃U empties the box
  await until(async () => (await at()).status === 'idle', 'idle')
  await key('x')
  assert.equal((await send('after ⌃U')).queued, 1)
  await key('\x15')
  await until(async () => (await times('after ⌃U')) === 1, 'delivered')

  // emptied a key at a time: seen on its screen
  await until(async () => (await at()).status === 'idle', 'idle')
  await key('ab')
  assert.equal((await send('after backspaces')).queued, 1)
  await key('\x7f\x7f')
  await until(async () => (await times('after backspaces')) === 1, 'delivered once its box is empty')

  // Send now: at once, as you asked
  await until(async () => (await at()).status === 'idle', 'idle')
  await key('kept ')
  assert.equal((await send('now')).queued, 1)
  await rig.rpc('queueNow', { target: tab, tab })
  await until(async () => (await rig.screen(tab)).includes('now'), 'typed')
  assert.equal((await at()).queue, undefined)

  // a paste is typing too: since now, not since 1970
  await until(async () => (await at()).status === 'idle', 'idle')
  const before = Date.now()
  await key('\x1b[200~pasted words\x1b[201~')
  assert.ok((await at()).typing >= before)
  assert.equal((await send('after a paste')).why, 'you are typing in its box')
})

test('boxEmpty: the last prompt line and the one under it; queueWhy names an old half line', () => {
  for (const s of ['answer\n> ', '╭──╮\n│ > │\n╰──╯\n  ? for shortcuts', '────\n❯ \n────\n  auto mode on', '› ']) assert.equal(boxEmpty(s), true, s)
  for (const s of ['> half', '❯ \n  second line', 'no box here', '> done\n› Ask']) assert.equal(boxEmpty(s), false, s)
  assert.match(queueWhy({ status: 'idle', typing: Date.now() - 12 * 60_000 }), /12 minutes ago hold it/)
})
