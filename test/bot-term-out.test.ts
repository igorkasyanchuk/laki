import assert from 'node:assert/strict'
import { test } from 'node:test'
import { botTermsOut, veiled, type View } from '../src/shared/types.ts'

const view = (mine: boolean, o: object = {}) =>
  ({
    settings: {},
    projects: [{ id: 'p', kind: 'git' }, { id: 'shells', kind: 'shells' }],
    workspaces: [{ id: 'w', project: 'p' }, ...(mine ? [{ id: 's1', project: 'shells', term: true }] : []), { id: 's2', project: 'shells', term: true, botTerm: 'b1', path: '/bots/b1', name: 'Keeper' }],
    tabs: [{ id: 't', workspace: 'w' }, { id: 'x', workspace: 's2', status: 'exited' }, { id: 'y', workspace: 's2', status: 'idle' }],
    ...o,
  }) as unknown as View

test("U311: a bot's own terminal is in no list of the window, the Terminals project only while you have one; its tab still finds it", () => {
  const v = veiled(view(true))
  assert.deepEqual([v.projects.map(p => p.id), v.workspaces.map(w => w.id), v.tabs.map(t => t.id)], [['p', 'shells'], ['w', 's1'], ['t']])
  assert.deepEqual(v.botTerms?.map(b => [b.ws, b.bot, b.path, b.tab?.id]), [['s2', 'b1', '/bots/b1', 'y']])
  assert.deepEqual(veiled(view(false)).projects.map(p => p.id), ['p'], 'only a bot has one: no empty Terminals')
  const none = view(true, { workspaces: [{ id: 'w', project: 'p' }] })
  assert.equal(botTermsOut(none), none, 'none: the view as it is')
  const empty = view(true, { workspaces: [] })
  assert.equal(veiled(empty).projects.length, 2, 'a Terminals project of yours with none open stays')
  assert.deepEqual(veiled(view(true, { settings: { recording: true }, projects: [{ id: 'p', private: true }, { id: 'shells', kind: 'shells' }] })).workspaces.map(w => w.id), ['s1'])
})
