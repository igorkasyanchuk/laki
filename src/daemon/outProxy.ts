// Settings › General › Outbound proxy (settings.outProxy: http://[user:password@]host:port, or https://): Laki's own
// requests (fetch: Laki AI, Usage's prices and plan limits, phone pushes, Telegram, agents' versions…) go through it, a
// CONNECT tunnel with TLS to the site inside it, from the next request on (outFetch wraps globalThis.fetch once, as the
// daemon starts, and reads the setting at each call). Never put in process.env: terminals and agents keep the
// environment they were started with. The proxy down or refusing: those requests fail and say so, never direct. Unset:
// the launch environment's (Node's own dispatcher). One with a user or password is kept out of state.json (envKeys.ts,
// as the webhook's URL); the store not giving it back: requests fail, never direct. This Mac's own addresses always go direct. Not the wrapper sandbox's
// proxy (netProxy.ts), which is the agents'. The app's own update check: main's update.ts, its own session's proxy.
// netAddr's getPublic (a page's https picture, a quota source's numbers) goes through it too (proxyVia), by name.
import net from 'node:net'
import tls from 'node:tls'
import { log, state } from './core.ts'
import { stopOf } from './toolStop.ts'
import { outProxyUnread } from './envKeys.ts'
import { outVia, type ProxyVia } from './netAddr.ts'

type Opts = { hostname: string; port: string; protocol: string; servername?: string }
type Connect = (o: Opts, cb: (e: Error | null, s?: net.Socket) => void) => void
type Dispatcher = { close(): Promise<void> }
const LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/i // URL's hostname brackets an IPv6 one
let AgentOf: (new (o: { connect: Connect }) => Dispatcher) | undefined
let used: { url: string; d: Dispatcher } | undefined

// a proxy URL as the setting takes it, or why not (never the value itself in the error: it may hold a password)
const BAD = "Outbound proxy: an address like http://host:port (or http://user:password@host:port)"
export function proxyUrl(v: string) {
  if (!URL.canParse(v.trim())) throw new Error(BAD)
  const u = new URL(v.trim())
  if ((u.protocol !== 'http:' && u.protocol !== 'https:') || !u.hostname || (u.pathname !== '/' && u.pathname !== '') || u.search || u.hash) throw new Error(BAD)
  return u
}
// settingsSet's (main.ts): the field's value checked, kept as typed; '' clears it (the launch environment's again)
export function outProxyOk<T extends object>(p: T): T {
  const o = p as { outProxy?: unknown }
  if (o.outProxy === undefined) return p
  const v = String(o.outProxy ?? '').trim().replace(/\/+$/, '')
  if (v) proxyUrl(v)
  return { ...p, outProxy: v }
}
const where = (u: URL) => `${u.hostname}:${u.port || (u.protocol === 'https:' ? 443 : 80)}` // never its password
// a user or password as typed in the URL: its %XX decoded; a lone % (50%off) kept as it is
const dec = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

