// F19: what a lock file's change means, offline: each package added, taken out or at another version, direct or not, a
// major bump, one that runs a script as it installs, one from anywhere but its usual registry. Pure, line by line for
// pnpm's, yarn's, Cargo's, Bundler's, uv's and Poetry's (no YAML or TOML parser here), JSON.parse for npm's and Bun's. undefined: not one of them,
// over LOCK_MAX, or it can't be read (the raw diff then). Names and addresses are the repo's: text to show, never trusted
export type LockChange = { name: string; from?: string; to?: string; direct?: true; major?: true; script?: true; source?: string; swapped?: true; tarball?: string } // from alone: gone; to alone: new; source: not the usual registry's; swapped (S43): the same version with another hash; tarball: the package its registry address is really of
export type LockDiff = { changes: LockChange[]; added: number; removed: number; changed: number; direct: number; transitive: number; more?: number; orphan?: true } // orphan: the manifest beside it didn't change
export const LOCK_MAX = 12 << 20 // both sides
// U76: one to look at: an install script, the same version with other contents, another package's tarball, another registry
export const lockOdd = (c: LockChange) => !!(c.script || c.source || c.swapped || c.tarball)
// U76: the card's loud ones (direct, major or odd) with the risky first, then the majors, then the rest, each in the file's
// order: a red one last in a long file is never past the first 12
export const lockOrder = (changes: LockChange[]) => {
  const rank = (c: LockChange) => (lockOdd(c) ? 0 : c.major ? 1 : 2)
  return changes.filter(c => c.direct || c.major || lockOdd(c)).map((c, i) => ({ c, i })).sort((a, b) => rank(a.c) - rank(b.c) || a.i - b.i).map(x => x.c)
}
// U91: All N: lockOrder's first, then every other change in the file's order: none lost, the risky still on top
export const lockAll = (changes: LockChange[]) => (loud => [...loud, ...changes.filter(c => !loud.includes(c))])(lockOrder(changes))
const CHANGES_MAX = 300
type Pkg = { name: string; version: string; script?: boolean; source?: string; hash?: string[]; tarball?: string } // hash: file|algorithm=digest each, so only the same file's under the same algorithm are compared
type Lock = { pkgs: Pkg[]; direct: Set<string> }

// each lock file and the manifest beside it that asks for its packages
const KINDS: [name: RegExp, manifest: string, read: (text: string) => Lock | undefined][] = [
  [/^(package-lock|npm-shrinkwrap)\.json$/, 'package.json', npm],
  [/^pnpm-lock\.yaml$/, 'package.json', pnpm],
  [/^yarn\.lock$/, 'package.json', yarn],
  [/^Cargo\.lock$/, 'Cargo.toml', cargo],
  [/^Gemfile\.lock$/, 'Gemfile', gems],
  [/^bun\.lock$/, 'package.json', bun],
  [/^uv\.lock$/, 'pyproject.toml', uv],
  [/^poetry\.lock$/, 'pyproject.toml', poetry],
]
const base = (path: string) => path.slice(path.lastIndexOf('/') + 1)
const kindOf = (path: string) => KINDS.find(k => k[0].test(base(path)))
export const manifestOf = (path: string) => (k => k && path.slice(0, path.length - base(path).length) + k[1])(kindOf(path))

// a package's address when it isn't its usual registry's: without a user or password, short
const REGISTRY = /^(https:\/\/(registry\.npmjs\.org|registry\.yarnpkg\.com|rubygems\.org|files\.pythonhosted\.org|pypi\.org\/simple)(\/|$)|registry\+https:\/\/github\.com\/rust-lang\/crates\.io-index|sparse\+https:\/\/index\.crates\.io\/)/
const sourceOf = (url: unknown) => (typeof url === 'string' && url && !REGISTRY.test(url) ? url.replace(/\/\/[^/@\s]*@/, '//').replace(/[\x00-\x1f\x7f]/g, '').slice(0, 160) : undefined)

