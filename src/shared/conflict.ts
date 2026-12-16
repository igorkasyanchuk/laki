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
