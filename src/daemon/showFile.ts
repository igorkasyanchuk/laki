// S51: the one way to a file an agent, a bot or Laki AI puts on your screen (laki show's buttons, laki_show): by its real
// path, inside what the caller may show. An agent: its own workspace's and its workers' worktree and storage folder; a
// bot and Laki AI: what their chat may draw (botWork.ts mediaRoots). Never an SSH host's, an archived or a Recording
// mode's hidden workspace, nor git's folder, an .env, a secret's file, the vault or kept chats, however the case is
// written, nor a key or a sign-in of your home folder (S53: a Terminals agent's folder is ~), nor by a link that leads out. One that's refused and one that isn't there say the same, and no answer names a
// path the caller didn't. Checked as it's shown and again as it's read (a link may have changed meanwhile). You, from
// your own terminal, may show every file (showCards.ts)
import { readFileSync, realpathSync, statSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, extname, isAbsolute, join, relative, sep } from 'node:path'
import type { ShowKind } from '../shared/showQueue.ts'
import { AGENT_WRITES, LINUX_SECRET_HOME, SECRET_FILES, SECRET_HOME } from '../shared/wrap.ts'
import { mediaRoots } from './botWork.ts'
import { state } from './core.ts'
import { dir } from './dir.ts'
import { keepIn } from './pasted.ts'
import { hidden } from './phone.ts'

export type ShowCaller = { ws: string } | { chat: string } // an agent's workspace; a bot's or Laki AI's chat
// ws: whose it is (none: a bot's own or a project's); rel: from root, its worktree (wt) or storage folder
export type ShownFile = { ws?: string; root: string; path: string; rel: string; kind: ShowKind; wt?: true }

const KINDS: [RegExp, ShowKind][] = [
  [/^(png|jpe?g|webp|gif|svg|avif)$/, 'image'], [/^(mp4|webm|mov|m4v)$/, 'video'], [/^html?$/, 'page'], [/^(md|markdown)$/, 'md'], [/^pdf$/, 'pdf'],
  [/^(txt|log|csv|tsv|json|ya?ml|toml|xml|tsx?|jsx?|mjs|cjs|css|scss|py|rb|go|rs|java|kt|swift|c|h|cc|cpp|sh|sql|diff|patch)$/, 'text'],
]
export const kindOfFile = (path: string): ShowKind => KINDS.find(([re]) => re.test(extname(path).slice(1).toLowerCase()))?.[1] ?? 'file'
// never shown, whatever the disk calls it (macOS's doesn't mind the case); in a storage folder nothing hidden, nor chats/
export const showDenied = (rel: string, storage: boolean) =>
  rel.split(/[\\/]+/).filter(Boolean).some((s, i) => /^\.(git|env.*|laki-secrets|vault)$/i.test(s) || (storage && (s.startsWith('.') || (i === 0 && /^chats$/i.test(s)))))
// S53: what a sandboxed agent may not read either (shared/wrap.ts), by its real path: keys and sign-ins under home
// (~/.ssh, ~/.kube, a browser's profile, an agent's auth.json); a registry's, git's or docker's password file wherever
// it is (a project's .npmrc); and Laki's data folder (its token), but for a worktree or a storage folder in it
const SIGN_INS = /^(auth|oauth_creds|\.credentials|\.claude)\.json$/i
export function secretPath(path: string, root: string) {
  const [low, at, home, data] = [path, root, real(homedir()) ?? homedir(), real(dir) ?? dir].map(p => p.toLowerCase()) // a realpath keeps the case it was asked with
  const under = (rel: string) => within(join(home, rel.toLowerCase()), low)
  return [...SECRET_HOME, ...LINUX_SECRET_HOME].some(under) || SECRET_FILES.some(f => low.endsWith(`/${f}`)) || (SIGN_INS.test(basename(path)) && Object.values(AGENT_WRITES).flat().some(under)) || (within(data, low) && (at === data || !within(data, at)))
}

