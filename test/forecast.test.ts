// shared/forecast.ts: a plan limit's minutes until 100% from its last readings (test:fast)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FORECAST_KEEP, forecast, keep } from '../src/shared/forecast.ts'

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

test('keep: only a new reading, the newest six', () => {
  let rs = keep([], { at: 1, used: 1 })
  rs = keep(rs, { at: 1, used: 1 })
  assert.equal(rs.length, 1)
  for (let i = 2; i < 12; i++) rs = keep(rs, { at: i, used: i })
  assert.equal(rs.length, FORECAST_KEEP)
  assert.equal(rs[rs.length - 1].at, 11)
})

test('withForecast: each account and window its own readings; left on the window once it has a pace', async () => {
  const { withForecast } = await import('../src/daemon/usage.ts')
  const t0 = 3_000_000
  const row = (at: number, used: number, account = 'a') => ({ agent: 'claude', account, at, windows: [{ label: '5h', used }] })
  assert.equal(withForecast([row(t0, 40)], t0)[0].windows[0].left, undefined, 'one reading')
  const [a, b] = withForecast([row(t0 + 10 * M, 50), row(t0 + 10 * M, 90, 'b')], t0 + 10 * M)
  assert.equal(a.windows[0].left, 50)
  assert.equal(b.windows[0].left, undefined, "another account's first reading")
})
