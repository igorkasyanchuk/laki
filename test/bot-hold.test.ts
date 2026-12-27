// A131: a task given to a bot past its spend a day (or its plan's limit) is kept with its id, waits, and goes once
import assert from 'node:assert/strict'
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { test } from 'node:test'
import { GATES } from '../src/daemon/gates.ts'
import { holdOf, midnight, names, nextMonth } from '../src/shared/botHold.ts'
import { delegateLine } from '../src/shared/botSteps.ts'
import { BOT_KEY, fresh, localNoon, openrouter, reply, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })

test('holdOf: its spend till midnight, its plan till the reset, both till the later and both named; a cap of 0 and room left hold nothing', () => {
  const now = new Date(2026, 11, 25, 21, 50).getTime()
  const at = (h: number, m: number) => new Date(2026, 11, 25, h, m).getTime()
  assert.equal(holdOf({ spent: 4.9, cap: 5 }, now), undefined)
  assert.equal(holdOf({ spent: 9 }, now), undefined, 'no cap: an unpriced model spends what it does')
  assert.equal(holdOf({ spent: 0, cap: 0 }, now), undefined)
  assert.deepEqual(holdOf({ spent: 5.02, cap: 5 }, now), { why: 'budget', until: at(24, 0), words: 'its $5 for today is spent, next try at 00:00' })
  assert.deepEqual(holdOf({ spent: 0, cap: 5, plan: { name: 'Claude', until: at(23, 40) } }, now), { why: 'plan', until: at(23, 40), words: 'Claude’s plan limit, resets at 23:40' })
  assert.equal(holdOf({ spent: 0, cap: 5, plan: { name: 'Claude', until: now - 1 } }, now), undefined)
  const both = holdOf({ spent: 5, cap: 5, plan: { name: 'Codex', until: at(26, 30) } }, now)!
  assert.deepEqual([both.why, both.until], ['both', at(26, 30)])
  assert.match(both.words, /its \$5 for today is spent, and Codex’s plan limit is reached: next try at 02:30/)
  // A143: its month's, till the 1st
  assert.deepEqual(holdOf({ spent: 60, cap: 60, month: true }, now), { why: 'budget', until: new Date(2027, 0, 1).getTime(), words: 'its $60 for this month is spent, next try at Jan 1, 00:00' })
  // the nights the clocks change are 23 and 25 hours long: midnight all the same
  for (const d of [new Date(2026, 2, 29, 1, 30), new Date(2026, 9, 25, 1, 30)]) assert.deepEqual([new Date(midnight(d.getTime())).getHours(), new Date(midnight(d.getTime())).getDate()], [0, d.getDate() + 1])
})

test('names: a link or an id as its own word only', () => {
  assert.ok(names('look at https://github.com/o/r/pull/41, then stop', 'https://github.com/o/r/pull/41'))
  assert.ok(!names('look at https://github.com/o/r/pull/412', 'https://github.com/o/r/pull/41'))
  assert.ok(names('fix-cart: done?', 'fix-cart') && !names('fix-cart-2 done?', 'fix-cart') && !names('', '') && !names('x', ''))
})

test('delegateLine: a message that waits says why, only its own sender’s', () => {
  const view = { tabs: [], workspaces: [], bots: [{ id: 'r', name: 'Reviewer', state: 'idle' as const, tasksHeld: [{ id: 'a1', bot: 'c', from: 'Coordinator', text: 'x', at: 1000, until: 9, words: 'its $5 for today is spent, next try at 00:00' }] }] }
  assert.equal(delegateLine({ kind: 'bot', bot: 'r', at: 1200 }, view, 'c').says, 'waits: its $5 for today is spent, next try at 00:00')
  assert.equal(delegateLine({ kind: 'bot', bot: 'r', at: 1200 }, view, 'other').says, 'not at work')
})

