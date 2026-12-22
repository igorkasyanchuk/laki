// laki open <file>[:line] and laki://ws/<id>/file (layouts.ts fileShow): a live workspace's file, by its realpath, in the
// app's preview; a path outside it, a link out of it, a folder or another workspace's file (for an agent) refused
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pageAsks, sealed, viewModes } from '../src/renderer/src/text.ts'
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

// C32: an HTML file in Files: Source first, Page a sealed frame, a line when it asks for files that don't load there
test('C32: which switch a file gets; a page that loads nothing from outside has no line; its frame has an empty sandbox', () => {
  const m = (p: string) => (v => v && [v.kind, v.shown, v.source, v.first, v.key])(viewModes(p))
  assert.deepEqual(m('docs/index.html'), ['html', 'Page', 'Source', 'raw', 'laki.html'])
  assert.deepEqual(m('OLD.HTM'), ['html', 'Page', 'Source', 'raw', 'laki.html'])
  assert.deepEqual(m('README.md'), ['md', 'Rendered', 'Raw', 'rendered', 'laki.md'])
  assert.deepEqual([m('a.tsv')?.[0], m('a.json')?.[1], m('a.ndjson')?.[1]], ['csv', 'Tree', 'Table'])
  assert.deepEqual([m('src/app.ts'), m('html'), m('a.html.erb')], [undefined, undefined, undefined])
  for (const x of ['<img src="a.png">', "<img alt='x' src='/b.png'>", '<link rel="stylesheet" href="s.css">', '<link href=s.css rel=stylesheet>', '<script src="https://x.test/a.js"></script>', '<style>body{background:url(bg.png)}</style>', '<style>@import "a.css";</style>']) assert.equal(pageAsks(x), true, x)
  for (const x of ['<h1>Hi</h1><a href="b.html">b</a>', '<img src="data:image/png;base64,AA==">', '<style>a{background:url("data:image/png;base64,AA")}</style>', '<link rel="icon" href="data:,">', '<link rel="canonical" href="https://x.test/">', '<svg fill="url(#g)"></svg>', '<script>let src = 1</script>']) assert.equal(pageAsks(x), false, x)
  const jsx = readFileSync(new URL('../src/renderer/src/SidePanel.tsx', import.meta.url), 'utf8')
  assert.match(jsx, /className="pv-page"[^>]*sandbox="" srcDoc=\{sealed\(f\.text!\)\}/)
  assert.match(sealed('<html><body>x'), /default-src 'none'/)
})
