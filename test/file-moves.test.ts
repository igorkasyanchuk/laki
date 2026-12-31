// U184: rename, duplicate and delete in the Files tab (daemon/fileMoves.ts); an SSH host's: core-b.test.ts
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { copyNames } from '../src/daemon/fileMoves.ts'
import { fresh } from './helpers.ts'

test('U184: a rename never over what is there, nor out of the workspace; a copy beside it; a delete and its Undo as it was', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const f = (x: string) => join(ws.path, x)
  const call = (m: string, path: string, more: object = {}) => rig.rpc(m, { ws: ws.id, path, ...more })
  mkdirSync(f('src/lib'), { recursive: true })
  writeFileSync(f('src/a.ts'), 'a\n')
  writeFileSync(f("src/it's -b.ts"), 'b\n')
  // rename: into a folder it makes; a taken name, itself, only its case
  assert.deepEqual(await call('fileMove', 'src/a.ts', { to: 'new/deep/a2.ts' }), { path: 'new/deep/a2.ts' })
  assert.equal(readFileSync(f('new/deep/a2.ts'), 'utf8'), 'a\n')
  await assert.rejects(call('fileMove', 'new/deep/a2.ts', { to: "src/it's -b.ts" }), { message: "src/it's -b.ts is there already" })
  assert.equal(readFileSync(f("src/it's -b.ts"), 'utf8'), 'b\n', 'not written over')
  await call('fileMove', 'new/deep/a2.ts', { to: 'new/deep/A2.ts' })
  assert.match(execFileSync('ls', [f('new/deep')], { encoding: 'utf8' }), /^A2\.ts$/m)
  await assert.rejects(call('fileMove', 'new', { to: 'new/deep/in' }), /can't go inside itself/)
  await assert.rejects(call('fileMove', 'none.ts', { to: 'x.ts' }), { message: "none.ts isn't there" })
  // outside, .git, a link out: none of the three
  symlinkSync(rig.home, f('out'))
  for (const m of ['fileMove', 'fileCopy', 'fileRm']) {
    for (const path of ['../x', 'out', 'out/x', '.']) await assert.rejects(call(m, path, { to: 'y' }), /not a path inside the workspace/, `${m} ${path}`)
    for (const path of ['.git', '.GIT', 'src/.git/x']) await assert.rejects(call(m, path, { to: 'y' }), /\.git is git's own/, `${m} ${path}`)
  }
  await assert.rejects(call('fileMove', 'src', { to: '../out' }), /not a path inside/)
  // a link to a .git folder: not through it, the link itself is a file as any
  mkdirSync(f('in/.git/hooks'), { recursive: true })
  symlinkSync('in/.git', f('g'))
  await assert.rejects(call('fileMove', 'new/deep/A2.ts', { to: 'g/hooks/pre-commit' }), /\.git is git's own/)
  assert.deepEqual(await call('fileMove', 'g', { to: 'g2' }), { path: 'g2' })
  // a copy, then another
  assert.equal((await call('fileCopy', 'new/deep/A2.ts')).path, 'new/deep/A2 copy.ts')
  assert.equal((await call('fileCopy', 'new/deep/A2 copy.ts')).path, 'new/deep/A2 copy 2.ts')
  assert.equal((await call('fileCopy', 'new')).path, 'new copy')
  assert.equal(readFileSync(f('new copy/deep/A2.ts'), 'utf8'), 'a\n')
  // a folder deleted and brought back: a program, a binary, an empty folder, what git ignores, attributes that filter
  writeFileSync(f('.gitattributes'), '*.ts text eol=lf\n')
  writeFileSync(f('.gitignore'), '*.log\n')
  writeFileSync(f('src/crlf.ts'), 'a\r\nb\r\n')
  writeFileSync(f('src/lib/run.sh'), '#!/bin/sh\n')
  chmodSync(f('src/lib/run.sh'), 0o755)
  writeFileSync(f('src/x.bin'), Buffer.from([0, 255, 10, 13]))
  writeFileSync(f('src/x.log'), 'log')
  writeFileSync(f('src/key.log'), 'fake', { mode: 0o600 })
  mkdirSync(f('src/empty'))
  const { id } = await call('fileRm', 'src')
  assert.ok(!existsSync(f('src')))
  await rig.rpc('hunkRedo', { ws: ws.id, id })
  assert.equal(readFileSync(f('src/crlf.ts'), 'utf8'), 'a\r\nb\r\n', 'byte for byte')
  assert.deepEqual([...readFileSync(f('src/x.bin'))], [0, 255, 10, 13])
  assert.ok(statSync(f('src/lib/run.sh')).mode & 0o100 && !(statSync(f('src/x.log')).mode & 0o100) && existsSync(f('src/empty')))
  assert.equal(statSync(f('src/key.log')).mode & 0o077, 0, 'its owner’s alone, as it was')
  assert.equal(readFileSync(f("src/it's -b.ts"), 'utf8'), 'b\n')
  // made again meanwhile: Undo leaves it
  const one = await call('fileRm', 'src/crlf.ts')
  writeFileSync(f('src/crlf.ts'), 'mine\n')
  await assert.rejects(rig.rpc('hunkRedo', { ws: ws.id, id: one.id }), /src\/crlf\.ts is there again/)
  assert.equal(readFileSync(f('src/crlf.ts'), 'utf8'), 'mine\n')
  // one deleted while another's Undo writes its files back: its own Undo is kept
  mkdirSync(f('lots'))
  for (let i = 0; i < 120; i++) writeFileSync(f(`lots/${i}`), `${i}`)
  const lots = await call('fileRm', 'lots')
  const back = rig.rpc('hunkRedo', { ws: ws.id, id: lots.id })
  const log = await call('fileRm', 'src/x.log')
  await back
  await rig.rpc('hunkRedo', { ws: ws.id, id: log.id })
  assert.ok(existsSync(f('lots/119')) && existsSync(f('src/x.log')))
  // an Undo cut short after its first file: again, it brings the rest
  mkdirSync(f('cut'))
  for (const x of ['1', '2', '3']) writeFileSync(f(`cut/${x}`), x)
  const cut = await call('fileRm', 'cut')
  mkdirSync(f('cut'))
  writeFileSync(f('cut/1'), '1')
  await rig.rpc('hunkRedo', { ws: ws.id, id: cut.id })
  assert.deepEqual(['1', '2', '3'].map(x => readFileSync(f(`cut/${x}`), 'utf8')), ['1', '2', '3'])
  // a delete that stops half way: refused, everything there still (root deletes it all)
  if (process.getuid!() !== 0) {
    mkdirSync(f('half/locked'), { recursive: true })
    writeFileSync(f('half/a'), 'a')
    writeFileSync(f('half/locked/b'), 'b')
    chmodSync(f('half/locked'), 0o555)
    await assert.rejects(call('fileRm', 'half'), /Permission denied: nothing was deleted/)
    assert.ok(existsSync(f('half/a')) && existsSync(f('half/locked/b')))
    chmodSync(f('half/locked'), 0o755)
  }
  // no Undo: a link asks first; too much: refused
  symlinkSync('src/x.log', f('link'))
  assert.deepEqual(await call('fileRm', 'link'), { ask: "it's a link" })
  assert.ok(existsSync(f('link')))
  assert.deepEqual(await call('fileRm', 'link', { sure: true }), {})
  assert.ok(!existsSync(f('link')) && existsSync(f('src/x.log')), 'the link alone')
  mkdirSync(f('many'))
  for (let i = 0; i < 201; i++) writeFileSync(f(`many/${i}`), '')
  await assert.rejects(call('fileRm', 'many', { sure: true }), { message: 'many is over 200 files: too much for Laki, use Finder or a terminal' })
  assert.ok(existsSync(f('many/0')))
  // a folder that's no git repo: asked first
  const plain = join(rig.home, 'plain')
  mkdirSync(plain)
  writeFileSync(join(plain, 'x.txt'), 'x')
  const q = await rig.rpc('projectAdd', { path: plain, git: false })
  const w = (await rig.rpc('state')).workspaces.find((x: { project: string }) => x.project === q.id) ?? (await rig.rpc('wsNew', { project: q.id, preset: 'none' }))
  assert.deepEqual(await rig.rpc('fileRm', { ws: w.id, path: 'x.txt' }), { ask: "this folder isn't a git repo" })
  assert.ok(existsSync(join(plain, 'x.txt')))
  assert.deepEqual(await rig.rpc('fileRm', { ws: w.id, path: 'x.txt', sure: true }), {})
  assert.ok(!existsSync(join(plain, 'x.txt')))
})

test('U184: a copy’s names', () => {
  assert.deepEqual(copyNames('src/a.test.ts', 3), ['src/a.test copy.ts', 'src/a.test copy 2.ts', 'src/a.test copy 3.ts'])
  assert.deepEqual([copyNames('.env', 1), copyNames('Makefile', 1), copyNames('d/a copy 4.md', 2)], [['.env copy'], ['Makefile copy'], ['d/a copy.md', 'd/a copy 2.md']])
})
