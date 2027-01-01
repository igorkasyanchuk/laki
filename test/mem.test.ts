// npm run mem's comparison (scripts/mem.ts): 10% over its budget allowed, past it fails, a missing budget asks for --write
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { median, memCheck } from '../scripts/mem.ts'
import { memChange, memRuns, type MemRun } from '../scripts/memBig.ts'

test('memCheck: within 10% passes, over fails, a missing budget is named', () => {
  const budget = { daemon: 100, renderer: 200, ptyhost: 50 }
  assert.deepEqual(memCheck({ daemon: 110, renderer: 150, ptyhost: 55 }, budget), { over: [], missing: [] }, 'exactly 10% over: in')
  assert.deepEqual(memCheck({ daemon: 110.1, renderer: 221, ptyhost: 50 }, budget), { over: ['daemon', 'renderer'], missing: [] })
  assert.deepEqual(memCheck({ daemon: 1, renderer: 1, ptyhost: 1 }, undefined), { over: [], missing: ['daemon', 'renderer', 'ptyhost'] })
  assert.deepEqual(memCheck({ daemon: 999, renderer: 1, ptyhost: 1 }, { renderer: 2, ptyhost: 0 }), { over: [], missing: ['daemon', 'ptyhost'] }, "no budget isn't over it")
  assert.equal(median([5, 1, 3]), 3)
  assert.equal(median([4, 1, 3, 2]), 2.5)
})

test('E45: the big world has a budget of its own; what moved since the version before, per world', () => {
  assert.deepEqual(memCheck({ daemon: 250, renderer: 500, ptyhost: 200 }, { daemon: 220, renderer: 400, ptyhost: 190 }), { over: ['daemon', 'renderer'], missing: [] })
  const run = (version: string, at: number, world: 'small' | 'big', daemon: number): MemRun => ({ version, sha: 'abc', at, world, mb: { daemon, renderer: 200 } })
  const old = [run('0.120.0', 1, 'small', 100), run('0.121.0', 2, 'small', 120), run('0.121.0', 3, 'big', 300)]
  assert.equal(memChange(run('0.122.0', 4, 'small', 132), []), '', 'the first run ever')
  assert.equal(memChange(run('0.122.0', 4, 'small', 132), old), 'memory since 0.121.0: daemon 120 to 132 MB (+10%), renderer 200 to 200 MB (+0%)')
  assert.equal(memChange(run('0.122.0', 4, 'big', 270), old), 'memory since 0.121.0, the big world: daemon 300 to 270 MB (-10%), renderer 200 to 200 MB (+0%)')
  assert.equal(memChange(run('0.121.0', 9, 'big', 1), old), '', 'the same version again: none before it')
  assert.deepEqual(memRuns(`${JSON.stringify(old[0])}\n{"version":"0.1`), [old[0]], 'a torn line left out')
})