async function world(t: any, now = localNoon(), env: Record<string, string> = {}) {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_NOW: new Date(now).toISOString(), LAKI_NOW_AT: String(Date.now()), ...env } }) // not fresh's now: a start would set it again (later)
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const from = await rig.rpc('botAdd', { name: 'Coordinator', projects: [p.id] })
  const to = await rig.rpc('botAdd', { name: 'Reviewer', projects: [p.id] })
  await rig.rpc('botSet', { id: to.id, cap: 0.01 })
  const chat = async (id: string): Promise<any[]> => (await rig.rpc('aiState', { chat: `bot:${id}` })).chat
  const idle = (id: string) => until(async () => !(await rig.rpc('aiState', { chat: `bot:${id}` })).busy, 'its turn over')
  const held = async (): Promise<any[]> => (await rig.rpc('state')).bots.find((b: any) => b.id === to.id).tasksHeld ?? []
  // over its day: one turn of its that cost more
  const spend = async () => {
    or.answers.push(reply({ content: 'Read it.' }, { prompt_tokens: 100, completion_tokens: 10, cost: 0.02 }))
    await rig.rpc('botAsk', { id: to.id, text: 'hello' })
    await idle(to.id)
  }
  const taken = async () => (await chat(to.id)).filter(m => m.role === 'user' && m.from).map(m => m.text)
  // give: a turn of Coordinator's that sends these; what each call was told
  const give = async (...texts: string[]) => {
    const n = or.hits.length
    or.answers.push(...texts.map(text => call('laki_bot_message', { to: 'Reviewer', text })), reply({ content: 'Given.' }))
    await rig.rpc('botAsk', { id: from.id, text: 'give them out' })
    return or.hits.slice(n + 1).map(h => (s => (assert.ok(s.startsWith("{"), s), JSON.parse(s)))(String(h.body.messages.at(-1).content)))
  }
  return { or, rig, p, from, to, chat, idle, held, spend, taken, give }
}
const later = (rig: any, at: number) => Object.assign(rig.env, { LAKI_NOW: new Date(at).toISOString(), LAKI_NOW_AT: String(Date.now()) })

