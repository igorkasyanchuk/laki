// U352: a failed run of an extension, or what its check found, as the ask its page sends to its own Laki AI chat
import { fenced, oneLine, untrusted } from './fence.ts'
import type { WidgetRun } from './types.ts'
import type { UiProblem } from './widgetUi.ts'

const ERR_MAX = 3000 // characters of stderr: its end, where the reason is

// what a run said, as Copy gives it
export const runSaid = (r: Pick<WidgetRun, 'error' | 'stderr'>) => [r.error, r.stderr?.trim()].filter(Boolean).join('\n')
export function runFixPrompt(r: Pick<WidgetRun, 'action' | 'exit' | 'error' | 'stderr'>): string {
  const err = r.stderr?.trim() ?? ''
  const cut = err.length > ERR_MAX
  return [
    `${r.action ? `The action "${oneLine(r.action, 60)}"` : 'The fetch'} of this extension failed${r.exit !== undefined ? ` (exit code ${r.exit})` : ''}. Find why and fix it.`,
    ...(r.error ? [untrusted('Its error'), fenced(r.error.slice(0, 1000))] : []),
    ...(err ? [untrusted(`Its stderr${cut ? ` (the last ${ERR_MAX.toLocaleString('en-US')} characters, its start cut)` : ''}`), fenced(cut ? err.slice(-ERR_MAX) : err)] : ['It said nothing on stderr.']),
  ].join('\n')
}
// errors and hints, never what passed; undefined: nothing to fix
export function checkFixPrompt(problems: UiProblem[]): string | undefined {
  const l = problems.filter(p => p.level !== 'ok')
  if (!l.length) return
  return [`Its check found ${l.length === 1 ? 'a problem' : `${l.length} problems`}. Fix ${l.length === 1 ? 'it' : 'them'}, then check it again.`, untrusted('What it said'), fenced(l.map(p => `${p.level === 'error' ? 'error' : 'hint'} ${p.where}: ${p.text}`).join('\n'))].join('\n')
}
