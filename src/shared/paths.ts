// F6: a project's folders in a monorepo (project.paths), for the daemon (daemon/sparse.ts) and the window (Settings'
// list, Changes' and Review's filter)

export const PATHS_MAX = 50
// the folders as typed or sent, tidied (./apps/web/ is apps/web), once each, in their order; undefined: one that isn't a
// plain folder path inside a repo, or too many. sparse-checkout's cone mode reads * ? [ \ as patterns: none of those
export function pathsOf(v: unknown): string[] | undefined {
  if (!Array.isArray(v) || v.length > PATHS_MAX) return
  const out: string[] = []
  for (const x of v) {
    if (typeof x !== 'string') return
    const raw = x.trim()
    if (!raw || raw.length > 300 || raw.startsWith('/') || raw.startsWith('-') || /[\p{Cc}*?[\]\\"]/u.test(raw)) return
    const parts = raw.split('/').filter(s => s && s !== '.')
    if (!parts.length || parts.some(s => s === '..' || s.toLowerCase() === '.git') || parts[0].startsWith('-')) return
    const p = parts.join('/')
    if (!out.includes(p)) out.push(p)
  }
  return out
}

// a file (its path in the repo) in one of the folders: what Changes and Review show first
export const inPaths = (paths: string[], rel: string) => paths.some(p => rel === p || rel.startsWith(`${p}/`))
// a file those folders' worktree has (git's cone mode): in one, at the repo's root, or beside the way to one
export const inCone = (paths: string[], rel: string) => {
  const up = rel.slice(0, rel.lastIndexOf('/') + 1) // its folder, '' at the root
  return !up || inPaths(paths, rel) || paths.some(p => p.startsWith(up))
}