test('A131: three tasks past its spend: three ids and one time, nothing runs; over a restart; the same words once; after midnight each once, in order', async t => {
  const now = localNoon()
  const { or, rig, from, to, chat, idle, held, spend, taken, give } = await world(t, now)
  await spend()
  const before = or.hits.length
  const got = await give('check the cart', 'check the login', 'check the limits', 'check the cart')
  assert.equal(or.hits.length, before + 5, 'Coordinator’s own calls alone')
  assert.equal(new Set(got.map(g => g.held)).size, 3)
  assert.equal(got[3].held, got[0].held, 'the same words: the same one')
  assert.deepEqual(new Set(got.map(g => Date.parse(g.until))), new Set([midnight(now)]))
  assert.match(got[0].note, /its \$0\.01 for today is spent, next try at 00:00.*don't send it again/)
  assert.deepEqual((await held()).map(k => [k.id, k.from, k.text]), [[got[0].held, 'Coordinator', 'check the cart'], [got[1].held, 'Coordinator', 'check the login'], [got[2].held, 'Coordinator', 'check the limits']])
  assert.deepEqual(await taken(), [])
  await assert.rejects(rig.rpc('botAsk', { id: to.id, text: 'mine' }), /more tomorrow, from 00:00/)

  await rig.stop()
  await rig.start()
  await until(async () => (await held()).length === 3, 'kept')
  assert.deepEqual((await held()).map(k => k.id), got.slice(0, 3).map(g => g.held))
  assert.deepEqual(await taken(), [])

  // the next day: each once, in order; its answers back to its sender
  await rig.stop()
  later(rig, midnight(now) + 60_000)
  or.answers.push(...Array.from({ length: 12 }, () => reply({ content: 'Looked.' })))
  await rig.start()
  await until(async () => (await taken()).length === 3, 'all three')
  assert.deepEqual((await taken()).map(x => /check the (\w+)/.exec(x)![1]), ['cart', 'login', 'limits'])
  await idle(to.id)
  assert.deepEqual(await held(), [])
  await until(async () => (await chat(from.id)).some(m => m.laki && m.text.includes('Looked.')), 'told')
  assert.equal((await taken()).length, 3)
})

test('A143: past its spend a month, under its day: no new work till the 1st, over a day and a restart; 80% told once; today’s raise doesn’t help, the field raised does', async t => {
  const [y, m] = (d => [d.getFullYear(), d.getMonth()])(new Date())
  const day = (n: number) => localNoon(new Date(y, m, n)) // the 10th to the 12th of this month, whatever today is
  const { or, rig, p, from, to, chat, idle, held, taken, give } = await world(t, day(10), { LAKI_METER_MS: '100' })
  const pay = async (cost: number) => (or.answers.push(reply({ content: 'Read it.' }, { prompt_tokens: 100, completion_tokens: 10, cost })), await rig.rpc('botAsk', { id: to.id, text: 'hello' }), await idle(to.id))
  const w = async () => (await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id)
  const go = async (at: number) => (await rig.stop(), later(rig, at), await rig.start())
  const me = async () => (await rig.rpc('state')).bots.find((b: any) => b.id === to.id)
  for (const capMonth of [0.05, 10_001, 'x']) await assert.rejects(rig.rpc('botSet', { id: to.id, capMonth }), /a spend a month: 0\.1 to 10000/)
  await rig.rpc('botSet', { id: to.id, cap: 5, capMonth: 1 })
  assert.equal(typeof GATES.botSet.agent, 'object', "the user's: no agent or bot sets it")
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'w', bot: to.id, botKey: BOT_KEY })
  await rig.rpc('botFollow', { id: to.id, ws: ws.id, on: false })
  await pay(0.6)
  await go(day(11))
  const app = await rig.connect()
  await pay(0.3)
  const notices = () => app.events.filter((e: any) => e.ev === 'notice' && e.title === 'Reviewer').map((e: any) => e.text)
  await until(() => notices().length === 1, 'the 80% notice')
  await new Promise(r => setTimeout(r, 400)) // a few more ticks: not again
  assert.equal(notices().length, 1)
  assert.match(notices()[0], /^Reviewer has spent \$0\.90 of its \$1 a month/)
  const cost = await rig.rpc('botCost', { id: to.id })
  assert.deepEqual([cost.spent, cost.at, cost.spentMonth, cost.atMonth], [0.3, 5, 0.9, 1])

  await pay(0.2)
  await until(() => notices().length === 2, 'over it')
  assert.match(notices()[1], /spent \$1\.10 of its \$1 a month: it answers no more till .*1, 00:00/)
  await assert.rejects(rig.rpc('botAsk', { id: to.id, text: 'more' }), /spent \$1\.10 of its \$1 a month .*more next month, from .*1, 00:00, or raise Spend a month/)
  const got = await give('check the cart')
  assert.match(got[0].note, /its \$1 for this month is spent/)
  assert.equal(Date.parse(got[0].until), nextMonth(day(11)))
  await until(async () => (await w()).capBot === to.id, 'its workspace held')
  assert.equal((await me()).over, true)
  await assert.rejects(rig.rpc('wsCapRaise', { ws: ws.id, usd: 5 }), /raise Spend a month in its Settings/)

  // its month raised while its day is over too: the day's alone holds it, and nothing says the month
  await rig.rpc('botSet', { id: to.id, cap: 0.4, capMonth: 5 })
  await until(async () => !(await me()).capMonthNow?.over, 'the month let go')
  assert.equal((await me()).over, true)
  await rig.rpc('botSet', { id: to.id, cap: 5, capMonth: 1 })
  await until(async () => (await me()).capMonthNow?.over, 'the month again')

  // the next day: still held, its day's own dollars anew
  await go(day(12))
  await new Promise(r => setTimeout(r, 300))
  assert.deepEqual([(await held()).length, (await taken()).length, (await me()).over], [1, 0, true])
  // raised: what waited goes
  or.answers.push(...Array.from({ length: 6 }, () => reply({ content: 'Looked.' })))
  await rig.rpc('botSet', { id: to.id, capMonth: 1.15 })
  await until(async () => (await taken()).length === 1, 'the one that waited')
  await until(async () => !(await w()).capOver, 'its workspace let go')
  await until(async () => (c => c.some(m => m.laki && m.text.includes('Looked.')) && c.at(-1)!.role === 'ai')(await chat(from.id)), 'its sender told, and done')
  await idle(from.id)
  or.answers.length = or.hits.length // the ones not taken (one a hit, by its place)
  // over again, then the 1st: a new month
  await rig.rpc('botSet', { id: to.id, capMonth: 1 })
  await give('check the login')
  assert.equal((await held()).length, 1)
  or.answers.push(...Array.from({ length: 6 }, () => reply({ content: 'Looked.' })))
  await go(nextMonth(day(12)) + 60_000)
  await until(async () => (await taken()).length === 2, 'on the 1st')
  assert.equal((await rig.rpc('botCost', { id: to.id })).spentMonth < 1, true)
})

