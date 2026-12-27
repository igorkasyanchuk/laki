// U41: what you could undo, and the errors you may have missed, after their toast is gone: useToasts (AppParts.tsx)
// adds each here, ⌘K › Recent actions (RecentActions.tsx) shows them. This window's alone: a reload keeps the errors
// (sessionStorage, their words only), never an Undo (U53).
// The list is pure (recentAdd, recentOf: test/units-more.test.ts); the store under it is the window's
// undo: gives back its promise, which fails if it does (never `void call(…)`): else ⌘Z says Undone, and its next press goes on to
// what was done before
export type Recent = { id: number; at: number; text: string; undo?: () => unknown; undone?: true; busy?: true; err?: true /* an error's toast, to read again */; why?: string /* its Undo was refused */ }
export const RECENT_MAX = 20
export const RECENT_MS = 30 * 60_000
export const recentOf = (l: Recent[], now = Date.now()) => l.filter(x => now - x.at < RECENT_MS).slice(-RECENT_MAX)
// a toast worth keeping: one with an Undo (another button's label is no undo), or an error. The same error again: once
export function recentAdd(l: Recent[], t: { id: number; at: number; text: string; undo?: () => unknown; label?: string; err?: boolean }): Recent[] {
  const undo = t.label === undefined || t.label === 'Undo' ? t.undo : undefined
  if (!undo && !t.err) return l
  return recentOf([...l.filter(x => undo || x.undo || x.text !== t.text), { id: t.id, at: t.at, text: t.text, ...(undo ? { undo } : { err: true as const }) }], t.at)
}

// U179: ⌘Z's: the newest action still to undo, at most 2 minutes old
export const UNDO_MS = 2 * 60_000
export const lastUndo = (l: Recent[], now = Date.now()) => l.findLast(x => !!x.undo && !x.undone && !x.busy && now - x.at <= UNDO_MS)

export type RecentShow = 'all' | 'err' | 'undo'
export const recentShown = (l: Recent[], show: RecentShow) => l.filter(x => show === 'all' || (show === 'err' ? x.err : !!x.undo))
// the errors as a reload gets them back: their own ids (below 0: a toast's are above)
export const recentKept = (l: Recent[]) => JSON.stringify(l.flatMap(x => (x.err ? [{ at: x.at, text: x.text }] : [])))
export function recentBack(kept: string | null, now = Date.now()): Recent[] {
  try {
    const l: unknown = JSON.parse(kept ?? '[]')
    return recentOf((Array.isArray(l) ? l : []).flatMap((x, i) => (typeof x?.at === 'number' && typeof x.text === 'string' ? [{ id: -1 - i, at: x.at, text: x.text, err: true as const }] : [])), now)
  } catch {
    return []
  }
}
const KEY = 'laki.recent'
const kept = () => {
  try {
    return sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

let list: Recent[] = recentBack(kept())
const subs = new Set<() => void>()
const put = (l: Recent[]) => {
  list = l
  try {
    sessionStorage.setItem(KEY, recentKept(l))
  } catch {}
  subs.forEach(f => f())
}
export const recent = {
  get: () => list,
  sub: (f: () => void) => (subs.add(f), () => void subs.delete(f)),
  clear: () => put([]),
  add: (t: Parameters<typeof recentAdd>[1]) => put(recentAdd(list, t)),
  // the toast's Undo and the sheet's: once. Refused: why (in its row, and given back), and it may be tried again
  undo: async (id: number): Promise<string | undefined> => {
    const x = list.find(x => x.id === id)
    if (!x?.undo || x.undone || x.busy) return
    const set = (more: Partial<Recent>) => put(list.map(y => (y.id === id ? { ...y, busy: undefined, why: undefined, ...more } : y)))
    set({ busy: true })
    try {
      await x.undo()
      set({ undone: true })
    } catch (e) {
      const why = (e as Error).message
      set({ why })
      return why
    }
  },
}
