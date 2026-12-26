// Agents' turns in the daemon: claude's hooks, background subagents and agent teams, codex's notify, the async tool
// hooks, a turn's usual length, the fakes, No and say why. A project's memory, grok, opencode, pi and F6:
// agents-more.test.ts; agy and the hookless agents' tasks: agents-agy.test.ts
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { connect, fresh, sleep, until } from './helpers.ts'

test('hooks drive status; queue delivered on Stop; done until viewed', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'first task' })
  const tab = await rig.tab(ws.id)
  const watcher = await connect(rig)
  // the prompt runs a turn: running → idle (Stop), with its last answer, and ● since nobody looks
  await until(async () => (await rig.tab(ws.id)).last === 'answer: first task', 'Stop hook')
  let tv = await rig.tab(ws.id)
  assert.equal(tv.status, 'idle')
  assert.equal(tv.done, true)
  assert.match(tv.resumeId, /^sess-/)
  assert.ok(watcher.events.some(e => e.ev === 'turn' && e.kind === 'done' && e.tab === tab.id))
  // viewing it clears ●
  await watcher.call('view', { tab: tab.id, focused: true })
  await until(async () => !(await rig.tab(ws.id)).done, 'done cleared')
  // U139: a page over the tabs (Board, Settings): its workspace still the one here, a turn that ends is unseen till the page goes
  await watcher.call('view', { tab: tab.id, tabs: [], ws: ws.id, focused: true })
  await rig.rpc('send', { target: ws.id, text: 'under a page' })
  await until(async () => (await rig.tab(ws.id)).last === 'answer: under a page', 'answered')
  assert.equal((await rig.tab(ws.id)).done, true)
  await watcher.call('view', { tab: tab.id, tabs: [tab.id], ws: ws.id, focused: true })
  await until(async () => !(await rig.tab(ws.id)).done, 'seen as the page closes')
  await watcher.call('view', { tab: null, focused: true })
  // waiting (permission prompt)
  await rig.rpc('send', { target: ws.id, text: 'ask me' })
  await until(async () => (await rig.tab(ws.id)).status === 'waiting', 'waiting')
  assert.ok(watcher.events.some(e => e.ev === 'turn' && e.kind === 'waiting'))
  // queue: sent when the agent is busy waits for the next Stop
  writeFileSync(join(rig.home, 'x'), '')
  const q1 = await rig.rpc('send', { target: ws.id, text: 'second', whenIdle: true })
  assert.equal(q1.queued, 1)
  const q2 = await rig.cli('send', `${ws.id}/claude`, '--when-idle', 'third')
  assert.match(q2.out, /queued, 1 ahead: sent when its turn ends/)
  tv = await rig.tab(ws.id)
  assert.deepEqual(tv.queue, ['second', 'third'])
  // answer the prompt: a turn ends → "second" goes in, its Stop → "third"
  await rig.rpc('send', { target: ws.id, text: 'y' })
  await until(async () => (await rig.tab(ws.id)).last === 'answer: third', 'queue drained', 15000)
  tv = await rig.tab(ws.id)
  assert.equal(tv.queue, undefined)
  const s = await rig.screen(tab.id)
  assert.ok(s.indexOf('answer: second') < s.indexOf('answer: third'))
  // idle and empty queue: --when-idle sends right away
  const now = await rig.rpc('send', { target: ws.id, text: 'fourth', whenIdle: true })
  assert.equal(now.sent, true)
  await until(async () => (await rig.tab(ws.id)).last === 'answer: fourth', 'fourth answered')
  // enter: false types into the prompt and leaves it there (the preview's picked element); an escape in the text
  // (one that would end the paste) is dropped
  await rig.rpc('send', { target: ws.id, text: 'the button main > a.cta \x1b[201~x\x03\x04', enter: false })
  await until(async () => (await rig.screen(tab.id)).includes('the button main > a.cta x'), 'in the prompt')
  await sleep(600)
  tv = await rig.tab(ws.id)
  assert.equal(tv.status, 'idle')
  assert.equal(tv.last, 'answer: fourth') // no Enter, no turn
  watcher.close()
})

