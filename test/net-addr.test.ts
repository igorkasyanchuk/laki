// L7: the picture proxy's address check (daemon/netAddr.ts): this Mac's, a private network's, none, by what a name
// resolves to. No daemon: test:fast (api.test.ts has the proxy's refusal of a name that resolves to 127.0.0.1)
import assert from 'node:assert/strict'
import net from 'node:net'
import { test } from 'node:test'
import { PassThrough } from 'node:stream'
import type { IncomingMessage } from 'node:http'
import { addrPrivate, type Get, getFollow, getPublic, localUrl, publicAddr } from '../src/daemon/netAddr.ts'
import { quotaGet } from '../src/daemon/usage.ts'
import { state } from '../src/daemon/core.ts'
import { proxyVia } from '../src/daemon/outProxy.ts'
import { outVia } from '../src/daemon/netAddr.ts'

test("addrPrivate: loopback, private, link-local, CGNAT, unique local, unspecified, IPv4 in IPv6; the internet's goes", () => {
  for (const a of ['127.0.0.1', '127.9.9.9', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '100.127.255.255', '0.0.0.0', '::', '::1', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'febf::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '::ffff:7f00:1', 'not an address', ''])
    assert.equal(addrPrivate(a), true, a)
  for (const a of ['8.8.8.8', '1.1.1.1', '172.32.0.1', '100.128.0.1', '192.169.0.1', '2606:4700::1111', '::ffff:8.8.8.8', 'fec0::1'])
    assert.equal(addrPrivate(a), false, a)
})

test('addrPrivate: NAT64 and 6to4 by the IPv4 they carry; Teredo, documentation, multicast and local-use NAT64 refused', () => {
  for (const a of ['64:ff9b::7f00:1', '64:ff9b::127.0.0.1', '64:ff9b::a00:1', '2002:c0a8:101::', '2002:7f00:1:1::1', '2001::1', '2001:0:4136:e378::1', '2001:db8::1', 'ff02::1', 'ff0e::1', '64:ff9b:1::808:808', '224.0.0.1', '239.255.255.250', '192.0.2.1', '198.51.100.7', '203.0.113.9', '::7f00:1', '::127.0.0.1', '::808:808', '::ffff:0:7f00:1', '::ffff:0:8.8.8.8'])
    assert.equal(addrPrivate(a), true, a)
  for (const a of ['64:ff9b::808:808', '64:ff9b::8.8.8.8', '2002:808:808::', '2002:808:808:1::1', '2001:4860::8888', '64:ff9b:0:1::7f00:1', '223.255.255.255'])
    assert.equal(addrPrivate(a), false, a)
})

test('publicAddr: every address of a name on the internet, or it throws; an IP literal as it is', async () => {
  const dns = (m: Record<string, string[]>) => async (h: string) => (m[h] ?? []).map(address => ({ address, family: address.includes(':') ? 6 : 4 }))
  const look = dns({ 'pics.example': ['93.184.216.34'], 'both.example': ['93.184.216.34', '127.0.0.1'], 'rebind.example': ['::1'], 'v6.example': ['2606:4700::1111'] })
  assert.deepEqual(await publicAddr('pics.example', look), { address: '93.184.216.34', family: 4 })
  assert.deepEqual(await publicAddr('v6.example', look), { address: '2606:4700::1111', family: 6 })
  assert.deepEqual(await publicAddr('[2606:4700::1111]', look), { address: '2606:4700::1111', family: 6 })
  for (const h of ['both.example', 'rebind.example', 'none.example', '127.0.0.1', '[::1]']) await assert.rejects(publicAddr(h, look), /isn't on the internet/, h)
})

const answer = (statusCode: number, headers: Record<string, string> = {}) => Object.assign(new PassThrough(), { statusCode, headers }) as unknown as IncomingMessage
test("getFollow: a public host's redirect to this Mac, a private network or plain http is refused; past 5, refused", async () => {
  // the first hop the stand-in's 302, the next the real getPublic's address check
  const hop = (location: string) => {
    let n = 0
    return async (u: string, sig: AbortSignal, h: Record<string, string>) => (n++ ? getPublic(u, sig, h) : answer(302, { location }))
  }
  const signal = AbortSignal.timeout(5000)
  await assert.rejects(getFollow('https://pub.example/x', signal, {}, { get: hop('https://127.0.0.1:9/') }), /127.0.0.1 isn't on the internet/)
  await assert.rejects(getFollow('https://pub.example/x', signal, {}, { get: hop('https://[::1]/') }), /isn't on the internet/)
  await assert.rejects(getFollow('https://pub.example/x', signal, {}, { get: hop('https://169.254.169.254/latest/meta-data') }), /169.254.169.254 isn't on the internet/)
  await assert.rejects(getFollow('https://pub.example/x', signal, {}, { get: hop('http://8.8.8.8/') }), /redirect to http:\/\/ refused: https only/)
  await assert.rejects(getFollow('https://pub.example/x', signal, {}, { get: async () => answer(302, { location: '/again' }) }), /more than 5 redirects/)
  const ok = answer(200)
  assert.equal(await getFollow('https://pub.example/x', signal, {}, { get: async () => ok }), ok, 'no redirect: the answer itself')
})

test('getFollow: credentials go to their own origin only; a redirect elsewhere drops them for good; sameOrigin refuses it', async () => {
  const signal = AbortSignal.timeout(5000)
  const creds = { Accept: 'application/json', Authorization: 'Bearer fake-token-0042', Cookie: 'fake=1', 'Proxy-Authorization': 'Basic fake', 'X-Api-Key': 'fake-key' }
  // each hop's URL and headers; route: where each URL sends the next (none: 200)
  const run = async (route: Record<string, string>, o: { secret?: string[]; sameOrigin?: boolean } = {}) => {
    const seen: { url: string; h: Record<string, string> }[] = []
    const get = async (url: string, _s: AbortSignal, h: Record<string, string>) => (seen.push({ url, h }), route[url] ? answer(302, { location: route[url] }) : answer(200))
    await getFollow('https://api.example/q', signal, creds, { get, ...o })
    return seen
  }
  // the same origin (a path, the same port written out): every header still there
  const same = await run({ 'https://api.example/q': '/v2/q', 'https://api.example/v2/q': 'https://api.example:443/v3' })
  assert.deepEqual(same.map(x => x.url), ['https://api.example/q', 'https://api.example/v2/q', 'https://api.example/v3'])
  for (const x of same) assert.equal(x.h.Authorization, 'Bearer fake-token-0042', x.url)
  // another host, then back: none of Authorization, Cookie, Proxy-Authorization or a marked secret from the move on
  const away = await run({ 'https://api.example/q': 'https://cdn.example/q', 'https://cdn.example/q': 'https://api.example/back' }, { secret: ['x-api-key'] })
  assert.deepEqual(away.map(x => x.url), ['https://api.example/q', 'https://cdn.example/q', 'https://api.example/back'])
  assert.deepEqual(away[0].h, creds)
  for (const x of away.slice(1)) assert.deepEqual(x.h, { Accept: 'application/json' }, x.url)
  // another port is another origin too; an unmarked header of the caller's stays
  const port = await run({ 'https://api.example/q': 'https://api.example:8443/q' })
  assert.deepEqual(Object.keys(port[1].h), ['Accept', 'X-Api-Key'])
  // sameOrigin: refused, the second origin never asked
  const asked: string[] = []
  const get = async (url: string) => (asked.push(url), answer(302, { location: 'https://evil.example/steal' }))
  await assert.rejects(getFollow('https://api.example/q', signal, creds, { get, sameOrigin: true }), /the source moved to evil\.example: update its address/)
  assert.deepEqual(asked, ['https://api.example/q'])
})

test("a quota source moved to another host: an error on its row, its token never sent there", async () => {
  const sent: { url: string; auth?: string }[] = []
  const get = async (url: string, _s: AbortSignal, h: Record<string, string>) => (sent.push({ url, auth: h.Authorization }), answer(302, { location: 'https://elsewhere.example/quota' }))
  const rows = await quotaGet({ id: 'q1', name: 'Hub', url: 'https://hub.example/quota' }, 'fake-quota-token-0042', get)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].error, 'the source moved to elsewhere.example: update its address')
  assert.deepEqual(sent, [{ url: 'https://hub.example/quota', auth: 'Bearer fake-quota-token-0042' }])
})

test("localUrl: this Mac by the URL's parsed host, never a userinfo's localhost@ or a URL that won't parse", () => {
  for (const u of ['http://localhost:3000/x', 'https://127.0.0.1/', 'http://[::1]:8080/a']) assert.equal(localUrl(u), true, u)
  for (const u of ['https://localhost:1@evil.example/', 'https://localhost.evil.example/', 'http://{{config.host}}/', 'file://localhost/etc/hosts', 'localhost:3000']) assert.equal(localUrl(u), false, u)
})

// Settings' Outbound proxy set: getPublic goes through its CONNECT by name, never direct; https only and no IP literal
// of a private range or localhost name still refused before the proxy sees anything; the proxy down: outFetch's words
test('getPublic with an Outbound proxy: a CONNECT by name through it, the name checks kept, its failure said as outFetch says it', async t => {
  const asked: string[] = []
  const proxy = net.createServer(c => c.once('data', d => (asked.push(d.toString('latin1').split('\r\n')[0]), c.end('HTTP/1.1 502 Bad Gateway\r\n\r\n'))))
  const port = await new Promise<number>(r => proxy.listen(0, '127.0.0.1', () => r((proxy.address() as net.AddressInfo).port)))
  t.after(() => (proxy.close(), (state.settings = undefined), (outVia.get = undefined)))
  outVia.get = proxyVia // outFetch's, as the daemon starts
  state.settings = { outProxy: `http://127.0.0.1:${port}` }
  const sig = new AbortController().signal
  // far.example.invalid resolves nowhere: direct would fail on its lookup; the proxy gets the name instead
  await assert.rejects(getPublic('https://far.example.invalid/pic.png', sig, {}), /^Error: through the outbound proxy 127\.0\.0\.1:\d+: .*502/)
  assert.deepEqual(asked, ['CONNECT far.example.invalid:443 HTTP/1.1'])
  for (const u of ['http://far.example.invalid/', 'https://127.0.0.1/', 'https://[::1]/', 'https://10.0.0.5/', 'https://localhost/', 'https://a.localhost/'])
    await assert.rejects(getPublic(u, sig, {}), /https only|isn't on the internet/, u)
  assert.equal(asked.length, 1, 'none of them reached the proxy')
  // the proxy down: the same words as outFetch's
  await new Promise(r => proxy.close(r))
  await assert.rejects(getPublic('https://far.example.invalid/', sig, {}), /^Error: through the outbound proxy 127\.0\.0\.1:\d+: /)
  // none set: as before (the name's own lookup fails)
  state.settings = {}
  await assert.rejects(getPublic('https://far.example.invalid/', sig, {}), (e: Error) => !/outbound proxy/.test(e.message))
})

test('F301: getFollow with a body: a 302 goes on as a GET without it; a 307 sends it again to its own origin, never to another', async () => {
  const signal = AbortSignal.timeout(5000)
  const seen: { url: string; h: Record<string, string>; send?: { method?: string; body?: string | Buffer } }[] = []
  const run = async (status: number, location: string) => {
    seen.length = 0
    const get: Get = async (url, _s, h, send) => (seen.push({ url, h, send }), seen.length === 1 ? answer(status, { location }) : answer(200))
    await getFollow('https://api.example/q', signal, { 'content-type': 'application/json', 'x-team': 'core' }, { get, secret: ['content-type', 'x-team'], send: { method: 'POST', body: '{}' } })
    return seen[1]
  }
  assert.deepEqual(await run(302, '/done'), { url: 'https://api.example/done', h: { 'x-team': 'core' }, send: undefined })
  assert.deepEqual((await run(307, '/v2')).send, { method: 'POST', body: '{}' })
  assert.deepEqual(await run(303, 'https://cdn.example/x'), { url: 'https://cdn.example/x', h: {}, send: undefined })
  await assert.rejects(run(308, 'https://evil.example/x'), /redirect to evil\.example refused: what it sends is for api\.example/)
  assert.equal(seen.length, 1, 'never sent there')
})
