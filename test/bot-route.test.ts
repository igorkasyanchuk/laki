// A26: Dispatch (botRoute.ts): a router bot's main chat, the user's own message routed before its turn: sure cases with
// no model, else the fast model once, checked against what it was offered (bad JSON, an unknown id, too slow: here);
// not sure: a card; Send elsewhere moves it (the old thread told)
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { Bot } from '../src/shared/types.ts'
import { askHere, mentionedWs, routeParse, routeSure } from '../src/daemon/botRoute.ts'
import { routeInner } from '../src/daemon/ai.ts'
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

test('A107: routeSure by what a thread works on: named, or a short follow-up that fits one, no model; one that fits two asks (Never ask me: the latest)', () => {
  const focus = (title: string, at: number) => ({ kind: 'file' as const, ref: `/x/${title}`, title, items: [], at })
  const b = { id: 'b1', name: 'Lead', about: '', threads: [{ id: 't1', title: 'One', at: 1, focus: focus('Backlog', 2) }, { id: 't2', title: 'Two', at: 1 }] } as Bot
  assert.deepEqual(routeSure(b, 'the backlog needs a row on limits'), { to: 'thread', thread: 't1', by: 'rule', why: 'it names what that thread works on' })
  assert.equal(routeSure(b, 'add one more')?.thread, 't1')
  assert.equal(routeSure(b, 'how is the weather?'), undefined, 'not about it: the model’s')
  assert.deepEqual(routeSure({ ...b, threads: [{ id: 't1', title: 'One', at: 1 }], focus: focus('Site', 1) }, 'add one more'), { to: 'here', by: 'rule' })
  const two = { ...b, threads: [b.threads![0], { ...b.threads![1], focus: focus('Notes', 5) }] }
  assert.deepEqual(routeSure(two, 'and one more'), { to: 'thread', thread: 't2', by: 'rule', sure: false, rank: ['t2', 't1'] })
  assert.equal(routeSure({ ...two, never: true }, 'and one more')?.sure, undefined)
  assert.equal(routeSure({ ...two, never: true }, 'and one more')?.thread, 't2')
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
  // Answer here, by hand: the message itself goes to a turn, once (R48)
  await idle('t1')
  await rig.rpc('botAsk', { id: bot.id, text: 'the map is still slow' })
  const card2 = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'route' && !m.ask.picked), 'its card')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card2.ask.id, n: 2 })
  await until(async () => (await chat()).some((m: any) => m.role === 'ai' && m.text === 'Answering here.'), 'said so')
  await idle()
  assert.deepEqual((await chat()).filter((m: any) => m.text === 'the map is still slow').map((m: any) => m.unsent), [undefined], 'once')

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

test('R34: Stop while Dispatch asks the model: the message stays in the chat, no turn for it, what waited goes on', async t => {
  let slow = true
  const isRouter = (body: any) => String(body.messages?.[0]?.content ?? '').startsWith('You route one message')
  const or = await openrouter(t, [], body => (isRouter(body) ? (slow ? { delay: 60_000, ...reply({ content: '{"to":"here"}' }) } : reply({ content: '{"to":"here"}' })) : reply({ content: 'On it.' })))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Lead' })
  const st = () => rig.rpc('aiState', { chat: `bot:${bot.id}` })
  await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Map' })
  await rig.rpc('botSet', { id: bot.id, router: true })
  const asked = assert.rejects(rig.rpc('botAsk', { id: bot.id, text: 'drop everything' }), /stopped/)
  await until(() => or.hits.some(h => isRouter(h.body)), 'the router asked')
  await rig.rpc('botAsk', { id: bot.id, text: 'and then this', queue: true })
  slow = false
  assert.deepEqual(await rig.rpc('aiStop', { chat: `bot:${bot.id}` }), { stopped: true })
  await asked
  await until(async () => (s => !s.busy && s.chat.at(-1)?.text === 'On it.')(await st()), 'the queued one answered')
  assert.deepEqual((await st()).chat.map((m: any) => [m.role, m.text]), [['user', 'drop everything'], ['error', 'stopped'], ['user', 'and then this'], ['ai', 'On it.']])
  assert.equal(or.hits.filter(h => !isRouter(h.body)).length, 1, 'no turn for the stopped one')
})

