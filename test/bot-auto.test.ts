// A184 (daemon/askAuto.ts): a bot's question with a default and a time: no answer by then and Laki goes with it once, in a
// turn that isn't the user's; an answer or Wait for me drops it; paused, it waits and says why
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import type { AskAuto } from '../src/shared/askAuto.ts'
import { autoOn, autoSays } from '../src/shared/askAuto.ts'
import { fresh, openrouter, reply, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const ASK = { question: 'Name the release branch?', options: ['release-2', 'rel/2.0'], default: 'release-2', by: '2h' }
type Msg = { role: string; text: string; ask?: { id: string; options: string[]; picked?: string; auto?: AskAuto } }

async function world(t: TestContext) {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: ['sk', 'or', 'v1', 'fake'].join('-') })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Coordinator' })
  const chat = `bot:${bot.id}`
  const msgs = async (): Promise<Msg[]> => (await rig.rpc('aiState', { chat })).chat
  const asked = async () => (await msgs()).findLast(m => m.ask)!.ask!
  const idle = () => until(async () => !(await rig.rpc('aiState', { chat })).busy, 'its turn over')
  const ask = async (o: object = ASK, refused = false) => { // a question put ends its turn; one refused goes on
    or.answers.push(call('laki_ask', o), ...(refused ? [reply({ content: 'I see.' })] : []))
    await rig.rpc('aiAsk', { chat, text: 'cut the release' })
    await idle()
    return String(or.hits.at(-1)!.body.messages.at(-1).content)
  }
  const tick = (h: number) => rig.rpc('scheduleTick', { now: Date.now() + h * 3600e3 })
  return { or, rig, p, bot, chat, msgs, asked, idle, ask, tick }
}

test('A184: silence: it goes with its option once, at its time, over a restart too; the turn is not yours', async t => {
  const { or, rig, p, chat, msgs, asked, idle, ask, tick } = await world(t)
  await ask()
  const a = (await asked()).auto!
  assert.equal(a.n, 0)
  assert.ok(Math.abs(a.at - Date.now() - 2 * 3600e3) < 60e3)
  const card = (await rig.rpc('state')).bots[0].ask
  assert.equal(card.auto.n, 0, "Needs you and the Board have the time")
  await tick(1.9)
  assert.equal((await asked()).picked, undefined, 'not yet')
  await rig.stop()
  await rig.start()
  // told, it goes on: an archive of a workspace it didn't start still asks (your own answer's turn would do it at once)
  const mine = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'mine', noSetup: true })
  or.answers.push(call('laki_archive', { ids: [mine.id] }))
  const from = or.hits.length
  await tick(2.1)
  await until(() => or.hits.length > from, 'its turn')
  await idle()
  const told = JSON.stringify(or.hits[from].body.messages.at(-1))
  assert.match(told, /did not answer your question “Name the release branch\?” in time[\s\S]*go with “release-2”[\s\S]*not the user's approval/)
  const q = (await msgs()).find(m => m.ask?.auto)!.ask!
  assert.deepEqual([q.picked, !!q.auto!.done], ['release-2', true])
  assert.match((await msgs()).at(-1)!.text, /mine/)
  assert.equal(!!(await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === mine.id).archived, false, 'not its to archive')
  await tick(3)
  await new Promise(r => setTimeout(r, 300)) // a second one would have begun
  assert.equal(or.hits.length, from + 1, 'once')
  await assert.rejects(rig.rpc('botAskWait', { chat, id: q.id }), /no such question waits/)
})

test('A184: an answer, or Wait for me, before its time: nothing goes by itself; paused, it waits and says why', async t => {
  const { or, rig, bot, chat, asked, idle, ask, tick } = await world(t)
  await ask()
  or.answers.push(reply({ content: 'rel/2.0 it is.' }))
  await rig.rpc('aiAnswer', { chat, id: (await asked()).id, n: 1 })
  await idle()
  let n = or.hits.length
  await tick(3)
  assert.deepEqual([(await asked()).picked, or.hits.length], ['rel/2.0', n])
  // Wait for me: the user's alone
  await ask()
  const id = (await asked()).id
  const ws = await rig.rpc('wsNew', { project: (await rig.rpc('state')).projects[0].id, preset: 'claude', name: 'agent', noSetup: true })
  const tab = (await until(() => rig.tab(ws.id), 'an agent')).id
  await assert.rejects(rig.rpc('botAskWait', { chat, id, from: { ws: ws.id, tab } }), /it's the user's/)
  await rig.rpc('botAskWait', { chat, id })
  n = or.hits.length
  await tick(3)
  assert.deepEqual([(await asked()).auto, (await asked()).picked, or.hits.length], [undefined, undefined, n])
  or.answers.push(reply({ content: 'ok' }))
  await rig.rpc('aiAnswer', { chat, id, n: 0 })
  await idle()
  // Pause all at its time
  await ask()
  await rig.rpc('botsPause', { on: true })
  n = or.hits.length
  await tick(3)
  assert.deepEqual([(await asked()).picked, (await asked()).auto!.held, or.hits.length], [undefined, 'bots are paused', n])
  await rig.rpc('botsPause', { on: false })
  or.answers.push(reply({ content: 'Going on.' }))
  await tick(3.1)
  await until(async () => (await asked()).picked === 'release-2', 'it went once it could')
  await rig.rpc('botSet', { id: bot.id, off: true })
})

