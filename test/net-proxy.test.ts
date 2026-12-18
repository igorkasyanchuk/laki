// The wrapper sandbox's network proxy (daemon/netProxy.ts) alone: a tab's CONNECT and plain http only to its list's
// hosts, by its own user:pass; another host refused (403, its card), a wrong password asked again (407); its port and
// passwords kept across a restart. No daemon: test:fast (presets.test.ts: a wrapped tab gets it as HTTPS_PROXY)
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { createServer as httpServer } from 'node:http'
import { connect, createServer, type AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { ownPorts, publicAddr, setOwnPorts } from '../src/daemon/netAddr.ts'
import { hostOn, proxyDown, proxyDrop, proxyFor, proxyUp } from '../src/daemon/netProxy.ts'
import { netEntryOk, netList, netPorts } from '../src/shared/types.ts'

// a raw request through the proxy: its status line and what came after. then: once tunneled, sent through it; done
// at its echo (then!), else as the proxy ends the connection
function ask(proxy: string, lines: string, then?: string) {
  return new Promise<{ status: string; rest: string }>((ok, fail) => {
    const s = connect(Number(new URL(proxy).port), '127.0.0.1', () => s.write(lines))
    let got = ''
    const done = () => (s.destroy(), ok({ status: got.split('\r\n')[0], rest: got.split('\r\n\r\n').slice(1).join('\r\n\r\n') }))
    s.on('data', d => {
      const was = got
      got += d
      if (then && got.startsWith('HTTP/1.1 200') && !was.includes('\r\n\r\n') && got.includes('\r\n\r\n')) s.write(then)
      if (then && got.includes(`${then}!`)) done()
    })
    s.on('end', done)
    s.on('error', fail)
  })
}
const auth = (proxy: string, user?: string, pw?: string) => {
  const u = new URL(proxy)
  return Buffer.from(`${user ?? u.username}:${pw ?? u.password}`).toString('base64')
}

test("hostOn: the name itself or a *. one's subdomain, any case", () => {
  const list = ['github.com', '*.npmjs.org', 'localhost']
  for (const h of ['github.com', 'GitHub.com.', 'registry.npmjs.org', 'a.b.npmjs.org', 'localhost']) assert.ok(hostOn(h, list), h)
  for (const h of ['api.github.com', 'npmjs.org', 'evilgithub.com', 'github.com.evil.example', '', '127.0.0.1']) assert.ok(!hostOn(h, list), h)
})
test('F41: hostOn with a port: localhost:3000 is that port only; a bare localhost, every port', () => {
  assert.deepEqual([hostOn('localhost', ['localhost:3000'], 3000), hostOn('localhost', ['localhost:3000'], 5432)], [true, false])
  assert.deepEqual([hostOn('localhost', ['localhost'], 3000), hostOn('localhost', ['localhost'], 5432)], [true, true])
  assert.equal(hostOn('example.com', ['localhost:3000'], 3000), false)
  // netList: a project's localhost:<port> drops the default localhost; netPorts: the ports the wrapper lets through
  const list = netList(() => false, 'claude', ['localhost:3000'])
  assert.ok(!list.includes('localhost') && list.includes('localhost:3000'))
  assert.deepEqual([netPorts(list), netPorts(netList(() => false, 'claude', []))], [[3000], []])
  assert.deepEqual(['localhost:3000', 'example.com', '*.example.com:443', 'localhost:0', 'localhost:70000', 'a b:1'].map(netEntryOk), [true, true, true, false, false, false])
})

test("the proxy: a tab's listed hosts only, by its own password; a refused host is told; a restart keeps the port and passwords", async t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-proxy-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const file = join(home, 'net-proxy.json')
  // the upstream: an echo on this Mac (listed as localhost), and a plain http one
  const echo = createServer(s => s.on('data', d => s.write(`${d}!`)))
  const web = httpServer((q, r) => r.end(`got ${q.url} ${q.headers['proxy-authorization'] ?? 'no auth'}`))
  await Promise.all([new Promise<void>(r => echo.listen(0, '127.0.0.1', r)), new Promise<void>(r => web.listen(0, '127.0.0.1', r))])
  t.after(() => (echo.close(), web.close()))
  const port = (echo.address() as AddressInfo).port
  const webPort = (web.address() as AddressInfo).port
  const refused: string[] = []
  const lists: Record<string, string[]> = { tab1: ['localhost', 'github.com'], tab2: ['localhost'], tab3: [] }
  const hooks = { list: (tab: string) => lists[tab], refused: (tab: string, host: string) => void refused.push(`${tab} ${host}`) }
  await proxyUp(file, hooks)
  t.after(proxyDown)
  const one = proxyFor('tab1')
  const two = proxyFor('tab2')
  assert.match(one, /^http:\/\/tab1:[0-9a-f]{36}@127\.0\.0\.1:\d+$/)
  assert.equal(statSync(file).mode & 0o777, 0o600)
  const CONNECT = (target: string, a?: string) => `CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n${a ? `Proxy-Authorization: Basic ${a}\r\n` : ''}\r\n`
  // listed: tunneled to it
  let r = await ask(one, CONNECT(`localhost:${port}`, auth(one)), 'hi')
  assert.equal(r.status, 'HTTP/1.1 200 Connection Established')
  assert.equal(r.rest, 'hi!')
  // F41: listed as localhost:<the echo's port>: that port, never the web server's
  lists.tab3 = [`localhost:${port}`]
  const three = proxyFor('tab3')
  assert.equal((await ask(three, CONNECT(`localhost:${port}`, auth(three)), 'hey')).rest, 'hey!')
  assert.match((await ask(three, CONNECT(`localhost:${webPort}`, auth(three)))).status, /^HTTP\/1\.1 403/)
  // a port net.connect won't take: 400, never thrown in the listener (the daemon's uncaughtException); the proxy answers on
  let thrown: unknown
  const caught = (e: unknown) => void (thrown = e)
  process.once('uncaughtException', caught)
  t.after(() => process.off('uncaughtException', caught))
  for (const bad of ['99999', '0', '65536']) assert.match((await ask(one, CONNECT(`localhost:${bad}`, auth(one)))).status, /^HTTP\/1\.1 400/, bad)
  assert.match((await ask(one, `GET http://localhost:99999/x HTTP/1.1\r\nHost: localhost\r\nProxy-Authorization: Basic ${auth(one)}\r\nConnection: close\r\n\r\n`)).status, /^HTTP\/1\.1 400/, "plain http's URL refuses the port itself")
  assert.equal((await ask(one, CONNECT(`localhost:${port}`, auth(one)), 'still')).rest, 'still!')
  assert.equal(thrown, undefined)
  // not listed: 403, and its card
  r = await ask(one, CONNECT('evil.example:443', auth(one)))
  assert.match(r.status, /^HTTP\/1\.1 403/)
  assert.deepEqual(refused, ['tab3 localhost', 'tab1 evil.example'])
  // no password, a wrong one, another tab's: 407
  for (const a of [undefined, auth(one, 'tab1', 'f'.repeat(36)), auth(one, 'tab2'), auth(two, 'tab1'), Buffer.from('nonsense').toString('base64')]) assert.match((await ask(one, CONNECT(`localhost:${port}`, a))).status, /^HTTP\/1\.1 407/, String(a))
  // plain http: listed fetched (its Proxy-Authorization not passed on), else 403
  r = await ask(one, `GET http://localhost:${webPort}/x HTTP/1.1\r\nHost: localhost:${webPort}\r\nProxy-Authorization: Basic ${auth(one)}\r\nConnection: close\r\n\r\n`)
  assert.match(r.status, /^HTTP\/1\.1 200/)
  assert.match(r.rest, /got \/x no auth/)
  assert.match((await ask(one, `GET http://evil.example/ HTTP/1.1\r\nHost: evil.example\r\nProxy-Authorization: Basic ${auth(one)}\r\nConnection: close\r\n\r\n`)).status, /^HTTP\/1\.1 403/)
  // a tab no longer on a list (closed, or its profile changed): refused though its password was right
  delete lists.tab2
  assert.match((await ask(two, CONNECT(`localhost:${port}`, auth(two)))).status, /^HTTP\/1\.1 407/)
  // a restart: the same port, tab1's password still good; a dropped tab's gone
  await proxyDown()
  await proxyUp(file, hooks)
  assert.equal((await ask(one, CONNECT(`localhost:${port}`, auth(one)), 'again')).rest, 'again!')
  proxyDrop('tab1')
  assert.match((await ask(one, CONNECT(`localhost:${port}`, auth(one)))).status, /^HTTP\/1\.1 407/)
})

