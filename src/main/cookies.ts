// #2: sign-ins from another browser on this Mac (Chrome, Arc, Brave, Edge, Safari, Firefox): its cookies read where
// they are (sqlite3 read-only on the file as it is, immutable: no lock taken, no copy made; Safari's binary file),
// Chromium's decrypted with the key in its Keychain item (macOS asks you first: its own prompt), for main to set in
// Laki's sessions (index.ts' cookieImport). Never written anywhere, never logged; macOS only
// ponytail: cookies only (not history); a Chromium on Linux keeps its key in the Secret Service: not read here
import { execFile } from 'node:child_process'
import { createDecipheriv, pbkdf2Sync } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export type Cookie = { domain: string; name: string; value: string; path: string; secure: boolean; httpOnly: boolean; sameSite: 'unspecified' | 'no_restriction' | 'lax' | 'strict'; expires?: number /* s; none: a session cookie */ }
export type Profile = { dir: string; name: string }
export type Found = { id: string; name: string; profiles: Profile[] }

const sup = () => join(homedir(), 'Library/Application Support')
// id: [its name, its folder in Application Support, its Keychain item's service]
const CHROMIUMS: Record<string, [string, string, string]> = {
  chrome: ['Chrome', 'Google/Chrome', 'Chrome Safe Storage'],
  arc: ['Arc', 'Arc/User Data', 'Arc Safe Storage'],
  brave: ['Brave', 'BraveSoftware/Brave-Browser', 'Brave Safe Storage'],
  edge: ['Edge', 'Microsoft Edge', 'Microsoft Edge Safe Storage'],
  chromium: ['Chromium', 'Chromium', 'Chromium Safe Storage'],
}
const SAFARI = () => [join(homedir(), 'Library/Containers/com.apple.Safari/Data/Library/Cookies/Cookies.binarycookies'), join(homedir(), 'Library/Cookies/Cookies.binarycookies')]
const FIREFOX = () => join(sup(), 'Firefox')

