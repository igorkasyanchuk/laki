// S113: what changed in a repo's extension since you last said yes, in words: the turn-on sheet's first part and laki
// widget what's (daemon/widgetSince.ts finds it)
import { isObj } from './small.ts'
import type { WidgetSince } from './types.ts'

// the keys of a widget.json that decide what it runs, reaches and answers to
const KEYS: [string, string][] = [
  ['fetch', 'Its fetch'], ['script', 'Its script'], ['source', 'Where its data comes from'], ['stream', 'Kept running'], ['every', 'How often it runs'],
  ['on', 'Events'], ['actions', 'Actions'], ['tools', 'Tools for agents'], ['net', 'Sites'], ['needs', 'What it needs'], ['settings', 'Settings'], ['state', 'Its own files'],
]
const short = (v: unknown) => (s => (s.length > 200 ? `${s.slice(0, 200)}…` : s))(typeof v === 'string' ? v : JSON.stringify(v) ?? 'none')
export function factsOf(was: Record<string, unknown>, now: Record<string, unknown>): string[] {
  return KEYS.flatMap(([k, what]) => {
    const [a, b] = [was[k], now[k]]
    if (JSON.stringify(a) === JSON.stringify(b)) return []
    if ((isObj(a) || a === undefined) && (isObj(b) || b === undefined)) {
      const [x, y] = [a ?? {}, b ?? {}]
      // a gate is an action's: said, as it lets the extension hold a turn or a ship
      const said = (n: string, v: unknown) => `${n}${isObj(v) && v.gate !== undefined ? ` (a gate: ${short(v.gate)})` : ''}`
      const parts = [
        ...Object.keys(y).filter(n => !(n in x)).map(n => `${said(n, y[n])} added`), ...Object.keys(x).filter(n => !(n in y)).map(n => `${said(n, x[n])} gone`),
        ...Object.keys(y).filter(n => n in x && JSON.stringify(x[n]) !== JSON.stringify(y[n])).map(n => `${said(n, y[n])}: ${short(x[n])} → ${short(y[n])}`),
      ]
      return parts.length ? [`${what}: ${parts.join('; ')}`] : []
    }
    return [`${what}: ${short(a)} → ${short(b)}`]
  })
}
export function sinceSays(s: WidgetSince): string {
  const day = new Date(s.at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
  if (!s.files.length && !s.facts.length) return `Nothing changed in its files since you turned it on (${day}).`
  const line = (f: WidgetSince['files'][number]) => `${f.name}: ${f.state === 'changed' ? (f.diff ? 'changed' : 'changed (its whole text is below)') : f.state}`
  return [`Since you turned it on (${day}):`, ...(s.facts.length ? [s.facts.map(f => `- ${f}`).join('\n')] : []), ...(s.files.length ? [s.files.map(f => `- ${line(f)}`).join('\n')] : []), ...s.files.flatMap(f => (f.diff ? [`${f.name}\n${f.diff}`] : []))].join('\n\n')
}
