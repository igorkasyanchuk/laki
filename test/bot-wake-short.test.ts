// A358: a bot's own turn in a long chat gets a summary and its last messages, in a session of its own; your next message goes
// on with the main one and hears what it said; what a wake-up took is on it
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { leftNote, shortNote, shortOf } from '../src/daemon/aiSum.ts'
import type { AiMsg, BotTask } from '../src/shared/types.ts'
import { type Rig, fresh, openrouter, reply, until } from './helpers.ts'

// n turns of the user's and its answers, some long
const long = (n: number): AiMsg[] => Array.from({ length: n * 2 }, (_, i) => ({ role: i % 2 ? 'ai' : 'user', text: `${i % 2 ? 'answer' : 'question'} ${i >> 1} ${'word '.repeat(60)}`, at: 1000 + i }))

test('A358: short only past 40 messages or 40k tokens; its last messages from an ask on; the open tasks with it', () => {
  assert.equal(shortOf(long(20)), undefined)
  assert.ok(shortOf(long(5), 90_000), 'few messages, its tools’ results many')
  const s = shortOf(long(100))!
  assert.deepEqual([s.last.length, s.last[0].role, s.last[0].text.slice(0, 11), s.gone.length], [6, 'user', 'question 97', 194])
  const huge = long(30).map(m => ({ ...m, text: 'x'.repeat(9000) }))
  assert.equal(shortOf(huge)!.last.length, 2, 'long ones: the newest turn')
  const x = (id: string, o: Partial<BotTask> = {}): BotTask => ({ id, text: `do ${id}`, state: 'open', at: 0, ...o })
  assert.equal(shortNote('Summed.', [x('a'), x('b', { state: 'waiting', waitOn: 'ci', pri: 'high' }), x('c', { state: 'done' })]), 'Summed.\n\nYour open tasks (laki_bot_tasks):\n- b do b (waits on ci)\n- a do a')
  assert.equal(shortNote(undefined, []), undefined)
})

test('A358: what came after the summary, or in a chat with none yet, reaches a wake-up: not its first words alone, nor cut off by a long summary', async () => {
  const chat = long(40)
  const t = { id: 'left-note' }
  const note = () => leftNote(t, chat, new AbortController().signal, async () => 'S'.repeat(1390), () => {}, shortOf(chat, 90_000)!.gone)
  await note()
  const say = (role: 'user' | 'ai', text: string) => chat.push({ role, text, at: 5000 + chat.length })
  say('user', `New rule: ${'as said. '.repeat(30)}freeze web until Monday`), say('ai', 'Understood.')
  for (let i = 0; i < 3; i++) say('user', `[Laki] wake ${i}`), say('ai', `Fine ${i}.`)
  assert.match((await note())!, /^Earlier in this chat .*summed up:\nS+\n\nAfter that [\s\S]*freeze web until Monday/)
  chat.splice(0, 80)
  assert.match((await leftNote({ id: 'left-none' }, chat, new AbortController().signal, async () => assert.fail('too few to sum up'), () => {}, shortOf(chat, 90_000)!.gone))!, /freeze web until Monday/)
})

async function world(rig: Rig, backend: string, resume = {}) {
  await rig.rpc('settingsSet', { bots: true })
  const b = await rig.rpc('botAdd', { name: 'Keeper' })
  await rig.rpc('botSet', { id: b.id, backend })
  await rig.stop()
  mkdirSync(join(rig.data, 'bots', b.id), { recursive: true })
  const chat = long(100)
  const key = Object.keys(resume)[0]
  writeFileSync(join(rig.data, 'bots', b.id, 'chat.json'), JSON.stringify({ chat, resume, at: Date.now(), ...(key && { seen: { [key]: chat.at(-1)!.at } }) }))
  await rig.start()
  const state = () => rig.rpc('aiState', { chat: `bot:${b.id}` })
  const idle = () => until(async () => !(await state()).busy, 'its turn over')
  const wake = async (note: string) => {
    await rig.rpc('botCheckIn', { id: b.id, op: 'add', at: 'in 30m', note })
    const w = (await rig.rpc('state')).bots[0].wakes.at(-1)
    await rig.rpc('botCheckIn', { id: b.id, op: 'now', wake: w.id })
    return until(async () => (m => m?.spent && m)((await state()).chat.findLast((m: AiMsg) => m.laki && m.text.includes(note))), 'told, with what it took')
  }
  return { b, wake, idle, chat: async () => (await state()).chat as AiMsg[] }
}

