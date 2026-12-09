// Several questions at once (claude's AskUserQuestion: its tabs line over the menu): the view's ask has each question,
// answered or not, and the current one (read off the terminal's highlighted tab); a skip (→ with no answer) shows as
// one behind the current with no answer, ← goes back to it, Submit sends them all (test/fakes/claude's "quizzes")
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

test('several questions: answered and current in the ask, a skip, Change (back with ←), then Submit', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const tab = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', prompt: 'quizzes' })
  const ask = async () => (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === tab.id)?.ask
  const at = (cur: number, done: boolean[], what: string) => until(async () => (a => a?.cur === cur && JSON.stringify(a.qs?.map((q: { done?: true }) => !!q.done)) === JSON.stringify(done))(await ask()), what)
  // one answer at a time (the last one's Enter still settling): again until it's taken
  const pick = (n: number) => until(() => rig.rpc('answer', { tab: tab.id, n }).then(() => true, (e: Error) => (/being answered/.test(e.message) ? false : Promise.reject(e))), `answer ${n}`)
  await at(0, [false, false, false], 'the first question, none answered')
  assert.equal((await ask()).steps, true)
  assert.deepEqual((await ask()).qs.map((q: { label: string }) => q.label), ['Database', 'Auth', 'Cache'])
  await pick(2) // SQLite
  await at(1, [true, false, false], 'on to Auth')
  await rig.rpc('input', { tab: tab.id, data: '\x1b[C' }) // Skip
  await at(2, [true, false, false], 'Auth skipped')
  await pick(1)
  await at(3, [true, false, true], 'the Submit tab, Auth still open')
  for (const _ of [1, 2]) await rig.rpc('input', { tab: tab.id, data: '\x1b[D' }), await sleep(60) // Change: back to it
  await at(1, [true, false, true], 'back on Auth')
  await pick(2)
  await at(2, [true, true, true], 'all answered')
  await rig.rpc('input', { tab: tab.id, data: '\x1b[C' })
  await at(3, [true, true, true], 'the Submit tab')
  await pick(1)
  await until(async () => /answered: Database=SQLite, Auth=Magic link, Cache=Redis/.test(await rig.rpc('screen', { target: tab.id, lines: 10 })), 'sent')
})
