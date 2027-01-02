// shared/forecast.ts: a plan limit's minutes until 100% when that comes before its reset, and its pace (test:fast)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FORECAST_GAP, FORECAST_KEEP, forecast, keep, paceText } from '../src/shared/forecast.ts'

const M = 60_000
const H = 60 * M
const WEEK = 7 * 24 * 60
// one reading of a window: gone minutes of its mins passed at NOW
const NOW = 1_000 * H
const at = (used: number, mins: number, gone: number, ago = 0) => ({ at: NOW - ago * M, used, resets: NOW + (mins - gone) * M })

test('R380 forecast: a week at 41% with 90.5 h to go, 28 to 41 in 6 minutes: it lasts, 5% in reserve; never "~22 min left"', () => {
  const gone = WEEK - 90.5 * 60
  const rs = [at(28, WEEK, gone, 6), at(33, WEEK, gone, 3), at(41, WEEK, gone)]
  assert.equal(forecast(rs, WEEK, NOW), undefined)
  assert.equal(paceText({ ...rs[2], mins: WEEK }, NOW), '5% in reserve')
  // the same over 20 minutes: a week has no recent pace
  assert.equal(forecast([at(28, WEEK, gone, 20), at(33, WEEK, gone, 10), at(41, WEEK, gone)], WEEK, NOW), undefined)
})

test('R380 forecast: the whole window’s pace, only when it runs out before the reset', () => {
  const week = [at(90, WEEK, WEEK / 2)]
  assert.equal(forecast(week, WEEK, NOW), 560) // 90% in 84 h: the rest in 9 h 20
  assert.equal(paceText({ ...week[0], mins: WEEK }, NOW), '40% in deficit')
  assert.equal(forecast([at(23, 300, 251)], 300, NOW), undefined)
  assert.equal(forecast([at(80, 300, 180)], 300, NOW), 45)
  assert.equal(paceText({ ...at(51, 300, 150), mins: 300 }, NOW), 'On pace')
  // too early, nothing used, all of it, no length, no reset, a reset gone by
  assert.equal(forecast([at(1, WEEK, WEEK * 0.009)], WEEK, NOW), undefined)
  assert.equal(forecast([at(30, 300, 8)], 300, NOW), undefined)
  assert.equal(paceText({ ...at(30, 300, 8), mins: 300 }, NOW), undefined)
  assert.equal(forecast([at(0, 300, 200)], 300, NOW), undefined)
  assert.equal(forecast([at(100, 300, 200)], 300, NOW), undefined)
  assert.equal(forecast([at(80, 300, 180)], undefined, NOW), undefined)
  assert.equal(forecast([{ at: NOW, used: 80 }], 300, NOW), undefined)
  assert.equal(forecast([{ at: NOW - H, used: 80, resets: NOW - M }], 300, NOW), undefined)
  assert.equal(forecast([], 300, NOW), undefined)
})

test('R380 forecast: a 5-hour window takes its recent pace when it is faster: 3 readings over 15 minutes', () => {
  const r = (used: number, ago: number) => at(used, 300, 100, ago)
  assert.equal(forecast([r(30, 16), r(40, 8), r(50, 0)], 300, NOW), 40) // 1.25% a minute, 50 to go; the window's own: 100
  assert.equal(forecast([r(30, 16), r(50, 0)], 300, NOW), 100, '2 readings')
  assert.equal(forecast([r(30, 10), r(40, 5), r(50, 0)], 300, NOW), 100, '10 minutes')
  assert.equal(forecast([r(49, 40), r(49, 20), r(50, 0)], 300, NOW), 100, 'slower than the window’s')
  assert.equal(forecast([r(30, 21), r(40, 13), r(50, 5)], 300, NOW), 35, 'the time since the last reading counts')
  // a reset between them starts it over: used fell, or its resets time moved on
  assert.equal(forecast([{ ...r(20, 30), resets: NOW - 20 * M }, r(40, 8), r(50, 0)], 300, NOW), 100)
  assert.equal(forecast([r(90, 30), r(40, 8), r(50, 0)], 300, NOW), 100)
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

test('withForecast: each account and window its own readings; left on the window that runs out before its reset', async () => {
  const { withForecast } = await import('../src/daemon/usage.ts')
  const row = (used: number, ago: number, account = 'a', source?: 'own' | 'endpoint') => ({ agent: 'claude', account, ...(source && { source }), at: NOW - ago * M, windows: [{ label: '5-hour', mins: 300, used, resets: NOW + 200 * M }] })
  const left = (x: ReturnType<typeof row>, now: number) => withForecast([x], now)[0].windows[0].left
  left(row(30, 16), NOW - 16 * M), left(row(40, 8), NOW - 8 * M)
  assert.equal(left(row(50, 0), NOW), 40)
  assert.equal(left(row(50, 0, 'b'), NOW), 100, "another account's first reading: the window's pace")
  // the status line's and the endpoint's are two series: a switch between them is no pace
  left(row(30, 16, 'c', 'endpoint'), NOW - 16 * M), left(row(40, 8, 'c', 'endpoint'), NOW - 8 * M)
  assert.equal(left(row(50, 0, 'c', 'own'), NOW), 100)
  assert.equal(withForecast([{ agent: 'x', at: NOW, windows: [{ label: 'Extra', used: 80 }] }], NOW)[0].windows[0].left, undefined)
})
