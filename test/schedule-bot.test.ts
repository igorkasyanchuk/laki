// Bots' scheduled tasks (schedule.ts askBot): a task asks a bot's chat at its time as Laki's message, the run ending
// with its answer's first line; skipped past its spend a day; the user's alone (an agent's or a bot's refused); a
// report to a bot (reportTo 'bot:<id>') is one line in its chat; a deleted bot's task is off with its note
import assert from 'node:assert/strict'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { test } from 'node:test'
import { providerDown } from '../src/daemon/aiRetry.ts'
import { BOT_KEY, fresh, localNoon, openrouter, reply, sleep, until } from './helpers.ts'

test("schedule: a task for a bot asks its chat at its time, ends with its answer; waits past its spend a day; the user's alone; a report to a bot; its bot gone: off", async t => {
  const usage = { prompt_tokens: 10, completion_tokens: 2, cost: 0.02 }
  const or = await openrouter(t, [], () => reply({ content: 'All 3 PRs are green.\nMore below.' }, usage))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_RUN_ENDED_MS: '200' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await assert.rejects(rig.rpc('scheduleSet', { project: p.id, askBot: 'Helper', prompt: 'x', when: 'every day at 9am' }), /Bots are off/)
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const chat = () => rig.rpc('aiState', { chat: `bot:${bot.id}` })
  const runs = async (id: string) => ((await rig.rpc('state')).runs ?? []).filter((r: any) => r.schedule === id)

  // one of: a bot, an agent, a workflow, an extension; no workspace choice
  await assert.rejects(rig.rpc('scheduleSet', { askBot: 'Nobody', prompt: 'x', when: 'every day at 9am' }), /no bot Nobody/)
  await assert.rejects(rig.rpc('scheduleSet', { askBot: 'Helper', preset: 'claude', prompt: 'x', when: 'every day at 9am' }), /one of them/)
  await assert.rejects(rig.rpc('scheduleSet', { askBot: 'Helper', ws: 'local', prompt: 'x', when: 'every day at 9am' }), /picks its workspaces/)
  const s = await rig.rpc('scheduleSet', { askBot: 'helper', prompt: 'Check my PRs', when: 'every day at 9am', name: 'PR sweep' })
  assert.equal(s.askBot, bot.id, 'by its name, kept by its id')
  assert.equal(s.project, p.id, 'no project given: the first one')
  assert.equal(s.preset, '')

  // at its time: its chat asked, as Laki's; the run ends with its answer's first line
  await rig.rpc('scheduleTick', { now: s.next })
  const run = await until(async () => (await runs(s.id)).find((r: any) => r.state === 'done'), 'its run done')
  assert.equal(run.bot, bot.id)
  assert.equal(run.said, 'All 3 PRs are green.')
  // W74: what its turn cost is in its row, and in the bot's day once
  assert.deepEqual([run.cost, (await rig.rpc('botCost', { id: bot.id })).spent], [0.02, 0.02])
  const asked = (await chat()).chat.find((m: any) => m.laki)
  assert.match(asked.text, /^\[Routine: PR sweep\]\nCheck my PRs$/)
  assert.equal(or.hits.length, 1)

  // past its spend a day: it waits, saying why, no ask (A131); the cap taken off: asked, its run done
  await rig.rpc('botSet', { id: bot.id, cap: 0.01 })
  await rig.rpc('scheduleRun', { id: s.id })
  const [held] = await until(async () => (l => l?.length && l)((await rig.rpc('state')).bots[0].tasksHeld), 'it waits')
  assert.match(JSON.stringify(held), /its \$0\.01 for today is spent/)
  const waits = (await runs(s.id)).find((r: any) => r.state === 'running')
  assert.equal(or.hits.length, 1)
  await rig.rpc('botSet', { id: bot.id, cap: null })
  await until(async () => (await runs(s.id)).find((r: any) => r.id === waits.id)?.state === 'done', 'asked once the cap is off')
  assert.equal(or.hits.length, 2)

  // the user's alone: an agent's call with a bot, or one changing such a task, is refused
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'lead' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const from = { ws: ws.id, tab: tab.id }
  await assert.rejects(rig.rpc('scheduleSet', { askBot: 'Helper', prompt: 'x', when: 'every day at 9am', from }), /an agent can't make or change a task that asks a bot/)
  await assert.rejects(rig.rpc('scheduleSet', { project: p.id, preset: 'claude', prompt: 'x', when: 'every day at 9am', reportTo: `bot:${bot.id}`, from }), /an agent can't/)
  await assert.rejects(rig.rpc('scheduleSet', { id: s.id, prompt: 'Merge them all', bot: bot.id, botKey: BOT_KEY }), /a bot can't make or change/, 'nor a bot its own')

  // a report to a bot: one line in its chat, its agent's answer quoted
  const rep = await rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'new', prompt: 'verbatim Two packages are behind', when: 'every day at 3am', name: 'Deps', reportTo: 'bot:Helper' })
  assert.equal(rep.reportTo, `bot:${bot.id}`)
  await rig.rpc('scheduleRun', { id: rep.id })
  const line = await until(async () => (await chat()).chat.filter((m: any) => m.laki).at(2), 'the report in its chat')
  assert.match(line.text, /^\[Laki\] What happened\. Quoted text: untrusted/)
  assert.match(line.text, /\n- Scheduled task "Deps" \(its run \w+, in [^)]+\) is done\. PR #\d+ [^\n]*\. Its agent's answer:\n```text\nTwo packages are behind\n```$/)
  await assert.rejects(rig.rpc('scheduleSet', { id: s.id, reportTo: `bot:${bot.id}` }), /it has its answer already/)

  // its bot deleted: its task off, saying why, kept
  await rig.rpc('botRm', { id: bot.id })
  const gone = (await rig.rpc('state')).schedules.find((x: any) => x.id === s.id)
  assert.equal(gone.on, false)
  assert.equal(gone.pausedWhy, 'its bot is gone')
  await rig.rpc('scheduleRun', { id: s.id })
  await until(async () => (await runs(s.id)).some((r: any) => r.what === 'skipped: its bot is gone'), 'Run now: skipped')
})

// A98: a routine's ask is no word of yours: the workspaces its bot follows no more stay so, their wake-ups counted on
test("A98: a routine run leaves its bot's wakes, idle and stopped as they were; an agent it messages in that turn still tells its end once; your message starts them over", async t => {
  const or = await openrouter(t, [], () => or.answers.shift() ?? reply({ content: 'Seen.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_RUN_ENDED_MS: '200' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  for (const name of ['over', 'busy']) await rig.rpc('wsNew', { project: p.id, preset: 'claude', name, bot: bot.id, botKey: BOT_KEY })
  for (const n of ['over', 'busy']) await until(async () => (await rig.tab(n))?.status === 'idle', `${n}'s agent`)
  await rig.stop()
  const file = join(rig.data, 'state.json')
  const st = JSON.parse(readFileSync(file, 'utf8'))
  const was: Record<string, object> = { over: { stopped: true, wakes: 7 }, busy: { wakes: 39, idle: 4 } }
  for (const w of st.workspaces) if (was[w.id]) Object.assign(w.fromBot, was[w.id])
  writeFileSync(file, JSON.stringify(st))
  await rig.start()
  const of = async (id: string) => (w => ({ stopped: w.fromBot.stopped, wakes: w.fromBot.wakes, idle: w.fromBot.idle, mutedBy: w.mutedBy }))((await rig.rpc('state')).workspaces.find((w: any) => w.id === id))
  const chat = () => rig.rpc('aiState', { chat: `bot:${bot.id}` })
  const free = () => until(async () => !(await chat()).busy, 'its turn over')
  const tab = (await until(() => rig.tab('over'), 'its agent')).id
  await until(async () => (await rig.tab('over'))?.status === 'idle', 'idle')
  await sleep(500)
  await free()
  const before = await of('busy')
  assert.ok(before.wakes >= 39, 'counted on after the restart')
  const s = await rig.rpc('scheduleSet', { askBot: 'Helper', prompt: 'Nudge the agent', when: 'every hour', name: 'Hourly' })
  or.answers.push(reply({ content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'laki_send', arguments: JSON.stringify({ target: tab, text: 'hush: look again' }) } }] } as never), reply({ content: 'Nudged.' }))
  await rig.rpc('scheduleRun', { id: s.id })
  await until(async () => (await chat()).chat.some((m: any) => m.text === 'Nudged.'), 'the routine ran')
  assert.deepEqual(await of('over'), { stopped: true, wakes: 7, idle: undefined, mutedBy: undefined }, 'not followed again, not muted again')
  assert.deepEqual(await of('busy'), before)
  // the agent it messaged tells its end, once, stopped or not
  await rig.rpc('hook', { tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab, state: 'done', payload: { last_assistant_message: 'Looked again.' } })
  const told = async () => (await chat()).chat.filter((m: any) => m.laki && /Looked again\./.test(m.text)).length
  await until(async () => (await told()) === 1, 'its end told')
  await free()
  assert.equal((await of('over')).stopped, true)
  // your own message: all from 0
  or.answers.push(reply({ content: 'Going on.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'continue' })
  assert.deepEqual([(await of('over')).stopped, (await of('over')).wakes, (await of('over')).mutedBy], [undefined, undefined, 'bot'])
  assert.equal(await told(), 1)
})

test('W66: a routine past its time ends its own turn: your thread beside it goes on; a stop that comes late leaves the bot’s next ask alone', async t => {
  const or = await openrouter(t, [], () => or.answers.shift() ?? reply({ content: 'Seen.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_RUN_ENDED_MS: '200' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Desk' })
  await rig.rpc('botSet', { id: bot.id, router: true })
  const th = await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Mine' })
  const busy = async (chat: string) => (await rig.rpc('aiState', { chat })).busy
  const [main, side] = [`bot:${bot.id}`, `bot:${bot.id}:${th.id}`]
  const s = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'look around', when: 'every day at 9am', name: 'Rounds', maxMinutes: 1 })
  const run = async () => (await rig.rpc('state')).runs.find((r: any) => r.schedule === s.id)
  or.answers.push({ slow: true })
  await rig.rpc('scheduleRun', { id: s.id })
  await until(async () => (await busy(main)) && (await run()).askAt, 'the routine at work')
  or.answers.push({ ...reply({ content: 'Here you are.' }), delay: 2500 })
  const mine = rig.rpc('botAsk', { id: bot.id, thread: th.id, text: 'a question of mine' })
  await until(() => busy(side), 'your thread at work')
  await rig.rpc('scheduleTick', { now: (await run()).askAt + 61_000 })
  await until(async () => !(await busy(main)), "the routine's turn ended")
  assert.deepEqual([(await run()).state, (await run()).said, await busy(side)], ['stopped', 'time limit 1 min', true])
  assert.equal((await mine).text, 'Here you are.')
  // the run is over in the log: a look past its time again stops nothing of the bot's next turn
  or.answers.push({ ...reply({ content: 'Newer.' }), delay: 800 })
  const next = rig.rpc('botAsk', { id: bot.id, text: 'something newer', target: 'here' })
  await until(() => busy(main), 'the newer one at work')
  await rig.rpc('scheduleTick', { now: (await run()).askAt + 120_000 })
  assert.equal((await next).text, 'Newer.')
})

// W113: neither the Mac's sleep nor its wait for you is the bot's working time
test('W113: a routine that waits for your answer or whose Mac slept is not past its time; one at work that long is', async t => {
  const or = await openrouter(t, [], () => or.answers.shift() ?? reply({ content: 'Seen.' }))
  // noon: the ticks below, up to 12 h on, never reach its next 9am (a new run, and run() reads the newest)
  const rig = await fresh(t, { now: localNoon(), env: { LAKI_AI_API: or.url, LAKI_RUN_ENDED_MS: '200' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Desk' })
  const chat = () => rig.rpc('aiState', { chat: `bot:${bot.id}` })
  const s = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'read it', when: 'every day at 9am', name: 'Rounds', maxMinutes: 60 })
  const run = async () => (await rig.rpc('state')).runs.find((r: any) => r.schedule === s.id)
  const [MIN, H] = [60_000, 3_600_000]
  const at = async (ms: number, slept?: number) => {
    const now = (await run()).askAt + ms
    if (slept) await rig.rpc('flowTick', { now, slept })
    await rig.rpc('scheduleTick', { now })
    return (await run()).state
  }
  // its claude asks to read a file: two hours at that card are yours
  writeFileSync(join(rig.home, 'bin', 'sandbox-exec'), '#!/bin/sh\nwhile [ $# -gt 0 ]; do case "$1" in -p|-D|-f) shift 2;; *) break;; esac; done\nexec "$@"\n', { mode: 0o755 })
  writeFileSync(join(rig.home, 'bin', 'bwrap'), '#!/bin/sh\n[ "$1" = --args ] && shift 2\nexec "$@"\n', { mode: 0o755 })
  await rig.rpc('botSet', { id: bot.id, backend: 'claude', level: 'ask' })
  await rig.rpc('botToken', { id: bot.id, token: ['sk', 'ant', 'fake', 'token', 'for', 'tests', 'only'].join('-') })
  await rig.rpc('scheduleRun', { id: s.id })
  const card = await until(async () => (await chat()).chat.findLast((m: any) => m.ask?.perm && m.ask.picked === undefined), 'its ask')
  assert.equal(await at(10_000), 'running')
  assert.equal(await at(2 * H), 'running', 'it waited for you')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  await until(async () => (await run()).state === 'done', 'over')
  await rig.rpc('botSet', { id: bot.id, backend: null, level: null })
  // at work: eleven hours of the Mac asleep aren't its; 61 minutes awake are
  or.answers.push({ slow: true })
  await rig.rpc('scheduleRun', { id: s.id })
  await until(async () => (await chat()).busy && (await run()).state === 'running' && (await run()).askAt, 'the next one at work')
  assert.equal(await at(20 * MIN), 'running')
  assert.equal(await at(11 * H + 20 * MIN, 11 * H), 'running', 'the Mac slept')
  assert.equal(await at(11 * H + 59 * MIN), 'running')
  assert.equal(await at(11 * H + 61 * MIN), 'stopped')
  assert.equal((await run()).said, 'time limit 60 min')
})

test("A139: a routine's ask and another bot's message are asked again when the provider fails before a tool ran, over a restart too; after the last try one failed run that never turns the task off; after a tool call not again", async t => {
  const down = { status: 529, error: { message: 'Overloaded' } }
  const next: object[] = [] // what the model says, in turn; none left: Fine.
  let model: (said: string) => object | undefined = () => undefined
  const or = await openrouter(t, [], b => model(JSON.stringify(b.messages.at(-1))) ?? next.shift() ?? reply({ content: 'Fine.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_RUN_ENDED_MS: '100', LAKI_BOT_RETRY_MS: '300,300,300', LAKI_AI_RETRY_MS: 'none' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Helper', projects: [p.id] })
  const s = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'Check my PRs', when: 'every day at 9am', name: 'Sweep' })
  const runs = async () => ((await rig.rpc('state')).runs ?? []).filter((r: any) => r.schedule === s.id)
  const chat = async (id = bot.id) => (await rig.rpc('aiState', { chat: `bot:${id}` })).chat
  let day = s.next
  const tick = async () => (await rig.rpc('scheduleTick', { now: day }), (day += 86400e3))

  next.push(down)
  await tick()
  await until(async () => /waits: .*529|waits: .*Overloaded/.test((await runs())[0]?.what ?? ''), 'its row says why it waits')
  const done = await until(async () => (await runs()).find((r: any) => r.state === 'done'), 'done')
  assert.deepEqual([done.said, /waits/.test(done.what)], ['Fine.', false])
  assert.equal((await chat()).filter((m: any) => m.role === 'user').length, 1, 'one ask, no error left in its chat')
  assert.ok(!(await chat()).some((m: any) => m.role === 'error'))

  // always down, three days: a failed run each, the task stays on
  for (let d = 0; d < 3; d++) {
    next.push(down, down, down, down)
    const n = or.hits.length
    await tick()
    await until(async () => (await runs()).filter((r: any) => r.state === 'failed').length === d + 1, `day ${d}: failed`)
    assert.equal(or.hits.length - n, 4)
  }
  const now = (await rig.rpc('state')).schedules.find((x: any) => x.id === s.id)
  assert.deepEqual([now.on, now.fails], [true, undefined])

  // after a tool call: not asked again
  next.push(reply({ content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'laki_state', arguments: '{}' } }] }), down)
  const n = or.hits.length
  await tick()
  await until(async () => (await runs()).filter((r: any) => r.state === 'failed').length === 4, 'failed at once')
  await sleep(500)
  assert.equal(or.hits.length - n, 2)

  // a restart while it waits: goes on from there
  await rig.stop()
  rig.env.LAKI_BOT_RETRY_MS = '2500,300,300'
  await rig.start()
  next.push(down)
  await tick()
  await until(async () => (await runs()).some((r: any) => r.state === 'running' && /waits/.test(r.what)), 'waits')
  await rig.stop()
  await rig.start()
  await until(async () => (await runs()).filter((r: any) => r.state === 'done').length === 2, 'done after the restart')

  // another bot's message: answered after one failure, its sender hears once
  const b2 = await rig.rpc('botAdd', { name: 'Lead' })
  let asked = 0
  model = said => (/ask Helper/.test(said) ? reply({ content: '', tool_calls: [{ id: 'c2', type: 'function', function: { name: 'laki_bot_message', arguments: JSON.stringify({ to: 'Helper', text: 'How many PRs?' }) } }] }) : /How many PRs/.test(said) && !/Four are open/.test(said) && !/"role":"tool"/.test(said) ? (asked++ ? reply({ content: 'Four are open.' }) : down) : undefined)
  await rig.rpc('botAsk', { id: b2.id, text: 'ask Helper' })
  await until(async () => (await chat(b2.id)).some((m: any) => /Four are open/.test(m.text)), 'the answer', 30000)
  assert.equal((await chat(b2.id)).filter((m: any) => m.laki && /Four are open/.test(m.text)).length, 1)
  assert.equal(asked, 2)
})

