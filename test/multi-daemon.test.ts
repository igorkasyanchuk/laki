// X10 (a spike): one Laki reads another's workspaces and asks through its remote access (sealed as its page), read only
import assert from 'node:assert/strict'
import { readFileSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test("X10: another Laki's workspaces and asks, read through its remote access with a PIN; gone when it stops; no secret kept in state", async t => {
  const b = await fresh(t)
  symlinkSync(join(import.meta.dirname, 'cloudflared'), join(b.home, 'bin/cloudflared'))
  const p = await b.rpc('projectAdd', { path: b.repo })
  const ws = await b.rpc('wsNew', { project: p.id, preset: 'claude', name: 'nightly-build' })
  const port = b.info().port
  const url = `https://fake-${port}.trycloudflare.com`
  const a = await fresh(t, { env: { LAKI_SERVERS_DIAL: JSON.stringify({ [url]: `http://127.0.0.1:${port}` }), LAKI_SERVERS_RETRY_MS: '300' } })
  const on = await b.rpc('remoteStart', { hours: 1, mail: 'me@x.dev', pin: true })
  assert.equal(on.url, url)

  await assert.rejects(a.rpc('serverAdd', { link: 'https://x.dev/' }), /isn't a remote access link/)
  await assert.rejects(a.rpc('serverAdd', { link: on.link }), /its PIN/)
  const s = await a.rpc('serverAdd', { link: on.link, pin: on.pin, name: 'Build box' })
  assert.deepEqual([s.name, s.url], ['Build box', url])
  const up = await until(async () => (x => x?.state === 'up' && x.workspaces?.some((w: any) => w.id === ws.id) && x)((await a.rpc('state')).servers?.[0]), "its workspace, read")
  assert.deepEqual((({ status: _, ...w }) => w)(up.workspaces.find((w: any) => w.id === ws.id)), { id: ws.id, name: 'nightly-build', project: p.id })
  assert.deepEqual(up.projects, [{ id: p.id, name: 'repo' }])
  // an ask there: in its asks
  const tab = await b.tab(ws.id)
  await until(async () => /> $/m.test(await b.screen(tab.id)), 'claude up')
  await b.rpc('send', { target: tab.id, text: 'menu' })
  await until(async () => (await a.rpc('state')).servers[0].asks?.some((x: any) => x.tab === tab.id), 'its ask')
  // S28: its words for your own window only; an agent, the CLI, a phone: that it waits
  const asked = async (m: string) => (await a.rpc(m)).servers[0].asks.find((x: any) => x.tab === tab.id).question
  assert.equal(await asked('state'), 'waits for you')
  assert.notEqual(await asked('stateOwn'), 'waits for you')
  assert.equal((await a.rpc('state')).servers[0].workspaces.find((w: any) => w.id === ws.id).status, 'waiting')
  // nothing secret in A's state
  const kept = readFileSync(join(a.data, 'state.json'), 'utf8')
  assert.ok(!kept.includes(on.link.split('#')[1]) && !kept.includes('"token"'), 'no link, no token')
  assert.deepEqual(JSON.parse(kept).servers, [{ id: s.id, name: 'Build box', url }])

  // B stops remote access: its workspaces gone from A, said why
  await b.rpc('remoteStop', {})
  const down = await until(async () => (x => x?.state === 'down' && x)((await a.rpc('state')).servers[0]), 'down')
  assert.equal(down.workspaces, undefined)
  assert.equal(down.asks, undefined)
  // removed: gone from the view and state
  await a.rpc('serverRm', { id: s.id })
  assert.equal((await a.rpc('state')).servers, undefined)
})