// S43: the package a registry tarball is of, when it isn't the one the lock file says it is
const TARBALL = /^https:\/\/registry\.(?:npmjs\.org|yarnpkg\.com)\/((?:@[^/]+(?:\/|%2f))?[^/]+)\/-\//i
const tarballOf = (url: unknown, name: string) => (n => (n && n !== name ? n.slice(0, 120) : undefined))(typeof url === 'string' ? TARBALL.exec(url)?.[1].replace(/%2f/i, '/') : undefined)
const sri = (v: unknown) => (typeof v === 'string' ? v.split(/\s+/).flatMap(x => (m => (m ? [`|${m[1]}=${m[2]}`] : []))(/^(sha\d+|md5)-([^?]+)/.exec(x))) : []) // an integrity: sha512-…, maybe several
// a digest the same file had none of before, under an algorithm it had: not a hash only now there, nor sha1 to sha512
const swapped = (was: Pkg, now: Pkg) => {
  const alg = (h: string) => h.slice(0, h.indexOf('=', h.indexOf('|')))
  const had = new Set(was.hash)
  const algs = new Set(was.hash?.map(alg))
  return !!now.hash?.some(h => !had.has(h) && algs.has(alg(h)))
}

const obj = (x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {})
const DEPS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']
function npm(text: string): Lock | undefined {
  let j: Record<string, unknown>
  try {
    j = obj(JSON.parse(text))
  } catch {
    return
  }
  if (!j.lockfileVersion) return
  const pkgs: Pkg[] = []
  const direct = new Set<string>()
  if (j.packages) {
    const alias: [dir: string, name: string][] = [] // S42: another package in that one's folder (npm:other@1): both names shown
    for (const [key, v] of Object.entries(obj(j.packages))) {
      const p = obj(v)
      const at = key.lastIndexOf('node_modules/')
      if (at < 0) for (const d of DEPS) for (const n of Object.keys(obj(p[d]))) direct.add(n) // the project itself, or one of its workspaces
      else if (p.link !== true) {
        const own = key.slice(at + 13)
        const name = typeof p.name === 'string' && p.name && p.name !== own ? `${own} -> ${p.name}` : own
        if (name !== own) alias.push([own, name])
        pkgs.push({ name, version: String(p.version ?? ''), ...(p.hasInstallScript === true && { script: true }), source: sourceOf(p.resolved), hash: sri(p.integrity), tarball: tarballOf(p.resolved, typeof p.name === 'string' && p.name ? p.name : own) })
      }
    }
    for (const [own, name] of alias) if (direct.has(own)) direct.add(name)
    return { pkgs, direct }
  }
  // version 1: a tree; what the project asks for isn't said, so direct is what no package requires
  const needed = new Set<string>()
  const walk = (deps: unknown) => {
    for (const [name, v] of Object.entries(obj(deps))) {
      const p = obj(v)
      const version = String(p.version ?? '')
      const url = /^(git|https?|file|github)\b/.test(version)
      const alias = /^npm:((?:@[^/@]+\/)?[^/@]+)@/.exec(version)?.[1]
      pkgs.push({ name, version, source: sourceOf(url ? version : p.resolved), hash: sri(p.integrity), tarball: tarballOf(p.resolved, alias ?? name) })
      for (const n of Object.keys(obj(p.requires))) needed.add(n)
      walk(p.dependencies)
    }
  }
  walk(j.dependencies)
  for (const p of pkgs) if (!needed.has(p.name)) direct.add(p.name)
  return { pkgs, direct }
}

