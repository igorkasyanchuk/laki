// R56 to R58: a bot waits on an agent's tab for its message's turn to end (daemon/botFollow.ts), and what it hears is kept
// till a turn of its has read it (bots.ts' events)
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fileURLToPath } from 'node:url'
import { followHooks, followStopped, followWhy } from '../src/daemon/botFollow.ts'
import { badgeOf, counted, needsTab } from '../src/shared/nextStep.ts'
import { orderOf, queueMap } from '../src/shared/queueMap.ts'
import { inboxOf } from '../src/shared/tray.ts'
import type { Tab } from '../src/shared/types.ts'
import { BOT_KEY, fresh, openrouter, reply, sleep, turnKept, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
async function world(t: TestContext, env: Record<string, string> = {}, answer?: (body: any) => object) {
  const or = await openrouter(t, [], answer ?? (() => or.answers.shift() ?? reply({ content: 'Seen.' })))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_QUIET_MS: '700', LAKI_BOT_RETRY_MS: '300,300,300', LAKI_AI_RETRY_MS: '-1' /* R73's own tries off: the bot's are tested */, ...env } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const as = { bot: bot.id, botKey: BOT_KEY }
  const tabs = async () => (await rig.rpc('state')).tabs
  const chatOf = (thread?: string) => rig.rpc('aiState', { chat: `bot:${bot.id}${thread ? `:${thread}` : ''}` })
  const saidIn = (c: any) => c.chat.filter((m: any) => m.laki).map((m: any) => m.text as string) as string[]
  const lakis = async (thread?: string) => saidIn(await chatOf(thread))
  const heard = async (n: number, thread?: string) => {
    // one read: a model that fails takes its line back out of the chat till it's asked again
    const c = await until(async () => (c => !c.busy && saidIn(c).length >= n && c)(await chatOf(thread)), `${n} from Laki`)
    return saidIn(c).slice(n - 1).join('\n')
  }
  const waits = async () => (await tabs()).flatMap((x: any) => (x.follows ?? []).map((f: any) => `${x.id} ${f.state}`))
  const agent = async (preset: string, name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset, name })
    const tab = await until(() => rig.tab(ws.id), 'its agent')
    await until(async () => /> $/m.test(await rig.screen(tab.id)) && (await tabs()).find((x: any) => x.id === tab.id).status === 'idle', `${name} up`)
    return { ws: ws.id as string, tab: tab.id as string }
  }
  const hook = (tab: string, state: string, payload: object) => rig.rpc('hook', { tab, state, payload })
  const turn = (tab: string) => hook(tab, 'running', { hook_event_name: 'UserPromptSubmit', prompt: 'x' })
  const end = (tab: string, last: string) => hook(tab, 'done', { last_assistant_message: last })
  // its Enter goes 150 ms after its paste: a turn told before it, then a stop, would put it back in the queue (R177)
  const send = (target: string, text: string, more = {}) => rig.rpc('send', { target, text, mode: 'queue', ...as, ...more }).then(async (r: { queued?: number }) => (r.queued || (await sleep(200)), r))
  return { or, rig, p, bot, as, tabs, chatOf, lakis, heard, waits, agent, hook, turn, end, send }
}

test('R56: an agent asleep, claude by its hooks and grok by its screen: one wake, at the end of the turn its message starts', async t => {
  const { or, rig, agent, send, heard, waits } = await world(t)
  for (const [i, preset] of (['claude', 'grok'] as const).entries()) {
    const { tab } = await agent(preset, preset)
    if (preset === 'grok') await rig.rpc('send', { target: tab, text: 'hello' }), await until(async () => /answer: hello/.test(await rig.screen(tab)) && (await rig.tab(tab))?.status !== 'running', 'its chat')
    await until(() => rig.rpc('tabSleep', { tab }).catch(() => false), `${preset} asleep`, 15000)
    const r = await send(tab, `do ${preset} things`)
    assert.equal(r.queued, 1)
    assert.deepEqual(await waits(), [`${tab} queued`])
    const said = await heard(i + 1)
    assert.match(said, new RegExp(`"${preset}" \\(repo\\): ${preset} ended its turn`))
    await sleep(1500)
    assert.equal(or.hits.length, i + 1, `${preset}: once`)
    assert.deepEqual(await waits(), [])
  }
})

test("R56: a new tab's prompt and a reused tab's are waited on as a send is; three tabs at once each wake it in the thread that asked; a message taken out of the queue is told", async t => {
  const { or, rig, p, bot, as, agent, send, turn, end, heard, lakis, waits, chatOf } = await world(t)
  const { ws, tab } = await agent('claude', 'yours')
  const made = await rig.rpc('tabNew', { ws, preset: 'claude', prompt: 'look at it', name: 'helper', ...as })
  assert.match(await heard(1), /claude ended its turn · no file changed\. Its last answer:\n```text\nanswer: look at it/)
  const again = await rig.rpc('tabNew', { ws, preset: 'claude', prompt: 'and again', name: 'helper', reuse: true, ...as })
  assert.deepEqual([again.id, again.reused], [made.id, true])
  assert.match(await heard(2), /answer: and again/)
  assert.equal(or.hits.length, 2)

  // from a side thread, to three tabs of one workspace: each told there, whatever the order
  or.answers.push(reply({ content: 'A plan.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'a plan' })
  const th = await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Cart' })
  const three = [tab, made.id, (await rig.rpc('tabNew', { ws, preset: 'claude', name: 'c' })).id]
  await until(async () => /> $/m.test(await rig.screen(three[2])), 'the third up')
  or.answers.push(...three.map((x, i) => call('laki_send', { target: `${ws}/${x}`, text: `hush: part ${i}` })), reply({ content: 'Sent.' }))
  await rig.rpc('botAsk', { id: bot.id, thread: th.id, text: 'all three' })
  assert.deepEqual((await waits()).sort(), three.map(x => `${x} armed`).sort())
  for (const x of three) await turn(x)
  for (const [n, i] of [2, 0, 1].entries()) {
    await end(three[i], `part ${i} is done`)
    assert.match(await heard(n + 1, th.id), new RegExp(`part ${i} is done`))
  }
  assert.equal((await lakis()).length, 2, 'none of it in the main chat')
  assert.deepEqual(await waits(), [])

  // queued behind the user's turn: that end is told to nobody; taken out of the queue: told
  await turn(tab)
  await send(tab, 'hush: later')
  await rig.rpc('queueSet', { tab, queue: ['hush: later, please'], was: ['hush: later'] })
  assert.deepEqual(await waits(), [`${tab} queued`], 'edited: the same one')
  await rig.rpc('queueSet', { tab, queue: [], was: ['hush: later, please'] })
  assert.match(await heard(3), /"yours" \(repo\): claude: your queued message was removed by the user before its agent got it/)
  assert.deepEqual(await waits(), [])
  await end(tab, "the user's own")
  await sleep(500)
  assert.equal((await lakis()).length, 3)
  assert.equal((await chatOf()).busy, false)
  assert.ok(p.id)
})

test("R56, R57: a restart mid-turn: told once it ends; the agent's process killed, Esc, and its tab closed: told once each, over", async t => {
  const { or, rig, agent, send, turn, end, heard, waits, lakis } = await world(t)
  const { tab } = await agent('claude', 'yours')
  await send(tab, 'hush: the big one')
  await turn(tab)
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await rig.start()
  assert.deepEqual(await waits(), [`${tab} armed`])
  await sleep(500)
  assert.equal(or.hits.length, 0, 'still at work')
  await end(tab, 'The big one is done.')
  assert.match(await heard(1), /The big one is done\./)

  const { tab: two } = await agent('claude', 'theirs')
  await send(two, 'slow one')
  await until(async () => (await rig.screen(two)).includes('esc to interrupt'), 'at work')
  await sleep(200)
  await rig.rpc('input', { tab: two, data: '\x1b' })
  assert.match(await heard(2), /claude was stopped \(Esc\) before it finished/)
  assert.deepEqual(await waits(), [])

  await send(two, 'slow two')
  await until(async () => /slow two[^]*esc to interrupt/.test(await rig.screen(two)) && (await rig.rpc('state')).tabs.find((x: any) => x.id === two).status === 'running', 'at work again')
  const pid = (await rig.rpc('resources')).tabs.find((x: any) => x.tab === two).procs.find((x: any) => /fakes\/claude|claude/.test(x.cmd)).pid
  execFileSync('kill', ['-9', String(pid)])
  assert.match(await heard(3), /claude stopped: its process ended mid-turn/)
  assert.deepEqual(await waits(), [])
  await sleep(500)
  assert.equal((await lakis()).length, 3)
})

test('R49, R56: a held turn is told once you say, a restart between; tell from another tab of the workspace; a tab closed while bots are paused', async t => {
  const { rig, as, agent, send, turn, hook, heard, lakis } = await world(t)
  const { ws, tab } = await agent('claude', 'held')
  const path = (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws).path
  await rig.rpc('settingsSet', { riskHold: ['DROP TABLE'] })
  await send(tab, 'hush: the migration')
  await turn(tab)
  await turnKept(rig, tab)
  writeFileSync(join(path, 'drop.ts'), "db.run('DROP TABLE users')\n")
  await hook(tab, 'idle', { hook_event_name: 'Stop', last_assistant_message: 'Migrated.' })
  const held = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab).riskHeld, 'held')
  // a helper whose turn is held takes no new task, and an agent's message waits behind it
  const fresh2 = await rig.rpc('tabNew', { ws, preset: 'claude', reuse: true, ...as })
  assert.notEqual(fresh2.id, tab)
  assert.equal((await rig.rpc('send', { target: tab, text: 'go on', from: { tab: fresh2.id } })).queued, 1, 'an agent never goes past it')
  await rig.rpc('queueClear', { target: tab })
  assert.equal((await rig.cli('stop')).code, 0)
  await rig.start()
  await sleep(1500)
  assert.deepEqual(await lakis(), [], 'not told while held')
  assert.equal((await rig.rpc('riskKeep', { tab, at: held.at })).ok, true)
  assert.match(await heard(1), /"held" \(repo\): claude ended its turn/, 'told once kept')
  await rig.rpc('settingsSet', { riskHold: [] })

  const other = await agent('claude', 'two')
  const beside = await rig.rpc('tabNew', { ws: other.ws, preset: 'claude' })
  await send(other.tab, 'hush: long')
  await rig.rpc('botTell', { from: { tab: beside.id }, text: 'the lock is mine' })
  await until(async () => (await lakis()).some((x: string) => /the lock is mine/.test(x)), 'heard')
  await rig.rpc('botsPause', { on: true })
  await rig.rpc('tabClose', { id: other.tab })
  await rig.rpc('botsPause', { on: false })
  await until(async () => (await lakis()).some((x: string) => /was closed \(its tab\)/.test(x)), 'its close, kept')
})

test('R57: an API error Laki continues after, and a usage limit, are told on the way; the end once', async t => {
  const { rig, agent, send, heard, waits, lakis } = await world(t, { LAKI_CONTINUE_MS: '1200' })
  await rig.rpc('settingsSet', { continueOnError: true })
  const { tab } = await agent('claude', 'yours')
  await send(tab, 'apierror please')
  assert.match(await heard(1), /claude stopped on an API error; Laki sends continue in 1 s/)
  assert.deepEqual(await waits(), [`${tab} armed`])
  assert.match(await heard(2), /claude ended its turn · no file changed\. Its last answer:\n```text\nanswer: continue/)
  assert.deepEqual(await waits(), [])
  await send(tab, 'limit please')
  assert.match(await heard(3), /claude hit its usage limit; Laki goes on with it at \d\d:\d\d/)
  assert.deepEqual(await waits(), [`${tab} armed`])
  await rig.rpc('watchLimits', { now: Date.now() + 3 * 3600_000 })
  assert.match(await heard(4), /answer: continue/)
  await sleep(400)
  assert.equal((await lakis()).length, 4)
})

test('R58: what it hears waits behind its question, shown and let through; not behind a tidy-up card; a model that fails is asked again; a day over its spend and a restart lose none', async t => {
  let down = 0
  const { or, rig, bot, agent, send, turn, end, heard, lakis, waits, chatOf } = await world(t, {}, () => (down-- > 0 ? { status: 500, error: { message: 'down' } } : (or.answers.shift() ?? reply({ content: 'Seen.' }))))
  const { ws, tab } = await agent('claude', 'yours')
  const spare = (await rig.rpc('tabNew', { ws, preset: 'none', cmd: 'cat' }).catch(() => rig.rpc('tabNew', { ws }))).id
  const view = async () => (await rig.rpc('state')).bots[0]
  const task = async (last: string) => (await send(tab, `hush: ${last}`), await turn(tab), await end(tab, last))
  // a tidy-up card: nothing waits behind it, and it's still there to answer
  or.answers.push(call('laki_remove', { kind: 'tab', id: spare }), reply({ content: '' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'remove that tab' })
  const card = (await chatOf()).chat.findLast((m: any) => m.ask)
  assert.equal(card.ask.act.kind, 'tab')
  await task('one')
  assert.match(await heard(1), /one/)
  assert.equal((await chatOf()).chat.find((m: any) => m.ask?.id === card.ask.id).ask.picked, undefined)
  await rig.rpc('aiAnswer', { id: card.ask.id, n: 1, chat: `bot:${bot.id}` })
  // a question: they wait, shown; Show now lets them through
  or.answers.push(call('laki_ask', { question: 'Which one?', options: ['A', 'B'], ws }), reply({ content: '' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'ask me' })
  await task('two')
  await until(async () => (await view()).waits?.n === 1, 'it waits, said')
  await until(async () => (await view()).waits.titles[0] === '"yours" (repo): claude ended its turn · no file changed', 'its title, with what changed')
  assert.equal((await lakis()).length, 1)
  // kept across a restart, in a file of its own
  const file = join(rig.data, 'bots', bot.id, 'events.json')
  assert.equal(statSync(file).mode & 0o777, 0o600)
  assert.match(readFileSync(file, 'utf8'), /two/)
  await rig.stop()
  await rig.start()
  await until(async () => (await view()).waits?.n === 1, 'still waiting')
  await rig.rpc('botShowNow', { id: bot.id })
  assert.match(await heard(2), /two/)
  await until(() => !existsSync(file), 'read')
  assert.equal((await view()).waits, undefined)
  await rig.rpc('botAsk', { id: bot.id, text: 'never mind' })
  // the model down twice: asked again, its chat none the wiser; down for good: said once
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab)?.status === 'idle', 'its agent back')
  down = 2
  await task('three')
  assert.match(await heard(3), /three/)
  assert.equal((await chatOf()).chat.filter((m: any) => m.role === 'error').length, 0)
  down = 4
  await task('four')
  await until(async () => (await chatOf()).chat.filter((m: any) => m.role === 'error').length === 1, 'said')
  assert.deepEqual(await waits(), [`${tab} armed`], "R75: waited on again; one line stays for its catch-up")
  // over its spend a day: held, and told the next day
  await rig.rpc('botSet', { id: bot.id, cap: 0.01 })
  const n = (await lakis()).length
  await task('five')
  await until(async () => (await chatOf()).chat.some((m: any) => /a day.*until then/.test(m.text)), 'said once')
  assert.equal((await lakis()).length, n)
  await rig.rpc('botSet', { id: bot.id, cap: null })
  await rig.rpc('scheduleTick', { now: Date.now() + 61_000 })
  await task('six')
  await until(async () => /five[^]*six/.test((await lakis()).slice(n).join('\n')), 'both heard')
})

