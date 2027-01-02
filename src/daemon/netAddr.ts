// L7: an address on the internet, by what a name resolves to, not by the name: the picture proxy (main.ts imgPage)
// looks a host up, refuses it when any of its addresses is this Mac's, a private network's or none, then connects to the
// address it checked (a second lookup can't answer otherwise: DNS rebinding); with an Outbound proxy, through it by name
// (getPublic). Pure but for the lookup and the proxy setting: test/net-addr.test.ts
import type { LookupAddress } from 'node:dns'
import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import type { IncomingMessage } from 'node:http'
import { BlockList, isIP, type Socket } from 'node:net'
import { Readable } from 'node:stream'
import { inRig } from './dir.ts'

// loopback, private, link-local, CGNAT, unique local, unspecified ("this network"), multicast, documentation, Teredo
// (2001::/32: an IPv4 inside, obfuscated) and NAT64's local-use 64:ff9b:1::/48; BlockList checks an IPv4 mapped in IPv6
// (::ffff:127.0.0.1) by its IPv4 rules too. NAT64's 64:ff9b::/96 and 6to4's 2002::/16 go by the IPv4 they carry: a
// network with a NAT64 gateway or a 6to4 relay reaches its LAN's through them
const NO = new BlockList()
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16], ['192.0.2.0', 24], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4]] as const) NO.addSubnet(a, n, 'ipv4')
for (const [a, n] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['2001::', 32], ['2001:db8::', 32], ['64:ff9b:1::', 48], ['::', 96], ['::ffff:0:0:0', 96]] as const) NO.addSubnet(a, n, 'ipv6') // ::/96: IPv4-compatible, ::ffff:0:a.b.c.d: IPv4-translated (no public address in either)
// an IPv6 address's eight 16-bit groups (isIP said it's one): :: filled in, a dotted IPv4 at its end as two groups
const groups = (ip: string) => {
  const [l, r] = ip
    .replace(/%.*$/, '')
    .replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_, a, b, c, d) => `${((+a << 8) | +b).toString(16)}:${((+c << 8) | +d).toString(16)}`)
    .split('::')
  const L = l ? l.split(':') : []
  const R = r ? r.split(':') : []
  return [...L, ...(r === undefined ? [] : Array(8 - L.length - R.length).fill('0')), ...R].map(h => parseInt(h, 16))
}
const v4 = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`
export const addrPrivate = (ip: string): boolean => {
  const v = isIP(ip)
  if (!v) return true // not an address: refused too
  if (NO.check(ip, v === 6 ? 'ipv6' : 'ipv4')) return true
  if (v === 4) return false
  const g = groups(ip)
  if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every(x => !x)) return NO.check(v4(g[6], g[7]), 'ipv4') // NAT64: the last 32 bits
  return g[0] === 0x2002 && NO.check(v4(g[1], g[2]), 'ipv4') // 6to4: bits 16 to 48
}

// an http(s) URL whose host as written is this Mac (an extension's URL source: the user's own service), by its parsed
// hostname (a userinfo's localhost@ is no host); a URL that won't parse isn't. URL's hostname keeps ::1's brackets
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])
export const localUrl = (u: string) => /^https?:\/\//i.test(u) && URL.canParse(u) && LOCAL_HOSTS.has(new URL(u).hostname)
// S36: a parsed URL's hostname that is this Mac however it's written: loopback whole (127.0.0.2), the unspecified address
// (0.0.0.0, [::]: a connection to it lands on loopback), an IPv4 one inside an IPv6 (a bot's sites, the Outbound proxy's
// own exceptions)
const LOOP = new BlockList()
LOOP.addSubnet('127.0.0.0', 8, 'ipv4')
LOOP.addAddress('0.0.0.0', 'ipv4')
for (const a of ['::', '::1']) LOOP.addAddress(a, 'ipv6')
export const loopHost = (hostname: string) => (h => h === 'localhost' || (!!isIP(h) && LOOP.check(h, isIP(h) === 6 ? 'ipv6' : 'ipv4')))(hostname.toLowerCase().replace(/^\[|\]$/g, ''))
// S16: Laki's own ports on this Mac (the daemon's, the Outbound proxy's, inbound webhooks', a share's), as main.ts names
// them (out of their modules' cycle); a URL on this Mac at one is never a workflow's webhook, an extension's or a quota's
// source, nor a bot's site (botVault.ts). Theirs only by its port: no redirect is followed there (manual, error)
let own: () => (number | undefined)[] = () => []
export const setOwnPorts = (f: typeof own) => void (own = f)
export const ownPorts = () => own().filter((p): p is number => !!p)
export function refuseOwnPort(u: string) {
  if (!localUrl(u)) return
  const x = new URL(u)
  if (ownPorts().includes(Number(x.port || (x.protocol === 'https:' ? 443 : 80)))) throw new Error(`${x.host}: can't call Laki's own port`)
}

type Look = (host: string) => Promise<LookupAddress[]>
// the rig's resolver (LAKI_TEST_DNS: { name: address }), only in its daemon (dir.ts inRig): a test names a host that
// resolves to this Mac without DNS
const looks: Look = h => {
  const fake = inRig() && process.env.LAKI_TEST_DNS ? (JSON.parse(process.env.LAKI_TEST_DNS) as Record<string, string>)[h] : undefined
  return fake ? Promise.resolve([{ address: fake, family: isIP(fake) }]) : lookup(h, { all: true })
}

// a host's address to connect to, every one it has on the internet, else it throws
export async function publicAddr(host: string, look: Look = looks): Promise<LookupAddress> {
  const h = host.replace(/^\[|\]$/g, '')
  const all = isIP(h) ? [{ address: h, family: isIP(h) }] : await look(h)
  if (!all.length || all.some(a => addrPrivate(a.address))) throw new Error(`${host} isn't on the internet`)
  return all[0]
}

