// F268: the UI kit (shared/widgetUi.ts, its styles) is loaded once, as the first extension or laki-ui block is drawn: most
// windows have none, and it's over 150 KB. useKit: undefined till it's there (what draws it waits, at its own size), drawn
// again as it comes; a load that failed says so, and the next one asked for tries again
import { useEffect, useSyncExternalStore } from 'react'

export type Kit = typeof import('./kitAll')
let got: Kit | { failed: string } | undefined
let loading: Promise<Kit | undefined> | undefined
const subs = new Set<() => void>()
const set = (x: typeof got) => ((got = x), subs.forEach(f => f()))
const ready = () => (got && 'uiHtml' in got ? got : undefined)
export function kitLoad(): Promise<Kit | undefined> {
  return (loading ??= import('./kitAll').then(
    k => (set(k), k),
    (e: Error) => ((loading = undefined), set({ failed: e.message }), undefined),
  ))
}
const on = (f: () => void) => (subs.add(f), () => void subs.delete(f))
export function useKit(want = true): { kit?: Kit; failed?: string } {
  const now = useSyncExternalStore(on, () => got)
  useEffect(() => {
    if (want && !ready()) void kitLoad()
  }, [want])
  return now && 'failed' in now ? { failed: now.failed } : { kit: now }
}
