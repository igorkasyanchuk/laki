// Squirrel.Mac behind Settings › General › Outbound proxy (update.ts): Squirrel downloads with the system's proxy, never
// Laki's, so with one set the release's feed and zip come through the updater's own fetch (its proxy's session) and
// Squirrel gets them from here: one server per download, on 127.0.0.1 only, under a random path (32 hex characters), the
// feed and its zip and nothing else, closed once the zip is sent, on close(), or after TTL. The feed fetched first: the
// proxy down, it throws and nothing listens (fails closed: never GitHub's address to Squirrel). The zip only from the
// releases repo's downloads (`allow`, normalized first: no `..` out of it); the token compared in constant time. No electron: tests
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import type { ReadableStream as WebStream } from 'node:stream/web'
import { RELEASES } from '../shared/update.ts'

type Fetch = (url: string, o?: RequestInit) => Promise<Response>
type Feed = { currentRelease?: string; releases?: { version?: string; updateTo?: { url?: unknown } }[] }
const TTL = 15 * 60_000

export const ALLOW = `https://github.com/${RELEASES}/releases/download/`

// the feed's zip as fetch would ask for it (URL-normalized), or undefined when it isn't under allow
export function zipOf(url: unknown, allow = ALLOW): string | undefined {
  if (typeof url !== 'string' || !URL.canParse(url)) return
  const href = new URL(url).href
  return href.startsWith(allow) ? href : undefined
}

export async function localFeed(o: { fetch: Fetch; feed: string; ttl?: number; allow?: string }): Promise<{ url: string; close: () => void }> {
  const r = await o.fetch(o.feed, { signal: AbortSignal.timeout(30_000) })
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`)
  const feed = (await r.json()) as Feed
  const named = feed.releases?.find(x => x.version === feed.currentRelease)?.updateTo?.url
  const zip = zipOf(named, o.allow)
  if (!zip) throw new Error("the release's feed names no download")
  const token = randomBytes(16).toString('hex')
  const mine = (t: string) => timingSafeEqual(Buffer.from(t), Buffer.from(token)) // the regex below: always 32 characters
  let sent = false
  const ac = new AbortController() // the zip's fetch: it ends with the server (close()), Squirrel gone mid-download too
  const server = createServer((req, res) => {
    if (req.method !== 'GET') return void res.writeHead(405).end()
    const at = /^\/([0-9a-f]{32})\/(feed\.json|update\.zip)$/.exec(req.url ?? '')
    if (!at || !mine(at[1])) return void res.writeHead(404).end()
    if (at[2] === 'feed.json') {
      const local = { ...feed, releases: feed.releases!.map(x => (x.updateTo?.url === named ? { ...x, updateTo: { ...x.updateTo, url: `${base}/update.zip` } } : x)) }
      return void res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(local))
    }
    if (sent) return void res.writeHead(404).end()
    sent = true // one-shot: a second ask is refused
    res.on('close', close)
    o.fetch(zip, { signal: ac.signal })
      .then(z => {
        if (!z.ok || !z.body) throw new Error(`GitHub answered ${z.status}`)
        const n = z.headers.get('content-length')
        res.writeHead(200, { 'Content-Type': 'application/zip', ...(n && { 'Content-Length': n }) })
        Readable.fromWeb(z.body as WebStream<Uint8Array>).on('error', () => res.destroy()).pipe(res).on('finish', close)
      })
      .catch(() => (res.destroy(), close()))
  })
  const timer = setTimeout(() => (sent ? server.close() : close()), o.ttl ?? TTL) // a zip on its way finishes: no new ones
  timer.unref?.()
  function close() {
    clearTimeout(timer)
    ac.abort()
    server.close()
    server.closeAllConnections?.()
  }
  await new Promise<void>((ok, no) => server.once('error', no).listen(0, '127.0.0.1', () => ok()))
  const port = (server.address() as { port: number }).port
  const base = `http://127.0.0.1:${port}/${token}`
  return { url: `${base}/feed.json`, close }
}
