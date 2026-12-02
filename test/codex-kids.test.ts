// #2: a codex chat's subagents in the Reader: each spawn_agent call its own line (its thread from the call's output), and
// a subagent's rollout read as its task, steps, report and how it ended (share.ts kidOf). No daemon: test:fast
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { chatOf, kidOf } from '../src/daemon/share.ts'
import { readerShown } from '../src/renderer/src/text.ts'

const line = (o: object) => `${JSON.stringify(o)}\n`
const ev = (payload: object) => line({ type: 'event_msg', payload })
const call = (name: string, a: object, id: string) => line({ type: 'response_item', payload: { type: 'function_call', name, arguments: JSON.stringify(a), call_id: id } })
const KID = '0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b'

test('codex subagents: a launch is a line of its own, named by its task and its thread', () => {
  const said = chatOf(
    'codex',
    ev({ type: 'user_message', message: 'audit the repo' }) +
      call('shell', { command: ['bash', '-lc', 'ls'] }, 'c1') +
      call('spawn_agent', { message: 'Check the tests\nthen report', agent_type: 'worker' }, 'c2') +
      line({ type: 'response_item', payload: { type: 'function_call_output', call_id: 'c2', output: JSON.stringify({ agent_id: KID.toUpperCase() }) } }) +
      call('spawn_agent', { task_name: 'docs' }, 'c3') +
      call('shell', { command: ['bash', '-lc', 'git status'] }, 'c4'),
    [],
    undefined,
    new Map(),
  )
  assert.deepEqual(said, [
    { who: 'you', text: 'audit the repo' },
    { who: 'tool', text: 'shell: bash -lc ls' },
    { who: 'tool', text: 'Subagent: Check the tests', kid: { id: KID, task: 'Check the tests', steps: [] } },
    { who: 'tool', text: 'Subagent: docs', kid: { id: '', task: 'docs', steps: [] } },
    { who: 'tool', text: 'shell: bash -lc git status' },
  ])
  assert.deepEqual(readerShown(said, 'final', false), [true, false, true, true, false], 'tool calls hidden: the launches stay')
})

test('codex subagents: its rollout as task, steps, report; failed, stopped, at work', () => {
  const start = line({ type: 'session_meta', payload: { id: KID, source: { subagent: { thread_spawn: { parent_thread_id: 'p' } } } } }) + ev({ type: 'task_started' }) + ev({ type: 'user_message', message: 'Check the tests' })
  const steps = Array.from({ length: 45 }, (_, i) => call('shell', { command: ['bash', '-lc', `step ${i}`] }, `s${i}`)).join('')
  const done = kidOf(KID, start + steps + ev({ type: 'agent_message', message: 'All pass.' }) + ev({ type: 'task_complete', last_agent_message: 'All 12 pass.' }))
  assert.equal(done.task, 'Check the tests')
  assert.equal(done.steps.length, 40)
  assert.equal(done.more, 5)
  assert.equal(done.steps.at(-1), 'shell: bash -lc step 44')
  assert.equal(done.report, 'All 12 pass.')
  assert.equal(done.end, 'done')
  assert.equal(kidOf(KID, start).end, undefined, 'at work')
  assert.equal(kidOf(KID, start + ev({ type: 'error', message: 'stream lost' }) + ev({ type: 'task_complete', last_agent_message: null })).end, 'failed')
  assert.equal(kidOf(KID, start + ev({ type: 'turn_aborted', reason: 'interrupted' })).end, 'stopped')
  assert.equal(kidOf(KID, start + ev({ type: 'turn_aborted' }) + ev({ type: 'task_started' })).end, undefined, 'asked again: at work again')
})
