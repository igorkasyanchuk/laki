// #9: an Android phone paired over Wi-Fi (device.ts pair): Laki's QR, adb's mDNS finding the phone, adb pair, adb
// connect; then one device with its USB self (by its serial); macOS' local network block said at once; the user's alone
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fresh, until } from './helpers.ts'

const ADB = `#!/bin/sh
case "$*" in
  "mdns check") echo "mdns daemon version [Openscreen discovery 0.0.0]" ;;
  "mdns services")
    echo "List of discovered mdns services"
    if [ -f "$HOME/paired" ]; then printf 'adb-R58M123-x1y2z3\\t_adb-tls-connect._tcp\\t192.168.1.5:37000\\n'
    elif [ -f "$HOME/name" ]; then printf '%s\\t_adb-tls-pairing._tcp\\t192.168.1.5:41234\\n' "$(cat "$HOME/name")"; fi ;;
  pair*)
    if [ -f "$HOME/lan" ]; then echo "error: connect failed: No route to host" >&2; exit 1; fi
    if [ "$3" = "$(cat "$HOME/code")" ]; then touch "$HOME/paired"; echo "Successfully paired to $2 [guid=adb-R58M123-x1y2z3]"; else echo "Failed: Wrong password or connection was dropped."; fi ;;
  connect*) echo "connected to $2" ;;
  "devices -l") printf 'List of devices attached\\nR58M123\\tdevice usb:1-1 product:p model:Pixel_9 device:d\\n192.168.1.5:37000\\tdevice product:p model:Pixel_9 device:d\\n' ;;
  *ro.serialno*) echo R58M123 ;;
esac
`

test('pair over Wi-Fi: QR, waiting, connected; one device with its USB self; a local network block said; never an agent', async t => {
  const rig = await fresh(t)
  mkdirSync(join(rig.home, 'bin'), { recursive: true })
  writeFileSync(join(rig.home, 'bin', 'adb'), ADB)
  chmodSync(join(rig.home, 'bin', 'adb'), 0o755)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 's' })
  const tab = (await until(() => rig.tab(ws.id), 'its agent')).id
  await assert.rejects(rig.rpc('sim', { op: 'pair', from: { ws: ws.id, tab } }), /pair a phone over Wi-Fi/)

  const a = await rig.rpc('sim', { op: 'pair' })
  assert.equal(a.state, 'waiting')
  assert.match(a.name, /^laki-[0-9a-z]{6}$/)
  assert.match(a.code, /^\d{6}$/)
  assert.equal(a.qr, `WIFI:T:ADB;S:${a.name};P:${a.code};;`)
  writeFileSync(join(rig.home, 'code'), a.code)
  writeFileSync(join(rig.home, 'name'), a.name)
  const done = await until(async () => (r => (r.state === 'connected' || r.state === 'failed' ? r : undefined))(await rig.rpc('sim', { op: 'paired' })), 'connected', 20000)
  assert.equal(done.state, 'connected', done.why)
  assert.equal(done.serial, '192.168.1.5:37000')
  const list = await rig.rpc('sim', { op: 'list' })
  assert.deepEqual(list.devices.filter((d: any) => d.os === 'android').map((d: any) => d.id), ['android:R58M123'], 'on USB and Wi-Fi: one device')

  // macOS keeps adb off the local network: said with its fix as pairing fails, not after 10 minutes
  rmSync(join(rig.home, 'paired'))
  writeFileSync(join(rig.home, 'lan'), '')
  const b = await rig.rpc('sim', { op: 'pair' })
  writeFileSync(join(rig.home, 'name'), b.name)
  const failed = await until(async () => (r => (r.state === 'failed' ? r : undefined))(await rig.rpc('sim', { op: 'paired' })), 'failed', 20000)
  assert.match(failed.why, /Local Network/)
  assert.deepEqual(await rig.rpc('sim', { op: 'unpair' }), { state: 'none' })
})
