// S111 (daemon/forkHeld.ts): someone else's pull request starts with no setup, no submodules and none of your ignored
// files, through a restart, a trust, a restore, the trash and an Update, until you let it; your own repository's as ever
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { fresh, sleep, until } from './helpers.ts'

// a project with an ignored .env, a submodule and a setup that says what was there as it ran
async function world(t: TestContext, o: { trust?: boolean } = {}) {
  const rig = await fresh(t, { env: { LAKI_COPIED_MS: '150', GIT_ALLOW_PROTOCOL: 'file:https:ssh' } })
  const gh = rig.env.FAKE_GH
  mkdirSync(gh, { recursive: true })
  const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-c', 'protocol.file.allow=always', ...a], { cwd, env: rig.env, encoding: 'utf8' }).trim()
  const lib = join(rig.home, 'lib')
  mkdirSync(lib)
  git(lib, 'init', '-q', '-b', 'main')
  writeFileSync(join(lib, 'lib.txt'), 'lib\n')
  git(lib, 'add', '.')
  git(lib, 'commit', '-qm', 'lib')
  git(rig.repo, 'config', '--global', 'protocol.file.allow', 'always')
  git(rig.repo, 'submodule', 'add', '-q', lib, 'vendor-lib')
  writeFileSync(join(rig.repo, '.gitignore'), '.env\nran.txt\n')
  writeFileSync(join(rig.repo, '.worktreeinclude'), '.env\n')
  writeFileSync(join(rig.repo, 'package.json'), '{"name":"app"}')
  const setup = 'npm --version; { test -f .env && echo env; test -f vendor-lib/lib.txt && echo sub; echo ran; } >> ran.txt'
  if (o.trust) writeFileSync(join(rig.repo, '.laki.json'), JSON.stringify({ setup }))
  git(rig.repo, 'add', '.')
  git(rig.repo, 'commit', '-qm', 'base')
  writeFileSync(join(rig.repo, '.env'), 'A=1\n')
  // the PR's branch: package.json and another file changed
  git(rig.repo, 'checkout', '-q', '-b', 'pr-head')
  writeFileSync(join(rig.repo, 'package.json'), '{"name":"app","scripts":{"postinstall":"true"}}')
  writeFileSync(join(rig.repo, 'other.txt'), 'x')
  git(rig.repo, 'add', '.')
  git(rig.repo, 'commit', '-qm', 'pr')
  git(rig.repo, 'checkout', '-q', 'main')
  git(rig.repo, 'remote', 'add', 'origin', 'https://github.com/acme/shop.git')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  if (!o.trust) await rig.rpc('projectSet', { id: p.id, config: { setup } })
  const pr = (n: number, x: object = {}, repo = 'acme/shop') => (
    git(rig.repo, 'branch', '-f', `head-${n}`, 'pr-head'),
    writeFileSync(join(gh, 'checkout'), `head-${n}`),
    writeFileSync(join(gh, 'prhead.json'), JSON.stringify({ number: n, title: `PR ${n}`, url: `https://github.com/${repo}/pull/${n}`, headRefName: `head-${n}`, baseRefName: 'main', isCrossRepository: true, headRepositoryOwner: { login: 'someuser' }, ...x })),
    `https://github.com/${repo}/pull/${n}`
  )
  // gh pr checkout's fake makes the branch where the worktree is, detached at main: put on the PR's commit as gh does
  const open = async (url: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, pr: url, preset: 'none' })
    git(ws.path, 'reset', '-q', '--hard', 'pr-head')
    return ws as { id: string; path: string; branch: string; forkHeld?: string; fork?: boolean }
  }
  const of = async (id: string) => (v => ({ ws: v.workspaces.find((w: { id: string }) => w.id === id), tabs: v.tabs.filter((x: { workspace: string }) => x.workspace === id).map((x: { kind: string }) => x.kind) }))(await rig.rpc('state'))
  const clean = async (id: string, path: string, why: string) => {
    await sleep(300) // a setup or a copy started by it would be there by now
    assert.deepEqual([existsSync(join(path, '.env')), existsSync(join(path, 'ran.txt')), existsSync(join(path, 'vendor-lib/lib.txt')), (await of(id)).tabs.includes('setup')], [false, false, false, false], why)
  }
  return { rig, p, pr, open, of, clean, git }
}