test("A183: a plain question holds its own workspace's news alone: the rest wakes the bot, reminded of it, the question still open; its pick comes with the question", async t => {
  const { or, rig, bot, agent, send, turn, end, heard, lakis, chatOf } = await world(t)
  const one = await agent('claude', 'first')
  const two = await agent('claude', 'second')
  const chat = `bot:${bot.id}`
  const view = async () => (await rig.rpc('state')).bots[0]
  const task = async (tab: string, last: string) => (await send(tab, `hush: ${last}`), await turn(tab), await end(tab, last))
  const ask = async (n: number) => (await chatOf()).chat.filter((m: any) => m.ask).at(-1 - n)?.ask
  // asked in the wake-up of the first's end: about it, unsaid
  or.answers.push(call('laki_ask', { question: 'What do we call the button?', options: ['Save', 'Keep'] }), reply({ content: '' }))
  await task(one.tab, 'first is up')
  await heard(1)
  await until(async () => (await ask(0))?.about?.join() === one.ws && !(await chatOf()).busy, 'its question')
  await task(two.tab, 'second is up')
  const said = await heard(2)
  assert.match(said, /second is up/)
  assert.match(said, /Your question to the user is still open: “What do we call the button\?”/)
  await until(async () => !(await chatOf()).busy, 'read')
  assert.equal((await view()).state, 'asks', 'still open')
  assert.equal((await view()).ask.text, 'What do we call the button?')
  await task(one.tab, 'first went on')
  await until(async () => (await view()).waits?.n === 1, "the first's news waits")
  assert.equal((await lakis()).length, 2)
  // its pick, after a wake-up came between: the question's words with it; then what waited
  await rig.rpc('aiAnswer', { chat, id: (await ask(0)).id, n: 1 })
  assert.ok((await chatOf()).chat.some((m: any) => m.role === 'user' && m.text === 'To your question “What do we call the button?”: Keep'))
  assert.equal((await ask(0)).picked, 'Keep')
  assert.match(await heard(3), /first went on/)
  await until(async () => !(await chatOf()).busy, 'read')
  assert.equal((await view()).waits, undefined)
  // one about nothing of its workspaces holds none; a card Laki acts on holds all
  or.answers.push(call('laki_ask', { question: 'Tea?', options: ['Yes', 'No'] }), reply({ content: '' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'ask me' })
  assert.equal((await ask(0)).about, undefined)
  await task(one.tab, 'first again')
  assert.match(await heard(4), /first again/)
})

test("A41: a bot reuses only tabs it opened; closes its own done helper with no card, in its Activity with Reopen; one you touched, or at work, still asks; close: gone once read", async t => {
  const { or, rig, bot, as, tabs, agent, chatOf, heard, send, turn, end, waits } = await world(t)
  const { ws, tab } = await agent('claude', 'yours')
  const has = async (id: string) => (await tabs()).some((x: any) => x.id === id)
  const at = async (id: string) => (await tabs()).find((x: any) => x.id === id)
  const open = async (o: object = {}) => {
    const x = await rig.rpc('tabNew', { ws, preset: 'claude', name: 'helper', ...o, ...as })
    await until(async () => (await at(x.id))?.status === 'idle' && /> $/m.test(await rig.screen(x.id)), 'up')
    return x.id as string
  }
  // the user's idle claude is never taken
  const one = await open({ reuse: true })
  assert.notEqual(one, tab)
  assert.equal((await at(one)).byBot, bot.id)
  assert.equal((await rig.rpc('tabNew', { ws, preset: 'claude', reuse: true, ...as })).id, one, 'its own is')
  assert.equal((await rig.rpc('tabNew', { ws, preset: 'none', byBot: bot.id, cmd: 'cat' }).catch(() => ({})) as any).byBot, undefined, "a caller's own word: dropped")
  const acts = async () => (await rig.rpc('botActs', { id: bot.id })).acts
  const remove = async (id: string) => {
    or.answers.length = 0 // a card ends its turn: its last line not asked for
    or.answers.push(call('laki_remove', { kind: 'tab', id }), reply({ content: 'Done.' }))
    await rig.rpc('botAsk', { id: bot.id, text: 'tidy up' })
    return (await chatOf()).chat.findLast((m: any) => m.ask && m.ask.picked === undefined)?.ask
  }
  // its own, done: no card, a row with what Reopen needs
  assert.equal(await remove(one), undefined)
  assert.equal(await has(one), false)
  const row = (await acts())[0]
  assert.deepEqual([row.kind, row.label, row.ws, row.origin], ['tab', 'helper', ws, 'your message'])
  const closed = (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws).closed
  const back = await rig.rpc('tabReopen', { ws, index: closed.findIndex((c: any) => c.at === row.closed) })
  assert.equal((await at(back.id)).byBot, undefined, 'reopened by you: yours')
  // yours, one at work, one waited on, one you wrote in: a card each
  const no = async (id: string, why: string) => {
    const ask = await remove(id)
    assert.equal(ask?.act?.kind, 'tab', why)
    await rig.rpc('aiAnswer', { id: ask.id, n: 1, chat: `bot:${bot.id}` })
    assert.ok(await has(id), why)
  }
  await no(tab, "the user's")
  const two = await open()
  await send(two, 'hush: more')
  await turn(two)
  await no(two, 'at work')
  await end(two, 'More is done.')
  assert.match(await heard(1), /More is done\./)
  assert.deepEqual(await waits(), [])
  assert.equal((await at(two)).userTouched, undefined, "its bot's messages are no touch of yours")
  await rig.rpc('send', { target: two, text: 'and mine' })
  await until(async () => (await at(two)).status === 'idle', 'idle again')
  await no(two, 'touched')
  assert.notEqual((await rig.rpc('tabNew', { ws, preset: 'claude', name: 'helper', reuse: true, ...as })).id, two, 'nor reused')
  // close: once its result was read; not one you wrote in meanwhile
  const three = (await rig.rpc('tabNew', { ws, preset: 'claude', name: 'three', prompt: 'look at it', close: true, ...as })).id
  assert.match(await heard(2), /answer: look at it/)
  await until(async () => !(await has(three)), 'closed once read')
  assert.deepEqual([(await acts())[0].label, (await acts())[0].origin], ['three', 'its result read'])
  const four = (await rig.rpc('tabNew', { ws, preset: 'claude', name: 'four', prompt: 'hush: again', close: true, ...as })).id
  await until(async () => (await waits()).includes(`${four} armed`), 'its prompt in')
  await rig.rpc('send', { target: four, text: 'hush: me too' })
  await turn(four)
  await end(four, 'Both.')
  assert.match(await heard(3), /Both\./)
  await sleep(400)
  assert.ok(await has(four), 'touched: stays')
})

test('A42: four tabs, one wake with what came of each; an error at once, the rest waited on; its time up, Wake now; a restart; done already: said, nothing waited on', async t => {
  const { or, rig, bot, agent, send, turn, end, hook, heard, lakis, waits, chatOf } = await world(t, { LAKI_QUIET_MS: '30000' })
  const four = [await agent('claude', 'one'), await agent('claude', 'two'), await agent('claude', 'three'), await agent('claude', 'four')]
  const joins = async () => (await rig.rpc('state')).bots[0].joins
  const work = async (xs = four) => {
    for (const x of xs) await send(x.tab, 'hush: your part'), await turn(x.tab)
  }
  const join = async (args: object) => {
    or.answers.push(call('laki_bot_wake', args), reply({ content: 'I wait.' }))
    await rig.rpc('botAsk', { id: bot.id, text: 'wait for them' })
    return (await joins())?.at(-1)
  }
  const tool = () => JSON.stringify(or.hits.at(-1))
  // all four: one turn of its, the last of them starting it
  await work()
  const j = await join({ tabs: four.map(x => x.ws), by: '2h', note: 'the parts' })
  assert.deepEqual([j.tabs.map((x: any) => x.id), j.done, j.note], [four.map(x => x.tab), [], 'the parts'])
  assert.ok(Math.abs(j.by - Date.now() - 2 * 3600_000) < 60_000)
  const before = or.hits.length
  for (const [i, x] of four.slice(0, 3).entries()) await end(x.tab, `part ${i + 1} is in`)
  await sleep(900)
  assert.equal(or.hits.length, before, 'no wake yet')
  assert.deepEqual((await joins())[0].done.length, 3)
  // a restart in between: the three kept
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await rig.start()
  await sleep(700)
  assert.deepEqual([(await joins())?.[0]?.done.length, (await lakis()).length], [3, 0])
  await end(four[3].tab, 'part 4 is in')
  const said = await heard(1)
  assert.match(said, /The tabs you wait on together \(the parts\): 4 of 4 done\. What came of them is below/)
  for (const n of [1, 2, 3, 4]) assert.match(said, new RegExp(`part ${n} is in`))
  assert.equal((await lakis()).length, 1)
  assert.deepEqual([await joins(), await waits()], [undefined, []])

  // one stops on an error: told at once; the rest still waited on; then its time is up
  await work()
  await join({ tabs: four.map(x => x.tab) })
  await end(four[0].tab, 'fine')
  await hook(four[1].tab, 'failed', { hook_event_name: 'StopFailure', error: 'invalid_request', last_assistant_message: 'API Error: 400' })
  const bad = await heard(2)
  assert.match(bad, /stopped on an error/)
  assert.doesNotMatch(bad, /fine/)
  assert.deepEqual([(await joins())[0].done, (await joins())[0].lost], [[four[0].tab], [four[1].tab]])
  await rig.rpc('scheduleTick', { now: Date.now() + 25 * 3600_000 })
  const late = await heard(3)
  assert.match(late, /time is up, 1 of 4 done, claude in "two" \(repo\) didn't end well, claude in "three" \(repo\) still working, claude in "four" \(repo\) still working/)
  assert.match(late, /fine/)
  for (const x of four.slice(2)) await end(x.tab, 'late')
  await heard(4)
  await until(async () => !(await waits()).length && !(await chatOf()).busy, 'read')

  // Wake now, yours; done already: said as the tool's answer; what it may not wait on
  const n = (await lakis()).length
  await work(four.slice(0, 2))
  const k = await join({ tabs: [four[0].ws, four[1].ws] })
  await end(four[0].tab, 'half')
  await assert.rejects(rig.rpc('botShowNow', { id: bot.id, join: 'nope' }), /that wait is over/)
  await rig.rpc('botShowNow', { id: bot.id, join: k.id })
  assert.match(await heard(n + 1), /the user woke you now, 1 of 2 done[^]*half/)
  await end(four[1].tab, 'the other half')
  assert.match(await heard(n + 2), /the other half/)
  assert.equal(await join({ tabs: [four[0].ws, four[1].ws] }), undefined)
  assert.match(tool(), /claude ended its turn/)
  await work(four.slice(0, 1))
  for (const [args, why] of [[{ tabs: Array(9).fill(four[0].ws) }, /1 to 8/], [{ tabs: [four[0].ws], by: '3d' }, /within 24 hours/], [{ tabs: ['nope'] }, /nope/]] as const) {
    assert.equal(await join(args), undefined)
    assert.match(tool(), why)
  }
  await end(four[0].tab, 'over')
  await until(async () => !(await waits()).length && !(await chatOf()).busy, 'read')

  // ended while it was Off: heard once it's on again, a minute idle
  await work(four.slice(0, 2))
  assert.ok(await join({ tabs: [four[0].ws, four[1].ws] }))
  await rig.rpc('botSet', { id: bot.id, off: true })
  for (const x of four.slice(0, 2)) await end(x.tab, 'unheard')
  await rig.rpc('state') // idle since now
  await rig.rpc('botSet', { id: bot.id, off: false })
  const m = (await lakis()).length
  await rig.rpc('scheduleTick', { now: Date.now() + 5_000 })
  assert.equal((await joins()).length, 1)
  await rig.rpc('scheduleTick', { now: Date.now() + 70_000 })
  assert.match(await heard(m + 1), /2 of 2 done[^]*unheard/)
})

test("W60: a wait on several tabs doesn't end at the turn before the bot's own queued message: one wake, with that message's answer; its tab closed first: said, not waited on", async t => {
  const { or, rig, p, bot, as, turn, end, send, heard, lakis, tabs, waits, chatOf } = await world(t, { LAKI_QUIET_MS: '30000' })
  const own = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name, ...as })
    const tab = await until(() => rig.tab(ws.id), 'its agent')
    await until(async () => /> $/m.test(await rig.screen(tab.id)) && (await tabs()).find((x: any) => x.id === tab.id).status === 'idle', `${name} up`)
    return { ws: ws.id as string, tab: tab.id as string }
  }
  const joins = async () => (await rig.rpc('state')).bots[0].joins
  const both = async (one: { tab: string }, two: { tab: string }, q: string) => {
    await rig.rpc('send', { target: one.tab, text: 'hush: yours first' }) // U: the user's
    await turn(one.tab)
    assert.equal((await send(one.tab, q)).queued, 1)
    await send(two.tab, 'hush: the other part'), await turn(two.tab)
    or.answers.push(call('laki_bot_wake', { tabs: [one.tab, two.tab] }), reply({ content: 'I wait.' }))
    await rig.rpc('botAsk', { id: bot.id, text: 'wait for them' })
    await end(two.tab, 'the other part is in')
    await until(async () => (await joins())?.[0]?.done.length === 1, 'one of two')
  }
  const [one, two] = [await own('one'), await own('two')]
  await both(one, two, 'hush: then mine')
  await end(one.tab, 'yours is done')
  assert.deepEqual([(await joins())?.[0]?.done, (await lakis()).length], [[two.tab], 0], 'still waited on')
  await until(async () => (await waits()).includes(`${one.tab} armed`), 'its message typed')
  await turn(one.tab)
  await end(one.tab, 'mine is done')
  const said = await heard(1)
  assert.match(said, /2 of 2 done/)
  for (const w of [/the other part is in/, /mine is done/]) assert.match(said, w)
  await sleep(700)
  assert.deepEqual([(await lakis()).length, await joins()], [1, undefined])
  // the tab closed with its message still in the queue: nothing comes of it
  await until(async () => !(await waits()).length && !(await chatOf()).busy, 'read')
  await both(one, two, 'hush: never read')
  await rig.rpc('tabClose', { id: one.tab })
  assert.match(await heard(2), /was closed \(its tab\) before it finished/)
  assert.equal(await joins(), undefined)
})

