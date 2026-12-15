import assert from 'node:assert/strict'
import { test } from 'node:test'
import { modelLines, opencodeLines, piModels, printed } from '../src/shared/modelParse.ts'

test('A16: modelLines: an id a line, its default marked, its description its sub; colors, boxes and headings dropped', () => {
  const out = '\x1b[1mAvailable models:\x1b[0m\n\n* \x1b[32mgemini-3-pro\x1b[0m  Fast and smart\n  gemini-3-flash - quick (default)\n│ grok-4 │ the newest │\n─────\nModel  Description\nsonnet\n'
  assert.deepEqual(modelLines(out), [
    { id: 'gemini-3-pro', name: 'gemini-3-pro', sub: 'Fast and smart', def: true },
    { id: 'gemini-3-flash', name: 'gemini-3-flash', sub: 'quick', def: true },
    { id: 'grok-4', name: 'grok-4', sub: 'the newest' },
    { id: 'sonnet', name: 'sonnet' },
  ])
  assert.deepEqual(modelLines('- a-1\n• b-2 (current)\n- a-1 again'), [{ id: 'a-1', name: 'a-1' }, { id: 'b-2', name: 'b-2', def: true }])
  assert.deepEqual(modelLines(''), [])
  assert.deepEqual(modelLines('Error: unknown command "models"\nUsage: grok [options]'), [])
})

test('A16: opencodeLines: provider/model lines, once each; JSON and words skipped', () => {
  assert.deepEqual(opencodeLines('opencode/beam-free\n{"id": "x"}\nanthropic/claude-sonnet-4-5\nnot a model\nopencode/beam-free\n'), [
    { id: 'opencode/beam-free', name: 'opencode/beam-free' },
    { id: 'anthropic/claude-sonnet-4-5', name: 'anthropic/claude-sonnet-4-5' },
  ])
})

test('A16: piModels: its table, provider/model ids with context and thinking; no table: a line each', () => {
  const table = 'provider    model               context  max-out  thinking  images\nanthropic   claude-sonnet-4-5   200K     64K      yes       yes\nopenai      gpt-5-mini          400K     128K     no        yes\n'
  assert.deepEqual(piModels(table), [
    { id: 'anthropic/claude-sonnet-4-5', name: 'claude-sonnet-4-5', sub: '200K context · thinking' },
    { id: 'openai/gpt-5-mini', name: 'gpt-5-mini', sub: '400K context' },
  ])
  assert.deepEqual(piModels('glm-4.6\n'), [{ id: 'glm-4.6', name: 'glm-4.6' }])
  assert.deepEqual(piModels('provider  model\n'), [])
})

test('U32: printed: output as a terminal leaves it: no colors or titles, a progress line as it ended', () => {
  assert.equal(printed('\x1b]0;npm install\x07\x1b[31mred\x1b[0m\r\n10%\r20%\r100%\ndone\r'), 'red\n100%\ndone')
})