// a connection to the site through the proxy: CONNECT host:port, a 2xx, then TLS to the site (an https one)
function tunnel(proxy: URL): Connect {
  return (o, cb) => {
    let told = false
    const tell = (e: Error | null, s?: net.Socket) => void (told || ((told = true), cb(e, s)))
    const pport = Number(proxy.port) || (proxy.protocol === 'https:' ? 443 : 80)
    const s: net.Socket = proxy.protocol === 'https:' ? tls.connect({ host: proxy.hostname, port: pport, servername: net.isIP(proxy.hostname) ? undefined : proxy.hostname }) : net.connect(pport, proxy.hostname)
    const fail = (e: Error) => (s.destroy(), tell(e))
    s.setTimeout(30_000, () => fail(new Error('it took too long to answer')))
    s.once('error', fail)
    const port = Number(o.port) || (o.protocol === 'https:' ? 443 : 80)
    const target = `${o.hostname.includes(':') && !o.hostname.startsWith('[') ? `[${o.hostname}]` : o.hostname}:${port}`
    const auth = proxy.username ? `Proxy-Authorization: Basic ${Buffer.from(`${dec(proxy.username)}:${dec(proxy.password)}`).toString('base64')}\r\n` : ''
    s.once(proxy.protocol === 'https:' ? 'secureConnect' : 'connect', () => s.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n${auth}\r\n`))
    let head = Buffer.alloc(0)
    const read = (d: Buffer) => {
      head = Buffer.concat([head, d])
      const end = head.indexOf('\r\n\r\n')
      if (end < 0) return void (head.length > 16384 && fail(new Error('its answer was too long')))
      s.off('data', read)
      const line = head.subarray(0, head.indexOf('\r\n')).toString('latin1')
      if (!/^HTTP\/1\.[01] 2\d\d/.test(line)) return fail(new Error(`it answered ${line.replace(/^HTTP\/1\.[01] /, '').slice(0, 80) || 'nothing'}`))
      if (o.protocol !== 'https:') return s.setTimeout(0), s.off('error', fail), tell(null, s)
      // the site's TLS inside the tunnel: the 30 s still run until it's up (a proxy that lets CONNECT through, then stalls)
      const t = tls.connect({ socket: s, servername: o.servername || (net.isIP(o.hostname) ? undefined : o.hostname), ALPNProtocols: ['http/1.1'] })
      t.once('secureConnect', () => (s.setTimeout(0), s.off('error', fail), tell(null, t))).once('error', e => (t.destroy(), tell(e)))
    }
    s.on('data', read)
  }
}

function dispatcher(url: string) {
  if (used?.url === url) return used.d
  if (!AgentOf) throw new Error("this node can't take a proxy for its fetch")
  void used?.d.close().catch(() => {})
  used = { url, d: new AgentOf({ connect: tunnel(proxyUrl(url)) }) }
  return used.d
}

// the daemon's fetch, through the proxy while one is set (main.ts, as it starts)
export function outFetch() {
  outVia.get = proxyVia // netAddr's getPublic too
  const plain = globalThis.fetch
  const g = globalThis as unknown as Record<symbol, { constructor: typeof AgentOf } | undefined>
  // the Agent class of node's own fetch: its global dispatcher's (made as fetch first runs; .2 on node 26, .1 before)
  const ready = plain('data:,').then(
    () => void (AgentOf = (c => (c?.name === 'Agent' ? c : undefined))((g[Symbol.for('undici.globalDispatcher.2')] ?? g[Symbol.for('undici.globalDispatcher.1')])?.constructor)), // not an Agent (NODE_USE_ENV_PROXY's own): none
    () => {},
  )
  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const stop = stopOf(init?.signal) // a Laki AI read tool's Stop ends it too (core.ts toolStop)
    if (stop) init = { ...init, signal: stop }
    let host = ''
    try {
      host = new URL(input instanceof Request ? input.url : String(input)).hostname
    } catch {}
    if (!host || LOCAL.test(host)) return plain(input, init) // this Mac's own, a data: URL: direct, whatever the setting
    const url = proxyNow()
    if (!url) return plain(input, init)
    await ready
    const d = dispatcher(url)
    try {
      return await plain(input, { ...init, dispatcher: d } as RequestInit)
    } catch (e) {
      const err = e as Error & { cause?: Error }
      if (err.name === 'AbortError' || err.name === 'TimeoutError') throw e
      throw failed(url, host, err.cause ?? err)
    }
  }
}
// the setting's proxy, '' none; one the key store didn't give back fails (envKeys.ts), never direct
function proxyNow() {
  const url = typeof state.settings?.outProxy === 'string' ? state.settings.outProxy.trim() : ''
  if (!url && outProxyUnread()) throw new Error("the outbound proxy's address (it has a password) couldn't be read back (a locked Keychain?): open Laki's window, or set it again in Settings › General")
  return url
}
// a request through it that failed: logged, and said the same way wherever it was made (never its password)
function failed(url: string, host: string, e: Error) {
  log(`outbound proxy ${where(proxyUrl(url))}: ${host}: ${e.message}`)
  return new Error(`through the outbound proxy ${where(proxyUrl(url))}: ${e.message}`, { cause: e })
}
// netAddr's getPublic while a proxy is set: a connection to the site through it (TLS to the site inside), and its
// errors said as outFetch's; undefined: none set
export function proxyVia(): ProxyVia | undefined {
  const url = proxyNow()
  return url ? { connect: tunnel(proxyUrl(url)), fail: (host, e) => failed(url, host, e) } : undefined
}