test('A184: default and by are for a plain question of a bot, 10 minutes to 24 hours', async t => {
  const { or, rig, msgs, ask } = await world(t)
  const refused = async (o: object, why: RegExp) => assert.match(await ask({ ...ASK, ...o }, true), why)
  await refused({ default: 'other' }, /default: one of its options/)
  await refused({ by: undefined }, /by: 10 minutes to 24 hours/)
  await refused({ by: '5m' }, /by: 10 minutes to 24 hours/)
  await refused({ by: '30h' }, /by: 10 minutes to 24 hours/)
  await refused({ looks: [{ ui: { type: 'text' } }, {}] }, /a plain question only/)
  assert.equal((await msgs()).filter(m => m.ask).length, 0, 'none put')
  // a model that fills every field: none meant, in a bot's chat and Laki AI's own
  await ask({ ...ASK, default: '', by: '' })
  assert.deepEqual((await msgs()).filter(m => m.ask).map(m => m.ask!.auto), [undefined])
  or.answers.push(call('laki_ask', { ...ASK, default: '', by: null }))
  await rig.rpc('aiAsk', { text: 'cut the release' })
  await until(async () => (await rig.rpc('aiState', {})).chat.some((m: Msg) => m.ask), 'put to the user')
  // a card Laki acts on, and Laki AI's own chat
  await assert.rejects(rig.rpc('aiQuestion', { act: { kind: 'todo', id: 'x' }, default: 'Yes', by: '2h' }))
  assert.equal(autoSays({ options: ['a', 'b'], auto: { n: 1, at: new Date(2026, 0, 1, 10).getTime() } }), 'Goes with b at 10:00')
  assert.equal(autoOn({ n: 1, at: new Date(2026, 0, 1, 10).getTime() }, 1), ' · at 10:00')
  assert.equal(autoOn({ n: 1, at: 0 }, 0), '')
})

test('A347: its time gone by while the Mac slept, or Laki was off: ten minutes awake first, and the card says why', async t => {
  const { or, rig, asked, idle, ask, tick } = await world(t)
  await ask()
  const H = 3600e3
  const at = (await asked()).auto!.at
  const n = or.hits.length
  // the Mac asleep from an hour in to three hours in: its time (2 h) in there
  await rig.rpc('flowTick', { now: Date.now() + 3 * H, slept: 2 * H })
  await tick(3)
  const a = (await asked()).auto!
  assert.deepEqual([(await asked()).picked, a.slept, or.hits.length], [undefined, 'mac', n], 'not gone with as it woke')
  assert.ok(Math.abs(a.at - Date.now() - 3 * H - 600e3) < 60e3 && a.at > at)
  assert.match(autoSays(await asked()), /^Goes with release-2 at \d\d:\d\d · the Mac was asleep$/)
  // awake for a minute, then asleep again over those ten minutes: they start again, nobody saw it
  await rig.rpc('flowTick', { now: Date.now() + 4 * H, slept: 0.95 * H })
  await tick(4)
  assert.equal((await asked()).picked, undefined, 'asleep over its ten minutes too')
  assert.ok(Math.abs((await asked()).auto!.at - Date.now() - 4 * H - 600e3) < 60e3)
  or.answers.push(reply({ content: 'Cut from release-2.' }))
  await tick(4.1)
  assert.equal((await asked()).picked, undefined, 'its ten minutes')
  await tick(4.2)
  await until(() => or.hits.length > n, 'then it goes')
  await idle()
  // Laki off over its time: the same, said so
  await ask()
  await rig.stop()
  Object.assign(rig.env, { LAKI_NOW: new Date(Date.now() + 7 * H).toISOString(), LAKI_NOW_AT: String(Date.now()) })
  await rig.start()
  await tick(7)
  await until(async () => (await asked()).auto!.slept === 'laki', 'ten minutes more')
  assert.equal((await asked()).picked, undefined)
})
