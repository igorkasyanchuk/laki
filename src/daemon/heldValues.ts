// S116: with Hide secrets on, the values of the variables it keeps from agents (shared/env.ts envSplit over the daemon's
// own environment), masked in what Laki itself hands one: a screen, a log, a check's output, an old chat (main.ts call,
// verify.ts). In memory only, looked at afresh each time: nothing here is kept, logged or saved. An agent's own commands
// print what they read past Laki. ponytail: a value the terminal broke over two lines isn't seen
import { envSplit } from '../shared/env.ts'
import { plainEnv, state } from './core.ts'

const LONG = 8 // a shorter one (true, 1234) would mask half a screen
function values(): string[] {
  if (!state.settings?.hideSecrets) return []
  const env = plainEnv()
  return [...new Set(envSplit(env).held.map(k => env[k].trim()).filter(v => v.length >= LONG))].sort((a, b) => b.length - a.length)
}
const mask = (t: string, held: string[]) => held.reduce((s, v) => s.replaceAll(v, '••••'), t)
export const heldMask = (t: string) => mask(t, values())
// each string in a call's result; the same object back when none has one
export function heldMaskDeep<T>(v: T): T {
  if (v === undefined || v === null || typeof v === 'number' || typeof v === 'boolean') return v
  const held = values()
  if (!held.length) return v
  const all = typeof v === 'string' ? v : JSON.stringify(v)
  if (!held.some(x => all?.includes(typeof v === 'string' ? x : JSON.stringify(x).slice(1, -1)))) return v
  const deep = (x: unknown): unknown => (typeof x === 'string' ? mask(x, held) : Array.isArray(x) ? x.map(deep) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, deep(y)])) : x)
  return deep(v) as T
}
