// A71: the agent browser's wait, mock and measure: the ops list, a mock for another host refused before the app is
// asked, wait's cap (shared/browserOps.ts waitFor; the daemon's n clamped to it), and what reaches the app
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mockOk, WAIT_CAP, waitFor } from '../src/shared/browserOps.ts'
import { connect, fresh } from './helpers.ts'

test('A71: wait times out at its cap and says what matched; mockOk keeps to the workspace’s own address', async () => {
  const t0 = Date.now()
  assert.deepEqual(await waitFor(async () => '', 300, 50), { timedOut: 'nothing matched in 0.3 s' })
  assert.ok(Date.now() - t0 >= 300 && Date.now() - t0 < 1500)
  let n = 0
  const r = await waitFor(async () => (++n >= 3 ? 'the element #ok' : ''), 5000, 20)
  assert.equal('matched' in r && r.matched, 'the element #ok')
  assert.equal(WAIT_CAP, 15_000)
  assert.equal(mockOk('/api/*', 5173), 'http://localhost:5173/api/*')
  assert.equal(mockOk('http://127.0.0.1:5173/x', 5173), 'http://127.0.0.1:5173/x')
  for (const bad of ['https://api.stripe.com/*', 'http://localhost:3000/api', 'http://evil.localhost:5173/', 'file:///etc/passwd', 'http://localhost:5173.evil.com/']) assert.throws(() => mockOk(bad, 5173), /only this workspace's own address/, bad)
})

test("A71: 23 ops; a mock for another host is refused before the app is asked; wait's n clamped to 15 s; measure and mock reach the app", async t => {
  const { BROWSE_OPS } = await import('../src/daemon/browse.ts')
  assert.equal(BROWSE_OPS.length, 23)
  assert.ok(['wait', 'mock', 'measure'].every(x => BROWSE_OPS.includes(x)))
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, local: true })
  const app = await connect(rig)
  t.after(() => app.close())
  app.notify('view', { tab: null, tabs: [], focused: false, browse: true })
  const sent: any[] = []
  const relay = setInterval(() => {
    for (const m of app.events.splice(0)) if (m.ev === 'browse') sent.push(m), app.call('browseDone', { id: m.req, ok: true, result: { url: m.home } })
  }, 20)
  t.after(() => clearInterval(relay))
  await assert.rejects(rig.rpc('browse', { ws: ws.id, op: 'mock', url: 'https://api.stripe.com/v1/*', text: '{}' }), /only this workspace's own address/)
  await assert.rejects(rig.rpc('browse', { ws: ws.id, op: 'mock', url: '/api/*', n: 42 }), /an HTTP status, 100 to 599/)
  assert.equal(sent.length, 0, 'the app never asked')
  await rig.rpc('browse', { ws: ws.id, op: 'mock', url: '/api/user', n: 500, text: '{"error":"down"}' })
  assert.deepEqual([sent[0].op, sent[0].url, sent[0].n, sent[0].text], ['mock', `http://localhost:${ws.port}/api/user`, 500, '{"error":"down"}'])
  await rig.rpc('browse', { ws: ws.id, op: 'wait', selector: '#done', n: 60 })
  assert.equal(sent[1].ms, 15_000, 'its cap')
  await rig.rpc('browse', { ws: ws.id, op: 'wait', text: 'Saved', n: 2 })
  assert.deepEqual([sent[2].ms, sent[2].text], [2000, 'Saved'])
  await rig.rpc('browse', { ws: ws.id, op: 'measure' })
  assert.equal(sent[3].op, 'measure')
  await rig.rpc('browse', { ws: ws.id, op: 'mock', act: 'clear' })
  assert.equal(sent[4].act, 'clear')
  // the CLI's flags
  const r = await rig.cli('browser', ws.id, 'wait', '--text', 'Saved', '--for', '2')
  assert.equal(r.code, 0, `${r.err}|${r.out}`)
  assert.deepEqual([sent[5].op, sent[5].text, sent[5].ms], ['wait', 'Saved', 2000])
  assert.equal((await rig.cli('browser', ws.id, 'mock', '/api/x', '--status', '404', '--body', 'gone')).code, 0)
  assert.deepEqual([sent[6].url, sent[6].n, sent[6].text], [`http://localhost:${ws.port}/api/x`, 404, 'gone'])
  assert.equal((await rig.cli('browser', ws.id, 'mock', '--clear')).code, 0)
  assert.equal(sent[7].act, 'clear')
})
