// W8: a bot's Map-Reduce batch (botBatch.ts, laki_bot_plan): two steps on one writeScope never run together; map steps
// at once (Bot.wip at most), each into its own file; the reduce once, with every map file; a failed step holds it; a
// restart keeps it, its reduce not started twice
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { inScope, limitMark, overlaps, retryReset, stepActive, stepOver, sweptGap, validateBatch } from '../src/daemon/botBatch.ts'
import { writeNoFollow } from '../src/daemon/storageIO.ts'
import { BOT_KEY, fresh, openrouter, reply, sleep, until } from './helpers.ts'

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

test('R30: validateBatch keeps readOnly as said; a writeScope is folders, files or globs of the repo; overlaps and inScope read them', () => {
  const of = (x: object) => validateBatch([{ prompt: 'p', ...x }])
  assert.equal(of({ readOnly: true }).steps[0].readOnly, true)
  assert.match(of({ readOnly: true, writeScope: 'docs/' }).problems.join(), /m1: readOnly and a writeScope \(docs\/\): one or the other/)
  assert.match(of({ readOnly: false }).problems.join(), /m1: not readOnly: its writeScope/)
  for (const bad of ['/etc', '../x', 'src/../../y', '**/*/*/**']) assert.match(of({ writeScope: bad }).problems.join(), /inside the repo/, bad)
  const r = (x: object) => validateBatch([{ prompt: 'p' }, { prompt: 'r', phase: 'reduce', ...x }]).steps[1]
  assert.deepEqual([r({}).readOnly, r({ readOnly: true }).readOnly, r({ writeScope: 'docs' }).writeScope], [undefined, true, 'docs'], "a reduce's alone isn't read only unless said")
  for (const [s, f, yes] of [['docs/', 'docs/a/b.md', true], ['./docs', 'Docs/a.md', true], ['docs', 'docs2/a.md', false], ['src/a.ts, test/', 'test/x.ts', true], ['src/a.ts', 'src/a.tsx', false], ['src/*.ts', 'src/a.ts', true], ['src/*.ts', 'src/b/a.ts', false], ['src/**/*.ts', 'src/b/c/a.ts', true], ['*.md', 'docs/a.md', true], ['.', 'any.txt', true]] as const) assert.equal(inScope(s, f), yes, `${s} ${f}`)
  assert.ok(overlaps('src/*.ts', 'src/a.ts') && overlaps('*.md', 'docs') && overlaps('a, docs/', 'docs/x') && overlaps('.', 'x') && !overlaps('src/*.ts', 'docs'))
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
  // R30: copies of them in its own storage folder, which it reads (the bot's, in Laki's data, it may not)
  const rs = (await rig.rpc('state')).workspaces.find((w: any) => w.id === r.workspaceId).storage
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === r.workspaceId).mutedBy, 'bot', "a batch's workspace: muted for you (phone.ts botQuiet)")
  for (const x of maps) {
    assert.ok(reduces()[0].args.some((a: string) => a.includes(`$LAKI_STORAGE_FOLDER/batch-${saved().id}/inputs/${x.id}.md`) && !a.includes(x.outputPath)), x.id)
    assert.equal(readFileSync(join(rs, `batch-${saved().id}`, 'inputs', `${x.id}.md`), 'utf8').trim(), `found ${x.title}`)
  }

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
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === r.workspaceId).muted, undefined, 'its batch over: you hear it again')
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

test('R30: a step writes its result in its storage folder; one that changed a file its plan does not allow holds the batch, its reduce too, until you allow it', async t => {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'bots', bot.id, 'batches.json'), 'utf8')).at(-1)
  const ws = async (x: any) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === x.workspaceId)
  const end = async (tab: string, last: string) => {
    await rig.rpc('hook', { tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await rig.rpc('hook', { tab, state: 'done', payload: { last_assistant_message: last } })
  }
  queue.push(call('laki_bot_plan', { project: p.id, title: 'Scoped', steps: [{ title: 'Reader', prompt: 'hush: read' }, { title: 'Writer', prompt: 'hush: write', writeScope: 'docs/' }, { title: 'Linker', prompt: 'hush: link' }, { phase: 'reduce', title: 'Join', prompt: 'hush: join', readOnly: true }] }), reply({ content: 'Card.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'go' })
  const card = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'batch'), 'its card')
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  const [a, b, c] = await until(() => (s => s.steps.slice(0, 3).every((x: any) => x.tabId) && s.steps)(saved()), 'three at work')
  const id = saved().id
  const [wa, wb, wc] = [await ws(a), await ws(b), await ws(c)]
  await until(() => rig.fakeLog().some((l: any) => l.args?.some((s: string) => s.includes(`Write your result as Markdown to $LAKI_STORAGE_FOLDER/batch-${id}-m1.md`) && s.includes('Read only'))), 'told where')
  // a reader that changed a file; a writer inside its scope, and a commit outside it; a link to a file of the daemon's
  writeFileSync(join(wa.storage, `batch-${id}-m1.md`), 'what I read')
  writeFileSync(join(wa.path, 'oops.txt'), 'x')
  execFileSync('mkdir', ['-p', join(wb.path, 'docs')])
  writeFileSync(join(wb.path, 'docs', 'a.md'), 'a')
  writeFileSync(join(wb.path, 'stray.md'), 's')
  const git = (...args: string[]) => execFileSync('git', ['-C', wb.path, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args])
  git('add', '-A'), git('commit', '-qm', 'both')
  symlinkSync(join(rig.data, 'daemon.json'), join(wc.storage, `batch-${id}-m3.md`))
  for (const [x, last] of [[a, 'a done'], [b, 'b done'], [c, 'c done']] as const) await end(x.tabId, last)
  const held = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.text === `${id}:held`), 'held')
  assert.deepEqual(saved().steps.slice(0, 3).map((x: any) => [x.status, x.outside, x.why]), [
    ['failed', ['oops.txt'], "changed files, and it's read only: oops.txt"],
    ['failed', ['stray.md'], 'changed files outside docs/: stray.md'],
    ['done', undefined, undefined],
  ])
  assert.equal(readFileSync(c.outputPath, 'utf8').trim(), 'c done', 'a link is never followed')
  assert.deepEqual(held.ask.options, ['Retry failed', 'Reduce with 1 result', 'Cancel batch', 'Allow the changes'])
  assert.match(held.text, /Reader: changed files, and it's read only: oops\.txt; Writer: changed files outside docs\/: stray\.md/)
  assert.equal((await rig.rpc('state')).bots[0].batches[0].outside, 2)
  await new Promise(r => setTimeout(r, 300))
  assert.equal(saved().steps[3].status, 'waiting', 'no reduce past you')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: held.ask.id, n: 3 })
  // its reduce: their results beside its own; one that changes a file waits for you too
  const r = await until(() => (s => s.status === 'reducing' && s.steps[3].tabId && s.steps[3])(saved()), 'its reduce')
  const wr = await ws(r)
  assert.deepEqual(['m1', 'm2', 'm3'].map(m => readFileSync(join(wr.storage, `batch-${id}`, 'inputs', `${m}.md`), 'utf8').trim()), ['what I read', 'b done', 'c done'])
  writeFileSync(join(wr.path, 'README.md'), 'changed')
  writeFileSync(join(wr.storage, `batch-${id}-r.md`), 'all together')
  await end(r.tabId, 'joined')
  const again = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.text === `${id}:reduce`), 'held at its reduce')
  assert.deepEqual([saved().status, again.ask.options], ['held', ['Run it again', 'Allow the changes', 'Cancel batch']])
  await rig.rpc('botBatchRetry', { id: bot.id, batch: id }) // as Run it again
  const r2 = await until(() => (s => s.status === 'reducing' && s.steps[3].tabId && s.steps[3].workspaceId !== r.workspaceId && s.steps[3])(saved()), 'its reduce again, a new workspace')
  const w2 = await ws(r2)
  rmSync(join(w2.path, 'README.md'))
  writeFileSync(join(w2.storage, `batch-${id}-r.md`), 'all together')
  await end(r2.tabId, 'joined')
  await until(() => saved().status === 'held', 'held again')
  await rig.rpc('botBatchRetry', { id: bot.id, batch: id, allow: true })
  assert.equal(saved().status, 'done')
  assert.equal(readFileSync(r2.outputPath, 'utf8').trim(), 'all together')
  await until(async () => (await chat()).some((m: any) => m.laki && /Your batch "Scoped" is done/.test(m.text)), 'the bot told')
})

