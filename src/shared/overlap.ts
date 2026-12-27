// Collision radar: where two diffs against the same base change the same lines, before git says "conflict" at merge.
// Lines are the base's (a -U0 diff's old side); a new file is [0, 0], the whole of it.

import { clash, late, SCHEMA_DUMP } from './migrations.ts'

export type Span = [number, number]
export type Ranges = Record<string, Span[]>
// one file two diffs both change: mine and theirs, each the span of its hunks that meet the other's
export type Overlap = { file: string; mine: Span; theirs: Span }
// what a workspace's view carries: another live workspace's (ws) or what landed on its base since it branched (base)
// migration (F121): no line is shared: file's number is taken (same) or sorts before what landed (late); schema: the dump both change
export type Collision = Overlap & { ws?: string; base?: string; migration?: { theirs: string; why: 'same' | 'late'; schema?: string } }
const newOf = (r: Ranges) => Object.keys(r).filter(f => r[f].some(whole))
// one side's collisions with another workspace's ranges, or with its base's since they parted
export function collisionsOf(mine: Ranges, theirs: Ranges, at: { ws: string } | { base: string }): Collision[] {
  const [a, b] = [newOf(mine), newOf(theirs)]
  const taken = clash(a, b)
  const migs = [...taken, ...('base' in at ? late(a, b).filter(l => !taken.some(t => t.mine === l.mine)) : [])]
  const lines = overlaps(mine, theirs)
  const schema = migs.length ? lines.find(o => SCHEMA_DUMP.test(o.file))?.file : undefined
  return [
    ...migs.map((m, i): Collision => ({ file: m.mine, mine: [0, 0], theirs: [0, 0], ...at, migration: { theirs: m.theirs, why: m.why, ...(schema && !i && { schema }) } })),
    ...lines.filter(o => o.file !== schema).map(o => ({ ...o, ...at })),
  ]
}
const base = (p: string) => p.slice(p.lastIndexOf('/') + 1)
const migName = (p: string) => (base(p) === 'migration.sql' ? p.split('/').at(-2)! : base(p)) // Prisma's: its folder
// "0042_discount.sql has the number of 0042_coupons.sql"; theirs: whose, in words
export const migrationWords = (c: Collision, whose = '') => `${migName(c.file)} ${c.migration!.why === 'same' ? 'has the number of' : 'sorts before'} ${migName(c.migration!.theirs)}${whose}`
export const migrationAsk = (c: Collision, whose: string) => `${migrationWords(c, whose)} (${c.migration!.theirs}). Give yours, ${c.file}, a new number after it, the way this project makes migrations${c.migration!.schema ? `, and regenerate ${c.migration!.schema}` : ', and regenerate the schema dump if it keeps one'}. Leave theirs as it is.`

// a lock file (core.ts' Done check and snapshot's, a conflict's hint: regenerate it, #C1)
export const LOCKFILE = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Gemfile\.lock|Cargo\.lock|poetry\.lock|uv\.lock|Pipfile\.lock|composer\.lock|go\.sum|mix\.lock|Podfile\.lock|flake\.lock)$/
// F19: the ones lockDiff.ts reads (its KINDS; here, so the window's first load needn't have them)
export const lockReadable = (path: string) => /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|Cargo\.lock|Gemfile\.lock|bun\.lock|uv\.lock|poetry\.lock)$/.test(path)
// a changed file nobody reads line by line (the diff folds it: files.ts genMark): a lock file, or one whose
// `git check-attr -z linguist-generated` answer (path NUL attribute NUL value NUL…) says set or true, Linguist's rule
export function generatedOf(paths: string[], checkAttr: string): Set<string> {
  const out = new Set(paths.filter(p => LOCKFILE.test(p)))
  const f = checkAttr.split('\0')
  for (let i = 0; i + 2 < f.length; i += 3) if (f[i + 1] === 'linguist-generated' && (f[i + 2] === 'set' || f[i + 2] === 'true')) out.add(f[i])
  return out
}
// lockfiles and their kin: regenerated, not merged by hand
export const RADAR_SKIP = /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|Cargo\.lock|Gemfile\.lock|poetry\.lock|uv\.lock|composer\.lock|go\.sum|Podfile\.lock|Package\.resolved|flake\.lock)$/

