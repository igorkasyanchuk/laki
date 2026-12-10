// #8: an MCP sign-in for an agent on an SSH host: a click on its link in a host's tab catches its callback on this
// machine's localhost (src/daemon/mcpRelay.ts), for that path and the link's state only; a closed tab cancels it, and
// a local tab's link isn't caught. The fake ssh's "devbox" is this machine, so the relay to the host itself isn't run
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { test } from 'node:test'
import { signInOf } from '../src/daemon/mcpRelay.ts'
import { fresh, until } from './helpers.ts'

const freePort = () => new Promise<number>(ok => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => ok(port)) }) })
const link = (port: number, state = 'fake-state-1') => `https://auth.example.com/authorize?client_id=x&redirect_uri=${encodeURIComponent(`http://localhost:${port}/callback`)}&state=${state}`

test("a sign-in link's callback: its port, path and state; anything else isn't one", () => {
  assert.deepEqual(signInOf(link(1455)), { port: 1455, path: '/callback', state: 'fake-state-1' })
  assert.equal(signInOf(link(1455).replace('state=fake-state-1', '')), undefined) // no state: not caught
  assert.equal(signInOf('https://auth.example.com/authorize?redirect_uri=https%3A%2F%2Fexample.com%2Fcb&state=s'), undefined) // not this machine
  assert.equal(signInOf('http://auth.example.com/authorize?redirect_uri=http%3A%2F%2Flocalhost%3A9%2Fcb&state=s'), undefined) // the sign-in page over plain http
  assert.equal(signInOf('not a url'), undefined)
})

test('#8 a host tab: its callback caught for its path and state; a closed tab cancels it; a local tab not caught', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: `devbox:${rig.repo}` })
  const ws = await rig.rpc('wsNew', { project: p.id, local: true })
  const tab = await rig.rpc('tabNew', { ws: ws.id })
  const port = await freePort()
  await until(async () => (await rig.rpc('mcpRelay', { tab: tab.id, url: link(port) })).relay, 'the relay, once the host is connected')
  const get = (path: string) => fetch(`http://127.0.0.1:${port}${path}`).then(async r => ({ status: r.status, text: await r.text() }))
  assert.equal((await get('/other?state=fake-state-1')).status, 404)
  const wrong = await get('/callback?state=another&code=c')
  assert.equal(wrong.status, 400)
  assert.match(wrong.text, /Not this sign-in/)
  await rig.rpc('tabClose', { id: tab.id })
  const gone = await get('/callback?state=fake-state-1&code=c')
  assert.equal(gone.status, 410)
  assert.match(gone.text, /Sign-in cancelled/)
  await assert.rejects(get('/callback?state=fake-state-1&code=c')) // one callback: the listener went with it
  // a tab on this Mac: its link opens as any other
  const local = await rig.rpc('wsNew', { project: (await rig.rpc('projectAdd', { path: rig.repo })).id, local: true })
  const lt = await rig.rpc('tabNew', { ws: local.id })
  assert.equal((await rig.rpc('mcpRelay', { tab: lt.id, url: link(await freePort()) })).relay, false)
})
