import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

test("C5: a deleted workspace's artifacts are kept, listed, opened and deleted; Also delete and the setting's off drop them", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const made = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name })
    const at = await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)?.storage, 'its storage folder')
    mkdirSync(join(at, 'shots'), { recursive: true })
    writeFileSync(join(at, 'report.md'), '# Done')
    writeFileSync(join(at, 'shots/login.png'), 'png')
    return { ...ws, storage: at as string }
  }
  const one = await made('login page')
  await rig.rpc('wsRm', { id: one.id })
  assert.ok(!existsSync(one.storage), 'moved out')
  let kept = await rig.rpc('keptList')
  assert.equal(kept.length, 1)
  assert.deepEqual([kept[0].id, kept[0].name, kept[0].project, kept[0].n, kept[0].files.map((f: any) => f.path).sort()], [one.id, one.name ?? one.id, p.id, 2, ['report.md', 'shots/login.png']])
  assert.equal(readFileSync(join(kept[0].path, 'report.md'), 'utf8'), '# Done')
  // Recording mode: a private project's are none
  await rig.rpc('projectSet', { id: p.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  assert.deepEqual(await rig.rpc('keptList'), [])
  await rig.rpc('settingsSet', { recording: false })
  assert.equal((await rig.rpc('keptList')).length, 1)
  await rig.rpc('projectSet', { id: p.id, private: false })
  // open a file (macOS's open, the fake's log), or its folder; nothing outside it
  await rig.rpc('keptOpen', { dir: kept[0].dir, file: 'report.md' })
  await rig.rpc('keptOpen', { dir: kept[0].dir })
  const opened = readFileSync(join(rig.home, 'fake.log'), 'utf8').split('\n').filter(l => l.startsWith('open '))
  assert.ok(opened.includes(`open ${join(kept[0].path, 'report.md')}`) && opened.includes(`open ${kept[0].path}`), opened.join('\n'))
  await assert.rejects(rig.rpc('keptOpen', { dir: kept[0].dir, file: '../../state.json' }), /which file/)
  await assert.rejects(rig.rpc('keptOpen', { dir: '..' }), /no kept artifacts/)
  // ＋ › Artifacts… (artifactPick): the asking workspace's first, then the other live ones', then the kept ones; their
  // paths; the user's only
  const here = await made('here')
  const other = await made('other')
  writeFileSync(join(other.storage, 'newer.md'), 'newer')
  mkdirSync(join(other.storage, 'proof'), { recursive: true })
  writeFileSync(join(other.storage, 'proof', 'after.png'), 'x') // the Done check's: not the agent's, left out
  const pick = await rig.rpc('artifactPick', { ws: here.id })
  assert.deepEqual(pick.map((a: any) => a.where), ['here', 'here', 'other', 'other', 'other', 'deleted', 'deleted'])
  assert.equal(pick[0].path, join(here.storage, pick[0].name))
  assert.equal(pick[2].name, 'newer.md', 'newest first')
  assert.ok(pick.filter((a: any) => a.where === 'deleted').every((a: any) => a.path.startsWith(kept[0].path) && a.from === (one.name ?? one.id)))
  const ag = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await rig.tab(ag.id)
  await assert.rejects(rig.rpc('artifactPick', { ws: ag.id, from: { tab: tab.id } }), /list every workspace's artifacts/) // an agent's: no
  await rig.rpc('wsRm', { id: ag.id, dropArtifacts: true })
  await rig.rpc('wsRm', { id: here.id, dropArtifacts: true })
  await rig.rpc('wsRm', { id: other.id, dropArtifacts: true })

  // Also delete its artifacts: gone with it
  const two = await made('two')
  await rig.rpc('wsRm', { id: two.id, dropArtifacts: true })
  await until(() => !existsSync(two.storage), 'its storage deleted')
  assert.equal((await rig.rpc('keptList')).length, 1)
  // the setting off: deleted as before
  await rig.rpc('settingsSet', { keepStorage: false })
  const three = await made('three')
  await rig.rpc('wsRm', { id: three.id })
  await until(() => !existsSync(three.storage), 'its storage deleted')
  assert.equal((await rig.rpc('keptList')).length, 1)
  await rig.rpc('settingsSet', { keepStorage: true })

  // an archive deleted by its age keeps them too
  const four = await made('four')
  await rig.rpc('wsArchive', { id: four.id, force: true })
  await rig.rpc('settingsSet', { archivedDays: 1 })
  const now = Date.now() + 3 * 86400e3
  await rig.rpc('archivedTidy', { now })
  await rig.rpc('archivedTidy', { now: now + 2 * 86400e3 })
  await until(async () => (await rig.rpc('keptList')).some((k: any) => k.id === four.id), 'kept as its archive is deleted')

  // Delete one, then all
  kept = await rig.rpc('keptList')
  await rig.rpc('keptRm', { dir: kept[0].dir })
  assert.equal((await rig.rpc('keptList')).length, kept.length - 1)
  await rig.rpc('keptRm', { all: true })
  assert.deepEqual(await rig.rpc('keptList'), [])

  // R120: they can't be moved (storageDir on a volume that isn't there): left where they are, said in a notice and the
  // log; Also delete its artifacts deletes them all the same
  const [five, six] = [await made('five'), await made('six')]
  writeFileSync(join(rig.home, 'plain'), 'a file, no folder')
  await rig.rpc('settingsSet', { storageDir: join(rig.home, 'plain', 'storage') })
  const app = await rig.connect()
  t.after(() => app.close())
  await rig.rpc('wsRm', { id: five.id })
  assert.equal(readFileSync(join(five.storage, 'report.md'), 'utf8'), '# Done')
  await until(() => app.events.some(e => e.ev === 'notice' && e.text.includes(five.storage)), 'said where they are')
  assert.match(rig.out, new RegExp(`${five.id}: its artifacts couldn't be moved .*: left in `))
  await rig.rpc('wsRm', { id: six.id, dropArtifacts: true })
  await until(() => !existsSync(six.storage), 'its storage deleted')
})

test("R142: a storage folder that can't be read is never taken for an empty one: left where it is, and said; one never made isn't", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const app = await rig.connect()
  t.after(() => app.close())
  const made = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name })
    const at: string = await until(async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)?.storage, 'its storage folder')
    writeFileSync(join(at, 'report.md'), '# Done')
    return { id: ws.id as string, at }
  }
  const said = (at: string) => app.events.some(e => e.ev === 'notice' && e.text.includes(at))
  // its root isn't there now (a volume unplugged)
  const one = await made('one')
  const root = dirname(one.at)
  renameSync(root, `${root}-away`)
  await rig.rpc('wsRm', { id: one.id })
  await until(() => said(one.at), 'said where it is')
  assert.ok(!existsSync(root), 'no new root made in its place')
  renameSync(`${root}-away`, root)
  assert.equal(readFileSync(join(one.at, 'report.md'), 'utf8'), '# Done')
  // never made: nothing to say
  const none = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'none' })
  await rig.rpc('wsRm', { id: none.id })
  assert.equal(app.events.filter(e => e.ev === 'notice' && /not moved|couldn't be moved/.test(`${e.title} ${e.text}`)).length, 1)
  // one that can't be listed (root reads any)
  if (process.getuid?.() === 0) return
  const two = await made('two')
  chmodSync(two.at, 0)
  t.after(() => existsSync(two.at) && chmodSync(two.at, 0o700))
  await rig.rpc('wsRm', { id: two.id })
  await until(() => said(two.at), 'said where it is')
  chmodSync(two.at, 0o700)
  assert.equal(readFileSync(join(two.at, 'report.md'), 'utf8'), '# Done')
})