// a listed name looked up once: one that resolves to this Mac, a cloud's metadata address or a LAN's refused (403) and
// never connected to; one on the internet reached at the address checked (no second lookup: the name has no real DNS);
// localhost by name, but never the daemon's port or the proxy's own
test("the proxy: a listed name that resolves to this Mac or a LAN is refused, never connected to; the address checked is the one used", async t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-proxy-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  let conns = 0
  const echo = createServer(s => (conns++, s.on('data', d => s.write(`${d}!`))))
  let gets = 0
  const web = httpServer((_q, r) => (gets++, r.end('fetched')))
  await Promise.all([new Promise<void>(r => echo.listen(0, '127.0.0.1', r)), new Promise<void>(r => web.listen(0, '127.0.0.1', r))])
  t.after(() => (echo.close(), web.close()))
  const port = (echo.address() as AddressInfo).port
  const webPort = (web.address() as AddressInfo).port
  const dns: Record<string, string> = { 'rebind.example': '127.0.0.1', 'meta.example': '169.254.169.254', 'lan.example': '10.0.0.1', 'v6.example': '::1' }
  const looked: string[] = []
  const lookup = async (h: string) => (looked.push(h), h === 'ok.example' ? { address: '127.0.0.1', family: 4 } : publicAddr(h, async n => (dns[n] ? [{ address: dns[n], family: dns[n].includes(':') ? 6 : 4 }] : [])))
  const daemon = 4321
  await proxyUp(join(home, 'net-proxy.json'), { list: () => [...Object.keys(dns), 'ok.example', 'localhost'], refused: () => {}, lookup, ports: () => [daemon] })
  t.after(proxyDown)
  const one = proxyFor('tab1')
  const CONNECT = (target: string) => `CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\nProxy-Authorization: Basic ${auth(one)}\r\n\r\n`
  for (const h of Object.keys(dns)) {
    const r = await ask(one, CONNECT(`${h}:${port}`))
    assert.match(r.status, /^HTTP\/1\.1 403/, h)
    assert.match((await ask(one, `GET http://${h}:${webPort}/ HTTP/1.1\r\nHost: ${h}\r\nProxy-Authorization: Basic ${auth(one)}\r\nConnection: close\r\n\r\n`)).status, /^HTTP\/1\.1 403/, `${h}, plain http`)
  }
  assert.deepEqual([conns, gets], [0, 0], 'no upstream opened')
  assert.match((await ask(one, CONNECT(`nowhere.example:${port}`))).status, /^HTTP\/1\.1 403/, 'no address: refused')
  // on the internet (as this lookup says): connected at the address it gave, once looked up
  looked.length = 0
  assert.equal((await ask(one, CONNECT(`ok.example:${port}`), 'hi')).rest, 'hi!')
  assert.match((await ask(one, `GET http://ok.example:${webPort}/ HTTP/1.1\r\nHost: ok.example\r\nProxy-Authorization: Basic ${auth(one)}\r\nConnection: close\r\n\r\n`)).rest, /fetched/)
  assert.deepEqual(looked, ['ok.example', 'ok.example'], 'once a request')
  // localhost by name: this Mac's, not the daemon's port nor the proxy's own
  assert.equal((await ask(one, CONNECT(`localhost:${port}`), 'lo')).rest, 'lo!')
  for (const p of [daemon, Number(new URL(one).port)]) assert.match((await ask(one, CONNECT(`localhost:${p}`))).status, /^HTTP\/1\.1 403/, String(p))
  assert.ok(!looked.includes('localhost'), 'localhost never looked up')
})

