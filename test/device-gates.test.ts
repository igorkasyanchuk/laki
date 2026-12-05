// An agent's laki screen and the side panel's Simulator (gates.ts' device and sim: FROM, AGENT_OWN): another app's
// window is asked for in the app first (main.ts windowAsk: once, Always for that app, Deny), none in Recording mode, none
// from a sandboxed agent (boxNo); a phone on USB is never an agent's (an emulator is). Recording mode hides Laki's own
// window's title and screenshot from everyone (device.ts). The screen's windows come from a fake osascript: never the Mac's
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { connect, fresh, until } from './helpers.ts'

const WINS = { rec: true, wins: [{ id: 1, app: 'Notes', title: 'groceries', width: 10, height: 10 }, { id: 2, app: 'Laki', title: 'secret plan', width: 10, height: 10 }] }

test("device, sim: an agent's look at another app's window asks the user, none sandboxed or in Recording mode; a phone on USB is never an agent's", async t => {
  const rig = await fresh(t)
  mkdirSync(join(rig.home, 'bin'), { recursive: true })
  writeFileSync(join(rig.home, 'bin', 'osascript'), `#!/bin/sh\necho '${JSON.stringify(WINS)}'\n`)
  chmodSync(join(rig.home, 'bin', 'osascript'), 0o755)
  const mac = process.platform === 'darwin' // windows(): macOS only
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const one = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = (await until(() => rig.tab(one.id))).id
  const from = { ws: one.id, tab }
  const boxed = await rig.rpc('tabNew', { ws: one.id, preset: 'claude', sandbox: true, perm: '' })
  const box = { ws: one.id, tab: boxed.id }

  // sandboxed: refused before any question, a window's list or picture alike
  await assert.rejects(rig.rpc('device', { op: 'windows', from: box }), /a sandboxed agent can't see other apps' windows/)
  await assert.rejects(rig.rpc('device', { op: 'shot', app: 'Notes', from: box }), /a sandboxed agent can't see other apps' windows/)
  // no window open: nobody to ask
  await assert.rejects(rig.rpc('device', { op: 'windows', from }), /isn't open/)
  const app = await connect(rig)
  const asked = async (going: Promise<unknown>, allow: string) => {
    const ask = await until(() => app.events.find(m => m.ev === 'toolAsk' && m.cross === 'window' && !m.seen), 'asked in the app', 30000)
    ask.seen = true
    await rig.rpc('widgetToolAnswer', { req: ask.req, allow })
    return [ask, await going.then(r => r, e => new Error(String(e.message)))] as const
  }
  let [ask, got] = await asked(rig.rpc('device', { op: 'shot', app: 'Notes', from }), 'deny')
  assert.match(ask.target, /screenshot of Notes's window/)
  assert.equal(ask.to, 'Notes')
  assert.match(String((got as Error).message), /the user said no/)
  ;[ask, got] = await asked(rig.rpc('device', { op: 'windows', from }), 'always')
  assert.match(ask.target, /list the windows on your screen/)
  if (mac) assert.deepEqual((got as { app: string }[]).map(w => w.app), ['Notes', 'Laki'])
  // Always: that one, unasked until Laki restarts; another app is asked again
  const n = app.events.filter(m => m.ev === 'toolAsk').length
  if (mac) assert.equal((await rig.rpc('device', { op: 'windows', from })).length, 2)
  else await rig.rpc('device', { op: 'windows', from }).catch(() => {})
  assert.equal(app.events.filter(m => m.ev === 'toolAsk').length, n, 'not asked again')
  ;[ask, got] = await asked(rig.rpc('device', { op: 'shot', app: 'Laki', from }), 'deny')
  assert.equal(ask.to, 'Laki')
  // a name that matches a title: the card names the window it would take, its app and title
  ;[ask, got] = await asked(rig.rpc('device', { op: 'shot', app: 'groc', from }), 'deny')
  if (mac) assert.deepEqual([ask.to, ask.target], ['Notes', `take a screenshot of Notes's window "groceries"`])

  // Recording mode: an agent's look refused (Always or not); yours shows Laki's own window without its title, no picture
  await rig.rpc('wsSet', { id: one.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  await assert.rejects(rig.rpc('device', { op: 'windows', from }), /in Recording mode/)
  await assert.rejects(rig.rpc('device', { op: 'shot', app: 'Notes', from }), /in Recording mode/)
  if (mac) {
    assert.deepEqual((await rig.rpc('device', { op: 'windows' })).map((w: { title: string }) => w.title), ['groceries', ''])
    await assert.rejects(rig.rpc('device', { op: 'shot', app: 'Laki' }), /Recording mode hides private workspaces: no screenshot/)
    await assert.rejects(rig.rpc('device', { op: 'shot', app: 'secret' }), /no window of secret/, "its title isn't matched either")
  }
  await rig.rpc('settingsSet', { recording: false })

  // sim: a phone on USB is never an agent's, sandboxed or not; an emulator gets past the gate (adb's own error here)
  for (const f of [from, box]) await assert.rejects(rig.rpc('sim', { op: 'tap', device: 'android:R58M123ABC', x: 0.5, y: 0.5, from: f }), /an agent can't drive a phone on USB/)
  await assert.rejects(rig.rpc('sim', { op: 'stop', device: 'android:R58M123ABC', from }), /phone on USB/)
  await rig.rpc('sim', { op: 'tap', device: 'android:emulator-5554', x: 0.5, y: 0.5, from }).then(
    () => {},
    e => assert.doesNotMatch(String(e.message), /phone on USB|sandboxed/),
  )
  await rig.rpc('sim', { op: 'tap', device: 'android:R58M123ABC', x: 0.5, y: 0.5 }).then(
    () => {},
    e => assert.doesNotMatch(String(e.message), /phone on USB/, 'yours: any'),
  )
})