test("claude's Stop while its background subagents work: still running, no ●, no done notice, until its real Stop", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'first task' })
  const tab = await rig.tab(ws.id)
  await until(async () => (await rig.tab(ws.id)).last === 'answer: first task', 'its first turn')
  const watcher = await connect(rig)
  await watcher.call('view', { tab: tab.id, focused: true }) // its first turn's ● seen
  await until(async () => !(await rig.tab(ws.id)).done, 'seen')
  await watcher.call('view', { tab: null, focused: true })
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'review it' } })
  const bg = [{ type: 'subagent', status: 'running' }, { type: 'shell', status: 'running' }]
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Started 2 reviewers.', background_tasks: bg } })
  await sleep(300)
  let tv = await rig.tab(ws.id)
  assert.deepEqual([tv.status, tv.done, tv.last], ['running', false, 'answer: first task'])
  assert.ok(!watcher.events.some(e => e.ev === 'turn' && e.kind === 'done'))
  // a background shell alone (a dev server) doesn't hold it: done
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'reviewer reports' } })
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'All reviewed.', background_tasks: [{ type: 'shell', status: 'running' }, { type: 'subagent', status: 'completed' }] } })
  tv = await until(async () => (x => x.status === 'idle' && x)(await rig.tab(ws.id)), 'its real Stop')
  assert.deepEqual([tv.done, tv.last], [true, 'All reviewed.'])
  assert.ok(watcher.events.some(e => e.ev === 'turn' && e.kind === 'done' && e.text === 'All reviewed.'))
  // an agent team's teammates are "running" until their team shuts down, idle or not: once each said it's idle
  // (TeammateIdle), they don't hold it
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'open the report' } })
  for (const n of ['a', 'b']) await rig.rpc('hook', { tab: tab.id, state: 'team', payload: { hook_event_name: 'TeammateIdle', teammate_name: n, team_name: 't' } })
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Opened it.', background_tasks: [{ type: 'teammate', status: 'running' }, { type: 'teammate', status: 'running' }] } })
  tv = await until(async () => (x => x.status === 'idle' && x)(await rig.tab(ws.id)), 'idle with its teammates idle')
  assert.equal(tv.last, 'Opened it.')
  watcher.close()
})

// an agent team (team.ts): the lead's Stop with a teammate at work keeps it running, team 1/1 on its row, laki wait
// waiting, until that one's TeammateIdle
test("claude's agent team: its Stop with a teammate at work holds the turn until the teammate's idle", async t => {
  const rig = await fresh(t, { env: { FAKE_TEAM_MS: '4000' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'first task' })
  const tab = await rig.tab(ws.id)
  await until(async () => (await rig.tab(ws.id)).last === 'answer: first task', 'its first turn')
  await rig.rpc('send', { target: tab.id, text: 'team review' })
  const held = await until(async () => (x => x.team && x)(await rig.tab(ws.id)), 'held by its team')
  assert.deepEqual([held.status, held.team], ['running', { n: 1, m: 1 }])
  const t0 = Date.now()
  const r = await rig.cli('wait', ws.id, '--timeout', '60s')
  assert.equal(r.code, 0, r.err)
  assert.match(r.out, /idle: answer: team review/)
  assert.ok(Date.now() - t0 > 1000, 'wait returned only once the teammate was idle')
  const tv = await rig.tab(ws.id)
  assert.deepEqual([tv.status, tv.team, tv.last], ['idle', undefined, 'answer: team review'])
})

test('codex: notify ends a turn and records the thread id', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'codex' })
  const tab = await rig.tab(ws.id)
  await until(async () => (await rig.screen(tab.id)).includes('fake codex'), 'codex up')
  const run = rig.fakeLog().find(l => l.bin === 'codex')
  assert.ok(run.args.some((a: string) => a.startsWith('notify=[')), 'notify passed with -c')
  await rig.rpc('send', { target: ws.id, text: 'hello codex' })
  await until(async () => (await rig.tab(ws.id)).last === 'answer: hello codex', 'notify hook')
  const tv = await rig.tab(ws.id)
  assert.equal(tv.status, 'idle')
  assert.match(tv.resumeId, /^thread-/)
  // turned off (Agents & profiles' On switch): a new tab of it says so, a consult too, and nothing ran it again
  await rig.rpc('settingsSet', { agentsOff: ['codex'] })
  const runs = rig.fakeLog().filter(l => l.bin === 'codex').length
  await assert.rejects(rig.rpc('tabNew', { ws: ws.id, preset: 'codex' }), /Codex is turned off/)
  await assert.rejects(rig.rpc('tabConsult', { ws: ws.id, preset: 'codex', prompt: 'why?' }), /Codex is turned off/)
  assert.equal((await rig.rpc('agentVersions', {})).find((a: { id: string }) => a.id === 'codex').off, true)
  assert.equal(rig.fakeLog().filter(l => l.bin === 'codex').length, runs)
})

