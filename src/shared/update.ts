// Updates: the newest release on the public releases repo (package.json's build.publish), compared with this app's
// version. Main checks (src/main/update.ts) and, on a signed Mac, downloads through Electron's autoUpdater
// (Squirrel.Mac) from the feed scripts/release.sh uploads with each release: update-mac-<arch>.json.

import { docUrl } from './types.ts'

export const RELEASES = 'igorkasyanchuk/laki-releases'
export const RELEASES_URL = `https://github.com/${RELEASES}/releases`
export const UPDATE_EVERY = 4 * 60 * 60_000 // auto checks: at launch, then every 4 hours

export type Release = { version: string; notes: string; url: string; at?: string; feed: boolean } // feed: this Mac's
export type UpdateState = {
  version: string // this app's
  status: 'idle' | 'checking' | 'none' | 'available' | 'downloading' | 'ready' | 'error'
  latest?: Release // the newest release, once a check found one newer
  checked?: number // the last check that answered (ms)
  error?: string
  install: boolean // this copy replaces itself: a Mac, packaged, Developer ID signed, or an AppImage it may write (main/appimage.ts); else Download is the release page
  found?: boolean // this state's check found a version not told about before (the app's toast)
  held?: { version: string; until: number } // a newer release Settings' Update delay holds back until then (ms)
  passed?: string // R7: the newest release is one you chose to skip (Skip this version): not offered until a newer one is out
  back?: Back // #G1: Settings' Go back to <version>: the version before an update, kept and verified
  bytes?: { got: number; all: number } // an AppImage's download so far (all: its size, 0 not said), while downloading: Settings' bar
  replaced?: string // #7: the version that replaced this app on disk while it runs (brew upgrade --cask, a copied dmg): Restart opens it
  sandboxOff?: boolean // Linux: started with --no-sandbox (the AppImage's starter adds it where user namespaces are off: Ubuntu 23.10 and up), SANDBOX_DOCS says how to turn it on
}
// docs/install.md's AppArmor profile for the AppImage (Settings › Updates links it while Chromium's sandbox is off)
export const SANDBOX_DOCS = docUrl('docs/install.md#chromiums-sandbox-on-ubuntu-2310-and-later')

// #G1: Go back. Before an update installs, main (src/main/back.ts) copies the running bundle to
// userData/previous.noindex/Laki.app (ditto, one kept; out of Spotlight) with previous.json: its version and the state.json schema it knows. Go
// back checks it again (its Info.plist's version, codesign --verify --deep --strict, the same Developer ID's Team ID as
// this copy), swaps it in and relaunches. The packaged Mac app only
export const STATE_V = 2 // state.json's schema (daemon/core.ts; 2: secret values out of it, envKeys.ts)
export const BACK_FREE = 1024 ** 3 // a copy only with 1 GB free
export type Kept = { version: string; stateV?: number }
export type Back = { version: string; newerData?: boolean } // newerData: this data's schema is newer than it knows
// why no copy is kept before installing: undefined when one is
export const keepWhy = (o: { mac: boolean; packaged: boolean; free: number }): string | undefined =>
  !o.mac || !o.packaged ? 'not the packaged Mac app' : o.free < BACK_FREE ? 'under 1 GB free' : undefined
