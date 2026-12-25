// Bots' scheduled tasks (schedule.ts askBot): a task asks a bot's chat at its time as Laki's message, the run ending
// with its answer's first line; skipped past its spend a day; the user's alone (an agent's or a bot's refused); a
// report to a bot (reportTo 'bot:<id>') is one line in its chat; a deleted bot's task is off with its note
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { BOT_KEY, fresh, openrouter, reply, sleep, until } from './helpers.ts'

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
