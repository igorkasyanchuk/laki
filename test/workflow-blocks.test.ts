// Workflow blocks: parallel (children at once, join all or any, a restart mid-block) and a workflow run as a block of
// another (its task and values in, outputs back, a restart inside it, Simulate, the run's one budget).
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { test } from 'node:test'
import { copyBlocks, pasteBlocks } from '../src/shared/flowCopy.ts'
import { check, FLOW_ENDED, flowVars, hints, outsOf, parse, toFile, waitEnd } from '../src/shared/workflow.ts'
import { callSteps, simTrace, stepsIn } from '../src/shared/workflow.ts'
import { fresh, openrouter, reply, running, sleep, until } from './helpers.ts'

// parallel: commands (and AI calls, webhooks) at once, join all or any
const PAR = (join: string, kids: string) => `# Par
At once.

runs in: main

## start
input: task?
next: both

## both
parallel: ${join}
${kids}ok: done
fail: bad

## done
end: success

## bad
end: failed
`
const kid = (id: string, cmd: string) => `  ## ${id}\n  run: ${cmd}\n`

test('workflow parallel: the file reads back; check takes agents, refuses an ask or a parallel inside, one alone, a way out of its own; two agents that may edit: a hint', () => {
  const { workflow, problems } = parse(PAR('any', kid('a', 'echo a') + '  ## b\n  name: Bee\n  run: echo b\n  timeout: 3\n  out: n\n'), 'par')
  assert.deepEqual([problems, check(workflow)], [[], []])
  const both = workflow.blocks.find(b => b.id === 'both')!
  assert.deepEqual([both.kind, both.join, both.children!.map(c => [c.id, c.kind, c.cmd, c.timeout])], ['parallel', 'any', [['a', 'run', 'echo a', undefined], ['b', 'run', 'echo b', 3]]])
  assert.match(toFile(workflow), /^## both\nparallel: any\n {2}## a\n {2}run: echo a\n {2}## b\n {2}name: Bee\n {2}run: echo b\n {2}timeout: 3\n {2}out: n\nok: done\nfail: bad$/m)
  assert.equal(toFile(parse(toFile(workflow)).workflow), toFile(workflow))
  assert.ok(flowVars(workflow).some(v => v.name === 'steps.b.n'), 'a child’s outputs are variables too')
  const bad = (kids: string) => check(parse(PAR('all', kids)).workflow)
  assert.deepEqual(bad(kid('a', 'echo a') + '  ## w\n  agent: claude\n  > hi\n'), [])
  assert.ok(bad(kid('a', 'echo a') + '  ## q\n  ask: Go?\n  - Yes → done\n  - No → bad\n').includes("q: an ask can't run inside a parallel block (yet): agents, commands, AI calls, webhooks and bots can"))
  assert.ok(bad(kid('a', 'echo a') + '  ## in\n  parallel: all\n').includes("in: a parallel block can't run inside a parallel block (yet): agents, commands, AI calls, webhooks and bots can"))
  // two agents in one worktree that may both edit it: a hint (it still runs); one of them read only, none
  const ag = (id: string, perm = '') => `  ## ${id}\n  agent: claude\n${perm && `  perm: ${perm}\n`}  > look at {{steps.cmd.output}}\n`
  assert.deepEqual(hints(parse(PAR('all', ag('x') + ag('y'))).workflow), ['both: x, y may all edit the same worktree at once: give all but one perm: plan (read only)'])
  assert.deepEqual(hints(parse(PAR('all', ag('x') + ag('y', 'plan'))).workflow), [])
  assert.deepEqual(hints(parse(PAR('all', kid('cmd', 'echo hi') + ag('x', 'auto') + ag('y', 'plan'))).workflow), ['x: {{steps.cmd.output}}: this text comes from outside: the agent is told it is data'], "a child's outside text is said too")
  assert.deepEqual(bad(kid('a', 'echo a')), ['both: 2 to 6 blocks run together (it has 1)'])
  assert.deepEqual(bad(kid('a', 'echo a') + '  ## b\n  run: echo b\n  ok: done\n'), ["b: a parallel block's blocks have no ways out of their own: its ok: and fail: go on"])
  assert.deepEqual(parse(PAR('all', kid('a', 'echo a') + kid('a', 'echo b'))).problems, ['line 14: two blocks are called a'])
  assert.deepEqual(parse(PAR('some', kid('a', 'echo a') + kid('b', 'echo b'))).problems, ['line 11: parallel: all or any'])
})

test('workflow parallel runs: all ok together, a failure under all stops the rest, any goes on with the first', async t => {
  const srv = createServer(async (q, res) => {
    for await (const _ of q);
    res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}')
  })
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r))
  t.after(() => (srv.closeAllConnections(), srv.close()))
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ended = async (wf: string) => {
    const run = await rig.rpc('flowStart', { workflow: wf, project: p.id })
    return until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await rig.rpc('flowGet', { id: run.id })), `${wf} ends`, 20000)
  }
  await rig.rpc('flowSave', { id: 'all', text: PAR('all', kid('a', 'echo one') + kid('b', 'sleep 1; echo two') + `  ## hook\n  webhook: http://127.0.0.1:${(srv.address() as AddressInfo).port}/x\n`) })
  let r = await ended('all')
  assert.equal(r.status, 'done')
  assert.deepEqual([r.vars['steps.a.output'], r.vars['steps.b.output'], r.vars['steps.hook.status']], ['one', 'two', '200'])
  assert.deepEqual(r.decisions.map((d: any) => `${d.block}:${d.exit}:${d.why}`), ['start:next:started', 'both:ok:every one ok'])
  assert.ok(r.log.some((l: string) => /^\S+ both: a, b, hook at once$/.test(l)))
  assert.ok(r.log.some((l: string) => /^\S+ {3}b → ok: exit 0$/.test(l)), 'each child’s own lines')

  const t0 = Date.now()
  await rig.rpc('flowSave', { id: 'fails', text: PAR('all', kid('slow', 'sleep 20; echo late') + kid('boom', 'echo nope; exit 3')) })
  r = await ended('fails')
  assert.equal(r.status, 'failed')
  assert.deepEqual(r.decisions[1], { ...r.decisions[1], block: 'both', exit: 'fail', why: 'boom failed: exit 3: nope' })
  assert.equal(r.vars['steps.slow.output'], undefined, 'the slow one stopped')
  assert.ok(Date.now() - t0 < 15000)

  await rig.rpc('flowSave', { id: 'any', text: PAR('any', kid('slow', 'sleep 20; echo late') + kid('no', 'exit 1') + kid('quick', 'sleep 1; echo quick')) })
  r = await ended('any')
  assert.equal(r.status, 'done')
  assert.deepEqual([r.decisions[1].exit, r.decisions[1].why, r.vars['steps.no.code'], r.vars['steps.quick.output'], r.vars['steps.slow.output']], ['ok', 'quick first: exit 0', '1', 'quick', undefined])
  await rig.rpc('flowSave', { id: 'none', text: PAR('any', kid('x', 'exit 1') + kid('y', 'exit 2')) })
  r = await ended('none')
  assert.deepEqual([r.status, r.decisions[1].exit, r.decisions[1].why], ['failed', 'fail', 'every one failed'])
})

