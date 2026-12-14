// laki open <file>[:line] and laki://ws/<id>/file (layouts.ts fileShow): a live workspace's file, by its realpath, in the
// app's preview; a path outside it, a link out of it, a folder or another workspace's file (for an agent) refused
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fresh } from './helpers.ts'

test('fileShow: a workspace file at a line, by relative or full path; outside, a link out, a folder, another workspace refused', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const one = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'one' })
  const two = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'two' })
  const pathOf = async (id: string): Promise<string> => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id).path
  const [a, b] = [await pathOf(one.id), await pathOf(two.id)]
  mkdirSync(join(a, 'src'), { recursive: true })
  writeFileSync(join(a, 'src', 'app.ts'), 'one\ntwo\n')
  writeFileSync(join(rig.home, 'outside.txt'), 'x')
  symlinkSync(join(rig.home, 'outside.txt'), join(a, 'out.txt'))
  writeFileSync(join(b, 'b.txt'), 'b')

  assert.deepEqual(await rig.rpc('fileShow', { ws: one.id, path: 'src/app.ts', line: 2 }), { ws: one.id, path: 'src/app.ts', line: 2 })
  assert.deepEqual(await rig.rpc('fileShow', { path: join(realpathSync(a), 'src/app.ts') }), { ws: one.id, path: 'src/app.ts' }, 'a full path: the live workspace that holds it')
  assert.deepEqual(await rig.rpc('fileShow', { path: join(b, 'b.txt'), line: 0 }), { ws: two.id, path: 'b.txt' }, 'no line below 1')
  for (const [path, err] of [['../outside.txt', /not there|not a file of/], ['out.txt', /not a file of/], ['src', /a folder/], ['gone.ts', /not there/], [join(rig.home, 'outside.txt'), /not a file of one/]] as const)
    await assert.rejects(rig.rpc('fileShow', { ws: one.id, path }), err, path)
  await assert.rejects(rig.rpc('fileShow', { path: 'src/app.ts' }), /a full path/)
  await assert.rejects(rig.rpc('fileShow', { path: join(rig.home, 'outside.txt') }), /not a file of a live workspace/)
  // an agent: its own workspace's only, whatever ws it names
  const from = { ws: two.id, tab: (await rig.rpc('state')).tabs.find((x: any) => x.workspace === two.id).id } // a shell's: its own workspace too
  await assert.rejects(rig.rpc('fileShow', { path: join(a, 'src/app.ts'), from }), /not a file of two/)
  assert.deepEqual(await rig.rpc('fileShow', { ws: one.id, path: 'b.txt', from }), { ws: two.id, path: 'b.txt' })
  // archived: none of its files
  await rig.rpc('wsArchive', { id: two.id })
  await assert.rejects(rig.rpc('fileShow', { ws: two.id, path: 'b.txt' }), /not there|not a file of/)
})
