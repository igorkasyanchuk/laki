// A138: what a chat drops past its newest 600 lines stays readable: a bot's under its Previous chats, the AI page's among
// its earlier ones; whole and in order, whatever ends the chat
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { chatCut, cutAt } from '../src/daemon/chatKeep.ts'
import { chatNext, type ChatEv, type ChatHere } from '../src/shared/aiPartial.ts'
import { type AiMsg, CHAT_KEEP_DAYS } from '../src/shared/types.ts'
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
  const card = { ...line(1), text: 'May I merge it?', ask: { id: 'c1', options: ['Yes', 'No'], inbox: true, until: Date.now() + 864e5, act: { kind: 'merge', id: 'ws-gone', label: 'PR #1' } } } as AiMsg // as a real one: the view reads its act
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
  // only the newest 30 stay, by when each closed: neither what an open thread dropped long ago, nor a long chat just closed
  const thread = (await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'long' })).id
  await rig.rpc('botAsk', { id: bot.id, thread, text: 'hello there' })
  await rig.stop()
  const open = '2020-01-01T00-00-00-000Z.json'
  const long = '2020-01-02T00-00-00-000Z.json'
  const put = (name: string, days: number) => (writeFileSync(join(d, 'chats', name), JSON.stringify({ chat: lines(4), at: 1 })), utimesSync(join(d, 'chats', name), Date.now() / 1000 - days * 86400, Date.now() / 1000 - days * 86400))
  put(open, 90), put(long, 80)
  for (let i = 10; i < 45; i++) put(`2026-01-${i}T00-00-00-000Z.json`, 60 - i)
  const add = (f: string, name: string) => writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), earlier: { n: 4, name } }))
  add(join(d, 'threads', `${thread}.json`), open), add(join(d, 'chat.json'), long)
  await rig.start()
  await rig.rpc('botAsk', { id: bot.id, text: 'one more' })
  await rig.rpc('botSlash', { id: bot.id, text: '/fresh' })
  await until(async () => (await now()).chat.length < 3, 'fresh again')
  const left = readdirSync(join(d, 'chats'))
  assert.deepEqual([left.length, left.includes(open), left.includes(long)], [31, true, true])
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

// Claude Code deletes a chat's transcript after its cleanupPeriodDays (30 by default); Laki's Reader, resume and search
// read them. Its tabs' --settings file carries settings.chatKeepDays (CHAT_KEEP_DAYS unset); ~/.claude/settings.json
// is never written. An archived workspace keeps its own copy (storage.ts keepChats, test/agents.test.ts)
test("a Claude tab's --settings keeps its transcripts settings.chatKeepDays (a year unset); a change rewrites it; ~/.claude untouched", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'work' })
  const started = await until(() => existsSync(rig.env.FAKE_LOG) && rig.fakeLog().find((l: any) => l.bin === 'claude'), 'claude started')
  const file = started.args[started.args.indexOf('--settings') + 1]
  const days = () => JSON.parse(readFileSync(file, 'utf8')).cleanupPeriodDays
  assert.equal(CHAT_KEEP_DAYS, 365)
  assert.equal(days(), 365)
  await rig.rpc('settingsSet', { chatKeepDays: 90 })
  assert.equal(days(), 90)
  await rig.rpc('settingsSet', { chatKeepDays: 0 }) // nonsense: the default (claude wants at least 1)
  assert.equal(days(), 365)
  assert.ok(!existsSync(join(rig.home, '.claude', 'settings.json')), 'never the user’s own settings')
})
