// Cursor's CLI (cursor-agent) as an agent: its hooks read (shared/cursorHook.ts), its models, its approval menu
// (shared/ask.ts), and a tab of it against the fake (test/fakes/cursor-agent): flags, Laki's plugin, its chat's id,
// turns, an approval answered, Esc, an error, a restart's resume, its model
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { askOf } from '../src/shared/ask.ts'
import { cursorAnswer, cursorHook, cursorModels, cursorReady } from '../src/shared/cursorHook.ts'
import { neverAsks, permArgs } from '../src/shared/types.ts'
import { fresh, until } from './helpers.ts'

const T = [
  { role: 'user', message: { content: [{ type: 'text', text: '<user_query>\nhi\n</user_query>' }] } },
  { role: 'assistant', message: { content: [{ type: 'tool_use', name: 'Shell', input: { command: 'ls' } }] } },
  { role: 'assistant', message: { content: [{ type: 'text', text: 'ok' }] } },
  { type: 'turn_ended', status: 'success' },
].map(r => JSON.stringify(r)).join('\n')

test("cursorHook: Cursor's events as Laki's states; its email and folders never kept", () => {
  const base = { session_id: 'f8f65f28-c4be-47c4-8d53-3f28289de55d', conversation_id: 'f8f65f28-c4be-47c4-8d53-3f28289de55d', user_email: 'someone@example.invalid', workspace_roots: ['/x'] }
  assert.deepEqual(cursorHook({ ...base, hook_event_name: 'sessionStart' }), { state: 'start', payload: { session_id: base.session_id } })
  assert.deepEqual(cursorHook({ ...base, hook_event_name: 'beforeSubmitPrompt', prompt: 'do it' }), { state: 'running', payload: { session_id: base.session_id, hook_event_name: 'UserPromptSubmit', prompt: 'do it' } })
  assert.deepEqual(cursorHook({ ...base, hook_event_name: 'stop', status: 'completed' }, T), { state: 'idle', payload: { session_id: base.session_id, last_assistant_message: 'ok' } })
  // an Esc: Cursor's two stops, aborted then error, both interrupted (the transcript's turn_ended says so)
  const esc = `${T.split('\n')[0]}\n${JSON.stringify({ type: 'turn_ended', status: 'aborted', error: 'User aborted/interrupted manually.' })}`
  assert.equal(cursorHook({ ...base, hook_event_name: 'stop', status: 'aborted' }).state, 'interrupted')
  assert.equal(cursorHook({ ...base, hook_event_name: 'stop', status: 'error' }, esc).state, 'interrupted')
  const err = `${T.split('\n')[0]}\n${JSON.stringify({ type: 'turn_ended', status: 'error', error: 'Connection failed' })}`
  assert.deepEqual(cursorHook({ ...base, hook_event_name: 'stop', status: 'error' }, err).payload, { session_id: base.session_id, error: 'Connection failed' })
  assert.equal(cursorHook({ hook_event_name: 'sessionStart', session_id: '--resume' }).payload.session_id, undefined, 'an id that is no id')
  assert.equal(cursorAnswer(`${T}\n${T.split('\n')[0]}`), undefined, "a new prompt's: no answer yet")
  // this turn's stop before its turn_ended is written: the last one (an Esc'd turn's) isn't its; its status is
  assert.equal(cursorHook({ ...base, hook_event_name: 'stop', status: 'completed' }, `${esc}\n${T.split('\n')[0]}`).state, 'idle')
})

test('cursorReady: a cursor-agent that takes --trust and --plugin-dir; an older one does not', () => {
  assert.ok(cursorReady('Options:\n  --trust                      Trust the current workspace\n  --plugin-dir <path>          Load a local plugin directory\n'))
  assert.ok(!cursorReady('Options:\n  --resume [chatId]            Resume a chat session.\n  --model <model>              Model to use\n'))
})

test('cursorModels: "id - Name", its default marked', () => {
  const out = 'Available models\n\nauto - Auto (current, default)\ncomposer-2.5-fast - Composer 2.5 Fast\ngrok-4.7-low-fast - Grok 4.7 Low Fast​​\nNote - some need a paid plan\n'
  assert.deepEqual(cursorModels(out), [
    { id: 'auto', name: 'Auto', def: true },
    { id: 'composer-2.5-fast', name: 'Composer 2.5 Fast' },
    { id: 'grok-4.7-low-fast', name: 'Grok 4.7 Low Fast' },
  ])
})