const real = (p: string) => {
  try {
    return realpathSync(p)
  } catch {
    return undefined
  }
}
type Root = { at: string; ws?: string; wt?: true; storage?: true }
export function showRoots(by: ShowCaller): Root[] {
  const of = (w: (typeof state.workspaces)[number]): Root[] => [...(w.path ? [{ at: w.path, ws: w.id, wt: true as const }] : []), ...(w.storage ? [{ at: w.storage, ws: w.id, storage: true as const }] : [])]
  const live = state.workspaces.filter(w => !w.host && !w.archived && !hidden(w))
  const roots = 'ws' in by
    ? live.filter(w => w.id === by.ws || w.from === by.ws).sort((a, b) => +(b.id === by.ws) - +(a.id === by.ws)).flatMap(of) // its own first
    : mediaRoots(by.chat).map((at): Root => live.flatMap(of).find(r => real(r.at) === at) ?? { at })
  return roots.flatMap(r => (at => (at ? [{ ...r, at }] : []))(real(r.at)))
}
const within = (root: string, p: string) => p === root || p.startsWith(root.endsWith(sep) ? root : root + sep)
const NOT = (ref: string) => `${ref}: not a file you can show (one of your workspace's, or of its storage folder, $LAKI_STORAGE_FOLDER)`
export function showFile(by: ShowCaller, ref: unknown, ws?: string /* only this one's */): ShownFile {
  const raw = String(ref ?? '').trim().replace(/^file:\/\//i, '').replace(/^~(?=\/|$)/, homedir())
  if (!raw || raw.includes('\0')) throw new Error('which file: a path')
  const roots = showRoots(by).filter(r => !ws || r.ws === ws)
  for (const at of isAbsolute(raw) ? [raw] : roots.map(r => join(r.at, raw))) {
    const path = real(at)
    // the deepest root that holds it: a storage folder may be in a worktree
    const r = path && roots.filter(x => within(x.at, path)).sort((a, b) => b.at.length - a.at.length)[0]
    if (!r || showDenied(relative(r.at, path), !!r.storage) || secretPath(path, r.at)) continue
    const st = statSync(path, { throwIfNoEntry: false })
    if (!st?.isFile() && !st?.isDirectory()) continue
    return { root: r.at, path, rel: relative(r.at, path), kind: st.isDirectory() ? 'folder' : kindOfFile(path), ...(r.ws && { ws: r.ws }), ...(r.wt && { wt: true as const }) }
  }
  if (isAbsolute(raw) && ['/tmp', '/private/tmp', '/var/folders', '/private/var/folders', tmpdir()].some(t => within(t, raw)) && !existsIn(roots, raw)) throw new Error(`${raw}: Laki shows no temp files: save it in $LAKI_STORAGE_FOLDER/screenshots/ and show that`)
  throw new Error(NOT(String(ref)))
}
// a root of the caller's is itself in a temp folder (a workspace there): the refusal is about the file, not about /tmp
// (by the nearest folder that's there, so one refused and one missing say the same)
const existsIn = (roots: Root[], p: string) => {
  let d = p
  while (!real(d) && dirname(d) !== d) d = dirname(d)
  return roots.some(r => within(r.at, real(d) ?? d))
}
export const shownName = (f: ShownFile) => basename(f.path)

// C11: a picture an agent read or took in its turn (the Reader's thumbnail under a tool line): showFile's checks for the
// workspace itself (its worktree or storage folder, by real path, no link out, no secret's file), a png, jpeg or webp
// only, whose name doesn't look like a secret's, 10 MB at most; as a data URL. One refused and one missing say the same
const PIC = /\.(png|jpe?g|webp)$/i
const SECRETISH = /(^|[-_.])(api[-_]?keys?|secrets?|tokens?|credentials?|passwords?|private)([-_.]|$)/i
const PIC_MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }
// R88: or one Laki keeps for the workspace itself (<data>/images/<ws>: laki browser's screenshots, pasted pictures), by
// its real path in that folder (never another workspace's, nor _global's), the same checks after
function keptPic(ws: string, ref: unknown) {
  const w = state.workspaces.find(x => x.id === ws)
  const root = w && !w.host && !w.archived && !hidden(w) ? real(keepIn('images', ws)) : undefined
  const raw = String(ref ?? '').trim()
  const path = root && raw && !raw.includes('\0') ? real(isAbsolute(raw) ? raw : join(root, raw)) : undefined
  return root && path && basename(root) === ws && within(root, path) ? { path, rel: relative(root, path), kind: kindOfFile(path) } : undefined
}
export function toolPic(p: { ws?: unknown; path?: unknown }) {
  const ws = String(p.ws ?? '')
  const f = (() => {
    try {
      return showFile({ ws }, p.path, ws)
    } catch {
      return keptPic(ws, p.path)
    }
  })()
  if (!f || f.kind !== 'image' || !PIC.test(f.path) || SECRETISH.test(basename(f.path))) throw new Error(`${String(p.path ?? '')}: not a picture of this workspace`)
  const st = statSync(f.path)
  if (!st.isFile() || st.size > 10 << 20) throw new Error(`${String(p.path ?? '')}: not a picture of this workspace`)
  return { image: `data:${PIC_MIME[extname(f.path).slice(1).toLowerCase()]};base64,${readFileSync(f.path).toString('base64')}`, rel: f.rel }
}