test('A358: OpenRouter: a wake-up sends a summary and the last few, yours the whole chat; its tokens and price on it, no price made up; the switch off: the whole chat', async t => {
  const usage = { prompt_tokens: 17_000, completion_tokens: 1000 }
  let cost: number | undefined = 0.06
  let down = false
  const or = await openrouter(t, [], body => (down ? { error: { message: 'bad request' } } : JSON.stringify(body.messages[0]).includes('You condense') ? { ...reply({ content: 'Decisions\n- ship on Friday' }), usage: { prompt_tokens: 5, completion_tokens: 5, cost: 0.001 } } : { ...reply({ content: 'Noted.' }), usage: { ...usage, ...(cost !== undefined && { cost }) } }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: ['fake', 'key'].join('-') })
  const w = await world(rig, 'openrouter')
  const asks = () => or.hits.filter(h => !JSON.stringify(h.body.messages[0]).includes('You condense'))
  const m = await w.wake('Look at the build')
  assert.deepEqual(m.spent, { tokens: 18_000, usd: 0.06 })
  const said = JSON.stringify(asks()[0].body.messages.slice(1))
  assert.match(said, /ship on Friday/)
  assert.match(said, /question 97 .*answer 99 /)
  assert.doesNotMatch(said, /question 9[0-6] |question 5 /)
  await w.idle()
  await rig.rpc('botAsk', { id: w.b.id, text: 'and now?' })
  const mine = JSON.stringify(asks()[1].body.messages.slice(1))
  assert.match(mine, /question 50 .*Look at the build.*Noted\..*and now\?/, 'yours: the whole chat, and what the wake-up said')
  assert.ok(mine.length > said.length * 5, `${mine.length} to ${said.length} characters`)
  assert.equal(or.hits.length - asks().length, 1, 'summed up once')
  assert.equal((await w.chat()).findLast(x => x.role === 'user' && !x.laki)!.spent, undefined)
  // one that failed and is asked again soon leaves the wake-up before it as it was
  await w.wake('Before it').then(async m => {
    down = true
    const n = or.hits.length
    await rig.rpc('botCheckIn', { id: w.b.id, op: 'add', at: 'in 30m', note: 'Never answered' })
    await rig.rpc('botCheckIn', { id: w.b.id, op: 'now', wake: (await rig.rpc('state')).bots[0].wakes.at(-1).id })
    await until(() => or.hits.length > n, 'asked')
    await w.idle()
    down = false
    assert.deepEqual((await w.chat()).findLast(x => x.role === 'user')!.spent, m.spent)
  })
  // no price from the provider: its tokens alone
  cost = undefined
  const free = (await w.wake('Look again')).spent!
  assert.deepEqual([free.tokens, 'plan' in free], [18_000, false])
  await w.idle()
  await rig.rpc('botSet', { id: w.b.id, wakeWhole: true })
  await w.wake('Once more')
  assert.match(JSON.stringify(asks().at(-1)!.body.messages.slice(1)), /question 50 /, 'the whole chat')
})

test('A358: claude: a wake-up resumes nothing, its prompt a summary and the last few; your next message resumes the main session and hears of it', async t => {
  const rig = await fresh(t)
  const w = await world(rig, 'claude', { 'claude:': 'main-session' })
  const runs = () => rig.fakeLog().filter(l => l.bin === 'claude' && l.args[0] === '-p').map(l => l.args as string[])
  const m = await w.wake('Look at the build')
  assert.equal(m.spent!.plan, true)
  assert.ok(m.spent!.tokens > 0)
  const own = runs().find(a => a.at(-1)!.includes('Look at the build') && a.at(-1)!.includes('A turn of your own'))!
  assert.ok(own, 'its turn')
  assert.ok(!own.includes('--resume'))
  assert.match(own.at(-1)!, /The last messages of your chat[\s\S]*question 97 [\s\S]*answer 99 /)
  assert.doesNotMatch(own.at(-1)!, /The user: question 9[0-6] /)
  assert.ok(runs().some(a => a.join(' ').includes('You condense')), 'summed up by claude')
  await w.idle()
  await rig.rpc('botAsk', { id: w.b.id, text: 'and now?' })
  const yours = runs().at(-1)!
  assert.equal(yours[yours.indexOf('--resume') + 1], 'main-session')
  assert.match(yours.at(-1)!, /Said in this chat since your last turn in it[\s\S]*Look at the build[\s\S]*and now\?/)
  assert.doesNotMatch(yours.at(-1)!, /question 50 /, 'not what it knows') // the last few are in it: the fake answers with its prompt
})