test("askOf: cursor-agent's approval menu, its choices by place, its → the marked one; a plain line with brackets isn't one", () => {
  const s = ['  $ touch made.txt && echo done Waiting for approval...', ' Run this command?', ' Not in allowlist: echo, touch', '  → Run (once) (y)', '    Add Shell(touch), Shell(echo) to allowlist? (tab)', '    Run Everything (shift+tab)', '    Skip & tell the agent what to do instead (esc or n)'].join('\n')
  const a = askOf(s)!
  assert.deepEqual(a.options.map(o => o.label), ['Run (once)', 'Add Shell(touch), Shell(echo) to allowlist?', 'Run Everything', 'Skip & tell the agent what to do instead'])
  assert.equal(a.at, 1)
  assert.equal(a.question, 'Run this command? · Not in allowlist: echo, touch')
  assert.equal(askOf('  → Add a follow-up\n  It works (see the log)\n  And this (mostly)'), undefined)
  assert.deepEqual([permArgs('cursor', 'auto'), permArgs('cursor', 'bypassPermissions')], [['--auto-review'], ['--force']])
  assert.ok(neverAsks('cursor', 'bypassPermissions') && neverAsks('cursor', undefined, '--force') && !neverAsks('cursor', 'auto'))
})

test("cursor: Laki's plugin hooks say its chat and turns; the note in its first message, its model; an approval answered; Esc and an error; a restart resumes its chat", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'cursor', prompt: 'hello cursor', model: 'composer-2.5-fast' })
  const run = await until(() => rig.fakeLog().find(l => l.bin === 'cursor-agent'), 'cursor-agent up')
  const val = (args: string[], f: string) => args[args.indexOf(f) + 1]
  assert.ok(run.args.includes('--trust'))
  assert.equal(val(run.args, '--plugin-dir'), join(rig.data, 'cursor-plugin'))
  assert.equal(val(run.args, '--model'), 'composer-2.5-fast')
  assert.ok(!run.args.includes('--resume') && !run.args.includes('-w'), 'a new chat, in its own worktree')
  assert.match(run.messages[0], /^Background rules from Laki[\s\S]*hello cursor$/, "Laki's note in front of its first message")
  assert.ok(existsSync(join(rig.data, 'cursor-plugin', '.cursor-plugin', 'plugin.json')))
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(rig.data, 'cursor-plugin', 'hooks', 'hooks.json'), 'utf8')).hooks), ['sessionStart', 'beforeSubmitPrompt', 'stop'])
  assert.ok(!existsSync(join(rig.home, '.cursor', 'hooks.json')), '~/.cursor never written')
  const id = (await until(async () => (await rig.tab(ws.id)).resumeId, 'its chat id from sessionStart')) as string
  await until(async () => (x => x.status === 'idle' && /^answer: Background rules/.test(x.last ?? '') && x)(await rig.tab(ws.id)), 'idle, its answer from the transcript')
  const tab = await rig.tab(ws.id)
  // an approval: waiting, its menu read; Laki's answer picks Run Everything (arrows, then Enter)
  await rig.rpc('input', { tab: tab.id, data: 'approve this\r' })
  const asked = await until(async () => (x => x.status === 'waiting' && x)(await rig.tab(ws.id)), 'waiting on its approval')
  assert.deepEqual(asked.ask.options.map((o: { label: string }) => o.label), ['Run (once)', 'Run Everything', 'Skip & tell the agent what to do instead'])
  await rig.rpc('answer', { tab: tab.id, n: 2 })
  await until(async () => (x => x.status === 'idle' && x.last === 'answer: approve this (picked 2)')(await rig.tab(ws.id)), 'answered, its turn over')
  // Esc: Cursor's two stops are one interrupted turn, not a failed one
  await rig.rpc('input', { tab: tab.id, data: 'slow one\r' })
  await until(async () => (await rig.tab(ws.id)).status === 'running', 'running')
  await rig.rpc('input', { tab: tab.id, data: '\x1b' })
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'Esc: the turn over')
  await new Promise(r => setTimeout(r, 800))
  assert.equal((await rig.tab(ws.id)).failed, undefined, 'not failed')
  await rig.rpc('input', { tab: tab.id, data: 'fail now\r' })
  await until(async () => /Connection failed/.test((await rig.tab(ws.id)).failed ?? ''), 'an error: failed, its words')
  await rig.stop()
  await rig.start()
  await until(() => rig.fakeLog().filter(l => l.bin === 'cursor-agent').length === 2, 'cursor-agent restarted')
  assert.equal(val(rig.fakeLog().filter(l => l.bin === 'cursor-agent')[1].args, '--resume'), id)
  assert.deepEqual((await rig.rpc('agentModels', { agent: 'cursor' })).map((m: { id: string }) => m.id), ['auto', 'composer-2.5-fast', 'gpt-5.3-codex'])
})
