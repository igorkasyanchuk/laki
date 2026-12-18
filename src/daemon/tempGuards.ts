// X32: a rule for the night, said to the talk pill or typed in ⌘K ("Until 09:00, don't push"): a permission ask whose
// command or tool has its word gets an amber line on its card (Needs you: Deny with note, Allow anyway, Clear rule).
// Nothing is ever refused for it: you decide. In state.json (state.tempGuards), gone past its until (a day at most);
// the view has the live ones (core.ts). The user's alone (gates.ts)
// S60: the daemon's asks know it too (guardFor: a permission ask's guard in the view, a push's line, its Allow anyway
// two taps; the Allow key and quick Allows hold, a bot's allowTools asks)
import { randomBytes } from 'node:crypto'
import type { Ask } from '../shared/types.ts'
import { guardHits, guardOf, guardsLive } from '../shared/talk.ts'
import { hhmm } from '../shared/tray.ts'
import { changed, log, save, state, tabNeverAsks } from './core.ts'
import { isLive } from './resources.ts'

const MAX = 20
export function guardAdd(o: { text?: unknown }) {
  const g = typeof o.text === 'string' ? guardOf(o.text.slice(0, 300)) : undefined
  if (!g) throw new Error('say it as: until 9:00, don\'t push (a day at most)')
  const kept = guardsLive(state.tempGuards)
  const id = randomBytes(4).toString('hex')
  state.tempGuards = [...kept.filter(x => x.pattern !== g.pattern), { id, ...g }].slice(-MAX)
  log(`a rule till ${new Date(g.until).toISOString()}: ${g.pattern}`)
  save(), changed()
  // the running agent tabs that never ask (bypassPermissions and the like): the rule can't hold them
  const silent = state.tabs.filter(t => t.kind === 'agent' && isLive(t) && tabNeverAsks(t)).length
  return { id, ...g, ...(silent > 0 && { silent }) }
}
// the first live rule an ask's tool, command or question has
export function guardFor(a: Pick<Ask, 'tool' | 'what' | 'question'> | undefined, now = Date.now()): Ask['guard'] {
  const g = a && guardHits(state.tempGuards, [a.tool, a.what, a.question].filter(Boolean).join('\n'), now)[0]
  return g ? { id: g.id, note: g.note, until: g.until } : undefined
}
export const guardLine = (g: NonNullable<Ask['guard']>) => `Your rule until ${hhmm(g.until)}: ${g.note.replace(/^You said: /, '')}`
export function guardRm(o: { id?: unknown }) {
  const was = state.tempGuards?.length ?? 0
  state.tempGuards = guardsLive(state.tempGuards).filter(x => x.id !== o.id)
  if (!state.tempGuards.length) delete state.tempGuards
  if (was !== (state.tempGuards?.length ?? 0)) save(), changed()
  return { ok: true }
}
