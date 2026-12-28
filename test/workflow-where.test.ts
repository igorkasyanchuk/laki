// Where and when a workflow run goes: the queue past at once and Run First, a run waiting at an ask freeing its slot, a
// workspace you have, your tab, run blocks on an SSH host. The rest of a run: workflow-runs.test.ts
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { QUEUE_MAX, check, FLOW_ENDED, parse, toFile } from '../src/shared/workflow.ts'
import { fresh, sleep, until } from './helpers.ts'
import { AGENT } from './flows.ts'

const QUEUE = `# Queue
One at a time.

runs in: worktree · session: new · at once: 1

## start
input: task
next: gate

## gate
run: while [ ! -f {{task}} ]; do sleep 0.1; done
after a restart: again
ok: end

## end
end: success
`

// at once: 1 while a run waits for you: its slot is free for another; answered, it waits for one again
const PARK = `# Park
runs in: worktree · session: new · at once: 1

## start
input: task
next: gate

## gate
ask: Go on?
- Go → hold
- Stop → stop

## hold
run: while [ ! -f {{task}} ]; do sleep 0.1; done
ok: end

## end
end: success

## stop
end: failed
`

test('workflow queue: past at once a run is queued, no workspace; it starts as a slot frees; a stop; a restart keeps it', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { workflows: true })
  await rig.rpc('flowSave', { id: 'queue', text: QUEUE })
  const get = (id: string) => rig.rpc('flowGet', { id })
  const go = (k: string) => join(rig.home, `go-${k}`) // its gate's file: there, the run goes on
  const a = await rig.rpc('flowStart', { workflow: 'queue', project: p.id, task: go('a') })
  assert.ok(a.ws)
  await until(async () => (await get(a.id)).cur === 'gate', 'a at its gate')
  const b = await rig.rpc('flowStart', { workflow: 'queue', project: p.id, task: go('b') })
  assert.equal(b.status, 'queued')
  assert.equal(b.ws, undefined, 'no workspace yet')
  assert.ok(b.log.some((l: string) => / queued: 1 going \(at once: 1\)$/.test(l)))
  assert.equal((await rig.rpc('state')).flows.find((r: any) => r.id === b.id).status, 'queued')

  // a stop ends a queued one, no workspace made
  const c = await rig.rpc('flowStart', { workflow: 'queue', project: p.id, task: go('c') })
  assert.ok(c.log.some((l: string) => /1 ahead of it$/.test(l)))
  assert.equal((await rig.rpc('flowStop', { id: c.id })).status, 'stopped')
  assert.equal((await get(c.id)).ws, undefined)

  // QUEUE_MAX waiting their turn, then refused
  const more = []
  for (let i = 1; i < QUEUE_MAX; i++) more.push(await rig.rpc('flowStart', { workflow: 'queue', project: p.id, task: `more ${i}` }))
  await assert.rejects(rig.rpc('flowStart', { workflow: 'queue', project: p.id, task: 'one too many' }), new RegExp(`Queue has ${QUEUE_MAX} runs waiting their turn already \\(at once: 1\\): stop one, or wait`))
  for (const r of more) await rig.rpc('flowForget', { id: r.id })

  // a restart: still queued, a still at its gate
  await rig.stop()
  await rig.start()
  await sleep(300)
  assert.equal((await get(b.id)).status, 'queued')
  assert.equal((await get(a.id)).cur, 'gate')

  // a ends: b starts in its own worktree
  writeFileSync(go('a'), '')
  await until(async () => (await get(a.id)).status === 'done', 'a done', 15000)
  const r = await until(async () => {
    const x = await get(b.id)
    return x.cur === 'gate' && x.status === 'running' && x
  }, 'b at its gate', 15000)
  assert.ok(r.log.some((l: string) => / its turn: a slot freed$/.test(l)))
  const ws = (await rig.rpc('state')).workspaces.find((w: any) => w.id === r.ws)
  assert.equal(ws.kind, 'worktree')
  assert.notEqual(r.ws, a.ws)
  assert.equal(ws.flow, b.id)
})