test('workflow parallel agents: each in a tab of its own, its answer its steps.<id>.answer; any goes on with the first, the rest stopped; Stop stops every one', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const get = (id: string) => rig.rpc('flowGet', { id })
  const ended = async (wf: string) => {
    const run = await rig.rpc('flowStart', { workflow: wf, project: p.id })
    return until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await get(run.id)), `${wf} ends`, 30000)
  }
  const ag = (id: string, text: string) => `  ## ${id}\n  agent: claude\n  > ${text}\n`
  const tabs = async () => (await rig.rpc('state')).tabs as { id: string; name: string; status: string; flow?: string }[]
  await rig.rpc('flowSave', { id: 'all', text: PAR('all', ag('one', 'say one') + ag('two', 'say two')) })
  let r = await ended('all')
  assert.equal(r.status, 'done')
  assert.deepEqual([r.vars['steps.one.answer'], r.vars['steps.two.answer']], ['answer: say one', 'answer: say two'])
  assert.notEqual(r.tabs.one, r.tabs.two, 'a tab each')
  assert.deepEqual((await tabs()).filter(x => x.flow === r.id).map(x => x.name).sort(), ['one', 'two'])
  assert.equal(r.turns, 2)

  await rig.rpc('flowSave', { id: 'any', text: PAR('any', ag('slow', 'slow down') + ag('quick', 'say quick')) })
  r = await ended('any')
  assert.deepEqual([r.status, r.decisions[1].exit, r.vars['steps.quick.answer'], r.vars['steps.slow.answer']], ['done', 'ok', 'answer: say quick', undefined])
  await until(async () => (await tabs()).find(x => x.id === r.tabs.slow)?.status !== 'running', 'the slow one stopped (Esc)')

  await rig.rpc('flowSave', { id: 'stop', text: PAR('all', ag('a', 'slow a') + ag('b', 'slow b')) })
  const run = await rig.rpc('flowStart', { workflow: 'stop', project: p.id })
  const both = await until(async () => (x => x.tabs.a && x.tabs.b && x)(await get(run.id)), 'both started')
  await until(async () => (await tabs()).filter(x => [both.tabs.a, both.tabs.b].includes(x.id) && x.status === 'running').length === 2, 'both at work')
  await rig.rpc('flowStop', { id: run.id }) // right as they start: each Esc waits for its tab to be drawn
  await until(async () => (await tabs()).filter(x => [both.tabs.a, both.tabs.b].includes(x.id) && x.status === 'running').length === 0, 'both stopped (Esc)', 20000)
  assert.equal((await get(run.id)).status, 'stopped')
})

test('workflow parallel: a restart mid-block runs only the children not done yet', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ran = join(rig.data, 'ran.txt')
  const go = join(rig.data, 'go')
  await rig.rpc('flowSave', { id: 'par', text: PAR('all', kid('fast', `echo x >> "${ran}"`) + kid('wait', `while [ ! -f "${go}" ]; do sleep 0.2; done; echo went`) + '  after a restart: again\n') })
  const run = await rig.rpc('flowStart', { workflow: 'par', project: p.id })
  const get = () => rig.rpc('flowGet', { id: run.id })
  await until(async () => (await get()).par?.both?.fast === 'ok', 'the fast one done')
  await rig.stop()
  await rig.start()
  writeFileSync(go, '')
  const r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await get()), 'it ends', 30000)
  assert.equal(r.status, 'done')
  assert.equal(readFileSync(ran, 'utf8'), 'x\n', 'the finished one ran once')
  assert.equal(r.vars['steps.wait.output'], 'went')
  assert.ok(r.log.some((l: string) => /^\S+ both: wait at once \(1 done before\)$/.test(l)))
})

// W4: the agents of a parallel block are in the run's record (parAt), so a restart goes on in their tabs
test("workflow parallel agents: a restart goes on in the same tabs (a resumed chat told to finish, a lost chat the prompt again); one at its usage limit waits, then goes on in its tab", async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '60000', LAKI_FLOW_RESUME_MS: '600' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const get = (id: string) => rig.rpc('flowGet', { id })
  const ag = (id: string, text: string) => `  ## ${id}\n  agent: claude\n  > ${text}\n`
  const file = join(rig.data, 'state.json')
  const saved = () => JSON.parse(readFileSync(file, 'utf8'))
  await rig.rpc('flowSave', { id: 'par', text: PAR('all', ag('one', 'think one') + ag('two', 'ponder two')) })
  const run = await rig.rpc('flowStart', { workflow: 'par', project: p.id })
  const was = await until(async () => (x => x.tabs.one && x.tabs.two && x)(await get(run.id)), 'both started')
  assert.deepEqual(was.parAt.both, { one: was.tabs.one, two: was.tabs.two }, "in the run's record")
  for (const [id, typed] of [[was.tabs.one, 'think one'], [was.tabs.two, 'ponder two']]) {
    await until(async () => (await rig.screen(id)).includes(typed), 'the prompt typed')
    await until(() => saved().tabs.find((x: any) => x.id === id)?.resumeId, 'its chat (SessionStart)')
  }
  // their turns are cut short; two's tab lost its chat meanwhile: a new one starts there
  await rig.stop()
  const st = saved()
  delete st.tabs.find((x: any) => x.id === was.tabs.two).resumeId
  writeFileSync(file, JSON.stringify(st))
  rig.env.FAKE_TURN_MS = '300'
  await rig.start()
  let r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await get(run.id)), 'it ends after the restart', 30000)
  assert.equal(r.status, 'done', r.log.join('\n'))
  assert.deepEqual([r.tabs.one, r.tabs.two], [was.tabs.one, was.tabs.two], 'the same tabs')
  assert.equal((await rig.rpc('state')).tabs.filter((x: { flow?: string }) => x.flow === r.id).length, 2, 'no new tab')
  assert.equal(r.vars['steps.one.answer'], 'answer: Laki restarted while you were on this step. Finish it, then stop.', 'the short line, not the prompt')
  assert.equal(r.vars['steps.two.answer'], 'answer: ponder two')
  assert.equal(r.turns, 3, 'only the lost chat is a new turn')
  assert.ok(r.log.some((l: string) => / one: its chat resumed in one: told to finish the step$/m.test(l)), r.log.join('\n'))
  assert.ok(r.log.some((l: string) => / two: a new chat in two after the restart: the whole prompt again$/m.test(l)), r.log.join('\n'))
  assert.equal(r.parAt?.both?.one, undefined, 'done: out of the record')

  // at its usage limit (StopFailure): it waits in its tab while the other ends, then its continue's turn is its answer
  await rig.rpc('flowSave', { id: 'lim', text: PAR('all', ag('lim', 'limit now') + ag('ok', 'say ok')) })
  const lim = await rig.rpc('flowStart', { workflow: 'lim', project: p.id })
  r = await until(async () => (x => x.log.some((l: string) => / lim hit its usage limit: it waits in its tab until /.test(l)) && x.par?.both?.ok && x)(await get(lim.id)), 'one at its limit, the other done', 20000)
  assert.equal(r.status, 'running', 'the block waits for it: no error')
  const tab = r.tabs.lim
  await rig.rpc('watchLimits', { now: Date.now() + 3 * 3600e3 }) // past the reset: core types continue
  r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await get(lim.id)), 'on after the limit', 20000)
  assert.deepEqual([r.status, r.vars['steps.lim.answer'], r.vars['steps.ok.answer'], r.tabs.lim], ['done', 'answer: continue', 'answer: say ok', tab])
})

// a workflow run as a block of another: its task and values in, what its blocks name back
const SUB = `# Sub
Gives a title.

runs in: main
var who: nobody

## start
input: task
next: name

## name
run: printf '{"title": "%s"}' "{{vars.who}} {{task}}"
out: title
ok: ask
fail: bad

## ask
ask: Go on?
- Yes → done
- No → bad

## done
end: success
> sub done

## bad
end: failed
`
const CALLER = `# Caller
Runs Sub.

runs in: main

## start
input: task
next: sub

## sub
workflow: Sub
with task: of {{task}}
with who: {{task}}
ok: after
fail: bad

## after
run: echo got {{steps.sub.title}}, {{steps.sub.output}}
ok: done
fail: bad

## done
end: success

## bad
end: failed
`

test('workflow call: another workflow inside the run, its task and values in, its outputs back; a restart mid-call goes on inside it; its failure the block’s', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const get = (id: string) => rig.rpc('flowGet', { id })
  await rig.rpc('flowSave', { id: 'caller', text: CALLER })
  await assert.rejects(rig.rpc('flowStart', { workflow: 'caller', project: p.id, task: 'ann' }), /Caller can't run: sub: no workflow Sub here/)
  await rig.rpc('flowSave', { id: 'sub', text: SUB })
  const run = await rig.rpc('flowStart', { workflow: 'caller', project: p.id, task: 'ann' })
  let r = await until(async () => (x => x.status === 'waiting' && x)(await get(run.id)), 'its ask')
  assert.equal(r.cur, 'sub/ask')
  assert.equal(r.vars['steps.sub/name.title'], 'ann of ann', 'its own variable, as with: gave it, and its task')
  assert.equal((await rig.rpc('state')).flows.find((f: any) => f.id === run.id).block, 'sub › ask')
  assert.ok(r.log.some((l: string) => /^\S+ sub: runs Sub: of ann$/.test(l)))
  assert.ok(r.log.some((l: string) => /^\S+ {3}sub › name → ok: exit 0$/.test(l)), 'its lines indented')

  await rig.stop()
  await rig.start()
  assert.equal((await get(run.id)).cur, 'sub/ask', 'still in it')
  await rig.rpc('flowAnswer', { id: run.id, n: 0 })
  r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await get(run.id)), 'the end')
  assert.equal(r.status, 'done')
  assert.equal(r.vars['steps.after.output'], 'got ann of ann, sub done')
  assert.deepEqual(r.decisions.map((d: any) => `${d.block}:${d.exit}`), ['start:next', 'sub/start:next', 'sub/name:ok', 'sub/ask:Yes', 'sub/done:ok', 'sub:ok', 'after:ok'])

  const no = await rig.rpc('flowStart', { workflow: 'caller', project: p.id, task: 'bo' })
  await until(async () => (await get(no.id)).status === 'waiting', 'its ask')
  await rig.rpc('flowAnswer', { id: no.id, n: 1 })
  r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await get(no.id)), 'the end')
  assert.deepEqual([r.status, r.decisions.at(-1).block, r.decisions.at(-1).exit], ['failed', 'sub', 'fail'])
})

