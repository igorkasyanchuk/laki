// F125: with Hide secrets on, an extension's commands get this Mac's environment as an agent's tab does: the secret-looking
// variables (shared/env.ts envSplit) kept back, but the ones its needs.env names. widgetWhat and the Turn on sheets list
// those, and they're in its files' hash, so a repo's that adds one asks again. Its own secrets ($WIDGET_…) always come
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { envSplit } from '../shared/env.ts'
import { needsOf } from '../shared/widgetSchema.ts'
import { plainEnv, state } from './core.ts'
import type { Entry } from './widgets.ts'

type Its = Pick<Entry, 'dir' | 'm'>
const split = (w: Its) => envSplit(plainEnv(), needsOf(w.m).env)
export const widgetEnv = (w: Its): Record<string, string> => (state.settings?.hideSecrets ? split(w).pass : plainEnv())
// the held names a text of its (a command, its script, what a run said) has as a word of their own
export function heldNamed(w: Its, ...texts: (string | undefined)[]): string[] {
  if (!state.settings?.hideSecrets) return []
  const words = new Set(texts.join('\n').match(/[A-Za-z_]\w*/g))
  return split(w).held.filter(k => words.has(k))
}
export function scriptText(w: Its) {
  try {
    return w.m.script ? readFileSync(resolve(w.dir, w.m.script), 'utf8') : ''
  } catch {
    return ''
  }
}
export const heldSays = (held: string[]) => `Hide secrets keeps ${held.join(', ')} from it: name ${held.length === 1 ? 'it' : 'them'} in needs.env (widget.json) to let ${held.length === 1 ? 'it' : 'them'} through`
// the values it was let through that are secrets: masked in what it says, as its own are (widgetLogs.ts masker)
export const letThrough = (w: Its) => (env => needsOf(w.m).env.flatMap(k => (env[k] && envSplit({ [k]: env[k] }).held.length ? [env[k]!] : [])))(plainEnv())
// for what turning it on says: names only
export const envWords = (w: Its) => (n => (n.length ? `\n\nIt gets these variables of this Mac's environment even with Hide secrets on: ${n.map(k => `\`${k}\``).join(', ')}.` : ''))(needsOf(w.m).env)
