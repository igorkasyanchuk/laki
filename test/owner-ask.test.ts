// A130: a Never ask bot's archive of workspaces it didn't start, a delete, a relay: one card kept for the Inbox, its items
// looked at again on the user's Yes, each done once, over a restart too; past its time nothing is done
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { askKey, askWay } from '../src/shared/askWay.ts'
import { botCards } from '../src/shared/nextStep.ts'
import { inboxCards, inboxOf } from '../src/shared/tray.ts'
import { fresh, openrouter, reply, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })

test('askWay: never ask keeps a card for what still needs your Yes; else the chat; the same request has one key', () => {
  const way = (act?: Parameters<typeof askWay>[0]['act'], others = false, never = true) => askWay({ never, act, others })
  assert.deepEqual([way('delete'), way('relay'), way('archive', true), way('tab', true)], ['inbox', 'inbox', 'inbox', 'inbox'])
  assert.deepEqual([way('archive'), way('tab'), way('merge', true), way('run'), way()], ['chat', 'chat', 'chat', 'chat', 'chat'])
  assert.deepEqual((['delete', 'relay', 'archive', 'tab'] as const).map(a => way(a, true, false)), ['chat', 'chat', 'chat', 'chat'])
  const item = (id: string) => ({ id, label: id })
  assert.equal(askKey({ kind: 'archive', id: 'a', items: [item('a'), item('b')] }), askKey({ kind: 'archive', id: 'b', items: [item('b'), item('a')] }))
  assert.notEqual(askKey({ kind: 'relay', id: 't', text: 'one' }), askKey({ kind: 'relay', id: 't', text: 'two' }))
})

async function world(t: any) {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Coordinator', projects: [p.id] })
  await rig.rpc('botSet', { id: bot.id, never: true })
  const s = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'tidy up', when: 'every day at 9am', name: 'Tidy' })
  const chat = `bot:${bot.id}`
  const view = () => rig.rpc('state')
  const cards = async () => botCards(await view())
  const msgs = async (): Promise<any[]> => (await rig.rpc('aiState', { chat })).chat
  // a turn of its own (its routine's), with these tool calls; what each was told
  const turn = async (...calls: ReturnType<typeof call>[]) => {
    const from = or.hits.length
    or.answers.push(...calls, reply({ content: 'It waits for you.' }))
    await rig.rpc('scheduleRun', { id: s.id })
    await until(() => or.hits.length > from + calls.length, 'its turn')
    await until(async () => !(await rig.rpc('aiState', { chat })).busy, 'its turn over')
    return or.hits.slice(from + 1).map(h => String(h.body.messages.at(-1).content))
  }
  const made = (name: string) => rig.rpc('wsNew', { project: p.id, preset: 'claude', name, noSetup: true })
  const gone = async () => (await view()).workspaces.filter((w: any) => w.archived).map((w: any) => w.name || w.id).toSorted()
  return { or, rig, bot, chat, view, cards, msgs, turn, made, gone }
}

