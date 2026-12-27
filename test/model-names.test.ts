import assert from 'node:assert/strict'
import { test } from 'node:test'
import { modelNote } from '../src/shared/modelLabel.ts'
import { claudeNames } from '../src/shared/modelParse.ts'

const said = [{ id: 'opus', name: 'Opus', sub: 'now claude-opus-5-5' }, { id: 'sonnet', name: 'Sonnet' }]
const known = ['claude-opus-4-8', 'claude-opus-5', 'claude-opus-5-5', 'claude-opus-5-6', 'claude-opus-4-5-20251101', 'claude-sonnet-5-6', 'claude-sonnet-5-5', 'claude-mythos-5', 'gpt-5']

test("Refresh models: claude's aliases, then what was used here and each family's newest two by their full names", () => {
  const l = claudeNames(said, known, [{ id: 'claude-opus-5', name: 'claude-opus-5', sub: 'recently used' }, { id: 'opus', name: 'opus', sub: 'recently used' }, { id: 'claude-opus-5-6', name: 'claude-opus-5-6', sub: 'recently used' }])
  assert.deepEqual(l.map(m => [m.id, m.name, m.sub]), [
    ['opus', 'Opus', 'now claude-opus-5-5'], ['sonnet', 'Sonnet', undefined],
    ['claude-opus-5', 'Opus 5', 'recently used'], ['claude-opus-5-6', 'Opus 5.6', 'recently used'],
    ['claude-opus-5-5', 'Opus 5.5', 'by its full name'], ['claude-sonnet-5-6', 'Sonnet 5.6', 'by its full name'], ['claude-sonnet-5-5', 'Sonnet 5.5', 'by its full name'],
  ])
})

test('Refresh models: the menu says it asks, and why a refresh failed, over the list it had too', () => {
  const items = said
  assert.equal(modelNote({ status: 'loading', items }), 'Asking for the newest…')
  assert.equal(modelNote({ status: 'loading', items: [] }), 'Loading models…')
  assert.equal(modelNote({ status: 'err', items, error: 'claude: not signed in' }), "Couldn't refresh: the list is the one from before: claude: not signed in")
  assert.equal(modelNote({ status: 'err', items: [], error: 'x' }), "Couldn't list them: x")
  assert.equal(modelNote({ status: 'ok', items }), undefined)
})
