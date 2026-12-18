// agy (the gemini agent) in the daemon: its OSC 7501, its exit line's chat; and grok, agy, opencode and pi through a
// scheduled task, a workflow agent block and sleep. The other agents' turns: agents.test.ts
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { agentRuns, agyResume } from '../src/daemon/core.ts'
import { fresh, sleep, until } from './helpers.ts'

test('grok, agy, opencode and pi: a scheduled task, a workflow agent block and sleep each work as for claude', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { workflows: true, scheduleAtOnce: 0, sleepAfter: 60 })
  for (const [a, bin] of [['grok', 'grok'], ['gemini', 'agy'], ['opencode', 'opencode'], ['pi', 'pi']]) {
    // a scheduled task: a new workspace with this agent and the prompt
    const s = await rig.rpc('scheduleSet', { project: p.id, preset: a, ws: 'new', prompt: `nightly ${a}`, when: 'every day at 2am' })
    const r = await rig.rpc('scheduleRun', { id: s.id })
    const tab = await until(async () => (x => x?.preset === a && x)(await rig.tab(r.ws)), `${a}'s scheduled tab`)
    await until(async () => (await rig.screen(tab.id)).includes(`answer: nightly ${a}`), `${a} got the scheduled prompt`)
    // asleep once idle and unlooked at; a message resumes its chat (agy, its workspace's only one, by -c until it says its id)
    await until(async () => (await rig.tab(r.ws)).status === 'idle', `${a} idle`, 15000)
    const id = (await rig.tab(r.ws)).resumeId
    assert.ok((await rig.rpc('sleepTick', { now: Date.now() + 2 * 3600e3 })).includes(tab.id), `${a} asleep`) // the last agent's workflow tab too
    const starts = () => rig.fakeLog().filter(l => l.bin === bin && l.tab === tab.id)
    const n = starts().length
    await rig.rpc('send', { target: tab.id, text: 'again' })
    await until(() => starts().length === n + 1, `${a} resumed`)
    assert.deepEqual(a === 'pi' ? starts().at(-1).args.slice(2, 4) : starts().at(-1).args.slice(0, 2), a === 'grok' ? ['--resume', id] : a === 'opencode' || a === 'pi' ? ['--session', id] : id ? [`--conversation=${id}`] : ['-c'])
    // a workflow's agent block: its turn's end goes on to the next block
    await rig.rpc('flowSave', { id: `w-${a}`, text: `# W\nruns in: main\n\n## start\ninput: task\nnext: one\n\n## one\nagent: ${a}\n> do {{task}}\nnext: e\n\n## e\nend: success\n` })
    const run = await rig.rpc('flowStart', { workflow: `w-${a}`, project: p.id, task: 'x' })
    const done = await until(async () => (x => x.status === 'done' && x)(await rig.rpc('flowGet', { id: run.id })), `${a}'s workflow done`, 20000)
    assert.ok(done.log.some((l: string) => l.includes(`one: a new ${a} tab`)) && done.log.some((l: string) => /one → next: /.test(l)), done.log.join('\n'))
  }
})

test("agy's exit line: the last conversation id on screen is its chat; agy typed in a shell is the gemini agent", () => {
  assert.equal(agyResume('Bye\r\nResume with -c (or command below): agy --conversation=4f1c2b9e-77aa-4d0e-9c1d-2b6f0e5a1c33\r\n'), '4f1c2b9e-77aa-4d0e-9c1d-2b6f0e5a1c33')
  assert.equal(agyResume('agy --conversation=old-one-1\nagy --conversation=new-one-2\n'), 'new-one-2')
  assert.equal(agyResume('agy --conversation=x\nno id here'), undefined) // under 6 characters: not one
  assert.equal(agyResume('Goodbye'), undefined)
  assert.equal(agentRuns('/Users/me/.local/bin/agy -c'), 'gemini')
  assert.equal(agentRuns('gemini -i hi'), 'gemini')
  assert.equal(agentRuns('/Users/me/.local/share/cursor-agent/versions/2026.12.15-99da7c2/node /Users/me/.local/share/cursor-agent/versions/2026.12.15-99da7c2/index.js'), 'cursor') // its node, under its versions folder
  assert.equal(agentRuns('cursor-agent --trust'), 'cursor')
  assert.equal(agentRuns('node /tmp/my-cursor-agent-x.js'), undefined)
})

