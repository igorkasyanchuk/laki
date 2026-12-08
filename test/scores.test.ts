// shared/scores.ts: the Usage page's Models, Done checks and merges summed by day, then by the page's range
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { median, type Outcome, scoreDays, scoresOf } from '../src/shared/scores.ts'

test('scoreDays and scoresOf: first try, retries, merges and the middle cost, by project, agent and model', () => {
  const day1 = new Date(2026, 11, 1, 10).getTime()
  const day2 = new Date(2026, 11, 2, 23, 59).getTime()
  const o = (at: number, x: Partial<Outcome>): Outcome => ({ at, project: 'shop', agent: 'claude', model: 'opus', ...x })
  const list = [
    o(day1, { pass: true, retries: 0 }),
    o(day1, { pass: true, retries: 2 }),
    o(day2, { pass: false, retries: 4 }), // over
    o(day2, { pass: true }), // no retries said: a first try
    o(day1, { cost: 3 }),
    o(day2, { cost: 1 }),
    o(day2, {}), // merged, no price
    o(day1, { agent: 'codex', model: 'gpt-5', pass: true, retries: 1 }),
    o(day1, { project: 'blog', pass: true, retries: 0 }),
  ]
  const days = scoreDays(list)
  assert.deepEqual([...new Set(days.map(d => d.day))], ['2026-12-01', '2026-12-02'], "this Mac's days, padded as usageDays' rows")
  const opus1 = days.find(d => d.day === '2026-12-01' && d.project === 'shop' && d.agent === 'claude')!
  assert.deepEqual({ ...opus1 }, { day: '2026-12-01', project: 'shop', agent: 'claude', model: 'opus', runs: 2, first: 1, retries: 2, merged: 1, costs: [3] })

  const all = scoresOf(days)
  const shop = all.find(s => s.project === 'shop' && s.agent === 'claude')!
  assert.deepEqual(shop, { project: 'shop', agent: 'claude', model: 'opus', runs: 4, first: 0.5, retries: 1.5, merged: 3, cost: 2 })
  assert.deepEqual(all.find(s => s.agent === 'codex'), { project: 'shop', agent: 'codex', model: 'gpt-5', runs: 1, first: 0, retries: 1, merged: 0 })
  assert.equal(all.find(s => s.project === 'blog')!.first, 1)
  assert.equal(all.length, 3)

  // one day only (the page's range): its rows alone
  assert.deepEqual(scoresOf(days.filter(d => d.day === '2026-12-02' && d.agent === 'claude')), [{ project: 'shop', agent: 'claude', model: 'opus', runs: 2, first: 0.5, retries: 2, merged: 2, cost: 1 }])
  // merges only: no check shares, nothing divided by none
  assert.deepEqual(scoresOf(scoreDays([o(day1, { cost: 5 })])), [{ project: 'shop', agent: 'claude', model: 'opus', runs: 0, merged: 1, cost: 5 }])
  assert.deepEqual(scoresOf([]), [])
  assert.equal(median([4, 1, 3]), 3)
  assert.equal(median([]), undefined)
})