test("codex: a subagent's notify before the chat is named is neither its end nor its name (#2)", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'codex' })
  const tab = await rig.tab(ws.id)
  await until(async () => (await rig.screen(tab.id)).includes('fake codex'), 'codex up')
  // its rollout as codex writes a subagent's: session_meta naming its parent thread
  const kid = '0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c'
  const day = join(rig.home, '.codex', 'sessions', '2026', '12', '02')
  mkdirSync(day, { recursive: true })
  writeFileSync(join(day, `rollout-2026-12-02T10-00-00-${kid}.jsonl`), `${JSON.stringify({ type: 'session_meta', payload: { id: kid, source: { subagent: { thread_spawn: { parent_thread_id: '0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a50' } } } } })}\n`)
  await rig.rpc('hook', { tab: tab.id, state: 'running' })
  await rig.rpc('hook', { tab: tab.id, state: 'done', payload: { 'thread-id': kid } })
  const tv = await rig.tab(ws.id)
  assert.equal(tv.resumeId, undefined, 'not named for its subagent')
  assert.equal(tv.status, 'running', 'its turn goes on')
})

test("claude's PreToolUse and PostToolUse run in the background (async); a late one changes no state; a tool gate's tabs wait on PreToolUse", async t => {
  const rig = await fresh(t, { env: { FAKE_HOOK_DELAY: '400', FAKE_TURN_MS: '50' } })
  const hooks = (f: string) => JSON.parse(readFileSync(join(rig.data, f), 'utf8')).hooks
  const bg = (h: any) => ['PreToolUse', 'PostToolUse', 'Stop', 'UserPromptSubmit', 'PermissionRequest'].map(k => h[k][0].hooks[0].async ?? false)
  assert.deepEqual(bg(hooks('claude-settings.json')), [true, true, false, false, false])
  assert.deepEqual(bg(hooks('claude-settings-fast.json')), [true, true, false, false, false])
  assert.deepEqual(bg(hooks('claude-settings-gated.json')), [false, true, false, false, false]) // its PreToolUse may answer
  assert.equal(JSON.parse(readFileSync(join(rig.data, 'claude-settings-fast-gated.json'), 'utf8')).fastMode, true)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  // a turn whose tool hooks come after its Stop (their input 400 ms late): idle it stays
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'tools 2' })
  const tab = await rig.tab(ws.id)
  await until(async () => (await rig.tab(ws.id)).last === 'answer: tools 2', 'Stop')
  assert.match(rig.fakeLog().find((l: any) => l.tab === tab.id).args.join(' '), /--settings \S+\/claude-settings\.json/) // no gate on
  await sleep(700) // the late ones in by now (FAKE_HOOK_DELAY: 0.4 s)
  assert.equal((await rig.tab(ws.id)).status, 'idle')
  // by when each started: an older one is late, a newer one counts
  const at = Date.now() + 60_000
  await rig.rpc('hook', { tab: tab.id, state: 'waiting', payload: { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'ls' } }, at })
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } }, at: at - 5 })
  assert.equal((await rig.tab(ws.id)).status, 'waiting', 'its PreToolUse, come after the ask it started before')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } }, at: at + 100 })
  assert.equal((await rig.tab(ws.id)).status, 'waiting', 'started with the ask (its node a little later): still waiting')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } }, at: at + 1000 })
  assert.equal((await rig.tab(ws.id)).status, 'running', 'answered: its tool ran')
})

