// U38: a workspace's other tabs at work or waiting (shared/botLive.ts workspacePulse)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { workspacePulse } from '../src/shared/botLive.ts'

const tab = (id: string, status: 'running' | 'waiting' | 'idle' | 'exited', more: object = {}) => ({ id, workspace: 'w', name: id, kind: 'agent' as 'agent' | 'shell', status, ...more })

test('workspacePulse: the others at work, what waits first, then the longest at it; any agent or a shell; never the one you look at', () => {
  const tabs = [tab('me', 'running', { runAt: 1 }), tab('grok', 'running', { runAt: 30, preset: 'grok' }), tab('sh', 'running', { kind: 'shell', runAt: 10 }), tab('asks', 'waiting', { runAt: 5, needAt: 50 }), tab('asked', 'waiting', { needAt: 40 }), tab('unsaid', 'running'), tab('still', 'idle'), tab('over', 'exited'), tab('far', 'running', { workspace: 'x' })]
  assert.deepEqual(workspacePulse(tabs, 'w', 'me').map(t => t.id), ['asked', 'asks', 'sh', 'grok', 'unsaid'])
  assert.equal(workspacePulse(tabs, 'w')[2].id, 'me', 'none looked at: all of them')
})

test('workspacePulse: none at work: empty', () => {
  assert.deepEqual(workspacePulse([tab('a', 'idle'), tab('b', 'running')], 'w', 'b'), [])
  assert.deepEqual(workspacePulse([], 'w'), [])
})
