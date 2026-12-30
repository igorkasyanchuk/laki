// U187: where the quick bar can send: its list, Tab's shorter turn, "@word"
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { View } from '../src/shared/types.ts'
import { keyOf, quickAt, quickTargets, quickTurn, type Target } from '../src/renderer/src/quickTargets.ts'

const view = {
  settings: { ai: { backend: 'claude' } },
  projects: [{ id: 'p1', name: 'laki' }, { id: 'p2', name: 'shop api' }, { id: 'p3', name: 'old', archived: true }, { id: 't', name: 'Terminals', kind: 'terminals' }],
  workspaces: [{ id: 'w1', name: 'fix cart', project: 'p1' }, { id: 'w2', name: 'gone', project: 'p1', archived: true }],
  tabs: [
    { id: 'a', kind: 'agent', name: 'claude', workspace: 'w1', status: 'idle' }, { id: 'b', kind: 'agent', name: 'shop', workspace: 'w1', status: 'waiting' }, { id: 'c', kind: 'agent', name: 'busy', workspace: 'w1', status: 'running' },
    { id: 'd', kind: 'shell', name: 'zsh', workspace: 'w1', status: 'idle' }, { id: 'e', kind: 'agent', name: 'away', workspace: 'w2', status: 'idle' },
  ],
} as unknown as View
const keys = (l: Target[]) => l.map(keyOf)

test('U187: every project, the last used first, the agents that wait, the idle ones, Laki AI last', () => {
  const all = quickTargets(view, 'p2')
  assert.deepEqual(keys(all.filter(t => t.kind !== 'ai')), ['new:p2', 'new:p1', 'send:b', 'send:a'])
  assert.deepEqual(keys(quickTargets(view, 'gone').filter(t => t.kind === 'new')), ['new:p1', 'new:p2'])
  assert.ok(keys(quickTargets(view, 'p1', 'send:c')).includes('send:c'), 'the picked one stays while it works')
})

test("U187: Tab goes over one project, the agents and Laki AI; a project picked from the list goes on from the start", () => {
  const all = quickTargets(view, 'p1').filter(t => t.kind !== 'ai')
  const seen: Target[] = [all[0]]
  for (let i = 0; i < 3; i++) seen.push(quickTurn(all, seen.at(-1), 1)!)
  assert.deepEqual(keys(seen), ['new:p1', 'send:b', 'send:a', 'new:p1'])
  assert.equal(keyOf(quickTurn(all, all.find(t => keyOf(t) === 'new:p2'), 1)!), 'send:b')
  assert.equal(keyOf(quickTurn(all, all[0], -1)!), 'send:a')
  assert.equal(quickTurn([], undefined, 1), undefined)
})

test('U187: "@word": an agent by its exact name before a project, a project by its own, else what has the word', () => {
  const all = quickTargets(view, 'p1')
  const at = (w: string) => (t => t && keyOf(t))(quickAt(all, w))
  assert.deepEqual([at('shop'), at('ShopApi'), at('api'), at('cla'), at('cart'), at('laki'), at('nothere')], ['send:b', 'new:p2', 'new:p2', 'send:a', 'send:b', 'new:p1', undefined])
})
