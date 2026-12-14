// Settings › General › Sync (settingsSync.ts): a git repo of yours as the meeting point of two Macs' settings, workflows
// and extensions. The other Mac here: a clone of a bare repo that commits and pushes. Connect (an empty repo gets this
// Mac's), Sync now brings theirs in, a conflict waits (Undo the pull, or Finish once fixed), a secret stops the commit
// until sent anyway, this Mac's own settings never leave it; the user's alone (gates-snapshot)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fresh } from './helpers.ts'

const sh = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=Other', '-c', 'user.email=other@example.com', ...args], { cwd, encoding: 'utf8' })

test('sync: connect, bring in, a conflict undone then finished, a secret stopped, local settings kept here', async t => {
  const rig = await fresh(t)
  const root = mkdtempSync(join(rig.home, 'sync-'))
  const bare = join(root, 'settings.git')
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', bare])
  await rig.rpc('settingsSet', { fontSize: 15, storageDir: '/Volumes/here-only' })
  mkdirSync(join(rig.data, 'workflows'), { recursive: true })
  writeFileSync(join(rig.data, 'workflows', 'ship.md'), '# Ship\n')
  mkdirSync(join(rig.data, 'widgets', 'clock'), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', 'clock', 'old.txt'), 'old\n')
  writeFileSync(join(rig.data, 'widgets', 'clock', 'keep.txt'), 'keep\n')
  // connect to an empty repo: this Mac's go up, its own (storageDir) stay here
  const r = await rig.rpc('syncSetup', { repo: bare })
  assert.equal(r.repo, bare)
  const other = join(root, 'other')
  sh(root, 'clone', '-q', bare, other)
  const theirs = () => JSON.parse(readFileSync(join(other, 'settings.json'), 'utf8'))
  assert.equal(theirs().fontSize, 15)
  assert.equal(theirs().storageDir, undefined, "this Mac's own stays here")
  assert.ok(existsSync(join(other, 'workflows', 'ship.md')))
  // the other Mac changes a setting and adds a workflow: status says so, Sync now brings them in
  const edit = (f: (s: any) => void, msg: string) => {
    sh(other, 'pull', '-q')
    const s = theirs()
    f(s)
    writeFileSync(join(other, 'settings.json'), `${JSON.stringify(s, null, 2)}\n`)
    sh(other, 'add', '-A')
    sh(other, 'commit', '-qm', msg)
    sh(other, 'push', '-q')
  }
  writeFileSync(join(other, 'workflows', 'review.md'), '# Review\n')
  sh(other, 'rm', '-q', 'widgets/clock/old.txt') // a file gone inside an extension's folder: gone here too
  edit(s => (s.fontSize = 17), 'bigger')
  assert.equal((await rig.rpc('syncStatus', { fetch: true })).theirs, true)
  await rig.rpc('syncRun', {})
  assert.equal((await rig.rpc('state')).settings?.fontSize, 17)
  assert.ok(existsSync(join(rig.data, 'workflows', 'review.md')), 'their workflow here')
  assert.ok(!existsSync(join(rig.data, 'widgets', 'clock', 'old.txt')), 'their deletion inside a folder here')
  assert.ok(existsSync(join(rig.data, 'widgets', 'clock', 'keep.txt')))
  // both change one setting: a conflict waits; Undo the pull leaves this Mac's
  await rig.rpc('settingsSet', { fontSize: 18 })
  edit(s => (s.fontSize = 19), 'even bigger')
  const c = await rig.rpc('syncRun', {})
  assert.deepEqual(c.conflicts, ['settings.json'])
  await assert.rejects(rig.rpc('syncRun', {}), /A conflict waits/)
  await rig.rpc('syncResolve', { undo: true })
  assert.equal((await rig.rpc('state')).settings?.fontSize, 18)
  // again, then fixed in the clone (as an agent would) and finished: theirs read in, the merge pushed
  const c2 = await rig.rpc('syncRun', {})
  assert.deepEqual(c2.conflicts, ['settings.json'])
  await assert.rejects(rig.rpc('syncResolve', {}), /Still marked: settings.json/)
  const f = join(c2.dir, 'settings.json')
  writeFileSync(f, readFileSync(f, 'utf8').replace(/<<<<<<< .*\n.*\n=======\n(.*)\n>>>>>>> .*\n/, '$1\n'))
  await rig.rpc('syncResolve', {})
  assert.equal((await rig.rpc('state')).settings?.fontSize, 19)
  sh(other, 'pull', '-q')
  assert.equal(theirs().fontSize, 19)
  // a value that looks like a secret: stopped before the commit, named by its file and kind; sent anyway on the second ask
  await rig.rpc('settingsSet', { branchPrefix: `ghp_${'a1B2'.repeat(9)}` })
  const s = await rig.rpc('syncRun', {})
  assert.deepEqual(s.secrets, [{ file: 'settings.json', kind: 'GitHub token' }])
  assert.equal(sh(other, 'ls-remote', bare, 'main').split('\t')[0], sh(other, 'rev-parse', 'HEAD').trim(), 'nothing pushed')
  await rig.rpc('syncRun', { send: true })
  sh(other, 'pull', '-q')
  assert.match(theirs().branchPrefix, /^ghp_/)
  // Stop syncing: the clone gone, the repo keeps what it has
  await rig.rpc('syncStop', {})
  assert.equal((await rig.rpc('syncStatus', {})).repo, undefined)
  assert.ok(!existsSync(c2.dir))
  // the first connect where both sides have settings asks; Use the repository's takes its, Merge both merges as a sync does
  await rig.rpc('settingsSet', { fontSize: 20 })
  assert.equal((await rig.rpc('syncSetup', { repo: bare })).ask, true)
  await rig.rpc('syncStop', {})
  await rig.rpc('syncSetup', { repo: bare, first: 'theirs' })
  assert.equal((await rig.rpc('state')).settings?.fontSize, 19)
  await rig.rpc('syncStop', {})
  await rig.rpc('settingsSet', { fontSize: 21 })
  // the first merge checks for secrets too (the token sent above is still here): not connected, unless sent anyway
  await assert.rejects(rig.rpc('syncSetup', { repo: bare, first: 'merge' }), /This looks like a secret: GitHub token in settings.json/)
  assert.equal((await rig.rpc('syncStatus', {})).repo, undefined)
  assert.deepEqual((await rig.rpc('syncSetup', { repo: bare, first: 'merge', send: true })).conflicts, ['settings.json'])
  await rig.rpc('syncResolve', { undo: true })
  assert.equal((await rig.rpc('state')).settings?.fontSize, 21, 'undone: as it was here')
  assert.equal((await rig.rpc('syncStatus', {})).repo, undefined, "the first merge undone: no common base, so not syncing (a Sync now would put this Mac's over the repo's)")
})