test('A130: three workspaces a Never ask bot didn’t start: one card, the same asked again; one got busy since; Yes twice; the bot hears once', async t => {
  const { or, rig, chat, view, cards, msgs, turn, made, gone } = await world(t)
  const ws = [await made('fix-cart'), await made('fix-login'), await made('api-limits')]
  for (const w of ws) await until(async () => (await rig.tab(w.id))?.status === 'idle', 'its agent')
  const ids = ws.map(w => w.id)
  const [one, two] = await turn(call('laki_archive', { ids }), call('laki_archive', { ids: ids.toReversed() }))
  const [c, ...more] = await cards()
  assert.equal(more.length, 0)
  assert.ok(one.includes(c.id) && two.includes(c.id), 'the same card')
  assert.match(one, /nothing is done yet/)
  assert.deepEqual(await gone(), [])
  for (const n of ['fix-cart', 'fix-login', 'api-limits']) assert.ok(c.text.includes(n), n)
  assert.ok(c.until > Date.now() + 3 * 3600e3)
  const [item] = inboxOf(await view()).filter(i => i.bot)
  assert.match(item.body, /fix-cart, fix-login, api-limits Until \d\d:\d\d( [AP]M)?\./)
  assert.match(inboxCards([item])[0].to!, /^laki:\/\/bots\//)
  assert.equal((await view()).bots[0].state, 'asks')

  await rig.rpc('send', { target: (await rig.tab(ids[2])).id, text: 'slow one' })
  await until(async () => (await rig.tab(ids[2])).status === 'running', 'at work since')
  or.answers.push(reply({ content: 'Good.' }))
  const yes = () => rig.rpc('aiAnswer', { chat, id: c.id, n: 0 })
  const both = await Promise.allSettled([yes(), yes()])
  assert.deepEqual(both.map(r => r.status).toSorted(), ['fulfilled', 'rejected'])
  await assert.rejects(yes(), /answered already/)
  assert.deepEqual(await gone(), ['fix-cart', 'fix-login'])
  assert.match((await msgs()).find(m => m.ask?.id === c.id).ask.act.items[2].said, /not archived: an agent started working there since/)
  assert.deepEqual(await cards(), [])
  await until(() => or.hits.some(h => JSON.stringify(h.body.messages.at(-1)).includes(`answered your card (${c.id})`)), 'the bot hears')
  await until(async () => !(await rig.rpc('aiState', { chat })).busy, 'its turn over')
  assert.equal((await msgs()).filter(m => m.laki && m.text.includes(c.id)).length, 1)
})

test('A130: over a restart: a card still open, a Yes cut in the middle goes on, one past its time does nothing', async t => {
  const { or, rig, bot, chat, cards, msgs, turn, made, gone } = await world(t)
  const ws = [await made('one'), await made('two'), await made('three')]
  await turn(call('laki_archive', { ids: ws.map(w => w.id) }))
  const [c] = await cards()
  await rig.stop()
  await rig.start()
  assert.deepEqual((await cards()).map(x => x.id), [c.id], 'still there')
  // Yes, the first done and the second under way as it went
  await rig.rpc('wsArchive', { id: ws[0].id })
  await rig.stop()
  const file = join(rig.data, 'bots', bot.id, 'chat.json')
  const j = JSON.parse(readFileSync(file, 'utf8'))
  const ask = j.chat.find((m: any) => m.ask?.id === c.id).ask
  ask.picked = ask.options[0]
  ask.act.items[0].said = 'archived'
  ask.act.items[1].said = '…'
  writeFileSync(file, JSON.stringify(j))
  or.answers.push(reply({ content: 'Good.' }))
  await rig.start()
  await until(async () => (await gone()).length === 3, 'the rest done')
  await until(async () => (await msgs()).find(m => m.ask?.id === c.id).ask.act.items.every((i: any) => i.said === 'archived'), 'each once')
  await until(async () => (await msgs()).some(m => m.laki && m.text.includes(c.id)), 'the bot hears')
  await until(async () => !(await rig.rpc('aiState', { chat })).busy, 'its turn over')

  const four = await made('four')
  await turn(call('laki_archive', { id: four.id }))
  const [d] = await cards()
  await rig.stop()
  Object.assign(rig.env, { LAKI_NOW: new Date(d.until + 1000).toISOString(), LAKI_NOW_AT: String(Date.now()) })
  or.answers.push(reply({ content: 'Then not.' }))
  await rig.start()
  await until(async () => (await msgs()).some(m => m.laki && /wasn't answered in time: nothing was done/.test(m.text)), 'the bot hears', 90000)
  assert.deepEqual(await cards(), [])
  await assert.rejects(rig.rpc('aiAnswer', { chat, id: d.id, n: 0 }), /answered already/)
  assert.ok(!(await gone()).includes('four'))
})

test('A130: a delete and your words to an agent: Laki’s window alone; the words shown are the words sent, once; No does nothing', async t => {
  const { or, rig, chat, view, cards, turn, made } = await world(t)
  const w = await made('docs')
  await until(async () => (await rig.tab(w.id))?.status === 'idle', 'its agent')
  const tab = await rig.tab(w.id)
  await turn(call('laki_delete', { id: w.id }))
  const [del] = await cards()
  const { port, token } = rig.info()
  const notApp = await fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ method: 'aiAnswer', params: { chat, id: del.id, n: 0 } }) }).then(r => r.json())
  assert.ok(notApp.error, 'not the window')
  await assert.rejects(rig.rpc('aiAnswer', { chat, id: del.id, n: 0, from: { ws: w.id, tab: tab.id } }), /./, 'nor an agent')
  or.answers.push(reply({ content: 'Kept.' }))
  await rig.rpc('aiAnswer', { chat, id: del.id, n: 1 })
  assert.ok((await view()).workspaces.some((x: any) => x.id === w.id))
  await until(() => or.hits.some(h => JSON.stringify(h.body.messages.at(-1)).includes(del.id) && JSON.stringify(h.body.messages.at(-1)).includes('answered your card')), 'the bot hears')
  await until(async () => !(await rig.rpc('aiState', { chat })).busy, 'its turn over')

  // a workspace you named in your own message: your words, as the card shows them
  or.answers.push(call('laki_relay', { target: tab.id, text: 'slow mind the footer', card: true }), reply({ content: 'It waits.' }))
  await rig.rpc('botAsk', { id: chat.slice(4), text: 'tell docs about the footer' })
  const [relay] = await cards()
  assert.match(relay.text, /as you: “slow mind the footer”/)
  or.answers.push(reply({ content: 'Sent.' }))
  await rig.rpc('aiAnswer', { chat, id: relay.id, n: 0 })
  await until(async () => (await rig.screen(tab.id)).includes('slow mind the footer'), 'sent')
  await assert.rejects(rig.rpc('aiAnswer', { chat, id: relay.id, n: 0 }), /answered already/)
})

