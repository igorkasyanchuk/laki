// C4: Compact before the cache goes cold (daemon/warmCompact.ts warmDecide): a big idle Claude chat, its cache about to
// expire, nobody at it, the setting on: compact, once per answer. No daemon: in test:fast
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WARM_AHEAD, warmDecide } from '../src/daemon/warmCompact.ts'

test('warmDecide: warm, nothing; about to expire and idle, compact once; typing, a draft, codex, busy or the setting off, nothing', () => {
  const at = 1_000_000_000
  const base = { on: true, agent: 'claude', status: 'idle', used: 120_000, last: { at } }
  const soon = at + 5 * 60e3 - WARM_AHEAD + 10e3 // 1:50 before its 5 minutes are up
  assert.equal(warmDecide(at + 60e3, base), false, 'warm: far from expiring')
  assert.equal(warmDecide(soon, base), true, 'about to expire, idle: compact')
  assert.equal(warmDecide(soon, { ...base, done: at }), false, 'once: done for this answer already')
  assert.equal(warmDecide(at + 5 * 60e3 + 1, base), false, 'cold already: too late, Cache went cold says so')
  assert.equal(warmDecide(soon, { ...base, typedAt: soon - 30e3 }), false, 'a key in the last minute')
  assert.equal(warmDecide(soon, { ...base, typedAt: soon - 90e3 }), true, 'a key long ago')
  assert.equal(warmDecide(soon, { ...base, draft: 'half a thought' }), false, 'its box has a draft')
  assert.equal(warmDecide(soon, { ...base, on: false }), false, 'the setting off')
  assert.equal(warmDecide(soon, { ...base, agent: 'codex' }), false, 'never codex')
  assert.equal(warmDecide(soon, { ...base, status: 'running' }), false, 'at work')
  assert.equal(warmDecide(soon, { ...base, used: 10_000 }), false, 'small: nothing to save')
  const hour = { ...base, last: { at, hour: true as const } }
  assert.equal(warmDecide(soon, hour), false, "the hour's cache: not yet")
  assert.equal(warmDecide(at + 60 * 60e3 - 60e3, hour), true, 'a minute before its hour')
  // R87: one that can't run it now (over its spend cap, at its plan limit, a message queued, archived): it would run later, cold
  assert.equal(warmDecide(soon, { ...base, held: true }), false, 'held: no /compact')
  assert.equal(warmDecide(soon, { ...base, held: false }), true)
})
// R87: warmTick holds it for each of those (warmCompact.ts reads them off the tab, its runtime and its workspace)
test('warmTick: over its cap, at its limit, a queued message or an archived workspace: held', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../src/daemon/warmCompact.ts', import.meta.url), 'utf8')
  const line = src.split('\n').find(l => l.includes('const held ='))!
  for (const w of ['capOver(t.workspace)', 'rtOf(t.id).limit', 't.queue?.length', '?.archived']) assert.ok(line.includes(w), w)
  assert.match(src, /warmDecide\(now, \{ on: true, held,/)
})