test('R64: a wait on two tabs that ends while its bot is Off: what the first said is let go on disk too, read after a restart; one held for no wait at all heals', async t => {
  const { or, rig, bot, agent, send, turn, end, lakis, chatOf } = await world(t, { LAKI_QUIET_MS: '30000' })
  const two = [await agent('claude', 'one'), await agent('claude', 'two')]
  for (const x of two) await send(x.tab, 'hush: your part'), await turn(x.tab)
  or.answers.push(call('laki_bot_wake', { tabs: two.map(x => x.ws) }), reply({ content: 'I wait.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'wait for them' })
  const file = join(rig.data, 'bots', bot.id, 'events.json')
  const kept = () => JSON.parse(readFileSync(file, 'utf8')) as { id: string; hold?: string; text: string }[]
  await end(two[0].tab, 'part 1 is in')
  await until(() => existsSync(file) && kept().some(e => e.hold), 'held for the other')
  await until(async () => !(await chatOf()).busy, 'its turn over')
  const n = (await lakis()).length
  await rig.rpc('botSet', { id: bot.id, off: true })
  await rig.rpc('tabClose', { id: two[1].tab }) // the last it waits on: over at the next tick
  await rig.rpc('scheduleTick', { now: Date.now() + 5_000 })
  await until(async () => !(await rig.rpc('state')).bots[0].joins, 'the wait over')
  assert.deepEqual(kept().map(e => e.hold), [undefined], 'on disk too')
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  writeFileSync(file, JSON.stringify(kept().map(e => ({ ...e, hold: 'gone' })))) // as 0.100 left it
  await rig.start()
  await until(() => !kept()[0].hold, 'let go')
  await rig.rpc('botSet', { id: bot.id, off: false })
  await until(async () => (await lakis()).length > n, 'heard')
  assert.match(String((await lakis()).at(-1)), /part 1 is in/)
})

test('A339: updates past a week go with one line that counts them, over restarts, added to a lost one; a bot that is off keeps it, then hears it once', async t => {
  const { rig, bot, lakis, chatOf } = await world(t)
  const file = join(rig.data, 'bots', bot.id, 'events.json')
  const kept = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []) as { id: string; text: string; lost?: number; next?: number }[]
  const row = (id: string, days: number, o: object = {}) => ({ id, ws: '', text: `- update ${id}`, at: Date.now() - days * 86400e3, ...o })
  const restart = async (rows?: object[]) => (assert.equal((await rig.cli('stop', '--keep')).code, 0), rows && writeFileSync(file, JSON.stringify(rows)), await rig.start(), void (await rig.rpc('state')))
  await rig.rpc('botSet', { id: bot.id, off: true })
  await restart([row('a', 8), row('b', 8), row('fresh', 0)])
  assert.deepEqual(kept().map(e => [e.lost, e.text]), [[2, '- 2 earlier updates aged out: older than a week'], [undefined, '- update fresh']])
  await restart()
  assert.deepEqual(kept().filter(e => e.lost).map(e => e.lost), [2], 'not counted again')
  // with a lost one there, itself old: one line, both numbers
  await restart([row('l', 9, { lost: 3, stand: true, tries: 3 }), row('c', 8, { cut: 4 }), row('d', 8)])
  assert.deepEqual(kept().map(e => [e.id, e.lost]), [['l', 8]])
  assert.match(kept()[0].text, /^- 8 earlier updates didn't reach you: too old to keep/)
  const n = (await lakis()).length
  await rig.rpc('botSet', { id: bot.id, off: false })
  await until(async () => (await lakis()).length > n, 'its next wake')
  await until(async () => !(await chatOf()).busy, 'read')
  assert.equal((await lakis()).slice(n).filter(x => /8 earlier updates/.test(String(x))).length, 1)
  await until(() => !kept().length, 'told: gone')
})

test('R63: queueMap: moved, edited, taken out, two alike by their order; what the strip says wins', () => {
  assert.deepEqual(queueMap(['a', 'b', 'c'], ['c', 'a', 'b']), [1, 2, 0], 'moved')
  assert.deepEqual(queueMap(['go on', 'go on'], ['go on']), [0, -1], 'the later of two alike, when nobody says')
  assert.deepEqual(queueMap(['go on', 'go on'], ['go on'], [1]), [-1, 0], 'the strip says: the first went')
  assert.deepEqual(queueMap(['tidy the docs', 'fix the login page'], ['fix the login page, and its test']), [-1, 0], 'one edited while another goes')
  assert.deepEqual(queueMap(['a', 'a'], ['a', 'ab']), [0, 1])
  assert.deepEqual(queueMap(['a'], []), [-1])
  assert.deepEqual(queueMap(['a', 'b'], ['b'], [7]), [-1, 0], "a place that isn't one: worked out")
  assert.deepEqual([orderOf(['x', 'y', 'x'], 2), orderOf(['x', 'y', 'x'], 0)], [1, 0])
})

test('R63: two bot messages alike each wake it at the end of their own turn, in order; one edited as another goes is still waited on; one of two taken out', async t => {
  const { rig, agent, send, turn, end, heard, lakis, waits } = await world(t)
  const { tab } = await agent('claude', 'yours')
  await turn(tab)
  await send(tab, 'hush: continue'), await send(tab, 'hush: continue')
  assert.deepEqual(await waits(), [`${tab} queued`, `${tab} queued`])
  await end(tab, "the user's own") // the first goes: its turn starts
  await until(async () => (await waits()).join() === `${tab} armed,${tab} queued`, 'the first typed')
  await turn(tab), await end(tab, 'one')
  assert.match(await heard(1), /one/)
  await until(async () => (await waits()).join() === `${tab} armed`, 'the second typed')
  await turn(tab), await end(tab, 'two')
  assert.match(await heard(2), /two/)
  assert.deepEqual(await waits(), [])

  // yours and its, edited and taken out in one go
  await turn(tab)
  await rig.rpc('send', { target: tab, text: 'hush: tidy the docs', mode: 'queue' })
  await send(tab, 'hush: fix the login page')
  const set = (queue: string[], was: string[], places?: number[]) => rig.rpc('queueSet', { tab, queue, was, ...(places && { places }) })
  await set(['hush: fix the login page, and its test'], ['hush: tidy the docs', 'hush: fix the login page'])
  assert.deepEqual(await waits(), [`${tab} queued`], 'no false removal')
  // yours with its words in front of it: the one you take out is yours
  const mine = 'hush: fix the login page, and its test'
  await rig.rpc('send', { target: tab, text: mine, mode: 'queue' })
  await set([mine], [mine, mine], [0])
  assert.deepEqual(await waits(), [`${tab} queued`])
  await sleep(500)
  assert.equal((await lakis()).length, 2, 'nothing told yet')
  await send(tab, mine)
  await set([mine], [mine, mine])
  assert.match(await heard(3), /removed by the user/)
  assert.deepEqual(await waits(), [`${tab} queued`], 'one of two alike taken out')
})

// R101: a bot that messaged another bot's workspace hears its turn end too: its Done: stops only its own follows, never
// the owner's; and its failed wake gives back only the wakes it counted, never the owner's
test("R101: a helper bot's Done: and failed wake leave the owner bot's follow as it was", async t => {
  let helper: 'done' | 'fail' = 'done'
  const { rig, p, bot, as, turn, end, send } = await world(t, {}, (body: any) => (JSON.stringify(body.messages?.[0] ?? '').includes('You are Helper,') ? (helper === 'done' ? reply({ content: 'Done: looked at owned' }) : { error: { message: 'model overloaded' } }) : reply({ content: 'Seen.' })))
  const owner = await rig.rpc('botAdd', { name: 'Owner' })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'owned', bot: owner.id, botKey: BOT_KEY })
  const tab = (await until(() => rig.tab(ws.id), 'its agent')).id
  await until(async () => /> $/m.test(await rig.screen(tab)) && (await rig.tab(ws.id))?.status === 'idle', 'up')
  const fb = () => JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).workspaces.find((w: any) => w.id === ws.id).fromBot
  const helperIdle = () => until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'the helper idle')
  // its Done:
  await send(tab, 'hush: look at it')
  await turn(tab)
  await end(tab, 'looked')
  await until(async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.some((m: any) => /^Done:/.test(m.text ?? '')), 'the helper said Done:')
  await helperIdle()
  await sleep(500)
  assert.equal(fb().id, owner.id)
  assert.equal(fb().stopped, undefined, "the owner's follow goes on")
  // its failed wake (tried again, then lost): the owner's wakes as its own wake left them
  helper = 'fail'
  await send(tab, 'hush: again', as)
  await turn(tab)
  const before = fb().wakes ?? 0
  await end(tab, 'again')
  await sleep(2500)
  assert.ok((fb().wakes ?? 0) >= before, `the owner's wakes kept (${before} then ${fb().wakes})`)
})

// a workspace a bot starts is muted for you (phone.ts botQuiet): its bot hears its agents; a permission it can't answer
// lifts it while it waits; its Settings' Muted for you off, or Unmute in the workspace's menu (muted: false), for good
test("a bot's workspace: muted for you, but for a permission; its bot's switch and your Unmute", async t => {
  const { rig, p, bot, as, hook } = await world(t)
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'quiet', ...as })
  const tab = (await until(() => rig.tab(ws.id), 'its agent')).id
  const seen = async () => (w => [w.muted ?? false, w.mutedBy ?? ''])((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id))
  assert.deepEqual(await seen(), [true, 'bot'])
  await hook(tab, 'waiting', { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'ls' } })
  await until(async () => (await seen())[0] === false, 'loud while it waits on a permission')
  await hook(tab, 'done', { last_assistant_message: 'ok' })
  await until(async () => (await seen())[0] === true, 'muted again')
  await rig.rpc('botSet', { id: bot.id, muteWs: false })
  assert.deepEqual(await seen(), [false, ''])
  await rig.rpc('botSet', { id: bot.id, muteWs: true })
  assert.deepEqual(await seen(), [true, 'bot'])
  await rig.rpc('wsSet', { id: ws.id, muted: false })
  assert.deepEqual(await seen(), [false, ''])
  assert.equal(JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).workspaces.find((w: any) => w.id === ws.id).muted, false)
  await rig.rpc('wsSet', { id: ws.id, muted: true })
  assert.deepEqual(await seen(), [true, ''])
})

// a webhook's pushes (json), as they come
async function pushes(t: TestContext) {
  const got: { event: string; tab: string; message?: string }[] = []
  const srv = createServer(async (q, r) => {
    let body = ''
    for await (const c of q) body += c
    got.push(JSON.parse(body))
    r.end('ok')
  })
  await new Promise<void>(ok => srv.listen(0, '127.0.0.1', ok))
  t.after(() => srv.close())
  return { got, webhook: { url: `http://127.0.0.1:${(srv.address() as { port: number }).port}/topic`, format: 'json' } }
}