test('A143: in January the days before are read from the ledgers, today not twice; over the month, what its workspaces did waits, said once, and comes as the field is raised', async t => {
  const now = localNoon(new Date(2027, 0, 8))
  const { or, rig, p, to, chat } = await world(t, now, { LAKI_METER_MS: '100', LAKI_QUIET_MS: '300' })
  await rig.stop()
  const paid = (at: number, cost: number) => JSON.stringify({ at, bot: to.id, backend: 'openrouter', model: 'm', in: 1, out: 1, cost, ms: 1, tools: 0, ok: true, ask: 'x', from: 'bots' })
  writeFileSync(join(rig.data, 'ai-calls.jsonl'), [paid(localNoon(new Date(2026, 11, 31)), 9), paid(localNoon(new Date(2027, 0, 2)), 0.6), paid(now - 60_000, 0.3)].join('\n') + '\n')
  await rig.start()
  await rig.rpc('botSet', { id: to.id, capMonth: 5 })
  const cost = async () => (await rig.rpc('botCost', { id: to.id })).spentMonth
  await until(async () => (await cost()) > 0, 'read')
  assert.equal(await cost(), 0.6)

  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'w', bot: to.id, botKey: BOT_KEY })
  const tab = (await until(() => rig.tab(ws.id), 'its agent')).id
  await rig.rpc('hook', { tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('botSet', { id: to.id, capMonth: 0.5 })
  await rig.rpc('hook', { tab, state: 'done', payload: { last_assistant_message: 'The cart is fixed.' } })
  const said = async () => (await chat(to.id)).filter((m: any) => /a month .*I stop following my workspaces until then/.test(m.text)).length
  await until(async () => (await said()) === 1, 'said')
  await rig.rpc('scheduleTick', {})
  await new Promise(r => setTimeout(r, 400))
  assert.equal(await said(), 1, 'once')
  or.answers.push(...Array.from({ length: 4 }, () => reply({ content: 'Seen.' })))
  await rig.rpc('botSet', { id: to.id, capMonth: 5 })
  await rig.rpc('scheduleTick', {})
  await until(async () => (await chat(to.id)).some((m: any) => m.laki && /The cart is fixed/.test(m.text)), 'heard after all')
})

test('A131: a raised limit lets one go and the rest wait on; one whose workspace is archived since isn’t needed; Cancel tells its sender', async t => {
  const { or, rig, p, from, to, chat, held, spend, taken, give } = await world(t)
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fix-cart', noSetup: true })
  await spend()
  const got = await give(`look at ${w.id}`, 'check the login', 'check the limits', 'check the docs')
  or.answers.push(reply({ content: 'Noted.' }))
  await rig.rpc('botHeldDrop', { id: to.id, ask: got[3].held })
  await assert.rejects(rig.rpc('botHeldDrop', { id: to.id, ask: got[3].held }), /waits no more/)
  await rig.rpc('wsArchive', { id: w.id })
  or.answers.push(...Array.from({ length: 8 }, () => reply({ content: 'Looked.' }, { prompt_tokens: 100, completion_tokens: 10, cost: 0.02 })))
  await Promise.all([rig.rpc('botSet', { id: to.id, cap: 0.03 }), rig.rpc('botSet', { id: to.id, cap: 0.03 })])
  await until(async () => (await taken()).length === 1, 'one goes')
  await until(async () => (await held()).length === 1, 'the other waits on')
  assert.match((await taken())[0], /check the login/)
  assert.equal((await held())[0].id, got[2].held)
  const said = async () => JSON.stringify((await chat(from.id)).filter(m => m.laki).map(m => m.text))
  await until(async () => /not needed: fix-cart is archived/.test(await said()) && /the user cancelled it/.test(await said()), 'its sender is told both')
  assert.equal((await taken()).length, 1)
})