// the browsers on this Mac and their profiles (Chromium's Local State, Firefox's profiles.ini)
export function browsersFound(): Found[] {
  const out: Found[] = []
  for (const [id, [name, dir]] of Object.entries(CHROMIUMS)) {
    try {
      const info = JSON.parse(readFileSync(join(sup(), dir, 'Local State'), 'utf8'))?.profile?.info_cache ?? {}
      const profiles = Object.entries(info as Record<string, { name?: string }>).filter(([d]) => !!cookieFile(join(sup(), dir, d))).map(([d, p]) => ({ dir: d, name: p?.name || d }))
      if (profiles.length) out.push({ id, name, profiles })
    } catch {} // not installed
  }
  if (existsSync('/Applications/Safari.app')) out.push({ id: 'safari', name: 'Safari', profiles: [{ dir: '', name: 'Safari' }] })
  const ff = firefoxProfiles()
  if (ff.length) out.push({ id: 'firefox', name: 'Firefox', profiles: ff })
  return out
}
const cookieFile = (profileDir: string) => [join(profileDir, 'Network/Cookies'), join(profileDir, 'Cookies')].find(f => existsSync(f))
function firefoxProfiles(): Profile[] {
  try {
    return readFileSync(join(FIREFOX(), 'profiles.ini'), 'utf8').split(/^\[/m).flatMap(s => {
      const k = (key: string) => new RegExp(`^${key}=(.*)$`, 'm').exec(s)?.[1]?.trim()
      const path = k('Path')
      return path && /^Profile/.test(s) ? [{ dir: k('IsRelative') === '0' ? path : join(FIREFOX(), path), name: k('Name') || path }] : []
    }).filter(p => existsSync(join(p.dir, 'cookies.sqlite')))
  } catch {
    return []
  }
}

const run = (cmd: string, args: string[]) =>
  new Promise<string>((ok, no) => execFile(cmd, args, { maxBuffer: 256 * 1024 * 1024, timeout: 120_000 }, (e, out, err) => (e ? no(new Error((String(err).trim() || e.message).slice(0, 300))) : ok(out))))
// a browser's cookie database, read only, as it is on disk: no lock (the browser may be running), no copy
// ponytail: immutable leaves out what's still in a running Firefox's write-ahead log (its last minutes)
export async function sqlRows(file: string, sql: string): Promise<Record<string, string | number | null>[]> {
  const out = await run('/usr/bin/sqlite3', ['-readonly', '-json', `${pathToFileURL(file).href}?immutable=1`, sql])
  return out.trim() ? JSON.parse(out) : []
}

const SAME: Cookie['sameSite'][] = ['no_restriction', 'lax', 'strict']
const sameOf = (n: unknown) => SAME[Number(n)] ?? 'unspecified'
// Chromium's cookie value: v10 and AES-128-CBC with the Keychain password's key (PBKDF2, Chromium's salt and rounds on
// a Mac); a database of version 24 or later puts the host's SHA-256 ahead of the value
export const chromiumKey = (password: string) => pbkdf2Sync(password, 'saltysalt', 1003, 16, 'sha1')
export function chromiumValue(hex: string, key: Buffer, version: number): string {
  const b = Buffer.from(hex, 'hex')
  if (b.subarray(0, 3).toString() !== 'v10') return b.toString('utf8')
  const d = createDecipheriv('aes-128-cbc', key, Buffer.alloc(16, ' '))
  const v = Buffer.concat([d.update(b.subarray(3)), d.final()])
  return (version >= 24 ? v.subarray(32) : v).toString('utf8')
}
// microseconds since 1601 (Chromium's), 0: a session cookie
const fromChromium = (us: number) => (us > 0 ? us / 1e6 - 11644473600 : undefined)

export async function chromiumCookies(id: string, profile: string, password?: string): Promise<Cookie[]> {
  const c = Object.hasOwn(CHROMIUMS, id) ? CHROMIUMS[id] : undefined
  if (!c) throw new Error(`${id}? one of ${[...Object.keys(CHROMIUMS), 'safari', 'firefox'].join(', ')}`)
  const file = cookieFile(join(sup(), c[1], profile))
  if (!file || /(^|\/)\.\.(\/|$)/.test(profile)) throw new Error(`${c[0]} has no profile ${profile}`)
  const rows = await sqlRows(file, "select host_key h, name n, value v, hex(encrypted_value) x, path p, expires_utc e, is_secure s, is_httponly o, samesite ss, (select value from meta where key = 'version') ver from cookies")
  const pass = password ?? (rows.some(r => r.x) ? await keychain(c[2], c[0]) : '')
  const key = chromiumKey(pass)
  return rows.flatMap(r => {
    try {
      return [{ domain: String(r.h), name: String(r.n), value: r.x ? chromiumValue(String(r.x), key, Number(r.ver)) : String(r.v ?? ''), path: String(r.p || '/'), secure: !!Number(r.s), httpOnly: !!Number(r.o), sameSite: sameOf(r.ss), expires: fromChromium(Number(r.e)) }]
    } catch {
      return [] // one that doesn't decrypt (another key): left out
    }
  })
}
// the browser's own Keychain item: macOS asks you first (Allow, Always Allow, Deny) in its own dialog
async function keychain(service: string, name: string) {
  try {
    return (await run('/usr/bin/security', ['find-generic-password', '-w', '-s', service])).replace(/\n$/, '')
  } catch {
    throw new Error(`${name}'s key wasn't given: Allow when macOS asks for "${service}"`)
  }
}

export async function firefoxCookies(profile: string): Promise<Cookie[]> {
  if (!firefoxProfiles().some(p => p.dir === profile)) throw new Error(`Firefox has no profile ${profile}`)
  const rows = await sqlRows(join(profile, 'cookies.sqlite'), 'select host h, name n, value v, path p, expiry e, isSecure s, isHttpOnly o, sameSite ss from moz_cookies')
  // its expiry: seconds, or milliseconds in newer Firefox
  return rows.map(r => ({ domain: String(r.h), name: String(r.n), value: String(r.v ?? ''), path: String(r.p || '/'), secure: !!Number(r.s), httpOnly: !!Number(r.o), sameSite: sameOf(r.ss), expires: (e => (e > 1e11 ? e / 1000 : e || undefined))(Number(r.e)) }))
}

export function safariCookies(): Cookie[] {
  const file = SAFARI().find(f => existsSync(f))
  if (!file) throw new Error("Safari's cookies need Full Disk Access for Laki: System Settings › Privacy & Security › Full Disk Access")
  try {
    return binaryCookies(readFileSync(file))
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EPERM' || (e as NodeJS.ErrnoException).code === 'EACCES') throw new Error("Safari's cookies need Full Disk Access for Laki: System Settings › Privacy & Security › Full Disk Access")
    throw e
  }
}
// Safari's Cookies.binarycookies: 'cook', its pages (big-endian sizes), each page's cookies (little-endian offsets),
// each cookie's flags (1 secure, 4 HttpOnly), strings at offsets, and its expiry in seconds since 2001
export function binaryCookies(b: Buffer): Cookie[] {
  if (b.subarray(0, 4).toString() !== 'cook') throw new Error("That isn't Safari's cookie file")
  const pages = b.readUInt32BE(4)
  const out: Cookie[] = []
  let at = 8 + pages * 4
  for (let i = 0; i < pages; i++) {
    const size = b.readUInt32BE(8 + i * 4)
    const page = b.subarray(at, at + size)
    at += size
    const n = page.readUInt32LE(4)
    for (let j = 0; j < n; j++) {
      const c = page.subarray(page.readUInt32LE(8 + j * 4))
      const flags = c.readUInt32LE(8)
      const str = (off: number) => (o => c.subarray(o, c.indexOf(0, o)).toString('utf8'))(c.readUInt32LE(off))
      const expires = c.readDoubleLE(40) + 978307200
      out.push({ domain: str(16), name: str(20), path: str(24) || '/', value: str(28), secure: !!(flags & 1), httpOnly: !!(flags & 4), sameSite: 'unspecified', expires: expires > 978307200 ? expires : undefined })
    }
  }
  return out
}

// Google's sign-ins stay where they are: Google signs out a session that moves to another browser, and Laki's
// Browsers send its sign-in to your own browser anyway
export const GOOGLE = /(^|\.)(google(\.[a-z]{2,3}){1,2}|youtube\.com)$/
// a site of yours (stripe.com) takes its cookies and its subdomains', and the parent domain's that apply to it
export const forSite = (domain: string, sites: string[]) => (h => !sites.length || sites.some(s => h === s || h.endsWith(`.${s}`) || s.endsWith(`.${h}`)))(domain.replace(/^\./, '').toLowerCase())

// what Electron's cookies.set takes: a domain cookie keeps its domain (a host-only one has none), SameSite=None only
// over HTTPS (Chromium refuses it otherwise)
export const electronCookie = (c: Cookie) => ({
  url: `http${c.secure ? 's' : ''}://${c.domain.replace(/^\./, '')}${c.path.startsWith('/') ? c.path : '/'}`,
  name: c.name,
  value: c.value,
  path: c.path,
  secure: c.secure,
  httpOnly: c.httpOnly,
  sameSite: c.sameSite === 'no_restriction' && !c.secure ? ('unspecified' as const) : c.sameSite,
  ...(c.domain.startsWith('.') && { domain: c.domain }),
  ...(c.expires && { expirationDate: c.expires }),
})

// a profile by its folder or its name (laki browser import --profile Work), else the browser's first
export function profileOf(from: string, profile?: string) {
  const b = browsersFound().find(x => x.id === from)
  const want = profile?.trim().toLowerCase()
  const p = !want ? b?.profiles[0] : b?.profiles.find(x => x.dir.toLowerCase() === want) ?? b?.profiles.find(x => x.name.toLowerCase() === want)
  if (!p && want) throw new Error(`${b?.name ?? from} has no profile ${profile}${b ? `: ${b.profiles.map(x => x.name).join(', ')}` : ''}`)
  return p?.dir
}
// the import's cookies, those of the sites asked for that haven't expired, Google's counted apart
export async function cookiesOf(o: { from: string; profile?: string; sites?: string[] }) {
  const profile = o.from === 'safari' ? '' : profileOf(o.from, o.profile)
  const all = o.from === 'safari' ? safariCookies() : o.from === 'firefox' ? await firefoxCookies(profile ?? '') : await chromiumCookies(o.from, profile || 'Default')
  const sites = (o.sites ?? []).map(s => s.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/:].*$/, '')).filter(Boolean)
  const now = Date.now() / 1000
  const live = all.filter(c => (!c.expires || c.expires > now) && forSite(c.domain, sites))
  const google = live.filter(c => GOOGLE.test(c.domain.replace(/^\./, ''))).length
  return { cookies: live.filter(c => !GOOGLE.test(c.domain.replace(/^\./, ''))), google }
}