test('workflow call: the run’s one budget counts what the called workflow spends', async t => {
  const srv = createServer(async (q, res) => {
    for await (const _ of q);
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ model: 'x/fast', choices: [{ message: { content: 'ok' } }], usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.02 } }))
  })
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r))
  t.after(() => (srv.closeAllConnections(), srv.close()))
  const rig = await fresh(t, { env: { LAKI_AI_API: `http://127.0.0.1:${(srv.address() as AddressInfo).port}` } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('aiKey', { key: 'sk-or-v1-abc123' })
  await rig.rpc('flowSave', { id: 'costs', text: '# Costs\nruns in: main\n\n## start\ninput: task?\nnext: sum\n\n## sum\nllm: x/fast\n> {{task}}\nok: more\n\n## more\nrun: echo more\nok: e\n\n## e\nend: success\n' })
  await rig.rpc('flowSave', { id: 'dear', text: '# Dear\nruns in: main · budget: $0.01\n\n## start\ninput: task?\nnext: c\n\n## c\nworkflow: costs\nok: e\nfail: e\n\n## e\nend: success\n' })
  const run = await rig.rpc('flowStart', { workflow: 'dear', project: p.id })
  const r = await until(async () => (x => x.wait?.kind === 'stuck' && x)(await rig.rpc('flowGet', { id: run.id })), 'past $0.01 inside the call')
  assert.deepEqual([r.cur, r.cost, r.wait.question], ['c/more', 0.02, "its budget: $0.01 spent on AI calls and agents' turns"])
})

test('workflow call: Simulate steps through the called blocks, by their <call>/<id>', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('flowSave', { id: 'sub', text: SUB })
  await rig.rpc('flowSave', { id: 'caller', text: CALLER })
  await assert.rejects(rig.rpc('flowStart', { workflow: 'caller', project: p.id, task: 'x', simulate: { answers: { 'sub/nope': 'ok' } } }), /sub\/nope: no such block/)
  const run = await rig.rpc('flowStart', { workflow: 'caller', project: p.id, task: 'x', simulate: { answers: { 'sub/name': 'ok', 'sub/ask': 'Yes', after: 'ok' } } })
  const r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await rig.rpc('flowGet', { id: run.id })), 'the end')
  assert.equal(r.status, 'done')
  assert.deepEqual(r.decisions.map((d: any) => `${d.block}:${d.exit}`), ['start:next', 'sub/start:next', 'sub/name:ok', 'sub/ask:Yes', 'sub/done:ok', 'sub:ok', 'after:ok'])
  assert.ok(r.sim.sent.some((s: any) => s.block === 'sub/name' && s.what === `$ printf '{"title": "%s"}' "x of x"`), "what it would have run, with:'s values in")
})

// W9: a wait for a time: for, until, hours (the working hours'); check() takes exactly one, 30 days at most
const WAIT = (line: string) => `# Pause\nWaits.\n\nruns in: main\n\n## start\ninput: task?\nnext: w\n\n## w\n${line}\npass: done\n\n## done\nend: success\n`
test('workflow wait for a time: for 2h, until 18:00 at 19:00 is tomorrow, work hours on a Saturday are Monday 09:00; one of them, 30 days at most', () => {
  const at = (y: number, m: number, d: number, h: number, mi = 0) => new Date(y, m - 1, d, h, mi).getTime()
  const fri19 = at(2026, 11, 20, 19) // a Friday
  assert.equal(waitEnd({ for: '2h' }, fri19), fri19 + 2 * 3600000)
  assert.equal(waitEnd({ for: '3d' }, fri19), fri19 + 3 * 86400000)
  assert.equal(waitEnd({ until: '18:00' }, fri19), at(2026, 11, 21, 18))
  assert.equal(waitEnd({ until: '18:00' }, at(2026, 11, 20, 9)), at(2026, 11, 20, 18))
  assert.equal(waitEnd({ hours: 'work' }, at(2026, 11, 21, 11)), at(2026, 11, 23, 9)) // Saturday: Monday 09:00
  assert.equal(waitEnd({ hours: 'work' }, at(2026, 11, 20, 10)), at(2026, 11, 20, 10)) // inside them: at once
  assert.equal(waitEnd({ hours: 'off' }, at(2026, 11, 20, 10)), at(2026, 11, 20, 18))
  assert.equal(waitEnd({ hours: 'work' }, at(2026, 11, 21, 11), { days: [6], from: '08:00', to: '12:00' }), at(2026, 11, 21, 11)) // yours: Saturdays
  assert.match((waitEnd({ for: '31d' }, fri19) as { error: string }).error, /30 days at most/)
  assert.match((waitEnd({ for: '2h', until: '18:00' }, fri19) as { error: string }).error, /one of for, until/)
  for (const line of ['wait: for 2h', 'wait: until 18:00', 'wait: hours work', 'wait: hours off']) {
    const { workflow, problems } = parse(WAIT(line), 'pause')
    assert.deepEqual([problems, check(workflow)], [[], []], line)
    assert.match(toFile(workflow), new RegExp(`^${line}$`, 'm'))
  }
  const several = parse(WAIT('wait: for 2h\nuntil: 18:00'), 'pause').workflow
  assert.deepEqual(check(several), ['w: wait one of checks, for, until, hours, not for and until'])
  assert.deepEqual(check(parse(WAIT('wait: for 45d'), 'pause').workflow), ['w: wait for 45d? 30 days at most'])
  assert.deepEqual(check({ ...several, blocks: several.blocks.map(b => (b.id === 'w' ? { ...b, pause: {} } : b)) }), ['w: wait for, until or hours: how long it waits (or checks)'])
})

test('workflow wait for a time: the run waits holding nothing, goes on at its time, after a restart at once, by Continue now; Cancel stops it; never an agent’s', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('flowSave', { id: 'pause', text: WAIT('wait: for 2h') })
  const get = (id: string) => rig.rpc('flowGet', { id })
  const start = async () => {
    const run = await rig.rpc('flowStart', { workflow: 'pause', project: p.id })
    return until(async () => (x => x.status === 'waiting' && x.wait?.kind === 'timer' && x)(await get(run.id)), 'it waits')
  }
  // for 2h: still waiting an hour on, on at two
  let r = await start()
  assert.ok(Math.abs(r.wait.until - (Date.now() + 2 * 3600000)) < 60000, 'two hours from now')
  assert.match(r.log.join('\n'), /waits until .* \(for 2h\)/)
  await rig.rpc('flowTick', { now: Date.now() + 3600000 })
  assert.equal((await get(r.id)).status, 'waiting')
  await rig.rpc('flowTick', { now: r.wait.until + 1000 })
  assert.equal((await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await get(r.id)), 'on at two hours')).status, 'done')
  assert.ok(!(await get(r.id)).spent || (await get(r.id)).spent < 60000, 'the wait is no working time')
  // an agent can't continue or cancel it; you can
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const from = { ws: ws.id, tab: (await until(() => rig.tab(ws.id))).id }
  r = await start()
  await assert.rejects(rig.rpc('flowWaitEnd', { id: r.id, act: 'continue', from }), /an agent can't continue or cancel a workflow run's wait/)
  await assert.rejects(rig.rpc('flowWaitEnd', { id: r.id, act: 'cancel', from }), /an agent can't continue or cancel/)
  await rig.rpc('flowWaitEnd', { id: r.id, act: 'continue' })
  assert.equal((await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await get(r.id)), 'continued')).status, 'done')
  r = await start()
  await rig.rpc('flowWaitEnd', { id: r.id, act: 'cancel' })
  assert.equal((await get(r.id)).status, 'stopped')
  // a simulated run skips it, and says so
  const sim = await rig.rpc('flowStart', { workflow: 'pause', project: p.id, simulate: {} })
  const simmed = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await get(sim.id)), 'the simulation ends')
  assert.match(simmed.log.join('\n'), /wait for 2h: skipped \(simulated\)/)
  // a restart past its time: on at once (once the agents' tabs had their moment)
  r = await start()
  await rig.stop()
  const f = join(rig.data, 'state.json')
  const s = JSON.parse(readFileSync(f, 'utf8'))
  s.flows.find((x: { id: string }) => x.id === r.id).wait.until = Date.now() - 1000
  writeFileSync(f, JSON.stringify(s))
  await rig.start()
  assert.equal((await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await get(r.id)), 'on after the restart', 30000)).status, 'done')
  assert.match((await get(r.id)).log.join('\n'), /waited until/)
})