test('A131: a routine past its bot’s spend waits, one run however many days, and never counts as failed', async t => {
  const now = localNoon()
  const { or, rig, to, held, spend } = await world(t, now)
  const s = await rig.rpc('scheduleSet', { askBot: to.id, prompt: 'look around', when: 'every day at 9am', name: 'Rounds' })
  await spend()
  await rig.rpc('scheduleRun', { id: s.id })
  await until(async () => (await held()).length === 1, 'it waits')
  await rig.rpc('scheduleRun', { id: s.id })
  const v = await rig.rpc('state')
  assert.equal((await held()).length, 1)
  assert.ok(v.runs.some((r: any) => r.schedule === s.id && r.skipped && /its last run waits still: its \$0\.01 for today is spent/.test(r.what)))
  assert.ok(v.runs.some((r: any) => r.schedule === s.id && r.state === 'running'))
  const task = v.schedules.find((x: any) => x.id === s.id)
  assert.deepEqual([task.on, task.fails], [true, undefined])
  await rig.stop()
  later(rig, midnight(now) + 60_000)
  or.answers.push(reply({ content: 'All quiet.' }))
  await rig.start()
  await until(async () => (await rig.rpc('state')).runs.some((r: any) => r.schedule === s.id && r.state === 'done' && r.said === 'All quiet.'), 'done the next day')
  assert.deepEqual(JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).schedules.find((x: any) => x.id === s.id).fails, undefined)
})

test('A131: over a restart, before its pull request is scanned again, a task about it still goes', async t => {
  const now = localNoon()
  const { or, rig, p, to, held, spend, taken, give } = await world(t, now)
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fix-cart', noSetup: true })
  await spend()
  await give('review https://github.com/o/r/pull/41')
  await until(async () => (await held()).length === 1, 'it waits')
  await rig.stop()
  const file = join(rig.data, 'bots', to.id, 'asks.json')
  const l = JSON.parse(readFileSync(file, 'utf8'))
  l[0].about = [{ pr: 'https://github.com/o/r/pull/41', ws: w.id, name: 'PR #41' }] // as it was named while it was open
  writeFileSync(file, JSON.stringify(l))
  later(rig, midnight(now) + 60_000)
  or.answers.push(...Array.from({ length: 4 }, () => reply({ content: 'Looked.' })))
  await rig.start()
  await until(async () => (await held()).length === 0, 'looked at again')
  assert.match((await until(async () => (await taken())[0], 'it goes'))!, /pull\/41/)
})

test('A131: the same words with the same file are one, its second copy gone; a changed file is another; a turn’s messages all count', async t => {
  const { or, rig, from, to, held, spend } = await world(t)
  await spend()
  const f = join(rig.data, 'bots', from.id, 'artifacts', 'report.md')
  mkdirSync(join(f, '..'), { recursive: true })
  const send = async (...texts: string[]) => {
    or.answers.push(reply({ content: '', tool_calls: texts.map((text, i) => ({ id: `c${i}${Math.random()}`, type: 'function', function: { name: 'laki_bot_message', arguments: JSON.stringify({ to: 'Reviewer', text, files: [f] }) } })) }), reply({ content: 'Given.' }))
    await rig.rpc('botAsk', { id: from.id, text: 'give it out' })
  }
  const copies = () => readdirSync(join(rig.data, 'bots', to.id, 'artifacts', 'from'), { recursive: true }).filter(x => String(x).endsWith('report.md')).length
  writeFileSync(f, 'one')
  await send('read the report')
  await send('read the report')
  assert.deepEqual([(await held()).length, copies()], [1, 1])
  writeFileSync(f, 'two')
  await send('read the report')
  assert.deepEqual([(await held()).length, copies()], [2, 2])
  await send('and the first part', 'and the second part') // both in one go
  assert.equal((await held()).length, 4)
  assert.equal((await rig.rpc('state')).bots.find((b: any) => b.id === from.id).sent.n, 4)
})

test('A131: a task held by its plan’s limit waits over a restart too, till the plan is read again', async t => {
  const { rig, to, held, taken, give } = await world(t)
  const reset = new Date(Math.max(Date.now(), localNoon()) + 7_200_000) // to come by both clocks: the rig's stands at noon
  const srv = createServer((q, r) => void setTimeout(() => {
    if (q.url !== '/api/oauth/usage') return void r.writeHead(404).end()
    r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ five_hour: { utilization: 100, resets_at: reset.toISOString() } }))
  }, 300))
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r))
  t.after(() => void (srv.closeAllConnections(), srv.close()))
  await rig.stop()
  Object.assign(rig.env, { LAKI_USAGE_API: `http://127.0.0.1:${(srv.address() as AddressInfo).port}` })
  writeFileSync(join(rig.home, 'keychain'), JSON.stringify({ claudeAiOauth: { accessToken: 'tok', expiresAt: Date.now() + 3_600_000, subscriptionType: 'max' } }))
  await rig.start()
  await rig.rpc('settingsSet', { usage: { claude: true } })
  await rig.rpc('botSet', { id: to.id, backend: 'claude', cap: null })
  const [got] = await give('check the cart')
  assert.match(got.note, /plan limit, resets at/)
  await rig.stop()
  rmSync(join(rig.data, 'usage.json'), { force: true })
  await rig.start()
  await until(async () => (await held()).length === 1, 'held again')
  assert.deepEqual([(await held())[0].id, await taken()], [got.held, []])
})

