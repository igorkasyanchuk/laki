// A26: Dispatch (botRoute.ts): a router bot's main chat, the user's own message routed before its turn: sure cases with
// no model, else the fast model once, checked against what it was offered (bad JSON, an unknown id, too slow: here);
// not sure: a card; Send elsewhere moves it (the old thread told)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Bot } from '../src/shared/types.ts'
import { mentionedWs, routeParse, routeSure } from '../src/daemon/botRoute.ts'
import { state } from '../src/daemon/core.ts'
import { fresh, openrouter, reply, until } from './helpers.ts'

test('A26: routeSure: the box’s thread (you), a Mentioned: workspace of an open thread (a rule), no thread open (here); else the model’s; routeParse keeps to what it was offered', () => {
  const b = { id: 'b1', name: 'Lead', about: '', threads: [{ id: 't1', title: 'Map', at: 1 }, { id: 't2', title: 'Old', at: 1, archived: 2 }] } as Bot
  Object.assign(state, { workspaces: [{ id: 'w1', project: 'p', fromBot: { id: 'b1', name: 'Lead', thread: 't1' } }, { id: 'w2', project: 'p', fromBot: { id: 'b1', name: 'Lead', thread: 't2' } }], projects: [{ id: 'p', name: 'shop', path: '/x' }], bots: [b, { id: 'b2', name: 'Docs', about: 'docs', under: 'b1' }] })
  assert.deepEqual(routeSure(b, 'go on', 't1'), { to: 'thread', thread: 't1', by: 'you' })
  assert.equal(routeSure(b, 'x', 't2'), undefined, 'a closed thread: not the box’s')
  const text = 'look at it\n\nMentioned:\n- workspace "map" (id w1, branch m, project p)'
  assert.deepEqual(mentionedWs(text), ['w1'])
  assert.deepEqual(routeSure(b, text), { to: 'thread', thread: 't1', by: 'rule', why: 'it names a workspace of that thread' })
  assert.equal(routeSure(b, 'a\n\nMentioned:\n- workspace "old" (id w2, project p)'), undefined, 'a closed thread’s workspace: the model’s')
  assert.equal(routeSure(b, 'hello'), undefined)
  assert.deepEqual(routeSure({ ...b, threads: [] }, 'hello'), { to: 'here', by: 'rule' })
  assert.deepEqual(routeParse(b, '{"to":"thread","thread":"t1","sure":true,"why":"the map"}'), { to: 'thread', thread: 't1', by: 'ai', sure: true, why: 'the map' })
  assert.equal(routeParse(b, '{"to":"thread","thread":"t9"}'), undefined, 'an id it was never offered')
  assert.equal(routeParse(b, '{"to":"thread","thread":"t2"}'), undefined, 'a closed one')
  assert.equal(routeParse(b, 'not json'), undefined)
  assert.equal(routeParse(b, '{"to":"new","projects":["evil"]}'), undefined, 'a project not its own')
  assert.deepEqual(routeParse(b, '{"to":"new","projects":["p"],"sure":false,"rank":["t1","t9"]}'), { to: 'new', projects: ['p'], by: 'ai', sure: false, rank: ['t1'] })
  assert.deepEqual(routeParse(b, '{"to":"bot","bot":"b2"}'), { to: 'bot', bot: 'b2', by: 'ai', sure: true })
})

