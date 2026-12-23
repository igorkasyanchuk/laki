// F16: Lanes: an Entry point bot's task gets a thread of its own (bots.ts laneFor, botLaneEnd, wokenChat)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fresh, openrouter, reply, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] }, { prompt_tokens: 100, completion_tokens: 10, cost: 0.02 })

test("F16: a router's main-chat turn that starts two workspaces makes one lane of both; a second task, a second lane; each one's events wake only it; its Done: is one Laki line in the main chat", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Desk' })
  await rig.rpc('botSet', { id: bot.id, router: true })
  const chat = async (th?: string) => (await rig.rpc('aiState', { chat: `bot:${bot.id}${th ? `:${th}` : ''}` })).chat
  const threads = async () => (await rig.rpc('state')).bots.find((b: any) => b.id === bot.id).threads ?? []
  const fromOf = async (name: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === name)?.fromBot

  // one task over two workspaces: one lane
  or.answers.push(call('laki_new_workspace', { project: p.id, prompt: 'fix the cart', preset: 'claude', name: 'cart' }), call('laki_new_workspace', { project: p.id, prompt: 'fix the cart api', preset: 'claude', name: 'cart-api' }), reply({ content: 'On it.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'fix the cart' })
  let ls = await threads()
  assert.equal(ls.length, 1)
  const [one] = ls
  assert.equal(one.lane, true)
  assert.equal(one.title, 'repo · cart')
  assert.equal(one.from, (await chat()).find((m: any) => m.role === 'user').at, 'from the message it answers')
  assert.equal(one.quote, 'fix the cart')
  assert.equal((await fromOf('cart')).thread, one.id)
  assert.equal((await fromOf('cart-api')).thread, one.id)
  assert.deepEqual((await chat(one.id)).map((m: any) => [m.laki, m.text]), [[true, '[Laki] Started for this task: cart'], [true, '[Laki] Started for this task: cart-api']])

  // a second task: a second lane (target here: no Dispatch now there are threads)
  or.answers.push(call('laki_new_workspace', { project: p.id, prompt: 'fix the docs', preset: 'claude', name: 'docs' }), reply({ content: 'Started docs.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'fix the docs', target: 'here' })
  ls = await threads()
  assert.equal(ls.length, 2)
  const two = ls[1]
  assert.equal((await fromOf('docs')).thread, two.id)
  const mainLen = (await chat()).length

  // the docs' turn end wakes its lane only; its Done: is a Laki line in the main chat, no turn there
  or.answers.push(reply({ content: 'Done: docs fixed in README.md' }))
  const docs = (await rig.rpc('state')).workspaces.find((w: any) => w.id === 'docs')
  const tab = await until(() => rig.tab(docs.id), 'its agent')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { last_assistant_message: 'Fixed the docs.' } })
  await until(async () => (await chat(two.id)).some((m: any) => m.role === 'ai' && /^Done:/.test(m.text)), 'its lane woken')
  assert.ok(!(await chat(one.id)).some((m: any) => /docs/.test(m.text)), 'the other lane not woken')
  await until(async () => (await chat()).some((m: any) => m.lane === two.id), 'a line in the main chat')
  const main = await chat()
  assert.deepEqual(main.filter((m: any) => m.lane === two.id).map((m: any) => [m.role, m.laki, m.text]), [['ai', true, '[Laki] repo · docs: Done: docs fixed in README.md']])
  assert.ok(main.slice(mainLen).every((m: any) => m.laki && m.lane), 'no turn in the main chat: none of its workspaces woke it')
})

test('F16: a helper under a lead takes no Entry point; open lanes held to Workspaces at once, the rest in the main chat as before', async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true })
  const lead = await rig.rpc('botAdd', { name: 'Lead' })
  const helper = await rig.rpc('botAdd', { name: 'Helper' })
  await rig.rpc('botSet', { id: helper.id, under: lead.id })
  await assert.rejects(rig.rpc('botSet', { id: helper.id, router: true }), /helps another bot/)
  await rig.rpc('botSet', { id: lead.id, router: true, wip: 2 })
  await assert.rejects(rig.rpc('botSet', { id: lead.id, under: helper.id }), /helps another bot itself|an Entry point/)
  const task = async (name: string) => {
    or.answers.push(call('laki_new_workspace', { project: p.id, prompt: name, preset: 'claude', name }), reply({ content: `Started ${name}.` }))
    await rig.rpc('botAsk', { id: lead.id, text: `task ${name}`, target: 'here' })
    const ws = (await rig.rpc('state')).workspaces.find((w: any) => w.id === name)
    await rig.rpc('wsArchive', { id: name, force: true }) // Workspaces at once counts live ones: room for the next
    return ws.fromBot.thread
  }
  assert.equal(await task('a'), 't1')
  assert.equal(await task('b'), 't2')
  assert.equal(await task('c'), undefined, '2 lanes open (Workspaces at once): the main chat, as before lanes')
  const ls = (await rig.rpc('state')).bots.find((b: any) => b.id === lead.id).threads
  assert.equal(ls.filter((x: any) => x.lane && !x.archived).length, 2)
})

