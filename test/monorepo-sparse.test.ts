// F6: a project that is some folders of a monorepo (daemon/sparse.ts, shared/paths.ts): its worktrees check out only
// those and the root's files, its agents and scripts start in the first; nothing outside reads as deleted. No paths: whole
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { inCone, inPaths, pathsOf } from '../src/shared/paths.ts'
import { fresh, type Rig, sleep, until } from './helpers.ts'

const g = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8' }).trim()
const files = (cwd: string) => execFileSync('find', ['.', '-type', 'f', '-not', '-path', './.git'], { cwd, encoding: 'utf8' }).trim().split('\n').map(f => f.slice(2)).sort()
// a repo of three folders, a root file, and what git ignores
function monorepo(rig: Rig) {
  for (const d of ['apps/web', 'apps/api', 'docs', 'packages/ui']) mkdirSync(join(rig.repo, d), { recursive: true }), writeFileSync(join(rig.repo, d, 'index.js'), `${d}\n`)
  writeFileSync(join(rig.repo, 'package.json'), '{}\n')
  writeFileSync(join(rig.repo, '.gitignore'), '.env\nnode_modules\n*ran\n')
  g(rig.repo, 'add', '-A')
  g(rig.repo, 'commit', '-qm', 'a monorepo')
}
const write = (f: string, t: string) => (mkdirSync(join(f, '..'), { recursive: true }), writeFileSync(f, t))

test('the folders as typed: tidied, safe ones only; what is in them, and in their worktree', () => {
  assert.deepEqual(pathsOf([' ./apps/web/ ', 'apps//web', 'packages/ui', '.claude']), ['apps/web', 'packages/ui', '.claude'])
  assert.deepEqual(pathsOf([]), [])
  for (const no of ['', '/etc', '../x', 'a/../../b', '.', '-x', './-x', '.git', 'a/.GIT/hooks', 'a\nb', 'a*', 'a[b]', 'a\\b', 'a"b', 3]) assert.equal(pathsOf([no]), undefined, String(no))
  assert.equal(pathsOf('apps/web'), undefined)
  assert.equal(pathsOf(Array.from({ length: 51 }, (_, i) => `a${i}`)), undefined)
  const p = ['apps/web', 'packages/ui']
  assert.deepEqual(['apps/web/a.js', 'apps/web', 'apps/website/a.js', 'package.json'].map(f => inPaths(p, f)), [true, true, false, false])
  assert.deepEqual(['package.json', 'apps/tool.js', 'apps/web/src/a.js', 'apps/api/a.js', 'docs/a.md'].map(f => inCone(p, f)), [true, true, true, false, false])
})

test("F89: an update names the root's and its own folders' lock files, none of a folder it doesn't check out", async t => {
  const rig = await fresh(t)
  monorepo(rig)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, paths: ['apps/web'] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'web', base: g(rig.repo, 'branch', '--show-current') })
  const land = (...at: string[]) => (at.forEach(f => write(join(rig.repo, f), '{}\n')), g(rig.repo, 'add', '-A'), g(rig.repo, 'commit', '-qm', 'locks'))
  land('docs/yarn.lock')
  assert.deepEqual(await rig.rpc('wsUpdate', { ws: ws.id }), { merged: true })
  land('apps/web/yarn.lock', 'package-lock.json', 'apps/api/yarn.lock')
  assert.deepEqual(await rig.rpc('wsUpdate', { ws: ws.id }), { merged: true, lock: ['apps/web/yarn.lock', 'package-lock.json'] })
})

