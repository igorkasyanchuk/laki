// U345: a line comment typed in a diff and not sent yet (the full review's, the side panel's Changes), kept by workspace,
// path, side, line and the range's first line while the window is open: another line, a drag or Esc closes its box and
// loses nothing. The newest 50 stay. ponytail: in memory, a window reload loses them (keptMap.ts if they should outlive one)
export type LineAt = { ws: string; path: string; side: 'LEFT' | 'RIGHT'; line: number; from?: number }
export type LineDraft = LineAt & { text: string }
const MAX = 50
const all = new Map<string, LineDraft>()
const keyOf = (a: LineAt) => [a.ws, a.path, a.side, a.line, a.from ?? ''].join('\0')
export const lineAt = (ws: string, path: string, l: { old?: number; new?: number }, from?: number): LineAt => ({ ws, path, side: l.new === undefined ? 'LEFT' : 'RIGHT', line: (l.new ?? l.old)!, ...(from !== undefined && { from }) })
export const lineDraft = (a: LineAt) => all.get(keyOf(a))?.text ?? ''
export function lineDraftSet(a: LineAt, text: string) {
  all.delete(keyOf(a)) // typed in now: the newest
  if (text.trim()) all.set(keyOf(a), { ...a, text })
  if (all.size > MAX) all.delete(all.keys().next().value!)
}
export const lineDrafts = (ws: string, path: string) => [...all.values()].filter(d => d.ws === ws && d.path === path)
