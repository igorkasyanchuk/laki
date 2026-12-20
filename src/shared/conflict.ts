// F17: a conflicted file's markers read into places, and written back with each one's pick. Pure: the resolver
// (Conflicts.tsx) and the daemon (conflicts.ts) read it alike. mine, theirs: the two sides as they are in the file, line
// endings included; git's order is ours, then theirs (a rebase's ours is the branch it goes onto: swap puts yours first)
export type Place = { mine: string; theirs: string; base?: string; line: number } // line: its <<<<<<<'s, from 1
export type Part = string | Place
export type Take = 'mine' | 'theirs' | 'both' | { text: string }
// conflictRead's answer. text: the file with its markers (none: a binary, over 512 KB, not UTF-8, one side deleted it, or
// markers that can't be read for sure: whole says which, and one whole side is the pick); mine, theirs: whether that side
// has the file at all; swap: the markers' first side is theirs (a rebase); was: what conflictApply checks;
// own: the >>>>>>> lines a side's file already had (a fixture, a quote), for parseConflict
export type ConflictFile = { path: string; op: string; swap: boolean; was: string; mine: boolean; theirs: boolean; labels: { mine: string; theirs: string }; text?: string; own?: string[]; whole?: 'gone' | 'binary' | 'big' | 'markers'; lock?: boolean }

// the file's parts in order, a string between places; undefined when its markers can't be read for sure (one not closed,
// one inside another, or a line of seven = inside a side: which ======= splits it isn't known). A ======= outside a
// conflict (a heading's underline) is text, and so is a >>>>>>> before the first one (R46). After a place, it's text only
// when it's one of own and that place's own closing line isn't (else which of the two closed it isn't known)
export const closing = (l: string) => /^>{7}(?: .*)?$/.test(l.replace(/\r?\n?$/, ''))
const lineOf = (l: string) => l.replace(/\r?\n?$/, '')
export function parseConflict(text: string, swap = false, own: readonly string[] = []): Part[] | undefined {
  const parts: Part[] = []
  let plain = ''
  let at: { ours: string; base?: string; theirs?: string; line: number } | undefined
  let n = 0
  let sure = true // the last place's closing line is git's, not a line of a side's
  let closed = false
  for (const l of text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
    n++
    const mark = /^(<{7}|\|{7}|={7}|>{7})(?: .*)?\r?\n?$/.exec(l)?.[1][0]
    if (!at) {
      if (mark === '<') (at = { ours: '', line: n }), plain && parts.push(plain), (plain = '')
      else if (mark === '>' && closed && !(sure && own.includes(lineOf(l)))) return
      else plain += l
      continue
    }
    if (mark === '<') return
    if (mark === '|' && at.base === undefined && at.theirs === undefined) at.base = ''
    else if (mark === '=' && /^={7}\r?\n?$/.test(l)) {
      if (at.theirs !== undefined) return
      at.theirs = ''
    } else if (mark === '>') {
      if (at.theirs === undefined) return
      const { ours, base, theirs, line } = at
      parts.push({ ...(swap ? { mine: theirs, theirs: ours } : { mine: ours, theirs }), ...(base !== undefined && { base }), line })
      ;(at = undefined), (closed = true), (sure = !own.includes(lineOf(l)))
    } else if (at.theirs !== undefined) at.theirs += l
    else if (at.base !== undefined) at.base += l
    else at.ours += l
  }
  if (at) return
  if (plain) parts.push(plain)
  return parts
}

export const placesIn = (parts: Part[]) => parts.filter((p): p is Place => typeof p !== 'string')

// the file with each place's pick (in their order); undefined while one has none
export function takeParts(parts: Part[], takes: (Take | undefined)[]): string | undefined {
  let i = 0
  let out = ''
  for (const p of parts) {
    if (typeof p === 'string') {
      out += p
      continue
    }
    const t = takes[i++]
    if (!t) return
    out += takeText(p, t)
  }
  return out
}
// one place's text: both is yours, then theirs (a side with no newline at its end, the file's last line, gets one before
// what follows it)
export function takeText(p: Place, t: Take) {
  if (typeof t === 'object') return t.text
  if (t !== 'both') return p[t]
  const gap = p.mine && p.theirs && !p.mine.endsWith('\n') ? (p.mine.includes('\r\n') || p.theirs.includes('\r\n') ? '\r\n' : '\n') : ''
  return p.mine + gap + p.theirs
}
// U86: an Edit whose text is none of the sides' as they are: typed by hand, so leaving Edit asks for an Undo
export const editTyped = (p: Place, t?: Take) => typeof t === 'object' && !(['mine', 'theirs', 'both'] as const).some(s => takeText(p, s) === t.text)

// R51: the picks and Edit's text of files not saved yet, by workspace and path, for the file as it was read (its was):
// another by now, they're forgotten. In memory, and on disk (the window's localStorage, its errors swallowed there) so a
// reload keeps them: DRAFTS_MAX characters in all, the oldest going first; one too big for it, in memory alone
export type ConflictDraft = { was: string; takes: (Take | undefined)[] }
const DRAFTS_MAX = 400_000
export function conflictDrafts(disk: { read: () => string | null | undefined; write: (s: string) => void }) {
  type Kept = ConflictDraft & { at: number }
  const key = (ws: string, path: string) => `${ws}\0${path}`
  const isTake = (t: unknown) => t == null || t === 'mine' || t === 'theirs' || t === 'both' || typeof (t as { text?: unknown }).text === 'string'
  const onDisk = (): Record<string, Kept> => {
    try {
      const all = JSON.parse(disk.read() || '{}') as Record<string, Kept>
      return Object.fromEntries(Object.entries(all).filter(([, d]) => typeof d?.was === 'string' && Array.isArray(d.takes) && d.takes.every(isTake)))
    } catch {
      return {}
    }
  }
  const here = new Map<string, Kept>()
  // read again before each write: another window keeps its own
  const write = (f: (all: Record<string, Kept>) => void) => {
    const all = onDisk()
    f(all)
    let left = Object.entries(all).sort(([, a], [, b]) => b.at - a.at)
    let size = 0
    left = left.filter(([k, d]) => (size += k.length + JSON.stringify(d).length) <= DRAFTS_MAX)
    disk.write(left.length ? JSON.stringify(Object.fromEntries(left)) : '')
  }
  const gone = (is: (k: string) => boolean) => {
    for (const k of here.keys()) if (is(k)) here.delete(k)
    write(all => Object.keys(all).filter(is).forEach(k => delete all[k]))
  }
  return {
    get(ws: string, path: string, was: string): (Take | undefined)[] | undefined {
      const k = key(ws, path)
      const d = here.get(k) ?? onDisk()[k]
      if (!d) return
      if (d.was !== was) return void gone(x => x === k)
      return d.takes.map(t => t ?? undefined) // JSON's null
    },
    set(ws: string, path: string, d: ConflictDraft, at = Date.now()) {
      const k = key(ws, path)
      if (!d.takes.some(Boolean)) return gone(x => x === k)
      here.set(k, { ...d, at })
      write(all => void (all[k] = { ...d, at }))
    },
    // one file's (saved), or all of a workspace's (its merge or rebase is over)
    drop: (ws: string, path?: string) => gone(path === undefined ? k => k.startsWith(`${ws}\0`) : k => k === key(ws, path)),
  }
}