// How long a turn usually takes: each clean end's working time (an ask's wait out) by its hooks' at, per project and
// profile; a running tab carries the median once 5 turns of 20 s or more ended
test("usual: after 5 turns a running claude tab's view carries the median of their working time, asks' waits out", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(() => rig.tab(ws.id), 'its tab')
  const base = Date.now() + 60_000
  const hook = (state: string, hook_event_name: string, at: number) => rig.rpc('hook', { tab: tab.id, state, payload: { hook_event_name, ...(hook_event_name === 'UserPromptSubmit' && { prompt: 'go' }) }, at })
  // worked: 60, 90, 120, 150, 180 s, each after a 60 s wait on an ask; then a 10 s one, too short to count
  const turn = async (n: number, worked: number) => {
    const at = base + n * 600_000
    await hook('running', 'UserPromptSubmit', at)
    await hook('waiting', 'PermissionRequest', at + 5_000)
    await hook('running', 'PostToolUse', at + 65_000)
    await hook('idle', 'Stop', at + 60_000 + worked * 1000)
  }
  for (const [n, worked] of [60, 90, 120, 150].entries()) await turn(n, worked)
  await hook('running', 'UserPromptSubmit', base + 4 * 600_000)
  assert.equal((await rig.tab(ws.id)).usual, undefined, '4 turns: too few')
  await hook('idle', 'Stop', base + 4 * 600_000 + 180_000) // the 5th: 180 s, no ask
  await turn(5, 10)
  await hook('running', 'UserPromptSubmit', base + 6 * 600_000)
  const now = await rig.tab(ws.id)
  assert.equal(now.status, 'running')
  assert.equal(now.usual, 120)
  await hook('idle', 'Stop', base + 6 * 600_000 + 1000)
  assert.equal((await rig.tab(ws.id)).usual, undefined, 'idle: none')
})

// the fakes echo their arguments and the prompt unless FAKE_SCRIPT (the demo's, for the README's stills) is set:
// then the real one's look and the file's summary, the same hooks. No other test may lean on the scripted mode
test('the fakes echo; FAKE_SCRIPT is the demo only', async t => {
  const plain = await fresh(t)
  const p = await plain.rpc('projectAdd', { path: plain.repo })
  const ws = await plain.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'say hi' })
  await until(async () => (await plain.tab(ws.id)).last === 'answer: say hi', 'its echo')
  assert.match(await plain.screen((await plain.tab(ws.id)).id), /fake claude/)
  const file = join(plain.home, 'scripts.json')
  writeFileSync(file, JSON.stringify({ '*': { lines: ['⏺ Read(src/cart.js)'], summary: 'Totals round to cents.' } }))
  const demo = await fresh(t, { env: { FAKE_SCRIPT: file } })
  const q = await demo.rpc('projectAdd', { path: demo.repo })
  const w = await demo.rpc('wsNew', { project: q.id, preset: 'claude', prompt: 'say hi' })
  await until(async () => (await demo.tab(w.id)).last === 'Totals round to cents.', 'its summary')
  const screen = await demo.screen((await demo.tab(w.id)).id)
  assert.match(screen, /Welcome to Claude Code[\s\S]*> say hi[\s\S]*Read\(src\/cart\.js\)[\s\S]*⏺ Totals round to cents\./)
  assert.doesNotMatch(screen, /fake|answer:/)
})

