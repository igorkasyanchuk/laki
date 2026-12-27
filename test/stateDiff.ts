// E46: what a state.json lost between two Lakis (state-compat.test.ts): each key or list item of `was` that `now` hasn't,
// by its path; items are matched by their id, those with none by their place. A key added or a value changed is no loss
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const idOf = (v: unknown) => (isObj(v) && typeof v.id === 'string' ? v.id : undefined)
export function lost(was: unknown, now: unknown, at = ''): string[] {
  if (Array.isArray(was)) {
    if (!Array.isArray(now)) return [at]
    return was.flatMap((x, i) => {
      const id = idOf(x)
      const y = id ? now.find(z => idOf(z) === id) : now[i]
      return y === undefined ? [`${at}[${id ?? i}]`] : lost(x, y, `${at}[${id ?? i}]`)
    })
  }
  if (!isObj(was)) return []
  if (!isObj(now)) return [at]
  return Object.entries(was).flatMap(([k, v]) => {
    const p = at ? `${at}.${k}` : k
    return v === undefined || v === null ? [] : k in now ? lost(v, now[k], p) : [p]
  })
}
