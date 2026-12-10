// Bots' scheduled tasks (schedule.ts askBot): a task asks a bot's chat at its time as Laki's message, the run ending
// with its answer's first line; skipped past its spend a day; the user's alone (an agent's or a bot's refused); a
// report to a bot (reportTo 'bot:<id>') is one line in its chat; a deleted bot's task is off with its note
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BOT_KEY, fresh, openrouter, reply, until } from './helpers.ts'

test("schedule: a task for a bot asks its chat at its time, ends with its answer; skipped past its spend a day; the user's alone; a report to a bot; its bot gone: off", async t => {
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

  // past its spend a day: skipped, saying why; no ask
  await rig.rpc('botSet', { id: bot.id, cap: 0.01 })
  await rig.rpc('scheduleRun', { id: s.id })
  const skipped = await until(async () => (await runs(s.id)).find((r: any) => r.skipped), 'skipped')
  assert.match(skipped.what, /^skipped: Helper spent \$0\.02 of its \$0\.01 a day/)
  assert.equal(or.hits.length, 1)
  await rig.rpc('botSet', { id: bot.id, cap: null })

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
  const line = await until(async () => (await chat()).chat.filter((m: any) => m.laki).at(1), 'the report in its chat')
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