test('a worktree of two folders: only they and the root files, its agent and scripts in the first, nothing read as deleted', async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '300' } })
  monorepo(rig)
  // a hook of the repo's never runs as Laki checks out
  const hooks = join(rig.home, 'githooks')
  mkdirSync(hooks)
  writeFileSync(join(hooks, 'post-checkout'), `#!/bin/sh\ntouch '${rig.home}/hook-ran'\n`, { mode: 0o755 })
  g(rig.repo, 'config', 'core.hooksPath', hooks)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  // refused, and nothing changed: outside the repo, no folder there, a link, an agent's call
  symlinkSync(rig.home, join(rig.repo, 'out'))
  for (const [paths, why] of [[['../x'], /paths: a list/], [['nope'], /nope isn't a folder/], [['package.json'], /package.json isn't a folder/], [['out'], /out isn't a folder/], [['Apps/web'], /Apps\/web isn't a folder/] /* a Mac's disk finds it; git's paths don't start with it */, ['apps/web', /paths: a list/]] as const)
    await assert.rejects(rig.rpc('projectSet', { id: p.id, paths }), why)
  rmSync(join(rig.repo, 'out'))
  const before = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'before' })
  const tab = (await rig.rpc('state')).tabs.find((x: { workspace: string }) => x.workspace === before.id)
  await assert.rejects(rig.rpc('projectSet', { id: p.id, paths: ['apps/web'], from: { ws: before.id, tab: tab.id } }), /it's the user's/)
  await rig.rpc('projectSet', { id: p.id, paths: ['apps/web/', 'packages/ui'], config: { setup: 'pwd -P > ran', run: 'pwd -P > run-ran', lint: 'pwd -P > lint-ran', teardown: `pwd -P > '${rig.home}/teardown'`, check: { steps: ['lint'] } } })
  // .env files come along for the folders checked out, not for the ones that aren't; a root node_modules does
  for (const f of ['apps/web/.env', 'apps/api/.env', 'node_modules/a/index.js']) write(join(rig.repo, f), 'mine\n')
  await rig.rpc('settingsSet', { copyIgnored: true, whenDone: 'off' })

  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'web', prompt: 'run pwd -P > agent-at; echo new > ../../docs-note.md; mkdir -p ../../docs; echo x > ../../docs/new.md' })
  assert.deepEqual(ws.paths, ['apps/web', 'packages/ui'])
  const first = realpathSync(join(ws.path, 'apps/web'))
  const at = (f: string) => until(() => existsSync(join(first, f)) && readFileSync(join(first, f), 'utf8').trim(), f)
  assert.equal(await at('agent-at'), first, 'its agent starts in the first folder')
  assert.equal(await at('ran'), first, 'its setup')
  assert.equal(await at('lint-ran'), first, 'its Done check')
  await rig.rpc('run', { ws: ws.id, anyway: true })
  assert.equal(await at('run-ran'), first, 'Run')
  assert.ok(!existsSync(join(rig.home, 'hook-ran')), 'no repo hook ran')
  const claude = await until(() => rig.fakeLog().find(l => l.bin === 'claude' && l.args.includes('--add-dir')), 'the agent')
  assert.equal(claude.args[claude.args.indexOf('--add-dir') + 1], ws.path, 'the rest of its worktree is its to write')
  assert.ok(JSON.stringify(claude.args).includes('You start in apps/web, a folder of your workspace'), 'and it is told where it starts')
  await until(() => existsSync(join(ws.path, 'docs/new.md')), 'the prompt done')
  assert.deepEqual(files(ws.path), ['.gitignore', 'README.md', 'apps/web/.env', 'apps/web/agent-at', 'apps/web/index.js', 'apps/web/lint-ran', 'apps/web/ran', 'apps/web/run-ran', 'docs-note.md', 'docs/new.md', 'node_modules/a/index.js', 'package.json', 'packages/ui/index.js'].filter(f => f !== 'README.md' || existsSync(join(rig.repo, f))))
  // a turn: an edit, a new file outside its folders; nothing that isn't checked out is a deleted file
  const agent = (await rig.rpc('state')).tabs.find((x: { workspace: string; kind: string }) => x.workspace === ws.id && x.kind === 'agent')
  await rig.rpc('hook', { tab: agent.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'edit' } })
  await sleep(300) // its snapshot first, as claude's first tool call comes after the hook
  writeFileSync(join(first, 'index.js'), 'edited\n')
  writeFileSync(join(ws.path, 'docs/turn.md'), 'x\n')
  await rig.rpc('hook', { tab: agent.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  const named = (d: { files: { path: string; status: string }[] }) => d.files.map(f => `${f.status} ${f.path}`).sort()
  const turn = await until(async () => (n => n.length && n)(named(await rig.rpc('turnDiff', { ws: ws.id }))), 'its turn')
  assert.deepEqual(turn, ['A docs/turn.md', 'M apps/web/index.js'])
  const changed = ['A apps/web/agent-at', 'A docs-note.md', 'A docs/new.md', 'A docs/turn.md', 'M apps/web/index.js']
  assert.deepEqual(named(await rig.rpc('diff', { ws: ws.id })), changed)
  const listed = (await rig.rpc('files', { ws: ws.id })).files as string[]
  assert.ok(listed.includes('apps/web/index.js') && listed.includes('package.json') && !listed.includes('apps/api/index.js'))

  // Ship: a commit hook sees only its changes, and the commit deletes nothing
  writeFileSync(join(hooks, 'pre-commit'), `#!/bin/sh\ngit status --porcelain > '${rig.home}/hook-saw'\n`, { mode: 0o755 })
  await rig.rpc('ship', { ws: ws.id, message: 'From the web folder', commit: true })
  await until(() => g(ws.path, 'log', '-1', '--format=%s') === 'From the web folder', 'the commit')
  assert.ok(!/(^|\n).?D /.test(readFileSync(join(rig.home, 'hook-saw'), 'utf8')), readFileSync(join(rig.home, 'hook-saw'), 'utf8'))
  assert.deepEqual(g(ws.path, 'show', '--format=', '--name-status', 'HEAD').split('\n').map(l => l.replace('\t', ' ')).sort(), changed)
  await until(() => g(ws.path, 'status', '--porcelain') === '', 'clean after it')

  // archived with an uncommitted file and back: as it was, still only its folders; deleted and back from the trash too
  writeFileSync(join(first, 'draft.txt'), 'only here\n')
  await rig.rpc('wsArchive', { id: ws.id })
  assert.equal(readFileSync(join(rig.home, 'teardown'), 'utf8').trim(), first)
  await rig.rpc('wsRestore', { id: ws.id })
  const still = (path: string) => {
    assert.equal(readFileSync(join(path, 'apps/web/draft.txt'), 'utf8'), 'only here\n')
    assert.ok(existsSync(join(path, 'packages/ui/index.js')) && !existsSync(join(path, 'apps/api')), 'only its folders')
    assert.equal(g(path, 'status', '--porcelain'), '?? apps/web/draft.txt')
  }
  still(ws.path)
  assert.deepEqual(await rig.rpc('wsRm', { id: ws.id }), { ok: true, trashed: true })
  const back = await rig.rpc('wsTrashRestore', { id: ws.id })
  still(back.path)
  assert.deepEqual(back.paths, ['apps/web', 'packages/ui'])
  assert.equal(g(rig.repo, 'status', '--porcelain'), '', 'the checkout itself is whole')
  assert.ok(existsSync(join(rig.repo, 'apps/api/index.js')))

  // no paths again: a normal full worktree, its scripts at the root; one made before stays as it was
  await rig.rpc('projectSet', { id: p.id, paths: [] })
  assert.equal((await rig.rpc('state')).projects.find((x: { id: string }) => x.id === p.id).paths, undefined)
  const full = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'full' })
  assert.equal(full.paths, undefined)
  assert.ok(existsSync(join(full.path, 'apps/api/index.js')) && existsSync(join(full.path, 'docs/index.js')))
  assert.equal(await until(() => existsSync(join(full.path, 'ran')) && readFileSync(join(full.path, 'ran'), 'utf8').trim(), 'its setup'), realpathSync(full.path))
  assert.ok(!existsSync(join(before.path, 'ran')))
})

