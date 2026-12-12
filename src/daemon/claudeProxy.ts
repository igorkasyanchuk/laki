// S19: a bot's sandboxed claude signs in with your year-long token (claudeSignIn.ts boxSignIn), and at Full its commands
// (the Bash tool) run unscrubbed: each one could read CLAUDE_CODE_OAUTH_TOKEN from its env. So claude never gets it:
// its env has a sentinel of this turn's (random, worthless once the turn ends) as CLAUDE_CODE_OAUTH_TOKEN and this
// proxy as ANTHROPIC_BASE_URL. The proxy listens on 127.0.0.1 only (a port of Laki's own: netAddr.ts ownPorts, so the
// wrapper's network proxy never reaches it for a tab), takes a request only with a live sentinel (timingSafeEqual) and
// no Origin (no web page), and sends it on to https://api.anthropic.com alone (through the Outbound proxy when it's
// set: netAddr.ts getPublic), the sentinel swapped for the token. The token is never logged, nor said in an answer.
// ponytail: a command at Full can still use the sentinel while the turn runs (to api.anthropic.com only); after it, nothing
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createServer, type IncomingHttpHeaders, type IncomingMessage, request as httpRequest, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { inRig } from './dir.ts'
import { getPublic } from './netAddr.ts'

const UPSTREAM = 'https://api.anthropic.com'
const BODY_MAX = 64 << 20
const live = new Map<string, string>() // sentinel → token, while its turn runs
let server: Server | undefined
let up: Promise<number> | undefined
export const claudeProxyPort = () => (server?.address() as AddressInfo | null)?.port

// hop-by-hop and what the proxy sets itself; the caller's own sign-in never goes on
const DROP = new Set(['host', 'connection', 'keep-alive', 'proxy-authorization', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'content-length', 'authorization', 'x-api-key', 'origin'])
const fwd = (h: IncomingHttpHeaders) => Object.fromEntries(Object.entries(h).filter(([k, v]) => !DROP.has(k) && v !== undefined).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : String(v)]))
const tokenFor = (said: string) => {
  const a = Buffer.from(said)
  let hit: string | undefined
  for (const [s, t] of live) if (Buffer.byteLength(s) === a.length && timingSafeEqual(Buffer.from(s), a)) hit = t
  return hit
}
const fail = (res: ServerResponse, code: number, message: string) => {
  if (res.headersSent) return void res.destroy()
  res.writeHead(code, { 'content-type': 'application/json' })
  res.end(JSON.stringify({ type: 'error', error: { type: code === 401 ? 'authentication_error' : 'api_error', message } }))
}
// the rig's upstream (LAKI_TEST_ANTHROPIC_URL: plain http on this Mac), only in its daemon
const send = (path: string, signal: AbortSignal, headers: Record<string, string>, method: string, body: Buffer): Promise<IncomingMessage> => {
  const fake = inRig() ? process.env.LAKI_TEST_ANTHROPIC_URL : undefined
  if (!fake) return getPublic(UPSTREAM + path, signal, headers, { method, body })
  return new Promise((ok, no) => httpRequest(new URL(fake.replace(/\/$/, '') + path), { method, signal, headers: { ...headers, 'content-length': String(body.length) } }, ok).on('error', no).end(body))
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  if (req.headers.origin !== undefined) return fail(res, 403, 'no web page')
  const bearer = /^Bearer (\S+)$/i.exec(String(req.headers.authorization ?? ''))?.[1] ?? String(req.headers['x-api-key'] ?? '')
  const token = bearer ? tokenFor(bearer) : undefined
  if (!token) return fail(res, 401, "Laki's sign-in proxy: no turn of a bot's has this token")
  if (!req.url?.startsWith('/')) return fail(res, 400, 'a path')
  const chunks: Buffer[] = []
  let size = 0
  for await (const c of req as AsyncIterable<Buffer>) {
    if ((size += c.length) > BODY_MAX) return fail(res, 413, 'too big')
    chunks.push(c)
  }
  const ac = new AbortController()
  res.on('close', () => ac.abort())
  try {
    const r = await send(req.url, ac.signal, { ...fwd(req.headers), authorization: `Bearer ${token}` }, req.method ?? 'GET', Buffer.concat(chunks))
    res.writeHead(r.statusCode ?? 502, Object.fromEntries(Object.entries(r.headers).filter(([k]) => !['connection', 'keep-alive', 'transfer-encoding'].includes(k))) as Record<string, string | string[]>)
    r.pipe(res)
    r.on('error', () => res.destroy())
  } catch (e) {
    if (!ac.signal.aborted) fail(res, 502, `Laki's sign-in proxy couldn't reach api.anthropic.com: ${String((e as Error).message).split(token).join('…')}`)
  }
}
const start = () =>
  (up ??= new Promise<number>((ok, no) => {
    const s = createServer((q, r) => void handle(q, r).catch(() => r.destroy()))
    s.on('error', e => ((up = undefined), no(e)))
    s.listen(0, '127.0.0.1', () => ((server = s), s.unref(), ok((s.address() as AddressInfo).port)))
  }))

// a turn's env for its claude: the sentinel and this proxy; done forgets the sentinel (the child ended)
export async function claudeProxyFor(token: string): Promise<{ env: Record<string, string>; done: () => void }> {
  const port = await start()
  const sentinel = `sk-ant-oat01-laki-${randomBytes(24).toString('hex')}`
  live.set(sentinel, token)
  return { env: { CLAUDE_CODE_OAUTH_TOKEN: sentinel, ANTHROPIC_BASE_URL: `http://127.0.0.1:${port}` }, done: () => void live.delete(sentinel) }
}