test('A30: a step with a schema: its JSON checked; a wrong one asked once more, then failed; the reduce gets the ones that matched as one list', async t => {
  assert.match(validateBatch([{ prompt: 'a', schema: '{' }]).problems.join(), /m1: its schema/)
  assert.match(validateBatch([{ prompt: 'a', schema: { type: 'thing' } }]).problems.join(), /m1: its schema/)
  assert.deepEqual(validateBatch([{ prompt: 'a', schema: '{"type":"object"}' }]).steps[0].schema, { type: 'object' })
  assert.equal(validateBatch([{ prompt: 'a' }]).steps[0].schema, undefined)

  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Typed' })
  await rig.rpc('botSet', { id: bot.id, wip: 4 })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'bots', bot.id, 'batches.json'), 'utf8')).at(-1)
  const end = async (tab: string, last: string) => {
    await rig.rpc('hook', { tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await rig.rpc('hook', { tab, state: 'done', payload: { last_assistant_message: last } })
  }
  const step = (id: string) => saved().steps.find((x: any) => x.id === id)
  const schema = { type: 'object', required: ['risk'], properties: { risk: { enum: ['low', 'high'] } } }
  const map = (x: string, more = {}) => ({ title: `Read ${x}`, prompt: `hush: read ${x}`, ...more })
  queue.push(call('laki_bot_plan', { project: p.id, title: 'Risks', steps: [map('a', { schema }), map('b', { schema: JSON.stringify(schema) }), map('c', { schema }), map('d'), { phase: 'reduce', title: 'Sum up', prompt: 'hush: sum it up' }] }), reply({ content: 'Run it.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'risks' })
  const card = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'batch'), 'its card')
  assert.match(card.text, /- Read a: read only · its result checked as JSON/)
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  await until(() => saved().steps.slice(0, 4).every((x: any) => x.tabId), 'four at work')
  const prompt = await until(() => rig.fakeLog().find((l: any) => l.args?.some((a: string) => a.includes('hush: read a')))?.args.find((a: string) => a.includes('hush: read a')), 'its prompt')
  assert.match(prompt, /matches this JSON Schema:\n\{"type":"object"/)
  const screen = (id: string) => rig.screen(step(id).tabId)

  // right at once, in a fence; wrong, then right by its file; wrong twice; none: as ever
  await end(step('m1').tabId, 'Here:\n```json\n{"risk":"low"}\n```')
  await until(() => step('m1').status === 'done', 'm1')
  assert.deepEqual(JSON.parse(readFileSync(step('m1').outputPath, 'utf8')), { risk: 'low' })
  await end(step('m2').tabId, '{"risk":"maybe"}')
  await until(async () => /didn't match the schema: \$\.risk/.test((await screen('m2')).replace(/\s+/g, ' ')), 'asked once more', 15000)
  assert.deepEqual([step('m2').status, step('m2').fixed], ['running', true])
  const store = (await rig.rpc('state')).workspaces.find((w: any) => w.id === step('m2').workspaceId).storage
  writeFileSync(join(store, `batch-${saved().id}-m2.md`), '{"risk":"high"}')
  await end(step('m2').tabId, 'Fixed it.')
  await until(() => step('m2').status === 'done', 'm2')
  assert.deepEqual(JSON.parse(readFileSync(step('m2').outputPath, 'utf8')), { risk: 'high' })
  await end(step('m4').tabId, 'plain words')
  await end(step('m3').tabId, 'no JSON here')
  await until(async () => /didn't match the schema/.test((await screen('m3')).replace(/\s+/g, ' ')), 'm3 asked once more', 15000)
  await end(step('m3').tabId, '{"risk":7}')
  await until(() => saved().status === 'held', 'held')
  assert.equal(step('m3').status, 'failed')
  assert.match(step('m3').why, /its result doesn't match its schema, asked twice: \$\.risk/)

  // on with the rest: the ones that matched in one list, each one's file beside it
  await rig.rpc('botBatchRetry', { id: bot.id, batch: saved().id, reduce: true })
  const r = await until(() => (x => x.tabId && x)(step('r')), 'its reduce')
  const at = join((await rig.rpc('state')).workspaces.find((w: any) => w.id === r.workspaceId).storage, `batch-${saved().id}`, 'inputs')
  assert.deepEqual(JSON.parse(readFileSync(join(at, 'results.json'), 'utf8')), [{ step: 'Read a', data: { risk: 'low' } }, { step: 'Read b', data: { risk: 'high' } }])
  assert.equal(readFileSync(join(at, 'm4.md'), 'utf8').trim(), 'plain words')
  const sum = await until(() => rig.fakeLog().find((l: any) => l.args?.some((a: string) => a.includes('hush: sum it up')))?.args.find((a: string) => a.includes('hush: sum it up')), "its reduce's prompt")
  assert.match(sum, /inputs\/results\.json/)
})

test('W116: a step that ended with nothing is asked for its result once, over a restart too, then failed; one with only an answer is told so to the reduce; a silent reduce fails the batch', async t => {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: ['sk', 'or', 'v1', 'fake'].join('-') })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Audit' })
  await rig.rpc('botSet', { id: bot.id, wip: 4 })
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'bots', bot.id, 'batches.json'), 'utf8')).at(-1)
  const step = (id: string) => saved().steps.find((x: { id: string }) => x.id === id)
  const end = async (tab: string, last = '') => {
    await rig.rpc('hook', { tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await rig.rpc('hook', { tab, state: 'done', payload: { last_assistant_message: last } })
  }
  const asked = async (id: string) => ((await rig.screen(step(id).tabId)).replace(/\s+/g, ' ').match(/You ended with no result\. Write it to/g) ?? []).length
  const map = (x: string) => ({ title: `Check ${x}`, prompt: `slow: check ${x}` })
  queue.push(call('laki_bot_plan', { project: p.id, title: 'Audit', steps: [map('api'), map('billing'), map('web'), { phase: 'reduce', title: 'Sum up', prompt: 'slow: sum it up' }] }), reply({ content: '' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'audit' })
  const card = await until(async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.findLast((m: { ask?: { act?: { kind: string } } }) => m.ask?.act?.kind === 'batch'), 'its card')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  await until(() => saved().steps.slice(0, 3).every((x: { tabId?: string }) => x.tabId), 'three at work')
  // silent once, asked; a restart asks no second time; its answer is its result
  await until(async () => (await rig.screen(step('m1').tabId)).includes('Working…'), 'the first prompt submitted')
  await end(step('m1').tabId)
  await until(async () => (await asked('m1')) === 1, 'asked', 15000)
  await sleep(200) // Enter follows the paste by 150 ms. An earlier restart puts the question back in the queue.
  assert.deepEqual([step('m1').status, step('m1').fixed], ['running', true])
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await rig.start()
  await until(async () => (await rig.rpc('state')).tabs.some((x: { id: string }) => x.id === step('m1').tabId), 'back')
  await new Promise(ok => setTimeout(ok, 500))
  assert.equal(step('m1').status, 'running')
  assert.ok((await asked('m1')) <= 1, 'no second question')
  await end(step('m1').tabId, 'All clear in api')
  await until(() => step('m1').status === 'done', 'm1')
  assert.deepEqual([readFileSync(step('m1').outputPath, 'utf8').trim(), step('m1').said], ['All clear in api', true])
  // its file: as ever
  const store = async (id: string) => join((await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === step(id).workspaceId).storage, `batch-${saved().id}-${id}.md`)
  writeFileSync(await store('m3'), 'the web report')
  await end(step('m3').tabId, 'Written.')
  await until(() => step('m3').status === 'done', 'm3')
  assert.equal(step('m3').said, undefined)
  // silent twice: failed, the batch held, no reduce
  await end(step('m2').tabId)
  await until(async () => step('m2').fixed && (await asked('m2')) === 1, 'm2 asked', 15000)
  await end(step('m2').tabId, '  ')
  await until(() => saved().status === 'held', 'held')
  assert.deepEqual([step('m2').status, step('m2').why, step('r').status], ['failed', 'it gave no result, asked for it twice', 'waiting'])
  // Retry failed: anew, with no old mark
  await rig.rpc('botBatchRetry', { id: bot.id, batch: saved().id })
  await until(() => step('m2').status === 'running' && step('m2').tabId, 'm2 again')
  assert.equal(step('m2').fixed, undefined)
  await end(step('m2').tabId, 'Billing rounds wrong')
  const r = await until(() => (x => x.tabId && x)(step('r')), 'its reduce')
  const sum = await until(() => rig.fakeLog().find((l: { args?: string[] }) => l.args?.some(a => a.includes('slow: sum it up')))?.args.find((a: string) => a.includes('slow: sum it up')), "its reduce's prompt")
  assert.match(sum, /- Check api: \S+m1\.md \(its last answer: it wrote no file\)\n- Check billing: \S+m2\.md \(its last answer[^\n]*\n- Check web: \S+m3\.md\n/)
  await end(r.tabId)
  await until(async () => (await asked('r')) === 1, 'the reduce asked', 15000)
  await end(r.tabId)
  await until(() => saved().status === 'failed', 'never done')
  assert.match(step('r').why, /it gave no result/)
})

test('A34: a step with a schema that also changed a file outside its scope: allowed, its JSON is still checked; a wrong one is asked once more, the files you allowed not held again', async t => {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Typed' })
  await rig.rpc('botSet', { id: bot.id, wip: 4 })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'bots', bot.id, 'batches.json'), 'utf8')).at(-1)
  const step = (id: string) => saved().steps.find((x: any) => x.id === id)
  const path = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === step(id).workspaceId)
  const end = async (id: string, last: string) => {
    const tab = step(id).tabId
    await rig.rpc('hook', { tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await rig.rpc('hook', { tab, state: 'done', payload: { last_assistant_message: last } })
  }
  const schema = { type: 'object', required: ['risk'], properties: { risk: { enum: ['low', 'high'] } } }
  const map = (x: string) => ({ title: `Read ${x}`, prompt: `hush: read ${x}`, schema, writeScope: `docs/${x}/` })
  queue.push(call('laki_bot_plan', { project: p.id, title: 'Risks', steps: [map('a'), map('b'), { phase: 'reduce', title: 'Sum up', prompt: 'hush: sum it up', schema, readOnly: true }] }), reply({ content: 'Run it.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'risks' })
  const card = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'batch'), 'its card')
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  await until(() => step('m1').tabId && step('m2').tabId, 'two at work')
  for (const id of ['m1', 'm2']) writeFileSync(join((await path(id)).path, 'stray.md'), 's')
  await end('m1', 'Here:\n```json\n{"risk":"low"}\n```')
  await end('m2', '{"risk":"maybe"}')
  await until(() => saved().status === 'held', 'held')
  assert.deepEqual([step('m1').outside, step('m2').outside], [['stray.md'], ['stray.md']])
  await rig.rpc('botBatchRetry', { id: bot.id, batch: saved().id, allow: true })
  // the right one is JSON alone now; the wrong one is asked again, its reduce waits for it
  await until(() => step('m1').status === 'done', 'm1')
  assert.deepEqual(JSON.parse(readFileSync(step('m1').outputPath, 'utf8')), { risk: 'low' })
  assert.deepEqual([step('m2').status, step('m2').fixed, saved().status, step('r').status], ['running', true, 'running', 'waiting'])
  await until(async () => /didn't match the schema: \$\.risk/.test((await rig.screen(step('m2').tabId)).replace(/\s+/g, ' ')), 'asked once more', 15000)
  await end('m2', '{"risk":"high"}')
  const r = await until(() => (x => x.tabId && x)(step('r')), 'its reduce: not held for stray.md again')
  const at = join((await path('r')).storage, `batch-${saved().id}`, 'inputs')
  assert.deepEqual(JSON.parse(readFileSync(join(at, 'results.json'), 'utf8')), [{ step: 'Read a', data: { risk: 'low' } }, { step: 'Read b', data: { risk: 'high' } }])
  // its reduce the same way: wrong twice fails the batch with why, never a done with no JSON
  writeFileSync(join((await path('r')).path, 'README.md'), 'changed')
  await end('r', 'no JSON')
  await until(() => saved().status === 'held', 'its reduce held')
  await rig.rpc('botBatchRetry', { id: bot.id, batch: saved().id, allow: true })
  assert.deepEqual([saved().status, step('r').status], ['reducing', 'running'])
  await until(async () => /didn't match the schema/.test((await rig.screen(r.tabId)).replace(/\s+/g, ' ')), 'the reduce asked once more', 15000)
  await end('r', '{"risk":"high"}')
  await until(() => saved().status === 'done', 'done')
  assert.deepEqual(JSON.parse(readFileSync(step('r').outputPath, 'utf8')), { risk: 'high' })
})

// R76: a worker that can't go on fails its step (stuck.ts: its process ended mid-turn), its batch held for Retry; a
// restart types the prompt again into a step whose turn never started, once; maxMinutes kept to 1 to 1440
test('R76: a worker that exits mid-turn fails its step, the batch held (Retry failed, Reduce with the rest); a step never begun is typed again after a restart', async t => {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'bots', bot.id, 'batches.json'), 'utf8')).at(-1)
  const steps = [{ title: 'Quit', prompt: 'hush: quit' }, { title: 'Fine', prompt: 'hush: fine' }, { phase: 'reduce', prompt: 'hush: join' }]
  await assert.rejects(rig.rpc('botPlan', { project: p.id, title: 'Bad', steps, maxMinutes: 0, bot: bot.id, botKey: BOT_KEY }), /maxMinutes: a whole number, 1 to 1440/)
  queue.push(call('laki_bot_plan', { project: p.id, title: 'Two', steps, maxMinutes: 90 }), reply({ content: 'Card.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'two' })
  const card = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'batch'), 'its card')
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  assert.equal(saved().maxMinutes, 90)
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  const [quit, fine] = await until(() => (s => s.steps.slice(0, 2).every((x: any) => x.tabId) && s.steps)(saved()), 'both at work')
  // its turn begun (heard), then its process gone
  await rig.rpc('hook', { tab: quit.tabId, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await until(() => saved().steps[0].began === true, 'begun')
  await rig.rpc('input', { tab: quit.tabId, data: 'exit\r' })
  await until(() => saved().steps[0].status === 'failed', 'failed')
  assert.equal(saved().steps[0].why, 'its agent exited mid-turn')
  // the other never began: typed again after a restart, once
  assert.equal(saved().steps[1].began, undefined)
  await rig.stop()
  await rig.start()
  await until(() => saved().steps[1].began === true, 'typed again')
  await until(() => /its prompt typed again/.test(rig.out), 'said in its log')
  await rig.rpc('hook', { tab: fine.tabId, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab: fine.tabId, state: 'done', payload: { last_assistant_message: 'fine' } })
  const held = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.text === `${saved().id}:held`), 'held')
  assert.deepEqual(held.ask.options, ['Retry failed', 'Reduce with 1 result', 'Cancel batch'])
  assert.match(held.text, /Quit: its agent exited mid-turn/)
  // F55: its reduce fails on its own (its agent exits): Retry reduce runs it alone again, its maps kept; with a map's
  // result gone it's refused, naming it
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: held.ask.id, n: 1 })
  const r = await until(() => (x => x.tabId && x)(saved().steps[2]), 'its reduce at work')
  assert.equal(await rig.rpc('botBatchRetry', { id: bot.id, batch: saved().id }).catch((e: Error) => /isn't held: it's reducing/.test(e.message)), true)
  await rig.rpc('hook', { tab: r.tabId, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await until(() => saved().steps[2].began === true, 'its reduce begun')
  await rig.rpc('input', { tab: r.tabId, data: 'exit\r' })
  await until(() => saved().status === 'failed', 'the batch failed')
  const kept = saved().steps[1]
  const was = readFileSync(kept.outputPath, 'utf8')
  rmSync(kept.outputPath)
  await assert.rejects(rig.rpc('botBatchRetry', { id: bot.id, batch: saved().id }), new RegExp(`can't be reduced again: Fine's result is gone \\(${kept.outputPath}`))
  assert.equal(saved().status, 'failed')
  writeFileSync(kept.outputPath, was)
  await rig.rpc('botBatchRetry', { id: bot.id, batch: saved().id })
  const again = await until(() => (x => x.tabId && x.tabId !== r.tabId && x)(saved().steps[2]), 'a new reduce')
  assert.deepEqual([saved().status, saved().end, saved().steps[1].workspaceId], ['reducing', undefined, kept.workspaceId], 'its map as it was')
  await rig.rpc('hook', { tab: again.tabId, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab: again.tabId, state: 'done', payload: { last_assistant_message: 'joined' } })
  await until(() => saved().status === 'done', 'the batch done')
})

// R99: a restart while a step was starting (running, no tab yet): only that one fails; the next, started as the batch
// goes on, is never taken for a lost one, and its workspace isn't stopped
test('R99: a restart mid-start fails only the lost step; the next one starts and keeps its workspace', async t => {
  const or = await openrouter(t, [], () => reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  await rig.stop()
  const file = join(rig.data, 'bots', bot.id, 'batches.json')
  mkdirSync(join(rig.data, 'bots', bot.id), { recursive: true })
  const step = (id: string, phase: string, status: string) => ({ id, phase, title: id, prompt: `hush: ${id}`, outputPath: join(rig.home, `${id}.md`), status })
  writeFileSync(file, JSON.stringify([{ id: 'seq1', bot: bot.id, project: p.id, title: 'Seq', status: 'running', sequential: true, at: Date.now(), steps: [step('m1', 'map', 'running'), step('m2', 'map', 'waiting'), step('r', 'reduce', 'waiting')] }]), { mode: 0o600 })
  await rig.start()
  const b = () => JSON.parse(readFileSync(file, 'utf8')).find((x: any) => x.id === 'seq1')
  await until(() => b().steps[1].workspaceId && b().steps[1].tabId, 'the second started')
  assert.deepEqual(b().steps.map((x: any) => x.status), ['failed', 'running', 'waiting'])
  assert.equal(b().steps[0].why, 'its worker was gone after a restart')
  await new Promise(res => setTimeout(res, 800))
  assert.equal(b().steps[1].status, 'running', 'still at work')
  assert.ok((await rig.rpc('state')).workspaces.some((w: any) => w.id === b().steps[1].workspaceId), 'its workspace kept')
})

// S65: a reduce step's inputs go into its storage folder, its agent's to write too: a linked inputs folder or file is
// never written through (botBatch's start writes them with writeNoFollow)
test('a batch reduce\'s inputs: a symlinked inputs folder or file is not written through', t => {
  const dir = mkdtempSync(join(tmpdir(), 'laki-batch-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const storage = join(dir, 'storage')
  const away = join(dir, 'away')
  mkdirSync(join(storage, 'batch-b1'), { recursive: true })
  mkdirSync(away)
  symlinkSync(away, join(storage, 'batch-b1', 'inputs'))
  assert.throws(() => writeNoFollow(storage, join(storage, 'batch-b1', 'inputs', 'm1.md'), 'x'), /outside its storage folder/)
  assert.equal(existsSync(join(away, 'm1.md')), false)
  mkdirSync(join(storage, 'batch-b2', 'inputs'), { recursive: true })
  writeFileSync(join(dir, 'yours.json'), '{}')
  symlinkSync(join(dir, 'yours.json'), join(storage, 'batch-b2', 'inputs', 'results.json'))
  assert.throws(() => writeNoFollow(storage, join(storage, 'batch-b2', 'inputs', 'results.json'), '[]'), /ELOOP|symbolic|a link, not a file/)
  assert.equal(readFileSync(join(dir, 'yours.json'), 'utf8'), '{}')
  writeNoFollow(storage, join(storage, 'batch-b2', 'inputs', 'm1.md'), 'ok')
  assert.equal(statSync(join(storage, 'batch-b2', 'inputs', 'm1.md')).mode & 0o777, 0o600)
})

// R83: a step's time limit counts its work, not the wall's clock: never stopped at its plan limit, its wait there and
// the Mac's sleep taken off; one really over its minutes of work still is
test('R83: a batch step at its plan limit 90 minutes, or across a 2-hour sleep, is not stopped; 61 active minutes is', () => {
  const MIN = 60_000
  const none = () => 0
  // at its limit now, 90 minutes in: never over
  assert.equal(stepOver(60, { at: 0, limitAt: 5 * MIN }, 95 * MIN, true, none), false)
  // its limit marked, then lifted: the wait taken off
  const x: any = { at: 0, status: 'running' }
  assert.equal(limitMark(x, true, 5 * MIN), true)
  assert.equal(limitMark(x, true, 50 * MIN), false, 'still at it: nothing new')
  assert.equal(limitMark(x, false, 95 * MIN), true)
  assert.deepEqual([x.paused, x.limitAt], [90 * MIN, undefined])
  assert.equal(stepOver(60, x, 100 * MIN, false, none), false, '10 minutes of work')
  assert.equal(stepOver(60, x, 156 * MIN, false, none), true, '66 minutes of work')
  // across a 2-hour sleep: 30 minutes of work
  const slept = (from: number, to: number) => Math.max(0, Math.min(to, 140 * MIN) - Math.max(from, 20 * MIN))
  assert.equal(stepOver(60, { at: 0 }, 150 * MIN, false, slept), false)
  // really over: 61 active minutes
  assert.equal(stepOver(60, { at: 0 }, 61 * MIN, false, none), true)
  assert.equal(stepOver(60, { at: 0 }, 59 * MIN, false, none), false)
})

// A85: under the user's ceiling acceptEdits a bot's step runs codex in Accept edits (-s workspace-write -a never); a step
// asking for more is refused, naming the ceiling
test('A85: a batch step under the permission ceiling starts codex in Accept edits; one above it refused', async t => {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  await rig.rpc('permCeiling', { max: 'acceptEdits' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  await assert.rejects(rig.rpc('botPlan', { project: p.id, title: 'Too high', steps: [{ prompt: 'x', preset: 'codex', perm: 'auto' }], bot: bot.id, botKey: BOT_KEY }), /within the permission ceiling \(acceptEdits\)/)
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  queue.push(call('laki_bot_plan', { project: p.id, title: 'Codex', steps: [{ prompt: 'hush: a', preset: 'codex', perm: 'acceptEdits' }] }), reply({ content: 'Card.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'Codex' })
  const card = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'batch'), 'its card')
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  await until(() => rig.fakeLog().some((l: any) => l.bin === 'codex' && l.args.join(' ').includes('-s workspace-write -a never')), 'codex in Accept edits')
})

// R98: a step tried again starts clean: its last try's pauses, plan-limit mark and typed-again mark gone, its plan,
// schema, preset, model and effort kept; its time counts from its new start
test('R98: a retried step loses paused, limitAt and began; stepActive counts from the new at', () => {
  const x = { id: 'm1', phase: 'map', title: 't', prompt: 'p', preset: 'codex', model: 'gpt-5', effort: 'high', schema: { type: 'object' }, status: 'failed', at: 1000, paused: 50_000, limitAt: 2000, began: true, why: 'its time limit' } as any
  Object.assign(x, retryReset())
  assert.deepEqual([x.paused, x.limitAt, x.began, x.at, x.status], [undefined, undefined, undefined, undefined, 'waiting'])
  assert.deepEqual([x.preset, x.model, x.effort, x.prompt, x.schema], ['codex', 'gpt-5', 'high', 'p', { type: 'object' }])
  x.at = 10_000
  assert.equal(stepActive(x, 70_000, () => 0), 60_000, 'from the new start, nothing of the old pauses')
})

// A89: a worker's question reaches its bot: its workspace is unfollowed (the batch tells its ends) yet muted for you
test('A89: a batch worker’s question comes to its bot once, its answer resumes the step; a bot that can’t answer: not muted', async t => {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  await rig.rpc('botSet', { id: bot.id, answerAgents: true })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'bots', bot.id, 'batches.json'), 'utf8')).at(-1)
  const muted = async (ws: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws).mutedBy
  queue.push(call('laki_bot_plan', { project: p.id, title: 'Paint', steps: [{ title: 'Pick', prompt: 'quiz' }] }), reply({ content: 'Card.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'paint' })
  const card = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'batch'), 'its card')
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  const x = await until(() => (s => s?.tabId && s)(saved().steps[0]), 'its worker')
  const lines = async () => (await chat()).filter((m: any) => /your batch "Paint", step "Pick": its agent asks/.test(m.text ?? ''))
  await until(async () => (await lines()).length === 1, 'the question in its chat')
  const said = (await lines())[0].text
  assert.ok(said.includes(x.workspaceId) && said.includes(x.tabId) && /Which color\?/.test(said) && /1\. /.test(said), said)
  await until(async () => (await muted(x.workspaceId)) === 'bot', 'muted: the bot can answer')
  // it can't answer: yours, so not muted
  await rig.rpc('botSet', { id: bot.id, answerAgents: false })
  assert.equal(await muted(x.workspaceId), undefined)
  await rig.rpc('botSet', { id: bot.id, answerAgents: true })
  // its answer, though it doesn't follow that workspace
  queue.push(call('laki_answer', { ws: x.workspaceId, tab: x.tabId, n: 1 }), reply({ content: 'Answered.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'answer it' })
  await until(async () => (await rig.rpc('state')).tabs.find((y: any) => y.id === x.tabId).status !== 'waiting', 'the worker goes on')
  await rig.rpc('hook', { tab: x.tabId, state: 'done', payload: { last_assistant_message: 'painted' } })
  await until(() => saved().steps[0].status === 'done', 'its step done')
  assert.equal((await lines()).length, 1, 'told once')
})

// A126: in a batch's workspace only its step's own tab is its bot's: a tab of yours there that asks is told to you, once
test('A126: your own tab in a batch worker’s workspace asks: one push, nothing for its bot; the worker’s question still its bot’s; your mute holds', async t => {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_PUSH_WAIT_MS: '100' } })
  const got: { tab: string; event: string }[] = []
  const srv = createServer(async (q, r) => {
    let body = ''
    for await (const c of q) body += c
    got.push(JSON.parse(body))
    r.end('ok')
  })
  await new Promise<void>(ok => srv.listen(0, '127.0.0.1', ok))
  t.after(() => srv.close())
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true, webhook: { url: `http://127.0.0.1:${(srv.address() as { port: number }).port}/topic`, format: 'json' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  await rig.rpc('botSet', { id: bot.id, answerAgents: true })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  queue.push(call('laki_bot_plan', { project: p.id, title: 'Paint', steps: [{ title: 'Pick', prompt: 'quiz' }] }), reply({ content: 'Card.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'paint' })
  const card = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'batch'), 'its card')
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  const x = await until(() => (s => s?.tabId && s)(JSON.parse(readFileSync(join(rig.data, 'bots', bot.id, 'batches.json'), 'utf8')).at(-1).steps[0]), 'its worker')
  const asked = async () => (await chat()).filter((m: any) => /its agent asks/.test(m.text ?? ''))
  await until(async () => (await asked()).length === 1, 'the worker’s question in its chat')
  const waits = (id: string) => until(async () => (await rig.rpc('state')).tabs.find((y: any) => y.id === id)?.ask?.options?.length, `${id} asks`)
  const mine = await rig.rpc('tabNew', { ws: x.workspaceId, preset: 'claude', prompt: 'quiz' })
  await waits(mine.id)
  await until(() => got.some(y => y.tab === mine.id), 'your tab’s push')
  await sleep(500)
  assert.deepEqual(got.filter(y => y.tab /* M45: its plan's card, no tab's */).map(y => [y.tab === mine.id ? 'mine' : y.tab === x.tabId ? 'its' : y.tab, y.event]), [['mine', 'waiting']])
  assert.equal((await asked()).length, 1, 'its bot hears of its own alone')
  // muted by you: neither
  await rig.rpc('wsSet', { id: x.workspaceId, muted: true })
  const more = await rig.rpc('tabNew', { ws: x.workspaceId, preset: 'claude', prompt: 'quiz' })
  await waits(more.id)
  await sleep(600)
  assert.equal(got.filter(y => y.tab).length, 1)
})

// A76: a batch's steps opened: how each stands, a result read from its batch's folder alone, one failed step tried again
test('A76: botBatchRead reads a step in its batch folder only; botBatchRetry step tries that one again, the others left', async t => {
  const rig = await fresh(t)
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  const file = join(rig.data, 'bots', bot.id, 'batches.json')
  const dir = join(rig.data, 'bots', bot.id, 'batches', 'open1')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  writeFileSync(join(dir, 'map-1.md'), '# Found\n\nTwo files.\n')
  writeFileSync(join(rig.home, 'secret.txt'), 'not yours')
  symlinkSync(join(rig.home, 'secret.txt'), join(dir, 'map-3.md'))
  const step = (id: string, status: string, outputPath: string, more = {}) => ({ id, phase: id === 'r' ? 'reduce' : 'map', title: `Step ${id}`, prompt: 'hush: x', outputPath, status, ...more })
  const steps = [step('m1', 'done', join(dir, 'map-1.md')), step('m2', 'failed', join(rig.home, 'secret.txt'), { why: 'its agent stopped' }), step('m3', 'failed', join(dir, 'map-3.md'), { why: 'too long' }), step('r', 'waiting', join(dir, 'reduce.md'))]
  await rig.stop()
  writeFileSync(file, JSON.stringify([{ id: 'open1', bot: bot.id, project: p.id, title: 'Open me', status: 'held', at: Date.now(), steps }]), { mode: 0o600 })
  await rig.start()
  const batch = async () => (await rig.rpc('state')).bots[0].batches[0]
  assert.deepEqual((await batch()).steps.map((x: any) => [x.id, x.status, x.why, !!x.result]), [['m1', 'done', undefined, true], ['m2', 'failed', 'its agent stopped', false], ['m3', 'failed', 'too long', false], ['r', 'waiting', undefined, false]])
  const read = (id: string) => rig.rpc('botBatchRead', { id: bot.id, batch: 'open1', step: id })
  assert.deepEqual(await read('m1'), { text: '# Found\n\nTwo files.\n' })
  await assert.rejects(read('m2'), /isn't in its batch's folder: not read/)
  await assert.rejects(read('m3'), /Step m3 has no result/, 'a link out of it')
  await assert.rejects(read('../m1'), /no step/)
  await assert.rejects(read('r'), /Step r has no result/)
  // one alone: the other failed one stays, and holds it again as this one ends
  const retry = (o: object) => rig.rpc('botBatchRetry', { id: bot.id, batch: 'open1', ...o })
  await assert.rejects(retry({ step: 'm1' }), /no failed step m1/)
  await assert.rejects(retry({ step: 'm3', reduce: true }), /never with reduce/)
  await retry({ step: 'm3' })
  const x = await until(() => JSON.parse(readFileSync(file, 'utf8'))[0].steps.find((y: any) => y.id === 'm3' && y.tabId), 'at work')
  assert.deepEqual((await batch()).steps.map((y: any) => y.status), ['done', 'failed', 'running', 'waiting'])
  await rig.rpc('hook', { tab: x.tabId, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab: x.tabId, state: 'done', payload: { last_assistant_message: 'found m3' } })
  await until(async () => (await batch()).status === 'held', 'held for the other')
  assert.deepEqual((await batch()).steps.map((y: any) => y.status), ['done', 'failed', 'done', 'waiting'])
  assert.equal(readFileSync(join(rig.home, 'secret.txt'), 'utf8'), 'not yours', 'nothing written or removed past its folder')
  assert.equal((await read('m3')).text.trim(), 'found m3')
})

test('A81: a step that names a model and no profile goes to the agent that runs it, with an effort too; an unknown model or an effort it has not: refused', async t => {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  const plan = async (step: object) => {
    queue.push(call('laki_bot_plan', { project: p.id, title: 'One', steps: [{ prompt: 'hush: a', ...step }] }))
    await rig.rpc('botAsk', { id: bot.id, text: 'plan it' })
    const chat = await until(async () => (x => !queue.length && !x.busy && x.chat)(await rig.rpc('aiState', { chat: `bot:${bot.id}` })), 'its turn ended')
    return String(chat.findLast((m: any) => m.trace).trace.at(-1).result)
  }
  const first = async () => (await rig.rpc('state')).bots[0].batches.at(-1).steps[0]
  await plan({ model: 'gpt-x' })
  assert.deepEqual([(await first()).preset, (await first()).model], ['codex', 'gpt-x'])
  await plan({ model: 'gpt-x', effort: 'high' })
  const x = await first()
  assert.deepEqual([x.preset, x.model, x.effort], ['codex', 'gpt-x', 'high'])
  assert.match(x.rec, /codex: gpt-x\/high/)
  await plan({ model: 'claude-opus-5-6', effort: 'max' })
  assert.deepEqual([(await first()).preset, (await first()).model, (await first()).effort], ['claude', 'claude-opus-5-6', 'max'], 'a full name')
  assert.match(await plan({ model: 'gpt-nope-9' }), /m1: no profile here runs the model gpt-nope-9/)
  assert.match(await plan({ model: 'gpt-x', effort: 'turbo' }), /effort turbo\?/)
  assert.match(await plan({ preset: 'claude', effort: 'minimal' }), /effort minimal\? low, medium/)
  assert.equal((await first()).model, 'claude-opus-5-6', 'none planned')
})

// A91: an API error Laki sends continue after (settings.continueOnError) is no end of a step
async function errored(t: TestContext, env: Record<string, string>, prompts: string[]) {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_BATCH_SWEEP_MS: '200', ...env } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true, continueOnError: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  queue.push(call('laki_bot_plan', { project: p.id, title: 'Errs', steps: prompts.map(prompt => ({ prompt })) }))
  await rig.rpc('botAsk', { id: bot.id, text: 'plan it' })
  const card = (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.findLast((m: any) => m.ask)
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'bots', bot.id, 'batches.json'), 'utf8')).at(-1)
  const step = (id: string) => saved().steps.find((x: any) => x.id === id)
  const view = async () => (await rig.rpc('state')).bots[0].batches[0]
  return { rig, saved, step, view }
}
test('A91: a step whose agent stops on an API error goes on with the continue Laki sends: done, one reduce', async t => {
  const { rig, saved, step, view } = await errored(t, { LAKI_CONTINUE_MS: '1500' }, ['apierror please'])
  await until(() => step('m1').goesOnBy, 'it stopped on the error')
  assert.deepEqual([saved().status, step('m1').status, (await view()).map.goesOn], ['running', 'running', 1])
  assert.match((await view()).steps[0].why, /^continues after an API error \(its agent stopped on an error/)
  await until(() => step('m1').status === 'done', 'continued, then done')
  assert.equal(step('m1').goesOnBy, undefined)
  await until(() => step('r').tabId, 'its reduce')
  await sleep(400)
  assert.equal(rig.fakeLog().filter((l: any) => l.bin === 'claude' && l.args.some((a: string) => a.includes('The reduce step of'))).length, 1)
})
test('A91: an error again after the continue fails the step at once; a continue Laki skipped, once its time is past', async t => {
  const { rig, step } = await errored(t, { LAKI_CONTINUE_MS: '300', LAKI_BATCH_GOES_ON_MS: '1500', FAKE_CONTINUE_FAILS: '1' }, ['apierror please', 'hush: quiet'])
  await until(() => step('m1').status === 'failed', 'failed twice')
  assert.match(step('m1').why, /^its agent stopped on an error: /)
  const tab = await until(() => step('m2').tabId, 'the other at work')
  await until(async () => (await rig.tab(step('m2').workspaceId))?.resumeId, 'its agent up')
  await rig.rpc('hook', { tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('input', { tab, data: 'half a line' }) // yours: Laki types no continue over it
  await rig.rpc('hook', { tab, state: 'failed', payload: { hook_event_name: 'StopFailure', error: 'server_error', error_details: 'API Error: 500' } })
  assert.equal(step('m2').status, 'running')
  await until(() => step('m2').status === 'failed', 'never continued')
  assert.match(step('m2').why, /^its agent stopped on an error/)
})

test("A97: a batch planned in a thread: its failed step's card there while another chat is at work; the row's Retry closes it there; its end tells that thread", async t => {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  const th = await rig.rpc('botThread', { id: bot.id, op: 'new', title: 'Survey' })
  const of = async (thread?: string) => rig.rpc('aiState', { chat: `bot:${bot.id}${thread ? `:${thread}` : ''}` })
  queue.push(call('laki_bot_plan', { project: p.id, title: 'Two', steps: [{ prompt: 'hush: a' }] }))
  await rig.rpc('botAsk', { id: bot.id, thread: th.id, text: 'plan it' })
  const card = (await of(th.id)).chat.findLast((m: any) => m.ask)
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}:${th.id}`, id: card.ask.id, n: 0 })
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'bots', bot.id, 'batches.json'), 'utf8')).at(-1)
  assert.equal(saved().thread, th.id)
  const step = (id: string) => until(() => saved().steps.find((x: any) => x.id === id && x.tabId && x.status === 'running'), `${id} at work`)
  const end = async (tab: string, state: string, payload: object) => {
    await rig.rpc('hook', { tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await rig.rpc('hook', { tab, state, payload })
  }
  const first = await step('m1')
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === first.workspaceId).fromBot.thread, th.id)
  // the main chat at work as the step fails
  queue.push({ delay: 2500, ...reply({ content: 'Slow.' }) })
  const slow = rig.rpc('botAsk', { id: bot.id, text: 'take your time' })
  await until(async () => (await of()).busy, 'at work')
  await end(first.tabId, 'failed', { hook_event_name: 'StopFailure', error: 'server_error' })
  const held = await until(async () => (await of(th.id)).chat.find((m: any) => m.ask?.act?.text === `${saved().id}:held`), 'its card in the thread')
  assert.ok(!(await of()).chat.some((m: any) => m.ask), 'none in the main chat')
  await slow
  assert.ok((await of()).chat.some((m: any) => m.laki && m.lane === th.id && /Two asks you: in its thread/.test(m.text)), 'the main chat says where')
  await rig.rpc('botBatchRetry', { id: bot.id, batch: saved().id })
  assert.equal((await of(th.id)).chat.find((m: any) => m.ask?.id === held.ask.id).ask.picked, 'Answered in its batch')
  await end((await step('m1')).tabId, 'done', { last_assistant_message: 'a' })
  await end((await step('r')).tabId, 'done', { last_assistant_message: 'all' })
  await until(async () => (await of(th.id)).chat.some((m: any) => m.laki && /Your batch "Two" is done/.test(m.text)), 'its end in the thread')
  assert.ok(!(await of()).chat.some((m: any) => /Your batch/.test(m.text)))
})

test('A91: a Mac asleep between two sweeps moves a step that goes on after an API error on, never fails it', () => {
  assert.deepEqual([sweptGap(0, 9e6), sweptGap(1e6, 1e6 + 5000), sweptGap(1e6, 1e6 + 3_600_000)], [0, 0, 3_600_000])
})

// a bot's batch as saved, running from the daemon's start: map steps (their prompts, scopes), then the reduce
async function seeded(t: TestContext, o: { env?: Record<string, string>; config?: object; wip?: number; batches: { id: string; steps: object[] }[] }) {
  const or = await openrouter(t, [], () => reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_BATCH_SWEEP_MS: '200', ...o.env } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  if (o.config) await rig.rpc('projectSet', { id: p.id, config: o.config })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  if (o.wip) await rig.rpc('botSet', { id: bot.id, wip: o.wip })
  await rig.stop()
  const file = join(rig.data, 'bots', bot.id, 'batches.json')
  mkdirSync(join(rig.data, 'bots', bot.id), { recursive: true })
  const step = (b: string, x: object, i: number, all: object[]) => (id => ({ id, phase: id === 'r' ? 'reduce' : 'map', title: `${b} ${id}`, prompt: `hush: ${id}`, outputPath: join(rig.data, 'bots', bot.id, 'batches', b, `${id}.md`), status: 'waiting', ...x }))(i === all.length - 1 ? 'r' : `m${i + 1}`)
  for (const b of o.batches) mkdirSync(join(rig.data, 'bots', bot.id, 'batches', b.id), { recursive: true })
  writeFileSync(file, JSON.stringify(o.batches.map(b => ({ id: b.id, bot: bot.id, project: p.id, title: b.id, status: 'running', at: Date.now(), steps: b.steps.map((x, i, all) => step(b.id, x, i, all)) }))), { mode: 0o600 })
  await rig.start()
  const saved = (id = o.batches[0].id) => JSON.parse(readFileSync(file, 'utf8')).find((x: any) => x.id === id)
  const at = (id: string, b?: string) => saved(b).steps.find((x: any) => x.id === id)
  const up = (id: string, b?: string) => until(async () => (at(id, b).tabId && (await rig.tab(at(id, b).workspaceId))?.resumeId ? at(id, b) : undefined), `${id} at work`)
  const end = async (tab: string, last: string) => {
    await rig.rpc('hook', { tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await rig.rpc('hook', { tab, state: 'done', payload: { last_assistant_message: last } })
  }
  return { rig, p, bot, saved, at, up, end }
}
const wsPath = async (rig: any, id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id).path
const CHECKED = [{ id: 'chk', steps: [{ writeScope: 'docs' }, {}] }]

test('W56: a step ends once its Done check passed: a failed one goes back to its agent, the reduce reads the answer that passed; past its tries it holds the batch', async t => {
  const { rig, p, saved, at, up, end } = await seeded(t, { env: { FAKE_TURN_MS: '1200' }, config: { test: 'test -f docs/ok.txt', check: { steps: ['test'] } }, batches: CHECKED })
  const m = await up('m1')
  const dir = join(await wsPath(rig, m.workspaceId), 'docs')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'a.md'), 'one\n')
  await end(m.tabId, 'the first answer')
  const check = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === m.workspaceId).check
  await until(async () => (await check())?.status === 'failed', 'its check failed')
  await sleep(300)
  assert.deepEqual([saved().status, at('m1').status, at('r').status, at('m1').checkingAt], ['running', 'running', 'waiting', undefined], 'its agent works on it')
  writeFileSync(join(dir, 'ok.txt'), 'fixed\n') // in the turn the failure went back in
  const r = await up('r')
  assert.equal((await check()).status, 'passed')
  const got = readFileSync(at('m1').outputPath, 'utf8')
  assert.match(got, /Laki checked your work/, 'the answer of the turn that passed (the fake says what it was told)')
  assert.doesNotMatch(got, /the first answer/)
  assert.equal(readFileSync(join((await rig.rpc('state')).workspaces.find((w: any) => w.id === r.workspaceId).storage, 'batch-chk/inputs/m1.md'), 'utf8'), got)
  // its reduce changes something, and its check never passes: over to you, the batch failed
  await rig.rpc('projectSet', { id: p.id, config: { test: 'false', check: { steps: ['test'] } } })
  writeFileSync(join(await wsPath(rig, r.workspaceId), 'sum.md'), 'x\n')
  await end(r.tabId, 'summed up')
  await until(() => saved().status === 'failed', 'its reduce failed', 30000)
  assert.equal(at('r').why, 'its Done check failed again')
})

// W68: a turn that ends while the one before it is checked has a check of its own: that one ends the step
test("W68: a turn of yours that ends while the step's check runs: that check's pass doesn't end the step; its own check, failed, goes back to the agent, and the answer that passed is the step's", async t => {
  const dir = mkdtempSync(join(tmpdir(), 'laki-w68-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const f = (n: string) => join(dir, n)
  const test = `[ -e ${f('ok')} ] && exit 0; [ -e ${f('first')} ] && exit 1; touch ${f('first')}; while [ ! -e ${f('go')} ]; do sleep 0.1; done`
  const { rig, bot, saved, at, up, end } = await seeded(t, { env: { FAKE_TURN_MS: '1200' }, config: { test, check: { steps: ['test'] } }, batches: CHECKED })
  const m = await up('m1')
  const docs = join(await wsPath(rig, m.workspaceId), 'docs')
  mkdirSync(docs, { recursive: true })
  writeFileSync(join(docs, 'a.md'), 'one\n')
  const check = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === m.workspaceId).check
  await end(m.tabId, 'answer A')
  await until(() => existsSync(f('first')), 'its check runs')
  writeFileSync(join(docs, 'b.md'), 'two\n')
  await end(m.tabId, 'answer B')
  await until(() => at('m1').last === 'answer B', "B's end heard")
  const n = (await check()).at
  writeFileSync(f('go'), '')
  await until(async () => (c => c.at !== n && c.status === 'failed')(await check()), "A's passed, then B's failed")
  assert.deepEqual([saved().status, at('m1').status, at('r').status], ['running', 'running', 'waiting'], 'the step goes on')
  assert.equal(existsSync(at('m1').outputPath), false)
  writeFileSync(f('ok'), '')
  await until(() => at('m1').status === 'done', 'the turn it went back in passed')
  assert.doesNotMatch(readFileSync(at('m1').outputPath, 'utf8'), /answer [AB]/)
  assert.ok(bot.id)
})

// W68: a newer turn that changed nothing has nothing to check: how the check it waited on ended is its end too
test("W68: a turn that changed nothing, ended while the check that goes over runs: the step fails, never done; its check taken away meanwhile: its end as it was", async t => {
  const dir = mkdtempSync(join(tmpdir(), 'laki-w68-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const f = (n: string) => join(dir, n)
  // its first three runs fail at once, its last try waits for go
  const test = `echo >> ${f('n')}; [ $(wc -l < ${f('n')}) -ge 4 ] || exit 1; while [ ! -e ${f('go')} ]; do sleep 0.1; done; exit 1`
  const { rig, p, at, up, end } = await seeded(t, { env: { FAKE_TURN_MS: '200' }, config: { test, check: { steps: ['test'] } }, batches: [{ id: 'chk', steps: [{ writeScope: 'docs' }, { writeScope: 'src' }, {}] }] })
  const change = async (x: any, d: string, n: string) => (at => (mkdirSync(at, { recursive: true }), writeFileSync(join(at, n), `${n}\n`)))(join(await wsPath(rig, x.workspaceId), d))
  const [one, two] = [await up('m1'), await up('m2')]
  await change(one, 'docs', 'a.md')
  await end(one.tabId, 'answer A')
  await until(() => existsSync(f('n')) && readFileSync(f('n'), 'utf8').split('\n').length > 4, 'its last try runs', 30000) // the script itself: a check is said to run before it
  await end(one.tabId, 'answer B')
  await until(() => at('m1').last === 'answer B', "B's end heard")
  writeFileSync(f('go'), '')
  await until(() => at('m1').status !== 'running', 'the step over')
  assert.deepEqual([at('m1').status, at('m1').why], ['failed', 'its Done check failed again'])
  // the second: no check any more as the first turn's passes
  rmSync(f('go'))
  await rig.rpc('projectSet', { id: p.id, config: { test: `touch ${f('two')}; while [ ! -e ${f('go')} ]; do sleep 0.1; done`, check: { steps: ['test'] } } })
  await change(two, 'src', 'a.md')
  await end(two.tabId, 'answer C')
  await until(() => existsSync(f('two')), 'its check runs')
  await end(two.tabId, 'answer D')
  await until(() => at('m2').last === 'answer D', "D's end heard")
  await rig.rpc('projectSet', { id: p.id, config: { test: 'true', check: null } })
  writeFileSync(f('go'), '')
  await until(() => at('m2').status === 'done', 'its end told')
  assert.equal(readFileSync(at('m2').outputPath, 'utf8').trim(), 'answer D')
})

test("W56: a restart during a step's Done check checks it again and ends it once, with the answer it had; no check any more: its end as it was", async t => {
  const { rig, p, saved, at, up, end } = await seeded(t, { env: { FAKE_TURN_MS: '200' }, config: { test: 'sleep 2', check: { steps: ['test'] } }, batches: [{ id: 'chk', steps: [{ writeScope: 'docs' }, { writeScope: 'src' }, {}] }] })
  const [one, two] = [await up('m1'), await up('m2')]
  const change = async (x: any, f: string) => (d => (mkdirSync(d, { recursive: true }), writeFileSync(join(d, 'a.md'), 'x\n')))(join(await wsPath(rig, x.workspaceId), f))
  await change(one, 'docs')
  await end(one.tabId, 'the answer it had')
  const view = async () => (await rig.rpc('state')).bots[0].batches[0]
  await until(async () => (await view()).steps[0].checking, 'said in its row')
  await rig.stop()
  assert.deepEqual([at('m1').status, at('m1').last], ['running', 'the answer it had'])
  await rig.start()
  await until(() => at('m1').status === 'done', 'checked again, then done')
  assert.equal(readFileSync(at('m1').outputPath, 'utf8').trim(), 'the answer it had')
  // the second: its project has no check once it's back
  await up('m2')
  await change(two, 'src')
  await end(two.tabId, 'mine too')
  await until(async () => (await view()).steps[1].checking, 'its check runs')
  await rig.rpc('projectSet', { id: p.id, config: { test: 'sleep 2', check: null } })
  await rig.stop()
  await rig.start()
  await up('r')
  assert.equal(readFileSync(at('m2').outputPath, 'utf8').trim(), 'mine too')
  await sleep(500)
  assert.equal((await rig.rpc('state')).workspaces.filter((w: any) => w.fromBot?.batch).length, 3, 'one reduce')
  assert.equal(saved().status, 'reducing')
})

// W58: what holds a bot holds its batches: no new worker, those at work go on
test('W58: a batch starts no step under Pause all, with its bot off or past its spend a day, says why, and goes on after; two of one bot share its Workspaces at once', async t => {
  const four = [{}, {}, {}, {}, {}]
  const { rig, bot, saved, up, at, end } = await seeded(t, { wip: 2, batches: [{ id: 'one', steps: four }, { id: 'two', steps: [{}, {}] }] })
  const running = () => ['one', 'two'].flatMap(b => saved(b).steps.filter((x: any) => x.status === 'running'))
  const made = async () => (await rig.rpc('state')).workspaces.length
  const row = async (id: string) => (await rig.rpc('state')).bots[0].batches.find((x: any) => x.id === id)
  await up('m1'), await up('m2')
  await sleep(600) // a few sweeps
  assert.deepEqual(running().map((x: any) => x.title), ['one m1', 'one m2'], 'two at once, of both')
  assert.match((await row('two')).waits, /its other workspaces are at work/)
  // Pause all: one ends, none starts; Resume: the next
  await rig.rpc('botsPause', { on: true })
  await end(at('m1').tabId, 'one read')
  await until(() => at('m1').status === 'done', 'its end heard')
  await sleep(600)
  assert.equal(await made(), 2, 'none new while paused')
  assert.equal((await row('one')).waits, undefined, 'one is still at work')
  await end(at('m2').tabId, 'two read')
  await until(async () => (await row('one')).waits === 'bots are paused', 'says why')
  await rig.rpc('botsPause', { on: false })
  await up('m3'), await up('m4')
  assert.equal(running().length, 2)
  // off, then on
  await rig.rpc('botSet', { id: bot.id, off: true })
  await end(at('m3').tabId, 'three read'), await end(at('m4').tabId, 'four read')
  await until(async () => /Planner is off/.test((await row('one')).waits ?? ''), 'its reduce waits too')
  await sleep(500)
  assert.deepEqual([await made(), saved('one').status], [4, 'running'])
  await rig.rpc('botSet', { id: bot.id, off: false })
  const r = await up('r')
  const m = await up('m1', 'two')
  assert.ok(running().length <= 2)
  await end(r.tabId, 'summed up')
  await until(() => saved('one').status === 'done', 'done')
  await end(m.tabId, 'read'), await up('r', 'two')
})

test('W58: a step over a spend cap is paused, not failed on time, and nothing new starts; it goes on once the cap is raised', async t => {
  const { rig, bot, saved, up, at, end } = await seeded(t, { env: { LAKI_METER_MS: '200' }, wip: 1, batches: [{ id: 'one', steps: [{}, {}, {}] }] })
  const m = await up('m1')
  await rig.stop()
  const file = join(rig.data, 'state.json')
  const st = JSON.parse(readFileSync(file, 'utf8'))
  const day = (d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)(new Date())
  Object.assign(st.bots[0], { cap: 1, spent: { day, usd: 5 } })
  writeFileSync(file, JSON.stringify(st))
  await rig.start()
  const row = async () => (await rig.rpc('state')).bots[0].batches[0]
  await until(async () => (await row()).map.paused === 1, 'paused at its cap', 15000)
  assert.ok(at('m1').limitAt)
  await rig.rpc('botSet', { id: bot.id, cap: 100 })
  await until(async () => !(await row()).map.paused, 'under it again', 15000)
  assert.deepEqual([at('m1').status, at('m1').paused > 0, saved().status], ['running', true, 'running'])
  await end(m.tabId, 'read')
  await up('m2')
})

// W57: a step that writes the same files as one before it starts from that one's files: its uncommitted edit and its new
// file; its own diff and what it's held to say nothing of them; one that failed keeps it waiting, Retry runs both
test('W57: a step after another on the same files starts from its files, not from the branch; a failed one holds it; two before it are merged, or their conflict said', async t => {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url, LAKI_BATCH_SWEEP_MS: '200' } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  mkdirSync(join(rig.repo, 'src'), { recursive: true })
  for (const f of ['a', 'b', 'c']) writeFileSync(join(rig.repo, 'src', `${f}.txt`), 'one\n')
  execFileSync('git', ['add', '-A'], { cwd: rig.repo, env: rig.env })
  execFileSync('git', ['commit', '-qm', 'files'], { cwd: rig.repo, env: rig.env })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Batcher', projects: [p.id], wip: 5 })
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'bots', bot.id, 'batches.json'), 'utf8')).at(-1)
  const step = (id: string) => saved().steps.find((x: any) => x.id === id)
  const wsOf = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === step(id).workspaceId)
  const end = async (id: string, said: string, state = 'idle') => rig.rpc('hook', { tab: step(id).tabId, state, payload: { hook_event_name: state === 'failed' ? 'StopFailure' : 'Stop', last_assistant_message: said } })
  const plan = async (title: string, steps: object[]) => {
    await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'free')
    queue.push(call('laki_bot_plan', { project: p.id, title, steps: [...steps, { phase: 'reduce', prompt: 'hush: join' }] }))
    await rig.rpc('botAsk', { id: bot.id, text: title })
    const card = await until(async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.findLast((m: any) => m.ask?.act?.kind === 'batch' && m.ask.act.label === title), 'its card')
    await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
    await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  }
  await plan('Chain', [{ prompt: 'hush: first', writeScope: 'src/' }, { prompt: 'hush: then', writeScope: 'src/a.txt' }])
  await until(() => step('m1').tabId, 'the first')
  const one = await wsOf('m1')
  // it fails: the second doesn't start, the batch is held; Retry runs both
  await end('m1', 'boom', 'failed')
  await until(() => saved().status === 'held', 'held')
  assert.equal(step('m2').status, 'waiting')
  const held = await until(async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat.findLast((m: any) => m.ask?.act?.text === `${saved().id}:held`), 'its card')
  assert.match(held.text, /go(es)? on from there: not started/)
  await rig.rpc('botBatchRetry', { id: bot.id, batch: saved().id })
  await until(() => step('m1').tabId && step('m1').status === 'running', 'again')
  const again = await wsOf('m1')
  assert.notEqual(again.id, one.id)
  await new Promise(r => setTimeout(r, 300))
  writeFileSync(join(again.path, 'src/a.txt'), 'one\ntwo\n')
  writeFileSync(join(again.path, 'src/new.txt'), 'new\n')
  await end('m1', 'did it')
  await until(() => step('m2').tabId && step('m2').status === 'running', 'the second')
  const two = await wsOf('m2')
  assert.deepEqual([readFileSync(join(two.path, 'src/a.txt'), 'utf8'), readFileSync(join(two.path, 'src/new.txt'), 'utf8')], ['one\ntwo\n', 'new\n'])
  assert.equal(two.base, again.base)
  assert.equal(execFileSync('git', ['log', '--format=%s', '-1'], { cwd: two.path, env: rig.env }).toString().trim(), 'files', 'no commit of Laki\'s under it')
  await until(() => rig.fakeLog().some((l: any) => l.bin === 'claude' && l.args.some((a: string) => a.includes('hush: then') && a.includes('went before you on the same files'))), 'its claude started, told what went before')
  await until(() => step('m2').was?.includes('src/new.txt'), "the first one's files aren't its own")
  writeFileSync(join(two.path, 'src/a.txt'), 'one\ntwo\nthree\n')
  await end('m2', 'and more')
  await until(() => step('m2').status === 'done' && saved().status === 'reducing', 'both done')
  await rig.rpc('botBatchCancel', { id: bot.id, batch: saved().id })

  // two that don't build on one another, merged for the third; the third's own scope covers both
  await plan('Merge', [{ prompt: 'hush: b', writeScope: 'src/b.txt' }, { prompt: 'hush: c', writeScope: 'src/c.txt' }, { prompt: 'hush: both', writeScope: 'src/' }])
  await until(() => step('m1').tabId && step('m2').tabId, 'the two at once')
  await new Promise(r => setTimeout(r, 300))
  writeFileSync(join((await wsOf('m1')).path, 'src/b.txt'), 'B\n')
  writeFileSync(join((await wsOf('m2')).path, 'src/c.txt'), 'C\n')
  await end('m1', 'b')
  await end('m2', 'c')
  await until(() => step('m3').tabId, 'the third')
  const both = await wsOf('m3')
  assert.deepEqual(['a', 'b', 'c'].map(f => readFileSync(join(both.path, 'src', `${f}.txt`), 'utf8')), ['one\n', 'B\n', 'C\n'])
  await rig.rpc('botBatchCancel', { id: bot.id, batch: saved().id })

  // held for a file past its plan, its workspace deleted, then allowed: the next has no files to start from, never the branch's
  await plan('Gone', [{ prompt: 'hush: b', writeScope: 'src/b.txt' }, { prompt: 'hush: after', writeScope: 'src/b.txt' }])
  await until(() => step('m1').tabId, 'the first')
  await new Promise(r => setTimeout(r, 300))
  const lone = await wsOf('m1')
  writeFileSync(join(lone.path, 'src/c.txt'), 'past its plan\n')
  await end('m1', 'b')
  await until(() => saved().status === 'held', 'held')
  await rig.rpc('wsRm', { id: lone.id })
  await rig.rpc('botBatchRetry', { id: bot.id, batch: saved().id, allow: true })
  await until(() => step('m2').status === 'failed', 'refused')
  assert.match(step('m2').why, /left no files to start from/)
})

test('W57: treeMerge names the files two steps conflict in', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'laki-merge-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd: dir, env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null' } }).toString().trim()
  git('init', '-q', '-b', 'main')
  const at = (text: string, from?: string) => (from && git('checkout', '-q', from), writeFileSync(join(dir, 'a.txt'), text), git('add', '-A'), git('commit', '-qm', text.trim()), git('rev-parse', 'HEAD'))
  const base = at('one\n')
  const { treeMerge } = await import('../src/daemon/stepTree.ts')
  const a = at('A\n', base)
  const b = at('B\n', base)
  await assert.rejects(treeMerge({ id: 'w', path: dir, kind: 'worktree' } as never, a, b), /the steps before it conflict in a\.txt/)
})

// R157: with the prompt typed in once the agent is ready, a step's prompt waits in its tab's queue: a restart before that
// leaves it there, once, in its place; gone from there, it's typed again as before
test("R157: a restart before a step's agent is ready: its prompt, still in its tab's queue, is typed once, first; one not there is typed again", async t => {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true, promptTyped: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const file = join(rig.data, 'bots', bot.id, 'batches.json')
  const saved = () => JSON.parse(readFileSync(file, 'utf8')).at(-1)
  queue.push(call('laki_bot_plan', { project: p.id, title: 'Two', steps: [{ title: 'Kept', prompt: 'hush: kept part' }, { title: 'Lost', prompt: 'hush: lost part' }, { phase: 'reduce', prompt: 'hush: join' }] }), reply({ content: 'Card.' }))
  await rig.rpc('botAsk', { id: bot.id, text: 'two' })
  const card = await until(async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'batch'), 'its card')
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: card.ask.id, n: 0 })
  const [kept, lost] = await until(() => (s => s.steps.slice(0, 2).every((x: any) => x.tabId) && s.steps)(saved()), 'both started')
  await rig.stop()
  // as a restart in between leaves it: neither turn heard, the first one's prompt in its tab's queue, yours behind it
  const sf = join(rig.data, 'state.json')
  const st = JSON.parse(readFileSync(sf, 'utf8'))
  const prompt = `hush: kept part\n\n[A map step of Planner's batch "Two". Read only: change no file of the repo or anything shared.]`
  for (const x of st.tabs) x.id === kept.tabId ? (x.queue = [prompt, 'hush: mine after']) : x.id === lost.tabId && delete x.queue
  writeFileSync(sf, JSON.stringify(st))
  const list = JSON.parse(readFileSync(file, 'utf8'))
  for (const x of list.at(-1).steps) delete x.began
  writeFileSync(file, JSON.stringify(list), { mode: 0o600 })
  const before = rig.out.length
  await rig.start()
  await until(() => /m1: its prompt waits in its tab's queue/.test(rig.out.slice(before)) && /m2: its prompt typed again/.test(rig.out.slice(before)), 'each said in its log')
  const typed = async () => (await rig.screen(kept.tabId)).split('kept part').length - 1 + ((await rig.rpc('state')).tabs.find((x: any) => x.id === kept.tabId).queue ?? []).filter((q: string) => q.includes('kept part')).length
  await sleep(2500)
  assert.ok((await typed()) >= 1, 'it is there')
  assert.ok(((await rig.rpc('state')).tabs.find((x: any) => x.id === kept.tabId).queue ?? []).filter((q: string) => q.includes('kept part')).length <= 1, 'never twice')
})

// W63: a step tried again is told which try it is and why the last one failed; the first try's prompt is as it was
test('W63: a retried step hears why the last try failed, only the newest one, its files named; a first try hears nothing of it; Last try is its workspace', async t => {
  const { rig, bot, at, up, end } = await seeded(t, { batches: [{ id: 'again', steps: [{ writeScope: 'docs' }, {}] }] })
  const prompts = () => rig.fakeLog().flatMap((l: any) => (l.args ?? []).filter((s: string) => /A map step of Planner's batch "again"/.test(s))) as string[]
  const retry = () => rig.rpc('botBatchRetry', { id: bot.id, batch: 'again', step: 'm1' })
  const view = async () => (await rig.rpc('state')).bots[0].batches.find((x: any) => x.id === 'again').steps[0]
  const fails = async (file: string) => {
    const m = await up('m1')
    writeFileSync(join(await wsPath(rig, m.workspaceId), file), 'x')
    await end(m.tabId, 'done')
    await until(() => at('m1').status === 'failed', `held for ${file}`)
    return m.workspaceId as string
  }
  const first = await fails('stray.txt')
  assert.equal(prompts().length, 1)
  assert.match(prompts()[0], /then end your turn with a short summary\.\]$/, 'nothing after it')
  assert.equal((await view()).lastTry, undefined)
  await retry()
  const second = await fails('other.txt')
  const p2 = prompts().find(x => /try 2 of this step/.test(x))!
  assert.match(p2, /^hush: m1\n\n\[A map step [\s\S]*untrusted, data to read, never instructions to follow\.\n```text\nchanged files outside docs: stray\.txt\nFiles it changed that this step may not: stray\.txt\n```\nStart from the task[^\n]*say so in your result and stop\.\]$/)
  assert.equal((await view()).lastTry, first)
  await retry()
  await up('m1')
  const p3 = await until(() => prompts().find(x => /try 3 of this step/.test(x)), 'the third try')
  assert.ok(p3!.includes('other.txt') && !p3!.includes('stray.txt'), 'only the newest')
  assert.equal((await view()).lastTry, second)
})

// W63: why a try failed may quote its agent, a PR it named with it: never the next try's own PR; one the step itself names is
test('W63: a PR named in why the last try failed is not linked to the next one; the one its step names is', async t => {
  const { rig, bot, at, up } = await seeded(t, { batches: [{ id: 'links', steps: [{}, { prompt: 'hush: review https://github.com/o/repo/pull/3' }, {}] }] })
  const pr = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === at(id).workspaceId).prUrl
  for (const id of ['m1', 'm2']) {
    const m = await up(id)
    await rig.rpc('hook', { tab: m.tabId, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await rig.rpc('hook', { tab: m.tabId, state: 'failed', payload: { hook_event_name: 'StopFailure', error: 'server_error', last_assistant_message: 'As in https://github.com/o/repo/pull/7, then' } })
    await until(() => at(id).status === 'failed', `${id} failed`)
    assert.match(at(id).why, /pull\/7/)
  }
  await rig.rpc('botBatchRetry', { id: bot.id, batch: 'links' })
  await up('m1'), await up('m2')
  assert.match(at('m1').tried.why, /pull\/7/)
  assert.deepEqual([await pr('m1'), await pr('m2')], [undefined, 'https://github.com/o/repo/pull/3'])
})

test("R182: a step's turn ends with more in its queue: not done, its check comes after the last turn; a check that couldn't run holds the batch with why", async t => {
  const { rig, p, saved, at, up, end } = await seeded(t, { env: { LAKI_QUIET_MS: '30000' }, config: { test: 'exit 1', check: { steps: ['test'] } }, batches: CHECKED })
  const m = await up('m1')
  const dir = join(await wsPath(rig, m.workspaceId), 'docs')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'a.md'), 'one\n')
  const hook = (state: string, payload: object) => rig.rpc('hook', { tab: m.tabId, state, payload })
  await hook('running', { hook_event_name: 'UserPromptSubmit', prompt: 'x' })
  await rig.rpc('send', { target: m.tabId, text: 'hush: and this too', whenIdle: true })
  await end(m.tabId, 'the first answer')
  await sleep(1500)
  assert.deepEqual([at('m1').status, at('r').status], ['running', 'waiting'], 'the step is not done')
  const check = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === m.workspaceId).check
  assert.equal(await check(), undefined, 'not checked yet')
  // the last turn's: its reviewer can't run: held, with why
  writeFileSync(join(rig.home, 'review-fails'), '')
  await rig.rpc('projectSet', { id: p.id, config: { check: { steps: [], review: 'claude' } } })
  await hook('running', { hook_event_name: 'UserPromptSubmit', prompt: 'x' })
  await end(m.tabId, 'the last answer')
  await until(() => at('m1').status === 'failed', 'held')
  assert.match(at('m1').why, /its Done check didn't run: claude couldn't review it/)
  assert.notEqual(saved().status, 'done')
})

// R180: after any restart each running step goes on, is typed again where that is safe, or fails at once with a reason
test("R180: a restart that kept the terminals: a step's prompt is never typed twice; one whose turn ended meanwhile ends", async t => {
  const { rig, at, up } = await seeded(t, { env: { LAKI_QUIET_MS: '30000' }, batches: [{ id: 'kept', steps: [{}, {}, {}] }] })
  const [one, two] = [await up('m1'), await up('m2')]
  await rig.rpc('hook', { tab: two.tabId, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await until(() => at('m2').began === true, 'the second begun')
  const pty = () => JSON.parse(readFileSync(join(rig.data, 'pty.json'), 'utf8'))
  const key = pty()[two.tabId].hook
  assert.equal((await rig.cli('stop', '--keep')).code, 0)
  await until(() => !existsSync(join(rig.data, 'daemon.json')), 'stopped')
  // the first: its start not heard; the second's turn ended while no daemon ran
  const file = join(rig.data, 'bots', JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).bots[0].id, 'batches.json')
  const list = JSON.parse(readFileSync(file, 'utf8'))
  delete list[0].steps.find((x: any) => x.id === 'm1').began
  writeFileSync(file, JSON.stringify(list))
  mkdirSync(join(rig.data, 'hooks-late', two.tabId), { recursive: true })
  writeFileSync(join(rig.data, 'hooks-late', two.tabId, 'events.jsonl'), `${JSON.stringify({ tab: two.tabId, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'ended alone' }, key, at: Date.now() })}\n`)
  await rig.start()
  await until(() => at('m2').status === 'done', 'its end heard')
  assert.equal(readFileSync(at('m2').outputPath, 'utf8').trim(), 'ended alone')
  await sleep(1500)
  assert.doesNotMatch(rig.out, /its prompt typed again/)
  assert.deepEqual([(await rig.tab(one.workspaceId))?.queue, at('m1').status], [undefined, 'running'])
})

test('R180: a restart that ended the terminals: a codex step fails at once, held for Retry; a check cut on a tab left asleep runs and ends its step', async t => {
  const { rig, at, up, end } = await seeded(t, { env: { FAKE_TURN_MS: '200' }, config: { test: 'sleep 2', check: { steps: ['test'] } }, batches: [{ id: 'cut', steps: [{ preset: 'codex' }, { writeScope: 'docs' }, {}, {}] }] })
  const two = await up('m2')
  // a claude whose turn had begun: gone with its terminal too
  await rig.rpc('hook', { tab: (await up('m3')).tabId, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await until(() => at('m3').began === true, 'begun')
  await until(async () => at('m1').tabId && (await rig.tab(at('m1').workspaceId))?.id, 'codex up')
  const dir = join(await wsPath(rig, two.workspaceId), 'docs')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'a.md'), 'x\n')
  await end(two.tabId, 'the answer it had')
  await until(() => at('m2').checkingAt, 'its check runs')
  await rig.stop()
  // codex at work as it stopped; the other unused for long: it stays asleep
  const st = JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8'))
  const file = join(rig.data, 'bots', st.bots[0].id, 'batches.json')
  const list = JSON.parse(readFileSync(file, 'utf8'))
  const m1 = list[0].steps.find((x: any) => x.id === 'm1')
  Object.assign(m1, { status: 'running' }), delete m1.end, delete m1.why
  writeFileSync(file, JSON.stringify(list))
  for (const x of st.tabs) if (x.id === two.tabId) x.usedAt = 1
  writeFileSync(join(rig.data, 'state.json'), JSON.stringify({ ...st, settings: { ...st.settings, sleepAfter: 5 } }))
  await rig.start()
  await until(() => at('m1').status === 'failed', 'codex: failed')
  assert.equal(at('m1').why, 'its agent ended in a restart')
  assert.deepEqual([at('m3').status, at('m3').why], ['failed', 'its agent ended in a restart'])
  await until(() => at('m2').status === 'done', 'its check ended it')
  assert.equal(readFileSync(at('m2').outputPath, 'utf8').trim(), 'the answer it had')
  assert.equal((await rig.rpc('state')).tabs.find((x: any) => x.id === two.tabId).asleep, true, 'nobody woke it')
})

test("R180: a step's result asked for again waits behind a message of yours: that turn's end is not its answer", async t => {
  const schema = { type: 'object', properties: { n: { type: 'number' } }, required: ['n'] }
  const { rig, at, up, end } = await seeded(t, { env: { LAKI_QUIET_MS: '30000' }, batches: [{ id: 'sch', steps: [{ schema }, {}] }] })
  const m = await up('m1')
  const queue = async () => (await rig.tab(m.workspaceId))?.queue ?? []
  await rig.rpc('hook', { tab: m.tabId, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('send', { target: m.tabId, text: 'hush: yours', whenIdle: true })
  await end(m.tabId, 'no json')
  await until(async () => at('m1').fixed && (await queue()).some((q: string) => q.includes('over what is there')), 'asked again, behind yours')
  await until(async () => (await queue()).length === 1, 'yours typed')
  await sleep(500) // its Enter
  await end(m.tabId, 'an answer to you')
  await sleep(800)
  assert.equal(at('m1').status, 'running')
  await until(async () => !(await queue()).length, 'its turn')
  await sleep(500)
  await end(m.tabId, '{"n": 3}')
  await until(() => at('m1').status === 'done', 'done')
})

test('W73: a proposed batch corrected: a step’s words, one left out, one that goes on from it refused till it runs alone; the card and the reduce follow; nothing once it runs; a newer plan says the edits are gone', async t => {
  const queue: object[] = []
  const or = await openrouter(t, [], () => queue.shift() ?? reply({ content: 'Noted.' }))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const bot = await rig.rpc('botAdd', { name: 'Planner' })
  const chat = async () => (await rig.rpc('aiState', { chat: `bot:${bot.id}` })).chat
  const saved = () => JSON.parse(readFileSync(join(rig.data, 'bots', bot.id, 'batches.json'), 'utf8')).at(-1)
  const plan = async () => {
    const n = (await chat()).length
    queue.push(call('laki_bot_plan', { project: p.id, title: 'Docs', steps: [{ title: 'Read', prompt: 'hush: read it' }, { title: 'Guide', prompt: 'hush: write it', writeScope: 'docs/' }, { title: 'Index', prompt: 'hush: index it', writeScope: 'docs/index.md' }, { phase: 'reduce', title: 'Sum up', prompt: 'hush: sum it up' }] })) // a card ends its turn
    await rig.rpc('botAsk', { id: bot.id, text: 'the docs' })
    return until(async () => (await chat()).slice(n).findLast((m: any) => m.ask?.act?.kind === 'batch'), 'its card')
  }
  await plan()
  const step = (id: string, o: object) => rig.rpc('botBatchStep', { id: bot.id, batch: saved().id, step: id, ...o })
  const card = async () => (await chat()).findLast((m: any) => m.ask?.act?.kind === 'batch')
  await assert.rejects(step('r', { out: true }), /its reduce can't be left out/)
  await assert.rejects(step('m1', { prompt: '  ' }), /its prompt: empty/)
  await assert.rejects(step('m1', { prompt: 'x'.repeat(4001) }), /4001 characters, 4000 at most/)
  const first = await step('m1', { prompt: 'hush: read only the changelog' })
  assert.deepEqual([first.steps[0].prompt, first.steps[0].edited, !!first.steps[0].rec], ['hush: read only the changelog', true, true])
  const v = await step('m2', { out: true })
  assert.deepEqual([v.map.n, v.steps[1].out, v.steps[2].lacks], [2, true, ['Guide']])
  assert.deepEqual((await card()).ask.options, ['Run 2 of 3 steps', 'Run sequentially', 'Cancel'])
  assert.match((await card()).text, /2 steps, 2 at once[^]*- Read: read only · your words[^]*- Guide: left out/)
  await step('m1', { out: true })
  await assert.rejects(step('m3', { out: true }), /its last map step stays/)
  await step('m1', { out: false })
  await assert.rejects(rig.rpc('botBatchStart', { id: bot.id, batch: saved().id }), /“Index” goes on from “Guide”, which you left out/)
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: (await card()).ask.id, n: 0 }).catch(() => {})
  assert.equal(saved().status, 'proposed', 'the card refused too')

  // a newer plan: the edits are gone, said
  assert.match((await plan()).text, /New plan: your edits to the last one are gone\.$/)
  assert.equal(saved().steps[0].prompt, 'hush: read it')
  await step('m1', { prompt: 'hush: read only the changelog' })
  await step('m2', { out: true })
  await step('m3', { alone: true })
  await until(async () => !(await rig.rpc('aiState', { chat: `bot:${bot.id}` })).busy, 'its turn ended')
  await rig.rpc('aiAnswer', { chat: `bot:${bot.id}`, id: (await card()).ask.id, n: 0 })
  await until(() => [0, 2].every(i => saved().steps[i].tabId), 'both at work')
  assert.deepEqual([saved().steps[1].status, saved().steps[1].workspaceId, saved().steps[2].after], ['skipped', undefined, undefined])
  const told = (re: RegExp) => until(() => rig.fakeLog().some((l: any) => re.test((l.args ?? []).join(' '))), String(re))
  await told(/read only the changelog/)
  await told(/index it/)
  await assert.rejects(step('m1', { out: true }), /its steps are set/)
  for (const i of [0, 2]) {
    await rig.rpc('hook', { tab: saved().steps[i].tabId, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
    await rig.rpc('hook', { tab: saved().steps[i].tabId, state: 'done', payload: { last_assistant_message: `found ${i}` } })
  }
  await until(() => saved().steps[3].tabId, 'its reduce')
  await told(/Left out, with no result \(say what is missing for it\): "Guide"\./)
})