test('agy (the gemini agent): no hooks, its OSC 7501 says each turn and ask; the chat it printed as it exited resumes', async t => {
  const rig = await fresh(t, { env: { LAKI_SWEEP_MS: '300' } }) // the screen sweep every 0.3 s, not 2
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  assert.ok((await rig.rpc('state')).presets.some((x: any) => x.name === 'gemini'), 'agy on PATH: a default preset')
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'gemini', prompt: 'hello agy' })
  const run = await until(() => rig.fakeLog().find(l => l.bin === 'agy'), 'agy up')
  assert.deepEqual([run.args.length, run.args[0]], [2, '-i']) // interactive: -p would answer and exit
  assert.match(run.args[1], /^Background rules from Laki[^]*\n```\n\nhello agy$/) // Laki's note in front of a new chat's first message
  const tab = await rig.tab(ws.id)
  await until(async () => (await rig.screen(tab.id)).includes('answer: hello agy'), 'its answer')
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle: state=done', 3000) // not 8 s of a quiet screen
  // blocked: waiting, and it stays so while the screen sweep (2 s) would read a quiet title as answered
  await rig.rpc('input', { tab: tab.id, data: 'ask to edit\r' })
  await until(async () => (await rig.tab(ws.id)).status === 'waiting', 'waiting: state=blocked')
  await sleep(1000) // three sweeps (every 0.3 s here): still waiting
  assert.equal((await rig.tab(ws.id)).status, 'waiting')
  await rig.rpc('input', { tab: tab.id, data: '1\r' })
  await until(async () => (await rig.screen(tab.id)).includes('answer: allowed ask to edit'), 'answered')
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle again')
  // state=error: a failed turn, said on the tab
  await rig.rpc('send', { target: tab.id, text: 'fail please' })
  await until(async () => /Antigravity said its turn failed/.test((await rig.tab(ws.id)).failed ?? ''), 'failed: state=error')
  // a send it takes no turn for (a /command: no report): running, then idle once its screen is quiet
  await rig.rpc('send', { target: tab.id, text: '/help' })
  assert.equal((await rig.tab(ws.id)).status, 'running')
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle: a quiet screen, its last report done', 10000)
  // it exits: the id on its last line is the tab's chat, and a restart opens it
  await rig.rpc('input', { tab: tab.id, data: 'exit\r' })
  await until(async () => /^agy-/.test((await rig.tab(ws.id)).resumeId ?? ''), 'its conversation id')
  const id = (await rig.tab(ws.id)).resumeId
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id).status === 'exited', 'exited')
  await rig.rpc('input', { tab: tab.id, data: '\r' }) // Enter on an ended agent starts it again
  await until(() => rig.fakeLog().filter(l => l.bin === 'agy').length === 2, 'agy again')
  assert.deepEqual(rig.fakeLog().filter(l => l.bin === 'agy')[1].args, [`--conversation=${id}`])
  // resumed, its start's "Sign in required" (blocked:kind=auth) left standing at its prompt: no ask, no menu
  await until(async () => (await rig.screen(tab.id)).includes(`fake agy --conversation=${id}`), 'resumed')
  await sleep(3000) // past the report's 2 s settle and several sweeps
  assert.notEqual((await rig.tab(ws.id)).status, 'waiting')
  // its login menu under that report: an ask
  await rig.rpc('input', { tab: tab.id, data: 'signin\r' })
  await until(async () => (await rig.tab(ws.id)).status === 'waiting', 'waiting: the login menu')
})
