// shared/workflow.ts pastRuns, budgetFix: a workflow's last runs' median and most (time, cost), and a budget under the
// median's fix (twice it, rounded up). test:fast: no daemon
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { budgetFix, PAST_RUNS, pastRuns, pausedFlows } from '../src/shared/workflow.ts'

const M = 60_000
const run = (ms: number, cost?: number, unknown?: true) => ({ at: 0, status: 'done' as const, ms, ...(cost !== undefined && { cost }), ...(unknown && { unknown }) })

test('pastRuns: the last ten, the median and most of time and cost; an unpriced run left out of cost and counted', () => {
  assert.equal(pastRuns([]), undefined)
  assert.deepEqual(pastRuns([run(10 * M, 0.2), run(30 * M, 1.1), run(20 * M, 0.4)]), { n: 3, ms: 20 * M, msMax: 30 * M, cost: 0.4, costMax: 1.1 })
  // an even count: the middle two's mean; an unknown one: in time, not in cost
  assert.deepEqual(pastRuns([run(10 * M, 1), run(20 * M, 3), run(40 * M, 9, true), run(30 * M, 2)]), { n: 4, ms: 25 * M, msMax: 40 * M, cost: 2, costMax: 3, unknown: 1 })
  // none spent: no cost
  assert.deepEqual(pastRuns([run(M), run(3 * M)]), { n: 2, ms: 2 * M, msMax: 3 * M })
  // only the last PAST_RUNS
  const many = [...Array.from({ length: 5 }, () => run(100 * M, 50)), ...Array.from({ length: PAST_RUNS }, () => run(M, 0.1))]
  assert.deepEqual(pastRuns(many), { n: PAST_RUNS, ms: M, msMax: M, cost: 0.1, costMax: 0.1 })
})

test('budgetFix: a part under the median goes to twice it, rounded up; one that fits, or none, stays', () => {
  const past = { n: 3, ms: 20 * M, msMax: 30 * M, cost: 0.43, costMax: 1.1 }
  assert.deepEqual(budgetFix({ ms: 15 * M, usd: 0.3 }, past), { ms: 40 * M, usd: 0.9 })
  assert.deepEqual(budgetFix({ ms: 60 * M, usd: 0.3 }, past), { ms: 60 * M, usd: 0.9 }, 'its time fits: kept')
  assert.deepEqual(budgetFix({ ms: 7 * M }, { n: 1, ms: 8.5 * M, msMax: 9 * M }), { ms: 20 * M }, '17 min up to 20')
  assert.deepEqual(budgetFix({ usd: 5 }, { ...past, cost: 6.2 }), { usd: 13 }, 'past $10: a whole dollar')
  assert.equal(budgetFix({ ms: 60 * M, usd: 5 }, past), undefined)
  assert.equal(budgetFix(undefined, past), undefined)
  assert.equal(budgetFix({ usd: 0.1 }, { n: 2, ms: M, msMax: M }), undefined, 'no cost known')
})

test("pausedFlows: Needs you's cards, the workflows their failed runs paused (newest first); not one you paused; gone once it's on", () => {
  const st = (paused?: object) => ({ total: 5, recent: [], fails: 5, ...(paused && { paused }) }) as any
  const stats = {
    'yours::flaky': st({ at: 1, why: '5 failed runs in a row', auto: true, name: 'Flaky', run: 'r1' }),
    'project:p1:ci': st({ at: 2, why: '5 failed runs in a row', auto: true, name: 'CI' }),
    'yours::mine': st({ at: 3, why: 'you paused it' }),
    'yours::fine': st(),
  }
  assert.deepEqual(pausedFlows(stats), [
    { id: 'ci', source: 'project', project: 'p1', name: 'CI', why: '5 failed runs in a row', at: 2 },
    { id: 'flaky', source: 'yours', name: 'Flaky', why: '5 failed runs in a row', at: 1, run: 'r1' },
  ])
  delete stats['yours::flaky'].paused // flowPause on
  assert.deepEqual(pausedFlows(stats).map(f => f.id), ['ci'])
  assert.deepEqual(pausedFlows(undefined), [])
})