// Settings' Outbound proxy, as outProxy.ts' outFetch sets it when the daemon starts (that module imports core: this one
// stays out of its graph, the usage scan's worker imports it through usage.ts)
export type ProxyVia = { connect: (o: { hostname: string; port: string; protocol: string }, cb: (e: Error | null, s?: Socket) => void) => void; fail: (host: string, e: Error) => Error }
export const outVia: { get?: () => ProxyVia | undefined } = {}
// GET an https URL at the address publicAddr checked: the name stays the TLS server name and the Host header.
// Settings' Outbound proxy set (outVia: outProxy.ts proxyVia): never direct, a CONNECT to the host by name through it, after
// the checks a name still allows: no IP literal of a private or loopback range, no localhost name, and a name this
// Mac resolves to such an address refused too (one it can't resolve: the proxy may). The address the proxy itself
// resolves isn't checked: accepted, as the proxy is the user's own choice of exit for Laki's requests (what it reaches
// is what they chose it to reach), and pinning needs a lookup the proxy's network may not answer the same
// send: another method and its body (a workflow's webhook: fetchPublic)
export async function getPublic(u: string, signal: AbortSignal, headers: Record<string, string>, send: { method?: string; body?: string | Buffer } = {}): Promise<IncomingMessage> {
  const url = new URL(u)
  const { method = 'GET', body } = send
  if (body !== undefined) headers = { ...headers, 'content-length': String(Buffer.byteLength(body)) }
  if (url.protocol !== 'https:') throw new Error('https only')
  const via = outVia.get?.()
  if (via) {
    const h = url.hostname.replace(/^\[|\]$/g, '')
    const no = isIP(h) ? addrPrivate(h) : /(^|\.)localhost\.?$/i.test(h) || (await looks(h).catch(() => [])).some(a => addrPrivate(a.address))
    if (no) throw new Error(`${url.hostname} isn't on the internet`)
    return new Promise((ok, fail) => {
      const req = request(url, { method, signal, headers, createConnection: ((_o: unknown, cb: (e: Error | null, s?: Socket) => void) => via.connect({ hostname: h, port: url.port, protocol: 'https:' }, cb)) as never }, ok)
      req.on('error', e => fail(e.name === 'AbortError' ? e : via.fail(url.hostname, e)))
      req.end(body)
    })
  }
  const at = await publicAddr(url.hostname)
  return new Promise((ok, fail) => {
    const req = request(url, { method, signal, headers, lookup: (_h, o, cb) => (o.all ? cb(null, [at]) : cb(null, at.address, at.family)) }, ok)
    req.on('error', fail)
    req.end(body)
  })
}

