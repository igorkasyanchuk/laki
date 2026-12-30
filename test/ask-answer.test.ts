// R374: a press on a bot's question reaches it once, or the card is open again with why: the bot at work on something else,
// its model refusing (a usage limit), over a restart, updates coming as you press, two presses at once
import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import type { AiMsg } from '../src/shared/types.ts'
import { BOT_KEY, fresh, openrouter, reply, until } from './helpers.ts'

type Body = { messages: { role: string; content: unknown }[] }
const ask = () => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name: 'laki_ask', arguments: JSON.stringify({ question: 'Which color?', options: ['Red', 'Blue'] }) } }] })
async function world(t: TestContext, answer: (body: Body, last: string) => object) {
  const or = await openrouter(t, [], body => answer(body, String(body.messages.at(-1).content)))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: ['sk', 'or', 'v1', 'fake'].join('-') })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Painter' })
  const chat = `bot:${bot.id}`
  const msgs = async () => (await rig.rpc('aiState', { chat })).chat as AiMsg[]
  const card = async () => (await msgs()).find(m => m.ask && /Which color/.test(m.text))
  const idle = () => until(async () => !(await rig.rpc('aiState', { chat })).busy, 'its turn over')
  await rig.rpc('aiAsk', { chat, text: 'paint it' })
  await idle()
  const c = (await card())!
  assert.equal(c.ask!.picked, undefined)
  const press = (n = 1) => rig.rpc('aiAnswer', { chat, id: c.ask!.id, n })
  // how many turns began with the answer in their last message
  const heard = () => or.hits.filter(h => (m => m?.role === 'user' && /Blue/.test(String(m.content)))((h.body as Body).messages.at(-1))).length
  const lines = async () => (await msgs()).filter(m => m.role === 'user' && /Blue/.test(m.text)).length
  return { or, rig, p, bot, chat, msgs, card, idle, press, heard, lines }
}

test('R374: the bot at work on an update as you press: the answer waits its turn and goes once, over a restart too; a second press is refused', async t => {
  let hold = 0
  const w = await world(t, (_, last) => (/paint it/.test(last) ? ask() : hold && /look at this/.test(last) ? { ...reply({ content: 'Looked.' }), delay: hold } : reply({ content: 'Painted.' })))
  const ws = await w.rig.rpc('wsNew', { project: w.p.id, preset: 'claude', name: 'walls', bot: w.bot.id, botKey: BOT_KEY })
  const tab = await until(() => w.rig.tab(ws.id), 'its agent')
  const at = async () => (n => (w.rig.rpc('botTell', { text: 'look at this', from: { ws: ws.id, tab: tab.id } }), until(() => w.or.hits.length > n, 'at work on it')))(w.or.hits.length)
  hold = 3000
  await at()
  const r = await w.press()
  assert.equal(r.queued, 1)
  assert.equal((await w.card())!.ask!.picked, 'Blue')
  await assert.rejects(w.press(0), /answered already/)
  assert.equal(w.heard(), 0, 'not before its turn ends')
  await until(() => w.heard() === 1, 'the answer, once it can')
  await w.idle()
  assert.deepEqual([w.heard(), await w.lines()], [1, 1])
})

test('R374: Laki restarts: an answer that waited goes once after it; a question answered after the restart too', async t => {
  let hold = 0
  const w = await world(t, (_, last) => (/paint it/.test(last) ? ask() : hold && /look at this/.test(last) ? { ...reply({ content: 'Looked.' }), delay: hold } : reply({ content: 'Painted.' })))
  await w.rig.stop()
  await w.rig.start()
  assert.equal((await w.card())!.ask!.picked, undefined, 'still open')
  const ws = await w.rig.rpc('wsNew', { project: w.p.id, preset: 'claude', name: 'walls', bot: w.bot.id, botKey: BOT_KEY })
  const tab = await until(() => w.rig.tab(ws.id), 'its agent')
  hold = 60_000
  const n = w.or.hits.length
  void w.rig.rpc('botTell', { text: 'look at this', from: { ws: ws.id, tab: tab.id } })
  await until(() => w.or.hits.length > n, 'at work on it')
  assert.equal((await w.press()).queued, 1)
  hold = 0
  await w.rig.stop()
  await w.rig.start()
  await w.rig.rpc('state')
  await until(() => w.heard() === 1, 'sent after the restart')
  await w.idle()
  assert.deepEqual([(await w.card())!.ask!.picked, w.heard(), await w.lines()], ['Blue', 1, 1])
})

test('R374: its model refuses the turn (a usage limit): the card is open again and the chat says why; pressed again, it goes once', async t => {
  let limit = false
  const w = await world(t, (_, last) => (/paint it/.test(last) ? ask() : limit ? { status: 429, error: { message: 'usage limit reached' } } : reply({ content: 'Painted.' })))
  limit = true
  await assert.rejects(w.press(), /limit/)
  await w.idle()
  assert.equal((await w.card())!.ask!.picked, undefined, 'open again')
  assert.equal(await w.lines(), 0)
  const whys = (await w.msgs()).filter(m => m.role === 'error').map(m => m.text)
  assert.equal(whys.length, 1, whys.join('\n'))
  assert.match(whys[0], /Your answer didn't get to Painter: .*limit.*press it once more/)
  limit = false
  const n = w.heard()
  const two = await Promise.allSettled([w.press(), w.press()])
  assert.deepEqual(two.map(x => x.status).toSorted(), ['fulfilled', 'rejected'])
  await w.idle()
  assert.equal(w.heard(), n + 1)
  assert.equal(await w.lines(), 1)
  assert.equal((await w.card())!.ask!.picked, 'Blue')
})
