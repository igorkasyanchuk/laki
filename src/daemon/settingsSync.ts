// Settings › General › Sync, laki sync: your settings (profiles, prompt templates and the rest), workflows and extensions
// kept the same on two Macs through a private git repo of yours. A clone in <data>/sync holds settings.json (the
// settings without this Mac's own: LOCAL), workflows/ and widgets/. A sync, only when you ask: what's here written
// into the clone and committed, then (unless Only send) the repo's merged in and read back here, then (unless Only bring
// in) pushed. A conflict is never resolved on its own: it waits in the clone (its files) for Finish (after you or an
// agent fix them) or Undo the pull. What changed here meanwhile (R112: while a conflict waited or a fetch ran) is merged
// in too before anything is read back. A value that looks like a secret stops it before the commit, unless sent anyway.
// S33: a link and a secret's file (.env, a .pem, a .key) are never taken, either way, and what's here of them stays; git
// there makes no link and runs no hook.
// The user's alone: gates.ts
import { createHash, type Hash } from 'node:crypto'
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { hostname } from 'node:os'
import { basename, join } from 'node:path'
import { READS_ENV, secretsIn } from '../shared/secrets.ts'
import { SECRET_FIELD } from '../shared/env.ts'
import { isObj } from '../shared/small.ts'
import type { Settings, WidgetOrigin } from '../shared/types.ts'
import { exec, git as gitAt, log, save, settingsOk, settingsSet, state } from './core.ts'
import { restoring } from './dataBackup.ts'
import { dir } from './dir.ts'
import { SAFE_GIT, safeGitEnv } from './gitFence.ts'
import { policy } from './policy.ts'
import { readStore, scanWidgets, widgetHome, writeStore } from './widgets.ts'

export const syncDir = () => join(dir, 'sync')
// this Mac's own: paths, its remote access and tunnels, keys and secrets' stores, where windows sit, what it was asked
const LOCAL = /^(remote|tunnel|backup|push|ptyHost|hotkey|floaterAt|panelAt|notch)|(Asked|Seen|Offered)$/
const LOCAL_KEYS = new Set(['storageDir', 'widgetDirs', 'worktrees', 'accounts', 'accountUse', 'quotaSources', 'seenVersion', 'env', 'keys', 'webhook', 'aiEndpoint', 'termShell', 'tmExclude', 'spotlightExclude', 'botsPaused', 'widgetDev', 'widgetDevAgent', 'outProxy', 'inHooks', 'allowHeadless'])
const synced = (k: string) => !LOCAL.test(k) && !LOCAL_KEYS.has(k)
const SKIP = new Set(['node_modules', '.git', '.DS_Store'])
const SECRET_FILE = /^\.env(\..*)?$|\.(pem|key)$/i
const isLink = (f: string) => !!lstatSync(f, { throwIfNoEntry: false })?.isSymbolicLink()
const isDir = (f: string) => !!lstatSync(f, { throwIfNoEntry: false })?.isDirectory()
const left = (f: string) => SECRET_FILE.test(basename(f)) || isLink(f) // not synced, and this Mac's to keep
// one's folder for the other's: never a link of either (written through, it would change what it names), nor SKIP's
const copy = (from: string, to: string) => cpSync(from, to, { recursive: true, filter: (f, t) => f === from || (!SKIP.has(basename(f)) && !left(f) && !isLink(t)) })
// workflows/ and widgets/ here, by their real paths: the folder itself may be a link of yours
const folders = () => [['workflows', join(dir, 'workflows')], ['widgets', widgetHome()]].map(([name, d]) => [name, existsSync(d) ? realpathSync(d) : d])
const at = () => ({ path: syncDir() })
const GIT = [...SAFE_GIT, '-c', 'core.symlinks=false'] // a link in the repo: a small text file here
const git = (at: { path: string }, ...args: string[]) => gitAt(at, ...GIT, ...args)
const NET = { timeout: 120_000, env: { ...safeGitEnv(process.env), GIT_TERMINAL_PROMPT: '0' } } // never a prompt nobody sees (ssh: the user's own setup, no tty here)
const net = (...args: string[]) => exec(at(), 'git', [...GIT, ...args], NET).then(r => r.stdout.trim())
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sorted((v as Record<string, unknown>)[k])])) : v)