test('A130: its own tab asked about in the same turn as another’s: that one isn’t added to the card for the Inbox', async t => {
  const { rig, bot, cards, view, turn, made } = await world(t)
  const [own, other] = [await made('own'), await made('other')]
  for (const w of [own, other]) await until(async () => (await rig.tab(w.id))?.status === 'idle', 'its agent')
  const [mine, theirs] = [(await rig.tab(own.id)).id, (await rig.tab(other.id)).id]
  await rig.stop()
  const file = join(rig.data, 'state.json')
  const st = JSON.parse(readFileSync(file, 'utf8'))
  st.workspaces.find((w: any) => w.id === own.id).fromBot = { id: bot.id, stopped: true }
  writeFileSync(file, JSON.stringify(st))
  await rig.start()
  const [one, two] = await turn(call('laki_remove', { kind: 'tab', id: theirs }), call('laki_remove', { kind: 'tab', id: mine }))
  const [c, ...more] = await cards()
  assert.equal(more.length, 0)
  assert.ok(one.includes(c.id) && !two.includes(c.id), two)
  assert.deepEqual(c.ws, [other.id])
  await until(async () => !(await view()).tabs.some((x: any) => x.id === mine), 'its own closed as its turn ended')
  assert.ok((await view()).tabs.some((x: any) => x.id === theirs))
})

test('A130: a Yes cut by a restart when all of it was done already: what was done is said, never an empty line', async t => {
  const { or, rig, bot, chat, cards, msgs, turn, made } = await world(t)
  const w = await made('solo')
  await turn(call('laki_archive', { id: w.id }))
  const [c] = await cards()
  await rig.rpc('wsArchive', { id: w.id })
  await rig.stop()
  const file = join(rig.data, 'bots', bot.id, 'chat.json')
  const j = JSON.parse(readFileSync(file, 'utf8'))
  const ask = j.chat.find((m: any) => m.ask?.id === c.id).ask
  ask.picked = ask.options[0]
  ask.act.items[0].said = '…'
  writeFileSync(file, JSON.stringify(j))
  or.answers.push(reply({ content: 'Good.' }))
  await rig.start()
  const told = (await until(async () => (await msgs()).find(m => m.laki && m.text.includes(c.id)), 'the bot hears'))!
  assert.match(told.text, /Archived 1: .*solo/)
  assert.ok((await msgs()).every(m => m.text), 'no empty line')
  await until(async () => !(await rig.rpc('aiState', { chat })).busy, 'its turn over')
})
