// U302: what you typed and haven't sent or saved yet, kept past a window reload (a workflow's edits, notes on a file, the
// message in Review's agent pane): a Map written through to localStorage, the newest `max`, a value of `maxBytes` at most
// (a bigger one stays in this window's memory). Another window's write is read as a page asks (its storage event). A list
// that isn't one, or can't be read, is empty. back(k): it came from storage, not set in this window yet
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
const local = (): Store | undefined => {
  try {
    return globalThis.localStorage
  } catch {
    return undefined // a page with none
  }
}
export function keptMap<V>(key: string, { max = 20, maxBytes = 200_000, ok = () => true, store = local() }: { max?: number; maxBytes?: number; ok?: (v: unknown) => boolean; store?: Store } = {}) {
  const big = new Map<string, V>()
  const mine = new Set<string>()
  let list: Map<string, V> | undefined
  const read = () => {
    if (list) return list
    let l: unknown
    try {
      l = JSON.parse(store?.getItem(key) ?? '[]')
    } catch {
      l = [] // cut or edited by hand: none
    }
    return (list = new Map((Array.isArray(l) ? l : []).filter((x): x is [string, V] => Array.isArray(x) && typeof x[0] === 'string' && x[1] != null && ok(x[1]))))
  }
  const write = (l: Map<string, V>) => {
    while (l.size > max) l.delete(l.keys().next().value!)
    list = l
    if (!l.size) return store?.removeItem(key)
    for (const keep = [...l]; keep.length; keep.shift())
      try {
        return store?.setItem(key, JSON.stringify(keep))
      } catch {} // the window's storage is full: without the oldest; all of them stay in memory
  }
  globalThis.window?.addEventListener?.('storage', e => (e.key === key || e.key === null) && (list = undefined))
  return {
    get: (k: string): V | undefined => big.get(k) ?? read().get(k),
    has: (k: string) => big.has(k) || read().has(k),
    back: (k: string) => !mine.has(k) && read().has(k),
    set(k: string, v: V) {
      mine.add(k)
      const l = read()
      const had = l.delete(k) // set again: the newest
      if (JSON.stringify(v).length > maxBytes) return big.set(k, v), void (had && write(l))
      big.delete(k)
      write(l.set(k, v))
    },
    delete(k: string) {
      mine.add(k)
      big.delete(k)
      const l = read()
      if (l.delete(k)) write(l)
    },
  }
}