// A90: a bot's workspaces are muted for you only while that bot can hear them (phone.ts botQuiet, bots.ts botHears)
test('A90: a bot paused, snoozed or past its spend a day mutes nothing: the ask that waits is pushed once; muted again after', async t => {
  let cost = 0
  const { rig, p, bot, as } = await world(t, { LAKI_PUSH_WAIT_MS: '100', LAKI_METER_MS: '200' }, () => reply({ content: 'Seen.' }, { prompt_tokens: 10, completion_tokens: 1, cost }))
  const { got, webhook } = await pushes(t)
  await rig.rpc('settingsSet', { webhook })
  await rig.rpc('botSet', { id: bot.id, answerAgents: true })
  const muted = async (ws: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws).mutedBy === 'bot'
  // an agent's choice question, the bot's to answer: muted, no push
  const asks = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name, prompt: 'quiz', ...as })
    const tab = (await until(() => rig.tab(ws.id), 'its agent')).id as string
    await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab)?.ask?.options?.length, `${name} asks`)
    await sleep(500)
    assert.equal(await muted(ws.id), true, name)
    assert.equal(got.filter(x => x.tab === tab).length, 0, `${name}: muted`)
    return { ws: ws.id as string, tab }
  }
  const once = async (tab: string) => (await until(() => got.some(x => x.tab === tab), 'its push'), await sleep(400), assert.equal(got.filter(x => x.tab === tab).length, 1))
  const a = await asks('paused')
  await rig.rpc('botsPause', { on: true })
  await once(a.tab)
  assert.equal(await muted(a.ws), false)
  await rig.rpc('botsPause', { on: false })
  assert.equal(await muted(a.ws), true)
  await rig.rpc('botsPause', { on: true }) // the same wait: no second push
  await rig.rpc('botsPause', { on: false })
  await once(a.tab)

  const b = await asks('snoozed')
  await rig.rpc('botSet', { id: bot.id, snooze: Date.now() + 3600e3 })
  await once(b.tab)
  assert.equal(await muted(b.ws), false)
  await rig.rpc('botSet', { id: bot.id, snooze: 0 })
  assert.equal(await muted(b.ws), true)

  // past its spend a day (its own ask's dollars)
  const c = await asks('spent')
  await rig.rpc('botSet', { id: bot.id, cap: 0.5 })
  cost = 1
  await rig.rpc('botAsk', { id: bot.id, text: 'spend' })
  await once(c.tab)
  assert.equal(await muted(c.ws), false)
  await rig.rpc('botSet', { id: bot.id, cap: null })
  assert.equal(await muted(c.ws), true)
  await once(c.tab)
  assert.equal(got.filter(x => [a.tab, b.tab, c.tab].includes(x.tab)).length, 3, 'one push each')
})

// A87: a question whose choices Laki couldn't read is none the bot can answer: yours, after a moment for its menu
test("A87: an agent's question with no menu read is pushed once after the wait; a menu in time: never; muted by you: never", async t => {
  const { rig, p, bot, as, hook } = await world(t, { LAKI_PUSH_WAIT_MS: '100', LAKI_MENU_MS: '1500' })
  const { got, webhook } = await pushes(t)
  await rig.rpc('settingsSet', { webhook })
  await rig.rpc('botSet', { id: bot.id, answerAgents: true })
  const up = async (name: string, prompt?: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name, ...(prompt && { prompt }), ...as })
    return { ws: ws.id as string, tab: (await until(() => rig.tab(ws.id), 'its agent')).id as string }
  }
  const idle = (tab: string) => until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab)?.status === 'idle', 'idle')
  const asks = (tab: string) => hook(tab, 'waiting', { hook_event_name: 'PermissionRequest', tool_name: 'AskUserQuestion', tool_input: { questions: [{ question: 'Which color?' }] } })
  const muted = async (ws: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws).muted === true
  const none = await up('none')
  const mine = await up('mine')
  await rig.rpc('wsSet', { id: mine.ws, muted: true })
  await Promise.all([idle(none.tab), idle(mine.tab)])
  const read = await up('read', 'quiz')
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === read.tab)?.ask?.options?.length, 'its menu')
  await Promise.all([asks(none.tab), asks(mine.tab)])
  await sleep(700)
  assert.deepEqual([got.length, await muted(none.ws)], [0, true], "the bot's for a moment")
  await until(() => got.length, 'its push')
  await sleep(1200)
  assert.deepEqual(got.map(x => x.tab), [none.tab], 'that one alone, once')
  assert.deepEqual([await muted(none.ws), await muted(read.ws), await muted(mine.ws)], [false, true, true])
})

// M31: what a bot can't decide in its workspace is yours: a turn Risk Hold holds, an agent failing the same command
test('M31: a held turn and a loop in a bot’s workspace are pushed and lift its mute while they last; one you muted: neither', async t => {
  const { rig, p, as, hook, turn } = await world(t, { LAKI_PUSH_WAIT_MS: '100' })
  const { got, webhook } = await pushes(t)
  await rig.rpc('settingsSet', { webhook, riskHold: ['DROP TABLE'] })
  const view = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id)
  const start = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name, ...as })
    const tab = (await until(() => rig.tab(ws.id), 'its agent')).id as string
    await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab).status === 'idle', `${name} up`)
    return { ws, tab }
  }
  const held = async ({ ws, tab }: { ws: any; tab: string }) => {
    await turn(tab)
    await turnKept(rig, tab)
    writeFileSync(join(ws.path, 'drop.ts'), "db.run('DROP TABLE users')\n")
    await hook(tab, 'idle', { hook_event_name: 'Stop', last_assistant_message: 'Migrated.' })
    return (await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab).riskHeld, 'held')).at as number
  }
  const loops = async (tab: string) => {
    await turn(tab)
    for (let i = 0; i < 3; i++) await hook(tab, 'running', { hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', tool_input: { command: 'npm test' }, error: 'Exit code 1\n2 failing' })
    await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab).loop, 'loops')
  }
  const of = (tab: string) => got.filter(x => x.tab === tab).map(x => x.event)

  const a = await start('its')
  assert.equal((await view(a.ws.id)).mutedBy, 'bot')
  const at = await held(a)
  await until(() => of(a.tab).length === 1, 'the held turn pushed')
  assert.equal((await view(a.ws.id)).muted ?? false, false)
  await rig.rpc('riskKeep', { tab: a.tab, at })
  await until(async () => (await view(a.ws.id)).mutedBy === 'bot', 'kept: muted again')
  await sleep(300)
  assert.deepEqual(of(a.tab), ['waiting'], "its end stays the bot's")
  await loops(a.tab)
  await until(() => of(a.tab).includes('loop'), 'the loop pushed')
  await until(async () => !(await view(a.ws.id)).muted, 'its mute lifted') // the view may come just after the push
  await hook(a.tab, 'done', { last_assistant_message: 'gave up' })
  await until(async () => (await view(a.ws.id)).mutedBy === 'bot', 'its turn over: muted again')

  const b = await start('yours')
  await rig.rpc('wsSet', { id: b.ws.id, muted: true })
  await held(b)
  await sleep(400)
  await loops(b.tab)
  await sleep(400)
  assert.deepEqual(of(b.tab), [], 'your own mute')
})

test('an Esc before the turn it ends had begun (its first hook comes after it): the bot that waits on it is told all the same, once', async t => {
  const { rig, agent, send, turn, heard, lakis, waits } = await world(t)
  const { ws, tab } = await agent('claude', 'yours')
  await send(tab, 'slow one')
  await until(async () => (await rig.tab(ws)).status === 'running' && (await rig.screen(tab)).includes('esc to interrupt'), 'at work')
  await rig.rpc('input', { tab, data: '\x1b' })
  await turn(tab)
  assert.match(await heard(1), /claude was stopped \(Esc\) before it finished/)
  assert.deepEqual([(await rig.tab(ws)).status, await waits()], ['idle', []])
  await turn(tab) // one more late hook of it
  await until(async () => (await rig.tab(ws)).status === 'idle', 'idle again', 15000)
  await sleep(1000)
  assert.equal((await lakis()).length, 1)
})

// A103: a spend cap stops an agent a bot waits on: the bot is told which cap, not "stopped (Esc)", and still waits on it
test('A103: a spend cap that stops an agent is named to its bot, the wait stands; your own Esc keeps its words', async t => {
  const { rig, as, agent, send, heard, waits, turn } = await world(t, { LAKI_METER_MS: '200' })
  const { ws, tab } = await agent('claude', 'capped')
  await rig.rpc('settingsSet', { capStop: true }) // A354: off, its turn ends first
  await rig.rpc('wsSet', { id: ws, cap: '$1' })
  const dir = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(dir, { recursive: true })
  await rig.rpc('hook', { tab, state: 'start', payload: { session_id: 'chat-1' } })
  const running = (said: string) => until(async () => new RegExp(`${said}[^]*esc to interrupt`).test(await rig.screen(tab)) && (await rig.tab(ws)).status === 'running', 'its turn')
  await send(tab, 'slow work')
  await running('slow work')
  writeFileSync(join(dir, 'chat-1.jsonl'), `${JSON.stringify({ type: 'assistant', timestamp: new Date().toISOString(), message: { id: 'a', model: 'claude-opus-4-6', usage: { input_tokens: 0, output_tokens: 42000 } } })}\n`)
  assert.match(await heard(1), /claude was stopped by a spend cap before it finished: its workspace's, \$1\.05 of \$1\. Only the user can raise it; messages to it wait until then/)
  assert.deepEqual(await waits(), [`${tab} armed`], 'still waited on')
  const cap = async () => (await rig.rpc('botWorkspaces', as)).find((x: any) => x.id === ws).cap
  assert.equal(await cap(), 'over')
  await rig.rpc('wsCapRaise', { ws, usd: 5 })
  assert.equal(await cap(), undefined)

  // the user's own Esc: the same words as ever, its wait over
  await send(tab, 'slow again')
  await running('slow again')
  await turn(tab)
  await rig.rpc('input', { tab, data: '\x1b' })
  assert.match(await heard(2), /claude was stopped \(Esc\) before it finished/)
  await until(async () => !(await waits()).length, 'told')
})

test("A103: a cap's reason that no Esc used never reaches a later one: gone as a turn starts, and after 15 s", t => {
  const said: string[] = []
  const was = followHooks.tell
  followHooks.tell = (_, what, _q, end) => void said.push(`${what} ${end}`)
  t.after(() => void (followHooks.tell = was))
  t.mock.timers.enable({ apis: ['Date'], now: 1e6 })
  const tab = { id: 't' } as Tab
  followWhy('t', 'the cap'), followStopped(tab), followStopped(tab)
  followWhy('t', 'the cap'), followWhy('t'), followStopped(tab)
  followWhy('t', 'the cap'), t.mock.timers.tick(15_001), followStopped(tab)
  const esc = 'was stopped (Esc) before it finished done'
  assert.deepEqual(said, ['the cap working', esc, esc, esc])
})

// W54: a workspace of yours given to a bot: a line at once with where it stands and your note, its events and limits as
// one it started, kept over a restart; one live bot at most; Take back ends it; the user's alone
test('W54: a workspace given to a bot wakes it as its own would, past a restart, till you take it back', async t => {
  const { or, rig, bot, as, heard, lakis, agent, turn, end } = await world(t)
  const a = await agent('claude', 'mine')
  const wsOf = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === a.ws)
  await turn(a.tab), await end(a.tab, 'Half way.')
  await sleep(300)
  assert.equal(or.hits.length, 0, 'yours: no bot hears it')
  assert.match((await rig.cli('bot', 'follow', 'Helper', a.ws, 'keep', 'it "green"')).out, /gave .* to Helper/)
  const said = await heard(1)
  assert.match(said, /"mine" \(repo\), workspace \S+: the user gave you this workspace to look after/)
  assert.match(said, /The user's own words: "keep it \\"green\\""\. Where it stands: claude ended its turn/)
  assert.match(said, /Half way\./)
  assert.deepEqual((await rig.rpc('botWorkspaces', as)).map((x: any) => [x.id, x.why, x.following]), [[a.ws, 'given to you', true]])
  assert.equal((await wsOf()).keptBy.wakes, undefined, 'no wake of its counted for the give')

  await turn(a.tab), await end(a.tab, 'Done now.')
  assert.match(await heard(2), /What happened in the workspaces you work with[^]*"mine" \(repo\): claude ended its turn[^]*Done now\./)
  assert.equal((await wsOf()).keptBy.wakes, 1)

  // one bot at most, none of Recording mode's; the user's alone
  const other = await rig.rpc('botAdd', { name: 'Other' })
  await assert.rejects(rig.rpc('botKeepWs', { id: other.id, ws: a.ws }), /Helper follows it already/)
  await assert.rejects(rig.rpc('botKeepWs', { id: bot.id, ws: a.ws, from: { ws: a.ws, tab: a.tab } }), /an agent can't/)
  await rig.rpc('wsSet', { id: a.ws, private: true })
  await rig.rpc('settingsSet', { recording: true })
  await assert.rejects(rig.rpc('botKeepWs', { id: bot.id, ws: a.ws }), /no workspace/)
  await rig.rpc('settingsSet', { recording: false })

  // Stop, then your message: from 0, as one it started; then a restart
  await rig.rpc('botStop', { id: bot.id })
  assert.equal((await wsOf()).keptBy.stopped, true)
  await turn(a.tab), await end(a.tab, 'Unheard.')
  await rig.rpc('botAsk', { id: bot.id, text: 'go on' })
  assert.deepEqual((await wsOf()).keptBy, { id: bot.id, name: 'Helper' })
  await rig.stop()
  await rig.start()
  const n = (await lakis()).length
  await until(async () => (await rig.tab(a.tab))?.status !== 'running', 'its tab back')
  await turn(a.tab), await end(a.tab, 'After it.')
  await until(async () => /"mine" \(repo\)/.test((await lakis()).slice(n).join('\n')), 'heard after a restart')

  // Take back: its events go nowhere; then the other may have it, and gone with that bot
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  await rig.cli('bot', 'unfollow', a.ws)
  assert.equal((await wsOf()).keptBy, undefined)
  const m = (await lakis()).length
  await turn(a.tab), await end(a.tab, 'Yours.')
  await sleep(800)
  assert.equal((await lakis()).length, m)
  await assert.rejects(rig.rpc('botKeepOff', { ws: a.ws }), /given to no bot/)
  await rig.rpc('botKeepWs', { id: other.id, ws: a.ws })
  assert.equal((await wsOf()).keptBy.name, 'Other')
  await rig.rpc('botRm', { id: other.id })
  assert.equal((await wsOf()).keptBy, undefined)
})

test('W54: Take back ends what the bot waits on there: its message goes to the agent, its turn’s end to nobody', async t => {
  const { or, rig, bot, agent, turn, end, send, heard, waits } = await world(t)
  const a = await agent('claude', 'mine')
  await rig.rpc('botKeepWs', { id: bot.id, ws: a.ws })
  await heard(1)
  await turn(a.tab)
  await send(a.tab, 'do it')
  assert.deepEqual(await waits(), [`${a.tab} queued`])
  await rig.rpc('botKeepOff', { ws: a.ws })
  assert.deepEqual(await waits(), [])
  const n = or.hits.length
  await end(a.tab, 'First.')
  await until(async () => /answer: do it/.test(await rig.screen(a.tab)), 'its message typed')
  await sleep(1500)
  assert.equal(or.hits.length, n)
})

test('W54: a given workspace stops at its idle limit as one it started does', async t => {
  const { or, rig, bot, heard, agent, turn, end } = await world(t)
  await rig.rpc('botSet', { id: bot.id, idleMax: 2 }) // the diff scan's first answer counts as a move
  const a = await agent('claude', 'mine')
  await rig.rpc('prRefresh') // The idle-limit card includes the PR found by this scan.
  await rig.rpc('botKeepWs', { id: bot.id, ws: a.ws })
  await heard(1)
  const wsOf = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === a.ws)
  for (let i = 2; i < 12 && !(await wsOf()).keptBy.stopped; i++) {
    await turn(a.tab), await end(a.tab, `Turn ${i}`)
    await until(async () => (await wsOf()).keptBy.stopped || (await wsOf()).keptBy.wakes === i - 1, `wake ${i - 1}`)
    await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  }
  assert.equal((await wsOf()).keptBy.stopped, true)
  // A140: a card, not a line: the bot asks you; another workspace joins it; Let it go: never woken for them; Go on: from 0
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const cards = async () => (await chat()).filter((x: any) => x.ask?.act?.kind === 'follow')
  const view = async () => (await rig.rpc('state')).bots.find((x: any) => x.id === bot.id)
  assert.match((await cards())[0].text, /\n- mine: 2 wake-ups in a row changed nothing\. PR #42: open, checks running\.$/)
  assert.deepEqual([(await view()).state, (await view()).ask.options.map((o: any) => o.label ?? o)], ['asks', ['Go on', 'Let it go']])
  const b = await agent('claude', 'theirs')
  await rig.rpc('botKeepWs', { id: bot.id, ws: b.ws })
  const other = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === b.ws)
  for (let i = 2; i < 12 && !(await other()).keptBy.stopped; i++) {
    const was = (await other()).keptBy.wakes ?? 0
    await turn(b.tab), await end(b.tab, `Turn ${i}`)
    await until(async () => (await other()).keptBy.stopped || (await other()).keptBy.wakes === was + 1, `its wake ${i}`)
    await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  }
  const [card, ...rest] = await cards()
  assert.deepEqual([rest.length, card.ask.act.ids], [0, [a.ws, b.ws]], 'one card')
  assert.match(card.text, /\n- mine: .*\n- theirs: 2 wake-ups/)
  const n = or.hits.length
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  await until(() => or.hits.length === n + 1, 'woken once')
  assert.deepEqual([(await wsOf()).keptBy.stopped, (await other()).keptBy.stopped], [undefined, undefined])
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  for (let i = 2; i < 12 && !(await wsOf()).keptBy.stopped; i++) {
    const was = (await wsOf()).keptBy.wakes ?? 0
    await turn(a.tab), await end(a.tab, `Again ${i}`)
    await until(async () => (await wsOf()).keptBy.stopped || (await wsOf()).keptBy.wakes === was + 1, `wake ${i}`)
    await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  }
  const again = (await cards()).at(-1)
  assert.deepEqual(again.ask.act.ids, [a.ws], 'a card anew')
  const theirs = (await other()).keptBy
  assert.ok(theirs.mark !== undefined, 'the other one went on')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: again.ask.id, n: 1 })
  assert.equal((await wsOf()).keptBy, undefined, 'let go')
  assert.deepEqual((await other()).keptBy, theirs, "its card's pick is no message: the other one's counts stay")
  const m = or.hits.length
  await turn(a.tab), await end(a.tab, 'Nobody hears')
  await sleep(1200)
  assert.equal(or.hits.length, m)
  // its workspace deleted since: either pick closes the card
  for (let i = 2; i < 12 && !(await other()).keptBy.stopped; i++) {
    const was = (await other()).keptBy.wakes ?? 0
    await turn(b.tab), await end(b.tab, `Last ${i}`)
    await until(async () => (await other()).keptBy.stopped || (await other()).keptBy.wakes === was + 1, `last wake ${i}`)
    await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  }
  await rig.rpc('wsRm', { id: b.ws, force: true })
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: (await cards()).at(-1).ask.id, n: 1 })
  assert.equal((await cards()).at(-1).ask.picked, 'Let it go')
})