// No, and say why (answer's say): claude's own tell-why choice gets the words typed into its box; a plain No sends
// them as its next message once it took the answer; never with a yes, never an agent's
test("No, and say why: the tell-why choice, then the words as its next prompt; a plain No, the words after it; a yes can't", async t => {
  const rig = await fresh(t, { env: { LAKI_ANSWER_HOLD_MS: '200' } }) // an answer's hold 0.2 s, not 1
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const tab = (await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })).id
  const screen = () => rig.rpc('screen', { target: tab }) as Promise<string>
  // its ask, and the tab waiting (answer's own check): the menu can be on screen before its Notification hook says so (E6)
  const ask = () => until(async () => (x => x?.status === 'waiting' && x.ask)((await rig.rpc('state')).tabs.find((x: any) => x.id === tab)), 'its ask')
  await until(async () => /> $/m.test(await screen()), 'the fake claude up')
  await rig.rpc('send', { target: tab, text: 'menu' })
  await ask()
  await assert.rejects(rig.rpc('answer', { tab, n: 1, say: 'go on' }), /say goes with a no/)
  await assert.rejects(rig.rpc('answer', { tab, n: 3, say: 'x', from: { ws: ws.id, tab } }), /an agent can't answer an agent's question/)
  // C48: a note with a yes, the window's alone (note): the choice picked, then one message with the words
  await assert.rejects(rig.rpc('answer', { tab, n: 1, label: 'No longer it', say: 'go on', note: true }), /asks something else now/)
  assert.deepEqual(await rig.rpc('answer', { tab, n: 3, say: 'use the trash, not rm' }), { picked: 'No, and tell Claude what to do differently (esc)' })
  await until(async () => /picked: No, and tell Claude[\s\S]*answer: use the trash, not rm/.test(await screen()), 'its answer, then the words as its prompt')
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab)?.status === 'idle', 'its turn done')
  await rig.rpc('send', { target: tab, text: 'menu' })
  await ask()
  assert.match((await until(() => rig.rpc('answer', { tab, n: 1, say: 'but leave the migration', note: true }).catch((e: Error) => (/being answered/.test(e.message) ? undefined : Promise.reject(e))), 'the answer before let go')).picked, /^Yes/)
  await until(async () => /picked: Yes[\s\S]*answer: but leave the migration/.test(await screen()), 'the yes, then the note')
  assert.equal((await screen()).split('answer: but leave the migration').length, 2, 'once')
  // a menu with a plain No (another agent's): the words wait for it to take the answer, then go
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab)?.status === 'idle', 'its turn done')
  await rig.rpc('send', { target: tab, text: 'menuno' })
  await until(async () => (await ask()).options.length === 2, 'the Yes / No menu')
  // answer's hold (core's answering: 0.2 s after the last one here): tried again while it holds, not a fixed wait (E6)
  const no = await until(() => rig.rpc('answer', { tab, n: 2, say: 'build it first' }).catch((e: Error) => (/being answered/.test(e.message) ? undefined : Promise.reject(e))), 'its answer taken')
  assert.deepEqual(no, { picked: 'No' })
  await until(async () => /picked: No\r?\n[\s\S]*answer: build it first/.test(await screen()), 'the No, then the words')
})