test('workflow queue: Run First takes the next free slot, the newest promotion first; only a queued run', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { workflows: true })
  await rig.rpc('flowSave', { id: 'queue', text: QUEUE })
  const get = (id: string) => rig.rpc('flowGet', { id })
  const go = (k: string) => join(rig.home, `go-${k}`)
  const a = await rig.rpc('flowStart', { workflow: 'queue', project: p.id, task: go('a') })
  await until(async () => (await get(a.id)).cur === 'gate', 'a at its gate')
  const [b, c, d] = [await rig.rpc('flowStart', { workflow: 'queue', project: p.id, task: go('b') }), await rig.rpc('flowStart', { workflow: 'queue', project: p.id, task: go('c') }), await rig.rpc('flowStart', { workflow: 'queue', project: p.id, task: go('d') })]
  await assert.rejects(rig.rpc('flowFirst', { id: a.id }), /that run is running, not queued/)
  assert.ok((await rig.rpc('flowFirst', { id: c.id })).promoted)
  await sleep(5)
  assert.equal((await rig.rpc('flowFirst', { id: d.id })).status, 'queued', 'no slot yet: it waits, first in line')
  writeFileSync(go('a'), '')
  const x = await until(async () => (r => r.cur === 'gate' && r)(await get(d.id)), 'd goes first', 15000)
  assert.equal(x.promoted, undefined, 'its mark cleared as it starts')
  assert.ok(x.log.some((l: string) => / Run First: it takes the next free slot$/.test(l)))
  assert.equal((await get(b.id)).status, 'queued')
  assert.equal((await get(c.id)).status, 'queued')
})

// at once: 1: a run waiting at an ask frees its slot, so another runs meanwhile; answered while that one holds the slot,
// it waits for one (slot), ahead of any queued run, and goes on as it frees
test('workflow at once: a run waiting at an ask frees its slot; answered, it waits for one again, then goes on', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { workflows: true })
  await rig.rpc('flowSave', { id: 'park', text: PARK })
  const get = (id: string) => rig.rpc('flowGet', { id })
  const go = (k: string) => join(rig.home, `go-${k}`)
  const one = await rig.rpc('flowStart', { workflow: 'park', project: p.id, task: go('one') })
  await until(async () => (await get(one.id)).wait?.kind === 'ask', 'one asks')
  const two = await rig.rpc('flowStart', { workflow: 'park', project: p.id, task: go('two') })
  assert.notEqual(two.status, 'queued', 'one waits for you: its slot is free')
  await until(async () => (await get(two.id)).wait?.kind === 'ask', 'two asks')
  await rig.rpc('flowAnswer', { id: two.id, n: 0 }) // Go: two holds the slot at hold
  await until(async () => (r => r.cur === 'hold' && r.status === 'running')(await get(two.id)), 'two at work')
  const three = await rig.rpc('flowStart', { workflow: 'park', project: p.id, task: go('three') })
  assert.equal(three.status, 'queued', 'the slot is taken')
  await rig.rpc('flowAnswer', { id: one.id, n: 0 }) // Go: no slot now
  const parked = await until(async () => (r => r.wait?.kind === 'slot' && r)(await get(one.id)), 'one waits for a slot')
  assert.equal(parked.wait.block, 'hold')
  assert.equal((await get(three.id)).status, 'queued')
  writeFileSync(go('two'), '')
  await until(async () => (await get(two.id)).status === 'done', 'two done', 15000)
  const back = await until(async () => (r => r.cur === 'hold' && r.status === 'running' && r)(await get(one.id)), 'one goes on first', 15000)
  assert.ok(back.log.some((l: string) => / its turn again: a slot freed$/.test(l)))
  assert.equal((await get(three.id)).status, 'queued', 'behind the run that was back first')
  writeFileSync(go('one'), '')
  await until(async () => (await get(one.id)).status === 'done', 'one done', 15000)
  await until(async () => (await get(three.id)).wait?.kind === 'ask', 'three starts as it frees', 15000)
})