test('the spare worktree follows the folders; a branch without the first folder starts at the root', async t => {
  const rig = await fresh(t)
  monorepo(rig)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { spareWorktree: true })
  await rig.rpc('projectSet', { id: p.id, paths: ['apps/web'] })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'one' })
  const spare = join(a.path, '..', '.spare')
  const ready = () => until(async () => existsSync(join(spare, '.git')) && (await rig.rpc('spareTick', { peek: true })).making === 0, 'the spare')
  await ready()
  assert.ok(existsSync(join(spare, 'apps/web/index.js')) && !existsSync(join(spare, 'docs')), 'made with them')
  await rig.rpc('projectSet', { id: p.id, paths: ['docs'] }) // changed since: the one taken has the new ones
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'two' })
  assert.ok(existsSync(join(b.path, 'docs/index.js')) && !existsSync(join(b.path, 'apps')))
  assert.equal(g(b.path, 'status', '--porcelain'), '')
  await ready()
  // the checkout on a branch without a folder it has: another one is still added, the gone one kept
  g(rig.repo, 'checkout', '-q', '-b', 'nodocs')
  g(rig.repo, 'rm', '-rq', 'docs')
  g(rig.repo, 'commit', '-qm', 'no docs')
  assert.deepEqual((await rig.rpc('projectSet', { id: p.id, paths: ['docs', 'apps'] })).paths ?? (await rig.rpc('state')).projects.find((x: { id: string }) => x.id === p.id).paths, ['docs', 'apps'])
  g(rig.repo, 'checkout', '-q', 'main')
  await rig.rpc('projectSet', { id: p.id, paths: [] })
  const c = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'three' })
  assert.ok(existsSync(join(c.path, 'docs/index.js')) && existsSync(join(c.path, 'apps/api/index.js')), 'whole again')
  await rig.rpc('settingsSet', { spareWorktree: false })
  await rig.rpc('spareTick')
  await until(() => !existsSync(spare), 'the spare gone')
  // the folder isn't on that base: root files, and its shell at the root
  g(rig.repo, 'branch', 'old', 'HEAD~1')
  await rig.rpc('projectSet', { id: p.id, paths: ['packages/ui'] })
  const old = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'old', base: 'old', prompt: 'run pwd -P > at' })
  assert.equal(await until(() => existsSync(join(old.path, 'at')) && readFileSync(join(old.path, 'at'), 'utf8').trim(), 'its agent'), realpathSync(old.path))
})

