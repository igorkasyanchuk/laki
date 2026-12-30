// U343: when New workspace offers the first tasks, and that each is short
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FIRST_TASKS, showFirstTasks } from '../src/shared/firstTasks.ts'

test('U343: a git project with no workspace, live or archived, and an empty box; no other', () => {
  const projects = [{ id: 'new' }, { id: 'used', git: true }, { id: 'done', git: true }, { id: 'folder', git: false }, { id: 'terms', git: true, kind: 'shells' as const }]
  const view = { projects, workspaces: [{ project: 'used' }, { project: 'done', archived: true }] }
  assert.deepEqual(projects.map(p => showFirstTasks(view, p.id)), [true, false, false, false, false])
  assert.equal(showFirstTasks(view, 'new', '  \n'), true)
  assert.equal(showFirstTasks(view, 'new', 'fix it'), false)
  assert.equal(showFirstTasks(view, undefined), false)
})
test('U343: three tasks, each under 200 characters', () => {
  assert.equal(FIRST_TASKS.length, 3)
  for (const t of FIRST_TASKS) assert.ok(t.text.length < 200 && t.label.length < 30)
})
