// #8: the agent browser's risky step: a card asks; Deny refuses it (the agent told to ask), Always remembers the site
import assert from 'node:assert/strict'
import { existsSync, readFileSync, symlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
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

// S47: a page that goes on from one self-signed host to the next: three cards, then a refusal
test('certificates: three trusted in a row for one step, the fourth refused with no card', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, local: true })
  const app = await connect(rig)
  t.after(() => app.close())
  app.notify('view', { tab: null, tabs: [], focused: false, browse: true })
  let cards = 0, opens = 0
  const relay = setInterval(() => {
    for (const m of app.events.splice(0)) {
      if (m.ev === 'alert') cards++, void rig.rpc('alertAnswer', { id: m.id, choice: 'Trust until Laki quits' })
      if (m.ev === 'browse') app.call('browseDone', { id: m.req, ok: false, error: `CERT ${JSON.stringify({ key: `h${++opens}`, host: `10.0.0.${opens}:443`, why: 'Its own.', subject: 's', issuer: 'i', from: 0, until: 0, fp: 'AB' })}` })
    }
  }, 20)
  t.after(() => clearInterval(relay))
  await assert.rejects(rig.rpc('browse', { ws: ws.id, op: 'open', url: '/' }), /after 3 certificates the user trusted it went on to 10\.0\.0\.4:443's/)
  assert.deepEqual([cards, opens], [3, 4])
})

// A7: Record in Take over's flow, saved by the window (browserFlowSave): to the workspace's storage, its secrets masked
// again, the agent told once; an agent can't save one
test("A7: a recorded flow saved to the workspace's storage folder: steps checked, a secret masked again, its agent told", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => rig.tab(ws.id), 'its agent')
  const steps = [{ op: 'open', url: '/login' }, { op: 'fill', selector: '#email', text: 'ann@b.co' }, { op: 'fill', selector: '#pw', text: '{{secret:password}}' }, { op: 'fill', selector: '#note', text: 'ghp_fakefakefakefakefakefakefakefakefake1' }, { op: 'click', selector: 'button[type=submit]' }]
  const r = await rig.rpc('browserFlowSave', { ws: ws.id, steps, name: 'Sign in' })
  assert.match(r.path, /\/flows\/sign-in\.json$/)
  assert.deepEqual([r.steps, r.secrets, r.told], [5, 2, true])
  assert.equal(r.command, `laki browser batch < '${r.path}'`)
  const saved = JSON.parse(readFileSync(r.path, 'utf8'))
  assert.equal(saved.laki, 'browser-flow')
  assert.deepEqual(saved.steps[3], { op: 'fill', selector: '#note', text: '{{secret:secret}}' })
  assert.ok(!readFileSync(r.path, 'utf8').includes('ghp_fake'))
  assert.match((await rig.rpc('browserFlowSave', { ws: ws.id, steps, name: 'Sign in' })).path, /sign-in-2\.json$/, 'never over another')
  // S73: a link to nothing at the next name (where a file of yours would be made): the name after it, nothing out there
  const ghost = join(rig.home, 'ghost.json')
  symlinkSync(ghost, join(dirname(r.path), 'sign-in-3.json'))
  assert.match((await rig.rpc('browserFlowSave', { ws: ws.id, steps, name: 'Sign in' })).path, /sign-in-4\.json$/)
  assert.ok(!existsSync(ghost))
  await assert.rejects(rig.rpc('browserFlowSave', { ws: ws.id, steps: [{ op: 'upload', selector: 'input' }] }), /upload is no op/)
  await assert.rejects(rig.rpc('browserFlowSave', { ws: ws.id, steps: [] }), /nothing recorded/)
  await assert.rejects(rig.rpc('browserFlowSave', { ws: ws.id, steps, from: { tab: tab.id } }), /save a browser flow/)
})
