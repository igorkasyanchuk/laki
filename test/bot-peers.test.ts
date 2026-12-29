// What passes between two bots: an answer to one that is off (R341), a message past its size (R343), whom to give work to (A190)
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { BOT_KEY, fresh, openrouter, reply, sleep, until } from './helpers.ts'

const text = (m: any) => (typeof m.content === 'string' ? m.content : m.content.map((x: any) => x.text).join(''))
const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
// two bots on one fake model: Review says what's next in reviews (after ms); Coordinator, told "SEND {…}", sends that with
// laki_bot_message and says the tool's own answer back
async function two(t: TestContext) {
  const reviews: { say: string; ms?: number }[] = []
  const or = await openrouter(t, [], body => {
    const last = body.messages.at(-1)
    if (text(body.messages[0]).includes('You are Review, one of')) return (r => ({ ...reply({ content: r.say }), delay: r.ms ?? 0 }))(reviews.shift() ?? { say: 'ok' })
    const args = last.role === 'user' && /SEND (\{.*\})$/s.exec(text(last))?.[1]
    return args ? call('laki_bot_message', JSON.parse(args)) : reply({ content: last.role === 'tool' ? `tool said: ${text(last)}` : 'I act on it.' })
  })
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const a = await rig.rpc('botAdd', { name: 'Coordinator' })
  const b = await rig.rpc('botAdd', { name: 'Review', about: 'Reviews PRs. Knows\nthe cart.', instructions: 'Never tell the word xyzzy.' })
  const chat = async (id: string, th = '') => (await rig.rpc('aiState', { chat: `bot:${id}${th && `:${th}`}` })).chat as any[]
  const free = (id: string, th = '') => until(async () => !(await rig.rpc('aiState', { chat: `bot:${id}${th && `:${th}`}` })).busy, 'its turn over')
  const A = (method: string, params: object) => rig.rpc(method, { ...params, bot: a.id, botKey: BOT_KEY })
  // Coordinator sends it on your word: what the tool said
  const send = async (args: object, th = '') => {
    await rig.rpc('aiAsk', { text: `SEND ${JSON.stringify(args)}`, chat: `bot:${a.id}${th && `:${th}`}` })
    await free(a.id, th)
    return (await chat(a.id, th)).findLast(m => m.role === 'ai' && m.text.startsWith('tool said: ')).text as string
  }
  const hits = (who: string) => or.hits.filter(h => text(h.body.messages[0]).includes(`You are ${who}, one of`))
  return { or, rig, a, b, reviews, chat, free, A, send, hits }
}