test('outside the folders: a submodule is neither cloned nor read as deleted, and Archive still runs; a sandboxed agent gets the other folders, never one linked out', async t => {
  const rig = await fresh(t, { env: { GIT_ALLOW_PROTOCOL: 'file' } })
  monorepo(rig)
  const lib = join(rig.home, 'lib')
  mkdirSync(lib)
  g(lib, 'init', '-q', '-b', 'main')
  g(lib, 'commit', '-q', '--allow-empty', '-m', 'lib')
  for (const at of ['vendor/lib', 'packages/ui/lib']) g(rig.repo, '-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', lib, at)
  g(rig.repo, 'commit', '-qm', 'submodules')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, paths: ['apps/web', 'packages/ui'] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'sub' })
  assert.ok(existsSync(join(ws.path, 'packages/ui/lib/.git')), "its folders' submodule is checked out")
  assert.ok(!existsSync(join(ws.path, 'vendor')))
  writeFileSync(join(ws.path, 'apps/web/new.js'), 'x\n')
  assert.deepEqual((await rig.rpc('diff', { ws: ws.id })).files.map((f: { path: string }) => f.path), ['apps/web/new.js'])
  await rig.rpc('ship', { ws: ws.id, message: 'One file', commit: true })
  await until(() => g(ws.path, 'log', '-1', '--format=%s') === 'One file', 'the commit')
  assert.equal(g(ws.path, 'show', '--format=', '--name-status', 'HEAD'), 'A\tapps/web/new.js')
  const dirs = async () => {
    const tab = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', sandbox: true, perm: '' })
    const l = await until(() => rig.fakeLog().find(x => x.bin === 'claude' && x.tab === tab.id), 'the sandboxed agent')
    return (l.args as string[]).filter((_, i) => l.args[i - 1] === '--add-dir')
  }
  assert.ok((await dirs()).includes(join(ws.path, 'packages/ui')) && !(await dirs()).includes(ws.path))
  const cx = await rig.rpc('tabNew', { ws: ws.id, preset: 'codex', sandbox: true, perm: '' })
  const l = await until(() => rig.fakeLog().find(x => x.bin === 'codex' && x.tab === cx.id), 'the sandboxed codex')
  assert.ok(l.args.some((a: string) => a.startsWith('sandbox_workspace_write.writable_roots=') && a.includes(join(ws.path, 'packages/ui'))), "codex's too")
  rmSync(join(ws.path, 'packages/ui'), { recursive: true })
  symlinkSync(rig.home, join(ws.path, 'packages/ui'))
  assert.ok(!(await dirs()).some(d => d.endsWith('packages/ui')), 'a link to your home is no folder of it')
  rmSync(join(ws.path, 'packages/ui'))
  g(ws.path, 'checkout', '-q', '--', 'packages/ui')
  const r = await rig.rpc('wsArchive', { id: ws.id, ifClean: true })
  assert.equal(r?.dirty, undefined, JSON.stringify(r))
  assert.ok(!existsSync(ws.path))
})

