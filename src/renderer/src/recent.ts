// U41: what you could undo, and the errors you may have missed, after their toast is gone: useToasts (AppParts.tsx)
// adds each here, ⌘K › Recent actions (RecentActions.tsx) shows them. This window's memory alone: a reload empties it.
// The list is pure (recentAdd, recentOf: test/units-more.test.ts); the store under it is the window's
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

let list: Recent[] = []
const subs = new Set<() => void>()
const put = (l: Recent[]) => ((list = l), subs.forEach(f => f()))
export const recent = {
  get: () => list,
  sub: (f: () => void) => (subs.add(f), () => void subs.delete(f)),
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