test('A26: a router bot: its message to the named thread (no turn here), bad JSON, an unknown id and a slow one here, not sure a card, Send elsewhere; Entry point off never asks', async t => {
  let route: object | string = { to: 'here' }
  const isRouter = (body: any) => String(body.messages?.[0]?.content ?? '').startsWith('You route one message')
  let routed = 0
  const or = await openrouter(t, [], body => (isRouter(body) ? (routed++, typeof route === 'object' && 'delay' in route ? { delay: 6000, ...reply({ content: '{"to":"here"}' }) } : reply({ content: typeof route === 'string' ? route : JSON.stringify(route) })) : reply({ content: 'On it.' })))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Lead' })
  const chat = async (th = '') => (await rig.rpc('aiState', { chat: `bot:${bot.id}${th && `:${th}`}` })).chat
  const idle = (th = '') => until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}${th && `:${th}`}` })).busy && !(await rig.rpc('aiState', { chat: `bot:${bot.id}${th && `:${th}`}` })).queue?.length, 'idle')
  // Entry point off: never asks the router
  await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Map' })
  await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Docs' })
  await rig.rpc('botAsk', { id: bot.id, text: 'hello' })
  await idle()
  assert.equal(routed, 0, 'Entry point off: no router')
  await rig.rpc('botSet', { id: bot.id, router: true, routes: 'Docs go to Docs.' })

  // to the named thread: no turn in the main chat, the user's own words asked there
  route = { to: 'thread', thread: 't2', sure: true, why: 'it is about docs' }
  const n0 = (await chat()).length
  await rig.rpc('botAsk', { id: bot.id, text: 'fix the docs typo' })
  const msg = await until(async () => (await chat()).find((m: any) => m.text === 'fix the docs typo'), 'its line')
  assert.deepEqual(msg.route, { to: 'thread', thread: 't2', by: 'ai', why: 'it is about docs' })
  await until(async () => (await chat('t2')).some((m: any) => m.role === 'ai' && m.text === 'On it.'), 'answered in the thread')
  assert.equal((await chat('t2')).find((m: any) => m.role === 'user').text, 'fix the docs typo')
  assert.equal((await chat()).length, n0 + 1, 'no turn in the main chat')
  const sys = or.hits.find(h => isRouter(h.body))!.body.messages.map((m: any) => m.content).join('\n')
  assert.match(sys, /The user's rules:\nDocs go to Docs\./)
  assert.match(sys, /"title": "Docs"/)

  // bad JSON, an unknown id, too slow: a turn here, no chip
  for (const r of ['not json', { to: 'thread', thread: 't9', sure: true }, { delay: true }]) {
    route = r
    await idle('t2')
    const text = `ask ${JSON.stringify(r)}`
    await rig.rpc('botAsk', { id: bot.id, text })
    const m = await until(async () => (l => l.findIndex((x: any) => x.text === text) >= 0 && l.at(-1).role === 'ai' && l)(await chat()), `${text}: answered here`, 15000)
    assert.equal(m.find((x: any) => x.text === text).route, undefined)
  }

  // not sure: a card (the threads it ranked, New task, Answer here); the pick is the place
  await idle()
  route = { to: 'new', sure: false, rank: ['t1'] }
  await rig.rpc('botAsk', { id: bot.id, text: 'the map is slow' })
  const card = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'route'), 'its card')
  assert.deepEqual(card.ask.options, ['Map', 'New task', 'Answer here'])
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  await until(async () => (await chat('t1')).some((m: any) => m.role === 'user' && m.text === 'the map is slow'), 'asked in Map')
  assert.deepEqual((await chat()).find((m: any) => m.text === 'the map is slow').route, { to: 'thread', thread: 't1', by: 'you' })

  // Send elsewhere: from Docs to Map; Docs told, Map asked
  await idle('t1')
  const moved = await rig.rpc('botRouteMove', { id: bot.id, at: msg.at, to: 'thread', thread: 't1' })
  assert.match(moved.said, /→ Map/)
  await until(async () => (await chat('t2')).some((m: any) => m.laki && /moved their message \(fix the docs typo\) to another task/.test(m.text)), 'Docs told')
  await until(async () => (await chat('t1')).some((m: any) => m.role === 'user' && m.text === 'fix the docs typo'), 'asked in Map')
  assert.equal((await chat()).find((m: any) => m.at === msg.at).route.by, 'you')

  // Answer here: asked here, never routed again (the router would send it to Docs)
  await idle('t1')
  route = { to: 'thread', thread: 't2', sure: true }
  const n = routed
  const back = await rig.rpc('botRouteMove', { id: bot.id, at: msg.at, to: 'here' })
  assert.match(back.said, /Answering here/)
  await until(async () => (await chat()).some((m: any) => m.role === 'user' && m.text === 'fix the docs typo' && !m.route), 'asked here')
  await idle()
  assert.equal(routed, n, 'not routed again')

  // three in a row: three routes, one at a time (never joined as one)
  await idle('t1')
  route = { to: 'thread', thread: 't2', sure: true }
  await Promise.all(['one', 'two', 'three'].map(text => rig.rpc('botAsk', { id: bot.id, text, queue: true })))
  await until(async () => (await chat()).filter((m: any) => ['one', 'two', 'three'].includes(m.text) && m.route?.thread === 't2').length === 3, 'three routes')
})