// what's here, into the clone: one key a line or so, sorted, so two Macs' changes to different settings merge
const settingsText = () => `${JSON.stringify(sorted(Object.fromEntries(Object.entries(state.settings ?? {}).filter(([k, v]) => synced(k) && v !== undefined))), null, 2)}\n`
// F300: where its installed extensions came from, by id (extensions.json): without it, someone else's would be one of yours on
// the other Mac, with no look and no sandbox
const ORIGINS = 'extensions.json'
const exts = () => (existsSync(widgetHome()) ? readdirSync(widgetHome()).filter(n => isDir(join(widgetHome(), n))) : [])
const originsText = () => (o => (Object.keys(o).length ? `${JSON.stringify(sorted(o), null, 2)}\n` : ''))(Object.fromEntries(exts().flatMap(id => (from => (from ? [[id, from]] : []))(readStore(id).origin))))
// read before anything of src goes in: one that doesn't read stops it, never someone else's extension in as yours
function originsOf(src: string): Record<string, unknown> | undefined {
  const f = join(src, ORIGINS)
  if (!existsSync(f) || isLink(f)) return
  let o: unknown
  try {
    o = JSON.parse(readFileSync(f, 'utf8'))
  } catch {}
  if (!isObj(o)) throw new Error(`${f} doesn't read: an object of where each extension came from. Nothing was brought in`)
  return o
}
const originsNo = () => {
  try {
    originsOf(syncDir())
  } catch (e) {
    return (e as Error).message
  }
}
function originsIn(src: string, theirs: Record<string, unknown>) {
  for (const id of exts()) {
    const o = Object.hasOwn(theirs, id) ? theirs[id] : undefined
    if (!isObj(o)) {
      if (src !== syncDir() && isDir(join(src, 'widgets', id)) && readStore(id).origin) writeStore(id, { ...readStore(id), origin: undefined }) // a copy of this Mac's own put back: yours then, yours again
      continue
    }
    const words = Object.fromEntries(['url', 'ref', 'subdir', 'commit', 'file'].flatMap(k => (typeof o[k] === 'string' ? [[k, o[k]]] : [])))
    writeStore(id, { ...readStore(id), origin: { ...words, at: Number(o.at) || Date.now() } as WidgetOrigin })
  }
}
function writeOut() {
  rmSync(join(syncDir(), ORIGINS), { force: true })
  if (originsText()) writeFileSync(join(syncDir(), ORIGINS), originsText())
  rmSync(join(syncDir(), 'settings.json'), { force: true }) // a link an older clone has there: never written through
  writeFileSync(join(syncDir(), 'settings.json'), settingsText())
  for (const [name, from] of folders()) {
    const to = join(syncDir(), name)
    rmSync(to, { recursive: true, force: true })
    if (existsSync(from)) copy(from, to)
  }
}
// a file or a folder as writeOut would write it, into h
function hashIn(h: Hash, f: string, rel: string): Hash {
  if (!isDir(f)) return h.update(readFileSync(f))
  for (const n of readdirSync(f).sort()) if (!SKIP.has(n) && !left(join(f, n))) hashIn(h.update(`\0${rel}/${n}\0`), join(f, n), `${rel}/${n}`)
  return h
}
// what writeOut would write, as one hash: the same as at the last look, nothing here changed since
function hereKey() {
  const h = createHash('sha1').update(settingsText()).update(originsText())
  for (const [name, from] of folders()) if (existsSync(from)) hashIn(h, from, name)
  return h.digest('hex')
}
// the clone's, here: its settings over ours (a synced one it lacks: gone), its workflows and extensions for ours
function readIn(src = syncDir()) { // src: the clone, or a copy aside() kept (F97)
  const origins = originsOf(src)
  const f = join(src, 'settings.json')
  if (existsSync(f) && !isLink(f)) {
    const theirs = JSON.parse(readFileSync(f, 'utf8')) as Settings
    const managed = policy()?.settings ?? {} // your organization's: as its policy has them, never the repo's (settingsSet refuses)
    const patch: Record<string, unknown> = Object.fromEntries(Object.entries(theirs).filter(([k]) => synced(k) && !(k in managed)))
    for (const k of Object.keys(state.settings ?? {})) if (synced(k) && !(k in managed) && !(k in patch)) patch[k] = undefined
    // a value it can't take (another version's, a hand edit): that one stays as it is here, the rest comes in
    for (const [k, v] of Object.entries(patch))
      try {
        settingsOk({ [k]: v } as Settings)
      } catch (e) {
        delete patch[k]
        log(`settings sync: ${k} left as it is here: ${(e as Error).message}`)
      }
    settingsSet(patch as Settings)
  }
  for (const [name, into] of folders()) {
    const from = join(src, name)
    if (lstatSync(from, { throwIfNoEntry: false }) && !isDir(from)) continue // a file or a link by its name: nothing of ours goes for it
    mkdirSync(into, { recursive: true })
    prune(from, into)
    if (isDir(from)) copy(from, into)
  }
  if (origins) originsIn(src, origins)
  scanWidgets()
}

