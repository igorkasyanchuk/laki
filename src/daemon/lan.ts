// M54: remote access on the local network (remote.ts via 'lan'): this Mac's own HTTPS door in front of the daemon, open
// only while it runs, on one private IPv4 address of this Mac. The daemon itself stays on 127.0.0.1; the door is to it
// what cloudflared or tailscale serve is: remote access's origin, link key, PIN and tries are the same (main.ts). Never
// plain http: node's https server ends such a connection. Its certificate is Laki's own (openssl, the system's), so a
// browser warns; it's good for that one address only (its name constraints), so a phone that trusts it trusts it for
// nothing else, and its key (0600) is in no backup (dir.ts). Why so, and what each browser needs: docs/dev/remote/local-network.md
import { createPrivateKey, X509Certificate } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { type IncomingMessage, request, type ServerResponse } from 'node:http'
import { createServer } from 'node:https'
import { connect } from 'node:net'
import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import type { Duplex } from 'node:stream'
import { dir, inRig } from './dir.ts'
import { run } from './toolStop.ts'

const PORT = 4870 // the same each start when it's free, so a browser's "go on anyway" and an installed certificate hold
const PRIVATE = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/
const REAL = /^(en|eth|wl|bond|team|br\d+$)/ // Wi-Fi's and a cable's; never a VPN's, a container's, a virtual machine's, AirDrop's, whatever theirs are called

// this Mac's address on the network it's on: a private IPv4 one, Wi-Fi's or a cable's; none: no door. The rig's is
// LAKI_LAN_IP (a loopback stand-in), never a real one
export function lanIp(all = networkInterfaces()): string | undefined {
  if (inRig()) return process.env.LAKI_LAN_IP
  return Object.entries(all).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).filter(([n]) => REAL.test(n)).flatMap(([, l]) => l ?? []).find(a => a.family === 'IPv4' && !a.internal && PRIVATE.test(a.address))?.address
}
// still this Mac's: a network left, or another address on it, ends the run (remote.ts remoteTick)
export const lanHere = (ip: string, all = networkInterfaces()) => (inRig() ? process.env.LAKI_LAN_IP === ip : Object.values(all).some(l => l?.some(a => a.address === ip)))

const folder = () => join(dir, 'lan')
export const lanCertFile = () => join(folder(), 'Laki on this network.crt') // to AirDrop to an iPhone: no key in it
const DAYS = 397
const conf = (ip: string) => `[req]
distinguished_name=dn
x509_extensions=v3
prompt=no
[dn]
CN=Laki (${ip})
[v3]
basicConstraints=critical,CA:TRUE,pathlen:0
keyUsage=critical,digitalSignature,keyCertSign
extendedKeyUsage=serverAuth
subjectKeyIdentifier=hash
subjectAltName=IP:${ip}
nameConstraints=critical,permitted;IP:${ip}/255.255.255.255,permitted;DNS:laki.invalid
`
// the kept one while it's this address's, its key's, and good for a month more
function kept(ip: string): { key: string; cert: string } | undefined {
  try {
    const [key, cert] = [readFileSync(join(folder(), 'key.pem'), 'utf8'), readFileSync(lanCertFile(), 'utf8')]
    const x = new X509Certificate(cert)
    return x.checkIP(ip) && x.checkPrivateKey(createPrivateKey(key)) && Date.parse(x.validTo) > Date.now() + 30 * 86400e3 ? { key, cert } : undefined
  } catch {
    return undefined // none yet, or unreadable: made again
  }
}
export async function lanCert(ip: string, bin = existsSync('/usr/bin/openssl') ? '/usr/bin/openssl' : 'openssl'): Promise<{ key: string; cert: string; print: string }> {
  let c = kept(ip)
  if (!c) {
    const d = folder()
    rmSync(d, { recursive: true, force: true })
    mkdirSync(d, { recursive: true, mode: 0o700 })
    const [key, cnf] = [join(d, 'key.pem'), join(d, 'openssl.cnf')]
    writeFileSync(key, '', { mode: 0o600 }) // before openssl writes in it: never readable by others, not for a moment
    writeFileSync(cnf, conf(ip), { mode: 0o600 })
    try {
      await run(bin, ['ecparam', '-genkey', '-name', 'prime256v1', '-noout', '-out', key], { timeout: 20000 })
      await run(bin, ['req', '-x509', '-new', '-sha256', '-key', key, '-days', String(DAYS), '-config', cnf, '-out', lanCertFile()], { timeout: 20000 })
    } catch (e) {
      if ((e as { code?: unknown }).code === 'ENOENT') throw new Error("Local network needs openssl to make its certificate, and it isn't here: install it, or use Tailscale")
      throw new Error(`openssl couldn't make the certificate: ${String((e as { stderr?: unknown }).stderr || (e as Error).message).trim().split('\n').at(-1)}`)
    }
    c = kept(ip)
    if (!c) throw new Error("openssl made a certificate Laki can't use: remote access isn't on")
  }
  return { ...c, print: new X509Certificate(c.cert).fingerprint256 }
}