test('workflow runs in a workspace you have: none made, no mark, one run there at a time; runs in: here needs one; archived refused; the CLI’s --ws', async t => {
  const HERE = AGENT('claude', 'review {{task}}').replace('runs in: worktree', 'runs in: here')
  assert.equal(parse(HERE).workflow.where, 'here')
  assert.equal(toFile(parse(HERE, 'agent').workflow), HERE, 'round trip')
  assert.deepEqual(check(parse(HERE).workflow), [])
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { workflows: true })
  await rig.rpc('flowSave', { id: 'here', text: HERE })
  await rig.rpc('flowSave', { id: 'tree', text: AGENT('claude', 'fix {{task}}') })
  const mine = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'mine' })
  await assert.rejects(rig.rpc('flowStart', { workflow: 'here', project: p.id, task: 'x' }), /Agent runs in a workspace you have: pick one/)
  await assert.rejects(rig.rpc('scheduleSet', { project: p.id, workflow: 'here', prompt: 'x', when: 'every day at 9am' }), /Agent runs in a workspace you pick, not on a schedule/)
  const count = async () => (await rig.rpc('state')).workspaces.length
  const before = await count()
  // no project: the workspace's; a worktree workflow given one runs there too
  const run = await rig.rpc('flowStart', { workflow: 'tree', ws: mine.id, task: 'x' })
  assert.deepEqual([run.ws, run.pick, run.project], [mine.id, mine.id, p.id])
  assert.equal(await count(), before, 'no workspace made')
  await assert.rejects(rig.rpc('flowStart', { workflow: 'here', ws: 'mine', task: 'y' }), /mine has a run going: Agent/)
  const r = await until(async () => {
    const x = await rig.rpc('flowGet', { id: run.id })
    return x.status === 'done' && x
  }, 'done', 15000)
  const v = await rig.rpc('state')
  assert.equal(v.tabs.find((x: any) => x.id === r.tabs.work).workspace, mine.id, 'its agent’s tab is there')
  assert.equal(v.workspaces.find((w: any) => w.id === mine.id).flow, undefined, 'no workflow mark: the run didn’t make it')
  assert.ok(r.log.some((l: string) => /in mine \(worktree, branch .*, the one you picked\)/.test(l)), r.log.join('\n'))

  // the CLI: --ws by name, its project then; an archived one refused
  const cli = await rig.cli('flow', 'run', 'here', 'go', 'on', '--ws', 'mine')
  assert.equal(cli.code, 0, cli.err)
  assert.match(cli.out, new RegExp(`in ${mine.id}$`, "m"))
  const id = cli.out.split(/\s+/)[0]
  assert.equal((await rig.rpc('flowGet', { id })).task, 'go on')
  await until(async () => (await rig.rpc('flowGet', { id })).status === 'done', 'its run done', 15000)
  await rig.rpc('wsArchive', { id: mine.id })
  await assert.rejects(rig.rpc('flowStart', { workflow: 'here', ws: mine.id, task: 'x' }), /mine is archived: restore it first/)
})

test('workflow in your tab: its claude blocks go to the claude tab you picked, in its workspace; refused from an agent, another workspace, a busy one', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { workflows: true })
  await rig.rpc('flowSave', { id: 'one', text: AGENT('claude', 'fix {{task}}') })
  const mine = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'mine' })
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'other' })
  const tab = await rig.rpc('tabNew', { ws: mine.id, preset: 'claude' })
  const away = await rig.rpc('tabNew', { ws: other.id, preset: 'claude' })
  await until(async () => /fake claude/.test(await rig.rpc('screen', { target: tab.id })), 'its claude started')
  await assert.rejects(rig.rpc('flowStart', { workflow: 'one', tab: tab.id, task: 'x', by: 'agent' }), /an agent can't run a workflow in your tab/)
  await assert.rejects(rig.rpc('flowStart', { workflow: 'one', ws: mine.id, tab: away.id, task: 'x' }), /in another workspace/)
  await rig.rpc('flowSave', { id: 'plan', text: AGENT('claude', 'look at {{task}}').replace('agent: claude', 'agent: claude · perm: plan') })
  await assert.rejects(rig.rpc('flowStart', { workflow: 'plan', tab: tab.id, task: 'x' }), /work runs in .* mode and claude doesn't/, 'a block’s mode, not the tab’s')
  await assert.rejects(rig.rpc('flowStart', { workflow: 'one', tab: 'nope', task: 'x' }), /that tab is gone/)
  const run = await rig.rpc('flowStart', { workflow: 'one', tab: tab.id, task: 'the cart' })
  assert.deepEqual([run.ws, run.tabs['run:claude']], [mine.id, tab.id], 'its workspace: the tab’s')
  await assert.rejects(rig.rpc('flowStart', { workflow: 'one', tab: tab.id, task: 'y' }), /mine has a run going: Agent/, 'a live run’s workspace')
  const r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await rig.rpc('flowGet', { id: run.id })), 'the end', 20000)
  assert.equal(r.status, 'done', r.log.join('\n'))
  assert.equal(r.tabs.work, tab.id, 'the block ran in your tab')
  assert.ok(r.log.some((l: string) => /its claude blocks in your tab claude/.test(l)), r.log.join('\n'))
  assert.match(await rig.rpc('screen', { target: tab.id }), /fix the cart/)
  assert.equal((await rig.rpc('state')).tabs.filter((x: any) => x.workspace === mine.id && x.kind === 'agent').length, 1, 'no tab made')
})

