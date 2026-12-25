// #6: a device used through Laki sleeps after Settings › Simulators' minutes unless a process names it, wakes as it's
// looked at, and a start keeps the running ones within the memory budget (the idlest of Laki's first, else who holds
// the room). Stand-ins for xcrun and ps in the test's $HOME/bin (first on PATH): the booted ones in $HOME/booted
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { totalmem } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

const script = (path: string, body: string) => (writeFileSync(path, body), chmodSync(path, 0o755))
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAwS2OUAAAAABJRU5ErkJggg=='

test('#6 simulators: one used through Laki sleeps when unused (not while a build names it), wakes as it is looked at; a start keeps within the budget', async t => {
  if (process.platform !== 'darwin') return void t.skip('simctl: macOS')
  const rig = await fresh(t, { env: { LAKI_SIM_SWEEP_MS: '150' } })
  const bin = join(rig.home, 'bin')
  mkdirSync(bin, { recursive: true })
  const booted = () => readFileSync(join(rig.home, 'booted'), 'utf8').split('\n').filter(Boolean)
  writeFileSync(join(rig.home, 'booted'), 'U-1\nU-2\nU-4\n')
  script(
    join(bin, 'xcrun'),
    `#!/bin/sh
b=$(cat "$HOME/booted")
if [ "$3" = devices ]; then printf '{"devices":{"com.apple.CoreSimulator.SimRuntime.iOS-26-0":['; s=; for u in $b; do printf '%s{"udid":"%s","name":"iPhone %s","state":"Booted"}' "$s" "$u" "$u"; s=,; done; printf ']}}\\n'; exit 0; fi
[ "$2" = boot ] && { echo "$3" >> "$HOME/booted"; exit 0; }
[ "$2" = shutdown ] && { grep -v "^$3\\$" "$HOME/booted" > "$HOME/b2.$$"; mv "$HOME/b2.$$" "$HOME/booted"; exit 0; } # a file each: two sweeps at once (150 ms apart) emptied one they shared
[ "$2" = io ] && { echo '${PNG}' | base64 -d > "$6"; exit 0; }
exit 1
`,
  )
  script(join(bin, 'ps'), '#!/bin/sh\ncat "$HOME/ps" 2>/dev/null\nexit 0\n')
  writeFileSync(join(rig.home, 'ps'), '/usr/bin/xcodebuild test -scheme App -destination id=U-1\n/Library/Developer/CoreSimulator/Devices/U-2/data/launchd_sim\n')
  await rig.rpc('settingsSet', { simSleep: 0.002, simBudget: 0 })
  await rig.rpc('sim', { op: 'frame', device: 'ios:U-1' }) // watched through Laki: its to put to sleep; U-2 never is
  await rig.rpc('sim', { op: 'frame', device: 'ios:U-4' })
  await sleep(800)
  await until(() => !booted().includes('U-4'), 'U-4 asleep: nothing names it')
  assert.deepEqual(booted(), ['U-1', 'U-2'], 'a build names U-1: awake')
  writeFileSync(join(rig.home, 'ps'), '')
  await until(() => !booted().includes('U-1'), 'U-1 asleep once nothing names it')
  assert.ok(booted().includes('U-2'), 'never used through Laki: left alone')
  const list = await rig.rpc('sim', { op: 'list' })
  assert.deepEqual(list.devices.map((d: { id: string; asleep?: boolean }) => [d.id, !!d.asleep]), [['ios:U-2', false], ['ios:U-4', true], ['ios:U-1', true]], 'each one Laki put to sleep, U-4 too as U-1 slept')
  await rig.rpc('settingsSet', { simSleep: 60 })
  await assert.rejects(rig.rpc('sim', { op: 'frame', device: 'ios:U-1' }), /Asleep · waking it up/)
  await until(() => booted().includes('U-1'), 'a look wakes it')
  await until(async () => !(await rig.rpc('sim', { op: 'list' })).devices.some((d: { id: string; asleep?: boolean }) => d.id === 'ios:U-1' && d.asleep), 'awake: no longer listed asleep')
  assert.match((await rig.rpc('sim', { op: 'frame', device: 'ios:U-1' })).frame, /^data:image\//)
  // a start past the budget: not enough room even with Laki's asleep: none put to sleep, it says who holds the room
  // (a simulator counts ~2.2 GB); room once U-1 sleeps: the idlest of Laki's goes to sleep first, then it starts
  const pctOf = (mb: number) => (mb / (totalmem() / 2 ** 20)) * 100
  await rig.rpc('settingsSet', { simBudget: pctOf(3000) })
  await assert.rejects(rig.rpc('sim', { op: 'start', device: 'ios:U-3' }), /no room for another simulator within [\d.]+% of memory: iPhone U-2 hold it/)
  assert.deepEqual(booted().sort(), ['U-1', 'U-2'], 'nothing put to sleep for nothing; U-3 not started')
  await rig.rpc('settingsSet', { simBudget: pctOf(5000) })
  await rig.rpc('sim', { op: 'start', device: 'ios:U-3' })
  assert.deepEqual(booted(), ['U-2', 'U-3'], "U-1, Laki's and idle, asleep for the room; U-3 started")
  // one Laki watched that went down without it (Simulator, Xcode) and came back up the same way: theirs, left alone
  await rig.rpc('settingsSet', { simBudget: 0 })
  await rig.rpc('sim', { op: 'frame', device: 'ios:U-3' })
  writeFileSync(join(rig.home, 'booted'), 'U-2\n')
  await sleep(600) // sweeps see it down
  await rig.rpc('settingsSet', { simSleep: 0.002 })
  writeFileSync(join(rig.home, 'booted'), 'U-2\nU-3\n')
  await sleep(800)
  assert.deepEqual(booted(), ['U-2', 'U-3'], 'back up without Laki: not put to sleep')
  // one alone over the budget (a small machine, a low setting): nobody else holds the room, so it starts; a bad name is
  // that before the budget
  writeFileSync(join(rig.home, 'booted'), '')
  await rig.rpc('settingsSet', { simBudget: pctOf(1000) })
  await assert.rejects(rig.rpc('sim', { op: 'start', device: 'avd:-x' }), /which device\?/)
  await rig.rpc('sim', { op: 'start', device: 'ios:U-5' })
  assert.deepEqual(booted(), ['U-5'], 'started alone, over the budget')
})
