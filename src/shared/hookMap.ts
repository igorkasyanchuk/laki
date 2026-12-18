// X50: the hooks a workspace's own settings files run, read and never run, for a scheduled task's form before its night:
// each hook's event and command, whether it can hold Stop (a Stop or SubagentStop hook that says block: a decision, exit
// 2, or a prompt or agent hook, which decide for themselves), and a coarse flag when it installs or fetches. Claude's
// .claude/settings(.local).json and Codex's .codex/hooks.json share a shape: { hooks: { <Event>: [{ matcher?, hooks:
// [{ type: 'command', command } | { type: 'prompt', prompt }] }] } }. ponytail: a script file that blocks isn't seen (it's
// never read, nor run); Codex's hook file as its hooks feature names it, shape assumed Claude's
import { join } from 'node:path'

export type HookRow = { file: string; event: string; command: string; holds?: boolean; net?: boolean }

// the workspace's own files, as core.ts hookWhy looks in them for a lost hook (its home's and an account's not here)
export const hookFiles = (dirs: string[]) => dirs.flatMap(d => [join(d, '.claude/settings.local.json'), join(d, '.claude/settings.json')])
export const CODEX_HOOKS = '.codex/hooks.json'

const NET = /\bpip3?\s+install\b|\bcurl\b|\bwget\b|\bnpm\s+(?:i|install)\b/
const STOPS = new Set(['Stop', 'SubagentStop'])
const BLOCKS = /\bblock\b|\bdecision\b|\bexit\s+2\b/
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter(x => !!x && typeof x === 'object') : [])

export function hookMap(file: string, text: string): HookRow[] {
  let j: unknown
  try {
    j = JSON.parse(text)
  } catch {
    return []
  }
  const hooks = (j as { hooks?: unknown } | null)?.hooks
  if (!hooks || typeof hooks !== 'object' || Array.isArray(hooks)) return []
  return Object.entries(hooks).flatMap(([event, groups]) =>
    list(groups).flatMap(g =>
      list(g.hooks).flatMap(h => {
        const command = typeof h.command === 'string' ? h.command : typeof h.prompt === 'string' ? h.prompt : ''
        if (!command.trim()) return []
        const holds = STOPS.has(event) && (h.type === 'prompt' || h.type === 'agent' || BLOCKS.test(command))
        return [{ file, event, command, ...(holds && { holds }), ...(NET.test(command) && { net: true }) }]
      }),
    ),
  )
}