// S16: a webhook block at Laki's own port on this Mac (its API, the hooks' inbound port) is refused before any request
test("a webhook block at Laki's own port is refused; another service on this Mac isn't", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const flow = (url: string) => `# Own\nx\n\n## start\nnext: hook\n\n## hook\nwebhook: ${url}\nok: done\nerror: bad\n\n## done\nend: success\n\n## bad\nend: failed\n`
  const ended = async () => {
    const run = await rig.rpc('flowStart', { workflow: 'own', project: p.id })
    return until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await rig.rpc('flowGet', { id: run.id })), 'it ends', 20000)
  }
  await rig.rpc('settingsSet', { workflows: true })
  await rig.rpc('flowSave', { id: 'own', text: flow(`http://127.0.0.1:${rig.info().port}/rpc`) })
  const r = await ended()
  assert.equal(r.status, 'failed')
  assert.ok(r.log.some((l: string) => /can't call Laki's own port/.test(l)), r.log.join('\n'))
  const srv = createServer((_q, res) => res.end('{}'))
  await new Promise<void>(ok => srv.listen(0, '127.0.0.1', ok))
  t.after(() => srv.close())
  await rig.rpc('flowSave', { id: 'own', text: flow(`http://localhost:${(srv.address() as AddressInfo).port}/x`) })
  assert.equal((await ended()).status, 'done')
})

// W11, W16: a schema's answer out of a for-each block and a called workflow; what an If or a Case tested, said
test("W11: a for-each block's items and a called workflow give their blocks' JSON, each field by name; W16: the log says the value a test saw", async t => {
  const says = ['{"risk":"low","who":{"name":"ann"}}', '{"risk":"high"}', '{"risk":"none","ok":true}', '{"ok":true}']
  const or = await openrouter(t, says.map(content => reply({ content }, { prompt_tokens: 1, completion_tokens: 1, cost: 0.001 })))
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const RISK = '{"type":"object","required":["risk"],"properties":{"risk":{"type":"string"},"who":{"type":"object"},"ok":{"type":"boolean"}}}'
  const OK = '{"type":"object","required":["ok"],"properties":{"ok":{"type":"boolean"}}}'
  await rig.rpc('flowSave', { id: 'sub', text: `# Sub\nruns in: main\n\n## start\ninput: none\nnext: judge\n\n## judge\nllm: x/fast\nschema: ${RISK}\n> judge\nok: done\nerror: done\n\n## done\nend: success\n` })
  const text = `# Loop\nruns in: main\n\n## start\ninput: none\nnext: loop\n\n## loop\neach: ["a","b"]\n  ## rate\n  llm: x/fast\n  schema: ${RISK}\n  > rate {{item}}\n  ## note\n  run: echo {{steps.rate.json.risk}}\nok: call\nfail: e\n\n## call\nworkflow: sub\nok: last\nfail: e\n\n## last\nllm: x/fast\nschema: ${OK}\n> ok?\nok: sure\nerror: e\n\n## sure\nchoice: steps.last.json.ok equals "yes"\n- yes \u2192 e\n- no \u2192 again\n\n## again\ncase: steps.last.json.ok\n- equals "true" \u2192 e\n- else \u2192 e\n\n## e\nend: success\n`
  const saved = await rig.rpc('flowSave', { id: 'loop', text })
  assert.deepEqual(saved.problems, [])
  const { id } = await rig.rpc('flowStart', { workflow: 'loop', project: p.id })
  const r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await rig.rpc('flowGet', { id })), 'the end', 20000)
  assert.equal(r.status, 'done', r.log.join('\n'))
  const v = (k: string) => r.vars[`steps.${k}`]
  assert.deepEqual([v('loop.items[0].json.risk'), v('loop.items[1].json.risk'), v('loop.items[0].json.who.name'), v('loop.items[1].json.who.name')], ['low', 'high', 'ann', undefined])
  assert.deepEqual([v('loop.items[0].json'), v('loop.items[0].output'), v('loop.items[1].output')], [says[0], 'low', 'high'])
  assert.deepEqual([v('call.json'), v('call.json.risk'), v('call.json.ok')], [says[2], 'none', 'true'])
  const why = (b: string) => r.decisions.find((d: any) => d.block === b)
  assert.deepEqual([why('sure').exit, why('sure').why], ['no', 'steps.last.json.ok doesn\'t equal "yes" (true)'])
  assert.equal(why('again').why, 'steps.last.json.ok equals "true" (true)')
  // said before it runs too: a hint, not a problem
  const wf = parse(text, 'loop').workflow
  assert.deepEqual(hints(wf).filter(h => /never/.test(h)), ['sure: steps.last.json.ok is true or false, never "yes": test it with equals "true"'])
  assert.ok(flowVars(wf).some(x => x.name === 'steps.loop.items[0].json.risk'))
})

test('W17: a wait by a time zone: until and working hours in New York and Kyiv, over their clock changes; its schedule\'s zone, else the workflow\'s', () => {
  const ny = 'America/New_York'
  const kyiv = 'Europe/Kyiv'
  const t = (iso: string) => Date.parse(iso)
  const now = t('2026-11-19T20:00:00Z') // Thursday: 15:00 in New York, 22:00 in Kyiv
  assert.equal(waitEnd({ until: '18:00' }, now, undefined, ny), t('2026-11-19T23:00:00Z'))
  assert.equal(waitEnd({ until: '18:00' }, now, undefined, kyiv), t('2026-11-20T16:00:00Z')) // past there: tomorrow's
  assert.equal(waitEnd({ until: 'tomorrow 9am' }, now, undefined, ny), t('2026-11-20T14:00:00Z'))
  assert.equal(waitEnd({ until: '2026-11-20 14:30' }, now, undefined, kyiv), t('2026-11-20T12:30:00Z'))
  assert.match((waitEnd({ until: '2026-02-31 10:00' }, now, undefined, ny) as { error: string }).error, /a time/)
  assert.equal(waitEnd({ for: '2h' }, now, undefined, ny), now + 2 * 3600000, 'a length has no zone')
  // working hours, 09:00 to 18:00 on weekdays there
  assert.equal(waitEnd({ hours: 'work' }, now, undefined, ny), now, 'inside them')
  assert.equal(waitEnd({ hours: 'off' }, now, undefined, ny), t('2026-11-19T23:00:00Z'))
  assert.equal(waitEnd({ hours: 'off' }, now, undefined, kyiv), now, 'over there already')
  assert.equal(waitEnd({ hours: 'work' }, now, undefined, kyiv), t('2026-11-20T07:00:00Z'))
  // Friday evening in Kyiv, before its clocks go back on Sunday 25 October: Monday 09:00 is an hour later by UTC
  assert.equal(waitEnd({ hours: 'work' }, t('2026-10-23T16:00:00Z'), undefined, kyiv), t('2026-10-26T07:00:00Z'))
  // New York's clocks go forward on Sunday 8 March 2026: 02:30 isn't there, an hour later is
  assert.equal(waitEnd({ until: '02:30' }, t('2026-03-08T05:00:00Z'), undefined, ny), t('2026-03-08T07:30:00Z'))
  assert.equal(waitEnd({ until: '18:00' }, t('2026-03-08T05:00:00Z'), undefined, ny), t('2026-03-08T22:00:00Z'))
  // the file's
  const text = WAIT('wait: until 18:00').replace('runs in: main', 'runs in: main · time zone: new york')
  const { workflow, problems } = parse(text, 'pause')
  assert.deepEqual([workflow.tz, problems, check(workflow)], [ny, [], []])
  assert.match(toFile(workflow), /^runs in: main · session: new · time zone: America\/New_York$/m)
  assert.equal(parse(toFile(workflow), 'pause').workflow.tz, ny)
  assert.match(check(parse(text.replace('new york', 'Mars'), 'pause').workflow).join(), /time zone: Mars\?/)
})

