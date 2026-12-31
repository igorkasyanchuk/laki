// Resources: memory by tab; idle agents put to sleep (settings.sleepAfter) and resumed by a message or a look.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { connect, fresh, openrouter, reply, running, sleep, until, viewed, shared } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

test('resources lists each tab and its processes; an idle agent sleeps, and a message or a look resumes its chat', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', local: true })
  const tab = await until(async () => {
    const x = await rig.tab(ws.id)
    return x?.resumeId && x.status === 'idle' && x
  }, 'first turn')
  const r = await rig.rpc('resources')
  const mine = r.tabs.find((x: any) => x.tab === tab.id)
  const agent = mine?.procs.find((x: any) => /fakes\/claude/.test(x.cmd))
  assert.ok(agent && mine.rss >= agent.rss && agent.rss > 0, JSON.stringify(mine))
  assert.ok(r.daemon.rss > 0 && r.daemon.heap > 0)

  const later = () => Date.now() + 3 * 3600e3
  assert.deepEqual(await rig.rpc('sleepTick', { now: later() }), []) // unset: 8 hours
  await rig.rpc('settingsSet', { sleepAfter: 0 })
  assert.deepEqual(await rig.rpc('sleepTick', { now: Date.now() + 9 * 3600e3 }), []) // Never
  await rig.rpc('settingsSet', { sleepAfter: 60 })
  assert.deepEqual(await rig.rpc('sleepTick', { now: Date.now() }), []) // not quiet for an hour yet
  await rig.rpc('wsSet', { id: ws.id, autoFix: true })
  assert.deepEqual(await rig.rpc('sleepTick', { now: later() }), []) // PR feedback goes to it: it stays
  await rig.rpc('wsSet', { id: ws.id, autoFix: false })
  const sh = await rig.rpc('tabNew', { ws: ws.id })
  await assert.rejects(rig.rpc('tabSleep', { tab: sh.id }), /can't resume a chat/) // a shell has none
  assert.deepEqual(await rig.rpc('sleepTick', { now: later() }), [tab.id])
  await until(() => !running(agent.pid), 'its claude ended')
  const v = await rig.tab(ws.id)
  assert.equal(v.asleep, true)
  assert.equal(v.status, 'idle')
  assert.match(await rig.screen(tab.id), /answer: hi[\s\S]*asleep/) // its screen stays
  assert.ok(!(await rig.rpc('resources')).tabs.some((x: any) => x.tab === tab.id))

  // a message: it resumes the chat, and gets the message once it's up
  assert.equal((await rig.rpc('send', { target: tab.id, text: 'again' })).queued, 1)
  await until(async () => (await rig.screen(tab.id)).includes('answer: again'), 'resumed, then answered', 15000)
  const starts = () => rig.fakeLog().filter(l => l.bin === 'claude' && l.tab === tab.id)
  assert.deepEqual(starts().at(-1).args.slice(-4, -2), ['--resume', tab.resumeId]) // then the note about Laki
  assert.equal((await rig.tab(ws.id)).asleep, undefined)

  // a look (attach) wakes it too
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle again')
  assert.deepEqual(await rig.rpc('sleepTick', { now: later() }), [tab.id])
  const n = starts().length
  const c = await rig.connect()
  await c.call('attach', { tab: tab.id, cols: 80, rows: 24 })
  await until(() => starts().length === n + 1, 'resumed on a look')
  assert.equal((await rig.tab(ws.id)).asleep, undefined)
  assert.deepEqual(await rig.rpc('sleepTick', { now: later() }), []) // looked at: it stays

  // Sleep now, while on screen: a key wakes it, and the pane hears its session was replaced (exit -1: attach again)
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle after the look', 15000)
  assert.equal(await c.call('tabSleep', { tab: tab.id }), true)
  await until(() => c.data(tab.id).includes('asleep'), 'the pane says so')
  c.notify('input', { tab: tab.id, data: '\x1b[I' }) // the pane's focus report (a mode claude left on): not a key
  await sleep(300)
  assert.equal((await rig.tab(ws.id)).asleep, true)
  c.notify('input', { tab: tab.id, data: 'x' })
  await until(() => c.events.some(e => e.ev === 'exit' && e.tab === tab.id && e.code === -1), 'told to attach again')
  await until(() => starts().length === n + 2, 'resumed on a key')
  c.close()
})