// what the clone lacks, gone here too, inside folders as well (cpSync only adds); never SKIP's (an extension's
// node_modules), nor what's left here: a folder of nothing else was never sent, so it isn't gone there
const onlyLeft = (f: string): boolean => left(f) || (isDir(f) && readdirSync(f).every(n => onlyLeft(join(f, n))))
const holds = (f: string): boolean => left(f) || (isDir(f) && readdirSync(f).some(n => !SKIP.has(n) && holds(join(f, n))))
// what it takes away, by path; dry: only said
function prune(from: string, into: string, dry = false): string[] {
  const gone: string[] = []
  for (const n of readdirSync(into)) {
    if (SKIP.has(n) || onlyLeft(join(into, n))) continue
    const was = lstatSync(join(from, n), { throwIfNoEntry: false })
    const is = isDir(join(into, n))
    if (is && (!was || was.isDirectory())) {
      gone.push(...prune(join(from, n), join(into, n), dry))
      if (!dry && !was && !holds(join(into, n))) rmSync(join(into, n), { recursive: true, force: true }) // an extension removed there: its .env here stays, the only copy
    } else if (!was || was.isDirectory() !== is) gone.push(join(into, n)), dry || rmSync(join(into, n), { recursive: true, force: true })
  }
  return gone
}
// R147: this Mac's workflows and extensions the clone lacks, by name, and whether taking its side in removes anything here
const taken = (name: string, src = syncDir()) => (f => !lstatSync(f, { throwIfNoEntry: false }) || isDir(f))(join(src, name)) // readIn's: a file or a link by that name: left
const lacks = () => Object.fromEntries(folders().map(([name, into]) => [name, existsSync(into) && taken(name) ? readdirSync(into).filter(n => !SKIP.has(n) && !onlyLeft(join(into, n)) && !lstatSync(join(syncDir(), name, n), { throwIfNoEntry: false })).sort() : []])) as { workflows: string[]; widgets: string[] }
const removes = () => folders().some(([name, into]) => existsSync(into) && taken(name) && prune(join(syncDir(), name), into, true).length > 0)
// R167: a folder here where the repo has a file, with what's never sent in it (a secret's file, a link): taking that file in
// would remove the only copy (aside leaves those out too), so nothing is read in. Said by path, the first 3; none: undefined
function onlyHere(src = syncDir()): string | undefined {
  const at: string[] = []
  const held = (f: string): string[] => (left(f) ? [basename(f)] : isDir(f) ? readdirSync(f).flatMap(n => (SKIP.has(n) ? [] : held(join(f, n)))) : [])
  const walk = (from: string, into: string, rel: string) => {
    for (const n of readdirSync(into)) {
      const [there, here] = [join(from, n), join(into, n)]
      if (SKIP.has(n) || left(here) || !isDir(here) || !lstatSync(there, { throwIfNoEntry: false })) continue
      if (isDir(there)) walk(there, here, `${rel}/${n}`)
      else if (holds(here)) at.push(`${rel}/${n} here has files Sync never sends (${[...new Set(held(here))].slice(0, 3).join(', ')})`)
    }
  }
  for (const [name, into] of folders()) if (existsSync(into) && isDir(join(src, name))) walk(join(src, name), into, name)
  return at.length ? `${at.slice(0, 3).join('; ')}${at.length > 3 ? ` and ${at.length - 3} more` : ''}: ${src === syncDir() ? 'the repository' : 'the copy'} has a file by that name. Move them, then ${src === syncDir() ? 'sync' : 'try'} again` : undefined
}
// what's here now, kept beside before the repo's goes over it: the synced settings, workflows and extensions, links and
// secrets' files left out as the clone leaves them (readIn leaves those here). Its path; it throws: nothing is read in
const ASIDES = 5 // ponytail: the newest five kept, by their names
function aside(keep = '') { // keep: the copy being put back, never pruned under it
  const to = join(dir, `sync-before-${new Date().toISOString().replace(/[:.]/g, '-')}`)
  mkdirSync(to, { mode: 0o700 })
  try {
    writeFileSync(join(to, 'settings.json'), settingsText(), { mode: 0o600 })
    writeFileSync(join(to, ORIGINS), originsText() || '{}\n')
    for (const [name, from] of folders()) if (existsSync(from)) copy(from, join(to, name))
  } catch (e) {
    rmSync(to, { recursive: true, force: true })
    throw e
  }
  for (const old of readdirSync(dir).filter(n => n.startsWith('sync-before-')).sort().slice(0, -ASIDES)) if (old !== keep) rmSync(join(dir, old), { recursive: true, force: true })
  log(`sync: what was here is kept in ${to}`)
  return to
}

