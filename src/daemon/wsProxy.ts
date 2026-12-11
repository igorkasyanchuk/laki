// F5: each workspace's own local address, <workspace>.<project>.localhost:<port> (browsers send *.localhost to this
// Mac by themselves: no DNS, no /etc/hosts), its tabs' $LAKI_URL and the view's WorkspaceView.url. One server on
// 127.0.0.1 (PREFERRED, else any port: another daemon has it), by the request's Host to a live workspace's $PORT on this
// Mac, plain HTTP and WebSocket upgrades; any other Host: 404. Never Laki's own ports (the daemon's, its own). Settings ›
// General › Workspace addresses (settings.wsUrls false): off, the port closed. Its cookies and storage are its own
// (another origin than localhost:<port>, and than every other workspace's). No token or Origin check, as the dev servers
// it fronts have none: it never reaches Laki's own API (ownPorts), and a Host not a workspace's (DNS rebinding) is a 404
// ponytail: local workspaces only (an SSH host's or a codespace's port is forwarded elsewhere); a tab started before the
// server listens (the daemon's first tick) has no $LAKI_URL; two workspace ids alike but for case or punctuation in
// one project share an address (the oldest wins)
import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { connect } from 'node:net'
import type { Duplex } from 'node:stream'
import type { AddressInfo } from 'node:net'
import type { Workspace } from '../shared/types.ts'
import { changed, state } from './core.ts'
import { ownPorts } from './netAddr.ts'

export const PREFERRED = 5254 // LAKI on a phone's keys
let server: Server | undefined
let port = 0
export const wsProxyPort = () => port
const on = () => state.settings?.wsUrls !== false

// a DNS label: lowercase letters, digits and inner hyphens, 40 at most
export const label = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/^-+|-+$/g, '') || 'x'

// a live local workspace's host name; a project whose name makes another's label gets its id's start too
export function wsHost(w: Workspace) {
  const p = state.projects.find(x => x.id === w.project)
  if (!p || p.kind || p.host || w.host || w.archived || !w.port) return undefined
  const pl = label(p.name)
  return `${label(w.id)}.${state.projects.some(x => x !== p && label(x.name) === pl) ? `${pl}-${label(p.id).slice(0, 6)}` : pl}.localhost`
}

// started as the daemon loads (core.ts load) and on any ask, closed once switched off
export const wsProxyOn = () => (on() ? start() : stop())
// its address
export function wsProxyUrl(w: Workspace) {
  wsProxyOn()
  const h = on() && port && wsHost(w)
  return h ? `http://${h}:${port}` : undefined
}

function start() {
  if (server) return
  const s = (server = createServer(serve))
  s.on('upgrade', upgrade)
  s.unref() // never what keeps the daemon (or a test importing core) running
  const up = () => {
    if (server !== s) return
    port = (s.address() as AddressInfo).port
    s.on('error', () => {}) // listening: a socket's own errors are its own
    changed() // the view gets the addresses
  }
  s.once('error', () => s.once('error', () => stop()).listen(0, '127.0.0.1', up)) // taken: a port the system picks
  s.listen(PREFERRED, '127.0.0.1', up)
}
function stop() {
  server?.close()
  server?.closeAllConnections() // a browser's kept-alive one too
  server = undefined
  port = 0
}

// the request's workspace's $PORT: its Host, a live workspace's; never Laki's own
function target(req: IncomingMessage) {
  if (!on()) return undefined
  const host = String(req.headers.host ?? '').toLowerCase().replace(/:\d+$/, '')
  const w = host.endsWith('.localhost') ? state.workspaces.find(x => wsHost(x) === host) : undefined
  return w && !ownPorts().includes(w.port) && w.port !== port ? w.port : undefined
}
const fwd = (req: IncomingMessage) => ({ 'x-forwarded-host': String(req.headers.host ?? ''), 'x-forwarded-proto': 'http', 'x-forwarded-for': req.socket.remoteAddress ?? '127.0.0.1' })
const NONE = "No Laki workspace has this address (Settings › General › Workspace addresses lists how they're made)\n"

function serve(req: IncomingMessage, res: ServerResponse) {
  const to = target(req)
  if (!to) return void res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' }).end(NONE)
  const up = request({ host: '127.0.0.1', port: to, method: req.method, path: req.url, headers: { ...req.headers, ...fwd(req) } }, r => {
    res.writeHead(r.statusCode ?? 502, r.statusMessage, r.rawHeaders) // as given: each Set-Cookie its own
    r.pipe(res)
  })
  up.on('error', () => (res.headersSent ? res.destroy() : res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' }).end(`Nothing listens on its port ${to} ($PORT) yet: start its dev server\n`)))
  req.on('error', () => up.destroy())
  req.pipe(up)
}

// a WebSocket (or any upgrade): its request line and headers as they came, then both ways raw
function upgrade(req: IncomingMessage, sock: Duplex, head: Buffer) {
  sock.on('error', () => {})
  const to = target(req)
  if (!to) return void sock.end('HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n')
  const up = connect(to, '127.0.0.1', () => {
    const h = Object.entries(fwd(req)).flat()
    const raw = [...req.rawHeaders, ...h].reduce((s, v, i) => s + (i % 2 ? `${v}\r\n` : `${v}: `), '')
    up.write(`${req.method} ${req.url} HTTP/1.1\r\n${raw}\r\n`)
    if (head.length) up.write(head)
    up.pipe(sock).pipe(up)
  })
  up.on('error', () => sock.destroy())
  sock.on('close', () => up.destroy())
}