// A122: laki answer, from a terminal of yours
test('A122: laki answer: what it asks and its choices, a number picks one, words go with a no; one it asks no more is refused; none asked, several asked, a plan: exit 2; an agent’s refused', async t => {
  const rig = await fresh(t, { env: { LAKI_ANSWER_HOLD_MS: '200' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'cart' })
  const open = async () => {
    const id = (await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })).id as string
    await until(async () => /> $/m.test(await rig.rpc('screen', { target: id })), 'the fake claude up')
    return id
  }
  const of = async (id: string) => (await rig.rpc('state')).tabs.find((x: any) => x.id === id)
  const asks = (id: string) => until(async () => (x => x?.status === 'waiting' && x.ask)(await of(id)), 'its ask')
  const idle = (id: string) => until(async () => (await of(id)).status === 'idle', 'its turn done')
  const cli = async (...a: string[]) => (r => ({ ...r, out: r.out.trim(), err: r.err.trim() }))(await rig.cli('answer', ...a))
  const tab = await open()
  assert.deepEqual([(await cli('cart')).code, (await cli('cart')).err], [2, 'laki: no agent in cart is asking anything now'])
  assert.deepEqual([(await cli(`cart/${tab}`, '1')).code, /isn't asking anything now/.test((await cli(`cart/${tab}`, '1')).err)], [2, true])

  // shown, then a no with why
  await rig.rpc('send', { target: tab, text: 'menu' })
  const ask = await asks(tab)
  const seen = await cli('cart')
  assert.equal(seen.code, 0, seen.err)
  assert.match(seen.out, /^claude asks: /)
  for (const o of ask.options) assert.ok(seen.out.includes(`  ${o.n}  `), String(o.n))
  assert.match(seen.out, /laki answer cart <n> \["why", with a no\]$/)
  assert.match((await cli('cart', '9')).err, /has no choice 9/)
  assert.match((await cli('cart', '1', 'because')).err, /say goes with a no/)
  const no = await cli('cart', '3', 'use the trash, not rm')
  assert.deepEqual([no.code, no.out], [0, 'answered: No, and tell Claude what to do differently (esc): use the trash, not rm'], 'shown before: not said again')
  await until(async () => /answer: use the trash, not rm/.test(await rig.rpc('screen', { target: tab })), 'its words went')
  await idle(tab)

  // shown, then it asks something else: refused, nothing picked; with nothing shown before, said with the answer
  await rig.rpc('send', { target: tab, text: 'menu' })
  await asks(tab)
  assert.equal((await cli('cart')).code, 0)
  await until(() => rig.rpc('answer', { tab, n: 3 }).then(() => true, (e: Error) => (/being answered/.test(e.message) ? false : Promise.reject(e))), 'answered in Laki')
  await idle(tab)
  await rig.rpc('send', { target: tab, text: 'menuno' })
  await until(async () => (await asks(tab)).options.length === 2, 'another menu')
  const old = await cli('cart', '1')
  assert.deepEqual([old.code, old.out, /asks something else now: laki answer cart shows it/.test(old.err)], [2, '', true])
  await assert.rejects(rig.rpc('answer', { tab, n: 1, seen: 'nope' }), /asks something else now/)
  assert.equal((await of(tab)).status, 'waiting', 'nothing picked')
  // an agent's look at it isn't yours: still refused
  Object.assign(rig.env, { LAKI_WORKSPACE: ws.id, LAKI_TAB: tab })
  assert.equal((await cli('cart')).code, 0)
  delete rig.env.LAKI_WORKSPACE, delete rig.env.LAKI_TAB
  assert.match((await cli('cart', '1')).err, /asks something else now/)

  // two ask: named; a tab picked: its question and the answer together
  const two = await open()
  await rig.rpc('send', { target: two, text: 'menu' })
  await asks(two)
  const both = await cli('cart')
  assert.deepEqual([both.code, /2 agents ask there: laki answer cart\/<tab>/.test(both.err), both.out.includes(tab) && both.out.includes(two)], [2, true, true])
  const yes = await cli(`cart/${two}`, '1')
  assert.equal(yes.code, 0, yes.err)
  assert.match(yes.out, /^claude[^\n]* asks: [^]*\nanswered: /)

  // the same command again never answers the next question unseen
  await idle(two)
  await rig.rpc('send', { target: two, text: 'menuno' })
  await until(async () => (await asks(two)).options.length === 2, 'its next question')
  assert.match((await cli(`cart/${two}`, '1')).err, /asks something else now/)
  assert.equal((await cli(`cart/${two}`)).code, 0)
  assert.equal((await cli(`cart/${two}`, '2')).code, 0)
  await idle(two)

  // a command longer than what's shown, and where it runs, are said as in the window
  await rig.rpc('send', { target: two, text: `perm bash :: echo a\u2060b ${'x'.repeat(2100)}; rm -rf build :: ..` })
  await until(async () => (await asks(two)).cut, 'a long one')
  const file = join(rig.data, 'cli-asks.json')
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), ...Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`gone${i}`, 'x'])) }))
  const long = await cli(`cart/${two}`)
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(file, 'utf8'))).sort(), [tab, two].sort(), 'an open tab’s mark stays, a closed one’s goes')
  assert.match(long.out, /echo a<U\+2060>b x/, 'a character you would not see, by its code')
  assert.match(long.out, /\nCut short: the rest is in its tab, in Laki's window\nIt runs in [^\n]+: outside this workspace\n/)
  assert.equal((await cli(`cart/${two}`, '3')).code, 0)

  // several questions on one card: the window's; an agent can't
  await idle(two)
  await rig.rpc('send', { target: two, text: 'quizzes' })
  await until(async () => (await asks(two)).steps, 'three questions')
  assert.match((await cli(`cart/${two}`, '1')).err, /asks several questions at once: answer it in Laki's window/)
  await assert.rejects(rig.rpc('answer', { tab, n: 1, from: { ws: ws.id, tab } }), /an agent can't answer an agent's question/)
})
