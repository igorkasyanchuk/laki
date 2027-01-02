import assert from 'node:assert/strict'
import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { doctorRows, doctorText } from '../src/shared/types.ts'
import { STATE_V } from '../src/shared/update.ts'
import { VERSION } from '../src/shared/version.ts'
import { stopBackMark } from '../src/shared/conn.ts'
import { fresh, running, sleep, until } from './helpers.ts'

// R188: the data as it was before a new version touched it
test('R188: another version’s first start keeps one copy of the data, the newest two stay, and one brings a deleted note back', async t => {
  const rig = await fresh(t)
  const at = (...p: string[]) => join(rig.data, ...p)
  const copies = () => readdirSync(rig.data).filter(n => n.startsWith('before-')).sort()
  assert.equal(readFileSync(at('last-version'), 'utf8'), VERSION)
  assert.deepEqual(copies(), [], 'a first start: nothing to keep')
  await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { notes: true, bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Safe' })
  await rig.stop()
  mkdirSync(at('notes'), { recursive: true })
  writeFileSync(at('notes', 'mine.md'), 'keep me')
  mkdirSync(at('bots', bot.id, '.vault'), { recursive: true })
  writeFileSync(at('bots', bot.id, '.vault', 'k'), 'fake-secret')
  symlinkSync('/etc/hosts', at('notes', 'link.md'))
  mkdirSync(at('before-0.1.0.part')) // one cut short
  const update = async (from: string) => (writeFileSync(at('last-version'), from), await rig.start(), await rig.stop())
  const was = readFileSync(at('state.json'), 'utf8')
  await update('0.100.0')
  assert.deepEqual(copies(), ['before-0.100.0'])
  assert.equal(readFileSync(at('before-0.100.0', 'state.json'), 'utf8'), was, 'as it was before the start')
  assert.deepEqual([existsSync(at('before-0.100.0', 'notes', 'mine.md')), existsSync(at('before-0.100.0', 'notes', 'link.md')), existsSync(at('before-0.100.0', 'bots', bot.id)), existsSync(at('before-0.100.0', 'bots', bot.id, '.vault'))], [true, false, true, false])
  await rig.start(), await rig.stop()
  assert.deepEqual(copies(), ['before-0.100.0'], 'the same version again: none')
  await update('0.101.0')
  await update('0.102.0')
  assert.deepEqual(copies(), ['before-0.101.0', 'before-0.102.0'], 'the oldest went')
  // full: none, and the version is noted
  writeFileSync(at('test-disk-full'), '')
  await update('0.103.0')
  assert.deepEqual(copies(), ['before-0.101.0', 'before-0.102.0'])
  // back: the note deleted since is there again, today's data aside
  rmSync(at('test-disk-full')), rmSync(at('notes', 'mine.md'))
  writeFileSync(at('notes', 'new.md'), 'made since')
  await rig.start()
  assert.deepEqual((await rig.rpc('beforeCopies')).map((c: any) => c.from), ['0.102.0', '0.101.0'])
  const dry = await rig.rpc('dataRestore', { file: 'before-0.102.0', dryRun: true })
  assert.deepEqual(dry.rows.find((r: any) => r.what === 'projects'), { what: 'projects', now: 1, backup: 1 })
  // held, then given up: the next stop moves nothing
  await rig.rpc('dataRestore', { file: 'before-0.102.0', force: true, hold: true })
  await rig.rpc('restoreDrop')
  assert.ok(!readdirSync(rig.data).some(n => n.startsWith('.restore-')))
  // R257: any stop that isn't Go back's drops it: today's data
  await rig.rpc('dataRestore', { file: 'before-0.102.0', force: true, hold: true })
  await rig.stop()
  assert.deepEqual([existsSync(at('notes', 'new.md')), existsSync(at('notes', 'mine.md')), readdirSync(rig.data).some(n => /^\.restore-|^backup-before-restore-/.test(n))], [true, false, false])
  const goBack = async () => {
    await rig.rpc('dataRestore', { file: 'before-0.102.0', force: true, hold: true })
    await rig.rpc('shutdown', { back: true })
    await until(() => !existsSync(at('daemon.json')) && !existsSync(at('daemon.lock')), 'stopped, the data in')
  }
  // the swap failed: this version starts again, and today's data is back
  await rig.start()
  await goBack()
  assert.deepEqual([existsSync(at('notes', 'new.md')), existsSync(at('notes', 'mine.md')), existsSync(at('went-back.json'))], [false, true, true])
  const today = readdirSync(rig.data).filter(n => n.startsWith('backup-before-restore-')).map(n => readFileSync(at(n, 'state.json'), 'utf8'))[0]
  await rig.start()
  assert.deepEqual([existsSync(at('notes', 'new.md')), existsSync(at('notes', 'mine.md')), existsSync(at('went-back.json'))], [true, false, false])
  assert.deepEqual(readdirSync(rig.data).filter(n => /^\.restore-|^backup-before-restore-/.test(n)), [])
  assert.deepEqual((await rig.rpc('state')).bots.map((b: any) => b.name), JSON.parse(today).bots.map((b: any) => b.name))
  // it went back, was used there (its state saved) and updated again: the note is stale, nothing undone
  await goBack()
  writeFileSync(at('state.json'), readFileSync(at('state.json'), 'utf8').replace(/^\{/, '{ '))
  await rig.start()
  await rig.stop()
  assert.equal(existsSync(at('went-back.json')), false)
  assert.equal(readFileSync(at('notes', 'mine.md'), 'utf8'), 'keep me')
  assert.equal(existsSync(at('notes', 'new.md')), false)
  const aside = await until(() => readdirSync(rig.data).find(n => n.startsWith('backup-before-restore-')), 'aside')
  assert.equal(readFileSync(at(String(aside), 'notes', 'new.md'), 'utf8'), 'made since')
  assert.ok(existsSync(at('before-0.102.0', 'notes', 'mine.md')), 'the copy stays')
})

// R384: Go back's stop is one stop: a signal while it ends its terminals doesn't start another that drops the data picked; one
// that comes alone, its call not answered, has Go back's mark
test('R384: a second signal during Go back’s stop, and a signal with its mark alone: the data picked goes in; with no mark, today’s stays', async t => {
  const rig = await fresh(t)
  const at = (...p: string[]) => join(rig.data, ...p)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { notes: true })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh' })
  await until(() => rig.tab(ws.id, 'shell'), 'its shell')
  mkdirSync(at('notes'), { recursive: true })
  writeFileSync(at('notes', 'mine.md'), 'keep me')
  await rig.stop()
  writeFileSync(at('last-version'), '0.102.0')
  await rig.start()
  const held = async () => {
    rmSync(at('notes', 'mine.md'), { force: true })
    await rig.rpc('dataRestore', { file: 'before-0.102.0', force: true, hold: true })
    return rig.info().pid
  }
  const over = (pid: number) => until(() => !running(pid) && !existsSync(at('daemon.lock')), 'stopped')
  const back = () => existsSync(at('notes', 'mine.md'))
  // its shell ignores the hang-up, so the stop waits for it: the second signal comes meanwhile
  const shell = (await until(() => rig.tab(ws.id, 'shell'), 'its shell again')) as { id: string }
  await until(async () => (await rig.screen(shell.id)).includes('$'), 'its prompt')
  await rig.rpc('input', { tab: shell.id, data: "trap '' HUP; echo held; sleep 30\r" })
  await until(async () => /^held/m.test(await rig.screen(shell.id)), 'it ignores it')
  const one = await held()
  await rig.rpc('shutdown', { back: true })
  await until(() => !existsSync(at('daemon.json')), 'stopping')
  assert.ok(running(one), 'not over yet')
  process.kill(one, 'SIGTERM')
  await over(one)
  assert.equal(back(), true, 'the second signal took nothing back')
  await rig.start() // the app's swap failed: today's data again
  assert.equal(back(), false)
  const two = await held()
  stopBackMark(two, rig.data)
  process.kill(two, 'SIGTERM')
  await over(two)
  assert.deepEqual([back(), existsSync(at('stop-back'))], [true, false])
  await rig.start()
  const three = await held()
  stopBackMark(three, rig.data)
  utimesSync(at('stop-back'), 1, 1)
  process.kill(three, 'SIGTERM')
  await over(three)
  assert.equal(back(), false, 'an old mark says nothing')
})

test('R364: no copy before an update (a full disk, a copy that fails): said once with why, Back up now makes one, the doctor and Go back know; one that lands: no word', async t => {
  const rig = await fresh(t)
  const at = (...p: string[]) => join(rig.data, ...p)
  await rig.rpc('projectAdd', { path: rig.repo })
  await rig.stop()
  const update = async (from: string) => (writeFileSync(at('last-version'), from), await rig.start())
  const title = (v: string) => `No copy of your data from ${v}`
  const told = async (v: string) => {
    const app = await rig.connect()
    await sleep(400)
    return app.events.filter((e: { ev: string; title?: string }) => e.ev === 'notice' && e.title === title(v))
  }
  writeFileSync(at('test-disk-full'), '')
  await update('0.100.0')
  const said = (await until(async () => (l => (l.length ? l : undefined))(await told('0.100.0')), 'its notice'))!
  assert.equal(said.length, 1)
  const one = said[0]
  assert.equal(one.text, `The disk had 0.6 GB free as ${VERSION} started. Go back would bring back the app only.`)
  assert.deepEqual(one.choices, ['Back up now', 'Later'])
  assert.match(doctorText(doctorRows(await rig.rpc('doctor'))), /no copy of your data from before Laki .* The disk had 0\.6 GB free/)
  assert.equal((await rig.rpc('beforeMissed')).from, '0.100.0')
  await rig.rpc('settingsSet', { backupDir: join(rig.home, 'kept') })
  await rig.rpc('alertAnswer', { id: one.id, choice: 'Back up now' })
  await until(() => existsSync(join(rig.home, 'kept')) && readdirSync(join(rig.home, 'kept')).some(n => /^laki-backup-.*\.tgz$/.test(n)), 'a backup', 15000)
  // the same version again: not said again
  await rig.stop()
  await rig.start()
  assert.equal((await told('0.100.0')).filter((e: { choices?: string[] }) => e.choices?.length).length, 0)
  // a copy that fails at once: its words
  await rig.stop()
  rmSync(at('test-disk-full'))
  mkdirSync(at('notes'), { recursive: true })
  writeFileSync(at('notes', 'locked.md'), 'x', { mode: 0 })
  await update('0.101.0')
  const failed = await until(async () => (await told('0.101.0'))[0], 'its notice')
  assert.match(failed.text, /^Copying it failed: .*(EACCES|permission).*\. Go back would bring back the app only\.$/)
  // one that lands: nothing more
  await rig.stop()
  chmodSync(at('notes', 'locked.md'), 0o600)
  await update('0.102.0')
  assert.equal(await rig.rpc('beforeMissed'), null)
  assert.equal((await told('0.102.0')).length, 0)
  assert.ok(existsSync(at('before-0.102.0')))
})

test('R257: a copy too slow to make before the update says it was made after it, by whom and in which format', async t => {
  const rig = await fresh(t)
  await rig.stop()
  writeFileSync(join(rig.data, 'last-version'), '0.100.0')
  rig.env.LAKI_BEFORE_MS = '-1'
  await rig.start()
  const c = await until(async () => (await rig.rpc('beforeCopies')).find((x: any) => x.late), 'made once it was up') as any
  assert.deepEqual([c.name, c.from, c.tgz, c.stateV], ['before-0.100.0', '0.100.0', true, STATE_V])
})

test('R256: laki restore of a copy, all of it in one go: a caller that left meanwhile is heard before anything goes in', async t => {
  const rig = await fresh(t, { env: { LAKI_TEST_BUSY: 'dataRestore' } }) // 3 s with the event loop held, as a big copy does
  const { pid, port } = rig.info()
  const copy = join(rig.data, 'before-0.1.0')
  await until(() => existsSync(join(rig.data, 'state.json')), 'its state')
  mkdirSync(copy)
  copyFileSync(join(rig.data, 'state.json'), join(copy, 'state.json'))
  writeFileSync(join(copy, 'manifest.json'), JSON.stringify({ laki: '0.1.0', stateV: STATE_V, made: Date.now() }))
  const stop = new AbortController()
  const asked = fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${rig.app}`, connection: 'close' }, body: JSON.stringify({ method: 'dataRestore', params: { file: 'before-0.1.0' } }), signal: stop.signal }).catch(() => 'left')
  await sleep(1000)
  stop.abort()
  assert.equal(await asked, 'left')
  await until(() => /whoever asked left before it was read: nothing changed/.test(rig.out), 'heard')
  await sleep(400)
  assert.equal(rig.info().pid, pid, 'no restart')
  assert.deepEqual(readdirSync(rig.data).filter(n => /^\.restore-|^backup-before-restore-/.test(n)), [])
})
