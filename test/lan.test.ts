// M54: remote access on the local network (daemon/lan.ts): its own HTTPS door, here on a loopback stand-in (LAKI_LAN_IP)
import assert from 'node:assert/strict'
import { randomBytes, X509Certificate } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { get } from 'node:http'
import { request } from 'node:https'
import { connect as dial } from 'node:net'
import { join } from 'node:path'
import { test } from 'node:test'
import { WebSocket } from 'ws'
import { channel, keyOf, PAGE } from '../src/daemon/e2e.ts'
import { lanIp, lanNo } from '../src/daemon/lan.ts'
import { fresh } from './helpers.ts'

test('M54 lanNo: another Host never; before the PIN the page’s files and /pin alone; after it, a page’s call names its origin', () => {
  const at = '192.168.1.20:4870'
  const no = (method: string, url: string, headers: Record<string, string> = {}, opened = false, up = false) => lanNo({ method, url, headers: { host: at, ...headers } }, at, opened, up)
  const origin = `https://${at}`
  assert.equal(no('GET', '/', { host: 'evil.example' }), 'host not allowed')
  assert.equal(no('GET', '/', { host: '127.0.0.1:4870' }, true), 'host not allowed')
  for (const p of ['/', '/index.html', '/assets/App-x1.js', '/manifest.webmanifest']) assert.equal(no('GET', p), undefined, p)
  for (const p of ['/artifact/k/x', '/worktree/k/x', '/plan/x', '/widget/x', '/bot-page/k', '/mcp-app/x', '/mcp/k', '/img?k=1', '/ws', '/assets/../daemon.json']) assert.equal(no('GET', p), 'the PIN first', p)
  assert.equal(no('POST', '/pin', { origin }), undefined)
  assert.equal(no('POST', '/pin'), 'origin not allowed')
  assert.equal(no('POST', '/rpc', { origin }), 'the PIN first')
  assert.equal(no('GET', '/ws', { origin }, false, true), 'the PIN first')
  assert.equal(no('POST', '/rpc', { origin }, true), undefined)
  assert.equal(no('POST', '/rpc', {}, true), 'origin not allowed')
  assert.equal(no('GET', '/ws', { origin: 'https://evil.example' }, true, true), 'origin not allowed')
  assert.equal(no('GET', '/ws', {}, true, true), 'origin not allowed')
  assert.equal(no('GET', '/ws', { origin }, true, true), undefined)
})

