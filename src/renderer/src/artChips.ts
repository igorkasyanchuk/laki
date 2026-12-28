// U26: the Artifacts strip's chips and filter. Pure: test/art-chips.test.ts
import { kindOf } from '../../shared/storage.ts'

export type ArtChip = 'all' | 'important' /* F171 */ | 'screenshots' | 'recordings' | 'reports' | 'links' | 'data' | 'laki'
export const CHIPS: [ArtChip, string][] = [['all', 'All'], ['important', '★ Important'], ['screenshots', 'Screenshots'], ['recordings', 'Recordings'], ['reports', 'Reports'], ['links', 'Links'], ['data', 'Data'], ['laki', 'From Laki']]
type File = { path: string; size: number; at: number; important?: true }
type Link = { path: string; title: string; at: number; pin?: boolean }
// F171: a file marked important, or a link pinned
export const artMarkCard = (files: File[], links: Link[], path: string) => links.some(l => l.path === path && l.pin) || files.some(f => f.path === path && f.important)

// never shown: scratch/ and the kept chats (the AI page has those)
export const unseen = (path: string) => kindOf(path) === 'scratch' || /^chats\//i.test(path)
// the agent's (All's, today's folders and files): not Laki's own
export const agentsOwn = (path: string) => !unseen(path) && kindOf(path) !== 'laki'
// files: the storage folder's; links: the kept ones. cards: the picked chip's (the important ones first, then links
// under All, then newest first), each word in its path or its link's title; counts: each chip's, the words aside (a chip stays put as you
// type); a chip with none isn't drawn
export function artPick(files: File[], links: Link[], chip: ArtChip, filter = '') {
  const words = filter.toLowerCase().split(/\s+/).filter(Boolean)
  const title = new Map(links.map(l => [l.path, l.title.toLowerCase()]))
  const every: File[] = [...links.map(l => ({ path: l.path, size: 0, at: l.at, ...(l.pin && { important: true as const }) })), ...files.filter(f => !unseen(f.path))]
  const all = [...every.filter(f => f.important), ...every.filter(f => !f.important)]
  const chipOf = (f: File): ArtChip | 'other' => (title.has(f.path) ? 'links' : (k => (k === 'scratch' ? 'other' : k))(kindOf(f.path)))
  const counts: Partial<Record<ArtChip, number>> = {}
  for (const f of all) {
    const c = chipOf(f)
    if (c !== 'other') counts[c] = (counts[c] ?? 0) + 1
    if (f.important && c !== 'laki') counts.important = (counts.important ?? 0) + 1
    if (c !== 'laki') counts.all = (counts.all ?? 0) + 1
  }
  const hit = (f: File) => words.every(w => f.path.toLowerCase().includes(w) || !!title.get(f.path)?.includes(w))
  const cards = all.filter(f => (chip === 'all' || chip === 'important' ? chipOf(f) !== 'laki' && (chip === 'all' || !!f.important) : chipOf(f) === chip) && hit(f))
  return { cards, counts, words }
}

// R159: the read files' contents the strip lets go of (data URLs, up to 2 MB each): asked, their keys, the one used longest
// ago first; live: the list's now (a rewritten file's old version isn't); keep: those in sight or shown big, never dropped
export function artStale(asked: Iterable<string>, live: ReadonlySet<string>, keep: ReadonlySet<string>, cap = 60) {
  const here = [...asked]
  const gone = here.filter(k => !live.has(k) && !keep.has(k))
  const left = here.filter(k => !gone.includes(k))
  return [...gone, ...left.filter(k => !keep.has(k)).slice(0, Math.max(0, left.length - cap))]
}

// a card in view, or out of it: how many show each file (the strip's and Larger's over it), so one leaving keeps the other's
export const inSight = (m: Map<string, number>, k: string, on: boolean) => void (n => (n > 0 ? m.set(k, n) : m.delete(k)))((m.get(k) ?? 0) + (on ? 1 : -1))

// From Laki's rows: proof/<turn>/ (one a turn), briefs/<id>/, flows/*.json, canvas.html
export function lakiRows(files: File[]) {
  const top = (f: File) => f.path.split('/')
  const proof = new Set(files.filter(f => top(f)[0] === 'proof' && top(f).length > 2).map(f => top(f)[1]))
  const briefs = [...new Map(files.filter(f => top(f)[0] === 'briefs' && top(f).length > 2).sort((a, b) => b.at - a.at).map(f => [top(f)[1], f.at])).keys()]
  const flows = files.filter(f => top(f)[0] === 'flows').length
  const canvas = files.some(f => f.path === 'canvas.html')
  return { proof: proof.size, briefs, flows, canvas }
}

// a Data card's table: the first max lines (the first one its head), split on commas or tabs; rows: the lines past it
// ponytail: no quoted fields (a comma inside quotes splits a cell), what a glance needs
export function csvHead(text: string, tab: boolean, max = 6) {
  const lines = text.split(/\r?\n/).filter(l => l.trim())
  return { rows: lines.slice(0, max).map(l => l.split(tab ? '\t' : ',')), total: Math.max(0, lines.length - 1) }
}
// U152: the page shown big was written again since it was opened or last reloaded (shown): Reload says so
export const artNewer = (f: { path: string; at: number }, shown: { path: string; at: number }) => f.path === shown.path && f.at > shown.at