// F97: what was here before a sync (the newest copy, or one by its folder's name), put back: its settings, workflows and
// extensions for what's here now, which is kept aside first, so this can be put back too. dryRun: only what it would change.
// Syncing goes on: the next Sync now sends it to your other Mac
const ASIDE = /^sync-before-[\dTZ-]+$/
function back(p: { at?: string; dryRun?: boolean }) {
  if (merging()) throw new Error('A conflict waits: Finish sync or Undo the pull first')
  if (restoring()) throw new Error('A restore is under way')
  if (p.at !== undefined && !ASIDE.test(String(p.at))) throw new Error('at: a sync-before-… folder of Laki\'s')
  const name = p.at ?? readdirSync(dir).filter(n => ASIDE.test(n) && isDir(join(dir, n))).sort().at(-1)
  const src = name && join(dir, name)
  // the last sync removed nothing here, so it kept no copy (R147): the newest is an earlier one's, put back only by its name
  if (src && p.at === undefined && !p.dryRun && state.sync?.kept !== undefined && state.sync.kept !== name) throw new Error(`The last sync removed nothing here, so it kept no copy. The newest is from an earlier one: laki sync back ${name}`)
  if (!src || !isDir(src)) throw new Error(p.at ? `${p.at}: no such copy any more` : 'Nothing to put back: no sync has replaced anything here')
  const kept = (f => (existsSync(f) && !isLink(f) ? (JSON.parse(readFileSync(f, 'utf8')) as Record<string, unknown>) : {}))(join(src, 'settings.json'))
  const now = JSON.parse(settingsText()) as Record<string, unknown>
  const names = (d: string) => (isDir(d) ? readdirSync(d).filter(n => !SKIP.has(n) && !onlyLeft(join(d, n))) : [])
  const diff = (which: 'come' | 'go') => Object.fromEntries(folders().map(([n, here]) => (([a, b]) => [n, a.filter(x => !b.includes(x))])(which === 'come' ? [names(join(src, n)), names(here)] : [names(here), names(join(src, n))]))) as { workflows: string[]; widgets: string[] }
  const other = (a: string, b: string) => isDir(a) !== isDir(b) || hashIn(createHash('sha1'), a, '').digest('hex') !== hashIn(createHash('sha1'), b, '').digest('hex')
  const changed = Object.fromEntries(folders().map(([n, here]) => [n, names(here).filter(x => names(join(src, n)).includes(x) && other(join(src, n, x), join(here, x)))])) as { workflows: string[]; widgets: string[] } // there both times, not the same inside
  const r = { back: name, settings: [...new Set([...Object.keys(kept), ...Object.keys(now)])].filter(k => synced(k) && JSON.stringify(kept[k]) !== JSON.stringify(now[k])).length, come: diff('come'), go: diff('go'), changed }
  if (p.dryRun) return { ...syncView(), ...r, dryRun: true }
  const no = onlyHere(src)
  if (no) throw new Error(no)
  const was = aside(name)
  if (state.sync) (state.sync = { ...state.sync, kept: basename(was) }), save()
  // a folder the copy never had (none here then): empty, so what came since goes
  for (const [n] of folders()) mkdirSync(join(src, n), { recursive: true })
  readIn(src)
  log(`sync: ${name} put back`)
  return { ...syncView(), ...r, aside: was }
}
export const syncBack = (p: { at?: string; dryRun?: boolean } = {}) => one(() => back(p))