test("W17: a run's zone: its schedule's first, else the workflow's; its wait and its log say both clocks", { timeout: 60000 }, async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone
  const soon = (tz: string) => new Date(Date.now() + 3 * 3600000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz })
  const [far, other] = ['Pacific/Kiritimati', 'Pacific/Pago_Pago'].map(z => (soon(z) === soon(here) ? 'Asia/Tokyo' : z)) // never this machine's clock (the same clock is said once)
  const run = async (tz?: string) => {
    await rig.rpc('flowSave', { id: 'pause', text: WAIT(`wait: until ${soon(tz ?? other)}`).replace('runs in: main', `runs in: main · time zone: ${other}`) })
    const s = await rig.rpc('scheduleSet', { project: p.id, workflow: 'pause', prompt: 'x', when: 'every day at 9am', ...(tz && { tz }) })
    await rig.rpc('scheduleRun', { id: s.id })
    const r = await until(async () => (await rig.rpc('state')).flows?.find((f: any) => f.trigger === `schedule ${s.id}` && f.wait?.kind === 'timer'), 'it waits')
    return rig.rpc('flowGet', { id: r.id })
  }
  for (const [given, zone] of [[far, far], [undefined, other]] as const) {
    const r = await run(given)
    assert.deepEqual([r.tz, r.wait.tz], [zone, zone])
    assert.ok(Math.abs(r.wait.until - Date.now() - 3 * 3600000) < 61000, `in 3 hours by ${zone}`)
    assert.match(r.log.join('\n'), new RegExp(`waits until .* ${zone.split('/')[1].replace('_', ' ')} · .* here`))
    await rig.rpc('flowWaitEnd', { id: r.id, act: 'cancel' })
  }
  assert.equal((await rig.rpc('flowStart', { workflow: 'pause', project: p.id, tz: 'Mars' })).tz, other, "a zone it doesn't know: the workflow's")
})

// W21: a called workflow's steps on the run's canvas, and breakpoints on them
test('W21 callSteps: each step of a call by its full id: its last way, where the run is, what the call never came to; an earlier time through is not this one; simTrace keeps both', () => {
  const b = (id: string, more: object = {}) => ({ id, kind: 'run', ...more })
  const d = (block: string, exit = 'ok', more: object = {}) => ({ at: 1, block, exit, why: 'w', ...more })
  const inner = [b('sub/start', { kind: 'start' }), b('sub/name'), b('sub/fix'), b('sub/deep', { kind: 'call' }), b('sub/deep/one'), b('sub/each', { kind: 'each', children: [b('sub/kid')] })]
  const at = (o: object) => (s => Object.fromEntries(Object.values(s).flat().map(x => [x.id, x.state])))(callSteps({ inner, status: 'running', ...o } as never))
  const none = Object.fromEntries(inner.map(x => [x.id, undefined]))
  assert.deepEqual(at({ decisions: [d('start')], cur: 'start' }), none, 'not there yet')
  const going = [d('sub/start', 'next'), d('sub/name', 'fail', { bad: true })]
  assert.deepEqual(at({ decisions: going, cur: 'sub/fix' }), { ...none, 'sub/start': 'done', 'sub/name': 'failed', 'sub/fix': 'running' })
  assert.equal(at({ decisions: going, cur: 'sub/fix', status: 'waiting', wait: { kind: 'ask' } })['sub/fix'], 'waiting')
  assert.equal(at({ decisions: going, cur: 'sub/fix', status: 'paused', wait: { kind: 'hold', brk: 'breakpoint' } })['sub/fix'], undefined, 'parked before it')
  assert.deepEqual([at({ decisions: going, cur: 'sub/deep/one' })['sub/deep'], at({ decisions: going, cur: 'sub/deep/one' })['sub/deep/one']], ['running', 'running'])
  assert.equal(at({ decisions: going, cur: 'sub/kid' })['sub/each'], 'running', "a for-each's body")
  const over = [...going, d('sub/fix'), d('sub')]
  assert.deepEqual(at({ decisions: over, cur: 'after' }), { 'sub/start': 'done', 'sub/name': 'failed', 'sub/fix': 'done', 'sub/deep': 'skipped', 'sub/deep/one': undefined, 'sub/each': 'skipped' })
  // a loop back into the call: the first time's ways are gone while it runs again
  assert.deepEqual(at({ decisions: [...over, d('after'), d('sub/start', 'next')], cur: 'sub/name' }), { ...none, 'sub/start': 'done', 'sub/name': 'running' })
  const t = simTrace({ flow: { blocks: [b('start'), b('sub', { kind: 'call' }), b('after')] }, inner, decisions: going, cur: 'sub/fix' } as never)
  assert.deepEqual([t.visited.map(x => x.block), t.skipped, t.skippedIn], [['sub/start', 'sub/name'], ['start', 'after'], ['sub/deep', 'sub/each']])
})

test('W21: a breakpoint on a step inside a called workflow parks the run before it; Continue goes on; a long failure is whole in the log', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const get = (id: string) => rig.rpc('flowGet', { id })
  await rig.rpc('flowSave', { id: 'sub', text: SUB })
  await rig.rpc('flowSave', { id: 'caller', text: CALLER })
  const run = await rig.rpc('flowStart', { workflow: 'caller', project: p.id, task: 'ann', breakpoints: ['sub/ask'] })
  let r = await until(async () => (x => x.wait?.kind === 'hold' && x)(await get(run.id)), 'parked')
  assert.deepEqual([r.cur, r.wait.brk], ['sub/ask', 'breakpoint'])
  assert.deepEqual(callSteps(r).sub.filter(s => s.state).map(s => [s.id, s.state]), [['sub/start', 'done'], ['sub/name', 'done']])
  await rig.rpc('flowHold', { id: run.id, on: false })
  r = await until(async () => (x => x.wait?.kind === 'ask' && x)(await get(run.id)), 'it asks')
  assert.equal(callSteps(r).sub.find(s => s.id === 'sub/ask')?.state, 'waiting')
  await rig.rpc('flowAnswer', { id: run.id, n: 0 })
  r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await get(run.id)), 'the end')
  assert.equal(callSteps(r).sub.find(s => s.id === 'sub/ask')?.state, 'done')
  // one the canvas sets as it goes: its full id too
  const two = await rig.rpc('flowStart', { workflow: 'caller', project: p.id, task: 'bo' })
  await until(async () => (await get(two.id)).wait?.kind === 'ask', 'it asks')
  assert.deepEqual((await rig.rpc('flowBreak', { id: two.id, block: 'sub/done', on: true })).breakpoints, ['sub/done'])
  await assert.rejects(rig.rpc('flowBreak', { id: two.id, block: 'sub/nope', on: true }), /which block/)
  await rig.rpc('flowAnswer', { id: two.id, n: 0 })
  r = await until(async () => (x => x.wait?.kind === 'hold' && x)(await get(two.id)), 'parked')
  assert.equal(r.cur, 'sub/done')
  await rig.rpc('flowStop', { id: two.id })
  // its failure: 80 characters on the call's way, all of it under that line in the log
  const words = `It failed because ${'of one thing and another '.repeat(8)}END`
  await rig.rpc('flowSave', { id: 'sub', text: `# Sub\nruns in: main\n\n## start\ninput: task?\nnext: bad\n\n## bad\nend: failed\n> ${words}\n` })
  const three = await rig.rpc('flowStart', { workflow: 'caller', project: p.id, task: 'cy' })
  r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await get(three.id)), 'the end')
  assert.ok(r.decisions.find((x: any) => x.block === 'sub').why.length < 120)
  const line = r.log.find((l: string) => /sub → fail/.test(l))
  assert.ok(line.split('\n').slice(1).join('\n').includes('END'), line)
})

