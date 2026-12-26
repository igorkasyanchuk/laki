// The daemon's static serving, out of main.ts: remote access's page (the built renderer), its PWA (manifest, service
// worker, #P1's pinned hashes), an extension's https picture for the app window (/img), and a workspace's Artifacts and
// worktree files for the viewer (/artifact, /worktree). main.ts' server routes to them after its Host, Origin and token
// checks; nothing here holds a secret
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { dirname, extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ART_PICK } from '../shared/artPick.ts'
import { PINCH } from '../shared/pinch.ts'
import { ART_SHIM, ART_STILL, artBlocked, artCsp, artHostOk } from '../shared/artHosts.ts'
import { intoHead, themedPage } from '../shared/pageTheme.ts'
import { SHOW_BRIDGE } from '../shared/showBridge.ts'
import { readCapped } from '../shared/conn.ts'
import { pinDecide, type Pins, pinPrint } from '../shared/pins.ts'
import { manifestOf } from '../shared/pwa.ts'
import { alertShow } from './alerts.ts'
import * as core from './core.ts'
import { log } from './core.ts'
import * as filesMod from './files.ts'
import { getPublic } from './netAddr.ts'
import * as remoteMod from './remote.ts'
import { urlKeyOk } from './widgets.ts'

// the app's page, for remote access: the built renderer (out/renderer, next to the built daemon; from source, after a
// build; LAKI_PAGE: that folder instead, as tests do). Its files hold no secrets: the token comes in the link.
const here = dirname(fileURLToPath(import.meta.url))
const pageDir = process.env.LAKI_PAGE || [join(here, '../renderer'), join(here, '../../out/renderer')].find(d => existsSync(join(d, 'assets'))) // built: from source, ../renderer is the dev page
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' }
export const HTML_HEADERS = { 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'content-security-policy': "frame-ancestors 'none'" }
export function page(path: string, res: ServerResponse) {
  let file = ''
  let body: Buffer | undefined
  try {
    file = pageDir ? normalize(join(pageDir, path === '/' ? 'index.html' : decodeURIComponent(path))) : ''
    if (file.startsWith(pageDir + sep)) body = readFileSync(file) // nothing outside it
  } catch {}
  if (!body) {
    res.writeHead(404, { 'content-type': 'text/plain' })
    return res.end(pageDir ? 'not found' : 'no app page here: build it (npm run build)')
  }
  // the page itself never from the cache (a tab brought back, Back): it goes through Cloudflare's sign-in again, and
  // doesn't load without one, its every other request turned away. A build's file with its content's hash in its name
  // (assets/index-B3x_k9aZ.js) never changes: kept a year, never asked again
  const html = extname(file) === '.html'
  const hashed = /^\/assets\/[^/]+-[\w-]{8,}\.[a-z0-9]+$/i.test(path)
  // the page in no other site's frame (clickjacking: a tap on it through a page on top), and no address of it sent on.
  // frame-ancestors is only read from a header: the rest of its CSP is the built index.html's meta
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': html ? 'no-store' : hashed ? 'public, max-age=31536000, immutable' : 'no-cache', 'x-content-type-options': 'nosniff', ...(html && HTML_HEADERS) })
  res.end(body)
}

