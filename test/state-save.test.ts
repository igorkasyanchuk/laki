// state.json's writes (stateSave.ts): a burst of saves is one write; an RPC's answer comes once what it changed is on
// disk, so a daemon killed right after it starts again with it
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { rescueLook } from '../src/daemon/stateSave.ts'
import { fresh, running, until } from './helpers.ts'

test('100 saves in a row are at most 2 writes; a change an RPC answered is there after a kill -9', async t => {
  const rig = await fresh(t)
  assert.ok((await rig.rpc('saveBurst', { n: 100 })) <= 2)
  assert.equal(await rig.rpc('saveBurst', { n: 1 }), 1, 'one alone is written too')
  await rig.rpc('settingsSet', { nextPrompt: true })
  assert.equal(JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).settings.nextPrompt, true, 'on disk as it answered')
  const { pid } = rig.info()
  process.kill(pid, 'SIGKILL')
  await until(() => !running(pid), 'killed')
  await rig.start()
  assert.equal((await rig.rpc('state')).settings.nextPrompt, true)
})

test("P0: a write that fails (a read-only folder) answers, says why in the view, keeps the change in memory; Retry save writes it once it can", async t => {
  const rig = await fresh(t)
  const disk = () => (f => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {}))(join(rig.data, 'state.json'))
  chmodSync(rig.data, 0o500) // state.json's folder read-only: its temp file can't be made (EACCES)
  try {
    await rig.rpc('settingsSet', { nextPrompt: true }) // its answer still comes
    const err = (await rig.rpc('state')).saveErr
    assert.equal(err?.code, 'EACCES', JSON.stringify(err))
    assert.notEqual(disk().settings?.nextPrompt, true, 'not on disk')
    const r = await rig.rpc('saveRetry')
    assert.deepEqual([r.saved, r.error?.code], [false, 'EACCES'])
  } finally {
    chmodSync(rig.data, 0o700) // before the rig stops: its stop writes there
  }
  assert.equal((await rig.rpc('saveRetry')).saved, true)
  assert.equal((await rig.rpc('state')).saveErr, undefined)
  assert.equal(disk().settings?.nextPrompt, true, 'on disk now')
})

test('R6: rescueLook: the newest readable dump written after state.json; one found before kept until answered; the rest left alone', t => {
  const d = mkdtempSync(join(tmpdir(), 'laki-rescue-'))
  t.after(() => rmSync(d, { recursive: true, force: true }))
  const put = (name: string, text: string, at: number) => (writeFileSync(join(d, name), text), utimesSync(join(d, name), at, at))
  const ok = JSON.stringify({ v: 2, projects: [], workspaces: [], tabs: [] })
  assert.equal(rescueLook(undefined, d), undefined, 'none')
  put('state.json', ok, 1000)
  put('state.json.unsaved-1.json', ok, 900) // from before the last save
  put('state.json.unsaved-x.json', ok, 2000) // not one of Laki's names
  assert.equal(rescueLook(undefined, d), undefined)
  put('state.json.unsaved-2.json', ok, 1100)
  put('state.json.unsaved-3.json', '{"projects": [', 1200) // cut short
  put('state.json.unsaved-4.json', '[]', 1300)
  put('state.json.unsaved-5.json', JSON.stringify({ v: 99, projects: [], workspaces: [], tabs: [] }), 1400) // a newer Laki's
  assert.deepEqual(rescueLook(undefined, d), { file: 'state.json.unsaved-2.json', at: 1100e3 })
  put('state.json', ok, 1500) // saved since: still offered, not answered yet; another one isn't found
  assert.deepEqual(rescueLook({ file: 'state.json.unsaved-2.json', at: 1100e3 }, d), { file: 'state.json.unsaved-2.json', at: 1100e3 })
  assert.equal(rescueLook(undefined, d), undefined)
  rmSync(join(d, 'state.json.unsaved-2.json'))
  assert.equal(rescueLook({ file: 'state.json.unsaved-2.json', at: 1100e3 }, d), undefined, 'deleted by hand')
})

test("R6: what a stop couldn't save is offered at the next start, never loaded unasked; put back, or discarded; the user's alone", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const from = { ws: ws.id, tab: (await until(() => rig.tab(ws.id))).id }
  const flag = join(rig.data, 'test-disk-full')
  const dumps = () => readdirSync(rig.data).filter(f => f.startsWith('state.json.unsaved-'))
  const full = async (n: number) => {
    writeFileSync(flag, '')
    await rig.rpc('settingsSet', { prScan: n })
    await rig.stop()
    rmSync(flag)
    await rig.start()
  }
  await full(7)
  const v = await rig.rpc('state')
  assert.notEqual(v.settings.prScan, 7, 'the last save loaded')
  assert.deepEqual([v.unsavedRescue.file], dumps())
  await assert.rejects(rig.rpc('stateRescue', { do: 'restore', from }), /an agent can't put back or discard/)
  await assert.rejects(rig.rpc('stateRescue', { do: 'keep' }), /restore or discard/)
  // not answered: offered at the start after too, state.json saved since
  await rig.rpc('settingsSet', { nextPrompt: true })
  await rig.stop()
  await rig.start()
  assert.equal((await rig.rpc('state')).unsavedRescue.file, dumps()[0])
  const { aside } = await rig.rpc('stateRescue', { do: 'restore', force: true })
  await until(() => !existsSync(join(rig.data, 'daemon.lock')), 'moved in and the daemon gone')
  await rig.stop()
  await rig.start()
  const back = await rig.rpc('state')
  assert.deepEqual([back.settings.prScan, back.settings.nextPrompt, back.unsavedRescue], [7, undefined, undefined])
  assert.ok(back.workspaces.some((w: any) => w.id === ws.id))
  assert.deepEqual(dumps(), [])
  assert.equal(JSON.parse(readFileSync(join(aside, 'state.json'), 'utf8')).settings.nextPrompt, true, 'what was there, aside')
  // discarded: the file gone, what's loaded stays
  await full(9)
  const [dump] = dumps()
  assert.deepEqual(await rig.rpc('stateRescue', { do: 'discard' }), { discarded: dump })
  assert.deepEqual([dumps(), (await rig.rpc('state')).unsavedRescue, (await rig.rpc('state')).settings.prScan], [[], undefined, 7])
  await assert.rejects(rig.rpc('stateRescue', { do: 'discard' }), /no unsaved state/)
})
