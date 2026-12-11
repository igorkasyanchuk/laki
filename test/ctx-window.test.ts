// R17: a model's context window by its name (shared/ctxWindow.ts): a bot's Fresh chat at its %
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ctxWindow } from '../src/shared/ctxWindow.ts'

test('ctxWindow: [1m] and 1M, a size its name says, by family, else 200k', () => {
  for (const [m, n] of [
    ['', 200e3],
    ['anthropic/claude-sonnet-5.5', 200e3],
    ['opus[1m]', 1e6],
    ['claude-sonnet-4-1m', 1e6],
    ['local/qwen-32k', 32e3],
    ['llama3:128k', 128e3],
    ['mistral-64k-instruct', 64e3],
    ['openai/gpt-5.1', 400e3],
    ['gpt-5-codex', 400e3],
    ['google/gemini-3-pro', 1e6],
    ['x-ai/grok-4', 256e3],
    ['x-ai/grok-4.1-fast', 2e6],
  ] as const)
    assert.equal(ctxWindow(m), n, m)
})