test("#7 suspend and resume: a worktree's Suspend runs once its agents all sleep, Resume as one wakes, one at a time", async t => {
  const rig = await world(t)
  const log = join(rig.home, 'scripts.log')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { suspend: `sleep 0.5; echo "suspend $COMPOSE_PROJECT_NAME" >> ${log}`, resume: `echo resume >> ${log}` } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'first turn', 30000)
  const lines = () => { try { return readFileSync(log, 'utf8').trim().split('\n') } catch { return [] } }
  await rig.rpc('tabSleep', { tab: tab.id })
  // woken at once: Resume waits for the Suspend still running
  await rig.rpc('send', { target: tab.id, text: 'again' })
  await until(() => lines().length === 2, 'suspend, then resume', 15000)
  assert.match(lines()[0], /^suspend \S+/) // with the workspace's env
  assert.equal(lines()[1], 'resume')
  await until(async () => (await rig.screen(tab.id)).includes('answer: again'), 'it answered', 15000)
  await sleep(300)
  assert.equal(lines().length, 2) // nothing more while it's up
})

test("#7 a woken agent waits for its workspace's Resume (Docker, Postgres up first); a Resume that fails still wakes it", async t => {
  const rig = await fresh(t, { env: { LAKI_QUIET_MS: '1000' } }) // a woken agent is up after 1 s of quiet, not 4
  const marker = join(rig.home, 'resumed')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { suspend: 'true', resume: `sleep 0.6; touch ${marker}` } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'first turn', 30000)
  const starts = () => rig.fakeLog().filter(l => l.bin === 'claude' && l.tab === tab.id).length
  // past its turn end's queue check (800 ms): what's sent while Resume runs goes as the woken agent's screen settles, not
  // by that check's luck (1 in 30 under load stayed queued)
  await sleep(1000)
  await rig.rpc('tabSleep', { tab: tab.id })
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).suspended, 'suspended')
  const n = starts()
  await rig.rpc('send', { target: tab.id, text: 'again' })
  await until(async () => (await rig.screen(tab.id)).includes('Resume script runs first'), 'said at once, while Resume runs', 3000)
  // each look: no start before the marker
  await until(() => {
    if (starts() > n && !existsSync(marker)) throw new Error('the agent started before its Resume ended')
    return starts() > n
  }, 'started after Resume', 15000)
  await until(async () => (await rig.screen(tab.id)).includes('answer: again'), 'it answered', 15000)
  // a Resume that fails: logged, the agent wakes all the same
  rmSync(marker)
  await rig.rpc('projectSet', { id: p.id, config: { suspend: 'true', resume: 'exit 3' } })
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle', 15000)
  await rig.rpc('tabSleep', { tab: tab.id })
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).suspended, 'suspended again')
  const m = starts()
  await rig.rpc('send', { target: tab.id, text: 'once more' })
  await until(() => starts() > m, 'woken after a failed Resume', 15000)
  await until(async () => (await rig.screen(tab.id)).includes('its Resume script failed (exit 3): the agent starts anyway'), 'said in its tab', 5000)
  // a new agent tab in a suspended workspace: its Resume first too, the agent after it
  await until(async () => (await rig.screen(tab.id)).includes('answer: once more'), 'it answered again', 15000)
  await rig.rpc('projectSet', { id: p.id, config: { suspend: 'true', resume: `sleep 0.6; touch ${marker}` } })
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle again', 15000)
  await rig.rpc('tabSleep', { tab: tab.id })
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).suspended, 'suspended a third time')
  const before = rig.fakeLog().filter(l => l.bin === 'claude').length
  const added = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  assert.ok(existsSync(marker), 'Resume ran before the tab was made')
  await until(() => rig.fakeLog().filter(l => l.bin === 'claude').length > before, 'its agent started', 15000)
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).suspended, undefined)
  assert.ok(added.id)
})

