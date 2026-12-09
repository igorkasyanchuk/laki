// state.json's writes (stateSave.ts): a burst of saves is one write; an RPC's answer comes once what it changed is on
// disk, so a daemon killed right after it starts again with it
import assert from 'node:assert/strict'
import { chmodSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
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