// 11a: a for-each block: its body once per item, in order, the item as {{<as>}}; max, a failure, a restart, an agent
test('run blocks on an SSH host: a connection that went is made first, one that can\'t be is a pause to try again; Stop ends its process group there', async t => {
  const rig = await fresh(t, { env: { FAKE_SSH_SESSION: '1' } })
  await rig.rpc('settingsSet', { workflows: true })
  const p = await rig.rpc('projectAdd', { path: `devbox:${rig.repo}` })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'there' })
  const FLOW_HOST = `# Host\n\n## start\ninput: task\nnext: x\n\n## x\nrun: trap 'echo term > got-term; exit 0' TERM; echo started > started; echo up; while :; do sleep 0.2; done\nok: end\n\n## end\nend: success\n`
  await rig.rpc('flowSave', { id: 'host', text: FLOW_HOST })
  // the host's connection gone (its master ended), and it can't be made again (fakes/ssh's ssh-down): a pause, its why
  const ctl = join(rig.data, 'ssh', createHash('sha1').update('devbox').digest('hex').slice(0, 16))
  await until(() => existsSync(ctl), 'connected')
  writeFileSync(join(rig.home, 'ssh-down'), '')
  process.kill(Number(readFileSync(ctl, 'utf8')))
  await until(() => !existsSync(ctl), 'disconnected')
  await sleep(300) // the daemon hears its master's exit
  const down = await rig.rpc('flowStart', { workflow: 'host', ws: ws.id, task: 't' })
  const stuck = await until(async () => (x => x.status === 'waiting' && x)(await rig.rpc('flowGet', { id: down.id })), 'a pause', 30000)
  assert.equal(stuck.wait.kind, 'stuck')
  assert.match(stuck.wait.question, /devbox isn't reachable \(ssh devbox: .*Connection refused\): Try again once it is/)
  assert.deepEqual(stuck.wait.options, ['Try again', 'Stop the run'])
  assert.match(stuck.log.join('\n'), /connecting to devbox/)
  assert.ok(!existsSync(join(ws.path, 'started')), 'nothing ran')
  await rig.rpc('flowStop', { id: down.id })
  // back (made again by itself once its failure's 10 s are up): Stop ends the command's group there, not only the ssh here
  rmSync(join(rig.home, 'ssh-down'))
  await until(() => existsSync(ctl), 'connected again', 30000)
  const run = await rig.rpc('flowStart', { workflow: 'host', ws: ws.id, task: 't' })
  await until(() => existsSync(join(ws.path, 'started')), 'it runs there', 20000)
  await sleep(300) // its first line read (its group)
  await rig.rpc('flowStop', { id: run.id })
  await until(() => existsSync(join(ws.path, 'got-term')), 'its group there got TERM', 15000)
  const r = await until(async () => (x => FLOW_ENDED.includes(x.status) && x)(await rig.rpc('flowGet', { id: run.id })), 'stopped')
  assert.ok(!JSON.stringify(r).includes('__LAKI_PGID__'), 'the marker line is no output')
})