test("resources lists what the daemon runs besides tabs, named, and Stop ends a tunnel", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', local: true })
  symlinkSync(join(import.meta.dirname, 'cloudflared'), join(rig.home, 'bin/cloudflared'))
  await rig.rpc('tunnelStart', { ws: ws.id, port: 5173 })
  const row = (r: any) => r.others?.find((o: any) => o.stop === `tunnel:${ws.id}:5173`)
  const tn = row(await rig.rpc('resources'))
  assert.ok(tn && /^Expose to the world · .* :5173$/.test(tn.name) && tn.procs.some((x: any) => /cloudflared/.test(x.cmd)), JSON.stringify(tn))
  assert.ok(!(await rig.rpc('resources')).app.some((x: any) => x.pid === tn.procs[0].pid)) // not Laki itself's too
  await assert.rejects(rig.rpc('resourceStop', { key: 'nope' }), /nothing to stop called nope/)
  await rig.rpc('resourceStop', { key: tn.stop })
  assert.deepEqual((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).tunnels ?? [], [])
  await until(async () => !row(await rig.rpc('resources')), 'its cloudflared gone')
})

// ticks' idle: a window open on a locked Mac with no agent at work is idle (the slow loops every 5th tick); a turn
// running is full speed again. scanPorts (slow, every 100 ms here) counted by its ps, through a ps of the test's own
test('a locked Mac with the window open and no agent at work: the slow loops slow down; a running turn: full speed', async t => {
  const rig = await fresh(t, { env: { LAKI_IDLE: '1', LAKI_PORT_SCAN_MS: '100' } })
  writeFileSync(join(rig.home, 'bin/lsof'), '#!/bin/sh\necho x >> "$HOME/port-scans"\nexit 1\n')
  chmodSync(join(rig.home, 'bin/lsof'), 0o755)
  const app = await connect(rig) // a window, shown
  t.after(() => app.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', local: true })
  const tab = await until(async () => {
    const x = await rig.tab(ws.id)
    return x?.resumeId && x.status === 'idle' && x
  }, 'first turn')
  const scans = () => (existsSync(join(rig.home, 'port-scans')) ? readFileSync(join(rig.home, 'port-scans'), 'utf8').length / 2 : 0)
  const over = async (ms: number) => {
    const was = scans()
    await sleep(ms)
    return scans() - was
  }
  const awake = await over(1500) // ~15
  assert.ok(awake >= 8, `full speed with the window open: ${awake}`)
  await rig.rpc('presence', { idle: 0, locked: true })
  await sleep(150)
  const locked = await over(1500) // ~3
  assert.ok(locked <= Math.ceil(awake / 5) + 1, `every 5th tick while locked: ${locked} of ${awake}`)
  await rig.rpc('hook', { tab: tab.id, state: 'running' })
  await sleep(150)
  const busy = await over(1500)
  assert.ok(busy >= 8, `full speed while a turn runs: ${busy}`)
  await rig.rpc('hook', { tab: tab.id, state: 'idle' })
  await rig.rpc('presence', { idle: 0, locked: false })
  await sleep(150)
  assert.ok((await over(1500)) >= 8, 'full speed once unlocked')
})

test("R368: keepAwake while Laki's own work runs: a bot's turn, its background command, a workflow's block; not a question left open; off: never", async t => {
  const or = await openrouter(t, [])
  const rig = await fresh(t, { env: { LAKI_AI_API: or.url } })
  const log = () => readFileSync(join(rig.home, 'fake.log'), 'utf8').split('\n').filter(l => l.startsWith('caffeinate'))
  const held = () => log().filter(l => l !== 'caffeinate stopped').length - log().filter(l => l === 'caffeinate stopped').length
  writeFileSync(join(rig.home, 'fake.log'), '')
  await rig.rpc('aiKey', { key: 'sk-or-v1-fake' })
  await rig.rpc('settingsSet', { bots: true, workflows: true })
  writeFileSync(join(rig.home, 'bin', 'bwrap'), '#!/bin/sh\n[ "$1" = --args ] && shift 2\nexec "$@"\n', { mode: 0o755 })
  const b = await rig.rpc('botAdd', { name: 'Runner' })
  await rig.rpc('botSet', { id: b.id, level: 'full', confirm: 'FULL' })
  const says = (content: string, delay = 700) => ({ delay, ...reply({ content }) })
  // off: a turn holds nothing
  or.answers.push(says('Done.'))
  await rig.rpc('botAsk', { id: b.id, text: 'go' })
  assert.deepEqual(log(), [])
  await rig.rpc('settingsSet', { keepAwake: true })
  or.answers.push(says('Done.'))
  const turn = rig.rpc('botAsk', { id: b.id, text: 'go' })
  await until(() => held() === 1, "a bot's turn holds it")
  await turn
  await until(() => held() === 0, 'let go as it ends')
  // a background command of its, past its turn
  or.answers.push(reply({ content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'laki_bot_run', arguments: JSON.stringify({ cmd: 'until [ -f stop ]; do sleep 0.1; done', background: true }) } }] }), reply({ content: 'Started.' }))
  await rig.rpc('botAsk', { id: b.id, text: 'start it' })
  await sleep(300) // the turn is over: only the command holds it
  assert.equal(held(), 1)
  const at = (await rig.rpc('state')).bots.find((x: { id: string }) => x.id === b.id).procs[0]
  or.answers.push(reply({ content: 'It ended.' }))
  process.kill(-at.pid, 'SIGTERM')
  await until(() => held() === 0, 'let go as the command ends')
  // a workflow's command block computes; its question to you doesn't
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('flowSave', { id: 'night', text: '# Night\nTwo.\n\nruns in: main · session: new · when done: keep\n\n## start\ninput: task\nnext: one\n\n## one\nrun: until [ -f go ]; do sleep 0.1; done\nok: two\nfail: done\n\n## two\nask: Go on?\n- Yes → done\n- No → done\n\n## done\nend: success\n' })
  const r = await rig.rpc('flowStart', { workflow: 'night', project: p.id, task: 'x' })
  await until(() => held() === 1, "a workflow's command holds it")
  writeFileSync(join(rig.repo, 'go'), '')
  await until(async () => (await rig.rpc('state')).flows.find((x: { id: string }) => x.id === r.id)?.status === 'waiting', 'it asks')
  await until(() => held() === 0, 'a question holds nothing')
})