// why the kept copy may not replace this one (undefined: it may), in the order they're checked
export function backRefused(c: { mac: boolean; packaged: boolean; version: string; kept?: Kept; plist?: string; verified?: boolean; team?: string; ownTeam?: string }): string | undefined {
  if (!c.mac || !c.packaged) return 'Going back is for the Mac app only'
  if (!c.kept) return 'No earlier version is kept'
  if (c.plist !== c.kept.version) return `The kept copy isn't Laki ${c.kept.version}`
  if (!newer(c.version, c.kept.version)) return `Laki ${c.kept.version} isn't older than this one`
  if (!c.verified) return "The kept copy's signature doesn't check out"
  if (!c.ownTeam) return "This copy isn't signed with a Developer ID"
  if (c.team !== c.ownTeam) return 'The kept copy is signed by another developer'
  return undefined
}
// #G1's copy of a bundle (main/back.ts): an APFS clone first (cp -c: copy-on-write, instant, no space taken), else ditto
// (another volume, or a disk that isn't APFS), its half copy removed between. run: a step, true when it worked; stop:
// asked to stop (keepWait's time up): no next step
export const COPY_STEPS = (src: string, dst: string): [string, string[]][] => [['/bin/cp', ['-c', '-R', src, dst]], ['/usr/bin/ditto', [src, dst]]]
export async function copyApp(src: string, dst: string, run: (cmd: string, args: string[]) => Promise<boolean>, clean: () => void, stop = () => false) {
  for (const [cmd, args] of COPY_STEPS(src, dst)) {
    if (await run(cmd, args)) return true
    clean()
    if (stop()) return false
  }
  return false
}
// the copy in place of the kept one: the record first (a half swap is never taken for the version it names), the old
// copy, the new one moved in, then the record of it
export function keptSwap(f: { rm: (p: string) => void; move: (a: string, b: string) => void; write: (p: string, text: string) => void }, p: { record: string; app: string; next: string }, k: Kept) {
  f.rm(p.record)
  f.rm(p.app)
  f.move(p.next, p.app)
  f.write(p.record, JSON.stringify(k))
}
// Go back's last steps (main/back.ts goBack), in this order: Laki's daemon stopped first (keep: its agents' terminals go
// on in the pty host), so nothing of it runs from the bundle as it's swapped; a daemon that won't stop: nothing swapped
// (undo puts the kept copy back). Then the swap (its own rollback on a failure), the old bundle's path noted for the app
// it relaunches to remove once nothing runs from it (backTidy), never a timer's rm -rf under a live process
export async function backSteps(s: { stop: () => Promise<boolean>; undo: () => void; swap: () => string | undefined; note: () => void; relaunch: () => void }): Promise<string | undefined> {
  if (!(await s.stop().catch(() => false))) return s.undo(), "Couldn't go back: Laki's daemon didn't stop. Quit Laki completely, open it and try again"
  const why = s.swap()
  if (why) return why
  s.note()
  s.relaunch()
}
// the old bundle Go back left (<app>.gone): removed once no process runs from it (ps's commands); one still does (a pty
// host kept through the restart): left for the next launch
export const goneFree = (gone: string, commands: string) => !commands.split('\n').some(l => l.includes(`${gone}/`))
// Settings' Go back: a kept version that passed backRefused; its data warning when this data is newer than it reads
export const backOf = (kept: Kept, stateV = STATE_V): Back => ({ version: kept.version, ...((kept.stateV ?? 0) < stateV && { newerData: true }) })

// R7: what the newest release is to this copy: none (not newer), passed (the one you skipped, exactly), a time it's
// held until (the update delay; skip: Skip the delay once let that version in), or offer
export function verdict(latest: Release | null | undefined, version: string, o: { skip?: string; pass?: string }, delay: number, now = Date.now()): 'none' | 'passed' | 'offer' | number {
  if (!latest || !newer(latest.version, version)) return 'none'
  if (o.pass === latest.version) return 'passed'
  return (o.skip === latest.version ? undefined : heldUntil(latest.at, delay, now)) ?? 'offer'
}

// Settings › Updates' line for a newer release: on Linux, an AppImage Laki can't replace (main/appimage.ts) is yours to
export const outLine = (version: string, platform: string, install = false) => (platform === 'linux' && !install ? `Laki ${version} is out: download it and replace this AppImage` : `Laki ${version} is out`)

// Settings › Updates' Update delay: a release is offered once it's that many days old (unset: at once)
export const UPDATE_DELAYS = [0, 1, 3, 7, 14, 30]

// when a release published at `at` is offered under a delay of `days`: undefined once it is (or with no date or delay)
export function heldUntil(at: string | undefined, days: number, now = Date.now()): number | undefined {
  const t = at ? Date.parse(at) : Number.NaN
  if (!(days > 0) || Number.isNaN(t)) return undefined
  const until = t + days * 86_400_000
  return until > now ? until : undefined
}

// 1.2.3 vs 1.2.10, a pre-release before its release (1.3.0-beta.1 < 1.3.0); a leading v allowed
export function newer(a: string, b: string): boolean {
  const parse = (v: string) => {
    const t = v.replace(/^v/, '')
    const i = t.indexOf('-') // the pre-release is all after the first hyphen: rc-2
    return { n: (i < 0 ? t : t.slice(0, i)).split('.').map(x => Number.parseInt(x, 10) || 0), pre: i < 0 ? '' : t.slice(i + 1) }
  }
  const x = parse(a)
  const y = parse(b)
  for (let i = 0; i < 3; i++) if ((x.n[i] ?? 0) !== (y.n[i] ?? 0)) return (x.n[i] ?? 0) > (y.n[i] ?? 0)
  if (x.pre === y.pre) return false
  if (!x.pre) return true // the release after its pre-releases
  if (!y.pre) return false
  return x.pre.localeCompare(y.pre, 'en', { numeric: true }) > 0
}

