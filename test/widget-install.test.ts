// F300: an extension from Git or a bundle: in Laki's folder, off and guarded, its origin kept; an update turns it off and the
// next look says what changed; an export has no secrets, .git or settings; nothing that links out of its folder gets in
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { gzipSync } from 'node:zlib'
import { fresh, until } from './helpers.ts'

const MANIFEST = { name: 'Triage', fetch: 'sh fetch.sh', ui: { type: 'text', value: 'n={{n}}' }, sample: { n: 0 }, config: { api_key: { type: 'secret', default: 'fake-default-secret' } } }

async function world(t: Parameters<typeof fresh>[0]) {
  const rig = await fresh(t)
  const repo = join(rig.home, 'laki-triage')
  const at = (...p: string[]) => join(repo, 'ext', ...p)
  const git = (...a: string[]) => execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.test', ...a], { env: rig.env, encoding: 'utf8', stdio: 'pipe' }).trim()
  mkdirSync(at('lib'), { recursive: true })
  git('init', '-q', '-b', 'main')
  const commit = () => (git('add', '-A'), git('commit', '-qm', 'x'), git('rev-parse', 'HEAD'))
  writeFileSync(at('widget.json'), JSON.stringify(MANIFEST))
  writeFileSync(at('fetch.sh'), 'echo \'{"n": 1}\'\n')
  writeFileSync(at('lib', 'x.txt'), 'one\n')
  writeFileSync(join(repo, 'README.md'), 'not the extension\n')
  const first = commit()
  const url = `file://${repo}`
  const find = async (id: string) => (await rig.rpc('state')).widgets.find((w: { id: string }) => w.id === id)
  const turnOn = async (id: string) => rig.rpc('widgetSet', { id, on: true, seen: (await rig.rpc('widgetWhat', { id })).hash })
  return { rig, repo, at, git, commit, url, first, find, turnOn, ext: (id: string, ...p: string[]) => join(rig.data, 'widgets', id, ...p) }
}

test('F300: installed from Git: its folder alone, off till a look, its origin kept; an update turns it off, with what changed; its settings stay', async t => {
  const { rig, at, url, first, commit, find, turnOn, ext } = await world(t)
  const r = await rig.rpc('widgetInstall', { source: `${url}#main:ext` })
  assert.deepEqual([r.id, r.commit], ['ext', first])
  assert.deepEqual(readdirSync(ext('ext')).sort(), ['fetch.sh', 'lib', 'widget.json'], 'no .git, nothing beside it')
  const w = await find('ext')
  assert.deepEqual([w.on, w.origin], [false, { from: `${url}#main:ext`, git: true, commit: first }])
  // guarded: never on, nor run once, without a look
  await assert.rejects(rig.rpc('widgetSet', { id: 'ext', on: true }), /was installed from .*look at what it runs first/)
  assert.match((await rig.rpc('widgetRun', { id: 'ext', once: true })).error, /look at what it runs/)
  assert.match((await rig.rpc('widgetWhat', { id: 'ext' })).text, /sh fetch\.sh[\s\S]*echo '\{"n": 1\}'/)
  await rig.rpc('widgetSet', { id: 'ext', config: { api_key: 'fake-mine' } })
  await turnOn('ext')
  await until(async () => /n=1/.test(await rig.rpc('widgetRender', { id: 'ext' })), 'it runs')
  // the same again: said, not twice
  await assert.rejects(rig.rpc('widgetInstall', { source: `${url}:ext` }), /installed already, as ext/)
  assert.deepEqual(await rig.rpc('widgetUpdate', { id: 'ext' }), { id: 'ext', updated: false, commit: first })
  assert.equal((await find('ext')).on, true)
  // a new version: off, its diff first, Undo has the old one; your settings are still there
  writeFileSync(at('fetch.sh'), 'echo \'{"n": 2}\'\n')
  rmSync(at('lib'), { recursive: true })
  const second = commit()
  const u = await rig.rpc('widgetUpdate', { id: 'ext' })
  assert.deepEqual([u.updated, u.commit, u.off], [true, second, true])
  const now = await find('ext')
  assert.deepEqual([now.on, now.changed, now.origin.commit, now.history.length], [false, true, second, 1])
  assert.deepEqual(readdirSync(ext('ext')).sort(), ['fetch.sh', 'widget.json'])
  const what = await rig.rpc('widgetWhat', { id: 'ext' })
  assert.deepEqual(what.since.files.map((f: { name: string; state: string }) => [f.name, f.state]), [['fetch.sh', 'changed'], ['lib/x.txt', 'removed']])
  assert.match(what.since.files[0].diff, /-echo '\{"n": 1\}'\n\+echo '\{"n": 2\}'/)
  await turnOn('ext')
  await until(async () => /n=2/.test(await rig.rpc('widgetRender', { id: 'ext' })), 'the new one runs')
  assert.equal((await find('ext')).options.find((o: { key: string }) => o.key === 'api_key').set, true)
  // a restart knows it still
  await rig.stop(), await rig.start()
  assert.deepEqual([(await find('ext')).on, (await find('ext')).origin.git], [true, true])
  // an agent's: none of the three; the CLI is the same door
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'a' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  for (const [m, a] of [['widgetInstall', { source: url }], ['widgetUpdate', { id: 'ext' }], ['widgetExport', { id: 'ext' }]] as const) await assert.rejects(rig.rpc(m, { ...a, from: { ws: ws.id, tab: tab.id } }), /the user does/, m)
  const cli = await rig.cli('widget', 'update', '--all')
  assert.match(cli.out, /^ext: up to date/)
})