test('keepAwake: caffeinate while an agent works or waits for you, stopped once none does or the switch goes off', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', local: true })
  const tab = await until(async () => {
    const x = await rig.tab(ws.id)
    return x?.resumeId && x.status === 'idle' && x
  }, 'first turn')
  const log = () => readFileSync(join(rig.home, 'fake.log'), 'utf8').split('\n').filter(l => l.startsWith('caffeinate'))
  await rig.rpc('hook', { tab: tab.id, state: 'running' })
  await sleep(300)
  assert.deepEqual(log(), []) // off unless turned on
  await rig.rpc('settingsSet', { keepAwake: true })
  await until(() => log().length === 1, 'started')
  assert.match(log()[0], /^caffeinate -i -w \d+$/)
  await rig.rpc('hook', { tab: tab.id, state: 'waiting' })
  await sleep(300)
  assert.equal(log().length, 1) // waiting for you keeps it
  await rig.rpc('hook', { tab: tab.id, state: 'idle' })
  await until(() => log().at(-1) === 'caffeinate stopped', 'stopped as the turn ends')
  await rig.rpc('hook', { tab: tab.id, state: 'running' })
  await until(() => log().length === 3, 'again')
  // Keep the screen on: the same hold with the display's (-d), taken again as the switch changes; none without the hold
  await rig.rpc('settingsSet', { keepScreenOn: true })
  await until(() => log().some(l => /^caffeinate -di -w \d+$/.test(l)) && log().filter(l => l === 'caffeinate stopped').length === 2, 'the display held too, the first one let go')
  await rig.rpc('settingsSet', { keepScreenOn: false })
  await until(() => log().filter(l => l === 'caffeinate stopped').length === 3 && log().filter(l => l.startsWith('caffeinate -i ')).length === 3, 'the Mac alone again')
  await rig.rpc('settingsSet', { keepScreenOn: true })
  await until(() => log().filter(l => l.startsWith('caffeinate -di ')).length === 2, 'and both')
  await rig.rpc('settingsSet', { keepAwake: false })
  await until(() => log().filter(l => l === 'caffeinate stopped').length === 5, 'stopped as the switch goes off')
  const n = log().length
  await rig.rpc('settingsSet', { fontSize: 14 })
  await sleep(300)
  assert.equal(log().length, n) // the screen's switch alone holds nothing
})

