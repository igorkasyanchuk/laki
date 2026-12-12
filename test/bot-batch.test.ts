// W8: a bot's Map-Reduce batch (botBatch.ts, laki_bot_plan): two steps on one writeScope never run together; map steps
// at once (Bot.wip at most), each into its own file; the reduce once, with every map file; a failed step holds it; a
// restart keeps it, its reduce not started twice
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { overlaps, validateBatch } from '../src/daemon/botBatch.ts'
import { fresh, openrouter, reply, until } from './helpers.ts'

const call = (name: string, args: object) => reply({ content: '', tool_calls: [{ id: `c${Math.random()}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })

test('W8: validateBatch: one writeScope (or one inside another) goes one after the other; read only by default; one reduce, its own if none; the most steps', () => {
  assert.ok(overlaps('src/', 'src/a.ts') && overlaps('Docs/x', 'docs/x/') && !overlaps('src/a', 'src/ab'))
  const v = validateBatch([{ prompt: 'read a' }, { title: 'B', prompt: 'b', writeScope: 'docs/' }, { prompt: 'c', writeScope: 'docs/guide.md' }, { prompt: 'd', writeScope: 'src' }])
  assert.deepEqual(v.problems, [])
  assert.deepEqual(v.steps.map(x => [x.id, x.phase, x.readOnly ?? false, x.after ?? []]), [['m1', 'map', true, []], ['m2', 'map', false, []], ['m3', 'map', false, ['m2']], ['m4', 'map', false, []], ['r', 'reduce', false, []]])
  assert.deepEqual(v.serialized, ['m3 after m2: both write docs/ and docs/guide.md'])
  assert.equal(v.steps.at(-1)!.title, 'Bring them together')
  assert.match(validateBatch([{ prompt: 'a', phase: 'reduce' }]).problems.join(), /no map step/)
  assert.match(validateBatch(Array.from({ length: 11 }, () => ({ prompt: 'x' }))).problems.join(), /11 map steps: 10 at most/)
  assert.match(validateBatch([{ prompt: 'a' }, { prompt: 'r', phase: 'reduce' }, { prompt: 'r2', phase: 'reduce' }]).problems.join(), /2 reduce steps/)
})

test('W8: a batch: Run plan from its card, wip at once, a file each, the reduce once with every file; a restart keeps it; a failed step holds it', async t => {
  const queue: object[] = [] // the next answers, then Noted. (its wake-ups)
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  await rig.rpc('botSet', { id: bot.id, wip: 2 })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'bots', bot.id, 'batches.json'), 'utf8')).at(-1)
  const end = async (tab: string, last: string) => {
    await rig.rpc('hook', { tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await rig.rpc('hook', { tab, state: 'done', payload: { last_assistant_message: last } })
  }
  const steps = ['a', 'b', 'c', 'd'].map(x => ({ title: `Read ${x}`, prompt: `hush: read ${x}` }))
  let n = 0
  queue.push(call('laki_bot_plan', { project: p.id, title: 'Survey', steps: [...steps, { phase: 'reduce', title: 'Sum up', prompt: 'hush: sum it up' }] }), reply({ content: 'Run it from the card.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'survey a to d' })
  const card = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'batch'), 'its card')
  assert.deepEqual(card.ask.options, ['Run plan', 'Run sequentially', 'Cancel'])
  assert.match(card.text, /Phase 1, map: 4 steps, 2 at once[\s\S]*Phase 2, reduce: Sum up/)
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  // A19: each step Laki's pick (no profile, model or effort given), said on the card and in its Batches row; the
  // user's to change before it runs (a profile, an effort its agent takes), its reason gone then
  const plan = (await rig.rpc('state')).bots[0].batches[0]
  assert.equal(plan.status, 'proposed')
  assert.deepEqual(plan.steps.map((x: any) => [x.id, x.preset, x.effort]), [['m1', 'claude', 'medium'], ['m2', 'claude', 'medium'], ['m3', 'claude', 'medium'], ['m4', 'claude', 'medium'], ['r', 'claude', 'low']])
  assert.match(plan.steps[0].rec, /^S-sized code → claude: default\/medium$/)
  assert.match(card.text, /- Read a: read only · S-sized code → claude: default\/medium/)
  await assert.rejects(rig.rpc('botBatchStep', { id: bot.id, batch: plan.id, step: 'm1', effort: 'turbo' }), /effort: low, medium, high/)
  await assert.rejects(rig.rpc('botBatchStep', { id: bot.id, batch: plan.id, step: 'm1', preset: 'nope' }), /no profile nope/)
  const changed = await rig.rpc('botBatchStep', { id: bot.id, batch: plan.id, step: 'm1', effort: 'high' })
  assert.deepEqual([changed.steps[0].effort, changed.steps[0].rec], ['high', undefined])
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  await assert.rejects(rig.rpc('botBatchStep', { id: bot.id, batch: plan.id, step: 'm2', effort: 'high' }), /Survey is running: its steps are set/)

  // wip 2: two at work, then the next as one ends
  const at = (st: string) => saved().steps.filter((x: any) => x.phase === 'map' && x.status === st)
  await until(() => at('running').length === 2 && at('running').every((x: any) => x.tabId), 'two at work')
  await new Promise(r => setTimeout(r, 400))
  assert.equal(at('running').length, 2, 'no third while two work')
  assert.equal(at('waiting').length, 2)
  assert.equal((await rig.rpc('state')).bots[0].batches[0].map.running, 2)
  while (at('done').length < 4) {
    const x = await until(() => at('running').find((y: any) => y.tabId), 'one at work')
    await end(x.tabId, `found ${x.title}`)
    await until(() => saved().steps.find((y: any) => y.id === x.id).status === 'done', `${x.id} done`)
    assert.ok(at('running').length <= 2)
    n++
  }
  assert.equal(n, 4)
  const maps = saved().steps.filter((x: any) => x.phase === 'map')
  assert.equal(new Set(maps.map((x: any) => x.outputPath)).size, 4, 'a file each')
  for (const x of maps) assert.equal(readFileSync(x.outputPath, 'utf8').trim(), `found ${x.title}`), assert.equal(statSync(x.outputPath).mode & 0o777, 0o600)
  assert.equal(statSync(join(rig.data, 'bots', bot.id, 'batches', saved().id)).mode & 0o777, 0o700)
  assert.equal(statSync(join(rig.data, 'bots', bot.id, 'batches.json')).mode & 0o777, 0o600)

  // the reduce: once, with every map file
  const r = await until(() => (s => s.status === 'reducing' && s.steps.at(-1).tabId && s.steps.at(-1))(saved()), 'its reduce')
  const reduces = () => rig.fakeLog().filter((l: any) => l.bin === 'claude' && l.args.some((a: string) => a.includes('hush: sum it up')))
  await until(() => reduces().length === 1, 'its agent started')
  for (const x of maps) assert.ok(reduces()[0].args.some((a: string) => a.includes(x.outputPath)), x.outputPath)

  // a restart while it reduces: not started again
  const wsCount = (await rig.rpc('state')).workspaces.length
  await rig.stop()
  await rig.start()
  await new Promise(res => setTimeout(res, 800))
  assert.equal(saved().status, 'reducing')
  assert.equal((await rig.rpc('state')).workspaces.length, wsCount, 'no new workspace')
  await until(() => (async () => (await rig.rpc('state')).tabs.some((t: any) => t.id === r.tabId))(), 'its tab back')
  await end(r.tabId, 'All four read.')
  await until(() => saved().status === 'done', 'done')
  assert.equal(readFileSync(saved().steps.at(-1).outputPath, 'utf8').trim(), 'All four read.')
  await until(async () => (await chat()).some((m: any) => m.laki && /Your batch "Survey" is done/.test(m.text)), 'the bot told')

  // a failed map step holds it: Reduce with the rest
  queue.push(call('laki_bot_plan', { project: p.id, title: 'Two', steps: [{ prompt: 'apierror please' }, { prompt: 'hush: fine' }, { phase: 'reduce', prompt: 'hush: join' }] }), reply({ content: 'Card.' }))
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its wake-up ended')
  await rig.rpc('botAsk', { id: bot.id, text: 'two more' })
  const card2 = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'batch' && m.ask.act.label === 'Two'), 'its card')
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card2.ask.id, n: 1 }) // one at a time
  const fine = await until(() => saved().steps.find((x: any) => x.id === 'm2' && x.tabId), 'the second, after the first failed')
  assert.equal(saved().steps[0].status, 'failed')
  await end(fine.tabId, 'fine')
  const held = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.text === `${saved().id}:held`), 'held')
  assert.deepEqual(held.ask.options, ['Retry failed', 'Reduce with 1 result', 'Cancel batch'])
  assert.equal(saved().status, 'held')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: held.ask.id, n: 1 })
  await until(() => saved().status === 'reducing', 'reducing with the one')
  assert.equal(saved().steps[0].status, 'skipped')
  assert.ok(!existsSync(saved().steps[0].outputPath))
})