// what this commit would add that looks like a secret: a token's shape, a private key, or a secret-named field or
// variable with a value (not read from elsewhere: API_KEY=$KEY, = process.env.KEY)
function secretsOf(diff: string) {
  const out: { file: string; kind: string }[] = []
  const heads = (state.settings?.mcp ?? []).flatMap(s => Object.entries(s.headers ?? {}).flatMap(([k, v]) => (v.replace(/^Bearer\b/i, '').trim() ? [[k, `${JSON.stringify(k)}: ${JSON.stringify(v)}`]] : []))) // C68: a secret whatever its name
  let file = ''
  for (const l of diff.split('\n')) {
    if (l.startsWith('+++ ')) file = l.slice(6)
    else if (l.startsWith('+') && file) {
      const n = out.length
      for (const s of secretsIn(l)) out.push({ file, kind: s.kind })
      if (/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(l) && !out.some(x => x.file === file && x.kind === 'private key')) out.push({ file, kind: 'private key' })
      const m = l.match(/"([A-Za-z0-9_]+)":\s*"([^"]{8,})"/) ?? l.match(/^\+?\s*(?:export\s+)?([A-Za-z0-9_]+)\s*=\s*['"]?(?!\$)([^\s'"]{8,})/)
      if (m && !READS_ENV.test(m[2]) && SECRET_FIELD.some(re => re.test(m[1])) && !out.some(x => x.file === file && x.kind === m[1])) out.push({ file, kind: `${m[1]}'s value` })
      const head = out.length === n && heads.find(([, text]) => l.includes(text))
      if (head) out.push({ file, kind: `${head[0]}'s value` })
    }
  }
  return out
}
async function commit(send?: boolean) {
  writeOut()
  await git(at(), 'add', '-A')
  if (!(await git(at(), 'status', '--porcelain'))) return
  const found = send ? [] : secretsOf(await git(at(), 'diff', '--cached', '-U0'))
  if (found.length) {
    await git(at(), 'reset', '-q')
    return found
  }
  await git(at(), ...(await who()), 'commit', '-q', '-m', `Laki on ${hostname()}`)
}
const who = async () => ((await git(at(), 'config', 'user.email').catch(() => '')) ? [] : ['-c', 'user.name=Laki', '-c', 'user.email=laki@localhost']) // a Mac with no git identity: Laki's
const branch = () => state.sync?.branch ?? 'main'
const conflicts = () => git(at(), 'diff', '--name-only', '--diff-filter=U').then(o => o.split('\n').filter(Boolean))
const merging = () => existsSync(join(syncDir(), '.git', 'MERGE_HEAD'))
async function push() {
  await net('push', '-q', 'origin', `HEAD:${branch()}`).catch((e: Error) => {
    throw new Error(/rejected|fetch first|non-fast-forward/.test(e.message) ? 'The repo has newer changes: Sync now or Only bring in first' : `git push: ${e.message.split('\n').find(l => /fatal|error/.test(l)) ?? e.message}`)
  })
}
const done = (o: object = {}) => ((state.sync = { ...state.sync!, at: Date.now(), mode: undefined, mine: undefined, was: undefined }), save(), { ...o, ...syncView() })
const head = (ref = 'HEAD') => git(at(), 'rev-parse', '--verify', '--quiet', ref).catch(() => '')
export const syncView = () => (state.sync ? { repo: state.sync.repo, branch: branch(), at: state.sync.at, dir: syncDir() } : { repo: undefined })

// one call at a time: a status's writeOut between another's writeOut and add -A would commit its folders half copied
let line: Promise<unknown> = Promise.resolve()
const one = <T>(f: () => T | Promise<T>): Promise<T> => {
  const p = line.then(f)
  line = p.catch(() => {})
  return p
}
export const syncStatus = (p: { fetch?: boolean }) => one(() => status(p))
export const syncSetup = (p: { repo?: string; create?: string; first?: 'merge' | 'theirs'; send?: boolean }) => one(() => setup(p))
export const syncRun = (p: { mode?: 'both' | 'pull' | 'push'; send?: boolean }) => one(() => run(p))
export const syncResolve = (p: { undo?: boolean }) => one(() => resolve(p))
export const syncStop = () => one(stopped)

