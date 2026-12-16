// times: one hour style for the whole app, Settings › Appearance › Time ('12', '24'; unset: the Mac's, main's
// AppleICUForce24HourTime and AppleICUForce12HourTime: hourCycle; neither: the language's), and the week's first day
// (the Mac's AppleFirstWeekday, 0 Sunday … 6 Saturday; unknown: Monday). main.tsx gives the Mac's, App.tsx the setting's.
// Its own module: main.tsx takes it in the first load without text.ts
let sysCycle: 'h12' | 'h23' | undefined
let pref: '12' | '24' | undefined
let firstDay = 1
export function clockPrefs(o: { pref?: unknown; sys?: unknown; week?: unknown }) {
  if ('pref' in o) pref = o.pref === '12' || o.pref === '24' ? o.pref : undefined
  if ('sys' in o) sysCycle = o.sys === 'h12' || o.sys === 'h23' ? o.sys : undefined
  if ('week' in o) firstDay = typeof o.week === 'number' && o.week >= 0 && o.week <= 6 ? Math.floor(o.week) : 1
}
// the hour cycle as toLocale*String's option: spread it into any options with an hour
export const hc = (): { hourCycle?: 'h12' | 'h23' } => (c => (c ? { hourCycle: c } : {}))(pref === '12' ? 'h12' : pref === '24' ? 'h23' : sysCycle)
// 3:05 PM or 15:05 (seconds: 3:05:09 PM); tz: as that zone's clock says it (a scheduled task's)
export const clock = (t: number | Date, o: { seconds?: boolean; tz?: string } = {}) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', ...(o.seconds && { second: '2-digit' }), ...(o.tz && { timeZone: o.tz }), ...hc() })
// Fri, 4 Dec, 3:05 PM
export const dayClock = (t: number | Date, tz?: string) => new Date(t).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', ...(tz && { timeZone: tz }), ...hc() })
// the week's first day, 0 Sunday … 6 Saturday; macOS's AppleFirstWeekday (gregorian: 1 Sunday … 7 Saturday) as one
export const weekStart = () => firstDay
export const weekdayOfApple = (n: unknown) => (typeof n === 'number' && n >= 1 && n <= 7 ? Math.floor(n) - 1 : undefined)
