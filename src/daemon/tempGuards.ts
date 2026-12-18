// X32: a rule for the night, said to the talk pill or typed in ⌘K ("Until 09:00, don't push"): a permission ask whose
// command or tool has its word gets an amber line on its card (Needs you: Deny with note, Allow anyway, Clear rule).
// Nothing is ever refused for it: you decide. In state.json (state.tempGuards), gone past its until (a day at most);
// the view has the live ones (core.ts). The user's alone (gates.ts)
import { randomBytes } from 'node:crypto'
import { guardOf, guardsLive } from '../shared/talk.ts'
import { changed, log, save, state } from './core.ts'

const MAX = 20
export function guardAdd(o: { text?: unknown }) {
  const g = typeof o.text === 'string' ? guardOf(o.text.slice(0, 300)) : undefined
  if (!g) throw new Error('say it as: until 9:00, don\'t push (a day at most)')
  const kept = guardsLive(state.tempGuards)
  const id = randomBytes(4).toString('hex')
  state.tempGuards = [...kept.filter(x => x.pattern !== g.pattern), { id, ...g }].slice(-MAX)
  log(`a rule till ${new Date(g.until).toISOString()}: ${g.pattern}`)
  save(), changed()
  return { id, ...g }
}
export function guardRm(o: { id?: unknown }) {
  const was = state.tempGuards?.length ?? 0
  state.tempGuards = guardsLive(state.tempGuards).filter(x => x.id !== o.id)
  if (!state.tempGuards.length) delete state.tempGuards
  if (was !== (state.tempGuards?.length ?? 0)) save(), changed()
  return { ok: true }
}
