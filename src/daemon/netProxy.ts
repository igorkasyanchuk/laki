// The wrapper sandbox's network (a wrapped profile's net: list, shared/wrap.ts): sandbox-exec lets the agent reach this
// Mac only, and its HTTPS_PROXY / HTTP_PROXY is this: an HTTP proxy on 127.0.0.1, one per daemon, that lets a tab
// CONNECT (or fetch plain http) only to the hosts on its list, each tab by a user:pass of its own in the proxy URL (one
// tab can't use another's list). The port and the passwords are kept in a 0600 file, so a terminal the pty host kept
// across a daemon restart goes on with its URL. A listed name is looked up once and refused when it's this Mac's or a
// private network's (netAddr.ts: DNS rebinding, a cloud's metadata address), then connected to at the address checked;
// localhost, listed by name, is this Mac's but for the daemon's and the proxy's own ports. Out of core's import cycle
// (stdlib and netAddr.ts only): test/net-proxy.test.ts runs it alone.
// S9: the URL is in the agent's environment, which another process of yours can read (ps eww): verifyPeer (wrapBox.ts)
// checks a connection's process is the tab's own (or, for a bot's, the daemon's own: under it, in no tab), so a sibling tab's borrowed password is
// refused (407). Once per connection: a keep-alive one that names another tab later is refused too.
// ponytail: an lsof per new connection (an agent's few keep-alive tunnels); a per-pid cache if one makes hundreds
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { writeAtomic } from '../shared/conn.ts'
import type { LookupAddress } from 'node:dns'
import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { connect, type AddressInfo, type Socket } from 'node:net'
import { publicAddr } from './netAddr.ts'

// list: a tab's hosts now (undefined: no such tab, or not one on a list); refused: a host it asked for that isn't.
// lookup: a listed host's one address on the internet, else it throws (publicAddr; tests' own DNS); ports: the daemon's;
// verifyPeer: the connection from this port (its other end) is the tab's own process, else refused (none: not checked)
export type ProxyHooks = { list: (tab: string) => string[] | undefined; refused: (tab: string, host: string) => void; lookup?: (host: string) => Promise<LookupAddress>; ports?: () => number[]; verifyPeer?: (port: number, tab: string) => Promise<boolean> }
let server: Server | undefined
let file = ''
let hooks: ProxyHooks = { list: () => undefined, refused: () => {} }
const pass = new Map<string, string>()

