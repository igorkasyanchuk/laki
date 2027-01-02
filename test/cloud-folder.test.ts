// R381: a project in a folder a cloud service syncs: whose it is, by its real path; said as it's added, never refused
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, realpathSync, symlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { syncedBy } from '../src/shared/cloudFolder.ts'
import { doctorRows } from '../src/shared/types.ts'
import { fresh } from './helpers.ts'

test('R381 syncedBy: iCloud Drive, CloudStorage by its provider, ~/Dropbox; nothing else', () => {
  const at = (p: string) => syncedBy(`/Users/demo/${p}`, '/Users/demo/')
  assert.deepEqual(
    ['Library/Mobile Documents/com~apple~CloudDocs/shop', 'Library/CloudStorage/Dropbox/shop', 'Library/CloudStorage/GoogleDrive-you@example.com/My Drive/shop', 'Library/CloudStorage/OneDrive-Work/shop', 'Library/CloudStorage/Box-Box/shop', 'Dropbox/shop', 'Dropbox (Work)/shop'].map(at),
    ['iCloud Drive', 'Dropbox', 'Google Drive', 'OneDrive', 'Box', 'Dropbox', 'Dropbox'],
  )
  assert.deepEqual(['code/shop', 'Library/CloudStorage', 'Library/Application Support/x', 'Dropbox-notes/shop', 'code/Dropbox/shop'].map(at), Array(5).fill(undefined))
  assert.equal(syncedBy('/Users/demo2/Dropbox/shop', '/Users/demo'), undefined, 'another home')
})

test('R381: added with ask, a synced folder only says so; without it, added and said; a link into one too; laki doctor lists it', async t => {
  const rig = await fresh(t)
  const inside = join(rig.home, 'Library', 'CloudStorage', 'Dropbox', 'shop')
  mkdirSync(dirname(inside), { recursive: true })
  cpSync(rig.repo, inside, { recursive: true })
  const link = join(rig.home, 'shop-link')
  symlinkSync(inside, link)
  const projects = async () => (await rig.rpc('state')).projects.filter((p: any) => !p.kind).map((p: any) => p.path)
  assert.deepEqual(await rig.rpc('projectAdd', { path: link, ask: true, untrusted: true /* the rig's: nothing to trust */ }), { syncedBy: 'Dropbox' })
  assert.deepEqual(await projects(), [])
  assert.equal((await rig.rpc('doctor')).synced, undefined)
  const made = await rig.rpc('projectAdd', { path: link })
  assert.deepEqual([made.path, made.syncedBy], [realpathSync(inside), 'Dropbox'])
  assert.equal((await rig.rpc('projectAdd', { path: inside, ask: true })).id, made.id, 'one you have: not asked about again')
  assert.equal((await rig.rpc('state')).projects.find((p: any) => p.id === made.id).syncedBy, undefined, 'not kept')
  const d = await rig.rpc('doctor')
  assert.deepEqual(d.synced, [{ project: 'shop', by: 'Dropbox' }])
  assert.ok(doctorRows(d).some(([m, what]) => m === '●' && /^shop is in a folder Dropbox syncs/.test(what)))
  const other = await rig.rpc('projectAdd', { path: rig.repo, ask: true })
  assert.deepEqual([!!other.id, other.syncedBy], [true, undefined])
  const said = await rig.cli('project', 'add', inside)
  assert.match(said.err, /this folder is synced by Dropbox\. Syncing can rename or remove files git needs/)
})

test('R381: a Terminals row, whose project is your home folder, is no synced project you have: a folder in it is asked about', async t => {
  const rig = await fresh(t)
  await rig.stop()
  rig.env.HOME = realpathSync(rig.home) // as yours is: no link (the rig's /tmp is one)
  await rig.start()
  const inside = join(rig.home, 'Library', 'CloudStorage', 'Dropbox', 'shop')
  mkdirSync(dirname(inside), { recursive: true })
  cpSync(rig.repo, inside, { recursive: true })
  await rig.rpc('quickNew', { kind: 'shells' })
  assert.equal((await rig.rpc('state')).projects.find((p: any) => p.kind === 'shells').path, rig.env.HOME)
  assert.deepEqual(await rig.rpc('projectAdd', { path: inside, ask: true, untrusted: true }), { syncedBy: 'Dropbox' })
})
