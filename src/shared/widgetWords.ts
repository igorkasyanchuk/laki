// F268: what the window asks of an extension's widget.json at every render and key press, out of widgetSchema.ts (which
// has the whole UI kit's table with it)
import type { WidgetWhen } from './types.ts'

const CODES: Record<string, string> = { Space: 'Space', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`' }
// a key press as normKey writes it (letters, digits and punctuation by their place: Alt changes what they type on a Mac)
export function pressOf(e: { metaKey: boolean; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; key: string; code: string }) {
  const k = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : /^Digit\d$/.test(e.code) ? e.code.slice(5) : (CODES[e.code] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key))
  return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Cmd', k].filter(Boolean).join('+')
}
// a glob over a path in the workspace: * (not /), ** (any folders), ?; one without / matches the file's name
export const globMatch = (glob: string, path: string) => globTest(glob)(path)
// the same, compiled once for many paths (the full review's filter)
export function globTest(glob: string) {
  const re = new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\//g, '\0').replace(/\*\*/g, '\x01').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\0/g, '(?:.*/)?').replace(/\x01/g, '.*')}$`)
  return (path: string) => re.test(glob.includes('/') ? path : (path.split('/').pop() ?? path))
}
// does the selected workspace (none: undefined) meet it: a project by id or name, a branch by glob (globMatch), a PR or
// none, an agent tab running, waiting, or idle (one there, none at work or asking). No when: always
export function whenOk(when: WidgetWhen | undefined, ws: { project: string; branch?: string; pr?: unknown } | undefined, o: { projectName?: string; agents?: string[] } = {}): boolean {
  if (!when) return true
  if (!ws) return false
  if (when.project !== undefined && when.project !== ws.project && when.project.toLowerCase() !== o.projectName?.toLowerCase()) return false
  if (when.branch !== undefined && !globMatch(when.branch, ws.branch ?? '')) return false
  if (when.pr !== undefined && when.pr !== !!ws.pr) return false
  const a = o.agents ?? []
  if (when.agent === 'idle') return a.length > 0 && !a.some(s => s === 'running' || s === 'waiting')
  return when.agent === undefined || a.includes(when.agent)
}
// U353: a store's value on one line, its start when it's long (cut: there's more to open)
export const storeLine = (v: unknown, most = 120): { text: string; cut: boolean } => (t => (t.length > most ? { text: `${t.slice(0, most).replace(/[\ud800-\udbff]$/, '')}…`, cut: true } : { text: t, cut: false }))(JSON.stringify(v) ?? '')
