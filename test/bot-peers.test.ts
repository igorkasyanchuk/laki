// What passes between two bots: an answer to one that is off (R341), a message past its size (R343), whom to give work to (A190)
import assert from 'node:assert/strict'
import { existsSync, readdirSync } from 'node:fs'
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
