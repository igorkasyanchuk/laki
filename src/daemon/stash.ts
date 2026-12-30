// C59: drafts put aside, a shelf per workspace (its Readers') or bot (its chats'): a long one waits while you ask something
// short, then comes back. In state.json as drafts are (over a restart and a closed tab, in a backup), the newest first,
// STASH_MAX; the view has each one's first line, never its text. Yours alone: no agent reads or changes them (gates.ts)
import { randomUUID } from 'node:crypto'
import { secretsIn } from '../shared/secrets.ts'
import type { Stashed, StashPic, StashRow } from '../shared/types.ts'
import { changed, DRAFT_MAX, save, state } from './core.ts'
import { register } from './ticks.ts'

const STASH_MAX = 10
type What = { text?: unknown; images?: unknown }
const known = (key: string) => state.workspaces.some(w => w.id === key) || !!state.bots?.some(b => `bot:${b.id}` === key)
const shelf = (key: unknown) => {
  if (typeof key !== 'string' || !known(key)) throw new Error('no such workspace or bot')
  return ((state.stash ??= {})[key] ??= [])
}
const lineOf = (x: Stashed) => (x.text.split('\n').find(l => l.trim())?.trim().replace(/^>\s*/, '').slice(0, 120) ?? '') || `${x.images?.length ?? 0} attached`
function kept(p: What): Stashed {
  const text = String(p.text ?? '').slice(0, DRAFT_MAX)
  if (secretsIn(text).length) throw new Error('a secret in it: Pass as a secret first, or take it out')
  const images = (Array.isArray(p.images) ? (p.images as Partial<StashPic>[]) : []).filter(i => typeof i?.path === 'string').slice(0, 50).map(i => ({ path: i.path!, ...(typeof i.secret === 'string' && { secret: i.secret }) }))
  if (!text.trim() && !images.length) throw new Error('nothing to put aside')
  return { id: randomUUID().slice(0, 8), text, at: Date.now(), ...(images.length && { images }) }
}
const said = <T>(r: T) => (save(), changed(), r)
const drop = (key: string) => state.stash?.[key]?.length || delete state.stash?.[key]

export function stashPut(p: { key?: unknown } & What): { id: string; dropped?: string } {
  const l = shelf(p.key)
  const x = kept(p)
  l.unshift(x)
  const [old] = l.splice(STASH_MAX)
  return said({ id: x.id, ...(old && { dropped: lineOf(old) }) })
}
// one back (id; none: the newest); put: what the box had, on the shelf in its place, so nothing is lost
export function stashTake(p: { key?: unknown; id?: unknown; put?: What }): { text: string; images?: StashPic[] } {
  const l = shelf(p.key)
  const i = p.id === undefined ? 0 : l.findIndex(x => x.id === p.id)
  const was = l[i]
  if (!was) throw new Error('it is gone: taken in another window')
  l.splice(i, 1, ...(p.put ? [kept(p.put)] : []))
  drop(p.key as string)
  return said({ text: was.text, ...(was.images && { images: was.images }) })
}
export const stashRm = (p: { key?: unknown; id?: unknown }) => stashTake({ key: p.key, id: String(p.id ?? '') }) // what it was, for Undo
export function stashView(hidden: ReadonlySet<string>): { stash?: Record<string, StashRow[]> } {
  const rows = Object.entries(state.stash ?? {}).filter(([k, l]) => l.length && known(k) && !hidden.has(k)).map(([k, l]) => [k, l.map(x => ({ id: x.id, line: lineOf(x) }))] as const)
  return rows.length ? { stash: Object.fromEntries(rows) } : {}
}
// a deleted workspace's or bot's: out of the view at once, off the disk within the hour
export function stashTidy() {
  const gone = Object.keys(state.stash ?? {}).filter(k => !known(k))
  for (const k of gone) delete state.stash![k]
  if (gone.length) save()
  return gone.length
}
register('stashTidy', 3600e3, stashTidy, { unref: true })