test('S111: a fork\'s PR: no setup, no .env, no submodules; a restart, Run ▾, an Update, Archive and Restore, the trash and a workspace off it change nothing', async t => {
  const { rig, p, pr, open, of, clean } = await world(t)
  const ws = await open(pr(12))
  assert.deepEqual([ws.forkHeld, ws.fork], ['someuser', true])
  await clean(ws.id, ws.path, 'as made')
  await assert.rejects(rig.rpc('run', { ws: ws.id, script: 'setup' }), /someone else's pull request/)
  await rig.rpc('copiedUpdate', { ws: ws.id })
  await clean(ws.id, ws.path, 'an Update')
  await rig.stop()
  await rig.start()
  assert.equal((await of(ws.id)).ws.forkHeld, 'someuser')
  await clean(ws.id, ws.path, 'a restart')
  await rig.rpc('wsArchive', { id: ws.id })
  await rig.rpc('wsRestore', { id: ws.id })
  await clean(ws.id, ws.path, 'archived and restored')
  // off its branch, and its fork: held too
  const off = await rig.rpc('wsNew', { project: p.id, base: ws.branch, name: 'off it', preset: 'none' })
  assert.equal(off.forkHeld, 'someuser')
  await clean(off.id, off.path, 'a workspace off its branch')
  writeFileSync(join(ws.path, 'mine.txt'), 'x')
  await rig.rpc('wsRm', { id: ws.id })
  const on = await rig.rpc('wsNew', { project: p.id, branch: ws.branch, preset: 'none' })
  assert.equal(on.forkHeld, 'someuser', 'its branch again, while it is in the trash')
  await rig.rpc('wsRm', { id: on.id })
  const back = await rig.rpc('wsTrashRestore', { id: ws.id })
  assert.equal(back.forkHeld, 'someuser')
  assert.ok(existsSync(join(back.path, 'mine.txt')))
  await clean(back.id, back.path, 'out of the trash')
})

test('S111: Run setup…: the look says what and changes nothing, a moved head asks again; then files, submodules, setup, once; never an agent, nor a phone below Full', async t => {
  const { rig, pr, open, of, clean, git } = await world(t)
  const ws = await open(pr(12))
  const tab = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  for (const o of [{ look: true }, { head: git(ws.path, 'rev-parse', 'HEAD') }]) await assert.rejects(rig.rpc('forkSetup', { ws: ws.id, ...o, from: { ws: ws.id, tab: tab.id } }), /it's the user's/)
  const look = await rig.rpc('forkSetup', { ws: ws.id, look: true })
  assert.match(look.cmd, /^npm --version/)
  assert.deepEqual([look.by, look.files, look.subs, look.moved, look.all], ['someuser', ['.env'], true, ['package.json'], 2])
  await clean(ws.id, ws.path, 'only looked')
  await assert.rejects(rig.rpc('forkSetup', { ws: ws.id }), /look again/, 'no look, no run')
  writeFileSync(join(ws.path, 'more.txt'), 'x')
  git(ws.path, 'add', 'more.txt')
  git(ws.path, 'commit', '-qm', 'more')
  await assert.rejects(rig.rpc('forkSetup', { ws: ws.id, head: look.head }), /look again/)
  const { head } = await rig.rpc('forkSetup', { ws: ws.id, look: true })
  const both = await Promise.allSettled([rig.rpc('forkSetup', { ws: ws.id, head }), rig.rpc('forkSetup', { ws: ws.id, head })])
  assert.deepEqual(both.map(x => x.status).sort(), ['fulfilled', 'rejected'], 'two clicks: one run')
  await until(() => existsSync(join(ws.path, 'ran.txt')) && readFileSync(join(ws.path, 'ran.txt'), 'utf8').includes('ran'), 'its setup ran')
  assert.equal(readFileSync(join(ws.path, 'ran.txt'), 'utf8'), 'env\nsub\nran\n', 'after the files and the submodules, once')
  assert.equal((await of(ws.id)).ws.forkHeld, undefined)
  await assert.rejects(rig.rpc('forkSetup', { ws: ws.id, look: true }), /nothing of/)
})

test('S111: a trust of .laki.json does not run a fork\'s setup; a client\'s and a phone\'s call are refused by their gates', async t => {
  const { rig, p, pr, open, clean } = await world(t, { trust: true })
  const ws = await open(pr(12))
  const { hash } = await rig.rpc('projectTrust', { id: p.id })
  await rig.rpc('projectTrust', { id: p.id, hash })
  await clean(ws.id, ws.path, 'trusted')
  const look = await rig.rpc('forkSetup', { ws: ws.id, look: true })
  assert.match(look.cmd, /^npm --version/)
  const { GATES } = await import('../src/daemon/gates.ts')
  assert.deepEqual([GATES.forkSetup.remote, GATES.forkSetup.client, GATES.forkSetup.telegram, GATES.forkSetup.who], ['full', undefined, undefined, 'from'])
})

test('S111: your own repository\'s PR as ever; one of a repository that is no remote, or that gh says nothing of, is held', async t => {
  const { rig, p, pr, open, of } = await world(t)
  const own = await open(pr(20, { isCrossRepository: false, headRepositoryOwner: { login: 'acme' } }))
  assert.deepEqual([own.forkHeld, own.fork], [undefined, undefined])
  await until(() => existsSync(join(own.path, 'ran.txt')) && readFileSync(join(own.path, 'ran.txt'), 'utf8') === 'env\nsub\nran\n', 'its setup, its files')
  assert.ok((await of(own.id)).tabs.includes('setup'))
  assert.equal((await open(pr(21, { isCrossRepository: false }, 'evil/shop'))).forkHeld, 'someuser')
  assert.equal((await open(pr(22, { isCrossRepository: undefined, headRepositoryOwner: undefined }))).forkHeld, 'acme/shop')
  // a branch gh pr checkout made of a fork's PR outside Laki, and one of your own
  execFileSync('git', ['branch', 'theirs', 'pr-head'], { cwd: rig.repo, env: rig.env })
  execFileSync('git', ['config', 'branch.theirs.remote', 'https://github.com/someuser/shop.git'], { cwd: rig.repo, env: rig.env })
  execFileSync('git', ['branch', 'mine', 'main'], { cwd: rig.repo, env: rig.env })
  execFileSync('git', ['config', 'branch.mine.remote', 'origin'], { cwd: rig.repo, env: rig.env })
  assert.equal((await rig.rpc('wsNew', { project: p.id, branch: 'theirs', preset: 'none' })).forkHeld, 'a fork')
  assert.equal((await rig.rpc('wsNew', { project: p.id, branch: 'mine', preset: 'none' })).forkHeld, undefined)
  // your own repository by the usual ssh alias of a second account
  execFileSync('git', ['remote', 'set-url', 'origin', 'git@github.com-work:acme/shop.git'], { cwd: rig.repo, env: rig.env })
  assert.equal((await open(pr(24, { isCrossRepository: false, headRepositoryOwner: { login: 'acme' } }))).forkHeld, undefined)
  assert.equal((await open(pr(25, { isCrossRepository: false }, 'evil/shop'))).forkHeld, 'someuser')
  const r = await rig.cli('new', p.id, '--pr', pr(23), '--preset', 'none')
  assert.match(r.err ?? '', /someone else's pull request/)
})

test('S111: a workspace from a kept turn of a held one, and a split of it, are held too; its teardown does not run', async t => {
  const { rig, p, pr, open, of, clean, git } = await world(t)
  const torn = join(rig.home, 'torn.txt')
  await rig.rpc('projectSet', { id: p.id, config: { setup: 'echo ran >> ran.txt', teardown: `echo torn >> ${torn}` } })
  const ws = await open(pr(12))
  await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'claude up')
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'make it' } })
  await sleep(300) // its snapshot first
  writeFileSync(join(ws.path, 'made.txt'), 'x')
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  const { n } = (await until(async () => (await rig.rpc('turnList', { ws: ws.id })).at(-1), 'its turn kept')) as { n: number }
  const made = await rig.rpc('turnFork', { ws: ws.id, n })
  assert.deepEqual([made.forkHeld, made.fork], ['someuser', true])
  await clean(made.id, made.path, 'from a turn')
  git(ws.path, 'add', '.')
  git(ws.path, 'commit', '-qm', 'made')
  const split = await rig.rpc('wsSplitApply', { ws: ws.id, layers: [['package.json'], ['made.txt', 'other.txt']] })
  for (const m of split.made as { ws: string }[]) assert.equal((await of(m.ws)).ws.forkHeld, 'someuser')
  await rig.rpc('wsRm', { id: made.id })
  assert.equal(existsSync(torn), false, "the fork's code isn't run as it goes either")
})

