// F5: each workspace's own address (wsProxy.ts): <ws>.<project>.localhost on the daemon's proxy, to its $PORT; HTTP
// and WebSocket upgrades through, any other Host a 404, $LAKI_URL in its tabs, off in Settings
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, request, type Server } from 'node:http'
import { connect } from 'node:net'
import { fresh, until } from './helpers.ts'

const get = (port: number, host: string, path = '/') =>
  new Promise<{ status: number; body: string }>((ok, no) => {
    const r = request({ host: '127.0.0.1', port, path, headers: { host }, agent: false }, res => {
      let body = ''
      res.on('data', d => (body += d))
      res.on('end', () => ok({ status: res.statusCode ?? 0, body }))
    })
    r.on('error', no)
    r.end()
  })
// a server of the test's on a workspace's $PORT: null when something else has it (a real dev server on this Mac)
const serve = (port: number) =>
  new Promise<Server | null>(ok => {
    const s = createServer((req, res) => res.end(`hi from ${port} as ${req.headers.host} via ${req.headers['x-forwarded-host']}`))
    s.on('upgrade', (_req, sock) => {
      sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: echo\r\nConnection: Upgrade\r\n\r\n')
      sock.pipe(sock) // an echo: what comes goes back
    })
    s.once('error', () => ok(null))
    s.listen(port, '127.0.0.1', () => ok(s))
  })

test('workspace addresses: distinct hosts, HTTP and WebSocket to its $PORT, 404 otherwise, $LAKI_URL, off in Settings', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'alpha' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'beta' })
  const urls = (await until(async () => {
    const v = await rig.rpc('state')
    const u = [a, b].map(w => v.workspaces.find((x: { id: string }) => x.id === w.id)?.url)
    return u.every(Boolean) ? (u as string[]) : null
  }, 'their addresses'))!
  for (const u of urls) assert.match(u, /^http:\/\/[a-z0-9-]+\.repo\.localhost:\d+$/)
  assert.notEqual(urls[0], urls[1], 'two workspaces, two hosts')
  const port = Number(new URL(urls[0]).port)
  assert.equal(new URL(urls[1]).port, String(port), 'one proxy')
  // any other Host: nothing (nor Laki's own API behind it)
  for (const h of [`nope.repo.localhost:${port}`, `localhost:${port}`, 'example.com', `${new URL(urls[0]).hostname}.evil.example`]) assert.equal((await get(port, h)).status, 404, h)
  assert.equal((await get(port, `nope.repo.localhost:${port}`, '/rpc')).status, 404)
  // its server: through, by its host; the first workspace whose $PORT is free on this Mac
  const ws = [a, b].map((w, i) => ({ ...w, url: urls[i] }))
  let srv: Server | null = null
  let w = ws[0]
  for (const x of ws)
    if ((srv = await serve(x.port))) {
      w = x
      break
    }
  if (!srv) return t.skip(`ports ${ws.map(x => x.port).join(', ')} are taken on this Mac`)
  t.after(() => srv!.close())
  const host = new URL(w.url).host
  const r = await get(port, host, '/x')
  assert.equal(r.status, 200)
  assert.equal(r.body, `hi from ${w.port} as ${host} via ${host}`, 'its own Host kept, the forwarded one said')
  // the other workspace's port has nothing on it: a 502 that says so
  const other = ws.find(x => x !== w)!
  if (other.port !== w.port) assert.match((await get(port, new URL(other.url).host)).body, /Nothing listens on its port/)
  // a WebSocket's upgrade: its headers through, then both ways
  const said = await new Promise<string>((ok, no) => {
    const s = connect(port, '127.0.0.1', () => s.write(`GET /ws HTTP/1.1\r\nHost: ${host}\r\nUpgrade: echo\r\nConnection: Upgrade\r\n\r\n`))
    let got = ''
    s.on('data', d => {
      got += d
      if (got.includes('\r\n\r\n') && !got.includes('ping')) s.write('ping')
      if (got.endsWith('ping')) s.end(), ok(got)
    })
    s.on('error', no)
  })
  assert.match(said, /^HTTP\/1\.1 101 /)
  assert.ok(said.endsWith('\r\n\r\nping'))
  // its tabs get it as $LAKI_URL
  const tab = await rig.rpc('tabNew', { ws: w.id, preset: 'shell', cmd: 'printenv LAKI_URL; sleep 30' })
  await until(async () => (await rig.screen(tab.id)).includes(w.url), '$LAKI_URL in its tab')
  // off: no address, the port closed
  await rig.rpc('settingsSet', { wsUrls: false })
  await until(async () => !(await rig.rpc('state')).workspaces.some((x: { url?: string }) => x.url), 'no addresses')
  await until(() => get(port, host).then(() => false, () => true), 'the port closed')
})
