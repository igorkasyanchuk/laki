// A231: which stronger go: the next tier up, at high effort at least; at the top the next effort, never max by itself
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { stronger } from '../src/shared/stronger.ts'

test('A231: the next model up, else more effort, else nothing', () => {
  const s = (model?: string, effort?: string, off?: string[]) => stronger('claude', { model, effort }, off)
  assert.deepEqual(s('claude-sonnet-5-5', 'medium'), { model: 'opus', effort: 'high', label: 'Opus · high' })
  assert.deepEqual(s('claude-haiku-5-5', 'low'), { model: 'sonnet', effort: 'high', label: 'Sonnet · high' })
  assert.deepEqual(s('sonnet', 'xhigh'), { model: 'opus', label: 'Opus · xhigh' }, 'its effort is over high already: kept')
  assert.deepEqual(s('sonnet'), { model: 'opus', label: 'Opus' }, "an effort not known can't be put back: left alone")
  assert.deepEqual(s('claude-opus-5-5', 'medium'), { effort: 'high', label: 'high effort' })
  assert.deepEqual(s('claude-opus-5-5', 'high'), { effort: 'xhigh', label: 'xhigh effort' })
  assert.equal(s('claude-opus-5-5', 'xhigh'), undefined, 'max is yours to pick')
  assert.equal(s('claude-fable-5-2', 'max'), undefined)
  assert.equal(s('claude-opus-5-5'), undefined)
  assert.deepEqual(s('sonnet', 'low', ['opus']), { model: 'fable', effort: 'high', label: 'Fable · high' }, "one its CLI can't run is passed over")
  assert.equal(stronger('codex', { model: 'gpt-6-mini', effort: 'low' }), undefined, "it can't switch for one turn")
  assert.equal(stronger('claude', {}), undefined)
})