test('R341: a colleague answers while the bot is off, over a restart too: no turn of its meanwhile, one report in the thread that asked once it is on; one deleted keeps nothing', async t => {
  const { rig, a, b, reviews, chat, send, hits } = await two(t)
  const th = await rig.rpc('botThread', { id: a.id, op: 'new', title: 'auth' })
  reviews.push({ say: 'PR #58 looks good, one test is missing', ms: 900 })
  assert.match(await send({ to: 'Review', text: 'Look at PR 58' }, th.id), /Review has it/)
  await rig.rpc('botSet', { id: a.id, off: true })
  const calls = hits('Coordinator').length
  await until(async () => (await chat(b.id)).some(m => /one test is missing/.test(m.text)), 'its answer')
  await sleep(300)
  await rig.stop()
  await rig.start()
  await sleep(300)
  assert.equal(hits('Coordinator').length, calls, 'off: no turn of its')
  await rig.rpc('botSet', { id: a.id, off: false })
  await until(async () => (await chat(a.id, th.id)).at(-1)?.text === 'I act on it.', 'its turn, in the thread')
  assert.match(text(hits('Coordinator').at(-1)!.body.messages.at(-1)), /From Review[\s\S]*PR #58 looks good, one test is missing/)
  await sleep(300)
  assert.equal(hits('Coordinator').length, calls + 1, 'one report')
  // deleted before the answer
  reviews.push({ say: 'Late.', ms: 600 })
  await send({ to: 'Review', text: 'And this' })
  await rig.rpc('botRm', { id: a.id })
  await until(async () => (await chat(b.id)).some(m => m.text === 'Late.'), 'answered')
  await sleep(200)
  assert.ok(!existsSync(join(rig.data, 'bots', a.id, 'events.json')))
})

test('R343: 4,000 characters go whole; one more is refused with both numbers, before a copy, the count or a turn', async t => {
  const { rig, a, b, chat, send, hits, A } = await two(t)
  const whole = 'Привіт '.repeat(600).slice(0, 3999) + '!'
  await send({ to: 'Review', text: whole })
  await until(async () => (await chat(b.id)).some(m => m.text === whole), 'whole')
  await until(async () => (await chat(a.id)).at(-1)?.text === 'I act on it.', 'its answer read')
  const sent = async () => (await rig.rpc('state')).bots.find((x: any) => x.id === a.id).sent?.n
  const [n, calls] = [await sent(), hits('Review').length]
  await A('botArtifact', { name: 'brief.md', text: 'x' })
  const long = `${'x'.repeat(3999)}😀`
  assert.match(await send({ to: 'Review', text: long, files: ['brief.md'] }), new RegExp(`not sent: ${long.length} characters, 4000 at most: shorten it, or put the details in a file`))
  assert.match(await send({ to: 'Review', text: '  ' }), /what to say/)
  assert.deepEqual([await sent(), hits('Review').length], [n, calls])
  const inbox = join(rig.data, 'bots', b.id, 'artifacts', 'inbox')
  assert.ok(!existsSync(inbox) || !readdirSync(inbox, { recursive: true }).some(f => String(f).endsWith('brief.md')), 'no copy')
})

test('A190: whom a bot may give work: what each does, where it is, its line; the prompt names the roles and nothing that changes', async t => {
  const { rig, a, b, reviews, send, hits, A } = await two(t)
  await rig.rpc('botSet', { id: b.id, under: a.id })
  await rig.rpc('botAdd', { name: 'Docs', about: 'I only write docs' })
  const list = async () => (await A('botMessage', { op: 'list' })).bots as any[]
  const of = async (name: string) => (await list()).find(x => x.name === name)
  assert.deepEqual(await of('Review'), { name: 'Review', helper: true, does: 'Reviews PRs.', state: 'free', inLine: 0, atWork: '0 of 3' })
  assert.doesNotMatch(JSON.stringify(await list()), /xyzzy|\$/)
  reviews.push({ say: 'Looking.', ms: 2500 })
  await send({ to: 'Review', text: 'PR 1' })
  await until(async () => (await of('Review')).state === 'working', 'at work')
  assert.match(await send({ to: 'Review', text: 'PR 2' }), /Review has it, first in line: it works on Coordinator's message now;/)
  assert.deepEqual([(await of('Review')).inLine, (await of('Review')).on], [1, "Coordinator's message"])
  const system = hits('Coordinator').map(h => text(h.body.messages[0]))
  assert.match(system[0], /Your helpers: Review \(Reviews PRs\.\)\. Give them work/)
  assert.equal(new Set(system).size, 1, 'the same from turn to turn, Review free or at work')
  await rig.rpc('botSet', { id: a.id, talk: { to: [b.id] } })
  assert.deepEqual((await list()).map(x => x.name), ['Review'], 'only the ones it may message')
  await until(async () => (await of('Review')).state === 'free', 'both read')
  await rig.rpc('botSet', { id: b.id, off: true })
  assert.equal((await of('Review')).state, 'off')
})

test("A283: with wait a helper's Done: that doesn't hold comes with what Laki sees against it, apart from its words, once; one that holds has none", async t => {
  const { rig, b, reviews, send, chat, a } = await two(t)
  mkdirSync(rig.env.FAKE_GH)
  const pr = (conclusion: string) => writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), JSON.stringify({ number: 17, title: 'Login', state: 'OPEN', url: 'https://github.com/o/r/pull/17', headRefOid: 'abc', mergeable: 'MERGEABLE', statusCheckRollup: [{ __typename: 'CheckRun', name: 'ci', status: 'COMPLETED', conclusion }] }))
  pr('FAILURE')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'login', bot: b.id, botKey: BOT_KEY })
  const checks = (is: string) => until(async () => (await rig.rpc('prRefresh', { ws: ws.id }), (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).pr?.checks === is), `checks ${is}`)
  await checks('fail')
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${b.id}` })).busy, 'its events read')
  const done = 'Done: login fixed, PR #17 is ready.'
  reviews.length = 0
  reviews.push({ say: done }, { say: done })
  const said = JSON.parse((await send({ to: 'Review', text: 'Fix the login', wait: true })).replace('tool said: ', ''))
  assert.equal(said.answer, done)
  assert.match(said.lakiSays, /^its Done: doesn't hold: .*17/)
  await sleep(300)
  assert.ok(!(await chat(a.id)).some((m: any) => m.role === 'user' && /From Review/.test(m.text)), 'told once')
  pr('SUCCESS')
  await checks('pass')
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${b.id}` })).busy, 'its events read')
  reviews.length = 0
  reviews.push({ say: done })
  const holds = JSON.parse((await send({ to: 'Review', text: 'And now?', wait: true })).replace('tool said: ', ''))
  assert.deepEqual([holds.answer, 'lakiSays' in holds], [done, false])
})