test('whenDone: once what was going is done, a countdown, then the Mac sleeps and the setting goes off', async t => {
  const rig = await fresh(t, { env: { LAKI_WHEN_DONE_MS: '600' } })
  const app = await rig.connect()
  t.after(() => app.ws.close())
  const going = async () => {
    const n = app.events.length
    await rig.rpc('hook', { tab: tab.id, state: 'running' })
    await viewed(app, n, tab.id, 'running') // whenDone saw it going (changed()'s 30 ms)
  }
  const pm = join(rig.home, 'pmset.log')
  writeFileSync(join(rig.home, 'bin', 'pmset'), `#!/bin/sh\necho "$*" >> ${pm}\n`)
  chmodSync(join(rig.home, 'bin', 'pmset'), 0o755)
  const ran = () => readFileSync(pm, 'utf8').trim()
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', local: true })
  const tab = await until(async () => {
    const x = await rig.tab(ws.id)
    return x?.resumeId && x.status === 'idle' && x
  }, 'first turn')
  await rig.rpc('settingsSet', { whenDone: 'sleep' })
  await sleep(800) // past whenDone's 0.6 s
  assert.throws(ran) // set with nothing going: it waits for the next thing that goes
  await going()
  await rig.rpc('hook', { tab: tab.id, state: 'idle' })
  const v = await until(async () => (await rig.rpc('state')).whenDone, 'the countdown')
  assert.equal(v.act, 'sleep')
  await rig.rpc('hook', { tab: tab.id, state: 'running' }) // something goes again: no countdown
  await until(async () => !(await rig.rpc('state')).whenDone, 'cancelled by work') // seen going: armed
  await rig.rpc('hook', { tab: tab.id, state: 'idle' })
  await until(async () => (await rig.rpc('state')).whenDone, 'the countdown again')
  await until(() => { try { return ran() === 'sleepnow' } catch { return false } }, 'pmset sleepnow')
  assert.equal((await rig.rpc('state')).settings.whenDone, 'off') // once, not every evening
  assert.equal((await rig.rpc('state')).whenDone, undefined)

  await rig.rpc('settingsSet', { whenDone: 'sleep' })
  await going()
  await rig.rpc('hook', { tab: tab.id, state: 'idle' })
  await until(async () => (await rig.rpc('state')).whenDone, 'armed again')
  await rig.rpc('settingsSet', { whenDone: 'off' }) // Cancel
  await sleep(800) // past whenDone's 0.6 s
  assert.equal(ran(), 'sleepnow')
})

test('F7: a slot from a port, its variables; F95 wsPort: none in Terminals and Browsers, nor an archived one', async () => {
  const { isolationEnv, slotOf, wsPort } = await import('../src/shared/isolation.ts')
  assert.equal(slotOf(3100), 0)
  assert.equal(slotOf(3130), 3)
  assert.equal(slotOf(0), undefined, 'archived')
  assert.equal(slotOf(3105), undefined)
  assert.deepEqual(isolationEnv(0, 'shop'), {})
  const e = isolationEnv(3120, 'My Shop!')
  assert.deepEqual([e.LAKI_SLOT, e.PORT_1, e.PORT_9, e.LAKI_DB_SUFFIX, e.COMPOSE_PROJECT_NAME, e.PORT_10], ['2', '3121', '3129', '_ws2', 'my-shop-ws2', undefined])
  assert.equal(wsPort({ port: 3110 }), 3110)
  assert.equal(wsPort({ port: 3110 }, { kind: 'shells' }), undefined)
  assert.equal(wsPort({ port: 3110 }, { kind: 'browsers' }), undefined)
  assert.equal(wsPort({ port: 0 }, {}), undefined)
})