// S9: a password read off a sibling's env (ps eww) is no good from another process: verifyPeer (wrapBox.ts: lsof, the
// tab's own process) refuses it (407), once per connection; a keep-alive connection that names another tab later too
test("the proxy: a tab's password from another process is refused (verifyPeer), checked once a connection", async t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-proxy-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const echo = createServer(s => s.on('data', d => s.write(`${d}!`)))
  const web = httpServer((q, r) => r.end(`got ${q.url}`))
  await Promise.all([new Promise<void>(r => echo.listen(0, '127.0.0.1', r)), new Promise<void>(r => web.listen(0, '127.0.0.1', r))])
  t.after(() => (echo.close(), web.closeAllConnections(), web.close()))
  const port = (echo.address() as AddressInfo).port
  const webPort = (web.address() as AddressInfo).port
  let me = 'tab1' // the process that's calling, as lsof would tell
  const asked: number[] = []
  await proxyUp(join(home, 'net-proxy.json'), { list: () => ['localhost'], refused: () => {}, verifyPeer: async (port, tab) => (asked.push(port), tab === me) })
  t.after(proxyDown)
  const one = proxyFor('tab1')
  const two = proxyFor('tab2')
  const CONNECT = (p: string) => `CONNECT localhost:${port} HTTP/1.1\r\nHost: localhost\r\nProxy-Authorization: Basic ${auth(p)}\r\n\r\n`
  assert.equal((await ask(one, CONNECT(one), 'hi')).rest, 'hi!', 'its own')
  assert.ok(asked.length === 1 && asked[0] > 0, "the connection's port asked about")
  const r = await ask(one, CONNECT(two))
  assert.match(r.status, /^HTTP\/1\.1 407/, "tab2's password from tab1's process")
  assert.equal((await ask(one, `GET http://localhost:${webPort}/x HTTP/1.1\r\nHost: localhost\r\nProxy-Authorization: Basic ${auth(two)}\r\nConnection: close\r\n\r\n`)).status.slice(0, 12), 'HTTP/1.1 407', 'plain http too')
  // one keep-alive connection: tab1's request passes, then tab2's on it is refused without asking again
  const lines = await new Promise<string>((ok, fail) => {
    const s = connect(Number(new URL(one).port), '127.0.0.1', () => s.write(`GET http://localhost:${webPort}/a HTTP/1.1\r\nHost: localhost\r\nProxy-Authorization: Basic ${auth(one)}\r\n\r\n`))
    let got = ''
    s.on('data', d => {
      got += d
      if (got.includes('got /a') && !got.includes('407')) (me = 'tab2'), s.write(`GET http://localhost:${webPort}/b HTTP/1.1\r\nHost: localhost\r\nProxy-Authorization: Basic ${auth(two)}\r\n\r\n`)
      if (got.includes('407')) (s.destroy(), ok(got))
    })
    s.on('error', fail)
    s.on('end', () => ok(got))
  })
  assert.match(lines, /got \/a[^]*HTTP\/1\.1 407/)
  assert.ok(!lines.includes('got /b'))
  // a check that throws (lsof found no process): refused
  me = ''
  await proxyDown()
  await proxyUp(join(home, 'net-proxy.json'), { list: () => ['localhost'], refused: () => {}, verifyPeer: async () => { throw new Error("couldn't tell") } })
  assert.match((await ask(one, CONNECT(one))).status, /^HTTP\/1\.1 407/)
})