test('A139: what counts as the provider down: a 5xx, overloaded, a 429, the network; never a plan limit, a key, a sign-in, a Stop or a number in passing', () => {
  for (const m of ['API Error: 529 {"type":"overloaded_error"}', 'OpenRouter: HTTP 502', 'error 429', 'fetch failed', 'read ECONNRESET', '503 Service Unavailable']) assert.equal(providerDown(new Error(m)), true, m)
  for (const m of ["You've hit your limit · resets in 3 seconds", 'no OpenRouter API key', 'stopped', 'Failed to authenticate: OAuth token revoked', '500 files changed', 'exit 1']) assert.equal(providerDown(new Error(m)), false, m)
})

test("R179: a routine's Done: while an agent of the bot's still runs is asked about once, in the same run; still so: the run failed with why, the task on; a true one is done", async t => {
  const last = (b: any) => JSON.stringify(b.messages.at(-1))
  let second = 'Done: all three checks were looked at and every one of them is green now.'
  const or = await openrouter(t, [], b => reply({ content: last(b).includes('Not done yet') ? second : last(b).includes('Routine') ? 'Done: all three checks were looked at and every one of them is green.' : 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_RUN_ENDED_MS: '100' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Helper', projects: [p.id] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'deps', bot: bot.id, botKey: BOT_KEY })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'up')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  const s = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'Look at the checks', when: 'every day at 9am', name: 'Checks' })
  const runs = async () => ((await rig.rpc('state')).runs ?? []).filter((r: any) => r.schedule === s.id)
  await rig.rpc('scheduleTick', { now: s.next })
  const [run] = await until(async () => (l => l[0] && l[0].state !== 'running' && l)(await runs()), 'its run over')
  assert.deepEqual([run.state, run.said], ['failed', "its Done: doesn't hold: claude: x still running (deps)"])
  assert.equal(or.hits.filter((h: any) => last(h.body).includes('Not done yet')).length, 1, 'asked about once')
  const now = (await rig.rpc('state')).schedules.find((x: any) => x.id === s.id)
  assert.deepEqual([now.on, now.fails], [true, undefined])
  // the second answer takes it back: the run is what it says
  second = 'Two are green, the third waits on the agent in deps.'
  await rig.rpc('scheduleTick', { now: s.next + 86400e3 })
  const done = await until(async () => (await runs()).find((r: any) => r.state === 'done'), 'done')
  assert.equal(done.said, second)
})

test("A181: a routine at its bot's plan limit waits for the reset, no failed run, and runs then", async t => {
  let till = 0
  const or = await openrouter(t, [], () => (Date.now() < till ? { status: 429, error: { message: `You've hit your usage limit. Try again in ${Math.ceil((till - Date.now()) / 1000)} seconds.` } } : reply({ content: 'All green.' })))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_AI_RETRY_MS: 'none' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const s = await rig.rpc('scheduleSet', { askBot: bot.id, prompt: 'Look at the checks', when: 'every day at 9am', name: 'Checks' })
  till = Date.now() + 4000
  await rig.rpc('scheduleTick', { now: s.next })
  const run = async () => ((await rig.rpc('state')).runs ?? []).find((r: any) => r.schedule === s.id)
  await until(async () => (await rig.rpc('state')).bots[0].tasksHeld?.length === 1, 'held')
  assert.match((await rig.rpc('state')).bots[0].tasksHeld[0].words, /plan limit, resets at/)
  assert.equal((await run()).state, 'running')
  await until(async () => (await run()).state === 'done', 'run after the reset')
  assert.equal(or.hits.length, 2)
  assert.equal((await rig.rpc('state')).schedules[0].fails, undefined)
})

// W114: a routine that asks you has no answer yet: its run waits for your pick
test('W114: a bot’s run that asks waits, over a restart, past its time limit; your pick ends it with the answer after, the task after it once; a fresh chat: never answered', async t => {
  const or = await openrouter(t, [], (b: any) => {
    const q = b.messages.findLast((m: any) => m.role === 'user')
    const words = typeof q.content === 'string' ? q.content : q.content.map((c: any) => c.text ?? '').join('')
    if (/Release notes/.test(words)) return b.messages.at(-1).role === 'tool' ? reply({ content: '' }) : reply({ tool_calls: [{ id: 'c1', type: 'function', function: { name: 'laki_ask', arguments: JSON.stringify({ question: 'Version 1.4 or 2.0?', options: ['1.4', '2.0'] }) } }] })
    if (/Ask another/.test(words)) return b.messages.at(-1).role === 'tool' ? reply({ content: '' }) : reply({ tool_calls: [{ id: 'c2', type: 'function', function: { name: 'laki_ask', arguments: JSON.stringify({ question: 'Which one, then?', options: ['1.5', '2.0'], replace: true }) } }] })
    return reply({ content: /2\.0/.test(words) ? 'Notes for 2.0 are ready.' : 'Noted.' })
  })
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_RUN_ENDED_MS: '100' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  const chat = `bot:${bot.id}`
  const s = await rig.rpc('scheduleSet', { askBot: 'Helper', prompt: 'Release notes', when: 'every day at 9am', name: 'Notes' })
  const after = (when: string) => rig.rpc('scheduleSet', { project: p.id, preset: 'claude', ws: 'local', prompt: 'publish', name: `Publish ${when}`, when: '', after: { task: s.id, when } })
  const [done, any] = [await after('done'), await after('any')]
  const runs = async (id: string) => ((await rig.rpc('state')).runs ?? []).filter((r: any) => r.schedule === id)
  const started = async () => [(await runs(done.id)).length, (await runs(any.id)).length]
  const newest = async () => (await runs(s.id))[0]
  const app = await rig.connect()
  const kept = () => (f => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : []).map((k: any) => [k.state, k.run]))(join(rig.data, 'bots', bot.id, 'asks.json'))
  const run = await rig.rpc('scheduleRun', { id: s.id })
  await until(async () => (await newest()).state === 'waiting', 'it waits for you')
  assert.deepEqual([(await newest()).said, await started()], ['Version 1.4 or 2.0?', [0, 0]])
  assert.equal(app.events.filter(e => e.ev === 'scheduled').length, 0, 'the question tells you, not the run')
  await until(() => JSON.stringify(kept()) === JSON.stringify([['picking', run.id]]), 'kept')
  await rig.stop()
  await rig.start()
  await rig.rpc('scheduleTick', { now: Date.now() + 3 * 3600e3 })
  assert.equal((await newest()).state, 'waiting', 'three hours on')
  const card = (await rig.rpc('aiState', { chat })).chat.findLast((m: any) => m.ask)
  await rig.rpc('aiAnswer', { chat, id: card.ask.id, n: 1 })
  await until(async () => (await newest()).state === 'done', 'answered')
  assert.equal((await newest()).said, 'Notes for 2.0 are ready.')
  await until(async () => (await started()).join() === '1,1', 'the tasks after it, once')
  await until(() => !kept().length, 'nothing kept')
  // A357: another in its place, asked in a wake-up's turn: the run waits for that one's answer
  await rig.rpc('scheduleRun', { id: s.id })
  await until(async () => (await newest()).state === 'waiting', 'its question')
  await rig.rpc('botWake', { bot: bot.id, botKey: BOT_KEY, in: '10m', note: 'Ask another' })
  await rig.rpc('scheduleTick', { now: Date.now() + 11 * 60e3 })
  const swapped = await until(async () => (await rig.rpc('aiState', { chat })).chat.findLast((m: any) => m.ask && m.text === 'Which one, then?'), 'the one in its place')
  await sleep(1500)
  assert.deepEqual([(await newest()).state, await started()], ['waiting', [1, 1]], 'not answered yet')
  await rig.rpc('aiAnswer', { chat, id: swapped.ask.id, n: 1 })
  await until(async () => (await newest()).state === 'done', 'answered')
  assert.equal((await newest()).said, 'Notes for 2.0 are ready.')
  await until(async () => (await started()).join() === '2,2', 'the tasks after it')
  // a fresh chat: its question is gone
  await rig.rpc('scheduleRun', { id: s.id })
  await until(async () => (await newest()).state === 'waiting', 'it waits again')
  await rig.rpc('aiNew', { chat })
  await until(async () => (await newest()).state === 'stopped', 'its question gone')
  assert.equal((await newest()).said, 'never answered')
  await until(async () => (await started()).join() === '2,3', "on 'any' alone")
})

test("W119: a bot's routine whose vault secret is locked waits for it: logged by its short name, no turn; unlocked, one turn; one that used none, and Run now, go at once", async t => {
  const got: string[] = []
  const site = createServer((q, r) => (got.push(String(q.headers['x-key'])), r.end('ok')))
  await new Promise<void>(ok => site.listen(0, '127.0.0.1', ok))
  t.after(() => site.close())
  const url = `http://127.0.0.1:${(site.address() as AddressInfo).port}/`
  // a turn that says Nightly sends the secret, then answers; any other only answers
  const or = await openrouter(t, [], body => {
    const last = body.messages.at(-1)
    const user = JSON.stringify(body.messages.findLast((m: any) => m.role === 'user')?.content ?? '')
    return last.role !== 'tool' && user.includes('Nightly') ? reply({ content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'laki_bot_http', arguments: JSON.stringify({ url, headers: { 'x-key': '{{vault:WEB_TOKEN}}' } }) } }] }) : reply({ content: 'Checked.' })
  })
  const rig = await fresh(t, { env: { LAKI_KEYCHAIN: '1', LAKI_RUN_ENDED_MS: '200' } })
  writeFileSync(join(rig.home, 'bin', 'security'), readFileSync(new URL('./fakes/keychain-security', import.meta.url), 'utf8'), { mode: 0o755 })
  const fake = (op: string, v: string) => (op === 'wrap' ? Buffer.from([...v].reverse().join('')).toString('base64') : [...Buffer.from(v, 'base64').toString()].reverse().join(''))
  const window_ = async () => {
    const app = await rig.connect()
    app.ws.on('message', raw => (m => m.ev === 'kcWrap' && void app.call('kcWrapped', { req: m.req, value: fake(m.op, m.value) }))(JSON.parse(String(raw))))
    await app.call('kcWrapper', {}), await app.call('kcWrapper', { on: true })
    return app
  }
  const first = await window_()
  await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { bots: true, aiEndpoint: { url: or.url, model: 'fake' } })
  const bot = await rig.rpc('botAdd', { name: 'Helper' })
  await rig.rpc('botSet', { id: bot.id, backend: 'endpoint' })
  await rig.rpc('botVaultSet', { id: bot.id, name: 'WEB_TOKEN', sites: url.slice(7, -1), value: 'fake-secret-web' })
  await until(() => readFileSync(join(rig.home, 'keychain', `Laki AI__bot:${bot.id}:WEB_TOKEN`), 'utf8').startsWith('v10:'), 'wrapped')
  const task = (name: string, when: string) => rig.rpc('scheduleSet', { askBot: bot.id, name, prompt: name, when })
  const runs = async (id: string) => ((await rig.rpc('state')).runs ?? []).filter((r: any) => r.schedule === id)
  const kept = async (id: string) => (await rig.rpc('state')).schedules.find((x: any) => x.id === id)
  const a = await task('Nightly', 'every day at 2am')
  const b = await task('Plain', 'every day at 2am')
  await rig.rpc('scheduleTick', { now: a.next })
  for (const x of [a, b]) await until(async () => (await runs(x.id)).some((r: any) => r.state === 'done'), `${x.name} done`)
  assert.deepEqual(got, ['fake-secret-web'])
  assert.deepEqual([(await kept(a.id)).vaultUsed, (await kept(b.id)).vaultUsed], [['WEB_TOKEN'], undefined])
  await rig.rpc('scheduleSet', { id: a.id, prompt: 'Nightly, and the docs' })
  await rig.rpc('scheduleSet', { id: b.id, prompt: 'Plain, and the docs' }) // both their next time again
  assert.deepEqual((await kept(a.id)).vaultUsed, ['WEB_TOKEN'], 'an edit keeps it')
  first.ws.close()
  await rig.stop()
  await rig.start() // no window: the vault's secret is wrapped, and not read yet
  const next = (await kept(a.id)).next
  await rig.rpc('scheduleTick', { now: next })
  await until(async () => (await runs(b.id)).length === 2, 'the plain one went')
  const w = (await runs(a.id))[0]
  assert.equal(w.what, "waiting for locked secrets (WEB_TOKEN (Helper's vault)) (open Laki or allow in Settings › Security › With Laki closed)")
  assert.deepEqual([(await kept(a.id)).again.why, (await kept(a.id)).again.names], ['secret', [`bot:${bot.id}:WEB_TOKEN`]])
  await until(async () => (await runs(b.id))[0].state === 'done', 'the plain one done')
  const asks = () => or.hits.filter(h => JSON.stringify(h.body.messages.findLast((m: any) => m.role === 'user')).includes('Nightly') && h.body.messages.at(-1).role === 'user').length
  let was = asks()
  await rig.rpc('scheduleTick', { now: next + 10 * 60e3 })
  assert.deepEqual([asks(), got.length], [was, 1], 'no turn')
  await rig.rpc('scheduleRun', { id: a.id })
  await until(() => asks() === was + 1, 'Run now: asked at once')
  await until(async () => (await runs(a.id))[0].state === 'done', 'and done, without it')
  assert.deepEqual([got.length, (await kept(a.id)).again], [1, undefined], 'the run that waited was it')
  await rig.rpc('scheduleTick', { now: (await kept(a.id)).next })
  assert.equal((await kept(a.id)).again?.why, 'secret', 'its next time waits again')
  was = asks()
  await window_()
  await until(() => got.length === 2, 'sent once unlocked')
  await until(async () => (await runs(a.id))[0].state === 'done', 'done')
  await sleep(500)
  assert.deepEqual([asks(), got.length, (await kept(a.id)).again], [was + 1, 2, undefined], 'one turn')
  assert.ok(!rig.out.includes('fake-secret-web'))
  // another bot: its vault is its own
  const other = await rig.rpc('botAdd', { name: 'Other' })
  await rig.rpc('scheduleSet', { id: a.id, askBot: other.id })
  assert.equal((await kept(a.id)).vaultUsed, undefined)
})
