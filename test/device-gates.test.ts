// An agent's laki screen and the side panel's Simulator (gates.ts' device and sim: FROM, AGENT_OWN): another app's
// window is asked for in the app first (main.ts windowAsk: once, Always for that app, Deny), none in Recording mode, none
// from a sandboxed agent (boxNo); a phone on USB is never an agent's (an emulator is). Recording mode hides Laki's own
// window's title and screenshot from everyone (device.ts). The screen's windows come from a fake osascript: never the Mac's
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { connect, until, shared } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

const WINS = { rec: true, wins: [{ id: 1, app: 'Notes', title: 'groceries', width: 10, height: 10 }, { id: 2, app: 'Laki', title: 'secret plan', width: 10, height: 10 }] }

test("device, sim: an agent's look at another app's window asks the user, none sandboxed or in Recording mode; a phone on USB is never an agent's", async t => {
  const rig = await world(t)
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
  let [ask, got]: readonly [{ target: string; to: string }, unknown] = [{ target: '', to: '' }, undefined]
  if (mac) {
    ;[ask, got] = await asked(rig.rpc('device', { op: 'shot', app: 'Notes', from }), 'deny')
    assert.match(ask.target, /screenshot of Notes's window/)
    assert.equal(ask.to, 'Notes')
    assert.match(String((got as Error).message), /the user said no/)
  } else await assert.rejects(rig.rpc('device', { op: 'shot', app: 'Notes', from }), /macOS only/, 'no window to name: never asked')
  ;[ask, got] = await asked(rig.rpc('device', { op: 'windows', from }), 'always')
  assert.match(ask.target, /list the windows on your screen/)
  if (mac) assert.deepEqual((got as { app: string }[]).map(w => w.app), ['Notes', 'Laki'])
  // Always: that one, unasked until Laki restarts; another app is asked again
  const n = app.events.filter(m => m.ev === 'toolAsk').length
  if (mac) assert.equal((await rig.rpc('device', { op: 'windows', from })).length, 2)
  else await rig.rpc('device', { op: 'windows', from }).catch(() => {})
  assert.equal(app.events.filter(m => m.ev === 'toolAsk').length, n, 'not asked again')
  if (mac) {
    ;[ask, got] = await asked(rig.rpc('device', { op: 'shot', app: 'Laki', from }), 'deny')
    assert.equal(ask.to, 'Laki')
    // a name that matches a title: the card names the window it would take, its app and title
    ;[ask, got] = await asked(rig.rpc('device', { op: 'shot', app: 'groc', from }), 'deny')
    assert.deepEqual([ask.to, ask.target], ['Notes', `take a screenshot of Notes's window "groceries"`])
  }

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

test("an agent's shot takes the window it was asked about: one opened or closed in between changes nothing; Always holds for an app's name, not a title", { skip: process.platform !== 'darwin' && 'windows(): macOS only' }, async t => {
  const rig = await world(t)
  const bin = join(rig.home, 'bin')
  mkdirSync(bin, { recursive: true })
  const wins = (w: object[]) => writeFileSync(join(rig.home, 'wins.json'), JSON.stringify({ rec: true, wins: w }))
  const win = (id: number, app: string, title = '') => ({ id, app, title, width: 10, height: 10 })
  wins([win(1, 'Notes', 'groceries')])
  writeFileSync(join(bin, 'osascript'), '#!/bin/sh\ncat "$HOME/wins.json"\n', { mode: 0o755 })
  writeFileSync(join(bin, 'screencapture'), '#!/bin/sh\necho "$@" >> "$HOME/shots"\nfor a; do f="$a"; done\nprintf png > "$f"\n', { mode: 0o755 })
  const shots = () => readFileSync(join(rig.home, 'shots'), 'utf8').trim().split('\n')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const one = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const from = { ws: one.id, tab: (await until(() => rig.tab(one.id))).id }
  const app = await connect(rig)
  t.after(() => app.ws.close())
  const asks = () => app.events.filter(m => m.ev === 'toolAsk' && m.cross === 'window')
  const shot = async (word: string, allow: string, meanwhile?: () => void) => {
    const going = rig.rpc('device', { op: 'shot', app: word, from }).then(r => r, e => new Error(String(e.message)))
    const ask = await until(() => asks().find(m => !m.seen), 'asked', 30000)
    ask.seen = true
    meanwhile?.()
    await rig.rpc('widgetToolAnswer', { req: ask.req, allow })
    return going
  }
  // a title's match (groc: Notes' "groceries"); an app called Groc opens before the yes, which a match now would take
  const r = await shot('groc', 'always', () => wins([win(3, 'Groc'), win(1, 'Notes', 'groceries')]))
  assert.equal(r.app, 'Notes')
  assert.match(shots().at(-1)!, /-l 1 /, 'the window asked about, by its id')
  // Always on a title's match holds for nothing: asked again
  wins([win(1, 'Notes', 'groceries')])
  const n = asks().length
  await shot('groc', 'once')
  assert.equal(asks().length, n + 1, 'asked again')
  // the window closes before the yes and another of that app opens: an error, nothing taken
  const before = shots().length
  const gone = await shot('Notes', 'once', () => wins([win(4, 'Notes', 'other')]))
  assert.match(String((gone as Error).message), /the window of Notes you were asked about closed/)
  assert.equal(shots().length, before, 'no picture of another window')
  // by the app's name, Always: not asked again; the shot takes that app's window as it is then
  wins([win(1, 'Notes', 'groceries')])
  await shot('Notes', 'always')
  const m = asks().length
  wins([win(5, 'Notes', 'new')])
  assert.equal((await rig.rpc('device', { op: 'shot', app: 'Notes', from })).title, 'new')
  assert.equal(asks().length, m, 'not asked again')
  assert.match(shots().at(-1)!, /-l 5 /)
  // a caller's own win is never taken: the daemon sets it
  wins([win(1, 'Notes', 'groceries'), win(6, 'Secret', 'x')])
  assert.equal((await rig.rpc('device', { op: 'shot', app: 'Notes', win: 6, from })).app, 'Notes')
  assert.equal((await rig.rpc('device', { op: 'shot', app: 'Notes', win: 6 })).app, 'Notes', "the user's own too")
})