test("W22: stepsIn keeps a call's steps in order, its own call's under them; a snapshot that loops back on itself ends", () => {
  const st = (id: string) => ({ id, name: id, kind: 'agent' as const })
  const steps = { c: [st('c/a'), st('c/d')], 'c/a': [st('c/a/x')], 'c/d': [st('c'), st('c/a')] }
  assert.deepEqual(stepsIn(steps, 'c').map(s => [s.id, s.depth]), [['c/a', 0], ['c/a/x', 1], ['c/d', 0]])
  const deep: Record<string, ReturnType<typeof st>[]> = {}
  for (let i = 0; i < 50; i++) deep[`n${i}`] = [st(`n${i + 1}`)]
  assert.ok(stepsIn(deep, 'n0').length <= 10, 'no deeper than 8 calls in')
})

// W40: a command stopped at its timeout that still exits 0 (it traps TERM) is no success, alone or in a parallel block
test('W40: a run block past its timeout leaves as fail even when the stopped command exits with 0', async t => {
  const rig = await fresh(t, { env: { LAKI_FLOW_MIN_MS: '700' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const slow = `trap 'exit 0' TERM; echo here; sleep 30 & wait`
  await rig.rpc('flowSave', { id: 'late', text: `# Late\nruns in: main\n\n## start\ninput: none\nnext: a\n\n## a\nrun: ${slow}\ntimeout: 1\nok: bad\nfail: both\n\n## both\nparallel: all\n  ## b\n  run: ${slow}\n  timeout: 1\n  ## c\n  run: true\nok: bad\nfail: done\n\n## done\nend: success\n\n## bad\nend: failed\n` })
  const run = await rig.rpc('flowStart', { workflow: 'late', project: p.id })
  const r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await rig.rpc('flowGet', { id: run.id })), 'ended')
  assert.deepEqual([r.cur, r.vars['steps.a.code'], r.vars['steps.b.code'], r.vars['steps.a.output']], ['done', '0', '0', 'here'])
  assert.deepEqual(r.log.filter((l: string) => /→ fail: stopped after 1 min/.test(l)).length, 2)
})

// W41: a block's out: names are the JSON object's own fields: an inherited one (constructor, toString) is no value
test('W41: out: reads own fields only; a name every object inherits is missing, not a function', async t => {
  assert.deepEqual(outsOf('{"x":1}', ['constructor']), { vars: { constructor: '' }, missing: ['constructor'] })
  assert.deepEqual(outsOf('{"constructor":"a"}', ['constructor']), { vars: { constructor: 'a' }, missing: [] })
  assert.deepEqual(outsOf('{"x":1}', ['toString', 'x']), { vars: { toString: '', x: '1' }, missing: ['toString'] })
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('flowSave', { id: 'own', text: `# Own\nruns in: main\n\n## start\ninput: none\nnext: a\n\n## a\nrun: echo '{"x":1}'\nout: x, toString, constructor\nok: done\n\n## done\nend: success\n` })
  const run = await rig.rpc('flowStart', { workflow: 'own', project: p.id })
  const r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await rig.rpc('flowGet', { id: run.id })), 'ended')
  assert.deepEqual([r.status, r.vars['steps.a.x'], r.vars['steps.a.toString']], ['done', '1', ''])
})

// W42: a run block's out: from its stdout alone, what it says on stderr left to the log
test('W42: out-from: stdout takes a run block’s values from stdout only, alone or in a parallel block; without it, both as before', async t => {
  const say = `echo '{"sha":"good"}'; sleep 0.2; echo '{"sha":"noise"}' >&2`
  const text = (from: string) => `# From\nruns in: main\n\n## start\ninput: none\nnext: a\n\n## a\nrun: ${say}\nout: sha\n${from}ok: both\n\n## both\nparallel: all\n  ## b\n  run: ${say}\n  out: sha\n${from && `  ${from}`}  ## c\n  run: true\nok: done\n\n## done\nend: success\n`
  const { workflow, problems } = parse(text('out-from: stdout\n'), 'from')
  assert.deepEqual([problems, check(workflow)], [[], []])
  assert.deepEqual(parse(toFile(workflow), 'from').workflow, workflow)
  assert.match(toFile(workflow), /out: sha · out-from: stdout/)
  assert.deepEqual(parse(text('out-from: both\n'), 'from').problems, [])
  assert.match(parse(text('out-from: stderr\n'), 'from').problems.join(), /line 11: out-from: stderr\? stdout or both/)
  assert.match(check(parse('# X\n\n## start\ninput: none\nnext: w\n\n## w\nwebhook: https://example.com\nout: a\nout-from: stdout\nok: e\n\n## e\nend: success\n', 'x').workflow).join(), /w: out-from: is for run blocks/)
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  for (const [from, want] of [['out-from: stdout\n', 'good'], ['', 'noise']]) {
    await rig.rpc('flowSave', { id: 'from', text: text(from) })
    const run = await rig.rpc('flowStart', { workflow: 'from', project: p.id })
    const r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await rig.rpc('flowGet', { id: run.id })), 'ended')
    assert.deepEqual([r.status, r.vars['steps.a.sha'], r.vars['steps.b.sha']], ['done', want, want])
    assert.match(r.vars['steps.a.output'], /good[\s\S]*noise/, 'its output is both')
  }
})