// a request to an https URL on the internet (getPublic: its name's every address checked, then that one connected to;
// through the Outbound proxy when set), its answer as fetch's; no redirect followed (a 3xx is the answer)
export async function fetchPublic(u: string, init: { method: string; headers: Record<string, string>; body?: string | Blob; signal: AbortSignal }): Promise<Response> {
  const body = init.body instanceof Blob ? Buffer.from(await init.body.arrayBuffer()) : init.body
  const res = await getPublic(u, init.signal, init.headers, { method: init.method, body })
  const headers = new Headers()
  for (let i = 0; i < res.rawHeaders.length; i += 2) headers.append(res.rawHeaders[i], res.rawHeaders[i + 1])
  const none = [204, 205, 304].includes(res.statusCode ?? 0) // a Response with these has no body
  if (none) res.resume()
  return new Response(none ? null : (Readable.toWeb(res) as ReadableStream<Uint8Array>), { status: res.statusCode, statusText: res.statusMessage, headers })
}

// getPublic, its redirects followed: at most 5, each to https and its address checked again as the first was (an
// extension's URL source: a public host answering 302 to this Mac, a router or 169.254.169.254 is refused). A redirect
// to another origin (scheme, host, port) drops the credential headers (CREDS, and those the caller names in secret)
// for that hop and every one after it: a token goes to the host it was given for only; sameOrigin: refused instead
// (a quota source's, which can't work without its token). get: the tests' stand-in for every hop. send (F301): its method and
// body: a 301, 302 or 303 goes on as a GET without them, as a browser's does; a 307 or 308 sends them again, to the same origin only
const CREDS = ['authorization', 'cookie', 'proxy-authorization']
export type Get = typeof getPublic
export async function getFollow(u: string, signal: AbortSignal, headers: Record<string, string>, o: { get?: Get; secret?: string[]; sameOrigin?: boolean; send?: { method?: string; body?: string } } = {}): Promise<IncomingMessage> {
  const get = o.get ?? getPublic
  const drop = new Set([...CREDS, ...(o.secret ?? [])].map(k => k.toLowerCase()))
  let url = new URL(u)
  let h = headers
  let send = o.send
  for (let hops = 0; ; hops++) {
    const res = await get(url.href, signal, h, send)
    const to = res.headers.location
    if (!res.statusCode || res.statusCode < 300 || res.statusCode > 399 || !to) return res
    res.resume()
    if (hops === 5) throw new Error('more than 5 redirects')
    const next = new URL(to, url)
    if (next.protocol !== 'https:') throw new Error(`a redirect to ${next.protocol}// refused: https only`)
    if (send && res.statusCode < 307) (send = undefined), (h = Object.fromEntries(Object.entries(h).filter(([k]) => k.toLowerCase() !== 'content-type')))
    if (next.origin !== url.origin) {
      if (send?.body !== undefined) throw new Error(`a redirect to ${next.host} refused: what it sends is for ${url.host}`)
      if (o.sameOrigin) throw new Error(`the source moved to ${next.host}: update its address`)
      h = Object.fromEntries(Object.entries(h).filter(([k]) => !drop.has(k.toLowerCase())))
    }
    url = next
  }
}
