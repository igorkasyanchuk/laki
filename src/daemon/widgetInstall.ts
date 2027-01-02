// F300: an extension from GitHub (owner/repo[#ref][:folder]), any https Git URL, or a bundle somebody made with Export
// (<id>.laki-ext.tgz): into Laki's own folder, off, with where it came from in its store (origin). It's someone else's code
// run as you, so it's guarded as a repo's is (widgets.ts guarded): on only after a look at what it runs (widgetWhat), for the
// files as they were shown, off again once one changes. An update puts the new files in (the studio's Undo has the old ones),
// so it goes off the same way, and the next look starts with what changed since your last yes (widgetSince.ts). Nothing of it
// runs here: no hook, filter or submodule of the repo's, no link out of its folder, FILES and BYTES at most. The user's
// alone (gates.ts): git asks with your own credentials. widgets.ts re-exports it.
// ponytail: a one-file extension has no folder to install (copy the file); a huge repo is still fetched, one commit deep
import { execFile } from 'node:child_process'
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readlinkSync, realpathSync, rmdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { move } from '../shared/conn.ts'
import type { WidgetOrigin } from '../shared/types.ts'
import { listedBytes, tar } from './dataBackup.ts'
import { dir, inRig } from './dir.ts'
import { SAFE_GIT } from './gitFence.ts'
import { fetching, freeId, idFree, KEPT, snapshot, statOf } from './widgetFiles.ts'
import { sinceDir } from './widgetSince.ts'
import { isState, ownFile, shareNames } from './widgetTrust.ts'
import { type Entry, find, home, manifestOf, readStore, scanWidgets, secretsOf, under, widgetHome, widgets, widgetsView, wLog, writeStore } from './widgets.ts'

const FILES = 2000
const BYTES = 16 << 20
const TOO_BIG = `an extension is ${FILES} files and ${BYTES >> 20} MB at most`
const BUNDLE = '.laki-ext.tgz'
type Source = { url: string; ref?: string; subdir?: string } | { file: string }

