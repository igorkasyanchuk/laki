// W9: workflows and bots. A run a bot starts wakes it at a question and at its end (once each); laki_workflow_runs reads
// and stops a run, kept to the bot's projects; a Bot block asks a bot and takes its answer, an off bot fails it.
// W35: two of them at once in a parallel, one in a for-each
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { check, parse, toFile } from '../src/shared/workflow.ts'
import { BOT_KEY, fresh, openrouter, reply, sleep, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const said = (m: any) => (typeof m?.content === 'string' ? m.content : (m?.content ?? []).map((x: any) => x.text).join(''))

const SHIP = `# Ship
runs in: main

## start
input: task
next: q

## q
ask: Ship it?
- Yes → done
- No → done

## done
end: success
`
const ASKS = (bot: string) => `# Asks
runs in: main

## start
input: task
next: q

## q
bot: ${bot}
> Review {{task}}
out: verdict
ok: done
error: bad

## done
end: success

## bad
end: failed
`

test('W9: a run a bot started wakes it at its question and at its end, once each; laki_workflow_runs reads it and stops one, only in its projects', async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const a = await rig.rpc('projectAdd', { path: rig.repo })
  const other = join(rig.home, 'other')
  execFileSync('git', ['init', '-q', '-b', 'main', other], { env: rig.env })
  writeFileSync(join(other, 'x.txt'), 'x\n')
  execFileSync('git', ['add', '-A'], { cwd: other, env: rig.env })
  execFileSync('git', ['commit', '-qm', 'x'], { cwd: other, env: rig.env })
  const b2 = await rig.rpc('projectAdd', { path: other })
  await rig.rpc('flowSave', { id: 'ship', text: SHIP })
  const bot = await rig.rpc('botAdd', { name: 'Runner', projects: [a.id] })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const idle = () => until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  const wakes = async () => (await chat()).filter((m: any) => m.role === 'user' && /Workflow "Ship", run/.test(m.text))

  // started by the bot: by its name on the run; its question wakes it, once
  or.answers.push(call('laki_workflow_run', { workflow: 'ship', project: a.id, task: 'v1' }), reply({ content: 'Started.' }), reply({ content: 'It waits for you.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'ship v1' })
  const run = await until(async () => (await rig.rpc('state')).flows?.find((r: any) => r.task === 'v1' && r.status === 'waiting'), 'the run asks')
  assert.deepEqual(run.fromBot, { id: bot.id, name: 'Runner', wakes: run.fromBot.wakes })
  await until(async () => (await wakes()).length === 1, 'woken by its question')
  await idle()
  assert.match((await wakes())[0].text, /asks the user[\s\S]*Ship it\?/)
  await sleep(5500) // a flowTick or more: no wake again
  assert.equal((await wakes()).length, 1)

  // its end: once more
  or.answers.push(reply({ content: 'Shipped.' }))
  await rig.rpc('flowAnswer', { id: run.id, n: 0 })
  await until(async () => (await wakes()).length === 2, 'woken by its end')
  assert.match((await wakes())[1].text, /: done/)
  await idle()

  // laki_workflow_runs: reads it; stops a run of its project; another project's: refused
  await rig.rpc('flowSave', { id: 'ship', text: SHIP })
  const mine = await rig.rpc('flowStart', { workflow: 'ship', project: a.id, task: 'v2' })
  const theirs = await rig.rpc('flowStart', { workflow: 'ship', project: b2.id, task: 'v3' })
  await until(async () => (await rig.rpc('flowGet', { id: theirs.id })).status === 'waiting', 'the other asks')
  or.answers.push(call('laki_workflow_runs', { id: mine.id, act: 'stop' }), call('laki_workflow_runs', { id: theirs.id, act: 'stop' }), reply({ content: 'One stopped.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'stop them' })
  await idle()
  assert.equal((await rig.rpc('flowGet', { id: mine.id })).status, 'stopped')
  assert.equal((await rig.rpc('flowGet', { id: theirs.id })).status, 'waiting', "another project's run: untouched")
  const tools = or.hits.at(-1)!.body.messages.filter((m: any) => m.role === 'tool').slice(-2).map(said)
  assert.match(tools[0], /"status":"stopped"/)
  assert.match(tools[1], /Runner works in .* only|outside|project/i)
})

test('W9: a Bot block asks the bot as the workflow’s request and takes its answer; an off bot fails it', async t => {
  // the file: read back
  const { workflow, problems } = parse(ASKS('Helper'), 'asks')
  assert.deepEqual([problems, check(workflow)], [[], []])
  assert.deepEqual(parse(toFile(workflow), 'asks').workflow, workflow)
  assert.ok(check(parse(ASKS(''), 'x').workflow).some(p => /bot: which one/.test(p)))

  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  await rig.rpc('flowSave', { id: 'asks', text: ASKS('helper') })
  or.answers.push(reply({ content: 'Looks fine.\n{"verdict": "ok"}' }, { prompt_tokens: 100, completion_tokens: 10, cost: 0.03 }))
  const run = await rig.rpc('flowStart', { workflow: 'asks', project: p.id, task: 'the login page' })
  const done = await until(async () => (r => r.status !== 'running' && r)(await rig.rpc('flowGet', { id: run.id })), 'it ended')
  assert.equal(done.status, 'done', done.log.join('\n'))
  assert.match(done.vars['steps.q.answer'], /^Looks fine\./)
  assert.equal(done.vars['steps.q.verdict'], 'ok')
  assert.ok(done.cost >= 0.03, 'its cost is the run’s')
  const ask = or.hits.at(-1)!.body.messages.findLast((m: any) => m.role === 'user')
  assert.match(said(ask), /not the user's message: it is from the workflow "Asks"'s request/)
  assert.match(said(ask), /the login page/)

  // off: the block fails with why
  await rig.rpc('botSet', { id: bot.id, off: true })
  const again = await rig.rpc('flowStart', { workflow: 'asks', project: p.id, task: 'x' })
  const failed = await until(async () => (r => r.status !== 'running' && r)(await rig.rpc('flowGet', { id: again.id })), 'it ended')
  assert.equal(failed.status, 'failed')
  assert.ok(failed.log.some((l: string) => /Helper is off/.test(l)), failed.log.join('\n'))
})

// W10: a stopped run's Bot block: its ask still waiting behind the user's turn never goes; one being answered ends at
// once, its chat says by whom, and the user's own turns are left alone
test('W10: a stopped workflow takes its ask back: never sent while it waits, its turn stopped, never the user’s', async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  await rig.rpc('flowSave', { id: 'asks', text: ASKS('helper') })
  const chat = () => rig.rpc('aiState', { chat: `bot:${bot.id}` })
  const start = () => rig.rpc('flowStart', { workflow: 'asks', project: p.id, task: 'the login page' })

  // waiting behind your own turn: taken back, your answer comes
  or.answers.push({ ...reply({ content: 'Yours.' }), delay: 1500 })
  const yours = rig.rpc('botAsk', { id: bot.id, text: 'hello' })
  await until(() => or.hits.length === 1, 'your turn')
  const one = await start()
  await until(async () => (await rig.rpc('flowGet', { id: one.id })).log.some((l: string) => /asks Helper/.test(l)), 'the block asks')
  assert.equal((await rig.rpc('flowStop', { id: one.id })).status, 'stopped')
  assert.equal((await chat()).busy, true, 'yours goes on')
  assert.match((await yours).text, /Yours/)
  await sleep(500)
  assert.equal(or.hits.length, 1, 'its ask never went')
  assert.ok(!(await chat()).chat.some((m: any) => /Stopped by/.test(m.text)))

  // being answered: ended now, said in the chat; the bot is free for you
  or.answers.push({ slow: true })
  const two = await start()
  await until(() => or.hits.length === 2, 'its turn')
  await rig.rpc('flowStop', { id: two.id })
  await until(async () => !(await chat()).busy, 'its turn ended', 3000)
  assert.ok((await chat()).chat.some((m: any) => m.text === '[Laki] Stopped by the workflow "Asks"'), JSON.stringify((await chat()).chat))
  or.answers.push(reply({ content: 'Back.' }))
  assert.match((await rig.rpc('botAsk', { id: bot.id, text: 'still there?' })).text, /Back/)
})

test("A97: a run a bot started in a thread tells that thread of its question and its end; the caller's own word for the chat is dropped", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const a = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('flowSave', { id: 'ship', text: SHIP })
  const bot = await rig.rpc('botAdd', { name: 'Runner', projects: [a.id] })
  const th = await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Release' })
  const chat = async (thread?: string) => (await rig.rpc('aiState', { chat: `bot:${bot.id}${thread ? `:${thread}` : ''}` })).chat
  or.answers.push(call('laki_workflow_run', { workflow: 'ship', project: a.id, task: 'v1' }), reply({ content: 'Started.' }), reply({ content: 'It waits.' }), reply({ content: 'Shipped.' }))
  await rig.rpc('botAsk', { id: bot.id, thread: th.id, text: 'ship v1' })
  const run = await until(async () => (await rig.rpc('state')).flows?.find((r: any) => r.task === 'v1' && r.status === 'waiting'), 'the run asks')
  assert.equal(run.fromBot.thread, th.id)
  await until(async () => (await chat(th.id)).some((m: any) => m.laki && /asks the user[\s\S]*Ship it\?/.test(m.text)), 'its question there')
  await rig.rpc('flowAnswer', { id: run.id, n: 0 })
  await until(async () => (await chat(th.id)).some((m: any) => m.laki && /Workflow "Ship", run .*: done/.test(m.text)), 'its end there')
  assert.deepEqual(await chat(), [], 'nothing in the main chat')
  const mine = await rig.rpc('flowStart', { workflow: 'ship', project: a.id, task: 'v2', fromBot: bot.id, fromChat: `bot:${bot.id}:${th.id}` })
  assert.equal((await rig.rpc('flowGet', { id: mine.id })).fromBot, undefined)
})

const TWO = `# Two
runs in: main

## start
input: none
next: both

## both
parallel: all
  ## one
  bot: Ada
  > Look at the API
  ## two
  bot: Bea
  > Look at the page
ok: list
fail: bad

## list
each: ["x", "y"]
  ## say
  bot: Ada
  > Sum up {{item}}
ok: done
fail: bad

## done
end: success

## bad
end: failed
`
test('W35: two bots at once in a parallel, one in a for-each, their cost the run’s; Stop ends both their turns', async t => {
  const { workflow, problems } = parse(TWO, 'two')
  assert.deepEqual([problems, check(workflow)], [[], []])
  assert.deepEqual(parse(toFile(workflow), 'two').workflow, workflow)
  let hold = false
  const or = await openrouter(t, [], body => {
    const q = said(body.messages.findLast((m: any) => m.role === 'user'))
    return { ...reply({ content: `Seen: ${/Look at the (\w+)/.exec(q)?.[1] ?? 'an item'}` }, { prompt_tokens: 10, completion_tokens: 5, cost: 0.01 }), ...(hold ? { delay: 30_000 } : {}) }
  })
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bots = [await rig.rpc('botAdd', { name: 'Ada' }), await rig.rpc('botAdd', { name: 'Bea' })]
  await rig.rpc('flowSave', { id: 'two', text: TWO })
  const run = await rig.rpc('flowStart', { workflow: 'two', project: p.id })
  const done = await until(async () => (r => r.status !== 'running' && r)(await rig.rpc('flowGet', { id: run.id })), 'it ended', 20000)
  assert.equal(done.status, 'done', done.log.join('\n'))
  assert.deepEqual([done.vars['steps.one.answer'], done.vars['steps.two.answer'], done.vars['steps.list.count']], ['Seen: API', 'Seen: page', '2'])
  assert.ok(Math.abs(done.cost - 0.04) < 1e-9, String(done.cost))

  hold = true
  const n = or.hits.length
  const again = await rig.rpc('flowStart', { workflow: 'two', project: p.id })
  await until(() => or.hits.length >= n + 2, 'both at work at once')
  const busy = async () => Promise.all(bots.map(async b => !!(await rig.rpc('aiState', { chat: `bot:${b.id}` })).busy))
  assert.deepEqual(await busy(), [true, true])
  await rig.rpc('flowStop', { id: again.id })
  await until(async () => !(await busy()).some(Boolean), 'both stopped')
  assert.equal((await rig.rpc('flowGet', { id: again.id })).status, 'stopped')
})

// W61: a bot that asks you has no answer yet: what waits on it waits for your pick
test('W61: a Bot block waits while its bot asks you, past its timeout; your pick goes on once with the answer after it; ordinary words go on at once', async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_FLOW_MIN_MS: '3000' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const marker = join(rig.home, 'marker')
  await rig.rpc('flowSave', { id: 'asks', text: ASKS('helper').replace('out: verdict\nok: done', 'timeout: 1\nok: mark').replace('## done', `## mark\nrun: echo x >> ${marker}\nok: done\nfail: bad\n\n## done`) })
  const marks = () => (existsSync(marker) ? readFileSync(marker, 'utf8').split('\n').length - 1 : 0)
  const get = (id: string) => rig.rpc('flowGet', { id })
  or.answers.push(call('laki_ask', { question: 'Which one?', options: ['Keep it', 'Drop it'] }))
  const run = await rig.rpc('flowStart', { workflow: 'asks', project: p.id, task: 'the login page' })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const card = await until(async () => (await chat()).findLast((m: any) => m.ask), 'its card')
  await until(async () => (await get(run.id)).log.some((l: string) => /Helper asks you/.test(l)), 'said in the run')
  await sleep(4000) // past the block's 3 s
  const now = await get(run.id)
  assert.deepEqual([now.status, now.vars['steps.q.answer'], marks(), (await chat()).findLast((m: any) => m.ask).ask.picked], ['running', undefined, 0, undefined])
  or.answers.push(reply({ content: 'Dropped it.' }))
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 1 })
  const done = await until(async () => (r => r.status !== 'running' && r)(await get(run.id)), 'it ended')
  assert.deepEqual([done.status, done.vars['steps.q.answer'], marks()], ['done', 'Dropped it.', 1], done.log.join('\n'))
  // no question: at once, once
  or.answers.push(reply({ content: 'Fine as it is.' }))
  const two = await rig.rpc('flowStart', { workflow: 'asks', project: p.id, task: 'x' })
  const said2 = await until(async () => (r => r.status !== 'running' && r)(await get(two.id)), 'it ended')
  assert.deepEqual([said2.status, said2.vars['steps.q.answer'], marks()], ['done', 'Fine as it is.', 2])
})

test("W61: a bot deleted while a Bot block waits on its question to you: the block fails, saying so, and nothing is thrown", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  await rig.rpc('flowSave', { id: 'asks', text: ASKS('helper').replace('out: verdict\n', '') })
  or.answers.push(call('laki_ask', { question: 'Which one?', options: ['Keep it', 'Drop it'] }))
  const run = await rig.rpc('flowStart', { workflow: 'asks', project: p.id, task: 'the login page' })
  await until(async () => (await rig.rpc('flowGet', { id: run.id })).log.some((l: string) => /Helper asks you/.test(l)), 'it waits for you')
  await rig.rpc('botRm', { id: bot.id })
  const done = await until(async () => (r => r.status !== 'running' && r)(await rig.rpc('flowGet', { id: run.id })), 'it ended')
  assert.equal(done.status, 'failed')
  assert.match(done.log.join('\n'), /its question to the user is gone/)
  assert.equal((await rig.rpc('state')).trouble, undefined)
})