// a `git diff -U0 --no-color --no-prefix` text: each file (its old path; a new one's new path) and its hunks' base lines.
// A change of b lines from a is [a, a+b-1]; an insertion after line a (b 0) is [a, a]: it touches a and a+1
export function rangesOf(diff: string): Ranges {
  const out: Ranges = {}
  // S11: an own key each, also for a file named constructor or __proto__ (out[file] ??= [] found Object's there)
  const at = (f: string) => (Object.hasOwn(out, f) || Object.defineProperty(out, f, { value: [], enumerable: true, writable: true, configurable: true }), out[f])
  let file = ''
  let fresh = false
  for (const l of diff.split('\n')) {
    if (l.startsWith('diff --git ')) (file = ''), (fresh = false)
    else if (l.startsWith('new file mode')) fresh = true
    else if (l.startsWith('--- ')) file = l === '--- /dev/null' ? '' : l.slice(4)
    else if (l.startsWith('+++ ') && !file) file = l.slice(4)
    else if (l.startsWith('@@ ') && file && !RADAR_SKIP.test(file)) {
      const m = /^@@ -(\d+)(?:,(\d+))? /.exec(l)
      if (!m) continue
      const a = Number(m[1])
      const b = m[2] === undefined ? 1 : Number(m[2])
      at(file).push(fresh ? [0, 0] : b ? [a, a + b - 1] : [Math.max(a, 1), Math.max(a, 1)]) // -0,0: before the first line
    }
  }
  return out
}

const whole = (s: Span) => s[0] === 0 && s[1] === 0
// changes that touch or sit side by side conflict, as git's merge says
const meet = (x: Span, y: Span) => whole(x) || whole(y) || (x[0] <= y[1] + 1 && y[0] <= x[1] + 1)
const span = (xs: Span[]): Span => (xs.some(whole) ? [0, 0] : [Math.min(...xs.map(x => x[0])), Math.max(...xs.map(x => x[1]))])

export function overlaps(mine: Ranges, theirs: Ranges): Overlap[] {
  const out: Overlap[] = []
  for (const [file, xs] of Object.entries(mine)) {
    const ys = Object.hasOwn(theirs, file) ? theirs[file] : undefined
    if (!ys) continue
    const a = xs.filter(x => ys.some(y => meet(x, y)))
    if (a.length) out.push({ file, mine: span(a), theirs: span(ys.filter(y => a.some(x => meet(x, y)))) })
  }
  return out
}

// "lines 40–62", "line 7", "a new file"
export const spanText = (s: Span) => (whole(s) ? 'a new file' : s[0] === s[1] ? `line ${s[0]}` : `lines ${s[0]}–${s[1]}`)

// A31: overlapCheck's answer in words (laki overlaps, laki_diff's overlaps): each place, who else edits it and how to
// tell them: the agent there by its @name, else its workspace
type Seen = { workspaces: { id: string; name?: string }[]; tabs: { workspace: string; kind: string; name: string; alias?: string }[] }
export function overlapLines(cs: Collision[], v: Seen, tell = (to: string) => `laki send ${to} "..."`): string {
  if (!cs.length) return 'No overlapping edits.'
  const told = new Map<string, string>()
  const lines = cs.map(c => {
    const at = `${c.file} ${spanText(c.mine)}`
    if (c.migration && !c.ws) return `${c.file}: ${migrationWords(c, ` on ${c.base}`)}: renumber yours`
    if (!c.ws) return `${at}: ${c.base} changed ${spanText(c.theirs)} since this branch began (laki diff shows yours; merge ${c.base} in)`
    const agent = v.tabs.find(t => t.workspace === c.ws && t.kind === 'agent')
    told.set(c.ws, agent?.alias ? `@${agent.alias}` : c.ws)
    if (c.migration) return `${c.file}: ${migrationWords(c, ` in ${v.workspaces.find(w => w.id === c.ws)?.name ?? c.ws}`)}: one of you renumbers`
    return `${at}: ${v.workspaces.find(w => w.id === c.ws)?.name ?? c.ws}${agent ? ` (${agent.name})` : ''} edits ${spanText(c.theirs)} too`
  })
  return [...lines, ...(told.size ? ['', 'Tell them:', ...[...told.values()].map(to => `  ${tell(to)}`)] : [])].join('\n')
}
