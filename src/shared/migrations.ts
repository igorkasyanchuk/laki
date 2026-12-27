// F121: migrations that clash though no line does: two new ones with one number in one folder, or a new one that sorts
// before what landed on the base since. By their paths alone: Rails, Supabase and Prisma timestamps, Django's, golang-
// migrate's and plain 0042_x numbers. Alembic's have no order in their names: left out
const SHAPES = [/^((?:.*\/)?db\/migrate)\/(\d+)_[^/]+\.rb$/, /^((?:.*\/)?prisma\/migrations)\/(\d+)_[^/]+\/migration\.sql$/, /^((?:.*\/)?migrations?)\/(\d+)[_-][^/]+\.(?:sql|py|ts|js|mjs|cjs)$/]
export type Migration = { path: string; dir: string; order: bigint; name: string }
export function migrationOf(path: string): Migration | undefined {
  for (const re of SHAPES) {
    const m = re.exec(path)
    // x.up.sql and x.down.sql are one migration
    if (m) return { path, dir: m[1], order: BigInt(m[2]), name: path.slice(m[1].length + 1).replace(/(\.(up|down))?\.\w+$/, '') }
  }
}
const all = (paths: string[]) => paths.flatMap(p => migrationOf(p) ?? [])
const once = <T extends { mine: string }>(l: T[]) => l.filter((x, i) => l.findIndex(y => migrationOf(y.mine)!.name === migrationOf(x.mine)!.name) === i)
export type Clash = { mine: string; theirs: string; why: 'same' | 'late' }
// two sets of new files: one folder, one number, another name
export const clash = (mine: string[], theirs: string[]): Clash[] => once(all(mine).flatMap(a => (b => (b ? [{ mine: a.path, theirs: b.path, why: 'same' as const }] : []))(all(theirs).find(b => b.dir === a.dir && b.order === a.order && b.name !== a.name))))
// mine sorts before the newest that landed there meanwhile: a database already past that one skips it, or runs it out of order
export const late = (mine: string[], base: string[]): Clash[] =>
  once(all(mine).flatMap(a => {
    const top = all(base).filter(b => b.dir === a.dir).reduce<Migration | undefined>((x, b) => (!x || b.order > x.order ? b : x), undefined)
    return top && a.order < top.order ? [{ mine: a.path, theirs: top.path, why: 'late' as const }] : []
  }))
// what both regenerate with them: said with the migrations, not on its own
export const SCHEMA_DUMP = /(^|\/)db\/(\w+_)?(schema\.rb|structure\.sql)$/