test("W61: a bot messaged by another that asks the user first: its sender told so, its answer once they picked", async t => {
  const or = await openrouter(t, [], (b: any) => {
    const q = said(b.messages.findLast((m: any) => m.role === 'user'))
    const tool = b.messages.at(-1).role === 'tool'
    if (/own\.\]\nget it reviewed/.test(q)) return tool ? reply({ content: 'Asked Rev.' }) : call('laki_bot_message', { to: 'Rev', text: 'review it' })
    if (/review it/.test(q)) return tool ? reply({ content: '' }) : call('laki_ask', { question: 'Strict or quick?', options: ['Strict', 'Quick'] })
    return reply({ content: /Quick/.test(q) ? 'Quick look: fine.' : 'Noted.' })
  })
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const [ada, rev] = [await rig.rpc('botAdd', { name: 'Ada' }), await rig.rpc('botAdd', { name: 'Rev' })]
  const heard = async () => (await rig.rpc('aiState', { chat: `bot:${ada.id}` })).chat.filter((m: any) => m.laki).map((m: any) => m.text).join('\n')
  await rig.rpc('botAsk', { id: ada.id, text: 'get it reviewed' })
  await until(async () => /Rev asks the user first: no answer yet[^]*Strict or quick\?/.test(await heard()), 'told it asks')
  assert.doesNotMatch(await heard(), /From Rev:/)
  const card = (await rig.rpc('aiState', { chat: `bot:${rev.id}` })).chat.findLast((m: any) => m.ask)
  await rig.rpc('aiAnswer', { chat: `bot:${rev.id}`, id: card.ask.id, n: 1 })
  await until(async () => /From Rev:[^]*Quick look: fine\./.test(await heard()), 'then its answer')
})