// M4: the remote page as an app (docs/dev/remote.md): its manifest and service worker at a stable address only
// (remoteMod.pwaOn: an installed app keeps its origin), its icons while remote access runs; 404 otherwise. The Laki
// theme's colors
const PWA_ICONS = new Set(['/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'])
export const PWA = new Set([...PWA_ICONS, '/manifest.webmanifest', '/sw.js'])
const MANIFEST = JSON.stringify(manifestOf()) // shared/pwa.ts: with its shortcuts (#new, #needs, #last)
// the service worker: the static shell only (/assets/, the icons: network first, the cache when it fails), never the
// API, the socket, /pin, /push, /tap or the page itself (no-store: it goes through the sign-in); a navigation with no
// network (or a tunnel's 5xx: the Mac unreachable) gets the offline page. A push sets the icon's badge (its badge: nextStep.ts badgeOf) as it shows; a notification's action posts its tap to /tap; a click elsewhere opens the app.
// Versioned by the page's build, so an update's assets replace the old ones
const OFFLINE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Laki: offline</title><style>html{-webkit-text-size-adjust:100%;text-size-adjust:100%}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#171412;color:#ece6df;font:16px -apple-system,system-ui,sans-serif;text-align:center}p{color:#a39a90;max-width:20em;margin:8px auto 20px}button{font:inherit;padding:10px 18px;border-radius:10px;border:0;background:#ff7a45;color:#1a0f08}</style><main><h1>Offline: your Mac is not reachable</h1><p>Laki runs on your Mac. Wake it, check its connection and that remote access is on, then try again.</p><button onclick="location.reload()">Try again</button></main>`
// #P1: the page itself came changed on the way (pinned, its hash differs): this instead, nothing of it run
const CHANGED = OFFLINE.replace(/<title>.*<\/title>/, '<title>Laki: changed on the way</title>').replace(/<main>.*<\/main>/, "<main><h1>Stop: this page was changed on the way</h1><p>It isn't what your Mac serves: something between them (the tunnel's provider) changed it. Close this page, and use remote access again only once you know why.</p></main>")
const swJs = () => `const CACHE = 'laki-shell-${(() => { try { return statSync(join(pageDir ?? '', 'index.html')).mtimeMs } catch { return 0 } })()}'
const SHELL = ['/icon-192.png', '/icon-512.png', '/apple-touch-icon.png']
const OFFLINE = ${JSON.stringify(OFFLINE)}
const CHANGED = ${JSON.stringify(CHANGED)}
const HTML = ${JSON.stringify({ ...HTML_HEADERS, 'x-content-type-options': 'nosniff' })} // the page's own headers (pwaServe.ts page)
// #P1 (pins.ts in shared): the daemon's list of the page's files, given in its sealed socket; LIST holds it and the cache
// that has its files (laki-pin-<n>), the one switch point of a swap
const META = 'laki-pins'
const LIST = '/.laki-pins'
const decide = (${pinDecide.toString()})
let pins
const pinsRead = () => (pins !== undefined ? Promise.resolve(pins) : caches.open(META).then(c => c.match(LIST)).then(r => (r ? r.json() : null)).then(p => (pins = p), () => (pins = null)))
const hashOf = buf => crypto.subtle.digest('SHA-256', buf).then(d => btoa(String.fromCharCode(...new Uint8Array(d))))
const tell = m => self.clients.matchAll({ includeUncontrolled: true }).then(cs => cs.forEach(c => c.postMessage(m)))
let taking = Promise.resolve() // one take at a time: two pages' at once would leave a cache behind
const pinsTakeOne = next => (taking = taking.then(() => pinsTake(next), () => pinsTake(next)))
async function pinsTake(next) {
  const old = await pinsRead()
  if (old && old.v === next.v) return { swap: true, bad: [], same: true }
  const was = old ? await caches.open(old.cache) : undefined
  const had = was ? (await was.keys()).map(r => new URL(r.url).pathname) : []
  const want = {}
  for (const p of new Set(['/', ...had])) if (next.files[p]) want[p] = next.files[p] // what it had (and the page): the rest checked as it's asked for
  const got = {}
  const bodies = {}
  const paths = Object.keys(want)
  for (let i = 0; i < paths.length; i += 6)
    await Promise.all(paths.slice(i, i + 6).map(async p => {
      let r = was && old.files[p] === want[p] ? await was.match(p) : undefined
      if (!r) r = await fetch(p, { cache: 'no-store', credentials: 'same-origin', redirect: 'error' }).catch(() => undefined)
      if (!r || !r.ok) return
      const buf = await r.arrayBuffer()
      got[p] = await hashOf(buf)
      bodies[p] = new Response(buf, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } })
    }))
  const d = decide(want, got)
  if (!d.swap) return d
  const name = 'laki-pin-' + Date.now()
  const c = await caches.open(name)
  for (const p of paths) await c.put(p, bodies[p])
  pins = { v: next.v, files: next.files, cache: name }
  await (await caches.open(META)).put(LIST, new Response(JSON.stringify(pins), { headers: { 'content-type': 'application/json' } }))
  if (old) await caches.delete(old.cache)
  return { ...d, replaced: !!old }
}
// a pinned path: its cached copy; one not cached yet only once the network's matches (cached then); a mismatch told
async function pinned(r, path) {
  const p = await pinsRead()
  if (!p || !p.files[path]) return undefined
  const c = await caches.open(p.cache)
  const hit = await c.match(path)
  if (hit) return hit
  const res = await fetch(r, path === '/' ? { cache: 'no-store' } : {}).catch(() => undefined)
  if (!res) return Response.error() // a listed one is never served unchecked
  if (!res.ok) return res
  const buf = await res.clone().arrayBuffer()
  if ((await hashOf(buf)) !== p.files[path]) return tell({ pinBad: [path] }), Response.error()
  await c.put(path, res.clone())
  return res
}
// the page (/ only): what the network answered checked against the list, then the kept copy in its place
async function pinnedPage(res) {
  const p = await pinsRead()
  if (!p || !p.files['/']) return res
  const c = await caches.open(p.cache)
  let kept = await c.match('/')
  if (!kept) {
    const buf = await res.arrayBuffer()
    if ((await hashOf(buf)) !== p.files['/']) return tell({ pinBad: ['/'] }), new Response(CHANGED, { status: 409, headers: { 'content-type': 'text/html; charset=utf-8', ...HTML } })
    kept = new Response(buf, { headers: { 'content-type': 'text/html; charset=utf-8' } })
    await c.put('/', kept.clone())
  }
  return new Response(kept.body, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
}
self.addEventListener('message', e => {
  const next = e.data && e.data.pins
  if (!next || typeof next.v !== 'string' || !next.files || typeof next.files !== 'object') return
  const port = e.ports && e.ports[0]
  e.waitUntil(pinsTakeOne(next).then(d => port && port.postMessage(d), x => port && port.postMessage({ swap: false, bad: [], error: String(x) })))
})
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && !k.startsWith('laki-pin')).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const r = e.request
  const u = new URL(r.url)
  if (r.method !== 'GET' || u.origin !== location.origin) return
  const off = () => new Response(OFFLINE, { headers: { 'content-type': 'text/html; charset=utf-8', ...HTML } })
  // a navigation: the network's answer first (a sign-in's redirect, the tunnel's 5xx: the Mac unreachable); the page
  // itself (/), pinned: the kept index.html in place of what came. Any other address (an artifact's page) as it came
  if (r.mode === 'navigate') return e.respondWith(fetch(r).then(res => (res.status >= 500 ? off() : u.pathname === '/' && res.ok && res.type === 'basic' ? pinnedPage(res) : res), off))
  if (!u.pathname.startsWith('/assets/') && !SHELL.includes(u.pathname)) return
  e.respondWith(pinned(r, u.pathname).then(x => x || fetch(r).then(res => {
    if (res.ok && res.type === 'basic' && !res.redirected) { const c = res.clone(); caches.open(CACHE).then(x => x.put(r, c)) }
    return res
  }).catch(() => caches.match(r).then(x => x || Response.error()))))
})
self.addEventListener('push', e => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch {}
  const n = navigator.setAppBadge && typeof d.badge === 'number' ? (d.badge > 0 ? navigator.setAppBadge(d.badge) : navigator.clearAppBadge()).catch(() => {}) : undefined // the icon's count: what waits for you
  e.waitUntil(Promise.all([self.registration.showNotification(d.title || 'Laki', { body: d.body || '', tag: d.tag, renotify: !!d.tag, icon: '/icon-192.png', data: d, actions: (d.actions || []).map(a => ({ action: a.tap, title: a.title, ...(a.say && { type: 'text', placeholder: 'Why not (optional)' }) })) }), n]))
})
self.addEventListener('notificationclick', e => {
  e.notification.close()
  if (e.action) return e.waitUntil(fetch('/tap', { method: 'POST', body: e.action + (typeof e.reply === 'string' && e.reply.trim() ? '\\n' + e.reply.trim().slice(0, 500) : ''), credentials: 'same-origin' }))
  const d = e.notification.data || {}
  const at = typeof d.ws === 'string' ? '#ws=' + encodeURIComponent(d.ws) + (typeof d.tab === 'string' ? '&tab=' + encodeURIComponent(d.tab) : '') + (typeof d.art === 'string' ? '&art=' + encodeURIComponent(d.art) : '') : typeof d.tab === 'string' ? '#tab=' + encodeURIComponent(d.tab) : ''
  const u = typeof d.url === 'string' && d.url.startsWith('https://') ? d.url : '/' + at // D4: remote access's link; else its workspace and tab
  const same = new URL(u, self.location.origin).origin === self.location.origin
  // M3: a window of this page open already: that one focused and told where (laki-open), never a second; another
  // address (D4: remote access moved): a window of its own
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
    const w = same && l.find(c => (x => x.origin === self.location.origin && x.pathname === '/')(new URL(c.url))) // the app's page, not an artifact's on this address
    if (!w) return clients.openWindow(u)
    const tell = c => (c || w).postMessage({ type: 'laki-open', url: new URL(u, self.location.origin).href })
    return w.focus().then(tell, () => tell())
  }))
})
`
// #P1: the remote page's files and their SHA-256 (shared/pins.ts): / (index.html), assets/, the icons, the manifest and
// sw.js as served; again once the page's build changes (index.html's mtime: an update while this daemon runs)
let pinsMemo: { at: number; pins: Pins } | undefined
remoteMod.pagePrint.fn = () => pinPrint(pinsNow()?.files['/'])
export function pinsNow(): Pins | undefined {
  if (!pageDir) return undefined
  let at = 0
  try {
    at = statSync(join(pageDir, 'index.html')).mtimeMs
  } catch {
    return undefined
  }
  if (pinsMemo?.at === at) return pinsMemo.pins
  const h = (b: Buffer | string) => createHash('sha256').update(b).digest('base64')
  const files: Record<string, string> = { '/': h(readFileSync(join(pageDir, 'index.html'))), '/sw.js': h(swJs()), '/manifest.webmanifest': h(MANIFEST) }
  const walk = (d: string, rel: string) => {
    for (const f of readdirSync(d, { withFileTypes: true })) f.isDirectory() ? walk(join(d, f.name), `${rel}${f.name}/`) : f.isFile() && (files[`${rel}${f.name}`] = h(readFileSync(join(d, f.name))))
  }
  if (existsSync(join(pageDir, 'assets'))) walk(join(pageDir, 'assets'), '/assets/')
  for (const p of PWA_ICONS) if (existsSync(join(pageDir, p))) files[p] = h(readFileSync(join(pageDir, p)))
  pinsMemo = { at, pins: { v: h(JSON.stringify(Object.entries(files).sort())), files } }
  return pinsMemo.pins
}
// #P1: a device's worker found a page file that isn't the one this Mac serves (pinned, its hash differs): the tunnel
// changed it on the way. A notice with Stop remote access, once an hour
let pinBadAt = 0
export function pinBad(device: string, bad: unknown) {
  const paths = (Array.isArray(bad) ? bad : []).filter((p): p is string => typeof p === 'string').map(p => p.slice(0, 120)).slice(0, 5)
  log(`remote access: device ${device}'s page found ${paths.join(', ') || 'a file'} changed on the way`)
  if (Date.now() - pinBadAt < 3_600_000) return
  pinBadAt = Date.now()
  void Promise.resolve(alertShow({ title: "Remote access: the page was changed on the way", text: `A paired device got ${paths.join(', ') || 'a page file'} different from what this Mac serves: the tunnel's provider (or something between) may be altering it. The device refused it.`, choices: ['Stop remote access', 'Keep it on'] }, 'notice', 'Laki', undefined, ['Stop remote access']))
    .then(a => (a as { choice?: string }).choice === 'Stop remote access' && remoteMod.remoteStop())
    .catch(() => {})
}
export function pwaPage(path: string, res: ServerResponse) {
  const no = () => (res.writeHead(404, { 'content-type': 'text/plain' }), res.end('not found'))
  if (PWA_ICONS.has(path)) return remoteMod.remoteOn() ? page(path, res) : no()
  if (!remoteMod.pwaOn()) return no()
  res.writeHead(200, { ...(path === '/sw.js' ? { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-cache', 'service-worker-allowed': '/' } : { 'content-type': 'application/manifest+json', 'cache-control': 'no-cache' }), 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' })
  res.end(path === '/sw.js' ? swJs() : MANIFEST)
}

// GET /artifact/<key>/<ws>/<path>: a file of a workspace's Artifacts for the app's viewer (an HTML report, its CSS,
// scripts and pictures beside it: the key is in the path, so its relative links carry it). Sandboxed, an origin of its
// own: it reads nothing of the daemon's or other files. S18: scripts, styles and fonts from three CDNs (Chart.js and the
// like), pictures and media only from its folder, any other host once the user allows it (shared/artHosts.ts artCsp: for
// this report, artifactAllow, in memory; always, settings.artifactHosts), so an agent's page can't put what it knows in
// a picture's or a script's URL to a host of its choosing; artifactHosts tells the viewer what it blocked. fetch and
// XHR only to its own folder here (connect-src by path), so a report reads the JSON beside it, never the workspace's
// other artifacts. ponytail: 50 MB a file
const ART_TYPES: Record<string, string> = { ...TYPES, '.htm': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.md': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.csv': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.woff': 'font/woff', '.ttf': 'font/ttf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.pdf': 'application/pdf' }
// L7: an extension's https picture for the app window, whose CSP takes none from elsewhere (GitHub's avatars aside):
// fetched here, https all the way, an image's type only, 10 MB at most; the key the view gives (imgKey). An SVG is a
// picture in an <img> (no scripts); opened on its own, its CSP runs none either
const IMG = /^image\/(png|jpe?g|gif|webp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon)\b/i
// an https address on the internet, by its name: no IP literal of this Mac or a private network, no localhost (the
// picture proxy then checks what the name resolves to: netAddr.ts)
const PRIVATE_HOST = /^(localhost|.*\.localhost|.*\.local|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|169\.254\.|0\.|\[)/i
const webOk = (u: string) => URL.canParse(u) && (x => x.protocol === 'https:' && !PRIVATE_HOST.test(x.hostname))(new URL(u))
// S5: Send test's address: on the internet (webOk), or this Mac's own relay (webhookUrl's http exception); a Test never
// reaches your network's (a router's page, a NAS) with Laki's request. A bad URL: webhookUrl's own words
export const webhookOk = (u: unknown) => {
  if (typeof u !== 'string' || !URL.canParse(u.trim())) return
  const x = new URL(u.trim())
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(x.hostname) && x.protocol === 'https:' && PRIVATE_HOST.test(x.hostname)) throw new Error("the webhook's address must be on the internet (or this Mac's own relay)")
}
export async function imgPage(q: URLSearchParams, res: ServerResponse) {
  const no = (code: number, text: string) => (res.writeHead(code, { 'content-type': 'text/plain' }), res.end(text))
  if (!urlKeyOk(q.get('k') ?? '', 'img')) return no(401, 'bad key')
  const u = q.get('u') ?? ''
  if (!webOk(u)) return no(400, 'an https picture only')
  try {
    // redirects one at a time, each https and not this Mac's or the LAN's, by name and by address, each fetched at the
    // address checked (a picture's link can't make the daemon ask them, nor a name that resolves to one: netAddr.ts)
    let r: IncomingMessage | undefined
    const signal = AbortSignal.timeout(15000)
    for (let at = u, n = 0; n < 5; n++) {
      try {
        r = await getPublic(at, signal, { accept: 'image/*' })
      } catch (e) {
        if (/isn't on the internet/.test(String((e as Error).message))) return no(400, 'an https picture on the internet only')
        throw e
      }
      const code = r.statusCode ?? 0
      const to = code >= 300 && code < 400 && r.headers.location
      if (!to) break
      r.resume()
      at = new URL(to, at).href
      if (!webOk(at)) return no(502, 'not a picture')
      r = undefined
    }
    const type = r?.headers['content-type'] ?? ''
    const code = r?.statusCode ?? 0
    if (!r || code < 200 || code > 299 || !IMG.test(type)) return r?.resume(), no(502, 'not a picture')
    if (Number(r.headers['content-length']) > 10 << 20) return r.resume(), no(413, 'over 10 MB')
    const { buf: body, cut } = await readCapped({ body: r }, 10 << 20)
    if (cut) return r.destroy(), no(413, 'over 10 MB')
    res.writeHead(200, { 'content-type': type, 'content-security-policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'", 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' })
    res.end(body)
  } catch {
    no(502, 'not reached')
  }
}

// GET /worktree/<key>/<ws>/<path>: the same for a file of the workspace's worktree (View as page: a changed HTML file,
// its relative CSS, scripts and pictures), under a key of its own. No connect-src at all: a page at the worktree's root
// would have the whole of it as "its own folder", so its scripts fetch nothing (what it loads by a tag still loads), and
// no CORS for its JSON (a JSON module would read any of the worktree's). Only at this Mac's own address: never through
// remote access's tunnel, where the key in the path is all that would guard the source
const artAllowed = new Map<string, string[]>() // a report's hosts allowed for it (Allow for this report), by artKeyOf; ponytail: until the daemon restarts, 500 at most
const artKeyOf = (wt: boolean, ws: string, path: string) => `${wt ? 'worktree' : 'artifact'}\0${ws}\0${path}`
const artHostsFor = (key: string) => [...new Set([...(core.state.settings?.artifactHosts ?? []).filter(artHostOk), ...(artAllowed.get(key) ?? [])])]
// what a report's page loads that its CSP blocks (the viewer's bar), and the hosts it has now
export function artifactHosts(p: { ws?: unknown; path?: unknown; wt?: unknown }) {
  const [ws, path, wt] = [String(p?.ws ?? ''), String(p?.path ?? ''), p?.wt === true]
  const allowed = artHostsFor(artKeyOf(wt, ws, path))
  if (!/\.html?$/i.test(path)) return { blocked: [], allowed }
  const file = wt ? filesMod.worktreeFile(ws, path) : filesMod.artifactFile(ws, path)
  if (statSync(file).size > 50 << 20) return { blocked: [], allowed }
  return { blocked: artBlocked(readFileSync(file, 'utf8'), allowed), allowed }
}
// Allow for this report: these hosts in its page's CSP from now on (the viewer loads it again)
export function artifactAllow(p: { ws?: unknown; path?: unknown; wt?: unknown; hosts?: unknown }) {
  const hosts = Array.isArray(p?.hosts) ? p.hosts : []
  if (!hosts.length || hosts.length > 50 || !hosts.every(artHostOk)) throw new Error('hosts: names on the internet (cdn.example.com), 50 at most')
  const key = artKeyOf(p?.wt === true, String(p?.ws ?? ''), String(p?.path ?? ''))
  if (!artAllowed.has(key) && artAllowed.size >= 500) artAllowed.delete(artAllowed.keys().next().value!)
  artAllowed.set(key, [...new Set([...(artAllowed.get(key) ?? []), ...hosts.map(h => h.toLowerCase())])])
  return { allowed: artHostsFor(key) }
}
// pick: the viewer's Comment mode (#3): an HTML page with the picker added (shared/artPick.ts); local: the request named
// this Mac's own address (main.ts' hostOk), never remote access's
// pinch=1: the viewer's page, zoomed by a pinch (shared/pinch.ts)
// still=1 (R158): a preview's page, a picture a few seconds after it loaded (shared/artHosts.ts ART_STILL)
// show=1 (F35): the app's colors when the address has them (shared/pageTheme.ts) and the one way a page answers the agent
// that shows it (shared/showBridge.ts), before the page's own scripts; without it, neither
export function artifactPage(path: string, origin: string | undefined, host: string | undefined, res: ServerResponse, q: URLSearchParams, local: boolean) {
  const pick = q.get('pick') === '1'
  const no = (code: number, text: string) => (res.writeHead(code, { 'content-type': 'text/plain' }), res.end(text))
  const m = /^\/(?:artifact|worktree)\/([0-9a-f]+)\/([\w.-]+)\/(.+)$/.exec(path)
  const wt = path.startsWith('/worktree/')
  if (wt && !local) return no(404, 'not there')
  if (!m || !urlKeyOk(m[1], `${wt ? 'worktree' : 'artifact'}:${m[2]}`)) return no(401, 'bad key') // that workspace's key only
  let body: Buffer
  let file: string
  try {
    file = wt ? filesMod.worktreeFile(m[2], decodeURIComponent(m[3])) : filesMod.artifactFile(m[2], decodeURIComponent(m[3]))
    if (statSync(file).size > 50 << 20) return no(413, 'over 50 MB')
    body = readFileSync(file)
  } catch {
    return no(404, 'not there')
  }
  res.writeHead(200, {
    'content-type': ART_TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    // fetch: its own folder and under it (hostOk checked the host; a raw ; or , in the path can't add a directive), not
    // the rest of the storage folder
    'content-security-policy': (csp => (host && !wt ? `${csp}; connect-src ${host}${path.slice(0, path.lastIndexOf('/') + 1).replace(/[;,\s]/g, encodeURIComponent)}` : csp))(artCsp(artHostsFor(artKeyOf(wt, m[2], decodeURIComponent(m[3]))))),
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
    'x-content-type-options': 'nosniff',
    ...(origin === 'null' && !(wt ? /^(text\/html|application\/json)/ : /^text\/html/).test(ART_TYPES[extname(file).toLowerCase()] ?? '') && { 'access-control-allow-origin': 'null' }), // its page's module scripts and fonts: CORS loads, from its opaque origin (sandboxed: Origin null)
  })
  if (q.get('show') === '1' && /^text\/html/.test(ART_TYPES[extname(file).toLowerCase()] ?? '')) body = Buffer.from(intoHead(themedPage(body.toString('utf8'), q), SHOW_BRIDGE))
  // storage the sandbox has none of, in memory, before its own scripts (ART_SHIM: ASCII, so latin1 keeps its bytes as they are)
  if (/^text\/html/.test(ART_TYPES[extname(file).toLowerCase()] ?? '')) body = Buffer.from(intoHead(body.toString('latin1'), `${ART_SHIM}${q.get('still') === '1' ? ART_STILL : ''}`), 'latin1')
  res.end(/^text\/html/.test(ART_TYPES[extname(file).toLowerCase()] ?? '') ? Buffer.concat([body, Buffer.from(`${q.get('pinch') === '1' ? PINCH : ''}${pick ? ART_PICK : ''}`)]) : body)
}
