// R17: a model's context window by its name (shared/ctxWindow.ts): a bot's Fresh chat at its %
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ctxSaid, ctxWindow } from '../src/shared/ctxWindow.ts'
import { ctxSize } from '../src/shared/modelLabel.ts'
import { AI_MODEL } from '../src/shared/types.ts'
import MODELS from '../src/shared/models.json' with { type: 'json' }
import { modelsOf } from '../scripts/prices.ts'

test('ctxWindow: [1m] and 1M, a size its name says, by family, else 200k', () => {
  for (const [m, n] of [
    ['', 200e3],
    [AI_MODEL, 1e6],
    ['claude-sonnet-5.5', 1e6],
    ['claude-opus-5.9', 1e6],
    ['claude-haiku-4.5', 200e3],
    ['anthropic/claude-opus-4.1', 200e3], // older than any the table has: no guess by a newer one
    ['openai/gpt-6.9-astra', 1050e3],
    ['claude-sonnet-5.5-32k', 32e3],
    ['opus[1m]', 1e6],
    ['claude-sonnet-4-1m', 1e6],
    ['local/qwen-32k', 32e3],
    ['llama3:128k', 128e3],
    ['mistral-64k-instruct', 64e3],
    ['openai/gpt-5.1', 400e3],
    ['gpt-5-codex', 400e3],
    ['google/gemini-3-pro', 1048576],
    ['x-ai/grok-4', 256e3],
    ['x-ai/grok-4.1-fast', 2e6],
  ] as const)
    assert.equal(ctxWindow(m), n, m)
})

test("ctxWindow (C3): models.dev's snapshot by its id, or without a provider's prefix; one it lacks, by its name", () => {
  const [id, row] = Object.entries(MODELS.models as Record<string, { ctx: number }>).find(([, r]) => r.ctx !== 200e3)!
  assert.equal(ctxWindow(id), row.ctx, id)
  assert.equal(ctxWindow(`openrouter/${id}`), row.ctx, 'a provider prefix dropped')
  assert.ok(/^\d{4}-\d\d-\d\d$/.test(MODELS.date), 'dated')
  assert.deepEqual(['claude-opus-5-6', 'claude-sonnet-5-6', 'gpt-6.3-astra'].map(m => ctxWindow(m)), [1e6, 1e6, 1050e3], 'A88')
  assert.equal(ctxWindow('nobody/made-up-model-64k'), 64e3, 'unknown: the name rules')
  assert.equal(ctxWindow('made-up-model'), 200e3)
  // the script: a first party's chat model with a window, kept ids only, the first owner's row
  const dev = { anthropic: { models: { 'claude-x-1': { limit: { context: 1e6 }, reasoning: true, tool_call: true }, 'claude-emb': { type: 'embedding', limit: { context: 8e3 } }, 'other-1': { limit: { context: 5 } } } }, someone: { models: { 'claude-y': { limit: { context: 9 } } } } }
  assert.deepEqual(modelsOf(dev, '2026-12-18').models, { 'claude-x-1': { ctx: 1e6, reasoning: true, tools: true } })
})

test('C33: ctxSaid: the table or a size in the name, none for a guess by family; ctxSize: 200k, 1M', () => {
  const [id, row] = Object.entries(MODELS.models as Record<string, { ctx: number }>)[0]
  assert.equal(ctxSaid(id), row.ctx)
  assert.deepEqual([ctxSaid('opus[1m]'), ctxSaid('qwen-32k')], [1e6, 32e3])
  for (const m of ['some-model', 'opus', '', 'gpt-5-turbo-next']) assert.equal(ctxSaid(m), undefined, m)
  assert.equal(ctxWindow('some-model'), 200e3, 'the bots still count with 200k')
  assert.deepEqual([200000, 1000000, 1048576, 1050000, 2000000, 262144, 128000].map(ctxSize), ['200k', '1M', '1M', '1M', '2M', '262k', '128k'])
})