test("W61: a Bot block's card that Laki acts on: its answer is what the act did, said once it's over, not an empty one while it runs", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { teardown: 'sleep 2' } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'old' })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  await rig.rpc('flowSave', { id: 'asks', text: ASKS('helper').replace('out: verdict\n', '') })
  or.answers.push(call('laki_archive', { id: ws.id }), reply({ content: '' }))
  const run = await rig.rpc('flowStart', { workflow: 'asks', project: p.id, task: 'the old one' })
  const card = await until(async () => (s => !s.busy && s.chat.findLast((m: any) => m.ask?.act?.kind === 'archive'))(await rig.rpc('aiState', { chat: `bot:${bot.id}` })), 'its card, its turn over')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  const done = await until(async () => (r => r.status !== 'running' && r)(await rig.rpc('flowGet', { id: run.id })), 'it ended')
  assert.equal(done.status, 'done', done.log.join('\n'))
  assert.match(done.vars['steps.q.answer'], /^Archived the workspace “old”/)
})

// W72: what a bot says, as events: a Done: nothing speaks against once, a held one none; a task off its list; a workflow on
// one never runs commands nor asks a bot (no loop); the samples simulate
test('W72: bot.done starts a workflow once for a checked Done, not for a held one; bot.asks and bot.task.done; a run or a Bot block on one is refused', async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found') // else its branch has one, checks pending: a Done: is held for them
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true, workflows: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Helper', projects: [p.id] })
  const flow = (id: string, on: string, block = '') => rig.rpc('flowSave', { id, text: `# ${id}\nruns in: main · on: ${on}\n\n## start\nnext: ${block ? 'x' : 'e'}\n\n${block && `## x\n${block}\nok: e\n${block.startsWith('run') ? 'fail' : 'error'}: e\n\n`}## e\nend: success\n` })
  await flow('note', 'bot.done')
  await flow('cmd', 'bot.done', 'run: true')
  await flow('loop', 'bot.done', 'bot: Helper\n> again')
  await flow('ask', 'bot.asks')
  await flow('task', 'bot.task.done')
  const sent = async (name: string) => (await rig.rpc('widgetEvents')).filter((e: any) => e.event === name)
  const say = async (answers: any[], text = 'go on') => {
    or.answers.length = or.hits.length
    or.answers.push(...answers)
    await rig.rpc('botAsk', { id: bot.id, text })
    await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn over')
  }
  // nothing of its at work: its Done: is out, once
  await say([reply({ content: 'Done: both PRs are read, #64 can go.' })])
  const [e] = await until(async () => (l => l.length && l)(await sent('bot.done')), 'bot.done')
  assert.deepEqual([e.flows, e.from?.agent], [['note'], 'bot'])
  assert.equal(e.refused.length, 2)
  assert.ok(e.refused.every((x: string) => /^(cmd|loop): an agent sent the event, and it runs commands/.test(x)), e.refused.join('\n'))
  const run = await until(async () => (await rig.rpc('state')).flows?.find((r: any) => r.workflow === 'note') ?? (await rig.rpc('flowRuns', {})).find((r: any) => r.workflow === 'note'), 'its run')
  assert.equal(run.project, p.id, "the bot's one project")

  // an agent of its at work: held, no event; it is done, and so is the bot: one
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'cart', bot: bot.id, botKey: BOT_KEY })
  const tab = await until(async () => (await rig.tab(ws.id))?.resumeId && rig.tab(ws.id), 'its agent')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await say([reply({ content: 'Done: the cart is fixed.' }), reply({ content: 'Waiting for its agent.' })])
  await sleep(500)
  assert.equal((await sent('bot.done')).length, 1, 'held: none')
  or.answers.length = or.hits.length
  or.answers.push(reply({ content: 'Done: the cart total rounds right now, with a test in cart.test.js; checks pass.' }))
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { last_assistant_message: 'Fixed the cart total.' } })
  await until(async () => (await sent('bot.done')).length === 2, 'the checked one')
  const last = (await sent('bot.done'))[0]
  assert.deepEqual([last.ws, last.flows], [ws.id, ['note']])

  // one that says too little is asked for more: its second answer is the event, once
  await say([reply({ content: 'Go on, then.' })])
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  or.answers.length = or.hits.length
  or.answers.push(reply({ content: 'Done: task complete' }), reply({ content: 'Done: the cart total rounds right now, with a test in cart.test.js; checks pass.' }))
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { last_assistant_message: 'Fixed the cart total again.' } })
  await until(async () => (await sent('bot.done')).length === 3, 'the second answer')
  await sleep(500)
  assert.equal((await sent('bot.done')).length, 3, 'once')

  // a task off its list: by the bot, by you; one done already: none
  await rig.rpc('botTask', { id: bot.id, op: 'add', text: 'Review the PRs' })
  const task = (await rig.rpc('state')).bots[0].tasks[0]
  for (let i = 0; i < 2; i++) await rig.rpc('botTask', { id: bot.id, op: 'done', task: task.id })
  assert.deepEqual((await sent('bot.task.done')).map((x: any) => x.flows), [['task']])
  // ticked in the window: the whole list
  await rig.rpc('botTask', { id: bot.id, op: 'add', text: 'Read the docs' })
  const ticked = (await rig.rpc('state')).bots[0].tasks.map((x: any) => ({ ...x, state: 'done' }))
  for (let i = 0; i < 2; i++) await rig.rpc('botSet', { id: bot.id, tasks: ticked })
  assert.equal((await sent('bot.task.done')).length, 2)

  // its question to you
  await say([call('laki_ask', { question: 'Merge #64 today?', options: ['Today', 'Wait'] }), reply({ content: 'I asked.' })])
  await until(async () => (await sent('bot.asks')).length === 1, 'bot.asks')
  assert.deepEqual((await sent('bot.asks'))[0].flows, ['ask'])
  // Recording mode: a hidden workspace of its may be in its words: no event
  await rig.rpc('projectSet', { id: p.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  await say([call('laki_ask', { question: 'Ship the secret cart?', options: ['Yes', 'No'] }), reply({ content: 'I asked.' })])
  await sleep(300)
  assert.equal((await sent('bot.asks')).length, 1)
  await rig.rpc('settingsSet', { recording: false })
  // the samples: each of the three as Test event… and --dry have it
  for (const [on, id] of [['bot.done', 'note'], ['bot.asks', 'ask'], ['bot.task.done', 'task']]) assert.match(JSON.stringify(await rig.rpc('flowEvent', { id, project: p.id, event: on, use: 'sample', dry: true })), /Coordinator|"run"|"id"/, on)
})