// R149: what one tab said holds back no other's
test('R149: after a restart each tab a bot waits on in one workspace is told once; one told already stays once', async t => {
  const { or, rig, bot, tabs, agent, turn, end, send, lakis, waits, chatOf } = await world(t, { LAKI_QUIET_MS: '30000' })
  const one = await agent('claude', 'one')
  const two = await rig.rpc('tabNew', { ws: one.ws, preset: 'claude' })
  await until(async () => /> $/m.test(await rig.screen(two.id)) && (await tabs()).find((x: any) => x.id === two.id).status === 'idle', 'the second up')
  const both = [one.tab, two.id]
  const file = join(rig.data, 'state.json')
  const events = join(rig.data, 'bots', bot.id, 'events.json')
  // each armed, its end unheard: the daemon went before it (its follow set back, its event gone)
  const unheard = async (from: number, words: string[], pending: number) => {
    await rig.rpc('botsPause', { on: true }) // its events wait
    for (const [i, tab] of both.entries()) await send(tab, `hush: part ${from + i}`), await turn(tab), await end(tab, words[i])
    await rig.stop()
    const st = JSON.parse(readFileSync(file, 'utf8'))
    const list = JSON.parse(readFileSync(events, 'utf8'))
    assert.equal(list.length, 2)
    const keep = list.slice(0, pending)
    for (const x of st.tabs) for (const f of x.follows ?? []) if (!keep.some((e: any) => e.follow?.includes(f.id))) f.state = 'armed'
    delete st.settings.botsPaused
    writeFileSync(file, JSON.stringify(st))
    writeFileSync(events, JSON.stringify(keep))
    const n = or.hits.length
    await rig.start()
    await until(async () => or.hits.length > n && !(await waits()).length && !(await chatOf()).busy, 'read')
    await sleep(500)
  }
  const said = async (w: string) => (await lakis()).join('\n').split(w).length - 1
  await unheard(1, ['ALPHA-1 is in', 'BETA-1 is in'], 0)
  assert.deepEqual([await said('ALPHA-1 is in'), await said('BETA-1 is in')], [1, 1])
  await unheard(3, ['ALPHA-2 is in', 'BETA-2 is in'], 1)
  assert.deepEqual([await said('ALPHA-2 is in'), await said('BETA-2 is in')], [1, 1])
})

// R150: an agent's own words aren't Laki's line on where it stands: Resume keeps them
test("R150: what an agent tells its bot while bots are paused, and its file, are read once after Resume, a restart included", async t => {
  const { rig, bot, tabs, agent, turn, send, lakis, chatOf } = await world(t, { LAKI_QUIET_MS: '30000' })
  await rig.rpc('botSet', { id: bot.id, inbox: true })
  const { tab, ws } = await agent('claude', 'one')
  const store = (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws).storage
  await send(tab, 'hush: your part'), await turn(tab)
  for (const [n, restart] of [['731', false], ['732', true]] as const) {
    await rig.rpc('botsPause', { on: true })
    writeFileSync(join(store, `report-${n}.md`), 'x')
    const told = await rig.rpc('botTell', { text: `BLOCK-${n}: which port?`, files: [`report-${n}.md`], from: { tab } })
    assert.equal(told.sent.length, 1)
    if (restart) {
      assert.equal((await rig.cli('stop', '--keep')).code, 0) // its agent goes on
      await rig.start()
      await until(async () => (await tabs()).find((x: any) => x.id === tab)?.status === 'running', 'still at work')
    }
    await rig.rpc('botsPause', { on: false })
    await until(async () => (await lakis()).some(x => x.includes(`BLOCK-${n}`)) && !(await chatOf()).busy, 'read')
    await rig.rpc('botsPause', { on: true }), await rig.rpc('botsPause', { on: false }) // drained again
    await sleep(500)
    const all = (await lakis()).join('\n')
    assert.deepEqual([all.split(`BLOCK-${n}`).length - 1, all.split(`- report-${n}.md (md`).length - 1], [1, 1])
  }
})

// R151: the same, as a bot that waits on the second tab hears it
test("R151: a bot that waits on a second tab hears that tab's words once, though its turn ended during the first one's check", async t => {
  const { rig, p, tabs, agent, turn, end, send, heard, lakis, waits, chatOf } = await world(t, { LAKI_QUIET_MS: '30000' })
  const [started, go] = [join(rig.home, 'started'), join(rig.home, 'go')]
  await rig.rpc('projectSet', { id: p.id, config: { test: `touch ${started}; while [ ! -f ${go} ]; do sleep 0.1; done`, check: { steps: ['test'] } } })
  const one = await agent('claude', 'one')
  const two = await rig.rpc('tabNew', { ws: one.ws, preset: 'claude' })
  await until(async () => /> $/m.test(await rig.screen(two.id)) && (await tabs()).find((x: any) => x.id === two.id).status === 'idle', 'the second up')
  writeFileSync(join((await rig.rpc('state')).workspaces.find((w: any) => w.id === one.ws).path, 'a.txt'), 'x')
  await turn(one.tab), await end(one.tab, 'ALPHA is in') // the user's own
  await until(() => existsSync(started), "the first's check at work")
  await send(two.id, 'hush: your part'), await turn(two.id), await end(two.id, 'BETA is in')
  await sleep(200)
  writeFileSync(go, '')
  assert.match(await heard(1), /BETA is in/)
  await until(async () => !(await waits()).length && !(await chatOf()).busy, 'its wait over')
  await sleep(400)
  const all = (await lakis()).join('\n')
  assert.deepEqual([all.split('BETA is in').length - 1, all.includes('ALPHA is in')], [1, false])
})

// S84: a review asked for in Plan never goes to a helper that edits
test('S84: reuse with a mode asked for takes only a helper in it now, awake or asleep; another: a new tab, nothing typed in the old one', async t => {
  const { rig, as, tabs, agent } = await world(t, { FAKE_MODE_LINE: '1' })
  const { ws } = await agent('claude', 'yours')
  const up = async (id: string, mode: string) => until(async () => (x => x?.status === 'idle' && x.mode === mode)((await tabs()).find((x: any) => x.id === id)), `${mode} read`)
  const open = (o: object) => rig.rpc('tabNew', { ws, preset: 'claude', name: 'review', reuse: true, ...o, ...as })
  const edits = await open({ perm: 'acceptEdits' })
  await up(edits.id, 'acceptEdits')
  const plan = await open({ perm: 'plan', prompt: 'read it only' })
  assert.notEqual(plan.id, edits.id)
  assert.equal((await tabs()).find((x: any) => x.id === plan.id).perm, 'plan')
  await until(async () => /answer: read it only/.test(await rig.screen(plan.id)), 'answered')
  await up(plan.id, 'plan')
  assert.doesNotMatch(await rig.screen(edits.id), /read it only/)
  const same = await open({ perm: 'plan' })
  assert.deepEqual([same.id, same.reused], [plan.id, true])
  assert.equal((await open({ perm: 'acceptEdits' })).id, edits.id)
  // switched since, by its own keys: what it's in now counts; asleep, what it wakes in
  await rig.rpc('tabMode', { tab: plan.id, mode: 'acceptEdits' })
  await rig.rpc('tabClose', { id: edits.id })
  const other = await open({ perm: 'plan' })
  assert.notEqual(other.id, plan.id)
  await rig.rpc('tabClose', { id: other.id })
  await until(() => rig.rpc('tabSleep', { tab: plan.id }).catch(() => false), 'asleep', 15000)
  const woke = await open({ perm: 'plan' })
  assert.deepEqual([woke.id, woke.reused], [plan.id, true])
})

