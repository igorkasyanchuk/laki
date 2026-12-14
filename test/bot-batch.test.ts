// W8: a bot's Map-Reduce batch (botBatch.ts, laki_bot_plan): two steps on one writeScope never run together; map steps
// at once (Bot.wip at most), each into its own file; the reduce once, with every map file; a failed step holds it; a
// restart keeps it, its reduce not started twice
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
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

  // a worker lost to a crash (its workspace never saved, never deleted): failed, held for Retry, not left out
  await rig.stop()
  const file = join(rig.data, 'bots', bot.id, 'batches.json')
  const kept = JSON.parse(readFileSync(file, 'utf8'))
  const step = (id: string, phase: string, status: string, more = {}) => ({ id, phase, title: id, prompt: 'hush: x', outputPath: maps[0].outputPath, status, ...more })
  kept.push({ id: 'crash1', bot: bot.id, project: p.id, title: 'Crash', status: 'running', at: Date.now(), steps: [step('m1', 'map', 'running', { tabId: 'tab-gone', workspaceId: 'ws-gone' }), step('m2', 'map', 'done'), step('r', 'reduce', 'waiting')] })
  writeFileSync(file, JSON.stringify(kept), { mode: 0o600 })
  await rig.start()
  const crashed = () => JSON.parse(readFileSync(file, 'utf8')).find((x: any) => x.id === 'crash1')
  await until(() => crashed().status === 'held', 'held')
  assert.deepEqual([crashed().steps[0].status, crashed().steps[0].why], ['failed', 'its worker was gone after a restart'])
  await rig.rpc('botBatchCancel', { id: bot.id, batch: 'crash1' })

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

test('W8: a worker you take away (its workspace deleted or archived, its tab closed): that step left out, the rest go on; none left, the batch ends itself; the bot cancels its own', async t => {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_BATCH_SWEEP_MS: '200' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  await rig.rpc('botSet', { id: bot.id, wip: 3 })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'bots', bot.id, 'batches.json'), 'utf8')).at(-1)
  // a wake-up (a batch's end) may start between the idle check and the ask: ask again once it's done
  const ask = (text: string) => until(() => rig.rpc('botAsk', { id: bot.id, text }).then(() => true, e => (/still on the last ask/.test(e.message) ? false : Promise.reject(e))), `asked ${text}`)
  const plan = async (title: string, steps: object[]) => {
    queue.push(call('laki_bot_plan', { project: p.id, title, steps }), reply({ content: 'Card.' }))
    await ask(title)
    const card = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'batch' && m.ask.act.label === title), 'its card')
    await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
    await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  }
  await plan('Three', [{ prompt: 'hush: a' }, { prompt: 'hush: b' }, { prompt: 'hush: c' }, { phase: 'reduce', prompt: 'hush: join' }])
  const [a, b, c] = await until(() => (s => s.steps.slice(0, 3).every((x: any) => x.tabId) && s.steps)(saved()), 'three at work')
  await rig.rpc('wsRm', { id: a.workspaceId })
  await rig.rpc('tabClose', { id: c.tabId })
  await until(() => saved().steps[0].status === 'skipped' && saved().steps[2].status === 'skipped', 'two left out')
  assert.deepEqual(saved().steps.slice(0, 3).map((x: any) => x.why), ['its workspace was deleted', undefined, 'its tab was closed'])
  assert.equal(saved().status, 'running', 'the third still at work')
  await rig.rpc('hook', { tab: b.tabId, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab: b.tabId, state: 'done', payload: { last_assistant_message: 'b found' } })
  const r = await until(() => (s => s.status === 'reducing' && s.steps[3].workspaceId && s.steps[3])(saved()), 'its reduce, with the one')
  await rig.rpc('wsArchive', { id: r.workspaceId, force: true })
  await until(() => saved().status === 'failed', 'its reduce archived: failed')
  assert.equal(saved().steps[3].why, 'its workspace was archived')

  await plan('One', [{ prompt: 'hush: only' }, { phase: 'reduce', prompt: 'hush: join' }])
  const only = await until(() => saved().steps[0].workspaceId && saved().steps[0], 'at work')
  await rig.rpc('wsRm', { id: only.workspaceId })
  await until(() => saved().status === 'cancelled', 'ended itself')
  assert.equal(saved().steps[1].status, 'waiting', 'no reduce of nothing')
  await until(async () => (await chat()).some((m: any) => m.laki && /^One ended: no map step is left with a result \(hush: only: its workspace was deleted\)/.test(m.text)), 'said in its chat')
  assert.equal((await rig.rpc('state')).bots[0].batches, undefined, 'a cancelled one goes from its strip at once')

  // the bot stops one of its own (laki_bot_plan cancel: its title or id), kept to its projects too
  await rig.rpc('botSet', { id: bot.id, projects: [p.id] })
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its wake-ups ended')
  queue.length = 0
  queue.push(call('laki_bot_plan', { project: p.id, title: 'Later', steps: [{ prompt: 'hush: x' }] })) // its card ends the turn
  await ask('plan one')
  await until(async () => saved().title === 'Later' && !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'planned')
  queue.push(call('laki_bot_plan', { cancel: ' Later ' }), reply({ content: 'Stopped.' }))
  await ask('stop it')
  await until(() => saved().status === 'cancelled', 'cancelled by the bot')

  // R31: Cancel stops its workers at work (Esc, as their Stop), each step stopped, their workspaces kept and named; a
  // late turn end of one starts no reduce
  await plan('Halt', [{ title: 'Slow a', prompt: 'slow a' }, { title: 'Slow b', prompt: 'slow b' }, { phase: 'reduce', prompt: 'hush: join' }])
  const [h1, h2] = await until(() => (s => s.title === 'Halt' && s.steps.slice(0, 2).every((x: any) => x.tabId) && s.steps)(saved()), 'both at work')
  for (const x of [h1, h2]) await until(async () => (await rig.rpc('screen', { target: x.tabId })).includes('esc to interrupt'), 'at work')
  const res = await rig.rpc('botBatchCancel', { id: bot.id, batch: saved().id })
  const names = (await rig.rpc('state')).workspaces.filter((w: any) => [h1.workspaceId, h2.workspaceId].includes(w.id)).map((w: any) => w.name ?? w.id)
  assert.deepEqual([res.stopped, [...res.kept].sort()], [2, [...names].sort()])
  assert.deepEqual(saved().steps.map((x: any) => [x.status, !!x.end]), [['stopped', true], ['stopped', true], ['skipped', false]])
  for (const x of [h1, h2]) await until(async () => (await rig.rpc('screen', { target: x.tabId })).includes('Interrupted'), 'its turn stopped')
  await rig.rpc('hook', { tab: h1.tabId, state: 'done', payload: { last_assistant_message: 'late' } })
  await new Promise(r => setTimeout(r, 400))
  assert.deepEqual([saved().status, saved().steps[2].status, existsSync(h1.outputPath)], ['cancelled', 'skipped', false], 'a late end: no reduce, no result')
  assert.equal(rig.fakeLog().filter((l: any) => l.bin === 'claude' && l.args.some((a: string) => a.includes('hush: join') && a.includes('Halt'))).length, 0)
  await until(async () => (await chat()).some((m: any) => m.laki && m.text === `Cancelled the batch Halt: 2 running steps stopped; their workspaces stay: ${res.kept.join(', ')}.`), 'said in its chat')
  assert.equal((await rig.rpc('state')).workspaces.filter((w: any) => [h1.workspaceId, h2.workspaceId].includes(w.id)).length, 2, 'kept')
})