const HOW = `where from? owner/repo, owner/repo#v1.2:folder, an https Git URL (the same #ref and :folder), or a bundle (~/Downloads/x${BUNDLE})`
export function installFrom(v: unknown): Source {
  const s = typeof v === 'string' ? v.trim() : ''
  if (s.endsWith(BUNDLE)) {
    const file = home(s)
    if (!isAbsolute(file)) throw new Error(`${s}: its full path, or ~/…`)
    return { file }
  }
  // no user, password or query in a URL: a token there would be kept and shown
  const m = /^(?:([\w-]+\/[\w.-]+)|(https:\/\/[^\s/#@?]+\/[^\s#:?]+|file:\/\/[^\s#:?]+))(?:#([^\s:]+))?(?::([^\s:]+))?$/.exec(s)
  if (!m || (m[2]?.startsWith('file:') && !inRig())) throw new Error(HOW)
  const [, short, full, ref, folder] = m
  const subdir = folder?.replace(/^\/+|\/+$/g, '')
  if (ref !== undefined && (!/^\w[\w./+-]{0,199}$/.test(ref) || ref.includes('..'))) throw new Error(`${ref}: a branch, a tag or a whole commit`)
  if (subdir !== undefined && subdir.split('/').some(p => !p || /^(\.{1,2}|\.git)$/i.test(p) || p.startsWith('-'))) throw new Error(`${folder}: a folder of the repo`)
  return { url: short ? `https://github.com/${short.replace(/\.git$/, '')}.git` : full, ...(ref && { ref }), ...(subdir && { subdir }) }
}
export const originSaid = (o: WidgetOrigin) => (o.url ? `${o.url.replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, '')}${o.ref ? `#${o.ref}` : ''}${o.subdir ? `:${o.subdir}` : ''}` : (o.file ?? 'a bundle'))

// git with nothing of the repo's to run; plain: nor of your config (an LFS or another filter), once nothing is fetched
function git(args: string[], plain = false): Promise<string> {
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))), GIT_TERMINAL_PROMPT: '0', ...(plain && { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' }) }
  const only = ['-c', 'protocol.allow=never', ...['https', 'ssh' /* your own insteadOf */, ...(inRig() ? ['file'] : [])].flatMap(p => ['-c', `protocol.${p}.allow=always`])]
  return new Promise((ok, no) =>
    execFile('git', [...SAFE_GIT, ...only, '--literal-pathspecs', ...args], { env, timeout: 120_000, maxBuffer: 16 << 20 }, (e, out, err) => (e ? no(new Error(`git: ${(err || e.message).trim().split('\n').pop()!.replace(/^fatal: /, '')}`)) : ok(out))))
}
// its one folder as it is at that ref, checked out under tmp, and the commit
async function fromGit({ url, ref, subdir }: { url: string; ref?: string; subdir?: string }, tmp: string) {
  const g = join(tmp, 'g')
  await git(['init', '-q', '--template=', g], true)
  await git(['-C', g, 'fetch', '-q', '--depth', '1', '--no-tags', '--no-recurse-submodules', '--', url, ref ?? 'HEAD'])
  const rows = (await git(['-C', g, 'ls-tree', '-r', '-l', '-z', 'FETCH_HEAD', '--', ...(subdir ? [subdir] : [])], true)).split('\0').filter(Boolean)
  if (!rows.length) throw new Error(subdir ? `no folder ${subdir} in it` : 'nothing in it')
  if (rows.length > FILES || rows.reduce((n, l) => n + (Number(l.split(/\s+/)[3]) || 0), 0) > BYTES) throw new Error(`${TOO_BIG}: name its folder (…:folder)`)
  await git(['-C', g, 'checkout', '-q', 'FETCH_HEAD', '--', subdir ?? '.'], true)
  const commit = (await git(['-C', g, 'rev-parse', 'FETCH_HEAD'], true)).trim()
  rmSync(join(g, '.git'), { recursive: true, force: true })
  const d = join(g, subdir ?? '')
  if (!statOf(d)?.isDirectory() || realpathSync(d) !== join(realpathSync(g), subdir ?? '')) throw new Error(`${subdir} isn't a folder of it`)
  return { d, commit }
}
// a bundle: only plain files and folders, none out of it, said by its listing before anything is unpacked (as a backup's)
async function fromBundle(file: string, tmp: string) {
  const st = statSync(file, { throwIfNoEntry: false })
  if (!st?.isFile()) throw new Error(`no such file: ${file}`)
  if (st.size > BYTES) throw new Error(TOO_BIG)
  const names = (await tar(['-tzf', file], 60_000)).split('\n').filter(Boolean)
  const bad = names.find(n => isAbsolute(n) || n.split('/').includes('..'))
  if (bad) throw new Error(`not an extension's bundle: it has ${bad}`)
  const listed = (await tar(['--numeric-owner' /* a name there could read as a size */, '-tvzf', file], 60_000, { LC_ALL: 'C' })).split('\n').filter(Boolean)
  if (listed.some(l => !/^[-d]/.test(l))) throw new Error("not an extension's bundle: it has a link, or something not a file or folder")
  if (listed.length > FILES * 2 || listedBytes(listed.join('\n')) > BYTES) throw new Error(TOO_BIG)
  const d = join(tmp, 'b')
  mkdirSync(d)
  await tar(['-xzf', file, '-C', d], 60_000)
  const one = readdirSync(d)
  return { d: !existsSync(join(d, 'widget.json')) && one.length === 1 ? join(d, one[0]) : d, commit: undefined }
}
// a link may point inside its folder only, by a relative path (it moves)
function linksIn(top: string, d = top) {
  for (const e of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, e.name)
    if (e.isDirectory()) linksIn(top, p)
    else if (e.isSymbolicLink()) {
      const to = readlinkSync(p)
      let real = ''
      try {
        real = realpathSync(p)
      } catch {}
      if (isAbsolute(to) || !under(resolve(dirname(p), to), top) || !under(real, realpathSync(top))) throw new Error(`${p.slice(top.length + 1)} links out of its folder (to ${to})`)
    } else if (!e.isFile()) throw new Error(`${p.slice(top.length + 1)} isn't a file`)
  }
}
async function taken<T>(src: Source, then: (got: { d: string; commit?: string }) => T): Promise<T> {
  const tmp = mkdtempSync(join(dir, '.ext-'))
  try {
    const got = 'file' in src ? await fromBundle(src.file, tmp) : await fromGit(src, tmp)
    const m = manifestOf(got.d)
    if (typeof m === 'string') throw new Error(existsSync(join(got.d, 'widget.json')) ? m : `no widget.json in it${'url' in src && !src.subdir ? ': name its folder (…:folder)' : ''}`)
    linksIn(got.d)
    return then(got) // no await from here on
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

export async function widgetInstall(o: { source: string; id?: string }) {
  const src = installFrom(o.source)
  const git = 'url' in src ? src : undefined
  const had = git && [...widgets.values()].find(w => w.s.origin?.url === git.url && w.s.origin.subdir === git.subdir)
  if (had && o.id === undefined) throw new Error(`it's installed already, as ${had.id}: laki widget update ${had.id}`)
  return taken(src, got => {
    const name = 'file' in src ? basename(src.file, BUNDLE) : basename(src.subdir ?? src.url, '.git')
    const id = o.id === undefined ? freeId(name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'extension') : String(o.id)
    if (!idFree(id)) throw new Error(`${id.slice(0, 80)} is taken, or isn't an id (lowercase letters, digits and dashes)`)
    mkdirSync(widgetHome(), { recursive: true })
    rmSync(sinceDir(id), { recursive: true, force: true }) // an earlier one's of that id: not what you said yes to
    writeStore(id, { on: false, origin: { ...(git ?? { file: basename((src as { file: string }).file) }), ...(got.commit && { commit: got.commit }), at: Date.now() } }) // before its files: never there unguarded
    move(got.d, join(widgetHome(), id))
    scanWidgets()
    const w = widgetsView().find(x => x.id === id)!
    wLog({ id }, `installed from ${w.origin?.from}${got.commit ? ` at ${got.commit.slice(0, 12)}` : ''}: off until you look`)
    return { id, from: w.origin!.from, ...(got.commit && { commit: got.commit }), widget: w }
  })
}

// Check for update: the newest commit of its ref; another one's files go in, and scanWidgets turns it off when one that
// counts changed. Its settings, data and secrets stay, its own node_modules and what it wrote in its folder (its state) too
export async function widgetUpdate(o: { id: string }) {
  const w = find(String(o.id))
  const { url, ref, subdir, commit } = w.s.origin ?? {}
  const d = join(widgetHome(), w.id)
  if (!url || w.dir !== d) throw new Error(`${w.m.name || w.id} wasn't installed from Git: nothing to update it from`)
  return taken({ url, ref, subdir }, got => {
    if (got.commit === commit) return { id: w.id, updated: false, commit }
    if (widgets.get(w.id)?.dir !== d || !statOf(d)?.isDirectory()) throw new Error(`${w.id} isn't in Laki's folder now`)
    if (fetching(w.id)) throw new Error(`${w.m.name || w.id} is fetching: try again in a moment`)
    const was = !!readStore(w.id).on
    snapshot(w.id, d)
    clear(w, d, got.d)
    cpSync(got.d, d, { recursive: true, verbatimSymlinks: true })
    const st = readStore(w.id)
    writeStore(w.id, { ...st, origin: { ...st.origin!, commit: got.commit, at: Date.now() } })
    scanWidgets()
    const now = widgetsView().find(x => x.id === w.id)
    wLog({ id: w.id }, `updated from ${commit?.slice(0, 12) ?? 'the version you went back to'} to ${got.commit?.slice(0, 12)}`)
    return { id: w.id, updated: true, commit: got.commit, ...(was && !now?.on && { off: true }), widget: now }
  })
}

// the old version's files go, but what stays: never a link, nor anything where the new one has something of that name (the new
// files would go in through it)
function clear(w: Entry, d: string, now: string, rel = '') {
  for (const e of readdirSync(join(d, rel), { withFileTypes: true })) {
    const n = join(rel, e.name)
    const at = statOf(join(now, n))
    if (!at && ((!rel && KEPT.test(n)) || (!e.isSymbolicLink() && isState(w, n, e.isDirectory())))) continue
    if (e.isDirectory() && (!at || at.isDirectory())) {
      clear(w, d, now, n)
      if (!at && !readdirSync(join(d, n)).length) rmdirSync(join(d, n))
    } else rmSync(join(d, n), { recursive: true, force: true })
  }
}

// Export: its folder's files as one bundle, in Downloads (out: where, a full path). Not its settings, data, log or secrets
// (they live beside it), a secret's default in widget.json, hidden files, node_modules, nor what it writes (its state)
export async function widgetExport(o: { id: string; out?: string }) {
  const w = find(String(o.id))
  if (w.file) throw new Error(`${w.m.name || w.id} is one file: share ${join(w.dir, w.file)} itself`)
  const names = shareNames(w, FILES + 1)
  if (names.length > FILES) throw new Error(TOO_BIG)
  const id = w.project ? w.id.slice(w.project.length + 1) : w.id
  const free = (d: string, n = 1): string => (p => (existsSync(p) ? free(d, n + 1) : p))(join(d, `${id}${n > 1 ? `-${n}` : ''}${BUNDLE}`))
  const down = join(homedir(), 'Downloads')
  const to = o.out === undefined ? free(existsSync(down) ? down : homedir()) : home(String(o.out))
  if (!isAbsolute(to) || !to.endsWith(BUNDLE)) throw new Error(`out: a full path that ends in ${BUNDLE}`)
  if (existsSync(to)) throw new Error(`${to} is there already`)
  const kept = Object.entries(secretsOf(w.id)).filter(([, v]) => v.length >= 8)
  const tmp = mkdtempSync(join(dir, '.ext-'))
  try {
    let bytes = 0
    for (const n of names) {
      let b = ownFile(w, n)
      if (!b) throw new Error(`${n} links out of its folder`)
      if ((bytes += b.length) > BYTES) throw new Error(TOO_BIG)
      if (n === 'widget.json') b = Buffer.from(bare(b.toString('utf8')))
      const leak = kept.find(([, v]) => b!.includes(v))
      if (leak) throw new Error(`${n} has the value of its secret setting ${leak[0]}: take it out first`)
      const p = join(tmp, 'x', n)
      mkdirSync(dirname(p), { recursive: true })
      writeFileSync(p, b)
      chmodSync(p, lstatSync(realpathSync(join(w.dir, n))).mode & 0o111 ? 0o755 : 0o644)
    }
    await tar(['-czf', join(tmp, 'b'), '-C', join(tmp, 'x'), ...readdirSync(join(tmp, 'x')).map(n => `./${n}`)], 60_000)
    move(join(tmp, 'b'), to)
    wLog(w, `exported to ${to}`)
    return { path: to, bytes: statSync(to).size, files: names.length }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}
// widget.json with no secret setting's default
function bare(text: string) {
  const m = JSON.parse(text) as { config?: Record<string, { type?: unknown; default?: unknown } | null> }
  const has = Object.values(m.config ?? {}).filter(v => v && typeof v === 'object' && v.type === 'secret' && v.default)
  for (const v of has) delete v!.default
  return has.length ? `${JSON.stringify(m, null, 2)}\n` : text
}