test("Disk: a workspace's worktree and its node_modules measured; a folder gone mid-scan left out; old kept turns tidied for idle workspaces only; an agent's calls refused", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const made = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name })
    const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), `${name} up`)
    return { ws, tab }
  }
  const a = await made('alpha')
  const b = await made('beta')
  mkdirSync(join(a.ws.path, 'node_modules/left-pad'), { recursive: true })
  writeFileSync(join(a.ws.path, 'node_modules/left-pad/index.js'), Buffer.alloc(300 << 10, 1))
  // a turn kept in each (files changed between the hooks)
  const turn = async (x: { ws: any; tab: any }, f: string) => {
    await rig.rpc('hook', { tab: x.tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: `add ${f}` } })
    await sleep(300) // its snapshot first, as claude's first tool call comes after the hook
    writeFileSync(join(x.ws.path, f), `${f}\n`)
    await rig.rpc('hook', { tab: x.tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
    await until(async () => (await rig.rpc('turnList', { ws: x.ws.id })).length === 1, `${f} kept`)
  }
  await turn(a, 'a.txt')
  await turn(b, 'b.txt')
  let d = await rig.rpc('diskUsage')
  const wsOf = (d: any, id: string) => d.projects.flatMap((x: any) => x.workspaces).find((w: any) => w.id === id)
  const alpha = wsOf(d, a.ws.id)
  const nm = alpha.parts.find((x: any) => x.what === 'deps' && x.name === 'node_modules')
  assert.ok(nm && nm.bytes >= 300 << 10, JSON.stringify(alpha))
  assert.ok(alpha.parts.find((x: any) => x.what === 'worktree').bytes >= nm.bytes)
  assert.ok(d.free > 0)
  assert.equal((await rig.rpc('diskUsage')).at, d.at, 'kept 10 minutes')
  // a folder gone between the look and its du: left out, the rest measured
  writeFileSync(join(rig.home, 'bin', 'du'), '#!/bin/sh\nfor a; do last=$a; done\ncase "$last" in *node_modules) rm -rf "$last" ;; esac\nexec /usr/bin/du "$@"\n', { mode: 0o755 })
  d = await rig.rpc('diskUsage', { again: true })
  assert.equal(wsOf(d, a.ws.id).parts.some((x: any) => x.what === 'deps'), false)
  assert.ok(wsOf(d, a.ws.id).parts.some((x: any) => x.what === 'worktree'))
  // an agent can't read or tidy it
  await assert.rejects(rig.rpc('diskUsage', { from: { tab: a.tab.id } }), /an agent can't read what takes room/)
  await assert.rejects(rig.rpc('diskTidy', { what: 'turns', days: 0, from: { tab: a.tab.id } }), /an agent can't delete kept turns/)
  // beta's agent is at work: its turns stay; alpha's go (what goes said first)
  await rig.rpc('hook', { tab: b.tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'more' } })
  await until(async () => (await rig.tab(b.ws.id))?.status === 'running', 'beta at work')
  assert.deepEqual((await rig.rpc('diskTidy', { what: 'turns', days: 0, dry: true })).goes, ['alpha: 1 kept turn'])
  assert.equal((await rig.rpc('turnList', { ws: a.ws.id })).length, 1, 'dry: nothing gone')
  await rig.rpc('diskTidy', { what: 'turns', days: 0 })
  assert.equal((await rig.rpc('turnList', { ws: a.ws.id })).length, 0)
  assert.equal((await rig.rpc('turnList', { ws: b.ws.id })).length, 1)
  assert.equal(execFileSync('git', ['-C', rig.repo, 'for-each-ref', `refs/laki/turns/${a.ws.id}/`], { encoding: 'utf8' }), '', 'its refs too')
  await assert.rejects(rig.rpc('diskTidy', { what: 'everything' }), /tidy what\?/)
  // Archives over 30 days: only the ones it listed get the notice; one archived later, under 30 days then, is left as it is
  await rig.rpc('hook', { tab: b.tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  await rig.rpc('wsArchive', { id: a.ws.id })
  await sleep(50) // a's archive under way first: the two overlap
  await rig.rpc('wsArchive', { id: b.ws.id })
  const at = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id)
  const [t1, t2] = [(await at(a.ws.id)).archivedAt, (await at(b.ws.id)).archivedAt]
  assert.ok(t2 > t1, 'archived one after the other')
  const now = t1 + 30 * 86400e3 + (t2 - t1) / 2
  assert.deepEqual((await rig.rpc('diskTidy', { what: 'archives', days: 30, dry: true, now })).goes, ['alpha'])
  await rig.rpc('diskTidy', { what: 'archives', days: 30, now })
  assert.ok((await at(a.ws.id))?.soon, "alpha: its day's notice (its files go to the trash)")
  assert.equal((await at(b.ws.id))?.soon, undefined, 'beta: not listed, not noticed')
})

test('U354: sleep after 5 and 10 minutes, on time with nobody at the Mac too', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', local: true })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'first turn')
  const at = (min: number) => rig.rpc('sleepTick', { now: Date.now() + min * 60e3 })
  for (const n of [5, 10]) {
    await rig.rpc('settingsSet', { sleepAfter: n })
    assert.deepEqual(await at(n - 1), [], `${n}: not yet`)
    assert.deepEqual(await at(n + 0.1), [tab.id], `${n}: asleep`)
    await rig.rpc('send', { target: tab.id, text: `after ${n}` })
    await until(async () => (await rig.screen(tab.id)).includes(`answer: after ${n}`) && (await rig.tab(ws.id)).status === 'idle', 'awake again', 15000)
  }
  // every beat of it: ticks.ts' slow would make 5 minutes 10
  assert.match(readFileSync(new URL('../src/daemon/main.ts', import.meta.url), 'utf8'), /ticks\.register\('sleepTick', 60000, \(\) => resourcesMod\.sleepTick\(\)\)/)
})

