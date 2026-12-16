// X31: Ship's Quick check: a branch's brief (shared/preShip.ts) read by Apple's model on this Mac, and by nothing else: no
// code leaves it, no other backend stands in. Asked for by hand in the Ship sheet; Ship never waits for it
import { aiOn } from '../shared/types.ts'
import { type LockDiff, manifestOf } from '../shared/lockDiff.ts'
import { lockReadable } from '../shared/overlap.ts'
import { PRE_SHIP_SYSTEM, preShipBrief, type PreShipNote, preShipNotes } from '../shared/preShip.ts'
import { aiHere } from './ai.ts'
import { appleBin, appleState } from './appleModel.ts'
import { state } from './core.ts'
import { diff, fileRead } from './files.ts'

const LOCKS = 5
// can: only whether it can run now (the button's). left: the files you unticked in the sheet: out of it
// ponytail: by path, so what's committed already of one unticked isn't read either; the two diffs apart if it's missed
export async function preShip(o: { ws: string; can?: boolean; left?: unknown }): Promise<{ ready: boolean; notes?: PreShipNote[]; ms?: number }> {
  const bin = aiOn(state.settings) ? appleBin() : undefined
  const ready = !!bin && (await appleState(bin)) === 'ready'
  if (o.can) return { ready }
  if (!bin || !ready) throw new Error("Apple's model on this Mac isn't ready")
  const at = Date.now()
  const left = new Set(Array.isArray(o.left) ? o.left.map(String) : [])
  const d = await diff(o.ws)
  const files = d.files.filter(f => !left.has(f.path))
  if (!files.length) return { ready, notes: [], ms: 0 }
  const text = left.size ? d.diff.split(/^(?=diff --git )/m).filter(x => !left.has(/^diff --git .* b\/(.*)$/m.exec(x)?.[1] ?? '')).join('') : d.diff
  const locks: { path: string; d: LockDiff }[] = []
  for (const { path } of files.filter(f => lockReadable(f.path)).slice(0, LOCKS)) {
    const r = await fileRead({ ws: o.ws, path, lock: { manifest: d.files.some(f => f.path === manifestOf(path)) } }).catch(() => undefined)
    if (r && 'lock' in r && r.lock) locks.push({ path, d: r.lock })
  }
  const said = await aiHere(bin, { system: PRE_SHIP_SYSTEM, prompt: preShipBrief({ diff: text, files, locks }), ask: 'Quick check before shipping' })
  const notes = preShipNotes(said, { diff: text, files })
  if (!notes) throw new Error("its answer can't be read: try again")
  return { ready, notes, ms: Date.now() - at }
}