// GitHub's releases/latest answer: its version, notes and page, and whether it has this Mac's feed
// feed: what this copy updates from is there: a Mac's Squirrel feed; on Linux this architecture's AppImage and SHA256SUMS.txt
export function releaseOf(r: { tag_name?: string; body?: string | null; html_url?: string; published_at?: string; assets?: { name: string }[] }, arch: string, platform = 'darwin'): Release | null {
  if (!r.tag_name) return null
  const version = r.tag_name.replace(/^v/, '')
  const has = (n: string) => !!r.assets?.some(a => a.name === n)
  return {
    version,
    notes: (r.body ?? '').trim(),
    url: r.html_url || RELEASES_URL,
    at: r.published_at,
    feed: platform === 'linux' ? has(appImageName(version, arch)) && has('SHA256SUMS.txt') : has(feedName(arch)),
  }
}
// E82: an Intel Mac's or Linux's, from the releases list: the newest one published with its feed (every tenth minor has it), not a
// newer one it couldn't install; null: none
export function releaseFor(list: (Parameters<typeof releaseOf>[0] & { draft?: boolean; prerelease?: boolean })[], arch: string, platform = 'darwin'): Release | null {
  const has = list.flatMap(r => (r.draft || r.prerelease ? [] : (releaseOf(r, arch, platform) ?? []))).filter(r => r.feed)
  return has.reduce<Release | null>((a, b) => (a && newer(a.version, b.version) ? a : b), null)
}
// a release's AppImage (scripts/release.sh: electron-builder's artifactName, x64 as x86_64)
export const appImageName = (version: string, arch: string) => `Laki-${version}-${arch === 'x64' ? 'x86_64' : arch}.AppImage`
// the release key's public half (Ed25519, SPKI DER as base64): a Linux build updates itself only from a release whose
// SHA256SUMS.txt.sig it verifies (main/appimage.ts). The root of that trust: scripts/sums-key.ts makes the pair once (its
// private half stays in the releasing Mac's Keychain) and prints this; '' refuses every update (no key yet)
export const SUMS_KEY = 'MCowBQYDK2VwAyEAk245SjJZkqzOQCUGmCu0LAsnqs8XRSf8gvVSesJiQ4k='
// a file's hash in a SHA256SUMS.txt (shasum -a 256's lines: <64 hex>, two spaces or a space and *, its name)
export function sumOf(text: string, name: string): string | undefined {
  for (const l of text.split('\n')) {
    const m = /^([0-9a-f]{64}) [ *](.+?)\s*$/i.exec(l)
    if (m && m[2] === name) return m[1].toLowerCase()
  }
}

export const feedName = (arch: string) => `update-mac-${arch}.json`

// Squirrel.Mac's static feed (Electron's autoUpdater, serverType 'json'): this version only, its zip for one Mac.
// currentRelease must be the app's CFBundleShortVersionString (package.json's version) to count as new. pub_date
// without fractional seconds: Squirrel.Mac reads RFC 3339's yyyy-MM-ddTHH:mm:ssZ
export function feedOf(version: string, arch: string, notes: string, at: string, repo = RELEASES): string {
  const url = `https://github.com/${repo}/releases/download/v${version}/Laki-${version}-${arch}.zip`
  const pub_date = at.replace(/\.\d+(?=Z$|[+-]\d\d:\d\d$)/, '')
  return JSON.stringify({ currentRelease: version, releases: [{ version, updateTo: { version, name: `Laki ${version}`, notes, pub_date, url } }] })
}

