// shared/forecast.ts: a plan limit's minutes until 100% from its last readings (test:fast)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FORECAST_GAP, FORECAST_KEEP, forecast, keep } from '../src/shared/forecast.ts'

const M = 60_000
test('forecast: the pace of its readings, minutes until 100%; none with one reading, no pace or a reset first', () => {
  const t0 = 1_000_000
  // 10% in 10 minutes: 1% a minute, 50% left: 50 minutes from the last reading
  assert.equal(forecast([{ at: t0, used: 40 }, { at: t0 + 10 * M, used: 50 }], t0 + 10 * M), 50)
  // time since the last reading counts
  assert.equal(forecast([{ at: t0, used: 40 }, { at: t0 + 10 * M, used: 50 }], t0 + 15 * M), 45)
  assert.equal(forecast([{ at: t0, used: 40 }], t0), undefined, 'one reading')
  assert.equal(forecast([{ at: t0, used: 40 }, { at: t0 + 10 * M, used: 40 }], t0 + 10 * M), undefined, 'no pace')
  assert.equal(forecast([{ at: t0, used: 40, resets: t0 + 20 * M }, { at: t0 + 10 * M, used: 50, resets: t0 + 20 * M }], t0 + 10 * M), undefined, 'it resets in 10, before the 50 it needs')
  assert.equal(forecast([{ at: t0, used: 40, resets: t0 + 90 * M }, { at: t0 + 10 * M, used: 50, resets: t0 + 90 * M }], t0 + 10 * M), 50, 'resets later: counts')
})

test('forecast: a reset between readings starts it over', () => {
  const t0 = 2_000_000
  const rs = [
    { at: t0, used: 80, resets: t0 + 5 * M },
    { at: t0 + 4 * M, used: 95, resets: t0 + 5 * M },
    { at: t0 + 10 * M, used: 2, resets: t0 + 300 * M }, // reset: used dropped, a new resets time
    { at: t0 + 20 * M, used: 12, resets: t0 + 300 * M },
  ]
  assert.equal(forecast(rs, t0 + 20 * M), 88) // 1% a minute since the reset, 88 left
  assert.equal(forecast(rs.slice(0, 3), t0 + 10 * M), undefined, 'one reading since the reset')
})

test('keep: only a new reading, the newest six, FORECAST_GAP apart but the newest', () => {
  let rs = keep([], { at: 1, used: 1 })
  rs = keep(rs, { at: 1, used: 1 })
  assert.equal(rs.length, 1)
  for (let i = 2; i < 12; i++) rs = keep(rs, { at: i * FORECAST_GAP, used: i })
  assert.equal(rs.length, FORECAST_KEEP)
  assert.equal(rs[rs.length - 1].at, 11 * FORECAST_GAP)
  // the status line every 10 s: the newest moves on in the last one's place till it's past the gap
  const t0 = 4_000_000
  let busy = [{ at: t0, used: 79 }]
  for (let s = 10; s <= 60; s += 10) busy = keep(busy, { at: t0 + s * 1000, used: s < 50 ? 79 : 80 })
  assert.deepEqual(busy, [{ at: t0, used: 79 }, { at: t0 + 60_000, used: 80 }])
  assert.equal(keep(busy, { at: t0 + 70_000, used: 3 }).length, 3, 'a drop (a reset) is always kept')
})

test('forecast: a week at 80% that read 79 a minute ago is no "~6 min left"; readings under 5 minutes give none', () => {
  const t0 = 5_000_000
  assert.equal(forecast([{ at: t0, used: 79 }, { at: t0 + M, used: 80 }], t0 + M), undefined)
  assert.equal(forecast([{ at: t0, used: 79 }, { at: t0 + 4 * M, used: 83 }], t0 + 4 * M), undefined)
  assert.equal(forecast([{ at: t0, used: 79 }, { at: t0 + 5 * M, used: 84 }], t0 + 5 * M), 16)
})

test('withForecast: each account and window its own readings; left on the window once it has a pace', async () => {
  const { withForecast } = await import('../src/daemon/usage.ts')
  const t0 = 3_000_000
  const row = (at: number, used: number, account = 'a') => ({ agent: 'claude', account, at, windows: [{ label: '5h', used }] })
  assert.equal(withForecast([row(t0, 40)], t0)[0].windows[0].left, undefined, 'one reading')
  const [a, b] = withForecast([row(t0 + 10 * M, 50), row(t0 + 10 * M, 90, 'b')], t0 + 10 * M)
  assert.equal(a.windows[0].left, 50)
  assert.equal(b.windows[0].left, undefined, "another account's first reading")
  // the status line's week and the endpoint's are two series: a switch between them is no pace
  const src = (at: number, used: number, source: 'own' | 'endpoint') => ({ agent: 'claude', account: 'c', source, at, windows: [{ label: 'Weekly', used }] })
  withForecast([src(t0, 70, 'endpoint')], t0)
  assert.equal(withForecast([src(t0 + 10 * M, 95, 'own')], t0 + 10 * M)[0].windows[0].left, undefined)
})