const bare = (s: string) => s.trim().replace(/^(['"])(.*)\1$/, '$2')
// name@version of a key: /foo@1.2.3(react@18), foo@1.2.3, '@a/b@1.2.3', /foo/1.2.3_react@18 (pnpm 7's)
const AT = /^\/?((?:@[^/@]+\/)?[^/@]+)@([^(]+)/
function pnpm(text: string): Lock | undefined {
  if (!/^lockfileVersion:/m.test(text)) return
  const pkgs: Pkg[] = []
  const direct = new Set<string>()
  let top = '', deps = false
  let res = false // in a package's resolution, over several lines (S42)
  let p: Pkg | undefined
  for (const l of text.split(/\r?\n/)) {
    const m = /^( *)(.+?):(?: (.*))?$/.exec(l)
    if (!m) continue
    const [, pad, k, v = ''] = m
    const key = bare(k)
    const at = pad.length
    if (at === 0) (top = key), (deps = DEPS.includes(key)), (p = undefined)
    else if (deps && at === 2 && top !== 'importers') direct.add(key) // one project's, before importers
    else if (top === 'importers' && at === 4) deps = DEPS.includes(key)
    else if (top === 'importers' && at === 6 && deps) direct.add(key)
    else if (top === 'packages' && at === 2) {
      const n = AT.exec(key) ?? /^\/((?:@[^/]+\/)?[^/]+)\/(\d[^/_(]*)/.exec(key)
      const url = n ? /^(https?:|git|file:)/.test(n[2]) : true
      pkgs.push((p = { name: n?.[1] ?? key, version: url ? '' : n![2], source: url ? sourceOf(n?.[2] ?? key) : undefined }))
    } else if (top === 'packages' && at > 4 && p && res) {
      const x = bare(v.replace(/[,}\s]+$/, ''))
      if (key === 'tarball' || key === 'repo') (p.source ??= sourceOf(x)), (p.tarball ??= tarballOf(x, p.name))
      else if (key === 'integrity') p.hash = sri(x)
    } else if (top === 'packages' && at === 4 && p) {
      res = key === 'resolution'
      if (key === 'name') p.name = bare(v)
      else if (key === 'version') p.version = bare(v)
      else if (key === 'requiresBuild') p.script = v === 'true'
      else if (key === 'resolution') {
        const url = bare(/(?:tarball|repo): ([^,}\s]+)/.exec(v)?.[1] ?? '')
        p.source ??= sourceOf(url)
        p.tarball ??= tarballOf(url, p.name)
        p.hash = sri(bare(/integrity: ([^,}]+)/.exec(v)?.[1] ?? ''))
      }
    }
  }
  return { pkgs, direct }
}

const decoded = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}
// a berry resolution's address when it isn't the registry's: a patch:'s is its inner package's (encoded once more for each
// one around it), an npm one's its __archiveUrl=, a portal: or link: only when it leads out of the folder it's in
function berrySource(v: string): string | undefined {
  const ref = v.slice(v.indexOf('@', 1) + 1)
  const inner = /^patch:([^#]*)/.exec(ref)?.[1]
  if (inner !== undefined) return berrySource(decoded(inner))
  const from = /__archiveUrl=([^&#]*)/.exec(ref)?.[1]
  if (from) return sourceOf(decoded(from))
  if (/^(portal|link):/.test(ref)) return /:\/|\.\./.test(decoded(ref).split('::')[0]) ? sourceOf(ref.split('::')[0]) : undefined
  return /^(npm|workspace|virtual):/.test(ref) ? undefined : sourceOf(ref)
}
const YARN_NAME = /^"?((?:@[^/"]+\/)?[^@"]+)@/
const YARN_ALIAS = /@npm:((?:@[^/@",\s]+\/)?[^/@",\s]+)@/ // "old@npm:new@^1"
function yarn(text: string): Lock | undefined {
  const berry = /^__metadata:/m.test(text)
  if (!berry && !/^# yarn lockfile v1/m.test(text)) return
  const pkgs: Pkg[] = []
  const direct = new Set<string>()
  const needed = new Set<string>()
  let p: Pkg | undefined
  let own = false // the project itself or a workspace of it (berry)
  let deps = false
  let real = '' // the package p is a copy of: its own name, or its alias's
  const cache = /^ {2}cacheKey: (\S+)/m.exec(text)?.[1] ?? '' // berry's checksums are of its own zips: another cache key, another checksum
  for (const l of text.split(/\r?\n/)) {
    if (/^\S.*:$/.test(l)) {
      const name = YARN_NAME.exec(l)?.[1]
      ;(own = /@workspace:/.test(l)), (deps = false), (p = name && !own ? { name, version: '' } : undefined)
      if (p) pkgs.push(p), (real = YARN_ALIAS.exec(l)?.[1] ?? p.name)
      continue
    }
    const m = /^( +)("[^"]+"|[^\s:]+):? ?(.*)$/.exec(l)
    if (!m) continue
    const key = bare(m[2])
    const v = bare(m[3])
    if (m[1].length === 2) {
      deps = DEPS.includes(key)
      if (p && key === 'version') p.version = v
      else if (p && key === 'resolved') {
        const sha1 = /#([0-9a-f]{40})$/.exec(v)?.[1]
        p.source = sourceOf(v)
        p.tarball = tarballOf(v, real)
        if (sha1) (p.hash ??= []).push(`url|sha1=${sha1}`)
      } else if (p && key === 'resolution') {
        const name = YARN_NAME.exec(v)?.[1]
        p.source = berrySource(v)
        if (name && name !== real) p.tarball = name.slice(0, 120)
      } else if (p && key === 'integrity') (p.hash ??= []).push(...sri(v))
      else if (p && key === 'checksum') p.hash = [(m => `|${m[1] ?? cache}=${m[2]}`)(/^(?:([^/]+)\/)?(.*)$/.exec(v)!)]
    } else if (deps) (own ? direct : needed).add(key)
  }
  if (!berry) for (const x of pkgs) if (!needed.has(x.name)) direct.add(x.name) // version 1 doesn't say what the project asks for
  return { pkgs, direct }
}

function cargo(text: string): Lock | undefined {
  const pkgs: Pkg[] = []
  const direct = new Set<string>()
  const blocks = text.split(/^\[\[package\]\]\r?$/m).slice(1)
  if (!blocks.length) return
  for (const b of blocks) {
    const of = (k: string) => new RegExp(`^${k} = "([^"]*)"`, 'm').exec(b)?.[1]
    const name = of('name')
    if (!name) return
    const source = of('source')
    if (source) pkgs.push({ name, version: of('version') ?? '', source: sourceOf(source), hash: (c => c && [`|sha256=${c}`])(of('checksum')) || undefined })
    else for (const d of (/^dependencies = \[([^\]]*)\]/m.exec(b)?.[1] ?? '').matchAll(/"([^"\s]+)[^"]*"/g)) direct.add(d[1]) // a crate of the repo's own
  }
  return { pkgs, direct }
}

function gems(text: string): Lock | undefined {
  if (!/^(GEM|GIT|PATH|DEPENDENCIES)\r?$/m.test(text)) return
  const pkgs: Pkg[] = []
  const direct = new Set<string>()
  let top = '', remote = ''
  for (const l of text.split(/\r?\n/)) {
    if (/^\S/.test(l)) (top = l.trim()), (remote = '')
    else if (/^ {2}remote: /.test(l)) remote = l.slice(10).trim()
    else if (top === 'DEPENDENCIES') (n => n && direct.add(n))(/^ {2}([^\s!]+)/.exec(l)?.[1])
    else if (top !== 'PATH') (m => m && pkgs.push({ name: m[1], version: m[2], source: sourceOf(remote) }))(/^ {4}([^\s(]+) \(([^)]+)\)$/.exec(l)) // PATH: the repo's own gem
  }
  const sums = new Map(Array.from(text.matchAll(/^ {2}(\S+ \([^)]+\)) (\w+)=(\w+)\r?$/gm), m => [m[1], [`|${m[2]}=${m[3]}`]])) // CHECKSUMS, Bundler 2.6's
  for (const p of pkgs) p.hash = sums.get(`${p.name} (${p.version})`)
  return { pkgs, direct }
}

// bun.lock (F26): JSON with commas before a closing bracket. A package: [name@version, its registry's address ('': the
// usual), …]; one of a git, a tarball or a folder has it as its version
const BUN_KEY = /(?:@[^/]+\/)?[^/]+$/ // of a/b: b, the one a has of its own
function bun(text: string): Lock | undefined {
  let j: Record<string, unknown>
  try {
    j = obj(JSON.parse(text.replace(/"(?:[^"\\]|\\.)*"|,(?=\s*[}\]])/g, s => (s === ',' ? '' : s))))
  } catch {
    return
  }
  if (typeof j.lockfileVersion !== 'number') return
  const direct = new Set(Object.values(obj(j.workspaces)).flatMap(w => DEPS.flatMap(d => Object.keys(obj(obj(w)[d])))))
  const trusted = new Set(Array.isArray(j.trustedDependencies) ? j.trustedDependencies : []) // the ones it lets run their scripts
  const pkgs: Pkg[] = []
  for (const [key, v] of Object.entries(obj(j.packages))) {
    const [id, from, , sum] = Array.isArray(v) ? v : []
    const m = typeof id === 'string' && /^((?:@[^/@]+\/)?[^/@]+)@(.*)$/s.exec(id)
    if (!m || m[2].startsWith('workspace:')) continue
    const own = BUN_KEY.exec(key)?.[0] ?? key
    const name = own === m[1] ? own : `${own} -> ${m[1]}`
    if (name !== own && direct.has(own)) direct.add(name)
    const npm = /^v?\d/.test(m[2])
    pkgs.push({ name, version: npm ? m[2] : '', ...((trusted.has(own) || trusted.has(m[1])) && { script: true }), source: sourceOf(npm ? from : m[2]), ...(npm && { hash: sri(sum), tarball: tarballOf(from, m[1]) }) })
  }
  return { pkgs, direct }
}

// Python's two (F26), a [[package]] each; its names are one whatever their case and their - _ . are (PEP 503)
const tomlOf = (block: string, k: string) => new RegExp(`^${k} = "([^"\\n]*)"`, 'm').exec(block)?.[1]
const pyName = (n: string) => n.toLowerCase().replace(/[-_.]+/g, '-')
const packages = (text: string) => text.split(/^\[\[package\]\]\r?$/m).slice(1)
const pyHashes = (block: string) => Array.from(block.matchAll(/(?:\b(?:url|file) = "(?:[^"\n]*\/)?([^"\n/]*)", *)?\bhash = "(\w+):(\w+)"/g), m => `${m[1] ?? ''}|${m[2]}=${m[3]}`)
function uv(text: string): Lock | undefined {
  if (!/^version = \d+\r?$/m.test(text)) return
  const pkgs: Pkg[] = []
  const direct = new Set<string>()
  for (const b of packages(text)) {
    const name = tomlOf(b, 'name')
    if (!name) return
    const [, kind, at] = /^source = \{ *(\w+) = "([^"\n]*)"/m.exec(b) ?? []
    if (kind === 'virtual' || kind === 'editable') for (const d of b.matchAll(/\{ *name = "([^"\n]+)"/g)) direct.add(d[1]) // the project itself, or one of its workspace
    else pkgs.push({ name, version: tomlOf(b, 'version') ?? '', source: sourceOf(at) ?? [...b.matchAll(/\burl = "([^"\n]*)"/g)].map(m => sourceOf(m[1])).find(x => x), hash: pyHashes(b) }) // its files' own addresses: what uv downloads
  }
  return { pkgs, direct }
}
function poetry(text: string): Lock | undefined {
  if (!/^(content-hash|lock-version) = "/m.test(text)) return
  const pkgs: Pkg[] = []
  const direct = new Set<string>()
  const needed = new Set<string>()
  const files = new Map(Array.from((/^\[metadata\.files\]\r?$([^]*)/m.exec(text)?.[1] ?? '').matchAll(/^"?([\w.-]+)"? = \[\r?\n([^]*?)^\]/gm), m => [pyName(m[1]), m[2]])) // Poetry before 1.5: all at the end
  for (const b of packages(text.replace(/^\[metadata\][^]*/m, ''))) {
    const name = tomlOf(b, 'name')
    if (!name) return
    const part = (h: string) => b.split(new RegExp(`^\\[package\\.${h}\\]\\r?$`, 'm'))[1]?.split(/^\[/m)[0] ?? ''
    for (const d of part('dependencies').matchAll(/^"?([\w.-]+)"? = /gm)) needed.add(pyName(d[1]))
    pkgs.push({ name, version: tomlOf(b, 'version') ?? '', source: sourceOf(tomlOf(part('source'), 'url')), hash: pyHashes(files.get(pyName(name)) ?? b) })
  }
  for (const p of pkgs) if (!needed.has(pyName(p.name))) direct.add(p.name) // it doesn't say what the project asks for, as yarn's 1 doesn't
  return { pkgs, direct }
}

const major = (v: string) => /^v?(\d+)\./.exec(v)?.[1]
const parts = (v: string) => v.split(/[.+-]/).map(x => (/^\d+$/.test(x) ? x.padStart(12, '0') : x)).join('.')
const byVersion = (a: Pkg, b: Pkg) => (parts(a.version) < parts(b.version) ? -1 : 1)
// before, after: the whole files ('': none, a new or deleted lock file); manifest: its package.json, Gemfile… is among the
// changes (undefined: not known)
export function lockDiff(before: string, after: string, filename: string, manifest?: boolean): LockDiff | undefined {
  const read = kindOf(filename)?.[2]
  if (!read || before.length + after.length > LOCK_MAX) return
  const none: Lock = { pkgs: [], direct: new Set() }
  const a = before.trim() ? read(before) : none
  const b = after.trim() ? read(after) : none
  if (!a || !b) return
  // by name: each version it's at, once (its copies' hashes together: one of them swapped is seen)
  const group = (l: Lock) => {
    const m = new Map<string, Map<string, Pkg>>()
    for (const p of l.pkgs) {
      const of = m.get(p.name) ?? m.set(p.name, new Map()).get(p.name)!
      const k = `${p.version}|${p.source ?? ''}`
      const o = of.get(k)
      of.set(k, o ? { ...p, script: p.script || o.script, hash: [...(o.hash ?? []), ...(p.hash ?? [])], tarball: p.tarball ?? o.tarball } : p)
    }
    return m
  }
  const was = group(a), now = group(b)
  const changes: LockChange[] = []
  for (const name of new Set([...was.keys(), ...now.keys()])) {
    const w = was.get(name) ?? new Map<string, Pkg>(), n = now.get(name) ?? new Map<string, Pkg>()
    const pairs: [f?: Pkg, t?: Pkg][] = [...n].flatMap(([k, t]) => (f => (f && (swapped(f, t) || (t.tarball && t.tarball !== f.tarball)) ? [[f, t] as [Pkg, Pkg]] : []))(w.get(k)))
    const gone = [...w].flatMap(([k, p]) => (n.has(k) ? [] : [p])).sort(byVersion)
    const came = [...n].flatMap(([k, p]) => (w.has(k) ? [] : [p])).sort(byVersion)
    for (let i = 0; i < Math.max(gone.length, came.length); i++) pairs.push([gone[i], came[i]])
    for (const [f, t] of pairs) {
      const [x, y] = [f && major(f.version), t && major(t.version)]
      changes.push({
        name: name.slice(0, 120),
        ...(f && { from: f.version.slice(0, 60) }),
        ...(t && { to: t.version.slice(0, 60) }),
        ...((t ? b : a).direct.has(name) && { direct: true }),
        ...(x && y && x !== y && { major: true }),
        ...(t?.script && { script: true }),
        ...(t?.source && { source: t.source }),
        ...(f && t && f.version === t.version && swapped(f, t) && { swapped: true }),
        ...(t?.tarball && t.tarball !== f?.tarball && { tarball: t.tarball }),
      })
    }
  }
  const rank = (c: LockChange) => (c.source || c.script || c.swapped || c.tarball ? 0 : c.direct ? 1 : c.major ? 2 : 3)
  changes.sort((x, y) => rank(x) - rank(y) || (x.name < y.name ? -1 : 1))
  const n = (f: (c: LockChange) => unknown) => changes.filter(f).length
  return {
    changes: changes.slice(0, CHANGES_MAX),
    added: n(c => c.from === undefined),
    removed: n(c => c.to === undefined),
    changed: n(c => c.from !== undefined && c.to !== undefined),
    direct: n(c => c.direct),
    transitive: n(c => !c.direct),
    ...(changes.length > CHANGES_MAX && { more: changes.length - CHANGES_MAX }),
    ...(manifest === false && changes.length > 0 && { orphan: true }),
  }
}
