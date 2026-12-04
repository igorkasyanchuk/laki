// Settings › General › Outbound proxy (outProxy.ts): the daemon's fetch through a CONNECT proxy while one is set, its
// password sent, a proxy down or refusing failing loudly (never direct), this Mac's own addresses direct, unset as before
import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import net from 'node:net'
import { test } from 'node:test'
import { state } from '../src/daemon/core.ts'
import { outFetch, outProxyOk } from '../src/daemon/outProxy.ts'
import { MASK, maskSettings, unmasked } from '../src/shared/types.ts'

const listen = (s: Server | net.Server) => new Promise<number>(r => s.listen(0, '127.0.0.1', () => r((s.address() as net.AddressInfo).port)))

test('outbound proxy: through a CONNECT tunnel, its password, down or refusing fails, local direct', async t => {
  const site = createServer((q, s) => s.end(`hello ${q.headers.host}`))
  const sitePort = await listen(site)
  const asked: string[] = []
  let auth = ''
  let refuse = false
  const proxy = net.createServer(c => {
    c.once('data', d => {
      const head = d.toString('latin1')
      asked.push(head.split('\r\n')[0])
      auth = /^Proxy-Authorization: (.+)$/im.exec(head)?.[1]?.trim() ?? ''
      if (refuse) return void c.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n')
      const up = net.connect(sitePort, '127.0.0.1', () => (c.write('HTTP/1.1 200 Connection established\r\n\r\n'), c.pipe(up).pipe(c)))
      up.on('error', () => c.destroy())
    })
  })
  const proxyPort = await listen(proxy)
  const dead = net.createServer()
  const deadPort = await listen(dead)
  await new Promise(r => dead.close(r))
  const before = globalThis.fetch
  t.after(() => ((globalThis.fetch = before), site.close(), proxy.close(), (state.settings = undefined)))
  outFetch()

  state.settings = { outProxy: `http://me:p%40ss@127.0.0.1:${proxyPort}` }
  const r = await fetch('http://far.example.invalid:8080/x')
  assert.equal(await r.text(), 'hello far.example.invalid:8080') // the name went to the proxy, never resolved here
  assert.deepEqual(asked, ['CONNECT far.example.invalid:8080 HTTP/1.1'])
  assert.equal(Buffer.from(auth.replace(/^Basic /, ''), 'base64').toString(), 'me:p@ss')
  state.settings = { outProxy: `http://me:50%off@127.0.0.1:${proxyPort}` } // a lone %: as typed
  await (await fetch('http://far.example.invalid:8080/y')).text()
  assert.equal(Buffer.from(auth.replace(/^Basic /, ''), 'base64').toString(), 'me:50%off')
  asked.pop() // its CONNECT: one so far below
  state.settings = { outProxy: `http://me:p%40ss@127.0.0.1:${proxyPort}` }

  assert.equal(await (await fetch(`http://127.0.0.1:${sitePort}/`)).text(), `hello 127.0.0.1:${sitePort}`, 'this Mac: direct')
  assert.equal(asked.length, 1)

  refuse = true
  await assert.rejects(fetch('http://far.example.invalid/'), /through the outbound proxy 127\.0\.0\.1:\d+: .*407/)
  refuse = false

  state.settings = { outProxy: `http://127.0.0.1:${deadPort}` }
  await assert.rejects(fetch('http://far.example.invalid/'), (e: Error) => /through the outbound proxy 127\.0\.0\.1:\d+/.test(e.message) && !e.message.includes('p@ss'))

  state.settings = { outProxy: '' } // cleared: as before (a name that can't resolve fails as itself, not as the proxy's)
  await assert.rejects(fetch('http://far.example.invalid/'), (e: Error) => !/outbound proxy/.test(e.message))
})

test("outbound proxy's setting: checked, trimmed, '' clears it, its password masked and kept", () => {
  assert.deepEqual(outProxyOk({ outProxy: ' http://h:3128/ ' }), { outProxy: 'http://h:3128' })
  assert.deepEqual(outProxyOk({ outProxy: '' }), { outProxy: '' })
  assert.deepEqual(outProxyOk({ theme: 'x' }), { theme: 'x' })
  for (const bad of ['h:3128', 'socks5://h:1080', 'http://h:3128/path', 'nonsense']) assert.throws(() => outProxyOk({ outProxy: bad }), (e: Error) => /Outbound proxy/.test(e.message) && !e.message.includes(bad))
  const s = { outProxy: 'http://me:secret@h:3128' }
  assert.equal(maskSettings(s).outProxy, `http://${MASK}@h:3128`)
  assert.deepEqual(unmasked({ outProxy: `http://${MASK}@h:3128` }, s), {}, 'sent back masked: the one kept')
  assert.equal(maskSettings({ outProxy: 'http://h:3128' }).outProxy, 'http://h:3128')
})
