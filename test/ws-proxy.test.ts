// F5: each workspace's own address (wsProxy.ts): <ws>.<project>.localhost on the daemon's proxy, to its $PORT; HTTP
// and WebSocket upgrades through, any other Host a 404, $LAKI_URL in its tabs, off in Settings
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer, request, type Server } from 'node:http'
import { connect } from 'node:net'
import type { Duplex } from 'node:stream'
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

// R21: a dev server that listens on ::1 alone (Node's localhost), and one whose browser goes: an event stream's end
test("a server on ::1 alone: HTTP and WebSocket through, its own forwarded headers replaced; a browser gone ends its stream", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'six' })
  const url = (await until(async () => (await rig.rpc('state')).workspaces.find((x: { id: string }) => x.id === a.id)?.url, 'its address')) as string
  const host = new URL(url).host
  const port = Number(new URL(url).port)
  const open = new Set<Duplex>()
  let streams = 0
  let up = ''
  const srv = createServer((req, res) => {
    if (req.url !== '/events') return void (async () => { let body = ''; for await (const d of req) body += d; res.end(`${req.method} ${body}`) })()
    streams++
    res.writeHead(200, { 'content-type': 'text/event-stream' }).write('data: hi\n\n')
    res.on('close', () => streams--)
  })
  srv.on('connection', s => (open.add(s), s.on('close', () => open.delete(s))))
  srv.on('upgrade', (req, sock, head) => {
    up = req.rawHeaders.join('\n')
    sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: echo\r\nConnection: Upgrade\r\n\r\n${head}`) // what came with the request, echoed too
    sock.pipe(sock)
  })
  const on = (at: string) => new Promise<boolean>(ok => srv.once('error', () => ok(false)).listen(a.port, at, () => ok(true)))
  if (!(await on('::1'))) return t.skip('no ::1 here, or its port is taken')
  t.after(() => (open.forEach(s => s.destroy()), srv.close()))
  assert.deepEqual(await get(port, host), { status: 200, body: 'GET ' })
  // the first request's body isn't lost to the address that refused: a fresh proxy's first, on a port it hasn't met
  const post = await new Promise<string>((ok, no) => {
    const r = request({ host: '127.0.0.1', port, method: 'POST', headers: { host }, agent: false }, res => {
      let body = ''
      res.on('data', d => (body += d)).on('end', () => ok(body))
    })
    r.on('error', no).end('the body')
  })
  assert.equal(post, 'POST the body')
  const said = await new Promise<string>((ok, no) => {
    const s = connect(port, '127.0.0.1', () => s.write(`GET /ws HTTP/1.1\r\nHost: ${host}\r\nUpgrade: echo\r\nConnection: Upgrade\r\nX-Forwarded-For: 203.0.113.9\r\nx-forwarded-host: evil.example\r\nX-Custom: kept\r\n\r\nping`))
    let got = ''
    s.on('data', d => (got += d, got.endsWith('ping') && (s.end(), ok(got)))).on('error', no)
  })
  assert.match(said, /^HTTP\/1\.1 101 /)
  assert.ok(!/203\.0\.113\.9|evil\.example/.test(up) && up.includes('X-Custom\nkept') && up.includes(`x-forwarded-host\n${host}`), up)
  // an event stream whose browser goes: its server sees it within a second
  await new Promise<void>((ok, no) => {
    const r = request({ host: '127.0.0.1', port, path: '/events', headers: { host }, agent: false }, res => res.once('data', () => (r.destroy(), ok())))
    r.on('error', no).end()
  })
  await until(() => streams === 0, "the stream's end at its server", 1000)
  // it listens on 127.0.0.1 now (restarted): the other address again
  open.forEach(s => s.destroy())
  await new Promise(ok => srv.close(ok))
  if (await on('127.0.0.1')) assert.equal((await get(port, host)).status, 200)
})