// what passes: this door's own Host always. Till the PIN is given (opened), only the page's files and /pin, all else
// refused here, before the daemon sees it; after it, what the daemon takes from the page's origin: anything but a GET
// must name that origin (the daemon takes none from a program of this Mac's)
const FILE = /^\/(assets\/)?[\w.-]*$/
const KEYED = /^\/(img|ws|rpc|push|tap)$/
export function lanNo(q: Pick<IncomingMessage, 'headers' | 'method' | 'url'>, host: string, opened: boolean, upgrade = false): string | undefined {
  if (q.headers.host !== host) return 'host not allowed'
  const path = (q.url ?? '/').split('?')[0]
  if ((upgrade || (q.method !== 'GET' && q.method !== 'HEAD')) && q.headers.origin !== `https://${host}`) return 'origin not allowed'
  if (q.headers.origin !== undefined && q.headers.origin !== `https://${host}`) return 'origin not allowed'
  if (opened) return undefined
  if (!upgrade && q.method === 'POST' && path === '/pin') return undefined
  return !upgrade && (q.method === 'GET' || q.method === 'HEAD') && FILE.test(path) && !KEYED.test(path) ? undefined : 'the PIN first'
}
// who asks, said by this door: what a client says of itself (a proxy's headers) is dropped
const said = (q: IncomingMessage) => Object.fromEntries([...Object.entries(q.headers).filter(([k]) => !/^(cf-|tailscale-|x-forwarded-|forwarded$|x-real-ip$)/.test(k)), ['x-forwarded-for', q.socket.remoteAddress ?? '?']])

export type LanRun = { stop: () => void; url: string; print: string; ip: string }
// ended: its server failed on its own. opened: the link was opened with its PIN
export async function lanServe(to: number, opened: () => boolean, ended: (why: string) => void): Promise<LanRun> {
  const ip = lanIp()
  if (!ip) throw new Error("this Mac isn't on a local network now: join its Wi-Fi or plug in a cable")
  const { key, cert, print } = await lanCert(ip)
  let host = ''
  const server = createServer({ key, cert, minVersion: 'TLSv1.2' }, (q: IncomingMessage, r: ServerResponse) => {
    const no = lanNo(q, host, opened())
    if (no) return void r.writeHead(403, { 'content-type': 'application/json', connection: 'close' }).end(JSON.stringify({ error: no }))
    const up = request({ host: '127.0.0.1', port: to, method: q.method, path: q.url, headers: said(q) }, a => {
      r.writeHead(a.statusCode ?? 502, a.rawHeaders)
      a.on('error', () => r.destroy())
      a.pipe(r)
    })
    r.on('close', () => r.writableEnded || up.destroy())
    up.on('error', () => (r.headersSent ? r.destroy() : r.writeHead(502).end()))
    q.on('error', () => up.destroy())
    q.pipe(up)
  })
  server.maxConnections = 200
  server.on('upgrade', (q: IncomingMessage, s: Duplex, head: Buffer) => {
    s.on('error', () => s.destroy())
    if (lanNo(q, host, opened(), true)) return void s.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n')
    const up = connect(to, '127.0.0.1', () => {
      up.write(`${q.method} ${q.url} HTTP/1.1\r\n${Object.entries(said(q)).flatMap(([k, v]) => [v].flat().map(x => `${k}: ${x}\r\n`)).join('')}\r\n`)
      if (head.length) up.write(head)
      up.pipe(s).pipe(up)
    })
    up.on('error', () => s.destroy()).on('close', () => s.destroy())
    s.on('close', () => up.destroy())
  })
  server.on('tlsClientError', () => {}) // plain http, a browser that didn't go on: its socket ends
  const open = (port: number) => new Promise<number>((ok, no) => {
    server.once('error', no).listen(port, ip, () => (server.off('error', no), ok((server.address() as { port: number }).port)))
  })
  const port = await (inRig() ? open(0) : open(PORT).catch(() => open(0)))
  host = `${ip}:${port}`
  let live = true
  const stop = () => {
    live = false
    server.close()
    server.closeAllConnections()
    for (const s of socks) s.destroy() // an upgraded one is no connection of the server's any more
  }
  const socks = new Set<Duplex>()
  server.on('secureConnection', s => (socks.add(s), s.once('close', () => socks.delete(s))))
  server.on('error', e => live && (stop(), ended((e as Error).message)))
  return { stop, url: `https://${host}`, print, ip }
}
