// Lend to agent (daemon/browse.ts browserLend, main's browser-lend): the record of a Browsers tab lent to a workspace's
// agent: in the view, in the workspace's log, and laki browser's URLs let through to that site alone until it's taken back
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { connect, fresh, sleep, until } from './helpers.ts'
import { LEND_GRACE, lendNav, lendStep } from '../src/main/guards.ts'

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

test('S57: a lent tab keeps to its site: a history step off it is refused, a navigation off it right after an op ends the lend, yours moves it', async t => {
  const hist = (urls: string[], at: number) => ({ getActiveIndex: () => at, getEntryAtIndex: (i: number) => (urls[i] ? { url: urls[i] } : null) })
  const here = 'https://staging.example.com/admin'
  assert.throws(() => lendStep(hist(['https://evil.example.net/', here], 1), -1, here), /a lent tab stays on its site: https:\/\/evil\.example\.net/)
  assert.doesNotThrow(() => lendStep(hist(['https://staging.example.com/users', here], 1), -1, here))
  assert.throws(() => lendStep(hist([here, 'https://evil.example.net/x'], 0), 1, here), /stays on its site/, 'forward too')
  assert.throws(() => lendStep(hist([here], 0), 1, here), /no page there/)
  const l = { origin: 'https://staging.example.com', busy: 0, opEnd: 0 }
  const now = 1_000_000
  assert.equal(lendNav(l, 'https://staging.example.com/users', now), 'same')
  assert.equal(lendNav({ ...l, busy: 1 }, 'https://evil.example.net/', now), 'end', 'while its op runs')
  assert.equal(lendNav({ ...l, opEnd: now - 2000 }, 'https://evil.example.net/', now), 'end', 'just after its op')
  assert.equal(lendNav({ ...l, opEnd: now - LEND_GRACE - 1 }, 'https://admin.example.org/', now), 'move', "later: the user's own")
  assert.equal(lendNav(l, 'https://admin.example.org/', now), 'move', 'no op yet')
  // the daemon's side: main's end says where the agent went
  const rig = await fresh(t)
  await rig.rpc('settingsSet', { devMode: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'lent' })
  await rig.rpc('browserLend', { ws: a.id, on: true, url: here, browser: 'b1' })
  await rig.rpc('browserLend', { ws: a.id, on: false, tried: 'https://evil.example.net/steal?x=1' })
  assert.equal((await rig.rpc('state')).lends, undefined)
  const text = JSON.stringify(await rig.rpc('logs', { key: `ws:${a.id}` }))
  assert.match(text, /the lent Browsers tab \(https:\/\/staging\.example\.com\) went back: the agent's step went to https:\/\/evil\.example\.net/)
  assert.doesNotMatch(text, /steal/, 'the origin only')
})

// S61: a lend ends on its own: for a turn, as its agent's turn ends; for a time, past it (each op moves it on); each op
// on it a line in the workspace's log, a fill's text never; main lets go at the next op (lent: false)
test("S61: a lend for a turn goes back as its agent's turn ends; one for a time past it, an op moving it; each op a log line without what was typed", async t => {
  const rig = await fresh(t, { env: { LAKI_LEND_MS: '1500', LAKI_SNOOZE_MS: '200' } })
  await rig.rpc('settingsSet', { devMode: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'lent-turn' })
  const tab = await rig.tab(ws.id)
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'claude up')
  const lent = async () => (await rig.rpc('state')).lends?.find((l: any) => l.ws === ws.id)
  const logOf = async () => JSON.stringify(await rig.rpc('logs', { key: `ws:${ws.id}` }))
  await rig.rpc('browserLend', { ws: ws.id, on: true, url: 'https://staging.example.com/', browser: 'b1' })
  assert.equal((await lent()).until, 'turn', 'the default')
  await rig.rpc('send', { target: tab.id, text: 'hi' })
  await until(async () => !(await lent()), 'gone as its turn ended')
  assert.match(await logOf(), /the lent Browsers tab \(https:\/\/staging\.example\.com\) went back: its agent's turn ended/)
  // for a time: an op moves it on, then it passes
  const app = await connect(rig)
  t.after(() => app.close())
  app.notify('view', { tab: null, tabs: [], focused: false, browse: true })
  const ops: any[] = []
  const relay = setInterval(() => {
    for (const m of app.events.splice(0)) if (m.ev === 'browse') ops.push(m), app.call('browseDone', { id: m.req, ok: true, result: { url: 'https://staging.example.com/', title: '', changed: [] } })
  }, 20)
  t.after(() => clearInterval(relay))
  await rig.rpc('browserLend', { ws: ws.id, on: true, url: 'https://staging.example.com/', browser: 'b1', until: 'time' })
  const first = (await lent()).until
  assert.equal(typeof first, 'number')
  await sleep(700)
  await rig.rpc('browse', { ws: ws.id, op: 'fill', selector: '#pw', text: 'hunter2-typed' })
  assert.ok((await lent()).until >= first + 600, 'the op moved it on')
  assert.equal(ops.at(-1).lent, true, 'main told it is lent')
  await sleep(1000)
  assert.ok(await lent(), 'still lent: the op moved it')
  await until(async () => !(await lent()), 'gone past its time')
  const text = await logOf()
  assert.match(text, /the lent Browsers tab \(https:\/\/staging\.example\.com\): fill #pw …/)
  assert.doesNotMatch(text, /hunter2/, "a fill's text never")
  assert.match(text, /went back: its 30 minutes passed/)
  await rig.rpc('browse', { ws: ws.id, op: 'click', selector: 'a' })
  assert.equal(ops.at(-1).lent, false, 'the next op tells main it went back')
})
