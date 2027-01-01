// U169: a bot's steps as the daemon keeps them (daemon/botSteps.ts): each backend's, the work they gave and how it ended,
// a Stop, a restart, two chats at once. What may be in one: bot-steps.test.ts
import assert from 'node:assert/strict'
import { readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import type { BotStep } from '../src/shared/botSteps.ts'
import type { AiMsg } from '../src/shared/types.ts'
import { farFetch, fresh, openrouter, reply, tokenOf, until } from './helpers.ts'

const usage = { prompt_tokens: 10, completion_tokens: 2, cost: 0 }
const tool = (...calls: [string, object][]) => reply({ content: '', tool_calls: calls.map(([name, args], i) => ({ id: `c${i}${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } })) }, usage)
async function world(t: Parameters<typeof fresh>[0], o: { answer?: (body: { messages: { role: string; content: unknown }[] }) => object } = {}) {
  const next: object[] = []
  const or = await openrouter(t as never, [], b => o.answer?.(b) ?? next.shift() ?? reply({ content: 'Seen.' }, usage))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const b = await rig.rpc('botAdd', { name: 'Helper', projects: [p.id] })
  const lines = async (chat = `bot:${b.id}`): Promise<AiMsg[]> => (await rig.rpc('aiState', { chat })).chat.filter((m: AiMsg) => m.role === 'tool')
  const steps = async (chat?: string): Promise<BotStep[]> => (await lines(chat)).map(m => m.step!)
  return { rig, p, b, next, lines, steps }
}

test('U169: a turn\'s calls, in order: done, failed, one not in the list; two workspaces each under its own step, their ends written once; a second message is a step of its own', async t => {
  const { rig, p, b, next, steps, lines } = await world(t)
  const words = 'fake-secret /etc/passwd https://evil.example rm -rf build'
  next.push(tool(['laki_new_workspace', { project: p.id, prompt: `one ${words}`, preset: 'claude', name: 'one' }], ['laki_new_workspace', { project: p.id, prompt: 'two', preset: 'claude', name: 'two' }]), tool(['laki_diff', { ws: words }], ['laki_help', { q: words }]))
  await rig.rpc('botAsk', { id: b.id, text: 'go' })
  const v = await rig.rpc('state')
  const ws = (n: string) => v.workspaces.find((w: { id: string }) => w.id === n) // its id is the name it was given
  const tabOf = (n: string) => v.tabs.find((x: { workspace: string }) => x.workspace === ws(n).id).id
  let s = await steps()
  assert.deepEqual(s.map(x => [x.key, x.how]), [['start', 'ok'], ['start', 'ok'], ['diff', 'failed'], ['other', 'ok']])
  assert.deepEqual(s.slice(0, 2).map(x => x.to?.map(d => [d.kind, d.ws, d.tab])), [[['tab', ws('one').id, tabOf('one')]], [['tab', ws('two').id, tabOf('two')]]])
  assert.equal(s[2].why, 'notFound')
  assert.ok(s.every(x => x.end! > 0) && !/fake-secret|passwd|evil|rm -rf/.test(JSON.stringify(s)))
  s = (await until(async () => (x => (x[0].to![0].out && x[1].to![0].out ? x : undefined))(await steps()), 'both ends', 20_000))!
  assert.deepEqual(s.slice(0, 2).map(x => x.to![0].out!.how), ['done', 'done'])
  // a second message to the first one's agent: a step and an end of its own, the first one's kept
  const was = s[0].to![0].out!.at
  // both ends read by then: a look between its two wake-ups finds it free, and the next one is under way as the ask comes
  await until(async () => (c => !c.busy && ['one', 'two'].every(n => c.chat.some((m: AiMsg) => m.role === 'user' && m.text.startsWith('[Laki]') && m.text.includes(`- "${n}" (`))))(await rig.rpc('aiState', { chat: `bot:${b.id}` })), 'its wake-ups over', 20_000)
  next.push(tool(['laki_send', { target: tabOf('one'), text: `more ${words}` }]))
  await rig.rpc('botAsk', { id: b.id, text: 'more' })
  const last = (await until(async () => (x => (x?.to?.[0].out ? x : undefined))((await steps()).findLast(x => x.key === 'message')), 'its own end', 20_000))!
  assert.deepEqual([last.to!.length, last.to![0].tab, last.to![0].out!.how], [1, tabOf('one'), 'done'])
  assert.equal((await steps())[0].to![0].out!.at, was)
  // a workspace that isn't this bot's, named in a result: not linked; what the window reads again is the same
  assert.ok((await lines()).every(m => !m.step!.to || m.step!.to.every(d => [ws('one').id, ws('two').id].includes(d.ws!))))
  // kept over a restart
  const kept = await steps()
  await rig.stop()
  await rig.start()
  assert.deepEqual(await steps(), kept)
})

test('U169: a Stop marks the call under way stopped; a daemon that went mid-call, not known; an older chat loads as it was', async t => {
  const { rig, b, next, steps } = await world(t)
  next.push(tool(['laki_state', {}]), tool(['laki_wait', { target: 'nobody', minutes: 5 }]), { slow: true })
  const asked = rig.rpc('botAsk', { id: b.id, text: 'wait' }).then(() => {}, () => {})
  await until(async () => (await steps()).length === 2 && (await steps())[1].how, 'both over', 20_000)
  await rig.rpc('botStop', { id: b.id })
  await asked
  // cut: its file as a daemon that died mid-call left it, and an older one's line
  await rig.stop()
  const f = join(rig.data, 'bots', b.id, 'chat.json')
  const j = JSON.parse(readFileSync(f, 'utf8'))
  const i = j.chat.findIndex((m: AiMsg) => m.role === 'tool')
  delete j.chat[i].step.how, delete j.chat[i].step.end
  delete j.chat[i + 1].step
  writeFileSync(f, JSON.stringify(j))
  await rig.start()
  const s = await steps()
  assert.deepEqual([s[0].how, s[0].why, s[1]], ['unknown', 'restart', undefined])
})

test('U169: two chats of one bot at once: each has its own steps; another bot it messaged under its step, with that one\'s end', async t => {
  const { rig, b, steps } = await world(t, {
    answer: body => {
      const said = body.messages.findLast(m => m.role === 'user')!
      const text = JSON.stringify(said.content)
      const after = body.messages.slice(body.messages.indexOf(said)).some(m => m.role === 'tool')
      if (after) return reply({ content: 'Seen.' }, usage)
      return text.includes('MAIN') ? tool(['laki_bot_message', { to: 'Tester', text: 'try it' }]) : text.includes('SIDE') ? tool(['laki_state', {}]) : reply({ content: 'Tried.' }, usage)
    },
  })
  const other = await rig.rpc('botAdd', { name: 'Tester' })
  await rig.rpc('botSet', { id: b.id, router: true }) // its chats a turn at once
  const th = await rig.rpc('botThread', { id: b.id, op: 'new', title: 'Side' })
  await Promise.all([rig.rpc('botAsk', { id: b.id, text: 'MAIN', target: 'here' }), rig.rpc('botAsk', { id: b.id, thread: th.id, text: 'SIDE' })])
  assert.deepEqual((await steps(`bot:${b.id}:${th.id}`)).map(x => x.key), ['look'])
  const s = (await until(async () => (x => (x[0]?.to?.[0].out ? x : undefined))(await steps()), 'its end', 20_000))!
  assert.deepEqual(s.map(x => x.key), ['bot'])
  assert.deepEqual([s[0].to![0].kind, s[0].to![0].bot, s[0].to![0].out!.how], ['bot', other.id, 'done'])
})

test('U169: claude, codex and an ACP agent: a start and its end are one step', async t => {
  const rig = await fresh(t)
  await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true, ai: { on: true, backend: 'claude' } })
  for (const backend of ['claude', 'codex', 'grok']) {
    const b = await rig.rpc('botAdd', { name: `On ${backend}` })
    await rig.rpc('botSet', { id: b.id, backend })
    await rig.rpc('botAsk', { id: b.id, text: 'call laki: how many?' })
    const s = (await rig.rpc('aiState', { chat: `bot:${b.id}` })).chat.filter((m: AiMsg) => m.role === 'tool').map((m: AiMsg) => m.step)
    assert.deepEqual(s.map((x: BotStep) => [x.key, ['ok', 'unknown'].includes(x.how!)]), [['look', true]], backend)
  }
})

test('U169: two messages to one bot: each step has its own message\'s end, over a restart too; a waited one is from when it was sent', async t => {
  const { rig, b, steps, lines } = await world(t, {
    answer: body => {
      const said = body.messages.findLast(m => m.role === 'user')!
      const text = JSON.stringify(said.content)
      const after = body.messages.slice(body.messages.indexOf(said)).some(m => m.role === 'tool')
      if (text.includes('spend')) return reply({ content: 'Spent.' }, { ...usage, cost: 0.02 })
      if (!after && text.includes('WAIT')) return tool(['laki_bot_message', { to: 'Tester', text: 'try it', wait: true }])
      if (!after && text.includes('TWO')) return tool(['laki_bot_message', { to: 'Tester', text: 'one' }], ['laki_bot_message', { to: 'Tester', text: 'two' }])
      return reply({ content: 'Seen.' }, usage)
    },
  })
  const other = await rig.rpc('botAdd', { name: 'Tester' })
  await rig.rpc('botAsk', { id: b.id, text: 'WAIT' })
  const [line] = await lines()
  assert.deepEqual([line.step!.to![0].at, line.step!.to![0].out!.how], [line.at, 'done'], 'its own steps are after that')

  await rig.rpc('botSet', { id: other.id, cap: 0.01 })
  await rig.rpc('botAsk', { id: other.id, text: 'spend' })
  await rig.rpc('botAsk', { id: b.id, text: 'TWO' })
  const held = async (): Promise<{ id: string; text: string }[]> => (await rig.rpc('state')).bots.find((x: { id: string }) => x.id === other.id).tasksHeld ?? []
  assert.deepEqual((await held()).map(k => k.text), ['one', 'two'])
  const outs = async () => (await steps()).filter(s => s.key === 'bot').slice(1).map(s => s.to![0].out?.how)
  await rig.rpc('botHeldDrop', { id: other.id, ask: (await held())[1].id })
  await until(async () => (await outs())[1], 'the second\'s end')
  assert.deepEqual(await outs(), [undefined, 'failed'], 'the first still waits')
  await rig.stop()
  await rig.start()
  await rig.rpc('botSet', { id: other.id, cap: null })
  await until(async () => (await outs())[0], 'the first\'s end')
  assert.deepEqual(await outs(), ['done', 'failed'])
})

test('F284: a step says what it did to your window; a phone gets neither that nor any argument; the setting off: nobody', async t => {
  const { rig, b, next, lines } = await world(t)
  next.push(tool(['Bash', { command: 'rm -rf old-words', description: 'Tidy the build' }]))
  await rig.rpc('botAsk', { id: b.id, text: 'go' })
  const [mine] = await lines()
  assert.deepEqual([mine.step!.say, mine.text], ['Tidy the build', 'Bash {"command":"rm -rf old-words","description":"Tidy the build"}'])
  symlinkSync(join(import.meta.dirname, 'cloudflared'), join(rig.home, 'bin/cloudflared'))
  await rig.rpc('settingsSet', { remoteMail: 'me@x.dev' })
  const on = await rig.rpc('remoteStart', { hours: 1 })
  const at = `http://127.0.0.1:${rig.info().port}`
  const origin = `https://fake-${rig.info().port}.trycloudflare.com`
  const { token } = await fetch(`${at}/pin`, { method: 'POST', headers: { origin }, body: JSON.stringify({ token: tokenOf(on.link) }) }).then(r => r.json())
  const far = await farFetch(`${at}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${token}`, origin }, body: JSON.stringify({ method: 'aiState', params: { chat: `bot:${b.id}` } }) }).then(r => r.text())
  const line = JSON.parse(far).result.chat.find((m: AiMsg) => m.role === 'tool')
  assert.deepEqual([line.text, line.step.key, line.step.say], ['Bash', 'run', undefined])
  assert.doesNotMatch(far, /Tidy the build|old-words/)
  const ai = (await rig.rpc('state')).settings.ai
  await rig.rpc('settingsSet', { ai: { ...ai, stepSay: false } })
  next.push(tool(['Bash', { command: 'ls', description: 'Look again' }]))
  await rig.rpc('botAsk', { id: b.id, text: 'again' })
  assert.equal((await lines()).at(-1)!.step!.say, undefined)
})