test("A333: a Bot block in its bot's line as another turn reaches today's spend cap waits, and is asked after a raise", async t => {
  const or = await openrouter(t, [], body => (/yours/.test(JSON.stringify(body.messages.at(-1))) ? { ...reply({ content: 'Looked.' }, { prompt_tokens: 1, completion_tokens: 1, cost: 1.5 }), delay: 1500 } : reply({ content: 'Answered.' })))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_METER_MS: '100' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true, dayCap: 1 })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  await rig.rpc('flowSave', { id: 'ask', text: '# Ask\nruns in: main\n\n## start\ninput: none\nnext: one\n\n## one\nbot: Helper\n> look\nok: e\n\n## e\nend: success\n' })
  const mine = rig.rpc('botAsk', { id: bot.id, text: 'yours' })
  await until(() => or.hits.length === 1, 'your turn')
  const { id } = await rig.rpc('flowStart', { workflow: 'ask', project: p.id })
  const get = () => rig.rpc('flowGet', { id })
  await until(async () => (await get()).cur === 'one', 'the block waits for its bot')
  await mine
  await until(async () => (await rig.rpc('state')).day?.over, 'the cap reached')
  await sleep(500)
  assert.deepEqual([(await get()).cur, (await get()).status, or.hits.length], ['one', 'running', 1], 'it waits, no failure')
  await rig.rpc('dayMore', { usd: 10 })
  await until(async () => (await get()).status === 'done', 'asked after the raise')
})

test("A332: a Bot block whose bot reaches its spend a day before it's done leaves as an error, not as its answer", async t => {
  const or = await openrouter(t, [], body => (body.tool_choice === 'none' ? reply({ content: 'Half of it is done.' }) : reply({ content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'laki_state', arguments: '{}' } }] }, { prompt_tokens: 1, completion_tokens: 1, cost: 0.6 })))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  await rig.rpc('botSet', { id: bot.id, cap: 0.5 })
  await rig.rpc('flowSave', { id: 'ask', text: '# Ask\nruns in: main\n\n## start\ninput: none\nnext: one\n\n## one\nbot: Helper\n> do it all\nok: e\nerror: f\n\n## e\nend: success\n\n## f\nend: failed\n' })
  const { id } = await rig.rpc('flowStart', { workflow: 'ask', project: p.id })
  const r = await until(async () => (x => ['done', 'failed', 'stopped'].includes(x.status) && x)(await rig.rpc('flowGet', { id })), 'its end')
  assert.equal(r.status, 'failed')
  assert.match(JSON.stringify(r.log), /Helper stopped before it was done: its \$0\.5 a day is spent/)
  assert.ok(r.cost === undefined || r.cost >= 0.6, 'what it spent counts')
})