// U13: What's new after an update: the first three lines of a version's section of docs/release-notes.md (`## 0.49.0 ·
// date`), each with its trailing `[Try it](laki://…)` link apart (a line may end with one; scripts/notes.ts keeps it).
// None: no such section (a build between releases)
export type NewLine = { text: string; link?: string }
// F275: the release notes a part a version, its heading first (Settings › Release notes draws them a few at a time)
export const notesParts = (md: string): string[] => md.replace(/<!--[\s\S]*?-->/g, '').split(/^(?=## )/m).filter(p => p.startsWith('## '))
export function notesOf(md: string, version: string, n = 3): NewLine[] {
  const text = md.replace(/<!--[\s\S]*?-->/g, '')
  const at = text.search(new RegExp(`^## ${version.replace(/\./g, '\\.')}( ·|\\s*$)`, 'm'))
  if (at < 0) return []
  const body = text.slice(at).split('\n').slice(1)
  const end = body.findIndex(l => l.startsWith('## '))
  return (end < 0 ? body : body.slice(0, end))
    .filter(l => l.startsWith('- '))
    .slice(0, n)
    .map(newLine)
}
const newLine = (l: string): NewLine => {
  const m = /\s*\[[^\]]*\]\((laki:\/\/[^)\s]+)\)\s*$/.exec(l)
  return { text: (m ? l.slice(0, m.index) : l).slice(2).trim(), ...(m && { link: m[1] }) }
}
// U13 after versions were skipped: the sections newer than seen up to current (seen unknown or not in the file, or none
// between: current's alone), newest first. One section: notesOf's three lines. More: each line with a Try link, then each
// section's first line not picked yet, up to max. more: the range's lines left out; versions: the range's, newest first
export function newsSince(md: string, seen: string | undefined, current: string, max = 5): { lines: NewLine[]; more: number; versions: string[] } {
  const secs = md
    .replace(/<!--[\s\S]*?-->/g, '')
    .split(/^## /m)
    .slice(1)
    .map(c => (([head, ...body]) => ({ v: head.split(' ·')[0].trim(), lines: body.filter(l => l.startsWith('- ')).map(newLine) }))(c.split('\n')))
    .filter(s => /^v?\d+(\.\d+)*(-\S+)?$/.test(s.v))
  if (!secs.some(s => s.v === current)) return { lines: [], more: 0, versions: [] } // a build between releases
  const since = seen && secs.some(s => s.v === seen) ? secs.filter(s => newer(s.v, seen) && !newer(s.v, current)) : []
  const range = (since.length ? since : secs.filter(s => s.v === current)).sort((a, b) => (newer(a.v, b.v) ? -1 : newer(b.v, a.v) ? 1 : 0)) // none newer (seen is current, or a Go back's later one): current's
  const all = range.reduce((n, s) => n + s.lines.length, 0)
  if (range.length < 2) return (l => ({ lines: l, more: all - l.length, versions: range.map(s => s.v) }))(range[0]?.lines.slice(0, 3) ?? [])
  const lines: NewLine[] = []
  for (const s of range) for (const l of s.lines) if (l.link && lines.length < max) lines.push(l)
  for (const s of range) if (s.lines[0] && !lines.includes(s.lines[0]) && lines.length < max) lines.push(s.lines[0])
  return { lines, more: all - lines.length, versions: range.map(s => s.v) }
}

// Settings › General › Outbound proxy for the app's updates (main's update.ts): the session's rules (never its name or
// password), and the name and password an asking proxy gets (in memory only, answered for that proxy only); none: no
// proxy set ('') or an address that's no http(s) proxy (settingsSet refuses those: outProxy.ts proxyUrl)
export type UpdateProxy = { rules: string; host: string; port: number; user?: string; pass?: string }
const dec = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}
export function proxyOf(url: string): UpdateProxy | undefined {
  const u = URL.canParse(url.trim()) ? new URL(url.trim()) : undefined
  if (!u || (u.protocol !== 'http:' && u.protocol !== 'https:') || !u.hostname) return undefined
  const host = u.hostname.replace(/^\[|\]$/g, '')
  const port = Number(u.port) || (u.protocol === 'https:' ? 443 : 80)
  return { rules: `${u.protocol}//${u.host}`, host, port, ...((u.username || u.password) && { user: dec(u.username), pass: dec(u.password) }) }
}
// an error through the proxy, said as the proxy's (Chromium's net::ERR_PROXY_…, a tunnel refused, 407); its address
// only, never its name or password
export function proxyWhy(e: unknown, p: Pick<UpdateProxy, 'host' | 'port'>): string {
  const m = e instanceof Error ? e.message : String(e)
  const at = `${p.host.includes(':') ? `[${p.host}]` : p.host}:${p.port}`
  if (/ERR_PROXY_AUTH|\b407\b/.test(m)) return `your Outbound proxy (${at}) wants a name and password: put them in its address (http://name:password@host:port), or check them`
  if (/ERR_PROXY|ERR_TUNNEL_CONNECTION_FAILED|ERR_SOCKS/.test(m)) return `your Outbound proxy (${at}) didn't answer (${m.replace(/^.*(net::ERR_\w+).*$/s, '$1')}): nothing went around it`
  return m
}
