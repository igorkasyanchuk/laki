// Lend to agent (daemon/browse.ts browserLend, main's browser-lend): the record of a Browsers tab lent to a workspace's
// agent: in the view, in the workspace's log, and laki browser's URLs let through to that site alone until it's taken back
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fresh } from './helpers.ts'

test("a lent Browsers tab: its site's URLs let through for that workspace alone, said in its log; taken back: localhost only again", async t => {
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { devMode: true }) // the workspace's log (devLog)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'admin-fix' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'other' })
  const open = (ws: string, url: string) => rig.rpc('browse', { ws, op: 'open', url }).then(() => 'ok', (e: Error) => e.message)
  assert.match(await open(a.id, 'https://staging.example.com/admin'), /localhost only/)
  await assert.rejects(rig.rpc('browserLend', { ws: a.id, on: true, url: 'file:///etc/hosts', browser: 'b1' }), /a website/)
  await rig.rpc('browserLend', { ws: a.id, on: true, url: 'https://staging.example.com/admin?tab=1', browser: 'b1' })
  assert.deepEqual((await rig.rpc('state')).lends.map((l: any) => [l.ws, l.origin, l.browser]), [[a.id, 'https://staging.example.com', 'b1']])
  assert.match(await open(a.id, 'https://staging.example.com/users'), /needs Laki's window/, 'its site: through to the app (none here)')
  assert.match(await open(a.id, 'https://evil.example.net/'), /stays on https:\/\/staging\.example\.com/)
  assert.match(await open(b.id, 'https://staging.example.com/users'), /localhost only/, "another workspace: not its tab")
  // you went elsewhere in it: its site goes with you
  await rig.rpc('browserLend', { ws: a.id, on: true, url: 'https://admin.example.org/', browser: 'b1' })
  assert.match(await open(a.id, 'https://staging.example.com/users'), /stays on https:\/\/admin\.example\.org/)
  await rig.rpc('browserLend', { ws: a.id, on: false })
  assert.equal((await rig.rpc('state')).lends, undefined)
  assert.match(await open(a.id, 'https://admin.example.org/'), /localhost only/)
  const text = JSON.stringify(await rig.rpc('logs', { key: `ws:${a.id}` }))
  assert.match(text, /lent a signed-in Browsers tab: https:\/\/staging\.example\.com/)
  assert.match(text, /taken back/)
})
