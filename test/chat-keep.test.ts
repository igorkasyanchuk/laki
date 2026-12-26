// A138: what a chat drops past its newest 600 lines stays readable: a bot's under its Previous chats, the AI page's among
// its earlier ones; whole and in order, whatever ends the chat
import assert from 'node:assert/strict'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { chatCut, cutAt } from '../src/daemon/chatKeep.ts'
import { chatNext, type ChatEv, type ChatHere } from '../src/shared/aiPartial.ts'
import type { AiMsg } from '../src/shared/types.ts'
import { connect, fresh, openrouter, reply, until } from './helpers.ts'

const line = (i: number): AiMsg => ({ role: i % 2 ? 'ai' : 'user', text: `line ${i} word${i}`, at: 1_700_000_000_000 + i }) as AiMsg
const lines = (n: number, from = 0) => Array.from({ length: n }, (_, i) => line(from + i))
const texts = (l: AiMsg[]) => l.map(m => m.text)

test('cutAt: at a turn’s start, 100 lines or more at a time; one long turn is cut inside; under the cap none', () => {
  assert.deepEqual([cutAt(lines(600), 600), cutAt(lines(601), 600), cutAt(lines(700), 600), cutAt(lines(753), 600)], [0, 100, 100, 154])
  assert.equal(cutAt(lines(602, 1), 600), 101, 'yours at the odd ones')
  assert.equal(cutAt([line(0), ...lines(700).map(m => ({ ...m, role: 'tool' }) as AiMsg)], 600), 101, 'no turn starts there')
})

test('chatCut: a spec’s or extension’s keeps the plain cut, an open Inbox card with it', () => {
  const card = { ...line(1), ask: { id: 'x', options: ['Yes'], inbox: true } } as AiMsg
  assert.deepEqual(chatCut([card, ...lines(700)], 600, undefined), { chat: [card, ...lines(600, 100)] })
})

test('a bot’s chat past 600 lines: what went is in one file, exactly and in order, found by its Search; an open card stays; a fresh chat closes it with the rest; the windows have the right list', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Archivist' })
  await rig.stop()
  const card = { ...line(1), text: 'May I merge it?', ask: { id: 'c1', options: ['Yes', 'No'], inbox: true } } as AiMsg
  const all = [...lines(1), card, ...lines(698, 2)]
  const d = join(rig.data, 'bots', bot.id)
  writeFileSync(join(d, 'chat.json'), JSON.stringify({ chat: all, resume: {}, at: Date.now() }))
  await rig.start()
  const app = await connect(rig)
  t.after(() => app.close())
  const chat = `bot:${bot.id}`
  const s0 = await rig.rpc('aiState', { chat })
  let here: ChatHere | undefined = { chat: s0.chat, seq: s0.chatSeq }
  await rig.rpc('botAsk', { id: bot.id, text: 'hello' })
  const now = async () => (await rig.rpc('aiState', { chat })) as { chat: AiMsg[]; earlier?: number }
  const s = await now()
  const kept = () => readdirSync(join(d, 'chats'))
  assert.equal(kept().length, 1)
  const file = (n = kept()[0]) => (JSON.parse(readFileSync(join(d, 'chats', n), 'utf8')).chat as AiMsg[])
  assert.equal(s.chat[0].text, card.text, 'the open card stays')
  assert.deepEqual([...texts(file()), ...texts(s.chat.slice(1))], [...texts(all.filter(m => m !== card)), 'hello', 'Noted.'], 'nothing lost, in order')
  assert.ok(file().length >= 100 && s.earlier === file().length)
  assert.deepEqual(texts((await rig.rpc('aiEarlier', { chat })).chat), texts(file()))
  for (const e of app.events as { ev?: string; of?: string }[]) if (e.ev === 'ai' && e.of === chat && ('chat' in e || 'delta' in e)) here = chatNext(here, e as ChatEv) ?? here
  assert.deepEqual(texts(here!.chat), texts(s.chat), 'the windows, by its events')
  assert.match(JSON.stringify(await rig.rpc('botSearch', { id: bot.id, q: 'word44 ' }).catch(() => rig.rpc('botSearch', { id: bot.id, q: 'word44' }))), /word44/)
  // over a restart it goes on in the same file
  await rig.stop()
  const c = JSON.parse(readFileSync(join(d, 'chat.json'), 'utf8'))
  c.chat.push(...lines(200, 1000))
  writeFileSync(join(d, 'chat.json'), JSON.stringify(c))
  await rig.start()
  await rig.rpc('botAsk', { id: bot.id, text: 'again' })
  assert.equal(kept().length, 1, 'one file a chat')
  const before = [...texts(file()), ...texts((await now()).chat)]
  assert.equal(new Set(before).size, before.length - 1, 'none twice (but Noted.)')
  // a fresh chat closes it (its card answered)
  await rig.stop()
  const e = JSON.parse(readFileSync(join(d, 'chat.json'), 'utf8'))
  writeFileSync(join(d, 'chat.json'), JSON.stringify({ ...e, chat: e.chat.filter((m: AiMsg) => !m.ask) }))
  await rig.start()
  await rig.rpc('botSlash', { id: bot.id, text: '/fresh' })
  await until(async () => (await now()).chat.length < 5, 'a fresh chat')
  assert.deepEqual(texts(file()), before.filter(x => x !== card.text))
  assert.equal((await now()).earlier, undefined)
})

test('Laki AI’s page: the same, among its earlier chats; not listed while it goes on; New chat closes it, taken up again whole', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.stop()
  mkdirSync(rig.data, { recursive: true })
  writeFileSync(join(rig.data, 'ai-chat.json'), JSON.stringify({ chat: lines(700), resume: {}, at: Date.now() }))
  await rig.start()
  await rig.rpc('aiAsk', { text: 'hello' })
  const s = await rig.rpc('aiState')
  const early = (await rig.rpc('aiEarlier')).chat
  assert.deepEqual([...texts(early), ...texts(s.chat)], [...texts(lines(700)), 'hello', 'Noted.'])
  assert.equal(s.earlier, early.length)
  assert.deepEqual(await rig.rpc('aiChats'), [], 'not an earlier chat yet')
  await rig.rpc('aiNew')
  const [past] = await rig.rpc('aiChats')
  assert.deepEqual([past.n, past.title], [702, 'line 0 word0'])
  await assert.rejects(rig.rpc('aiEarlier'), /deleted/)
  await rig.rpc('aiOpen', { id: past.id })
  const again = await rig.rpc('aiState')
  assert.deepEqual([...texts((await rig.rpc('aiEarlier')).chat), ...texts(again.chat)], [...texts(lines(700)), 'hello', 'Noted.'])
})
