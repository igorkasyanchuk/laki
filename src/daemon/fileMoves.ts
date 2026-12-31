// U184: a workspace's file or folder renamed, duplicated or deleted from the Files tab, here or on an SSH host (all by sh there
// and here). What goes is kept as git blobs first, so Undo (files.ts hunkRedo) brings it back as it was; where it can't
// (no git repo, a link, a file over 20 MB) the caller hears why and asks. ponytail: Laki's own Undo, not Finder's Trash, so
// it works on a host too; a folder over 200 files or 20 MB is refused: Finder's or a terminal's to delete
import { realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { Workspace } from '../shared/types.ts'
import { exec, findWs, firstLine, git, state } from './core.ts'
import { hunkRedo, inside, keepUndo } from './files.ts'

const FILES = 200
const KB = 20 * 1024
const sh = (ws: Workspace, script: string, ...args: string[]) =>
  exec(ws, 'sh', ['-c', script, 'sh', ...args]).then(r => String(r.stdout), e => Promise.reject(new Error(String(e.stderr || e.message).trim().split('\n').at(-1))))
const GIT = /(^|\/)\.git(\/|$)/i // any case: macOS's volumes don't tell .GIT from .git
const real = (p: string): string => {
  try {
    return realpathSync(p)
  } catch {
    return real(dirname(p)) // not made yet: the nearest folder that is
  }
}
// its path in the workspace, never .git's, nor through a link to it (ponytail: here only, a host's by its name); ./ before it for sh's tools
const relOf = (ws: Workspace, path: unknown) => {
  const rel = inside(ws, String(path ?? '')).slice(ws.path.length + 1)
  if (GIT.test(rel) || (!ws.host && GIT.test(real(dirname(join(ws.path, rel))).slice(realpathSync(ws.path).length + 1)))) throw new Error(".git is git's own: not through Laki")
  return rel
}
const HERE = `[ -e "$1" ] || [ -L "$1" ] || { echo "\${1#./} isn't there" >&2; exit 1; };`
const LOOK = `${HERE} if [ -L "$1" ]; then echo link; elif [ -d "$1" ]; then echo dir; find "$1" ! -type d | head -n ${FILES + 1} | wc -l; du -sk "$1" | cut -f1; find "$1" -iname .git | head -n 1 | wc -l; find "$1" ! -type d ! -type f | head -n 1 | wc -l
else echo file; echo 1; echo $(( $(wc -c < "$1") / 1024 )); fi`
async function look(ws: Workspace, rel: string) {
  const [kind, n, kb, repo, odd] = (await sh(ws, LOOK, `./${rel}`)).split('\n').map(x => x.trim())
  if (kind === 'dir' && Number(repo)) throw new Error(`${rel} has a git repository in it: not through Laki`)
  if (kind === 'dir' && (Number(n) > FILES || Number(kb) > KB)) throw new Error(`${rel} is over ${Number(n) > FILES ? `${FILES} files` : '20 MB'}: too much for Laki, use Finder or a terminal`)
  return { kind, big: Number(kb) > KB, odd: Number(odd) > 0 }
}

export async function fileMove(o: { ws: string; path: string; to: string }) {
  const ws = findWs(o.ws)
  const [rel, to] = [relOf(ws, o.path), relOf(ws, o.to)]
  if (to === rel) return { path: to }
  if (to.startsWith(`${rel}/`)) throw new Error(`${rel} can't go inside itself`)
  // a.ts to A.ts on a volume that tells no case: the one there is itself
  const same = rel.toLowerCase() === to.toLowerCase() ? '[ "$1" -ef "$2" ] ||' : ''
  await sh(ws, `${HERE} if [ -e "$2" ] || [ -L "$2" ]; then ${same} { echo "\${2#./} is there already" >&2; exit 1; }; fi; mkdir -p "$(dirname "$2")" && mv "$1" "$2"`, `./${rel}`, `./${to}`)
  return { path: to }
}

// beside it, as Finder names one: a copy.ts, a copy 2.ts
export const copyNames = (path: string, n = 50) => {
  const i = path.lastIndexOf('/') + 1
  const [, stem, ext = ''] = /^(.+?)(\.[^.]+)?$/s.exec(path.slice(i))!
  return Array.from({ length: n }, (_, k) => `${path.slice(0, i)}${stem.replace(/ copy( \d+)?$/, '')} copy${k ? ` ${k + 1}` : ''}${ext}`)
}
export async function fileCopy(o: { ws: string; path: string }) {
  const ws = findWs(o.ws)
  const rel = relOf(ws, o.path)
  await look(ws, rel)
  const made = await sh(ws, 's=$1; shift; for t do [ -e "$t" ] || [ -L "$t" ] || { cp -pR "$s" "$t" && echo "$t"; exit; }; done; echo "too many copies there" >&2; exit 1', `./${rel}`, ...copyNames(rel).map(p => `./${p}`))
  return { path: made.replace(/\n$/, '').slice(2) }
}

// ask: why it couldn't be undone; nothing deleted until it's called with sure
export async function fileRm(o: { ws: string; path: string; sure?: boolean }): Promise<{ id?: string; ask?: string }> {
  const ws = findWs(o.ws)
  const rel = relOf(ws, o.path)
  const l = await look(ws, rel)
  const why = state.projects.find(p => p.id === ws.project)?.git === false ? "this folder isn't a git repo" : l.kind === 'link' ? "it's a link" : l.odd ? 'it has links in it' : l.kind === 'file' && l.big ? "it's over 20 MB" : ''
  if (why && o.sure !== true) return { ask: why }
  const rm = () => exec(ws, 'rm', ['-rf', '--', rel])
  if (why) return await rm(), {}
  const list = async (...more: string[]) => (await sh(ws, 'f=$1; shift; find "$f" "$@" -print0', `./${rel}`, ...more)).split('\0').filter(Boolean).map(p => p.slice(2))
  const [paths, dirs, run, own] = [await list('-type', 'f'), await list('-type', 'd'), new Set(await list('-type', 'f', '-perm', '-100')), new Set(await list('-type', 'f', '!', '-perm', '-040'))]
  const blobs = paths.length ? (await git(ws, 'hash-object', '-w', '--no-filters', '--', ...paths)).split('\n') : [] // no filters: LFS's or line endings' would keep other bytes
  const kept = keepUndo(ws, { gone: true, dirs, files: paths.map((path, i) => ({ path, blob: blobs[i], ...(run.has(path) && { x: true as const }), ...(own.has(path) && { own: true as const }) })) })
  // stopped half way (a file that isn't yours to delete, as Docker leaves them): what went comes back, as no toast would offer its Undo
  await rm().catch(async e => {
    const back = await hunkRedo({ ws: ws.id, id: kept.id }).then(() => true, () => false)
    throw new Error(`${firstLine(e)}: ${back ? 'nothing was deleted' : "part of it is deleted and couldn't be put back"}`)
  })
  return kept
}