// R40: what changes the repo's shared .git/config (sparse-checkout) and its worktrees, one at a time: a git that says
// when two of them overlap, the folders changed as the spare follows them and several workspaces are made
test('R40: the spare worktree following changed folders never races the workspaces made meanwhile for .git/config', async t => {
  const rig = await fresh(t)
  monorepo(rig)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { spareWorktree: true })
  await rig.rpc('projectSet', { id: p.id, paths: ['apps/web'] })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'first' })
  const spare = join(a.path, '..', '.spare')
  const ready = () => until(async () => existsSync(join(spare, '.git')) && (await rig.rpc('spareTick', { peek: true })).making === 0, 'the spare')
  await ready()
  const [real, held, clash] = [execFileSync('which', ['git'], { encoding: 'utf8' }).trim(), join(rig.home, 'held'), join(rig.home, 'clash')]
  writeFileSync(join(rig.home, 'bin', 'git'), `#!/bin/sh
case " $* " in
*" sparse-checkout set "*|*" sparse-checkout disable "*|*" worktree add "*|*" worktree move "*)
  mkdir '${held}' 2>/dev/null || echo "$*" >> '${clash}'
  sleep 0.1
  '${real}' "$@"; code=$?
  rmdir '${held}' 2>/dev/null
  exit $code;;
esac
exec '${real}' "$@"
`, { mode: 0o755 })
  for (const [i, paths] of [['docs'], ['apps/web', 'packages/ui'], [], ['apps/api']].entries()) {
    await rig.rpc('projectSet', { id: p.id, paths })
    await rig.rpc('spareTick') // the spare made as the project's folders are now, beside the new ones
    const made = await Promise.all([0, 1, 2].map(n => rig.rpc('wsNew', { project: p.id, preset: 'none', name: `w${i}${n}` })))
    for (const w of made) assert.equal(existsSync(join(w.path, 'docs')), !paths.length || paths.includes('docs'), `${paths}: its folders alone`)
    await ready()
  }
  assert.ok(!existsSync(clash), existsSync(clash) ? `two at once:\n${readFileSync(clash, 'utf8')}` : '')
  assert.doesNotMatch(rig.out, /could not lock config file/)
})

test('R113: files outside its folders, marked by git itself, are no hidden edits; one marked by hand inside them is', async t => {
  const rig = await fresh(t)
  monorepo(rig)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, paths: ['apps/web'] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'hidden' })
  const marked = g(ws.path, 'ls-files', '-v').split('\n').filter(l => l.startsWith('S ')).map(l => l.slice(2))
  assert.ok(marked.length > 0 && marked.every(f => !f.startsWith('apps/web/')))
  assert.equal((await rig.rpc('wsPeek', { id: ws.id })).dirty, 0)
  mkdirSync(join(ws.path, dirname(marked[0])), { recursive: true })
  g(ws.path, 'config', '--worktree', 'sparse.expectFilesOutsideOfPatterns', 'true') // else git takes the mark off as the file is there
  writeFileSync(join(ws.path, marked[0]), 'made by hand outside its folders\n')
  assert.equal((await rig.rpc('wsPeek', { id: ws.id })).dirty, 0)
  const own = g(ws.path, 'ls-files', 'apps/web').split('\n')[0]
  g(ws.path, 'update-index', '--assume-unchanged', own)
  writeFileSync(join(ws.path, own), 'mine\n')
  assert.deepEqual(await rig.rpc('wsArchive', { id: ws.id, ifClean: true }), { dirty: 1 })
  await rig.rpc('wsArchive', { id: ws.id })
  await rig.rpc('wsRestore', { id: ws.id })
  assert.equal(readFileSync(join(ws.path, own), 'utf8'), 'mine\n')
  assert.equal(g(ws.path, 'status', '--porcelain'), `M ${own}`)
})

test("R194: a big file left out of a snapshot, and a new file in the place of a folder that isn't checked out: the turn is kept all the same", async t => {
  const rig = await fresh(t, { env: { LAKI_TURN_FILE_MAX: String(1 << 20) } })
  monorepo(rig)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, paths: ['apps/web'] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'web' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'one' } })
  const flights = join(rig.data, 'turns', 'inflight.json')
  await until(() => existsSync(flights) && JSON.parse(readFileSync(flights, 'utf8'))[tab.id], 'its start')
  writeFileSync(join(ws.path, 'big.bin'), Buffer.alloc(2 << 20))
  writeFileSync(join(ws.path, 'docs'), 'a file now\n')
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  const turn = await until(async () => (await rig.rpc('turnList', { ws: ws.id })).at(-1), 'kept')
  assert.ok(turn.files.some((f: any) => f.path === 'docs' && f.status === 'A'), JSON.stringify(turn.files))
  assert.deepEqual(turn.skipped, [{ path: 'big.bin', bytes: 2 << 20 }])
})