// W50: a webhook's idempotency-key: one for the same order (a 502's try, a restart), new for the next visit
test('W50: a webhook sends one idempotency-key for its tries and after a restart, another on its next visit; its own header wins', async t => {
  const hits: { url: string; key?: string }[] = []
  let hold = false
  const srv = createServer((q, s) => {
    hits.push({ url: q.url!, key: q.headers['idempotency-key'] as string | undefined })
    if (hold) return // held: a restart cuts it
    s.writeHead(q.url === '/loop' && hits.length === 1 ? 502 : 200, { 'retry-after': '0.1' }).end('{}')
  })
  await new Promise<void>(ok => srv.listen(0, '127.0.0.1', ok))
  t.after(() => (srv.closeAllConnections(), srv.close()))
  const at = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`
  const text = `# Hooks
runs in: main

## start
input: none
next: loop

## loop
webhook: ${at}/loop
max: 2 → own
ok: loop
error: bad

## own
webhook: ${at}/own
header: Idempotency-Key: mine
ok: get

## get
webhook: ${at}/get
method: GET
ok: items

## items
each: ["a","b"]
  ## item
  webhook: ${at}/item
ok: both

## both
parallel: all
  ## p1
  webhook: ${at}/p1
  ## p2
  run: true
ok: done
fail: bad

## done
end: success

## bad
end: failed
`
  const rig = await fresh(t, { env: { LAKI_FLOW_RESUME_MS: '200' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('flowSave', { id: 'hooks', text })
  const end = (id: string) => until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await rig.rpc('flowGet', { id })), 'ended')
  const one = await end((await rig.rpc('flowStart', { workflow: 'hooks', project: p.id })).id)
  assert.equal(one.status, 'done', one.log.join('\n'))
  const keys = (u: string) => hits.filter(h => h.url === `/${u}`).map(h => h.key)
  const [a, b, c] = keys('loop')
  assert.equal(keys('loop').length, 3)
  assert.match(a!, /^[0-9a-f]{32}$/)
  assert.equal(b, a, 'the 502 and its try: one order')
  assert.notEqual(c, a, 'its second visit: another')
  assert.deepEqual([keys('own'), keys('get')], [['mine'], [undefined]])
  assert.equal(new Set([...keys('item'), ...keys('p1'), a, c]).size, 5, 'each item, each block its own')

  // a restart while the server holds it: the same key again, said in the log
  hits.length = 0
  hold = true
  const two = await rig.rpc('flowStart', { workflow: 'hooks', project: p.id })
  await until(() => hits.length === 1, 'sent')
  await rig.stop()
  hold = false
  await rig.start()
  const r = await end(two.id)
  assert.deepEqual([hits[1].url, hits[1].key], ['/loop', hits[0].key])
  assert.notEqual(hits[0].key, a, 'another run: another key')
  assert.ok(r.log.some((l: string) => /loop: the restart cut its request short: sent again with the same idempotency-key/.test(l)), r.log.join('\n'))
})

// W113: a wait on checks counts the hours the Mac was awake, and looks once more after a sleep before it gives up
test('W113: a wait on checks: the Mac asleep is not its hour, a green CI after it passes, a running one keeps the rest; awake it ends at the hour', async t => {
  const rig = await fresh(t, { env: { LAKI_PR_SCAN_MS: '3600000' } }) // its PR read only as the block asks
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  const pr = (conclusion: string) => writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), JSON.stringify({ number: 7, state: 'OPEN', url: 'https://example.invalid/pr/7', headRefOid: 'h1', statusCheckRollup: [{ __typename: 'CheckRun', name: 'test', status: conclusion ? 'COMPLETED' : 'IN_PROGRESS', conclusion }] }))
  pr('')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('flowSave', { id: 'ci', text: '# CI\nruns in: worktree · session: new\n\n## start\ninput: task\nnext: w\n\n## w\nwait: checks\npass: ok\nfail: bad\n\n## ok\nend: success\n\n## bad\nend: failed\n' })
  const get = (id: string) => rig.rpc('flowGet', { id })
  const [MIN, H] = [60_000, 3_600_000]
  const start = async () => {
    const { id, ws } = await rig.rpc('flowStart', { workflow: 'ci', project: p.id, task: 'ci' })
    await until(async () => (await get(id)).cur === 'w' && (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws)?.pr?.checks === 'pending', 'its checks seen running')
    const t0 = (await get(id)).at
    return { id, tick: async (ms: number, slept?: number) => (await rig.rpc('flowTick', { now: t0 + ms, ...(slept && { slept }) }), await sleep(300), get(id)) }
  }
  const a = await start()
  assert.equal((await a.tick(59 * MIN)).cur, 'w')
  const late = await a.tick(61 * MIN)
  assert.deepEqual([late.status, late.decisions.at(-1).exit, late.decisions.at(-1).why], ['failed', 'fail', 'nothing after 60 min'], 'no sleep: as ever')

  const b = await start()
  assert.equal((await b.tick(20 * MIN)).cur, 'w')
  assert.equal((await b.tick(11 * H + 20 * MIN, 11 * H)).cur, 'w', 'asleep eleven hours, CI still runs: 40 minutes left')
  assert.equal((await b.tick(11 * H + 59 * MIN)).cur, 'w')
  pr('SUCCESS') // green since, and not read yet
  await rig.rpc('flowTick', { now: (await get(b.id)).at + 11 * H + 61 * MIN })
  const r = await until(async () => (x => x.status !== 'running' && x)(await get(b.id)), 'over')
  assert.deepEqual([r.status, r.decisions.at(-1).exit], ['done', 'pass'], 'looked once more before it gave up')
})

// A333: past today's cap a block that asks a model waits where it is, over a restart too, then finishes
test("A333: an AI call past today's spend cap waits, its time stopped, then finishes after a raise; a parallel's waits while its command runs", async t => {
  let n = 0
  const srv = createServer((_req, res) => {
    n++
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ model: 'x/fast', choices: [{ message: { content: 'Short.' } }], usage: { prompt_tokens: 1, completion_tokens: 1, cost: 1.5 } }))
  })
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r))
  t.after(() => (srv.closeAllConnections(), srv.close()))
  const rig = await fresh(t, { env: { LAKI_AI_API: `http://127.0.0.1:${(srv.address() as AddressInfo).port}` } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { dayCap: 1 })
  await rig.rpc('flowSave', { id: 'two', text: '# Two\nruns in: main\n\n## start\ninput: none\nnext: one\n\n## one\nllm: x/fast\n> a\nok: two\n\n## two\nllm: x/fast\ntimeout: 1\n> b\nok: both\n\n## both\nparallel: all\n  ## cmd\n  run: echo hi\n  ## ask\n  llm: x/fast\n  > c\nok: e\nfail: e\n\n## e\nend: success\n' })
  const run = await rig.rpc('flowStart', { workflow: 'two', project: p.id })
  const get = () => rig.rpc('flowGet', { id: run.id })
  const r = await until(async () => (x => x.wait?.kind === 'day' && x)(await get()), 'the second waits')
  assert.deepEqual([r.cur, r.status, n], ['two', 'paused', 1])
  assert.deepEqual((await rig.rpc('state')).day.parts.workflows, 1.5)
  const spent = r.spent ?? 0
  await rig.stop()
  await rig.start()
  await until(async () => (x => x.wait?.kind === 'day' && x.log.some((l: any) => /back at two/.test(l.text ?? l)))(await get()), 'waits again after a restart')
  await rig.rpc('flowTick', { now: Date.now() + 3 * 60_000 })
  assert.deepEqual([(await get()).status, n], ['paused', 1], 'past its timeout: still waits')
  assert.ok(((await get()).spent ?? 0) - spent < 5000, 'not its working time')
  await rig.rpc('dayMore', { usd: 1 }) // $1.50 of $2: the second goes, and past it again
  const par = await until(async () => (x => x.cur === 'both' && x.log.some((l: any) => /ask: waits: today's spend cap is reached/.test(l.text ?? l)) && x.par?.both?.cmd === 'ok' && x)(await get()), 'the parallel: its command done, its call waits')
  assert.deepEqual([par.status, n], ['running', 2])
  await rig.rpc('dayMore', { usd: 10 })
  const end = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await get()), 'the end')
  assert.deepEqual([end.status, n, end.decisions.map((d: any) => `${d.block}:${d.exit}`)], ['done', 3, ['start:next', 'one:ok', 'two:ok', 'both:ok']])
})

// W115: a command a restart cut runs again only when its block says so, or you do
const RUN = (more = '') => `# Deploy
One command.

runs in: main

## start
input: task?
next: work

## work
run: {{CMD}}
${more}ok: done
fail: bad

## done
end: success

## bad
end: failed
`
test('W115: a command a restart cut asks before it runs again: It’s done goes on, Run it again runs it; retry: or after a restart: again: no question; a parallel’s too', async t => {
  const { workflow, problems } = parse(RUN('after a restart: again\n'), 'x')
  assert.deepEqual([problems, check(workflow), workflow.blocks[1].restart], [[], [], 'again'])
  assert.match(toFile(workflow), /^after a restart: again$/m)
  assert.deepEqual(parse(RUN('after a restart: maybe\n'), 'x').problems, ['line 12: after a restart: ask or again'])
  assert.equal(toFile(parse(RUN('after a restart: ask\n'), 'x').workflow).includes('after a restart'), false, 'ask: as unset')
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const lines = (f: string) => (existsSync(join(rig.data, f)) ? readFileSync(join(rig.data, f), 'utf8').trim().split('\n').length : 0)
  // writes a line, says one, then waits for its file (never, till it's there)
  const cmd = (f: string) => `echo x >> "${join(rig.data, f)}"; echo "step 1 of ${f}"; while [ ! -f "${join(rig.data, `${f}.go`)}" ]; do sleep 0.1; done`
  const start = async (id: string, text: string) => (await rig.rpc('flowSave', { id, text }), (await rig.rpc('flowStart', { workflow: id, project: p.id })).id as string)
  const ids = {
    done: await start('done', RUN().replace('{{CMD}}', cmd('done'))),
    again: await start('again', RUN().replace('{{CMD}}', cmd('again'))),
    says: await start('says', RUN('after a restart: again\n').replace('{{CMD}}', cmd('says'))),
    retry: await start('retry', RUN('retry: 1\n').replace('{{CMD}}', cmd('retry'))),
    par: await start('par', PAR('all', kid('a', cmd('para')) + `  ## b\n  run: ${cmd('parb')}\n  after a restart: again\n`)),
  }
  const get = (id: string) => rig.rpc('flowGet', { id })
  const files = ['done', 'again', 'says', 'retry', 'para', 'parb']
  await until(() => files.every(f => lines(f) === 1), 'all at work')
  await rig.stop()
  for (const f of ['says', 'retry', 'para', 'parb', 'again']) writeFileSync(join(rig.data, `${f}.go`), '')
  await rig.start()
  const asked = async (id: string) => until(async () => (r => r.status === 'waiting' && r.wait.cut && r)(await get(id)), `${id} asks`, 20000)
  const [done, par] = [await asked(ids.done), await asked(ids.par)]
  await asked(ids.again)
  assert.match(done.wait.question, /^work was cut off by a restart after \d+ s: echo x[^]*\nDid it finish\?$/)
  assert.deepEqual([done.wait.show, done.wait.options, par.wait.cut], ['step 1 of done', ['Run it again', 'It’s done, go on', 'Stop the run'], ['a']])
  const ends = (id: string) => until(async () => (r => FLOW_ENDED.includes(r.status) && r)(await get(id)), `${id} ends`, 20000)
  const [says, retry] = [await ends(ids.says), await ends(ids.retry)]
  assert.deepEqual([says.status, retry.status, lines('says'), lines('retry')], ['done', 'done', 2, 2])
  assert.ok(says.log.some((l: string) => /work: cut off by the restart after \d+ s, runs again \(after a restart: again\)$/.test(l)), says.log.join('\n'))
  assert.deepEqual([lines('done'), lines('again'), lines('para')], [1, 1, 1], 'not run again unasked')
  await rig.rpc('flowAnswer', { id: ids.done, n: 1 })
  await rig.rpc('flowAnswer', { id: ids.again, n: 0 })
  await rig.rpc('flowAnswer', { id: ids.par, n: 1 })
  assert.deepEqual([(await ends(ids.done)).status, (await ends(ids.again)).status, (await ends(ids.par)).status], ['done', 'done', 'done'])
  assert.deepEqual([lines('done'), lines('again'), lines('para'), lines('parb')], [1, 2, 1, 2])
})

test("W115: a parallel's agent beside a cut command: once you answer, its chat is told to finish, no new tab; a command you call done leaves its out: names empty", async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '60000', LAKI_FLOW_RESUME_MS: '600' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const file = join(rig.data, 'state.json')
  await rig.rpc('flowSave', { id: 'par', text: PAR('all', '  ## one\n  agent: claude\n  > think one\n' + kid('dep', 'sleep 60') + '  out: version\n') })
  const { id } = await rig.rpc('flowStart', { workflow: 'par', project: p.id })
  const get = () => rig.rpc('flowGet', { id })
  const was = await until(async () => (x => x.tabs.one && x.cmds?.dep && x)(await get()), 'both at work')
  await until(async () => (await rig.screen(was.tabs.one)).includes('think one'), 'the prompt typed')
  await until(() => JSON.parse(readFileSync(file, 'utf8')).tabs.find((x: any) => x.id === was.tabs.one)?.resumeId, 'its chat')
  await rig.stop()
  rig.env.FAKE_TURN_MS = '300'
  await rig.start()
  const cut = await until(async () => (x => x.status === 'waiting' && x.wait.cut && x)(await get()), 'it asks', 20000)
  assert.deepEqual(cut.wait.cut, ['dep'])
  await rig.rpc('flowAnswer', { id, n: 1 })
  const r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await get()), 'it ends', 30000)
  assert.equal(r.status, 'done', r.log.join('\n'))
  assert.deepEqual([r.tabs.one, r.turns, r.vars['steps.dep.version']], [was.tabs.one, 1, ''])
  assert.ok(r.log.some((l: string) => / one: its chat resumed in one: told to finish the step$/m.test(l)), r.log.join('\n'))
})