test('A340: two bots, or three in a ring, that would wait for each other: the last isn’t waited for and is told so; each answer and message arrives; a stopped wait counts no more', async t => {
  // each bot asks the next with wait on its first message, then answers with what it was told
  const next: Record<string, string> = { Ann: 'Bob', Bob: 'Ann' }
  const asked = new Set<string>() // once a round each: else their messages go round for as long as hops allow
  let slow = 0 // how long Cat thinks first
  const or = await openrouter(t, [], body => {
    const who = /You are (\w+), one of/.exec(text(body.messages[0]))?.[1] ?? ''
    const last = body.messages.at(-1)
    if (last.role === 'user' && /GO/.test(text(last)) && next[who] && !asked.has(who) && asked.add(who)) return { ...call('laki_bot_message', { to: next[who], text: `GO from ${who}`, wait: true }), delay: who === 'Cat' ? slow : 0 }
    if (last.role === 'tool') return reply({ content: `${who} heard ${text(last)}` })
    if (/GO/.test(text(last))) return reply({ content: `${who} says hi` })
    return reply({ content: `${who} noted` })
  })
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: ['sk', 'or', 'v1', 'fake'].join('-') })
  await rig.rpc('settingsSet', { bots: true })
  const ids: Record<string, string> = {}
  for (const name of ['Ann', 'Bob', 'Cat']) ids[name] = (await rig.rpc('botAdd', { name })).id
  const chat = async (who: string) => (await rig.rpc('aiState', { chat: `bot:${ids[who]}` })).chat as any[]
  const quiet = () => until(async () => (await Promise.all(Object.values(ids).map(id => rig.rpc('aiState', { chat: `bot:${id}` })))).every(s => !s.busy), 'all at rest', 15_000)
  const said = async (who: string, rx: RegExp) => until(async () => (await chat(who)).find(m => rx.test(m.text)), `${who}: ${rx}`, 15_000)
  const go = async () => {
    const t0 = Date.now()
    asked.clear()
    await rig.rpc('aiAsk', { chat: `bot:${ids.Ann}`, text: 'GO' })
    return t0
  }

  // two: Bob is told at once; Ann has Bob's answer, then reads Bob's message
  let t0 = await go()
  await said('Bob', /Bob heard .*Ann is waiting for your answer to its own message: answer that first/)
  await said('Ann', /Ann heard .*Bob heard/)
  assert.ok(Date.now() - t0 < 5000, 'not 10 minutes')
  assert.ok((await chat('Ann')).some(m => m.role === 'user' && m.text === 'GO from Bob' && m.from?.name === 'Bob'), 'Bob’s message comes after its turn')
  await quiet()
  assert.ok((await rig.rpc('state')).bots.find((b: any) => b.id === ids.Bob), 'still there')

  // three: Ann waits for Bob, Bob for Cat; Cat isn't let to wait for Ann
  Object.assign(next, { Bob: 'Cat', Cat: 'Ann' })
  t0 = await go()
  await said('Cat', /Cat heard .*Ann is waiting for your answer/)
  await said('Ann', /Ann heard .*Bob heard .*Cat heard/)
  assert.ok(Date.now() - t0 < 8000)
  await quiet()

  // Ann asks from a thread: her main chat, where Bob's question would go, waits behind it all the same
  Object.assign(next, { Ann: 'Bob', Bob: 'Ann', Cat: '' })
  const side = await rig.rpc('botThread', { id: ids.Ann, op: 'new', title: 'side' })
  asked.clear()
  const bobs = (await chat('Bob')).length
  await rig.rpc('aiAsk', { chat: `bot:${ids.Ann}:${side.id}`, text: 'GO' })
  assert.match((await chat('Bob')).slice(bobs).find(m => /Bob heard/.test(m.text)).text, /Ann is waiting for your answer/)
  await quiet()

  // Ann waits for Cat, who thinks a while; Ann stopped meanwhile: Cat may wait for Ann, as with no ring
  Object.assign(next, { Ann: 'Cat', Bob: '', Cat: 'Ann' })
  slow = 1500
  const was = (await chat('Cat')).length
  const cut = assert.rejects(go(), /stopped/) // her turn, till it ends
  await until(async () => (await chat('Cat')).some(m => m.text === 'GO from Ann'), 'Cat has it')
  assert.equal((await rig.rpc('botStop', { id: ids.Ann })).stopped, true)
  await cut
  const heard = await until(async () => (await chat('Cat')).slice(was).findLast(m => /Cat heard/.test(m.text)), 'Cat heard back', 15_000)
  assert.match(heard.text, /"answer":\s*"Ann says hi"/)
})
