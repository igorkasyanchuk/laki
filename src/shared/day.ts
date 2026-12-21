// U90: a day as this Mac's calendar has it (local time, YYYY-MM-DD), for the Usage page and `laki usage`: the key of
// a time, n days before a day (by the calendar: a DST day, 23 or 25 hours, is still one), and how long till the next
// local midnight (the page's Today moves on then). Pure: test/usage.test.ts
export const dayKey = (t: Date) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
export const daysBefore = (k: string, n: number) => (([y, m, d]) => dayKey(new Date(y, m - 1, d - n)))(k.split('-').map(Number))
export const toMidnight = (t: Date) => new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1).getTime() - t.getTime()