test('A131: Cancel on a routine that waits is your stop, not its failure, after a restart too', async t => {
  const { rig, to, held, spend } = await world(t)
  const s = await rig.rpc('scheduleSet', { askBot: to.id, prompt: 'look around', when: 'every day at 9am', name: 'Rounds' })
  await spend()
  const app = await rig.connect()
  for (const again of [false, true]) {
    await rig.rpc('scheduleTick', { now: (await rig.rpc('state')).schedules.find((x: any) => x.id === s.id).next })
    await until(async () => (await held()).length === 1, 'it waits')
    if (again) await rig.stop(), await rig.start(), await until(async () => (await held()).length === 1, 'kept')
    await rig.rpc('botHeldDrop', { id: to.id, ask: (await held())[0].id })
    const v = await until(async () => (v => !v.runs.some((r: any) => r.state === 'running') && v)(await rig.rpc('state')), 'over')
    const r = v.runs.find((x: any) => x.schedule === s.id)
    assert.deepEqual([r.state, r.said, v.schedules.find((x: any) => x.id === s.id).fails], ['stopped', 'you cancelled it', undefined])
  }
  assert.deepEqual(app.events.filter((e: any) => e.ev === 'scheduled'), [])
})

test('A131: a run that waited for days has its time limit from its start', async t => {
  const now = localNoon()
  const { or, rig, to, held, spend } = await world(t, now)
  const s = await rig.rpc('scheduleSet', { askBot: to.id, prompt: 'look around', when: 'every day at 9am', name: 'Rounds', maxMinutes: 1 })
  await spend()
  await rig.rpc('scheduleRun', { id: s.id })
  await until(async () => (await held()).length === 1, 'it waits')
  const { id } = (await rig.rpc('state')).runs.find((r: any) => r.schedule === s.id)
  await rig.stop()
  later(rig, now + 50 * 3600e3)
  or.answers.push({ slow: true })
  await rig.start()
  const run = async () => (await rig.rpc('state')).runs.find((r: any) => r.id === id) // not the one due since
  await until(async () => (await run()).askAt, 'its turn')
  await rig.rpc('scheduleTick', { now: (await run()).askAt + 61_000 })
  assert.deepEqual([(await run()).state, (await run()).said], ['stopped', 'time limit 1 min'])
})

test('A181: limitedNext: the soonest reset of those tried; none said: 1, 2, 4, then 6 hours; the same limit is told once', async () => {
  const { limitedNext, limitedTill, limitWords } = await import('../src/shared/botHold.ts')
  const [now, H] = [1_800_000_000_000 + 12_345, 3600e3]
  const a = limitedNext(undefined, 'codex', [now + 5 * H, undefined, now + 2 * H], now)
  assert.deepEqual(a, { backend: 'codex', until: now + 2 * H })
  assert.equal(limitedNext(undefined, 'codex', [1_800_003_600_000], now).until, 1_800_003_660_000, 'said to the minute: a minute later')
  const hours = []
  let l: any
  for (let i = 0; i < 5; i++) (l = { ...limitedNext(l, 'codex', [undefined], now), said: true }), hours.push((l.until - now) / H)
  assert.deepEqual(hours, [1, 2, 4, 6, 6])
  assert.equal(limitedNext(l, 'codex', [undefined], now).said, true)
  assert.equal(limitedNext({ ...a, said: true }, 'codex', [a.until + 60_000], now).said, true, 'the same reset')
  assert.equal(limitedNext({ ...a, said: true }, 'codex', [now + 9 * H], now).said, undefined, 'another')
  assert.deepEqual([limitedTill(a, 'codex', now), limitedTill(a, 'claude', now), limitedTill({ ...a, on: 0 }, 'codex', now), limitedTill(a, 'codex', a.until)], [a.until, undefined, undefined, undefined])
  assert.match(limitWords(a, x => x.toUpperCase(), now), /^CODEX is at its limit: goes on at \d\d:\d\d$/)
})