// F277: agents asleep for memory: <data>/test-load says how short it is (1 normal, 2 warn, 4 critical)
async function idleOnes(t: TestContext, n: number, env: Record<string, string> = {}) {
  const rig = await fresh(t, { env: { LAKI_PRESS_MS: '50', ...env } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ids: string[] = []
  const tab = async (id: string) => (await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === id)
  for (let i = 0; i < n; i++) {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: `hi ${i}`, name: `w${i}` })
    const one = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), `${i} idle`)
    ids.push(one.id)
  }
  const load = async (mem: number) => (writeFileSync(join(rig.data, 'test-load'), JSON.stringify({ mem, perCore: 0 })), await rig.rpc('load'))
  const tick = (min: number): Promise<string[]> => rig.rpc('sleepTick', { now: Date.now() + min * 60e3 })
  return { rig, ids, tab, load, tick }
}

test('F277: memory short: idle 10 minutes sleeps, unless Never; critical: the longest unused first till it drops', async t => {
  const { rig, ids: [a, b, c], load, tick } = await idleOnes(t, 3)
  await load(1)
  assert.deepEqual(await tick(11), [], 'enough memory: the 8 hours')
  await load(2)
  assert.deepEqual(await tick(9), [])
  await rig.rpc('settingsSet', { sleepAfter: 0 })
  assert.deepEqual(await tick(11), [], 'Never')
  await load(4)
  assert.deepEqual(await tick(11), [], 'Never, at a critical level too')
  await rig.rpc('settingsSet', { sleepAfter: 480 })
  assert.deepEqual(await tick(0.5), [], 'idle under a minute')
  // the level drops once two are gone: the third stays. The look after each is 50 ms on
  const ticking = tick(2)
  await until(async () => (await rig.rpc('state')).tabs.filter((x: { asleep?: boolean }) => x.asleep).length >= 1, 'one gone')
  await load(1)
  const slept = await ticking
  assert.ok(slept.length >= 1 && slept.length <= 2, String(slept))
  assert.deepEqual(slept, [a, b].slice(0, slept.length), 'the oldest first')
  // a warning: the rest after 10 minutes; a message wakes one
  await load(2)
  assert.ok((await tick(11)).includes(c))
  await rig.rpc('send', { target: a, text: 'again' })
  await until(async () => (await rig.screen(a)).includes('answer: again'), 'awake with its chat', 15000)
})