// S18: the wrapper's proxy refuses every one of Laki's own ports (netAddr.ts ownPorts: wrapBox.ts netProxyUp's), not the
// daemon's alone: inbound webhooks', the remote page's WebSocket proxy's, a share's
test("the proxy: none of Laki's own ports (ownPorts: hooks', the WebSocket proxy's), though localhost is listed", async t => {
  const home = mkdtempSync(join(tmpdir(), 'laki-proxy-'))
  t.after(() => rmSync(home, { recursive: true, force: true }))
  const servers = await Promise.all([0, 1, 2].map(() => new Promise<ReturnType<typeof createServer>>(r => { const s = createServer(c => c.on('data', d => c.write(`${d}!`))); s.listen(0, '127.0.0.1', () => r(s)) })))
  t.after(() => servers.forEach(s => s.close()))
  const [hook, ws, other] = servers.map(s => (s.address() as AddressInfo).port)
  setOwnPorts(() => [4321, undefined, hook, undefined, ws])
  t.after(() => setOwnPorts(() => []))
  await proxyUp(join(home, 'net-proxy.json'), { list: () => ['localhost'], refused: () => {}, ports: ownPorts })
  t.after(proxyDown)
  const one = proxyFor('tab1')
  const CONNECT = (p: number) => `CONNECT localhost:${p} HTTP/1.1\r\nHost: localhost\r\nProxy-Authorization: Basic ${auth(one)}\r\n\r\n`
  for (const p of [hook, ws]) assert.match((await ask(one, CONNECT(p))).status, /^HTTP\/1\.1 403/, String(p))
  assert.equal((await ask(one, CONNECT(other), 'hi')).rest, 'hi!', 'another port on this Mac: through')
})