test('R35: a not-sure card left open by a restart: its 10 minutes go on, then here; one past them at once', async t => {
  const isRouter = (body: any) => String(body.messages?.[0]?.content ?? '').startsWith('You route one message')
  const or = await openrouter(t, [], body => reply({ content: isRouter(body) ? '{"to":"new","sure":false,"rank":["t1"]}' : 'On it.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bots: any[] = []
  for (const name of ['Late', 'Soon', 'Off']) {
    const b = await rig.rpc('botAdd', { name })
    await rig.rpc('botThread', { id: b.id, op: 'new', title: 'Map' })
    await rig.rpc('botSet', { id: b.id, router: true })
    await rig.rpc('botAsk', { id: b.id, text: 'the map is slow' })
    bots.push(b)
  }
  await rig.rpc('botSet', { id: bots[2].id, off: true })
  await rig.stop()
  const file = (id: string) => readdirSync(rig.data, { recursive: true }).map(f => join(rig.data, String(f))).find(f => f.includes(id) && f.endsWith('.json') && readFileSync(f, 'utf8').includes('Where does this go?'))!
  const age = (id: string, ms: number) => {
    const f = file(id)
    const j = JSON.parse(readFileSync(f, 'utf8'))
    j.chat.find((m: any) => m.ask?.act?.kind === 'route').at = Date.now() - ms
    writeFileSync(f, JSON.stringify(j))
  }
  age(bots[0].id, 3600_000)
  age(bots[1].id, 600_000 - 9000)
  age(bots[2].id, 3600_000)
  await rig.start()
  const chat = async (b: any) => (await rig.rpc('aiState', { chat: `bot:${b.id}` })).chat
  const card = async (b: any) => (await chat(b)).find((m: any) => m.ask?.act?.kind === 'route').ask
  await until(async () => (await chat(bots[0])).at(-1).text === 'On it.', 'past its 10 minutes: answered here at once')
  assert.equal((await card(bots[0])).picked, 'Answer here (10 minutes)')
  assert.equal((await chat(bots[0])).filter((m: any) => m.role === 'user').length, 1, 'asked once')
  assert.equal((await card(bots[1])).picked, undefined, 'the other still waits')
  await until(async () => (await chat(bots[1])).at(-1).text === 'On it.', 'then here', 15000)
  assert.equal((await card(bots[1])).picked, 'Answer here (10 minutes)')
  assert.equal((await card(bots[2])).picked, undefined, 'an off bot: as it was')
})

test('U31: Send elsewhere: its turn withdrawn from the old thread (no model gets it again), the workspaces it started stopped and followed no more, a card there archives or keeps them', async t => {
  const text = (b: any) => JSON.stringify(b.messages)
  const last = (b: any) => String(b.messages.findLast((m: any) => m.role === 'user')?.content ?? '')
  let project = ''
  let started = false // once: in Map it answers in words
  const call = (name: string, prompt: string) => ({ id: `c-${name}`, type: 'function', function: { name: 'laki_new_workspace', arguments: JSON.stringify({ project, prompt, preset: 'claude', name }) } })
  const or = await openrouter(t, [], body => {
    if (text(body).includes('You route one message')) return reply({ content: '{"to":"thread","thread":"t2","sure":true}' })
    if (!started && /fix the docs typo/.test(last(body))) return (started = true), reply({ content: '', tool_calls: [call('typo', 'slow typo'), call('done', 'hi')] })
    return reply({ content: 'On it.' })
  })
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  project = (await rig.rpc('projectAdd', { path: rig.repo })).id
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Lead', backend: 'openrouter' })
  const st = (th = '') => rig.rpc('aiState', { chat: `bot:${bot.id}${th && `:${th}`}` })
  const idle = (th = '') => until(async () => (s => !s.busy && !s.queue?.length)(await st(th)), 'idle')
  for (const title of ['Map', 'Docs']) await rig.rpc('botThread', { id: bot.id, op: 'new', title })
  await rig.rpc('botSet', { id: bot.id, router: true })
  await rig.rpc('botAsk', { id: bot.id, thread: 't2', text: 'the docs live in docs/' })
  await rig.rpc('botAsk', { id: bot.id, text: 'fix the docs typo' })
  const spaces = async () => (await rig.rpc('state')).workspaces.filter((w: any) => w.fromBot?.id === bot.id)
  await until(async () => (await spaces()).length === 2 && (await rig.tab((await spaces()).find((w: any) => w.id === 'typo').id))?.status === 'running', 'both started, one at work', 30000)
  await idle('t2')
  const mine = await rig.rpc('wsNew', { project, preset: 'none', name: 'mine' })
  const msg = (await st()).chat.find((m: any) => m.text === 'fix the docs typo')
  const moved = await rig.rpc('botRouteMove', { id: bot.id, at: msg.at, to: 'thread', thread: 't1' })
  assert.deepEqual(moved.stopped.map((w: any) => w.name).sort(), ['done', 'typo'])
  assert.match(moved.said, /→ Map\. Stopped in “Docs”: /)
  const typo = (await spaces()).find((w: any) => w.id === 'typo')
  await until(async () => (await rig.tab(typo.id)).status === 'exited', 'its agent ended')
  assert.ok((await spaces()).every((w: any) => w.fromBot.unfollowed), 'followed no more')
  const docs = await until(async () => (c => c.at(-1).ask && c)((await st('t2')).chat), 'the card')
  const [, , at, ...after] = docs
  assert.deepEqual([at.text, at.withdrawn, at.contextReset], ['fix the docs typo', true, undefined], 'withdrawn; no session to drop on an API model')
  assert.ok(after.filter((m: any) => !m.ask).every((m: any) => m.withdrawn), 'its answer and tools too')
  const card = after.at(-1)
  assert.match(card.text, /^Stopped 2 workspaces started for this message\./)
  assert.deepEqual([card.ask.options, card.ask.act.kind, card.ask.act.items.map((i: any) => i.label).sort()], [['Archive them', 'Keep'], 'archive', ['done', 'typo']])
  await idle('t1')
  // Archive them: both, by the card's own archive
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}:t2`, id: card.ask.id, n: 0 })
  await until(async () => (await spaces()).every((w: any) => w.archived), 'archived')
  assert.ok(!(await rig.rpc('state')).workspaces.find((w: any) => w.id === mine.id).archived)
  // the next ask there: the model gets the rest of the chat, never the moved words
  await rig.rpc('botAsk', { id: bot.id, thread: 't2', text: 'what is left?' })
  await idle('t2')
  const sent = text(or.hits.at(-1)!.body)
  assert.match(sent, /the docs live in docs\//)
  assert.doesNotMatch(sent, /docs typo/)
})

test("U31: on a CLI the old thread's session is dropped: the next one is told the rest of the chat, without the moved message", async t => {
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { bots: true, ai: { on: true, backend: 'claude' } })
  const bot = await rig.rpc('botAdd', { name: 'Lead' })
  const st = (th: string) => rig.rpc('aiState', { chat: `bot:${bot.id}:${th}` })
  for (const title of ['Map', 'Docs']) await rig.rpc('botThread', { id: bot.id, op: 'new', title })
  await rig.rpc('botSet', { id: bot.id, router: true })
  const asks = () => rig.fakeLog().filter(l => l.bin === 'claude' && l.args[0] === '-p').map(l => l.args)
  await rig.rpc('botAsk', { id: bot.id, thread: 't2', text: 'the docs live in docs/' })
  await rig.rpc('botAsk', { id: bot.id, text: 'fix the docs typo', thread: undefined, target: 't2' })
  const main = (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const msg = main.find((m: any) => m.text === 'fix the docs typo')
  assert.equal(msg.route?.thread, 't2')
  await until(async () => (s => !s.busy && s.chat.filter((m: any) => m.role === 'ai').length === 2)(await st('t2')), 'answered there')
  assert.ok(asks().at(-1)!.includes('--resume'), 'on its session')
  await rig.rpc('botRouteMove', { id: bot.id, at: msg.at, to: 'thread', thread: 't1' })
  assert.deepEqual((await st('t2')).chat.filter((m: any) => m.contextReset).map((m: any) => m.text), ['fix the docs typo'])
  await until(async () => (s => !s.busy && s.chat.some((m: any) => m.role === 'ai'))(await st('t1')), 'answered in Map')
  await rig.rpc('botAsk', { id: bot.id, thread: 't2', text: 'what is left?' })
  const last = asks().at(-1)!
  assert.ok(!last.includes('--resume'), 'a new session')
  assert.match(last.at(-1), /This chat so far[^]*the docs live in docs\/[^]*what is left\?/)
  assert.doesNotMatch(last.at(-1), /docs typo/)
  await rig.rpc('botAsk', { id: bot.id, thread: 't2', text: 'and now?' })
  assert.ok(asks().at(-1)!.includes('--resume') && !asks().at(-1)!.at(-1).includes('This chat so far'), 'told once')
})

// R43: the message is in the chat before the router's model is asked: a restart meanwhile (a crash, or Laki's own stop)
// answers it here, once; what waited behind it goes after
for (const how of ['a crash', 'a stop'] as const)
  test(`R43: ${how} while Dispatch works out where a message goes: it's answered here once, then what waited`, async t => {
    let slow = true
    const isRouter = (body: any) => String(body.messages?.[0]?.content ?? '').startsWith('You route one message')
    const or = await openrouter(t, [], body => (isRouter(body) ? (slow ? { delay: 60_000, ...reply({ content: '{"to":"here"}' }) } : reply({ content: '{"to":"here"}' })) : reply({ content: 'On it.' })))
    const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
    await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
    await rig.rpc('settingsSet', { bots: true })
    const bot = await rig.rpc('botAdd', { name: 'Lead' })
    const st = () => rig.rpc('aiState', { chat: `bot:${bot.id}` })
    await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Map' })
    await rig.rpc('botSet', { id: bot.id, router: true })
    void rig.rpc('botAsk', { id: bot.id, text: 'keep me' }).catch(() => {})
    await until(() => or.hits.some(h => isRouter(h.body)), 'the router asked')
    assert.deepEqual((await st()).chat.map((m: any) => [m.text, m.routing]), [['keep me', true]], 'in the chat at once')
    await rig.rpc('botAsk', { id: bot.id, text: 'and then this', queue: true })
    if (how === 'a crash') {
      const pid = rig.info().pid
      process.kill(pid, 'SIGKILL')
      await until(() => { try { return process.kill(pid, 0), false } catch { return true } }, 'the daemon gone')
    } else await rig.stop()
    slow = false
    await rig.start()
    await until(async () => (s => !s.busy && !s.queue?.length && s.chat.length >= 4)(await st()), 'both answered')
    assert.deepEqual((await st()).chat.map((m: any) => [m.role, m.text, m.routing]), [['user', 'keep me', undefined], ['ai', 'On it.', undefined], ['user', 'and then this', undefined], ['ai', 'On it.', undefined]])
    await rig.stop()
    await rig.start()
    assert.equal((await st()).chat.filter((m: any) => m.text === 'keep me').length, 1, 'and not again')
  })

// R48: taken or refused is what the ask says, not what the chat holds as it's called
test('R48: an ask refused later than at once leaves the message with why; one that fails after it was taken does not', async t => {
  const changed = routeInner.changed
  t.after(() => void (routeInner.changed = changed))
  routeInner.changed = () => {}
  const m = () => ({ role: 'user' as const, text: 'go', at: 1, routing: true as const }) as Parameters<typeof askHere>[1]
  const late = m()
  assert.equal(await askHere('bot:x', late, async () => { await new Promise(r => setTimeout(r, 5)); throw new Error('no key') }), false)
  assert.deepEqual([late.unsent, late.routing], ['no key', undefined])
  const ran = m()
  assert.equal(await askHere('bot:x', ran, async (_o, _was, ok) => { ok?.(); await new Promise(r => setTimeout(r, 5)); throw new Error('its turn failed') }), true)
  await new Promise(r => setTimeout(r, 15))
  assert.equal(ran.unsent, undefined)
  const odd = m()
  assert.equal(await askHere('bot:x', odd, async () => ({})), false, 'answered, never taken: said too')
  assert.ok(odd.unsent)
})

test('R48: several messages a restart caught being routed: answered here oldest first; the bot off: each kept with why', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'On it.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Lead' })
  await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Map' })
  await rig.rpc('botAsk', { id: bot.id, text: 'hello there' })
  const st = () => rig.rpc('aiState', { chat: `bot:${bot.id}` })
  await until(async () => (s => !s.busy && s.chat.at(-1)?.role === 'ai')(await st()), 'a chat on disk')
  await rig.rpc('botSet', { id: bot.id, router: true })
  const caught = async (...texts: string[]) => {
    await rig.stop()
    const f = readdirSync(rig.data, { recursive: true }).map(f => join(rig.data, String(f))).find(f => f.includes(bot.id) && f.endsWith('.json') && readFileSync(f, 'utf8').includes('hello there'))!
    const j = JSON.parse(readFileSync(f, 'utf8'))
    const at = Date.now()
    j.chat.push(...texts.map((text, i) => ({ role: 'user', text, at: at - i * 1000, routing: true }))) // the newest first in the file
    writeFileSync(f, JSON.stringify(j))
    await rig.start()
  }
  await caught('second', 'first')
  await until(async () => (s => !s.busy && !s.queue?.length && s.chat.filter((m: any) => m.text === 'On it.').length === 3)(await st()), 'both answered')
  assert.deepEqual((await st()).chat.slice(2).map((m: any) => [m.text, m.routing]), [['first', undefined], ['On it.', undefined], ['second', undefined], ['On it.', undefined]])
  await rig.rpc('botSet', { id: bot.id, off: true })
  await caught('fourth', 'third')
  const kept = await until(async () => (l => l.length === 2 && l.every((m: any) => m.unsent) && l)((await st()).chat.filter((m: any) => ['third', 'fourth'].includes(m.text))), 'why, on each')
  assert.ok(kept.every((m: any) => /Lead is off/.test(m.unsent) && !m.routing))
})