// S87: two bots each wait on an agent of one workspace of yours: what one of the agents tells, words and files, is its bot's
test("S87: a file told goes to the bot that waits on that tab, not to the workspace's first; two that wait on it, no owner: refused, nothing copied; an owner gets it as before", async t => {
  const { rig, p, bot, agent, send, turn } = await world(t)
  const other = await rig.rpc('botAdd', { name: 'Second', projects: [p.id] })
  const as2 = { bot: other.id, botKey: BOT_KEY }
  for (const b of [bot, other]) await rig.rpc('botSet', { id: b.id, inbox: true })
  const { ws, tab } = await agent('claude', 'yours')
  const t2 = (await rig.rpc('tabNew', { ws, preset: 'claude', name: 'two' })).id
  await until(async () => /> $/m.test(await rig.screen(t2)), 'the second up')
  await send(tab, 'hush: one'), await turn(tab)
  await rig.rpc('send', { target: t2, text: 'hush: two', mode: 'queue', ...as2 }), await turn(t2)
  const store = (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws).storage
  const box = (id: string) => (d => (existsSync(d) ? readdirSync(d, { recursive: true }).filter(f => String(f).endsWith('.md')).length : 0))(join(rig.data, 'bots', id, 'artifacts', 'inbox'))
  const lakisOf = async (id: string) => (await rig.rpc('aiState', { chat: `bot:${id}` })).chat.filter((m: any) => m.laki).map((m: any) => m.text).join('\n')
  writeFileSync(join(store, 'plan.md'), 'the plan')
  const told = await rig.rpc('botTell', { text: 'PLAN-1 is ready', files: ['plan.md'], from: { tab: t2 } })
  assert.deepEqual([told.told, told.inbox, told.sent.length], ['Second', 'Second', 1])
  await until(async () => /PLAN-1 is ready[\s\S]*sent 1 file to your inbox/.test(await lakisOf(other.id)), 'Second hears both')
  assert.deepEqual([box(bot.id), box(other.id)], [0, 1])
  assert.doesNotMatch(await lakisOf(bot.id), /PLAN-1|to your inbox/)
  // the first one's inbox off: none of its business
  await rig.rpc('botSet', { id: bot.id, inbox: false })
  assert.equal((await rig.rpc('botTell', { text: 'PLAN-2', files: ['plan.md'], from: { tab: t2 } })).inbox, 'Second')
  // both wait on one tab: words go to both, a file to neither
  await rig.rpc('botSet', { id: bot.id, inbox: true })
  await send(t2, 'hush: and this')
  await assert.rejects(rig.rpc('botTell', { text: 'PLAN-3', files: ['plan.md'], from: { tab: t2 } }), /wait on you: files can go to one bot alone/)
  assert.deepEqual([box(bot.id), box(other.id)], [0, 2])
  assert.match((await rig.rpc('botTell', { text: 'PLAN-4', from: { tab: t2 } })).told, /Second/)
  // A288: named, it's that one's alone, a file too; a bot that waits on nothing here, one off or nobody: refused, nothing copied
  const first = (await rig.rpc('state')).bots.find((b: { id: string }) => b.id === bot.id).name as string
  const only = await rig.rpc('botTell', { text: 'PLAN-6 for you alone', files: ['plan.md'], to: 'second', from: { tab: t2 } })
  assert.deepEqual([only.told, only.inbox, box(bot.id), box(other.id)], ['Second', 'Second', 0, 3])
  await until(async () => /PLAN-6 for you alone/.test(await lakisOf(other.id)), 'Second hears it')
  assert.doesNotMatch(await lakisOf(bot.id), /PLAN-6/)
  assert.equal((await rig.rpc('botTell', { text: 'PLAN-7', to: bot.id, from: { tab: t2 } })).told, first, 'by its id')
  const third = await rig.rpc('botAdd', { name: 'Third' })
  await rig.rpc('botSet', { id: third.id, inbox: true })
  for (const to of ['Third', 'Nobody']) await assert.rejects(rig.rpc('botTell', { text: 'PLAN-8', files: ['plan.md'], to, from: { tab: t2 } }), new RegExp(`no bot ${to} waits on you: .*Second`))
  assert.deepEqual([box(bot.id), box(other.id), box(third.id)], [0, 3, 0])
  // given to a bot: that one's, whoever waits on the tab
  await rig.rpc('botKeepWs', { id: bot.id, ws })
  assert.equal((await rig.rpc('botTell', { text: 'PLAN-5', files: ['plan.md'], from: { tab: t2 } })).inbox, (await rig.rpc('state')).bots.find((b: any) => b.id === bot.id).name)
  assert.equal(box(bot.id), 1)
})

// S86: a bot kept to other projects hears nothing of what it looked after here, nor holds it muted for you
test('S86: its projects narrowed: a workspace given, one it started and one it messaged outside them tell it nothing more, what waited is dropped, it is told once; one inside goes on; none listed: nothing changes', async t => {
  const { rig, p, bot, as, agent, send, turn, end, lakis } = await world(t, { LAKI_QUIET_MS: '300' })
  const dir2 = join(rig.home, 'other')
  execFileSync('git', ['clone', '-q', rig.repo, dir2], { env: rig.env })
  const p2 = await rig.rpc('projectAdd', { path: dir2 })
  const ws = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id)
  const given = await agent('claude', 'given'), told = await agent('claude', 'told')
  await rig.rpc('botKeepWs', { id: bot.id, ws: given.ws })
  const made = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'made', ...as })
  const inside = await rig.rpc('wsNew', { project: p2.id, preset: 'claude', name: 'inside', ...as })
  await until(async () => (await lakis()).some(x => /gave you this workspace/.test(x)), 'it read that')
  await send(told.tab, 'hush: a part'), await turn(told.tab)
  await rig.rpc('botSet', { id: bot.id, projects: [p.id, p2.id] })
  assert.equal((await ws(given.ws)).keptBy.id, bot.id, 'still in them')
  // an end it hasn't read, then narrowed: dropped
  await rig.rpc('botsPause', { on: true })
  await turn(given.tab), await end(given.tab, 'GIVEN-1')
  await rig.rpc('botSet', { id: bot.id, projects: [p2.id] })
  await rig.rpc('botsPause', { on: false })
  assert.equal((await ws(given.ws)).keptBy, undefined)
  assert.equal((await ws(made.id)).fromBot.id, bot.id, 'history')
  assert.notEqual((await ws(made.id)).mutedBy, 'bot', "yours to hear now")
  const mt = (await rig.tab(made.id)).id
  await turn(given.tab), await end(given.tab, 'GIVEN-2'), await end(told.tab, 'TOLD-1'), await turn(mt), await end(mt, 'MADE-1')
  const it = (await rig.tab(inside.id)).id
  await turn(it), await end(it, 'INSIDE-1')
  await until(async () => (await lakis()).some(x => x.includes('INSIDE-1')), 'one inside is heard')
  await sleep(600)
  assert.doesNotMatch((await lakis()).join('\n'), /GIVEN-|TOLD-|MADE-/)
  const chat = (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.map((m: any) => m.text).filter((x: string) => /Its projects changed/.test(x ?? ''))
  assert.deepEqual([chat.length, /given/.test(chat[0]), /made/.test(chat[0]), /inside|told/.test(chat[0])], [1, true, true, false])
})

// R156: a late Done: to an event of the assignment before is that one's end, not the one you gave it since
test('R156: taken back and given again while the bot still answers its last event: its late Done: leaves the new one followed; given once, a Done: stops it', async t => {
  const { or, rig, bot, agent, turn, end, lakis } = await world(t, { LAKI_QUIET_MS: '200' })
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found') // no checks pending against its Done:
  const { ws, tab } = await agent('claude', 'billing')
  const kept = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws).keptBy
  const DONE = 'Done: Added validation for imported rows in the billing parser.'
  await rig.rpc('botKeepWs', { id: bot.id, ws, note: 'first' })
  await until(async () => (await lakis()).length === 1 && !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'it read the first')
  or.answers.push({ ...reply({ content: DONE }), delay: 2500 })
  const n = or.hits.length
  await turn(tab), await end(tab, 'ONE is in')
  await until(() => or.hits.length === n + 1, 'its wake asks')
  await rig.rpc('botKeepOff', { ws })
  await rig.rpc('botKeepWs', { id: bot.id, ws, note: 'second' })
  await until(async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.some((m: any) => m.text === DONE), 'the late Done:')
  await until(async () => (await lakis()).some(x => /second/.test(x)) && !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'it read the second')
  assert.deepEqual([(await kept())?.id, (await kept())?.stopped], [bot.id, undefined], 'the new one is followed')
  or.answers.push(reply({ content: DONE }))
  await turn(tab), await end(tab, 'TWO is in')
  await until(async () => (await lakis()).some(x => /TWO is in/.test(x)), 'heard')
  await until(async () => (await kept())?.stopped === true, "the same one's Done: stops it")
})

// A114: a workspace you gave a bot: its branch updated by a card, its artifacts read, its agent on the task's board, all
// of it only while given
test('A114: a given workspace whose PR conflicts: the line says it asks you, laki_update_branch is a card, Yes updates it; its files and the task board while given, none after Take back', async t => {
  const { or, rig, p, bot, as, agent } = await world(t, { LAKI_QUIET_MS: '200' })
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found') // not the fake's own, #42, told before this test's
  const { ws, tab } = await agent('claude', 'billing')
  await rig.rpc('prRefresh') // The first scan establishes a baseline without firing pr.opened.
  const now = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws)
  const from = { ws, tab }
  const board = (more: object = {}) => rig.rpc('shared', { scope: 'task', op: 'list', ...more, from })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const free = () => until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn over')
  await assert.rejects(board(), /isn't part of a bot's task/)
  await assert.rejects(rig.rpc('wsUpdate', { ws, fetch: true, ...as }), /only a workspace you started or were given/)
  await rig.rpc('botKeepWs', { id: bot.id, ws })
  await until(async () => (await chat()).some((m: any) => m.text === 'Seen.'), 'told')
  await free()
  // its agent on the board of the bot's task
  await board({ op: 'set', key: 'port', value: '5173' })
  assert.deepEqual((await rig.rpc('shared', { scope: 'task', op: 'list', task: { bot: bot.id } })).keys.map((k: any) => [k.key, k.value]), [['port', '5173']])
  // its files, marked given
  const dir: string = await until(async () => (await now()).storage, 'its storage folder')
  mkdirSync(join(dir, 'reports'), { recursive: true })
  writeFileSync(join(dir, 'reports', 'a.md'), '# A')
  const file = await until(async () => (await rig.rpc('botArtifacts', { id: bot.id })).find((f: any) => f.name === 'reports/a.md'), 'its file')
  assert.equal(file.from, 'billing (given)')
  assert.deepEqual(await rig.rpc('botArtifactRead', { id: bot.id, path: file.path }), { text: '# A' })
  await rig.rpc('wsSet', { id: ws, private: true })
  await rig.rpc('settingsSet', { recording: true })
  assert.deepEqual((await rig.rpc('botArtifacts', { id: bot.id })).filter((f: any) => f.ws === ws), [], 'Recording mode hides it')
  await rig.rpc('settingsSet', { recording: false })
  await rig.rpc('wsSet', { id: ws, private: false })
  // main moves on; its PR conflicts: the line, then the card at the bot's own call
  writeFileSync(join(rig.repo, 'later.txt'), 'x')
  execFileSync('git', ['add', '-A'], { cwd: rig.repo })
  execFileSync('git', ['commit', '-qm', 'later'], { cwd: rig.repo, env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } })
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  const pr = (mergeable: string) => writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), JSON.stringify({ number: 17, title: 'Billing', state: 'OPEN', url: 'https://github.com/o/r/pull/17', headRefOid: 'h1', baseRefName: 'main', mergeable, statusCheckRollup: [] }))
  pr('MERGEABLE')
  await rig.rpc('prRefresh')
  await until(async () => (await chat()).some((m: any) => /PR #17 opened/.test(m.text)), 'its PR')
  await free()
  or.answers.push(call('laki_update_branch', { ws }), reply({ content: 'Asked.' }))
  pr('CONFLICTING')
  await rig.rpc('prRefresh')
  const card = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'update'), 'the card')
  assert.match((await chat()).map((m: any) => m.text).join('\n'), /PR #17 conflicts with main: not done \(laki_update_branch asks the user; or tell its agent\)/)
  assert.match(card.text, /^Update billing: merge in the newest .*\? It isn't a workspace I started\.$/)
  await free()
  const at = (await now()).path
  assert.equal(existsSync(join(at, 'later.txt')), false, 'nothing before Yes')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  assert.equal(existsSync(join(at, 'later.txt')), true)
  assert.match((await chat()).at(-1).text, /^billing: its base merged in/)
  // taken back: none of it
  await rig.rpc('botKeepOff', { ws })
  await assert.rejects(board(), /isn't part of a bot's task/)
  await assert.rejects(rig.rpc('wsUpdate', { ws, fetch: true, ...as }), /only a workspace you started or were given/)
  await assert.rejects(rig.rpc('botArtifactRead', { id: bot.id, path: file.path }), /only its artifacts/)
  assert.deepEqual((await rig.rpc('botArtifacts', { id: bot.id })).filter((f: any) => f.ws === ws), [])
  // given again and deleted, the task's last workspace: its board stays for the next one (A335)
  await rig.rpc('botKeepWs', { id: bot.id, ws })
  await board({ op: 'set', key: 'port', value: '5174' })
  await rig.rpc('wsRm', { id: ws, force: true })
  assert.deepEqual((await rig.rpc('shared', { scope: 'task', op: 'list', task: { bot: bot.id } })).keys.map((k: any) => [k.key, k.value]), [['port', '5174']])
  // one with no branch of its own to update: said at once, no card
  const here = await rig.rpc('wsNew', { project: p.id, kind: 'local', local: true, preset: 'none', name: 'here' })
  await rig.rpc('botKeepWs', { id: bot.id, ws: here.id })
  await assert.rejects(rig.rpc('wsUpdate', { ws: here.id, fetch: true, ...as }), /has no base branch to update from/)
})

test('A119: a near limit said again when the wake-up that had it failed, then once a day for each, as the other comes and goes', async t => {
  let down = false
  let cost = 1
  const { or, rig, p, bot, as, turn, end, lakis } = await world(t, { LAKI_QUIET_MS: '200' }, () => (down ? { status: 500, error: { message: 'down' } } : reply({ content: 'Seen.' }, { prompt_tokens: 100, completion_tokens: 10, cost })))
  const own = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name, ...as })
    return (await until(() => rig.tab(ws.id), 'its agent')).id as string
  }
  const [one, two] = [await own('one'), await own('two')]
  const round = async (words: string) => {
    await turn(one), await end(one, words)
    // one read: its wake-up may start between two
    return until(async () => !down && (c => !c.busy && c.chat.some((m: any) => m.laki && m.text.includes(words)))(await rig.rpc('aiState', { chat: `bot:${bot.id}` })), words)
  }
  await round('first is in')
  cost = 0.01
  await turn(two)
  await rig.rpc('botSet', { id: bot.id, wip: 1 })
  down = true
  const n = or.hits.length
  const again = round('second is in')
  await until(() => or.hits.length > n, 'asked, and failed')
  down = false
  await again
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy && (await lakis()).filter(x => /Your limits are near: .*1 of 1 workspaces/.test(x)).length === 1, 'said in one that got there') // that one, or the wake-up beside it
  await rig.rpc('botSet', { id: bot.id, cap: 1.2 })
  await round('third is in')
  assert.equal((await lakis()).filter(x => /Your limits are near/.test(x)).length, 2, 'the spend, once')
  await end(two, 'two is in')
  await until(async () => (await lakis()).some(x => x.includes('two is in')), 'none at work')
  assert.equal((await lakis()).filter(x => /Your limits are near/.test(x)).length, 2, 'the spend alone: said already')
})

