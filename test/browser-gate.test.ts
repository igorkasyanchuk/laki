// #8: the agent browser's risky step: a card asks; Deny refuses it (the agent told to ask), Always remembers the site
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { connect, fresh, until } from './helpers.ts'

test('#8 browser gate: a risky click waits for the card; Deny refuses, Always on this site lets the next one through; off asks nothing; the log keeps each', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, local: true })
  const app = await connect(rig)
  t.after(() => app.close())
  app.notify('view', { tab: null, tabs: [], focused: false, browse: true })
  const sent: any[] = []
  // main's part, faked: a click the page calls a payment is refused with RISKY unless allowed (or the gate is off)
  const relay = setInterval(() => {
    for (const m of app.events.splice(0)) {
      if (m.ev === 'alert') sent.push(m)
      if (m.ev !== 'browse') continue
      sent.push(m)
      const risky = m.op === 'click' && m.gate !== 'off' && !m.allow
      app.call('browseDone', risky ? { id: m.req, ok: false, error: `RISKY ${JSON.stringify({ kind: 'payment', what: '"Place order"', why: 'looks like a payment', site: `localhost:${ws.port}` })}` } : { id: m.req, ok: true, result: { url: m.home, title: '', changed: [] } })
    }
  }, 20)
  t.after(() => clearInterval(relay))
  const click = () => rig.rpc('browse', { ws: ws.id, op: 'click', selector: '#buy', allow: true }) // allow: never the caller's to give
  const card = async (pick: string) => {
    const a = await until(() => sent.find(m => m.ev === 'alert' && !m.seen), 'the card')
    a.seen = true
    assert.match(a.text, /Click "Place order" on localhost:\d+: looks like a payment/)
    await rig.rpc('alertAnswer', { id: a.id, choice: pick })
  }
  const denied = click()
  await card('Deny')
  await assert.rejects(denied, /didn't allow it[^]*ask the user/)
  const once = click()
  await card('Always on this site')
  assert.equal((await once).url, `http://localhost:${ws.port}/`)
  assert.deepEqual((await rig.rpc('state')).settings.browserAllow, [`localhost:${ws.port} payment`])
  const n = sent.filter(m => m.ev === 'alert').length
  await click() // remembered: no card
  assert.equal(sent.filter(m => m.ev === 'alert').length, n)
  assert.deepEqual((await rig.rpc('browserGateLog')).map((l: any) => l.decision), ['allowed', 'always', 'denied'])
  await rig.rpc('settingsSet', { browserGate: 'off', browserAllow: [] })
  await click()
  assert.equal(sent.filter(m => m.ev === 'browse').at(-1).gate, 'off')
})