test('R43: Send elsewhere › here refused (the bot off): the message stays with why, where it went untouched; Retry asks it', async t => {
  const isRouter = (body: any) => String(body.messages?.[0]?.content ?? '').startsWith('You route one message')
  const or = await openrouter(t, [], body => reply({ content: isRouter(body) ? '{"to":"thread","thread":"t1","sure":true}' : 'On it.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Lead' })
  const chat = async (th = '') => (await rig.rpc('aiState', { chat: `bot:${bot.id}${th && `:${th}`}` })).chat
  await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Map' })
  await rig.rpc('botSet', { id: bot.id, router: true })
  await rig.rpc('botAsk', { id: bot.id, text: 'fix the map' })
  await until(async () => (await chat('t1')).some((m: any) => m.role === 'ai'), 'answered in the thread')
  const msg = (await chat()).find((m: any) => m.text === 'fix the map')
  await rig.rpc('botSet', { id: bot.id, off: true })
  assert.match((await rig.rpc('botRouteMove', { id: bot.id, at: msg.at, to: 'here' })).said, /Not sent/)
  const kept = await until(async () => (await chat()).find((m: any) => m.text === 'fix the map' && m.unsent), 'why, on it')
  assert.match(kept.unsent, /Lead is off/)
  assert.deepEqual([kept.at, kept.route.thread], [msg.at, 't1'])
  assert.ok(!(await chat('t1')).some((m: any) => m.withdrawn), 'its thread as it was')
  await rig.rpc('botSet', { id: bot.id, off: false })
  assert.match((await rig.rpc('botRouteMove', { id: bot.id, at: msg.at, to: 'here' })).said, /Answering here/)
  const done = await until(async () => (c => c.at(-1).role === 'ai' && c)(await chat()), 'answered here')
  assert.deepEqual(done.filter((m: any) => m.role === 'user').map((m: any) => [m.text, m.unsent, m.route]), [['fix the map', undefined, undefined]])
  assert.ok((await chat('t1')).some((m: any) => m.withdrawn), 'and withdrawn there')
})

test('R43: refused once routed (its spend a day reached by the router itself): what waited behind it is said too, never left in the queue', async t => {
  const isRouter = (body: any) => String(body.messages?.[0]?.content ?? '').startsWith('You route one message')
  const or = await openrouter(t, [], body => (isRouter(body) ? { delay: 400, ...reply({ content: '{"to":"here"}' }, { prompt_tokens: 100, completion_tokens: 10, cost: 0.02 }) } : reply({ content: 'On it.' })))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Lead' })
  await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Map' })
  await rig.rpc('botSet', { id: bot.id, router: true, cap: 0.01 })
  const st = () => rig.rpc('aiState', { chat: `bot:${bot.id}` })
  const first = assert.rejects(rig.rpc('botAsk', { id: bot.id, text: 'go' }), /a day/)
  await until(() => or.hits.some(h => isRouter(h.body)), 'the router asked')
  await rig.rpc('botAsk', { id: bot.id, text: 'go', queue: true }) // the same words: still said
  await first
  await until(async () => !(await st()).queue?.length, 'nothing left waiting')
  assert.deepEqual((await st()).chat.map((m: any) => [m.role, /^Not sent \(.* a day.*\): go$/.test(m.text)]), [['error', true]])
})