// Settings › General › Sync's state: the repo and, with fetch, how far each side is ahead; a merge waiting: its files
async function status(p: { fetch?: boolean }) {
  if (!state.sync || !existsSync(syncDir())) return { repo: undefined }
  if (merging()) return { ...syncView(), conflicts: await conflicts() }
  if (p.fetch) await net('fetch', '-q', 'origin').catch(() => {})
  writeOut()
  const mine = !!(await git(at(), 'status', '--porcelain'))
  const [behind, ahead] = await git(at(), 'rev-list', '--left-right', '--count', `origin/${branch()}...HEAD`).then(o => o.split(/\s+/).map(Number), () => [0, 0])
  return { ...syncView(), theirs: behind > 0, mine: mine || ahead > 0 }
}

// connect: a repo of yours (owner/name or a git URL), or create: a new private one on GitHub (gh). first: when both
// sides have settings, merge (both, as a sync's merge, conflicts and all) or theirs (the repo's over these)
async function setup(p: { repo?: string; create?: string; first?: 'merge' | 'theirs'; send?: boolean }) {
  if (state.sync && existsSync(syncDir())) throw new Error(`Syncing with ${state.sync.repo} already: Stop syncing first`)
  let repo = String(p.repo ?? '').trim()
  if (p.create) {
    const name = String(p.create).trim()
    if (!/^[\w.][\w.-]*(\/[\w.-]+)?$/.test(name)) throw new Error('A repo name: letters, digits, . - _')
    const r = await exec({ path: dir }, 'gh', ['repo', 'create', name, '--private', '--description', "Laki's settings (Settings › General › Sync)"], { timeout: 60_000, why: 'sync' })
    repo = r.stdout.trim().split('\n').pop()!.replace(/^https:\/\/github\.com\//, '')
  }
  if (!repo) throw new Error('Give a repo (owner/name or its git URL), or a name for a new one')
  if (/^-|[\x00-\x1f\x7f]/.test(repo)) throw new Error("Not a repo: owner/name or its git URL, not starting with a - nor holding a control character")
  const gh = /^[\w.-]+\/[\w.-]+$/.test(repo) || /github\.com[:/]/.test(repo)
  if (gh) {
    const v = await exec({ path: dir }, 'gh', ['repo', 'view', repo, '--json', 'visibility,nameWithOwner'], { timeout: 60_000, why: 'sync' }).then(r => JSON.parse(r.stdout) as { visibility: string; nameWithOwner: string }, (e: Error) => {
      throw new Error(`gh repo view ${repo}: ${e.message.split('\n').find(Boolean)}`)
    })
    if (v.visibility === 'PUBLIC') throw new Error(`${v.nameWithOwner} is public: your settings go only to a private repo`)
    repo = v.nameWithOwner
  } // ponytail: off GitHub its visibility can't be asked; a git URL there is taken as yours
  rmSync(syncDir(), { recursive: true, force: true })
  if (gh) await exec({ path: dir }, 'gh', ['repo', 'clone', repo, syncDir(), '--', '-q', '-c', 'core.symlinks=false'], { ...NET, why: 'sync' })
  else await exec({ path: dir }, 'git', [...GIT, 'clone', '-q', '-c', 'core.symlinks=false', '--', repo, syncDir()], NET) // kept in the clone's config too: yours or an agent's git there, for a conflict
  const b = (await git(at(), 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD').catch(() => '')).replace(/^origin\//, '') || (await git(at(), 'symbolic-ref', '--short', 'HEAD').catch(() => 'main'))
  if (b.startsWith('-')) throw new Error(`its default branch, ${b}, starts with a -`)
  state.sync = { repo, branch: b }
  save()
  const theirs = existsSync(join(syncDir(), 'settings.json'))
  if (!theirs) return run({ mode: 'push' }).catch(e => (stop(), Promise.reject(e))) // empty: this Mac's go up
  if (!p.first) return (gone => (stop(), { repo, ask: true, lacks: gone }))(lacks()) // Merge both or Use the repository's: Settings asks, then connects again with it
  if (p.first === 'theirs') {
    const no = onlyHere() ?? originsNo()
    if (no) return stop(), Promise.reject(new Error(no))
    let kept: string
    try {
      kept = aside()
    } catch (e) {
      stop()
      throw new Error(`What's here couldn't be kept first, so nothing changed: ${(e as Error).message}`)
    }
    state.sync = { ...state.sync!, kept: basename(kept) }
    return readIn(), done({ aside: kept })
  }
  // merge both: this Mac's as a commit of its own, merged with the repo's as two Macs' would be
  await git(at(), 'checkout', '-q', '--orphan', 'laki-here')
  await git(at(), 'rm', '-rq', '--cached', '--ignore-unmatch', '.')
  await git(at(), 'clean', '-fdq')
  const secrets = await commit(p.send)
  if (secrets) {
    stop()
    throw new Error(`This looks like a secret: ${secrets.map(x => `${x.kind} in ${x.file}`).join(', ')}. Nothing was sent: change it, then connect again`)
  }
  const mine = await head()
  await git(at(), 'checkout', '-q', '-f', b)
  state.sync = { ...state.sync!, mine }
  return mergeIn('both', 'laki-here', p.send)
}
const stop = () => (rmSync(syncDir(), { recursive: true, force: true }), (state.sync = undefined), save())
function stopped() {
  stop()
  log('sync: stopped; the repo keeps what it has')
  return { repo: undefined }
}

// ref merged in: undefined, or the files in conflict, left in the clone
async function merge(mode: 'both' | 'pull', ref: string) {
  if (await git(at(), ...(await who()), 'merge', '-q', '--no-edit', '--allow-unrelated-histories', ref).then(() => true, () => false)) return
  const files = await conflicts()
  if (!files.length) throw new Error('git merge failed: see the clone in Settings › General › Sync')
  state.sync = { ...state.sync!, mode }
  save()
  log(`sync: a conflict in ${files.join(', ')}`)
  return files
}
async function mergeIn(mode: 'both' | 'pull', ref: string, send?: boolean) {
  save() // state.sync's mine
  const files = await merge(mode, ref)
  return files ? { ...syncView(), conflicts: files } : finish(mode, send)
}

// R112: the merge made, before it's read in: what changed here since this Mac's commit (state.sync.mine) goes in first,
// as a commit on top of it (a branch of its own, laki-since; never laki-here, the first connect's) merged like the rest:
// a conflict waits again, a secret stops it as commit()'s does, nothing here touched. Looked at again until nothing has
// changed since the last look: no await between that and readIn. Stopped on the way (a secret, a crash): the next sync goes on here
async function finish(mode: 'both' | 'pull', send?: boolean) {
  const bad = originsNo()
  if (bad) {
    // the merge undone, as Undo the pull does: the next sync fetches again, its fix too
    if (state.sync?.was) await git(at(), 'reset', '-q', '--hard', state.sync.was), (state.sync = { ...state.sync, mode: undefined, mine: undefined, was: undefined }), save()
    else stop()
    throw new Error(bad)
  }
  for (let n = 0; ; n++) {
    const key = hereKey()
    const r = await since(mode, send)
    if (r) return { ...syncView(), ...r }
    if (hereKey() === key) break
    if (n === 9) throw new Error('Your settings, workflows or extensions kept changing meanwhile: Sync now again')
  }
  const no = onlyHere()
  if (no) throw new Error(no) // state.sync.mine stays: the next sync goes on here
  const kept = removes() ? aside() : undefined
  const had = hereKey()
  readIn()
  // read in: nothing to go on with, so a push that's refused leaves a next sync that fetches
  state.sync = { ...state.sync!, mode: undefined, mine: undefined, was: undefined, kept: kept ? basename(kept) : hereKey() === had ? state.sync!.kept /* F97: nothing came in: sync back is still the one before's */ : '' }
  save()
  await git(at(), 'branch', '-q', '-D', 'laki-here').catch(() => {})
  if (mode === 'both') await push()
  return done(kept ? { aside: kept } : {})
}
async function since(mode: 'both' | 'pull', send?: boolean) {
  const mine = state.sync?.mine
  if (!mine) return
  await git(at(), 'checkout', '-q', '-f', '-B', 'laki-since', mine)
  let made = ''
  let found: ReturnType<typeof secretsOf> = []
  try {
    writeOut()
    await git(at(), 'add', '-A')
    if (await git(at(), 'status', '--porcelain')) {
      found = send ? [] : secretsOf(await git(at(), 'diff', '--cached', '-U0'))
      if (!found.length) await git(at(), ...(await who()), 'commit', '-q', '-m', `Laki on ${hostname()}, meanwhile`), (made = await head())
    }
  } finally {
    await git(at(), 'reset', '-q', '--hard')
    await git(at(), 'checkout', '-q', '-f', branch())
  }
  const files = made ? await merge(mode, 'laki-since') : undefined
  await git(at(), 'branch', '-q', '-D', 'laki-since')
  if (found.length) return { mine: true, secrets: found }
  if (!made) return
  state.sync = { ...state.sync!, mine: made } // in the merge now: the next look starts from it
  save()
  return files && { conflicts: files }
}

// Sync now (both), Only bring in (pull), Only send (push); send: past the secret check (Send anyway)
async function run(p: { mode?: 'both' | 'pull' | 'push'; send?: boolean }) {
  if (!state.sync || !existsSync(syncDir())) throw new Error('Not syncing: connect a repo in Settings › General › Sync')
  if (merging()) throw new Error('A conflict waits: Finish sync or Undo the pull first')
  const mode = p.mode ?? 'both'
  if ((await git(at(), 'symbolic-ref', '-q', '--short', 'HEAD').catch(() => '')) === 'laki-since') await git(at(), 'checkout', '-q', '-f', branch()) // a crash amid since()
  // a merge made and not read in yet (stopped at a secret, or by a crash): this Mac's data over it would undo theirs
  if (state.sync.mine && (await head()) !== state.sync.mine) return finish(mode === 'pull' ? 'pull' : 'both', p.send)
  const secrets = await commit(p.send)
  if (secrets) return { ...syncView(), mine: true, secrets }
  if (mode === 'push') {
    await push()
    return done()
  }
  await net('fetch', '-q', 'origin')
  const has = await git(at(), 'rev-parse', '--verify', '--quiet', `origin/${branch()}`).then(Boolean, () => false)
  if (!has) return mode === 'both' ? (await push(), done()) : done()
  const mine = await head()
  state.sync = { ...state.sync, mine, was: mine }
  return mergeIn(mode, `origin/${branch()}`, p.send)
}

// after a conflict: finish (its files fixed, by you or an agent: no marks left, settings.json reads) or undo (as before the pull)
async function resolve(p: { undo?: boolean }) {
  if (!merging()) throw new Error('No conflict waits')
  const mode = state.sync?.mode ?? 'both'
  if (p.undo) {
    // the first connect's Merge both: no common base to sync on from (a Sync now would put this Mac's over the
    // repo's, its own settings, workflows and extensions gone), so not syncing, as Cancel
    const first = await git(at(), 'rev-parse', '--verify', '--quiet', 'refs/heads/laki-here').then(Boolean, () => false)
    await git(at(), 'merge', '--abort')
    if (first) return stopped()
    // R112: a conflict with what changed here meanwhile: theirs was merged already, and goes too (left there, the next
    // sync's commit of this Mac's data would undo it for the other Mac)
    if (state.sync?.was) await git(at(), 'reset', '-q', '--hard', state.sync.was)
    return done()
  }
  const left = (await git(at(), 'grep', '-l', '-E', '^(<<<<<<<|>>>>>>>) ').catch(() => '')).split('\n').filter(Boolean)
  if (left.length) throw new Error(`Still marked: ${left.join(', ')}`)
  try {
    JSON.parse(readFileSync(join(syncDir(), 'settings.json'), 'utf8'))
  } catch (e) {
    throw new Error(`settings.json doesn't read: ${(e as Error).message}`)
  }
  originsOf(syncDir())
  // a conflict from before an update: the commit it was made from, this Mac's then
  state.sync = { ...state.sync!, mine: state.sync?.mine ?? ((await head('refs/heads/laki-here')) || (await head())) }
  await git(at(), 'add', '-A')
  await git(at(), ...(await who()), 'commit', '-q', '--no-edit')
  return finish(mode)
}