test('F277: Low memory mode: 10 minutes, no more up than the cap, a merged one at once; Sleep all idle; never a background command, a queue, a draft or words half typed', async t => {
  const { rig, ids: [a, b, c, d], tab, tick } = await idleOnes(t, 4, { LAKI_LIVE_MAX: '3', LAKI_METER_MS: '300' })
  await rig.rpc('settingsSet', { lowMemory: true, sleepAfter: 0 })
  assert.deepEqual(await tick(2), [a], 'one past the cap: the longest unused')
  assert.deepEqual(await tick(2), [], 'at the cap')
  // what stays: words in its box, a draft in the Reader's, a command of its chat's in the background
  await rig.rpc('input', { tab: b, data: 'half a li' })
  await rig.rpc('tabDraft', { tab: c, text: 'not yet' })
  await rig.rpc('hook', { tab: d, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('hook', { tab: d, state: 'done', payload: { last_assistant_message: 'ok' } })
  const chats = join(rig.home, '.claude/projects/-tmp-repo')
  mkdirSync(chats, { recursive: true })
  const said = [
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'toolu_b', name: 'Bash', input: { command: 'npm run watch', description: 'watcher', run_in_background: true } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'toolu_b', content: 'Command running in background with ID: bx1.' }] }, toolUseResult: { backgroundTaskId: 'bx1' } },
  ]
  writeFileSync(join(chats, 'chat-bg.jsonl'), said.map(x => JSON.stringify(x) + '\n').join(''))
  await rig.rpc('hook', { tab: d, state: 'start', payload: { session_id: 'chat-bg' } })
  await until(async () => (x => x.status === 'idle' && x.background?.now.length)(await tab(d)), 'its turn over, its background command seen')
  assert.deepEqual(await tick(11), [], 'none of the three')
  assert.deepEqual(await tick(26), [], 'the background command past its 20 minutes too')
  const all = await rig.rpc('sleepIdle')
  assert.deepEqual(all, { slept: [], kept: 3 })
  await assert.rejects(rig.rpc('sleepIdle', { from: { ws: (await tab(a)).workspace, tab: b } }), /it's the user's/)
  // its words sent, its draft gone: they may
  await rig.rpc('input', { tab: b, data: '\x15' })
  await rig.rpc('tabDraft', { tab: c, text: '' })
  await until(async () => (await rig.rpc('sleepIdle')).slept.length || (await tab(b)).asleep, 'b asleep')
  assert.deepEqual([(await tab(b)).asleep, (await tab(c)).asleep, (await tab(d)).asleep], [true, true, undefined])
})

test('R368: a workflow run counts as work while it computes, not while it’s queued, waits for a slot, a time or you', async () => {
  const { lakiBusy } = await import('../src/daemon/atWork.ts')
  const run = (status: string, kind?: string) => lakiBusy([{ status, ...(kind && { wait: { kind } }) }] as unknown as Parameters<typeof lakiBusy>[0])
  assert.deepEqual([run('running'), run('queued'), run('paused'), run('waiting', 'slot'), run('waiting', 'timer'), run('waiting', 'ask'), run('done')], [true, false, false, false, false, false, false])
})
