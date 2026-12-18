// U74: an editor's undo and redo, pure: push the state before a change (the future goes), undo hands back the one
// before (now goes to the future), redo the one after (now back to the past); the oldest go past max. Workflows' editor
export type Undo<T> = { past: T[]; future: T[] }
export const undoNew = <T,>(): Undo<T> => ({ past: [], future: [] })
export const undoPush = <T,>(u: Undo<T>, was: T, max = 50): Undo<T> => ({ past: [...u.past, was].slice(-max), future: [] })
export const undoBack = <T,>(u: Undo<T>, now: T): [Undo<T>, T] | undefined => (u.past.length ? [{ past: u.past.slice(0, -1), future: [now, ...u.future] }, u.past.at(-1)!] : undefined)
export const undoRedo = <T,>(u: Undo<T>, now: T): [Undo<T>, T] | undefined => (u.future.length ? [{ past: [...u.past, now], future: u.future.slice(1) }, u.future[0]] : undefined)
