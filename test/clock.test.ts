// clock.ts: one hour style (Settings › Appearance › Time over the Mac's 24-hour switch over the language's) and the
// week's first day (the Mac's AppleFirstWeekday; unknown: Monday)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clock, clockPrefs, dayClock, hc, weekdayOfApple, weekStart } from '../src/renderer/src/clock.ts'

test("clock: Settings' Time over the Mac's, the Mac's over the language's; seconds; the week's first day", () => {
  const t = new Date(2026, 11, 4, 15, 5, 9).getTime()
  const words = (s: string) => s.replace(/\s/g, ' ') // a narrow space before PM in some ICU versions
  clockPrefs({ pref: undefined, sys: 'h23' })
  assert.equal(clock(t), '15:05', "the Mac's 24-hour time")
  assert.equal(clock(t, { seconds: true }), '15:05:09')
  clockPrefs({ pref: '12' })
  assert.match(words(clock(t)), /^3:05 PM$/, "Settings' 12-hour over the Mac's")
  assert.deepEqual(hc(), { hourCycle: 'h12' })
  clockPrefs({ pref: '24', sys: 'h12' })
  assert.equal(clock(t), '15:05', "Settings' 24-hour over the Mac's 12")
  assert.match(dayClock(t), /Fri/); assert.match(dayClock(t), /Dec/); assert.match(dayClock(t), /\b4\b.*15:05|15:05/)
  clockPrefs({ pref: 'nonsense', sys: 'nonsense' })
  assert.deepEqual(hc(), {}, "neither: the language's own")
  // AppleFirstWeekday (gregorian: 1 Sunday … 7 Saturday) to a JS weekday; unknown: Monday
  assert.deepEqual([1, 2, 7, 0, 8, 'x', undefined].map(weekdayOfApple), [0, 1, 6, undefined, undefined, undefined, undefined])
  clockPrefs({ week: weekdayOfApple(1) })
  assert.equal(weekStart(), 0)
  clockPrefs({ week: undefined })
  assert.equal(weekStart(), 1)
})