test('F300: a bundle: exported with no secret, .git or what it writes, installed off on the other side; a leaked secret is refused', async t => {
  const { rig, url, at, commit, turnOn, ext, find } = await world(t)
  writeFileSync(at('widget.json'), JSON.stringify({ ...MANIFEST, state: ['cache.json'] }))
  commit()
  await rig.rpc('widgetInstall', { source: `${url}:ext`, id: 'mine' })
  await rig.rpc('widgetSet', { id: 'mine', config: { api_key: 'fake-mine-secret' } })
  await turnOn('mine')
  writeFileSync(ext('mine', 'cache.json'), '{}')
  writeFileSync(ext('mine', '.env'), 'X=1')
  mkdirSync(join(rig.env.HOME!, 'Downloads'), { recursive: true })
  const r = await rig.rpc('widgetExport', { id: 'mine' })
  assert.equal(r.path, join(rig.env.HOME!, 'Downloads', 'mine.laki-ext.tgz'))
  const names = execFileSync('tar', ['-tzf', r.path], { encoding: 'utf8' }).split('\n').filter(n => n && !n.endsWith('/')).sort()
  assert.deepEqual(names, ['./fetch.sh', './lib/x.txt', './widget.json'])
  const json = execFileSync('tar', ['-xzOf', r.path, './widget.json'], { encoding: 'utf8' })
  assert.doesNotMatch(json, /secret"?:|fake-/, "no secret's value, its default neither")
  assert.equal(JSON.parse(json).config.api_key.type, 'secret')
  assert.match((await rig.rpc('widgetExport', { id: 'mine' })).path, /mine-2\.laki-ext\.tgz$/, 'none written over')
  await assert.rejects(rig.rpc('widgetExport', { id: 'mine', out: r.path }), /is there already/)
  writeFileSync(ext('mine', 'notes.txt'), 'key: fake-mine-secret')
  await assert.rejects(rig.rpc('widgetExport', { id: 'mine' }), /notes\.txt has the value of its secret setting api_key/)
  // the other side: an id of its own, off, nothing to update from
  const b = await rig.rpc('widgetInstall', { source: r.path })
  assert.deepEqual([b.id, (await find('mine-2')).on, (await find('mine-2')).origin], ['mine-2', false, { from: 'mine.laki-ext.tgz' }])
  await assert.rejects(rig.rpc('widgetSet', { id: 'mine-2', on: true }), /look at what it runs first/)
  await assert.rejects(rig.rpc('widgetUpdate', { id: 'mine-2' }), /wasn't installed from Git/)
})

test('F300: an update leaves what it wrote (its state), never a link; one undone is there to take again; your own linked copy is yours; no id of Laki’s own file', async t => {
  const { rig, repo, at, url, commit, find, turnOn, ext } = await world(t)
  writeFileSync(at('widget.json'), JSON.stringify({ ...MANIFEST, state: ['last.txt', 'cache/'] }))
  commit()
  await rig.rpc('widgetInstall', { source: `${url}:ext` })
  mkdirSync(ext('ext', 'cache', 'deep'), { recursive: true }), mkdirSync(ext('ext', 'lib', 'cache'))
  for (const f of [['last.txt'], ['cache', 'deep', 'a'], ['lib', 'cache', 'b'], ['lib', 'mine.txt']]) writeFileSync(ext('ext', ...f), 'kept')
  symlinkSync(repo, ext('ext', 'cache', 'deep', 'out'))
  rmSync(at('lib'), { recursive: true })
  mkdirSync(at('cache', 'deep', 'out'), { recursive: true }), writeFileSync(at('cache', 'deep', 'out', 'x'), 'new')
  const second = commit()
  assert.equal((await rig.rpc('widgetUpdate', { id: 'ext' })).updated, true)
  const read = (...p: string[]) => readFileSync(ext('ext', ...p), 'utf8')
  assert.deepEqual([read('last.txt'), read('cache', 'deep', 'a'), read('lib', 'cache', 'b'), read('cache', 'deep', 'out', 'x')], ['kept', 'kept', 'kept', 'new'])
  assert.deepEqual([existsSync(ext('ext', 'lib', 'mine.txt')), existsSync(ext('ext', 'lib', 'x.txt')), existsSync(join(repo, 'x'))], [false, false, false])
  // undone: the version before, and Check for update has the new one again
  await rig.rpc('widgetUndo', { id: 'ext' })
  assert.equal(existsSync(ext('ext', 'lib', 'x.txt')), true)
  assert.equal((await rig.rpc('widgetUpdate', { id: 'ext' })).commit, second)
  assert.equal(existsSync(ext('ext', 'lib', 'x.txt')), false)
  // an edit by hand undone is no update undone: nothing newer there, so the other edits stay
  const edit = (text: string) => rig.rpc('widgetFileSave', { id: 'ext', path: 'fetch.sh', text })
  await edit('echo mine\n'), await edit('echo mine too\n')
  await rig.rpc('widgetUndo', { id: 'ext' })
  assert.deepEqual([await rig.rpc('widgetUpdate', { id: 'ext' }), read('fetch.sh')], [{ id: 'ext', updated: false, commit: second }, 'echo mine\n'])
  // the repo cloned to work on, linked by you: yours, on through an edit, in no sandbox
  await turnOn('ext')
  await rig.rpc('widgetDev', { folder: at() })
  const dev = await find('ext')
  assert.deepEqual([dev.dir, dev.on, dev.sandbox, dev.origin], [at(), true, false, undefined])
  writeFileSync(at('fetch.sh'), 'echo \'{"n": 5}\'\n')
  await until(async () => /n=5/.test(await rig.rpc('widgetRender', { id: 'ext' })), 'its edit runs')
  assert.equal((await find('ext')).on, true)
  await rig.rpc('widgetSet', { id: 'ext', sandbox: true }), await rig.rpc('widgetSet', { id: 'ext', sandbox: false }) // tried on yours: nothing said of theirs
  await rig.rpc('widgetDev', { off: 'ext' })
  assert.deepEqual([(await find('ext')).sandbox, (await find('ext')).origin.git], [true, true])
  await assert.rejects(rig.rpc('widgetInstall', { source: url, id: 'laki' }), /taken|no widget\.json/)
  await assert.rejects(rig.rpc('widgetInstall', { source: `${url}#main:ext`, id: 'laki' }), /laki is taken/)
})

test('F300: refused: a link out of its folder, a bundle with a link or a path out of it, no widget.json, a URL with a token or of another kind; nothing is left behind', async t => {
  const { rig, url, at, commit, ext, repo, git } = await world(t)
  const left = () => [...readdirSync(rig.data).filter(n => n.startsWith('.ext-')), ...(existsSync(join(rig.data, 'widgets')) ? readdirSync(join(rig.data, 'widgets')) : [])]
  const no = (source: string, re: RegExp) => assert.rejects(rig.rpc('widgetInstall', { source, id: 'no' }), re, source)
  symlinkSync('../README.md', at('out.md'))
  commit()
  await no(`${url}:ext`, /out\.md links out of its folder \(to \.\.\/README\.md\)/)
  rmSync(at('out.md')), symlinkSync('/etc/hosts', at('abs'))
  commit()
  await no(`${url}:ext`, /abs links out of its folder/)
  rmSync(at('abs')), symlinkSync('fetch.sh', at('in.sh')) // one inside is its own
  commit()
  assert.equal((await rig.rpc('widgetInstall', { source: `${url}:ext`, id: 'ok' })).id, 'ok')
  assert.equal(readFileSync(ext('ok', 'in.sh'), 'utf8'), 'echo \'{"n": 1}\'\n')
  await no(url, /no widget\.json in it: name its folder/)
  await no(`${url}:nowhere`, /no folder nowhere in it/)
  await no(`${url}#nope:ext`, /git: /)
  git('config', 'core.hooksPath', '/dev/null')
  for (const s of ['https://user:fake-token@example.test/a/b.git', 'https://example.test/a/b.git?token=fake', 'http://example.test/a/b.git', 'ssh://example.test/a/b.git', 'ext::sh -c true', '--upload-pack=x', 'acme/x:../up', 'acme/x#-f', '']) await no(s, /where from\?|a folder of the repo|a branch, a tag/)
  // bundles
  const box = join(rig.home, 'box')
  mkdirSync(box)
  writeFileSync(join(box, 'widget.json'), JSON.stringify(MANIFEST))
  symlinkSync('/etc/hosts', join(box, 'l'))
  const tgz = join(rig.home, 'bad.laki-ext.tgz')
  execFileSync('tar', ['-czf', tgz, '-C', box, '.'])
  await no(tgz, /it has a link/)
  rmSync(join(box, 'l'))
  execFileSync('tar', ['-czPf', tgz, join(box, 'widget.json')])
  await no(tgz, /not an extension's bundle: it has \//)
  await no(join(repo, 'README.md'), /where from\?/)
  // one that unpacks to 40 MB, its owner's name made to read as a small size in the listing
  const head = Buffer.alloc(512)
  const put = (at: number, s: string) => head.write(s, at, 'latin1')
  put(0, 'big'), put(100, '0000644\0'), put(108, '0000000\0'), put(116, '0000000\0'), put(124, `${(40 << 20).toString(8).padStart(11, '0')}\0`), put(136, '00000000000\0'), put(148, '        '), put(156, '0'), put(257, 'ustar\x0000'), put(265, 'x 1 Jan  1 '), put(297, 'g')
  put(148, `${head.reduce((n, b) => n + b, 0).toString(8).padStart(6, '0')}\0 `)
  writeFileSync(tgz, gzipSync(Buffer.concat([head, Buffer.alloc((40 << 20) + 1024)])))
  await no(tgz, /16 MB at most/)
  // an id whose settings or secrets are still there isn't given again
  await assert.rejects(rig.rpc('widgetInstall', { source: `${url}:ext`, id: 'ok' }), /ok is taken/)
  assert.deepEqual(left(), ['ok'])
})

test('F300: one with an odd size in its widget.json installs and shows as any: it never takes the window’s view down', async t => {
  const rig = await fresh(t)
  const box = join(rig.home, 'box')
  mkdirSync(box)
  const tgz = join(rig.home, 'odd.laki-ext.tgz')
  for (const [i, size] of [5, { w: 2, h: 1 }, null].entries()) {
    writeFileSync(join(box, 'widget.json'), JSON.stringify({ name: 'Odd', size }))
    execFileSync('tar', ['-czf', tgz, '-C', box, 'widget.json'])
    const r = await rig.rpc('widgetInstall', { source: tgz, id: `odd-${i}` })
    assert.deepEqual([r.widget.on, r.widget.size], [false, [1, 1]], JSON.stringify(size))
  }
  assert.equal((await rig.rpc('state')).widgets.length, 3)
})