// A120: Laki's own receipt beside the agent's words
test('A120: what changed is in the line of a clean end, read then: files and what isn’t committed, none; an error has none, nor a folder with no git', async t => {
  const { rig, p: repo, bot, as, agent, send, turn, end, hook, heard, lakis } = await world(t)
  const { ws, tab } = await agent('claude', 'yours')
  const path = (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws).path
  const task = async (last: string) => (await send(tab, `hush: ${last}`), await turn(tab), await end(tab, last))
  await task('All fixed.')
  assert.match(await heard(1), /claude ended its turn · no file changed\. Its last answer:\n```text\nAll fixed\.\n```/)
  writeFileSync(join(path, 'a.txt'), 'one\ntwo\n')
  writeFileSync(join(path, 'b.txt'), 'three\n')
  execFileSync('git', ['add', 'a.txt'], { cwd: path })
  execFileSync('git', ['commit', '-qm', 'a'], { cwd: path, env: rig.env })
  await task('Two files.')
  assert.match(await heard(2), /claude ended its turn · \+3 −0 in 2 files, 1 not committed\. Its last answer:\n```text\nTwo files\./)
  await send(tab, 'hush: more'), await turn(tab)
  await hook(tab, 'failed', { hook_event_name: 'StopFailure', error: 'invalid_request', last_assistant_message: 'API Error: 400' })
  assert.doesNotMatch(await heard(3), /in 2 files/)
  // a project that is a plain folder
  const dir = join(rig.home, 'plain')
  mkdirSync(dir)
  const p = await rig.rpc('projectAdd', { path: dir, git: false })
  const w = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'plain' })
  const its = (await until(() => rig.tab(w.id), 'its agent')).id
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === its).status === 'idle', 'up')
  await rig.rpc('send', { target: its, text: 'hush: look', mode: 'queue', ...as })
  await turn(its), await end(its, 'Looked.')
  assert.match(await heard(4), /claude ended its turn\. Its last answer:/)
  // the project's own folder: a commit of its turn is in HEAD, so "no file changed" isn't said
  const here = await rig.rpc('wsNew', { project: repo.id, kind: 'local', local: true, preset: 'claude', name: 'here' })
  const at = (await until(() => rig.tab(here.id), 'its agent')).id
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === at).status === 'idle', 'up')
  await rig.rpc('send', { target: at, text: 'hush: commit', mode: 'queue', ...as })
  await turn(at)
  writeFileSync(join(rig.repo, 'c.txt'), 'c\n')
  execFileSync('git', ['add', 'c.txt'], { cwd: rig.repo })
  execFileSync('git', ['commit', '-qm', 'c'], { cwd: rig.repo, env: rig.env })
  await end(at, 'Committed.')
  assert.match(await heard(5), /claude ended its turn\. Its last answer:/)
  assert.equal((await lakis()).length, 5, `${bot.name}: one wake each`)
})

// A132: a helper a bot opened (laki_new_tab), in your own workspace: its turn's end is the bot's to hear (phone.ts delegated)
test('A132: a bot’s helper that ends its turn is no card, count, Inbox row or push of yours; its bot is told, paused meanwhile or not; asks, holds and loops still reach you; one you touch is yours', async t => {
  const { rig, bot, as, agent, hook, turn, end, heard, lakis } = await world(t, { LAKI_PUSH_WAIT_MS: '100', LAKI_QUIET_MS: '5000' /* a turn told by hooks alone, nothing printed: not over by its silence before it's looked at */ })
  const { got, webhook } = await pushes(t)
  await rig.rpc('settingsSet', { webhook: { ...webhook, done: true }, riskHold: ['DROP TABLE'] })
  const { ws, tab } = await agent('claude', 'yours')
  const view = () => rig.rpc('state')
  const at = async (id: string) => (await view()).tabs.find((x: any) => x.id === id)
  const of = (id: string) => got.filter(x => x.tab === id).map(x => x.event)
  // yours in every place that counts: Needs you, the Dock's and the menu bar's number, the Inbox
  const yours = async (id: string) => (v => (x => [needsTab(x), counted(x), badgeOf(v) > 0, inboxOf(v).some(i => i.tab === id && i.kind !== 'working')])(v.tabs.find((x: any) => x.id === id)))(await view())
  const NO = [false, false, false, false], YES = [true, true, true, true]

  await rig.rpc('botsPause', { on: true }) // before the bot can read or close it
  const his = (await rig.rpc('tabNew', { ws, preset: 'claude', prompt: 'look at it', name: 'helper', ...as })).id as string
  await until(async () => (x => x?.status === 'idle' && /answer: look at it/.test(x.last ?? ''))(await at(his)), 'its turn over')
  await sleep(400)
  const x = await at(his)
  assert.deepEqual([x.delegated, !!x.done, x.byBot, !!x.userTouched], [true, false, bot.id, false])
  assert.deepEqual(await yours(his), NO)
  assert.deepEqual(of(his), [])
  assert.equal((await lakis()).length, 0, 'paused: not told yet')
  await rig.rpc('botsPause', { on: false })
  assert.match(await heard(1), /answer: look at it/)
  assert.deepEqual(await yours(his), NO, 'told: nothing for you to see')
  // your own tab's end, in the same workspace: as ever
  await turn(tab), await end(tab, 'Yours is done.')
  await until(() => of(tab).includes('done'), 'yours pushed')
  assert.deepEqual(await yours(tab), YES)
  await rig.rpc('tabClose', { id: tab }) // out of the counts below

  // an API error is the bot's too
  await turn(his), await hook(his, 'failed', { error: 'server_error', last_assistant_message: 'API Error: 500' })
  await until(async () => (await at(his)).failed, 'failed')
  assert.deepEqual(await yours(his), NO)
  // a permission, which no bot answers: at once
  await turn(his), await hook(his, 'waiting', { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'rm -r build' } })
  await until(() => of(his).length === 1, 'its ask pushed')
  assert.deepEqual([of(his), await yours(his)], [['waiting'], YES])
  await end(his, 'Went on.')
  await until(async () => (await at(his)).status === 'idle', 'over')
  assert.deepEqual(await yours(his), NO)
  // a loop, then a turn Risk Hold holds
  await turn(his)
  for (let i = 0; i < 3; i++) await hook(his, 'running', { hook_event_name: 'PostToolUseFailure', tool_name: 'Bash', tool_input: { command: 'npm test' }, error: 'Exit code 1\n2 failing' })
  await until(() => of(his).includes('loop'), 'the loop pushed')
  assert.equal((await yours(his))[0], true)
  await end(his, 'Gave up.')
  await turn(his)
  await turnKept(rig, his)
  writeFileSync(join((await view()).workspaces.find((w: any) => w.id === ws).path, 'drop.ts'), "db.run('DROP TABLE users')\n")
  await hook(his, 'idle', { hook_event_name: 'Stop', last_assistant_message: 'Migrated.' })
  const held = await until(async () => (await at(his)).riskHeld, 'held')
  assert.equal((await yours(his))[0], true)
  await until(() => of(his).filter(e => e === 'waiting').length === 2, 'the hold pushed')
  await rig.rpc('riskKeep', { tab: his, at: held.at })
  await until(async () => !(await at(his)).riskHeld, 'kept')
  await sleep(300)
  assert.deepEqual([await yours(his), of(his).includes('done')], [NO, false], 'kept: its end is still the bot’s')

  // its bot off: nobody hears it but you; on again: the bot's
  await rig.rpc('botSet', { id: bot.id, off: true })
  assert.deepEqual([(await at(his)).delegated, (await yours(his))[0]], [undefined, true])
  await rig.rpc('botSet', { id: bot.id, off: false })
  assert.deepEqual(await yours(his), NO)
  // you write in it: yours from then on
  await rig.rpc('send', { target: his, text: 'hush: and this' })
  assert.deepEqual([(await at(his)).userTouched, (await at(his)).delegated], [true, undefined])
  await turn(his), await end(his, 'For you.')
  await until(() => of(his).includes('done'), 'its end pushed')
  assert.deepEqual(await yours(his), YES)
})

// A132: what its bot doesn't hear, and what you do in a helper without typing in it
test('A132: a helper is yours again where you stopped its bot following, once you mark it unread, or once a message of yours goes later or from Drafts; signed out, the Inbox has its sign-in', async t => {
  const { rig, p, bot, as, agent, heard, turn, end } = await world(t, { LAKI_SIGNIN_MS: '300' })
  const { ws } = await agent('claude', 'yours')
  const view = () => rig.rpc('state')
  const at = async (id: string) => (await view()).tabs.find((x: any) => x.id === id)
  const yours = async (id: string) => (v => (x => [needsTab(x), inboxOf(v).some(i => i.tab === id && i.kind === 'done')])(v.tabs.find((x: any) => x.id === id)))(await view())
  const helper = async (where: string, name: string, n: number) => {
    const id = (await rig.rpc('tabNew', { ws: where, preset: 'claude', prompt: `do ${name}`, name, ...as })).id as string
    await heard(n)
    assert.deepEqual([(await at(id)).delegated, await yours(id)], [true, [false, false]], name)
    return id
  }
  const marked = await helper(ws, 'marked', 1)
  await rig.rpc('unread', { tab: marked })
  assert.deepEqual(await yours(marked), [true, true], 'Mark as unread')

  const later = await helper(ws, 'later', 2)
  await rig.rpc('laterAdd', { tab: later, text: 'hush: one more thing', at: Date.now() - 1 })
  await turn(later), await end(later, 'For you.')
  assert.deepEqual(await yours(later), [true, true], 'Send later')

  const draft = await helper(ws, 'draft', 3)
  await rig.rpc('tabDraft', { tab: draft, text: 'hush: and this' })
  assert.equal((await at(draft)).delegated, true, 'typed, not sent')
  await rig.rpc('draftSend', { tabs: [draft] })
  await turn(draft), await end(draft, 'For you.')
  assert.deepEqual(await yours(draft), [true, true], 'Drafts')

  const out = await helper(ws, 'out', 4)
  await rig.rpc('send', { target: out, text: 'needlogin fix the header', mode: 'queue', ...as })
  await until(async () => (await at(out)).signedOut, 'signed out')
  const x = await at(out)
  assert.deepEqual([x.delegated, !!x.needAt, await yours(out)], [true, true, [true, true]], 'signed out')

  // the bot's own workspace, its Stop following: nothing of it reaches the bot, so it's told to you
  const own = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'its', ...as })
  const tab = (await until(() => rig.tab(own.id), 'its agent')).id
  await until(async () => (await at(tab)).status === 'idle', 'up')
  const there = (await rig.rpc('tabNew', { ws: own.id, preset: 'claude', name: 'there', ...as })).id as string
  await until(async () => (await at(there)).status === 'idle', 'its helper up')
  assert.equal((await at(there)).delegated, true)
  await rig.rpc('botFollow', { id: bot.id, ws: own.id, on: false })
  await turn(there), await end(there, 'Nobody else hears it.')
  assert.deepEqual([(await at(there)).delegated, await yours(there)], [undefined, [true, true]], 'Stop following')
  await rig.rpc('botFollow', { id: bot.id, ws: own.id, on: true })
  assert.equal((await at(there)).delegated, true, 'Follow again')
})

// A132: its Done check past its tries is over to you: a card, a count and an Inbox row, till a check passes
test('A132: a helper whose Done check is over to you is yours while it is; its tries before that, and a pass, are its bot’s', async t => {
  const { rig, p, bot, as, agent } = await world(t, { FAKE_TURN_MS: '150' })
  const { ws } = await agent('claude', 'yours')
  await rig.rpc('projectSet', { id: p.id, config: { test: 'test -f ok.txt', check: { steps: ['test'] } } })
  const his = (await rig.rpc('tabNew', { ws, preset: 'claude', prompt: 'run echo hi > a.txt', name: 'helper', ...as })).id as string
  const now = async () => (v => ({ v, x: v.tabs.find((y: any) => y.id === his), check: v.workspaces.find((w: any) => w.id === ws).check }))(await rig.rpc('state'))
  const seen: boolean[] = []
  await until(async () => (n => (n.check?.status === 'over' || (seen.push(needsTab(n.x)), false)))(await now()), 'over to you', 30000)
  assert.ok(seen.length && !seen.includes(true), 'its tries: nothing of yours')
  const { v, x } = await now()
  assert.deepEqual([needsTab(x), counted(x), !!x.needAt, inboxOf(v).some(i => i.tab === his && i.kind === 'done')], [true, true, true, true])
  writeFileSync(join(v.workspaces.find((w: any) => w.id === ws).path, 'ok.txt'), 'ok\n')
  await rig.rpc('checkAgain', { ws })
  await until(async () => (await now()).check.status === 'passed', 'passed')
  assert.deepEqual([(await now()).x.delegated, needsTab((await now()).x)], [true, false], `${bot.name} hears that one`)
})

// R183: whoever waits on a turn hears its real end
for (const how of ['wsArchive', 'wsRm'] as const)
  test(`R183: ${how} with a bot's message at work and another in the queue: told at once, with what never went; a restore types nothing old`, async t => {
    const { rig, tabs, agent, send, turn, end, heard, waits } = await world(t, { LAKI_QUIET_MS: '30000' })
    const { ws, tab } = await agent('claude', 'one')
    await send(tab, 'hush: the first part'), await turn(tab)
    assert.equal((await send(tab, 'hush: the second part')).queued, 1)
    await rig.rpc(how, { id: ws, force: true })
    const said = await heard(1)
    assert.match(said, new RegExp(`it was ${how === 'wsRm' ? 'deleted' : 'archived'} before .*claude.* finished: no answer to what you sent it comes`))
    assert.match(said, /Never sent: .*hush: the second part/s)
    assert.doesNotMatch(said, /the first part/)
    assert.deepEqual(await waits(), [])
    if (how === 'wsRm') return
    await rig.rpc('wsRestore', { id: ws })
    const back = await until(async () => (await tabs()).find((x: any) => x.id === tab && x.status === 'idle'), 'its agent back') as any
    assert.deepEqual([back.queue, back.follows], [undefined, undefined])
    await rig.rpc('attach', { tab }).catch(() => {})
    await turn(tab), await end(tab, 'something else')
    await sleep(1000)
    assert.ok(!(await rig.screen(tab)).includes('the second part'))
  })

test("R183: another bot's interrupt: who waits on that turn hears it was stopped, not the other's answer", async t => {
  const { rig, agent, send, turn, end, lakis, heard } = await world(t, { LAKI_QUIET_MS: '700' })
  const { tab } = await agent('claude', 'one')
  await send(tab, 'slow yours'), await turn(tab)
  const other = await rig.rpc('botAdd', { name: 'Other' })
  await rig.rpc('send', { target: tab, text: 'hush: mine first', mode: 'interrupt', bot: other.id, botKey: BOT_KEY })
  assert.match(await heard(1), /was stopped by another bot, for a message of its own, before it finished/)
  await turn(tab), await end(tab, 'the answer to the other')
  const theirs = async () => JSON.stringify((await rig.rpc('aiState', { chat: `bot:${other.id}` })).chat)
  await until(async () => (await theirs()).includes('the answer to the other'), 'the other hears its own')
  await sleep(500)
  assert.ok(!(await lakis()).join('\n').includes('the answer to the other'))
})

test("R183: your word to a bot while a wake-up of its is under way: that one's late Done: stops nothing of what it follows anew", async t => {
  let go: (() => void) | undefined
  const held = new Promise<void>(r => (go = r))
  let n = 0
  const { rig, bot, as, p, turn, end, tabs } = await world(t, {}, async () => (n++ ? reply({ content: 'Noted.' }) : (await held, reply({ content: 'Done: the login form in src/login.ts is fixed and its tests pass.' }))))
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'login', ...as })
  const tab = (await until(() => rig.tab(ws.id), 'its agent') as any).id
  await until(async () => (await tabs()).find((x: any) => x.id === tab).status === 'idle', 'up')
  await turn(tab), await end(tab, 'fixed')
  await until(() => n === 1, 'its wake-up asks')
  await rig.rpc('botFollow', { id: bot.id, ws: ws.id, on: true })
  go!()
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'answered')
  await sleep(300)
  assert.notEqual((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).fromBot.stopped, true)
})