test("F16: a router's two lanes take a turn at once; lane A's key with lane B's chat is refused; Stop in the main chat stops both", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Desk' })
  await rig.rpc('botSet', { id: bot.id, router: true })
  for (const name of ['a', 'b']) {
    or.answers.push(call('laki_new_workspace', { project: p.id, prompt: name, preset: 'shell', name }), reply({ content: `Started ${name}.` }))
    await rig.rpc('botAsk', { id: bot.id, text: `task ${name}`, target: 'here' })
  }
  const [la, lb] = (await rig.rpc('state')).bots.find((b: any) => b.id === bot.id).threads.map((x: any) => x.id)
  const chatA = `bot:${bot.id}:${la}`, chatB = `bot:${bot.id}:${lb}`
  const busy = async (chat: string) => (await rig.rpc('aiState', { chat })).busy

  // on its claude: each lane's turn its own laki mcp, its own key
  await rig.rpc('botSet', { id: bot.id, backend: 'claude' })
  const ta = rig.rpc('botAsk', { id: bot.id, thread: la, text: 'slow a' }).catch((e: Error) => e.message)
  const tb = rig.rpc('botAsk', { id: bot.id, thread: lb, text: 'slow b' }).catch((e: Error) => e.message)
  await until(async () => (await busy(chatA)) && (await busy(chatB)), 'both lanes at work at once')
  const keyOf = (chat: string) => rig.fakeLog().filter((l: any) => l.bin === 'claude' && l.mcp?.cfg).map((l: any) => Object.values(l.mcp.cfg.mcpServers).map((s: any) => s.env ?? {}).find((e: any) => e.LAKI_AI_CHAT === chat)).find(Boolean)?.LAKI_AI_KEY
  const keyA = await until(() => keyOf(chatA), "lane A's key")
  assert.ok(keyA && keyA !== keyOf(chatB))
  await assert.rejects(rig.rpc('botRemember', { bot: bot.id, botChat: chatB, botKey: keyA, text: 'not mine' }), /only in a bot's chat/)
  await assert.rejects(rig.rpc('botRemember', { bot: bot.id, botKey: keyA, text: 'no chat' }), /only in a bot's chat/)
  assert.deepEqual(await rig.rpc('botRemember', { bot: bot.id, botChat: chatA, botKey: keyA, text: 'small PRs' }), { remembered: 'small PRs' })

  // Stop in the main chat: both
  assert.deepEqual(await rig.rpc('aiStop', { chat: `bot:${bot.id}` }), { stopped: true })
  assert.match(String(await ta), /stopped/)
  assert.match(String(await tb), /stopped/)
  assert.equal((await busy(chatA)) || (await busy(chatB)), false)
  // its key gone with its turn
  await assert.rejects(rig.rpc('botRemember', { bot: bot.id, botChat: chatA, botKey: keyA, text: 'late' }), /only in a bot's chat/)

  // not an Entry point: one turn at once, as before
  await rig.rpc('botSet', { id: bot.id, router: false })
  const tc = rig.rpc('botAsk', { id: bot.id, thread: la, text: 'slow c' }).catch((e: Error) => e.message)
  await until(() => busy(chatA), 'lane A at work')
  await assert.rejects(rig.rpc('botAsk', { id: bot.id, thread: lb, text: 'b' }), /is at work in its thread/)
  await rig.rpc('aiStop', { chat: chatA })
  await tc
})

test('A97: a check-in set in a thread wakes that thread; one of a thread closed since, the main chat, which says where it was asked', async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const chat = async (th?: string) => (await rig.rpc('aiState', { chat: `bot:${bot.id}${th ? `:${th}` : ''}` })).chat
  const wakes = async () => (await rig.rpc('state')).bots[0].wakes ?? []
  const th = await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Cart' })
  const set = async (note: string) => {
    or.answers.push(call('laki_bot_wake', { in: '2h', note }), reply({ content: 'Set.' }))
    await rig.rpc('botAsk', { id: bot.id, thread: th.id, text: `look later: ${note}` })
    return (await wakes()).find((w: any) => w.note === note)
  }
  const one = await set('the cart')
  assert.equal(one.thread, th.id)
  or.answers.push(reply({ content: 'Looked.' }))
  await rig.rpc('scheduleTick', { now: one.at + 1000 })
  await until(async () => (await chat(th.id)).some((m: any) => m.laki && /Your check-in: the cart/.test(m.text)), 'its thread woken')
  assert.deepEqual(await chat(), [], 'not the main chat')
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}:${th.id}` })).busy, 'its turn over')
  const two = await set('the docs')
  await rig.rpc('botThread', { id: bot.id, op: 'close', thread: th.id })
  or.answers.push(reply({ content: 'Looked.' }))
  await rig.rpc('scheduleTick', { now: two.at + 1000 })
  await until(async () => (await chat()).some((m: any) => m.laki && /\(asked in the thread “Cart”, closed since\) Your check-in: the docs/.test(m.text)), 'the main chat')
})