test('M54 on: HTTPS with a certificate for that address alone, a PIN always; wrong PINs wait; the right one opens it; Stop and a restart close the port', async t => {
  const rig = await fresh(t, { env: { LAKI_LAN_IP: '127.0.0.1' } })
  await assert.rejects(rig.rpc('remoteStart', { hours: 1, via: 'lan', host: 'x' }), /My domain is through cloudflare/)
  const on = await rig.rpc('remoteStart', { hours: 1, via: 'lan', pin: false, open: true }) // neither can take the PIN off
  assert.match(on.url, /^https:\/\/127\.0\.0\.1:\d+$/)
  assert.match(on.pin, /^\d{6}$/)
  assert.equal(on.open, undefined)
  assert.ok(!JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).remote, 'never on again by itself')
  const port = Number(new URL(on.url).port)
  const cert = readFileSync(on.lan.cert, 'utf8')
  const x = new X509Certificate(cert)
  assert.equal(x.fingerprint256, on.lan.print)
  assert.ok(x.checkIP('127.0.0.1') && !x.checkIP('10.0.0.1'))
  assert.equal(statSync(join(rig.data, 'lan', 'key.pem')).mode & 0o777, 0o600)
  assert.doesNotMatch(cert, /PRIVATE/)
  const ask = (path: string, o: { method?: string; headers?: Record<string, string>; body?: Buffer | string } = {}) => new Promise<{ code: number; body: Buffer }>((ok, no) => {
    const q = request(`${on.url}${path}`, { ca: cert, checkServerIdentity: () => undefined /* a Host of another's asked on purpose */, method: o.method ?? 'GET', headers: o.headers }, r => {
      const b: Buffer[] = []
      r.on('data', c => b.push(c)).on('end', () => ok({ code: r.statusCode!, body: Buffer.concat(b) }))
    }).on('error', no)
    q.end(o.body)
  })
  const wss = (p: number | string, origin?: string) => new Promise<string>(ok => {
    const w = new WebSocket(`wss://127.0.0.1:${p}/ws`, { ca: cert, ...(origin && { origin }) })
    w.on('message', m => (ok(String(m)), w.terminate())).on('error', e => ok(e.message))
  })
  const pin = (body: object, origin = on.url) => ask('/pin', { method: 'POST', headers: { origin }, body: JSON.stringify(body) }).then(r => (r.code === 200 ? JSON.parse(String(r.body)) : r.code))
  const key = /#t=([^&]+)&k=(.+)$/.exec(on.link)!
  // no PIN yet: the page's files alone
  assert.notEqual((await ask('/')).code, 403)
  assert.equal((await ask('/', { headers: { host: 'evil.example' } })).code, 403)
  assert.equal((await ask('/rpc', { method: 'POST', headers: { origin: on.url, authorization: `Bearer ${rig.info().token}` }, body: '{"method":"state"}' })).code, 403, "the daemon's own token opens nothing here")
  assert.match(await wss(port, on.url), /403/)
  // plain http: nothing said back
  await assert.rejects(new Promise((ok, no) => get(`http://127.0.0.1:${port}/`, ok).on('error', no)))
  // PINs: another origin, no key, three wrong ones, then none taken, the right one neither
  assert.equal(await pin({ token: key[1], pin: on.pin }, 'https://evil.example'), 403)
  assert.deepEqual(await pin({ token: 'nope', pin: on.pin }), { need: false })
  assert.equal((await pin({ token: key[1] })).need, true)
  const bad = on.pin === '000000' ? '000001' : '000000'
  const tries = (await rig.rpc('state')).remote.tries
  for (let i = 0; i < tries; i++) assert.match((await pin({ token: key[1], pin: bad })).error, /Wrong PIN/)
  assert.match((await pin({ token: key[1], pin: on.pin })).error, /Too many wrong PINs/)
  assert.match(await wss(port, on.url), /403/)
  // a new start: another PIN and key, the same certificate; the right PIN
  await rig.rpc('remoteStop')
  await assert.rejects(ask('/'), /ECONNREFUSED/)
  const two = await rig.rpc('remoteStart', { hours: 1, via: 'lan' })
  assert.match((await rig.cli('remote')).out, /devices on this network only, over HTTPS/)
  assert.notEqual(two.link.split('#')[1], on.link.split('#')[1])
  assert.equal(two.lan.print, on.lan.print)
  Object.assign(on, two)
  const p2 = new URL(two.url).port
  const [, tok, sec] = /#t=([^&]+)&k=(.+)$/.exec(two.link)!
  const { token } = await pin({ token: tok, pin: two.pin })
  assert.match(token, /^[0-9a-f]{64}$/)
  assert.equal((await pin({ token: tok, pin: two.pin })).token, undefined, 'the link opens once')
  const rpc = async (origin?: string, auth = token) => {
    const salt = randomBytes(16)
    const ch = channel(keyOf(Buffer.from(sec, 'base64url'), salt), PAGE)
    const r = await ask('/rpc', { method: 'POST', headers: { ...(origin && { origin }), authorization: `Bearer ${auth}`, 'x-laki-e2e': salt.toString('base64') }, body: Buffer.from(ch.seal(JSON.stringify({ method: 'ping', at: Date.now() }))) })
    return r.code === 200 ? JSON.parse(String(ch.open(r.body))) : r.code
  }
  assert.ok((await rpc(two.url)).result ?? (await rpc(two.url)).ok, 'the page’s call')
  assert.equal(await rpc(undefined), 403)
  assert.equal(await rpc('https://evil.example'), 403)
  assert.notEqual(await rpc(two.url, 'x'.repeat(64)), 200)
  assert.match(await wss(p2, two.url), /"e2e":1/)
  assert.match(await wss(p2), /403/)
  assert.match(await wss(p2, 'https://evil.example'), /403/)
  // Stop ends an open socket too; a restart doesn't bring it back
  const live = new WebSocket(`wss://127.0.0.1:${p2}/ws`, { ca: cert, origin: two.url })
  await new Promise(ok => live.once('message', ok))
  const gone = new Promise(ok => live.once('close', ok))
  await rig.rpc('remoteStop')
  await gone
  await assert.rejects(ask('/'), /ECONNREFUSED/)
  const three = await rig.rpc('remoteStart', { hours: 0, via: 'lan' })
  await rig.stop()
  await rig.start()
  assert.equal((await rig.rpc('state')).remote, undefined)
  await assert.rejects(new Promise((ok, no) => dial(Number(new URL(three.url).port), '127.0.0.1').once('connect', ok).once('error', no)), /ECONNREFUSED/)
})

test("M54: no network, no door; a rig never opens this Mac's own; a VPN's and a container's address aren't it", async t => {
  const rig = await fresh(t)
  await assert.rejects(rig.rpc('remoteStart', { hours: 1, via: 'lan' }), /isn't on a local network now/)
  assert.equal((await rig.rpc('state')).remote, undefined)
  assert.ok(!existsSync(join(rig.data, 'lan')))
  const a = (address: string, internal = false) => [{ address, internal, family: 'IPv4' as const, netmask: '', mac: '', cidr: null }]
  const at = (x: Parameters<typeof lanIp>[0]) => lanIp(x)
  assert.equal(at({ lo0: a('127.0.0.1', true), utun4: a('10.8.0.2'), bridge100: a('192.168.64.1'), en0: a('192.168.1.20') }), '192.168.1.20')
  assert.equal(at({ cni0: a('10.42.0.1'), podman0: a('10.88.0.1'), eth0: a('192.168.1.20') }), '192.168.1.20')
  assert.equal(at({ en0: a('203.0.113.9'), ipsec0: a('10.8.0.2'), ppp0: a('10.9.0.2') }), undefined, 'a VPN’s, on a network with none of its own')
  assert.equal(at({ en0: a('8.8.4.4') }), undefined, 'a public address is no local network')
})