// a host on a list: the name itself, or a subdomain of a *. one (claude's wildcard); any case, a trailing dot. F41: an
// entry with a port (localhost:3000) is that port only; a bare one, every port of it
export function hostOn(host: string, list: readonly string[], port?: number) {
  const h = host.toLowerCase().replace(/\.$/, '').replace(/^\[|\]$/g, '')
  return (
    !!h &&
    list.some(e => {
      const [x, p] = (m => (m ? [m[1], Number(m[2])] : [e, undefined]))(/^(.+):(\d{1,5})$/.exec(e))
      return (p === undefined || p === port) && (x.startsWith('*.') ? h.endsWith(x.slice(1).toLowerCase()) : h === x.toLowerCase())
    })
  )
}
// the tab a request's Proxy-Authorization names, with that tab's own password, and its list; else none
function whoOf(req: IncomingMessage) {
  const m = /^Basic\s+([\w+/=]+)$/i.exec(req.headers['proxy-authorization'] ?? '')
  const said = m ? Buffer.from(m[1], 'base64').toString() : ''
  const i = said.indexOf(':')
  const tab = said.slice(0, i)
  const want = i > 0 ? pass.get(tab) : undefined
  const pw = Buffer.from(said.slice(i + 1))
  if (!want || pw.length !== want.length || !timingSafeEqual(pw, Buffer.from(want))) return
  const list = hooks.list(tab)
  return list && { tab, list }
}
// the tab a connection was checked for: a later request on it naming another is refused, never checked again
const checked = new WeakMap<Socket, string>()
async function peerOk(sock: Socket, tab: string) {
  const was = checked.get(sock)
  if (was !== undefined) return was === tab
  const ok = !hooks.verifyPeer || (await hooks.verifyPeer(sock.remotePort ?? 0, tab).catch(() => false)) // can't tell: refused
  if (ok) checked.set(sock, tab)
  return ok
}
const AUTH = 'proxy-authenticate: Basic realm="laki"\r\n'
const NOT_YOURS = "x-laki: Laki's wrapper sandbox: this proxy password is another tab's\r\n"
const no = (s: Socket, code: number, what: string, extra = '') => s.end(`HTTP/1.1 ${code} ${what}\r\n${extra}content-length: 0\r\nconnection: close\r\n\r\n`)
const why = (host: string) => `Laki's wrapper sandbox: ${host} isn't on this profile's list (its card: Allow this domain in this project)`
const notOut = (host: string) => `Laki's wrapper sandbox: ${host} is this Mac's or a private network's address, or has none`
// where a listed host is reached: undefined for localhost by name (this Mac's, not the daemon's port or this proxy's),
// else the one address checked; a name that resolves to this Mac or a LAN (or doesn't): thrown, and code: no answer
async function target(host: string, port: number): Promise<LookupAddress | undefined> {
  if (host.toLowerCase().replace(/\.$/, '') === 'localhost') {
    if (port === (server?.address() as AddressInfo | null)?.port || hooks.ports?.().includes(port)) throw new Error(notOut(host))
    return
  }
  return (hooks.lookup ?? publicAddr)(host)
}
const refusal = (e: unknown) => ((e as { code?: unknown }).code ? 502 : 403) as 502 | 403 // a lookup's ENOTFOUND: no such host

function onConnect(req: IncomingMessage, sock: Socket, head: Buffer) {
  sock.on('error', () => sock.destroy())
  const who = whoOf(req)
  if (!who) return no(sock, 407, 'Proxy Authentication Required', AUTH)
  void peerOk(sock, who.tab).then(ok => (ok ? tunnel(req, sock, head, who) : sock.destroyed || no(sock, 407, 'Proxy Authentication Required', AUTH + NOT_YOURS)))
}
function tunnel(req: IncomingMessage, sock: Socket, head: Buffer, who: { tab: string; list: string[] }) {
  if (sock.destroyed) return
  const at = /^(\[[0-9a-f:.]+\]|[^:[\]\s]+):(\d{1,5})$/i.exec(req.url ?? '')
  if (!at) return no(sock, 400, 'Bad Request')
  // a port net.connect takes (0 or past 65535 throws in this listener: the agent never answered, the daemon's trouble)
  const port = Number(at[2])
  if (!(port >= 1 && port <= 65535)) return no(sock, 400, 'Bad Request')
  const host = at[1].replace(/^\[|\]$/g, '')
  if (!hostOn(host, who.list, port)) return hooks.refused(who.tab, host), no(sock, 403, 'Forbidden', `x-laki: ${why(`${host}:${port}`)}\r\n`)
  void target(host, port).then(
    addr => {
      if (sock.destroyed) return
      let open = false
      let up: Socket
      try {
        up = connect(port, addr?.address ?? host, () => {
          open = true
          sock.write('HTTP/1.1 200 Connection Established\r\n\r\n')
          if (head.length) up.write(head)
          up.pipe(sock)
          sock.pipe(up)
        })
      } catch {
        return no(sock, 502, 'Bad Gateway') // any other throw of connect's (a host it won't take) answered here, not uncaught; no upstream to end
      }
      up.on('error', () => (open ? sock.destroy() : no(sock, 502, 'Bad Gateway')))
      sock.on('close', () => up.destroy())
    },
    e => (c => no(sock, c, c === 403 ? 'Forbidden' : 'Bad Gateway', c === 403 ? `x-laki: ${notOut(host)}\r\n` : ''))(refusal(e)),
  )
}
function onRequest(req: IncomingMessage, res: ServerResponse) {
  const who = whoOf(req)
  if (!who) return void res.writeHead(407, { 'proxy-authenticate': 'Basic realm="laki"' }).end()
  void peerOk(req.socket, who.tab).then(ok => (ok ? fetchFor(req, res, who) : res.destroyed || void res.writeHead(407, { 'proxy-authenticate': 'Basic realm="laki"', 'x-laki': "Laki's wrapper sandbox: this proxy password is another tab's" }).end()))
}
function fetchFor(req: IncomingMessage, res: ServerResponse, who: { tab: string; list: string[] }) {
  if (res.destroyed) return
  const u = URL.canParse(req.url ?? '') ? new URL(req.url!) : undefined
  if (u?.protocol !== 'http:') return void res.writeHead(400).end('a proxy request: http://host/path, or CONNECT for https')
  const host = u.hostname.replace(/^\[|\]$/g, '')
  const port = Number(u.port) || 80
  if (!hostOn(host, who.list, port)) return hooks.refused(who.tab, host), void res.writeHead(403).end(why(`${host}:${port}`))
  const { 'proxy-authorization': _a, 'proxy-connection': _c, ...headers } = req.headers
  void target(host, port).then(
    at => {
      if (res.destroyed) return
      const up = request(u, { method: req.method, headers, ...(at && { lookup: (_h, o, cb) => (o.all ? cb(null, [at]) : cb(null, at.address, at.family)) }) }, r => (res.writeHead(r.statusCode ?? 502, r.headers), r.pipe(res))) // at: the address checked, no second lookup
      up.on('error', () => (res.headersSent ? res.destroy() : res.writeHead(502).end()))
      res.on('close', () => up.destroy()) // the agent gone (or done): nothing more pulled from the host
      req.pipe(up)
    },
    e => (c => void res.writeHead(c).end(c === 403 ? notOut(host) : ''))(refusal(e)),
  )
}