test('A116: a lead waits on two helpers and a batch: one wake with three results, over a restart; one that fails is told at once, the rest waited on; none of its own refused', async t => {
  const q: Record<string, object[]> = { Helper: [], Beta: [], Gamma: [] }
  const { rig, p, bot, as, heard, lakis, chatOf, end, turn } = await world(t, {}, body => q[/You are (Helper|Beta|Gamma), one of/.exec(JSON.stringify(body.messages[0]))?.[1] ?? '']?.shift() ?? reply({ content: 'Seen.' }))
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found')
  const ids: Record<string, string> = {}
  for (const name of ['Beta', 'Gamma']) ids[name] = (await rig.rpc('botAdd', { name, projects: [p.id] })).id, await rig.rpc('botSet', { id: ids[name], under: bot.id })
  const lead = async () => (await rig.rpc('state')).bots.find((x: any) => x.id === bot.id)
  const idle = () => until(async () => !(await chatOf()).busy, 'read')
  const wait = (tabs: string[], more = {}) => rig.rpc('botWake', { tabs, ...more, ...as })
  await assert.rejects(wait(['bot:Beta']), /Beta has nothing of yours to do/)
  await assert.rejects(wait(['run:nope']), /no workflow run nope of yours/)
  await assert.rejects(wait(['batch:nope']), /no batch nope of yours/)
  // each helper starts an agent for it: its work goes on after its answer
  const hand = async (n: string) => {
    const before = (await lakis()).length
    for (const name of ['Beta', 'Gamma']) q[name].push(call('laki_new_workspace', { project: p.id, name: `${name}${n}`, agent: 'claude', prompt: 'hush: your part' }), reply({ content: 'Started.' }))
    q.Helper.push(call('laki_bot_message', { to: 'Beta', text: `part b${n}` }), call('laki_bot_message', { to: 'Gamma', text: `part g${n}` }), reply({ content: 'Split.' }))
    await rig.rpc('botAsk', { id: bot.id, text: 'split it' })
    await until(async () => (await lakis()).slice(before).join('\n').match(/its work goes on/g)?.length === 2, 'both at work')
    await idle()
  }
  const done = async (name: string, n: string, said: string) => {
    q[name].push(reply({ content: said }))
    const tab = await until(() => rig.tab(`${name}${n}`.toLowerCase()), name)
    await turn(tab.id)
    await end(tab.id, 'it is in')
  }
  await hand('1')
  q.Helper.push(call('laki_bot_plan', { project: p.id, title: 'Survey', steps: [{ title: 'Read', prompt: 'hush: read' }, { phase: 'reduce', title: 'Sum', prompt: 'hush: sum' }] }), reply({ content: 'Planned.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'plan it' })
  const batch = (await lead()).batches[0]
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: (await chatOf()).chat.findLast((m: any) => m.ask?.act?.kind === 'batch').ask.id, n: 0 })
  await wait(['bot:Beta', `bot:${ids.Gamma}`, `batch:${batch.id}`], { note: 'the parts' })
  await assert.rejects(wait(['bot:Beta']), /you wait on Beta already/)
  const j = (await lead()).joins[0]
  assert.deepEqual([j.tabs, j.also.map((x: any) => x.name)], [[], ['Beta', 'Gamma', 'your batch "Survey"']])
  const before = (await lakis()).length
  const over = (n: number) => until(async () => ((await lead()).joins?.[0]?.done.length ?? 9) >= n, `${n} done`)
  await done('Beta', '1', 'Done: part b is in.')
  await over(1)
  await rig.stop()
  await rig.start()
  await done('Gamma', '1', 'Done: part g is in.')
  await over(2)
  assert.equal((await lakis()).length, before, 'held, over a restart')
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'bots', bot.id, 'batches.json'), 'utf8')).at(-1)
  for (const i of [0, 1]) {
    const x = await until(() => (s => s?.tabId && ['running', 'reducing'].includes(s.status) && s)(saved().steps[i]), `step ${i}`)
    await turn(x.tabId)
    await end(x.tabId, `sum ${i}`)
  }
  const said = await heard(before + 1)
  assert.match(said, /What you wait on together \(the parts\): 3 of 3 done/)
  for (const x of [/part b is in/, /part g is in/, /Your batch "Survey" is done/]) assert.match(said, x)
  await sleep(700)
  assert.deepEqual([(await lakis()).length, (await lead()).joins], [before + 1, undefined], 'one wake')

  // one turned off: at once; the other still waited on
  await hand('2')
  await wait(['bot:Beta', 'bot:Gamma'])
  const n = (await lakis()).length
  await rig.rpc('botSet', { id: ids.Beta, off: true })
  await rig.rpc('scheduleTick', { now: Date.now() + 1000 })
  const bad = await heard(n + 1)
  assert.match(bad, /What you asked Beta for[^]*isn't done: it was turned off/)
  assert.deepEqual([(await lead()).joins[0].lost, (await lead()).joins[0].done], [[`bot:${ids.Beta}`], []])
  await done('Gamma', '2', 'Done: part g2 is in.')
  assert.match(await heard(n + 2), /1 of 2 done, Beta didn't end well[^]*part g2 is in|part g2 is in[^]*1 of 2 done, Beta didn't end well/)
})

test('A118: a result that comes while Laki restarts is looked at as it is back; the next plain message is asked for no JSON', async t => {
  const { rig, send, turn, end, agent, heard, tabs } = await world(t, { LAKI_QUIET_MS: '30000' })
  const { tab } = await agent('claude', 'worker')
  await send(tab, 'hush: the risk', { schema: { type: 'object', properties: { risk: { type: 'string' } }, required: ['risk'] } })
  await turn(tab)
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'down')
  await new Promise<void>(ok => {
    const p = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(new URL('../src/cli/hook.ts', import.meta.url)), 'hook', 'idle'], { env: { ...rig.env, LAKI_TAB: tab, LAKI_HOOK_FILE: join(rig.data, 'tabkeys', tab, 'hook') } })
    p.on('exit', () => ok())
    p.stdin.end(JSON.stringify({ hook_event_name: 'Stop', session_id: 's1', last_assistant_message: 'Here: { "risk": "low" }' }))
  })
  await rig.start()
  assert.match(await heard(1), /claude ended its turn\. Its result, as asked:\n```text\n\{"risk":"low"\}/)
  await until(async () => (await tabs()).find((x: any) => x.id === tab).status === 'idle', 'idle')
  await send(tab, 'hush: plain')
  await turn(tab)
  await end(tab, 'plain words')
  assert.match(await heard(2), /Its last answer:[^]*plain words/)
  assert.doesNotMatch(await rig.screen(tab), /didn't match the schema/)
})

test('A118: a result by schema: told whole as JSON, its secret masked; a wrong one asked once more, over a restart, then told with what does not match; your message drops it; no schema: as it was', async t => {
  const { rig, p, as, agent, send, turn, end, heard, lakis, tabs } = await world(t, { LAKI_QUIET_MS: '30000', FAKE_TURN_MS: '1200' })
  const schema = { type: 'object', properties: { files: { type: 'array', items: { type: 'string' } }, risk: { type: 'string', enum: ['low', 'high'] } }, required: ['files', 'risk'] }
  const wants = async (id: string) => JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).tabs.find((x: any) => x.id === id).wants
  const { ws, tab } = await agent('claude', 'worker')
  await assert.rejects(rig.rpc('send', { target: tab, text: 'x', schema }), /a bot's alone/)
  await assert.rejects(send(tab, 'x', { schema: { type: 'nope' } }), /the schema: /)
  const secret = `ghp_${'fake0'.repeat(8)}`

  await send(tab, 'hush: list the files', { schema })
  assert.match((await rig.screen(tab)).replace(/\s+/g, ' '), /Answer with JSON only.*"enum":\["low", ?"high"\]/)
  assert.equal((await tabs()).find((x: any) => x.id === tab).wants, undefined, 'not in the view')
  await turn(tab)
  await end(tab, `Here it is:\n\`\`\`json\n{ "files": ["a.ts", "${secret}"], "risk": "low" }\n\`\`\``)
  const said = await heard(1)
  assert.match(said, /claude ended its turn[^]*Its result, as you asked:\n```text\n\{"files":\["a\.ts","/)
  assert.ok(said.includes('"risk":"low"}') && !said.includes(secret), said)

  // wrong: asked once more in the same tab, a restart in between; wrong again: told with what doesn't match
  const { tab: wrong } = await agent('claude', 'wrong')
  await send(wrong, 'jsonbad: again', { schema }) // the fake answers both by itself
  await until(async () => /That didn't match the schema/.test((await rig.screen(wrong)).replace(/\s+/g, ' ')), 'asked again')
  assert.equal((await lakis()).length, 1, 'held')
  await until(async () => (await wants(wrong))?.again, 'kept')
  await sleep(300) // its Enter, 150 ms after its paste: a stop between them leaves it typed till LAKI_QUIET_MS, 30 s here
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await rig.start()
  const bad = await heard(2)
  assert.match(bad, /asked twice, its answer doesn't match your schema[^]*risk[^]*"risk": 3/i)
  await until(async () => !(await wants(wrong)), 'gone, on disk too')

  // a new workspace's agent; yours typed there before it ended: the turn is yours; none given: as before
  const made = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'fresh', prompt: 'hush: count', schema, ...as })
  const its = (await until(() => rig.tab(made.id), 'its agent')).id
  await until(async () => (await wants(its))?.bot, 'kept on its tab')
  await turn(its)
  await rig.rpc('send', { target: its, text: 'hush: do this instead', mode: 'queue' })
  await until(async () => !(await wants(its)), 'dropped')
  await end(its, 'plain words')
  assert.match(await heard(3), /ended its turn[^]*Its last answer:[^]*plain words/)
  await send(tab, 'hush: no schema')
  await turn(tab)
  await end(tab, '{ "files": [] }')
  assert.match(await heard(4), /Its last answer:\n```text\n\{ "files": \[\] \}/)

  // too long for a message: a file, whole
  const files = Array.from({ length: 900 }, (_, i) => `src/file-${i}.ts`)
  await send(tab, 'hush: all of them', { schema })
  await turn(tab)
  await end(tab, JSON.stringify({ files, risk: 'low' }))
  const at = /too long for here: (\S+\.json)/.exec(await heard(5))?.[1]
  assert.deepEqual(JSON.parse(readFileSync(at!, 'utf8')).files, files)

  // asked once more behind another message of the bot's: that one's answer is no try of it
  await send(tab, 'hush: the risk', { schema })
  await turn(tab)
  await send(tab, 'hush: and rest')
  await end(tab, 'no JSON at all')
  await until(async () => /hush: and rest/.test(await rig.screen(tab)), 'the other one typed')
  await turn(tab)
  await end(tab, 'rested')
  const other = await heard(6)
  assert.match(other, /Its last answer:[^]*rested/)
  assert.doesNotMatch(other, /Asked twice/)
  assert.match(await heard(7), /Its result, as you asked:\n```text\n\{"risk":"low"/) // the fake answers that one by itself
  assert.ok(ws)
})