test("S111: a fork's work back from a backup is held, and so is a worktree of its branch you imported, with a workspace off it", async t => {
  const { rig, p, pr, open, of, clean, git } = await world(t)
  const ws = await open(pr(31))
  writeFileSync(join(ws.path, 'draft.txt'), 'x')
  const file = join(rig.home, 'x.tgz')
  await rig.rpc('dataBackup', { file, work: true })
  // gh pr checkout's branch, in a worktree of your own
  git(rig.repo, 'branch', 'theirs', 'pr-head')
  git(rig.repo, 'config', 'branch.theirs.remote', 'https://github.com/someuser/shop.git')
  const at = join(rig.home, 'theirs')
  git(rig.repo, 'worktree', 'add', '-q', at, 'theirs')
  const [path] = (await rig.rpc('worktreeList', { project: p.id })).map((x: { path: string }) => x.path).filter((x: string) => x.endsWith('/theirs'))
  const [mine] = await rig.rpc('worktreeImport', { project: p.id, paths: [path] })
  assert.equal(mine.forkHeld, 'a fork')
  const off = await rig.rpc('wsNew', { project: p.id, base: 'theirs', preset: 'none', name: 'off' })
  await clean(off.id, off.path, 'off an imported one')
  // the backup's work, as a workspace again
  await rig.rpc('dataRestore', { file })
  await until(() => existsSync(join(rig.data, 'restored-work', 'manifest.json')), 'put beside')
  await rig.start()
  const { entries } = await rig.rpc('workRestore')
  for (const e of entries as { id: string; name: string }[]) {
    const made = await rig.rpc('workStart', { id: e.id })
    assert.equal((await of(made.id)).ws.forkHeld, 'someuser', e.id)
    await clean(made.id, made.path, `restored ${e.id}`)
  }
  assert.ok(entries.length)
})