const keep = () => {
  try {
    writeAtomic(file, JSON.stringify({ port: (server?.address() as AddressInfo | null)?.port, tabs: Object.fromEntries(pass) }), 0o600)
  } catch {}
}
// at the daemon's start, before tabs start again: the port it had (a kept terminal's URL), else a new one
export async function proxyUp(at: string, h: ProxyHooks) {
  file = at
  hooks = h
  let kept: { port?: unknown; tabs?: Record<string, unknown> } = {}
  try {
    kept = JSON.parse(readFileSync(at, 'utf8'))
  } catch {}
  for (const [t, p] of Object.entries(kept.tabs ?? {})) if (typeof p === 'string' && h.list(t)) pass.set(t, p)
  const s = createServer(onRequest).on('connect', onConnect)
  const listen = (port: number) => new Promise<void>((ok, fail) => s.once('error', fail).listen(port, '127.0.0.1', () => (s.off('error', fail), ok())))
  const port = Number(kept.port)
  await (Number.isInteger(port) && port > 1024 && port < 65536 ? listen(port).catch(() => listen(0)) : listen(0))
  server = s
  keep()
}
// a wrapped tab's proxy URL as it starts: a new password each start; keep: the one it has (a bot's turn may be using it)
export function proxyFor(tab: string, keepIt = false): string {
  if (!server) throw new Error("the wrapper sandbox's network proxy isn't running")
  if (!/^[\w-]+$/.test(tab)) throw new Error(`not a tab's id: ${tab}`)
  const pw = (keepIt && pass.get(tab)) || randomBytes(18).toString('hex')
  pass.set(tab, pw)
  keep()
  return `http://${tab}:${pw}@127.0.0.1:${(server.address() as AddressInfo).port}`
}
export function proxyDrop(tab: string) {
  if (pass.delete(tab)) keep()
}
export const proxyPort = () => (server?.address() as AddressInfo | null)?.port // botVault.ts: never a bot's site
export const proxyDown = () => new Promise<void>(ok => (server ? (server.closeAllConnections(), server.close(() => ok()), (server = undefined)) : ok()))