test('W115: a stopped command that ends late leaves the mark of its block at work again', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const [first, ran] = [join(rig.data, 'first'), join(rig.data, 'ran.txt')]
  const pids = () => (existsSync(ran) ? readFileSync(ran, 'utf8').trim().split('\n').map(Number) : [])
  const kids = kid('a', `if [ -f "${first}" ]; then sleep 60; fi; while [ ! -s "${ran}" ]; do sleep 0.1; done; touch "${first}"`) + kid('b', `trap '' TERM; echo $$ >> "${ran}"; while :; do sleep 0.1; done`)
  await rig.rpc('flowSave', { id: 'loop', text: PAR('any', kids).replace('ok: done\n', 'ok: both\nmax: 3 → done\n') })
  const { id } = await rig.rpc('flowStart', { workflow: 'loop', project: p.id })
  await until(() => pids().length === 2, 'at work again')
  await until(() => !running(pids()[0]), 'the first one ended', 20000)
  await sleep(200)
  assert.equal((await rig.rpc('flowGet', { id })).cmds?.b?.pid, pids()[1])
  await rig.rpc('flowStop', { id })
  await until(() => !running(pids()[1]), 'stopped', 20000)
})

test('W115: the daemon killed, its command still alive: no second one, even with after a restart: again; End it and run again ends the old one first', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const [ran, go] = [join(rig.data, 'ran.txt'), join(rig.data, 'go')]
  const pids = () => (existsSync(ran) ? readFileSync(ran, 'utf8').trim().split('\n').map(Number) : [])
  await rig.rpc('flowSave', { id: 'dep', text: RUN('after a restart: again\n').replace('{{CMD}}', () => `echo $$ >> "${ran}"; while [ ! -f "${go}" ]; do sleep 0.1; done`) })
  const { id } = await rig.rpc('flowStart', { workflow: 'dep', project: p.id })
  await until(() => pids().length === 1, 'at work')
  await until(() => JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).flows?.[0]?.cmds?.work?.lstart, 'its mark on disk')
  process.kill(rig.info().pid, 'SIGKILL')
  await rig.stop()
  await rig.start()
  const r = await until(async () => (x => x.status === 'waiting' && x)(await rig.rpc('flowGet', { id })), 'it asks', 20000)
  assert.match(r.wait.question, /^work still runs from before Laki restarted: /)
  assert.deepEqual([r.wait.options[0], pids().length, running(pids()[0])], ['End it and run again', 1, true])
  await assert.rejects(rig.rpc('flowAnswer', { id, n: 1 }), /it still runs/)
  await rig.rpc('flowAnswer', { id, n: 0 })
  await until(() => pids().length === 2, 'the second one')
  assert.equal(running(pids()[0]), false, 'the first one ended')
  writeFileSync(go, '')
  await until(async () => (await rig.rpc('flowGet', { id })).status === 'done', 'done')
})

test('U306: blocks copied: the ways and {{steps}} between them follow, others go; a for-each’s children; another workflow; never the start; 100 at most', () => {
  const at = (id: string, blocks: string) => (r => (assert.deepEqual([...r.problems, ...check(r.workflow)], []), r.workflow))(parse(`# ${id}\nruns in: here\n\n${blocks}`, id))
  const wf = at('one', '## start\nnext: agent\n\n## agent\nname: Fix\nagent: claude\n> Fix it\nmax: 3 → end\nnext: tests\n\n## tests\nname: Tests\nrun: npm test\nok: each\nfail: agent\n\n## each\nname: Every\neach: {{steps.tests.output}}\n  ## lint\n  run: echo {{steps.lint.output}} {{steps.agent.answer}}\nok: end\n\n## end\nend: success\n')
  const pos = new Map(wf.blocks.map((b, i): [string, [number, number]] => [b.id, [0, i * 100]]))
  const ids = (w: { blocks: { id: string; children?: { id: string }[] }[] }) => w.blocks.flatMap(b => [b.id, ...(b.children ?? []).map(c => c.id)])
  const two = copyBlocks(wf, ['start', 'agent', 'tests'], pos)
  assert.deepEqual(two.map(b => [b.id, b.at]), [['agent', [0, 100]], ['tests', [0, 200]]], 'no start, where they were drawn')
  const same = structuredClone(wf)
  assert.deepEqual(pasteBlocks(same, two, () => 220), ['agent2', 'tests2'])
  const [a, t] = same.blocks.slice(-2)
  assert.deepEqual([a.name, a.to, a.at], ['Fix (copy)', { next: 'tests2' }, [220, 100]])
  assert.deepEqual(t.to, { fail: 'agent2' }, 'its way to a third block gone')
  assert.deepEqual(same.blocks.slice(0, -2), wf.blocks, 'the others as they were')
  assert.equal(new Set(ids(same)).size, ids(same).length)
  // a for-each with its blocks, the {{steps}} in them
  const three = structuredClone(wf)
  assert.deepEqual(pasteBlocks(three, copyBlocks(wf, ['each', 'agent'], pos)), ['agent2', 'each2'])
  const kid = three.blocks.at(-1)!.children![0]
  assert.deepEqual([kid.id, kid.cmd], ['lint2', 'echo {{steps.lint2.output}} {{steps.agent2.answer}}'])
  // into another workflow: ids kept where free, the file passes its check
  const other = at('two', '## start\nnext: agent\n\n## agent\nname: Other\nagent: codex\n> Do it\nnext: end\n\n## end\nend: success\n')
  assert.deepEqual(pasteBlocks(other, copyBlocks(wf, ['agent', 'tests'], pos)), ['agent2', 'tests'])
  assert.equal(other.blocks.find(b => b.id === 'agent2')!.name, 'Fix')
  assert.deepEqual(ids(parse(toFile(other), 'two').workflow), ids(other))
  assert.deepEqual(parse(toFile(other), 'two').problems, [])
  const many = Array.from({ length: 98 }, (_, i) => ({ ...two[0], id: `x${i}` }))
  assert.throws(() => pasteBlocks(structuredClone(wf), many), /100 blocks at most: 5 here, 98 more to add/)
})
