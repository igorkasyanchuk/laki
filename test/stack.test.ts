// Stacked workspaces (daemon/stack.ts): a child on its parent's branch; Ship's PR against the parent's while that one's
// open; the parent's PR merged, the child's next step is Move onto, and after it its base and its PR's base are the
// project's base, the parent's commits gone from its branch
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { nextStep, stackAbove } from '../src/shared/nextStep.ts'
import { fresh, until } from './helpers.ts'
import { AGENT_NO } from '../src/daemon/gates.ts'

test('stacked: on top of a workspace, its PR against the parent while open; parent merged: Move onto main, PR base too', async t => {
  const rig = await fresh(t, { env: { LAKI_PR_SCAN_MS: '3600000' } }) // scans when asked only
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8' }).trim()
  const remote = join(rig.home, 'remote.git')
  git(rig.home, 'init', '-q', '--bare', remote)
  git(rig.repo, 'remote', 'add', 'origin', remote)
  git(rig.repo, 'push', '-q', 'origin', 'HEAD:main')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'feat-a' })
  writeFileSync(join(a.path, 'a.txt'), 'a\n')
  git(a.path, 'add', '.')
  git(a.path, 'commit', '-qm', 'A')
  git(a.path, 'push', '-q', 'origin', a.branch)
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'feat-b', on: a.id })
  assert.equal(b.base, a.branch)
  assert.equal(b.parent, a.id)
  assert.equal(git(b.path, 'rev-parse', 'HEAD'), git(a.path, 'rev-parse', 'HEAD'), 'it starts on the parent’s commit')
  await assert.rejects(rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'x', on: a.id, base: 'main' }), /its base is laki\/feat-a/)
  writeFileSync(join(b.path, 'b.txt'), 'b\n')

  // the parent's PR open: the child's PR against its branch
  const pr = (branch: string, o: object) => writeFileSync(join(gh, `pr-${branch.replace(/\//g, '_')}.json`), JSON.stringify(o))
  pr(a.branch, { number: 41, state: 'OPEN', url: 'https://github.com/o/r/pull/41', baseRefName: 'main' })
  writeFileSync(join(gh, `pr-${b.branch.replace(/\//g, '_')}.json`), 'no pull requests found for branch') // none yet: Ship opens it
  await rig.rpc('prRefresh')
  const tab = await rig.rpc('ship', { ws: b.id, message: 'B' })
  const ended = await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)), 'ship done', 30000)
  assert.equal(ended.code, 0, await rig.screen(tab.id))
  const log = () => readFileSync(rig.env.FAKE_LOG, 'utf8')
  assert.match(log(), new RegExp(`^gh pr create .*--base ${a.branch}`, 'm'))
  pr(b.branch, { number: 42, state: 'OPEN', url: 'https://github.com/o/r/pull/42', baseRefName: a.branch })

  // the parent's PR merged (squashed into main on GitHub: origin's main, this clone's local main left behind): the child's
  // next step is Move onto main
  const gh2 = join(rig.home, 'github')
  git(rig.home, 'clone', '-q', '-b', 'main', remote, gh2)
  git(gh2, 'merge', '-q', '--squash', `origin/${a.branch}`)
  git(gh2, 'commit', '-qm', 'A (#41)')
  git(gh2, 'push', '-q', 'origin', 'HEAD:main')
  pr(a.branch, { number: 41, state: 'MERGED', url: 'https://github.com/o/r/pull/41', baseRefName: 'main' })
  await rig.rpc('prRefresh')
  const child = await until(async () => (x => x?.parentMerged && x)((await rig.rpc('state')).workspaces.find((w: any) => w.id === b.id)), 'told its parent merged')
  const v = await rig.rpc('state')
  assert.deepEqual((s => [s?.id, s?.label])(nextStep(child, v.tabs)), ['restack', 'Move onto main'])

  // the user's click: the parent's commit off its branch, its base main, its PR's base main, pushed again; none of the
  // repo's hooks run (P0: a hooks folder as husky's, one an agent can write; Ship's push keeps its own)
  const hooks = join(rig.home, 'hooks')
  const ran = join(rig.home, 'hook-ran')
  mkdirSync(hooks)
  for (const h of ['pre-rebase', 'post-rewrite', 'post-merge', 'pre-merge-commit', 'post-checkout', 'commit-msg']) writeFileSync(join(hooks, h), `#!/bin/sh\necho ${h} >> '${ran}'\n`, { mode: 0o755 })
  git(rig.repo, 'config', 'core.hooksPath', hooks)
  const r = await rig.rpc('wsRestack', { ws: b.id })
  assert.equal(existsSync(ran) ? readFileSync(ran, 'utf8') : '', '', 'no hook ran')
  assert.deepEqual(r, { base: 'main', pushed: true })
  const now = (await rig.rpc('state')).workspaces.find((w: any) => w.id === b.id)
  assert.equal(now.base, 'main')
  assert.equal(now.parent, undefined)
  assert.deepEqual(git(b.path, 'log', '--format=%s', 'origin/main..HEAD').split('\n'), ['B'], "only its own commit past origin's main (fetched: the local one is behind)")
  assert.equal(git(b.path, 'rev-parse', 'HEAD^'), git(b.path, 'rev-parse', 'origin/main'), "on origin's main, the parent's squash in it")
  assert.match(log(), /^gh pr edit 42 --base main$/m)
  assert.equal(git(remote, 'rev-parse', b.branch), git(b.path, 'rev-parse', 'HEAD'), 'pushed')
})

test('Move stack: a stack of three, its bottom PR merged: both above move in order, each PR based on the one below; a conflict stops it', async t => {
  const rig = await fresh(t, { env: { LAKI_PR_SCAN_MS: '3600000' } })
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8' }).trim()
  const remote = join(rig.home, 'remote.git')
  git(rig.home, 'init', '-q', '--bare', remote)
  git(rig.repo, 'remote', 'add', 'origin', remote)
  git(rig.repo, 'push', '-q', 'origin', 'HEAD:main')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const pr = (branch: string, number: number, state: string, base: string) =>
    writeFileSync(join(gh, `pr-${branch.replace(/\//g, '_')}.json`), JSON.stringify({ number, state, url: `https://github.com/o/r/pull/${number}`, baseRefName: base }))
  // a workspace with one commit of its own (file: name), pushed, its PR open against the one below
  const mk = async (name: string, n: number, on?: { id: string; branch: string }, file = `${name}.txt`) => {
    const w = await rig.rpc('wsNew', { project: p.id, preset: 'none', name, ...(on && { on: on.id }) })
    writeFileSync(join(w.path, file), `${name}\n`)
    git(w.path, 'add', '.')
    git(w.path, 'commit', '-qm', name)
    git(w.path, 'push', '-q', 'origin', w.branch)
    pr(w.branch, n, 'OPEN', on?.branch ?? 'main')
    return w
  }
  const a = await mk('feat-a', 41)
  const b = await mk('feat-b', 42, a)
  const c = await mk('feat-c', 43, b)
  const hub = join(rig.home, 'github')
  git(rig.home, 'clone', '-q', '-b', 'main', remote, hub)
  // the bottom one squashed into main on GitHub
  const merge = (w: { branch: string }, n: number) => {
    git(hub, 'pull', '-q', 'origin', 'main')
    git(hub, 'fetch', '-q', 'origin')
    git(hub, 'merge', '-q', '--squash', `origin/${w.branch}`)
    git(hub, 'commit', '-qm', `${w.branch} (#${n})`)
    git(hub, 'push', '-q', 'origin', 'HEAD:main')
    pr(w.branch, n, 'MERGED', 'main')
  }
  merge(a, 41)
  await rig.rpc('prRefresh')
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === b.id)?.parentMerged, 'told its parent merged')
  const v = await rig.rpc('state')
  const bv = v.workspaces.find((w: any) => w.id === b.id)
  assert.equal(stackAbove(bv, v.workspaces), 1)
  assert.deepEqual((s => [s?.label, s?.stack])(nextStep(bv, v.tabs, { above: 1 })), ['Move stack (2)', 2])
  await assert.rejects(rig.rpc('stackMove', { ws: c.id }), /nothing in feat-c's stack to move/)

  const r = await rig.rpc('stackMove', { ws: b.id })
  assert.deepEqual(r, { moved: [{ ws: b.id, base: 'main', pushed: true }, { ws: c.id, base: b.branch, pushed: true }] })
  const log = readFileSync(rig.env.FAKE_LOG, 'utf8')
  assert.match(log, /^gh pr edit 42 --base main$/m)
  assert.match(log, new RegExp(`^gh pr edit 43 --base ${b.branch}$`, 'm'))
  assert.ok(log.indexOf('gh pr edit 42') < log.indexOf('gh pr edit 43'), 'the lower one first')
  assert.deepEqual(git(c.path, 'log', '--format=%s', 'origin/main..HEAD').split('\n'), ['feat-c', 'feat-b'], "B's and C's own commits on origin's main, A's squash below them")
  assert.equal(git(c.path, 'rev-parse', 'HEAD^'), git(b.path, 'rev-parse', 'HEAD'), 'C on B as it is now')
  const after = (await rig.rpc('state')).workspaces
  assert.equal(after.find((w: any) => w.id === c.id).parent, b.id, 'C stays stacked on B')
  assert.equal(after.find((w: any) => w.id === c.id).parentBase, 'main', "its next Move onto: B's base now")
  assert.equal(after.find((w: any) => w.id === b.id).parent, undefined)

  // the second level conflicts (main changed a file C's commit adds too): B's move stays, C as it was
  const d = await mk('feat-d', 51)
  const e = await mk('feat-e', 52, d)
  const f = await mk('feat-f', 53, e, 'shared.txt')
  merge(d, 51)
  writeFileSync(join(hub, 'shared.txt'), 'main\n')
  git(hub, 'add', '.')
  git(hub, 'commit', '-qm', 'shared on main')
  git(hub, 'push', '-q', 'origin', 'HEAD:main')
  await rig.rpc('prRefresh')
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === e.id)?.parentMerged, 'told its parent merged')
  const fWas = git(f.path, 'rev-parse', 'HEAD')
  const r2 = await rig.rpc('stackMove', { ws: e.id })
  assert.deepEqual(r2.moved, [{ ws: e.id, base: 'main', pushed: true }])
  assert.equal(r2.stopped.ws, f.id)
  assert.match(r2.stopped.why, /conflicts \(put back as it was\)/)
  assert.equal(git(f.path, 'rev-parse', 'HEAD'), fWas, 'C untouched')
  assert.equal(git(f.path, 'status', '--porcelain'), '', 'no rebase left half done')
  const now = (await rig.rpc('state')).workspaces
  assert.equal(now.find((w: any) => w.id === e.id).base, 'main', 'B moved')
  assert.equal(now.find((w: any) => w.id === f.id).parent, e.id)
  assert.doesNotMatch(readFileSync(rig.env.FAKE_LOG, 'utf8'), /^gh pr edit 53/m)
})

// S17: Move onto holds the push while the branch has a secret Ship would stop on (its PR's base still moves); a split
// runs none of the repo's hooks, nor its fsmonitor from the split's own git
test('Move onto: a secret in the branch holds its push; split: no hook or fsmonitor of the repo runs', async t => {
  const rig = await fresh(t, { env: { LAKI_PR_SCAN_MS: '3600000' } })
  mkdirSync(rig.env.FAKE_GH)
  const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8' }).trim()
  const remote = join(rig.home, 'remote.git')
  git(rig.home, 'init', '-q', '--bare', remote)
  git(rig.repo, 'remote', 'add', 'origin', remote)
  git(rig.repo, 'push', '-q', 'origin', 'HEAD:main')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'feat-a' })
  writeFileSync(join(a.path, 'a.txt'), 'a\n')
  git(a.path, 'add', '.')
  git(a.path, 'commit', '-qm', 'A')
  git(a.path, 'push', '-q', 'origin', a.branch)
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'feat-b', on: a.id })
  writeFileSync(join(b.path, 'b.txt'), 'STRIPE=sk_live_fakeFAKEfake0123456789\n')
  git(b.path, 'add', '.')
  git(b.path, 'commit', '-qm', 'B')
  const pr = (branch: string, o: object) => writeFileSync(join(rig.env.FAKE_GH, `pr-${branch.replace(/\//g, '_')}.json`), JSON.stringify(o))
  pr(b.branch, { number: 42, state: 'OPEN', url: 'https://github.com/o/r/pull/42', baseRefName: a.branch })
  git(rig.repo, 'merge', '-q', '--ff-only', a.branch)
  git(rig.repo, 'push', '-q', 'origin', 'HEAD:main')
  pr(a.branch, { number: 41, state: 'MERGED', url: 'https://github.com/o/r/pull/41', baseRefName: 'main' })
  await rig.rpc('prRefresh')
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === b.id)?.parentMerged, 'told its parent merged')
  const r = await rig.rpc('wsRestack', { ws: b.id })
  assert.equal(r.pushed, undefined)
  assert.match(r.held, /not pushed: 1 possible secret in it/)
  assert.throws(() => git(remote, 'rev-parse', '--verify', b.branch), 'nothing pushed')
  assert.match(readFileSync(rig.env.FAKE_LOG, 'utf8'), /^gh pr edit 42 --base main$/m)

  // a split: the repo's post-checkout hook and fsmonitor never run
  const ran = join(rig.home, 'ran')
  const hooks = join(rig.home, 'hooks')
  mkdirSync(hooks)
  writeFileSync(join(hooks, 'post-checkout'), `#!/bin/sh\necho hook >> '${ran}'\n`, { mode: 0o755 })
  writeFileSync(join(rig.home, 'fsmon'), `#!/bin/sh\necho fsmonitor $(ps -o args= -p $PPID) >> '${ran}'\n`, { mode: 0o755 })
  const c = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'feat-c' })
  mkdirSync(join(c.path, 'src'))
  writeFileSync(join(c.path, 'README.md'), '# docs\n'.repeat(40))
  writeFileSync(join(c.path, 'src', 'x.ts'), 'export const x = 1\n'.repeat(40))
  git(c.path, 'add', '-A')
  git(c.path, 'commit', '-qm', 'C')
  git(rig.repo, 'config', 'core.hooksPath', hooks)
  git(rig.repo, 'config', 'core.fsmonitor', join(rig.home, 'fsmon'))
  const made = await rig.rpc('wsSplitApply', { ws: c.id })
  assert.equal(made.made.length, 2)
  git(rig.repo, 'config', '--unset', 'core.fsmonitor')
  // the background scans' git (files.ts) is yours to run your fsmonitor; the split's own never does
  const lines = (existsSync(ran) ? readFileSync(ran, 'utf8') : '').split('\n').filter(Boolean)
  assert.deepEqual(lines.filter(l => !/^fsmonitor /.test(l) || /--untracked-files=all|reset --hard|read-tree|commit-tree|merge-base|update-index/.test(l)), [], 'no hook, nor fsmonitor from the split')
})

// R125: a teammate's commit on the PR branch: fetched, Move onto refuses; one that lands after that look, and is fetched
// by someone (an editor) before the push, stays on origin all the same. R126: nor while its agent waits for you
test("Move onto: a commit on origin's branch this one never had is never pushed over; an agent that waits is answered first", async t => {
  const rig = await fresh(t, { env: { LAKI_PR_SCAN_MS: '3600000' } })
  mkdirSync(rig.env.FAKE_GH)
  const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8' }).trim()
  const remote = join(rig.home, 'remote.git')
  git(rig.home, 'init', '-q', '--bare', remote)
  git(rig.repo, 'remote', 'add', 'origin', remote)
  git(rig.repo, 'push', '-q', 'origin', 'HEAD:main')
  const real = execFileSync('/usr/bin/which', ['git'], { encoding: 'utf8' }).trim()
  // an editor's autofetch right before the push, once $HOME/autofetch is there
  writeFileSync(join(rig.home, 'bin/git'), `#!/bin/sh\ncase " $* " in *" push "*) [ -f "$HOME/autofetch" ] && ${real} -C '${rig.repo}' fetch -q origin;; esac\nexec ${real} "$@"\n`, { mode: 0o755 })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const commit = (at: string, f: string) => (writeFileSync(join(at, f), `${f}\n`), git(at, 'add', f), git(at, 'commit', '-qm', f), git(at, 'rev-parse', 'HEAD'))
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'tm-a' })
  commit(a.path, 'a.txt')
  git(a.path, 'push', '-q', 'origin', a.branch)
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'tm-b', on: a.id })
  const tab = await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(b.id)), 'claude up')
  commit(b.path, 'b.txt')
  git(b.path, 'push', '-q', 'origin', b.branch)
  git(b.path, 'commit', '-q', '--amend', '-m', 'b again') // rewritten since its push: its own, no teammate's
  const pr = (branch: string, o: object) => writeFileSync(join(rig.env.FAKE_GH, `pr-${branch.replace(/\//g, '_')}.json`), JSON.stringify(o))
  pr(b.branch, { number: 52, state: 'OPEN', url: 'https://github.com/o/r/pull/52', baseRefName: a.branch })
  git(rig.repo, 'merge', '-q', '--ff-only', a.branch)
  git(rig.repo, 'push', '-q', 'origin', 'HEAD:main')
  pr(a.branch, { number: 51, state: 'MERGED', url: 'https://github.com/o/r/pull/51', baseRefName: 'main' })
  await rig.rpc('prRefresh')
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === b.id)?.parentMerged, 'told its parent merged')
  const hook = (state: string, payload: object) => rig.rpc('hook', { tab: tab.id, state, payload })
  await hook('running', { hook_event_name: 'UserPromptSubmit', prompt: 'more' })
  await hook('waiting', { hook_event_name: 'Notification', message: 'Claude needs your permission to use Bash' })
  await until(async () => (await rig.tab(b.id)).status === 'waiting', 'it waits')
  await assert.rejects(rig.rpc('wsRestack', { ws: b.id }), /waits for your answer in tm-b: answer it first, then move it once its turn ends/)
  await hook('idle', { hook_event_name: 'Stop', last_assistant_message: 'done' })
  await until(async () => (await rig.tab(b.id)).status === 'idle', 'its turn ended')
  // a merge paused in it: refused, what's resolved stays
  git(b.path, 'merge', '-q', '--no-commit', '--no-ff', git(b.path, 'commit-tree', 'HEAD^{tree}', '-p', 'HEAD', '-m', 'side'))
  await assert.rejects(rig.rpc('wsRestack', { ws: b.id }), /a merge is paused in tm-b: continue or abort it first, then move it/)
  git(b.path, 'rev-parse', '--verify', 'MERGE_HEAD')
  git(b.path, 'merge', '--abort')
  // the teammate
  const mate = join(rig.home, 'mate')
  git(rig.home, 'clone', '-q', '-b', b.branch, remote, mate)
  const first = commit(mate, 'mate.txt')
  git(mate, 'push', '-q', 'origin', 'HEAD')
  git(b.path, 'fetch', '-q', 'origin')
  const head = git(b.path, 'rev-parse', 'HEAD')
  await assert.rejects(rig.rpc('wsRestack', { ws: b.id }), /tm-b's branch on origin has 1 commit this one hasn't: pull it in first/)
  assert.deepEqual([git(b.path, 'rev-parse', 'HEAD'), git(remote, 'rev-parse', b.branch)], [head, first])
  git(b.path, 'reset', '-q', '--hard', first) // pulled in
  const second = commit(mate, 'mate2.txt')
  git(mate, 'push', '-q', 'origin', 'HEAD')
  writeFileSync(join(rig.home, 'autofetch'), '')
  const r = await rig.rpc('wsRestack', { ws: b.id })
  assert.equal(r.pushed, undefined)
  assert.match(r.held, /^not pushed: origin's branch has commits this one hasn't: pull them in first$/)
  assert.equal(git(remote, 'rev-parse', b.branch), second, 'theirs stays')
})

// C7: Fold the stack into this workspace: the ones on it, their commits onto its branch, all or nothing
test('Fold: two stacked workspaces fold into their parent, both commits on its branch, their PRs closed, they archived; a conflict moves no ref and pushes nothing', async t => {
  const rig = await fresh(t, { env: { LAKI_PR_SCAN_MS: '3600000' } })
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8' }).trim()
  const remote = join(rig.home, 'remote.git')
  git(rig.home, 'init', '-q', '--bare', remote)
  git(rig.repo, 'remote', 'add', 'origin', remote)
  git(rig.repo, 'push', '-q', 'origin', 'HEAD:main')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const commit = (path: string, file: string, text: string, msg: string) => (writeFileSync(join(path, file), text), git(path, 'add', '.'), git(path, 'commit', '-qm', msg))
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'fa' })
  commit(a.path, 'a.txt', 'a\n', 'A')
  git(a.path, 'push', '-q', 'origin', a.branch)
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'fb', on: a.id })
  commit(b.path, 'b.txt', 'b\n', 'B')
  const c = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'fc', on: b.id })
  commit(c.path, 'c.txt', 'c\n', 'C')
  const pr = (branch: string, o: object) => writeFileSync(join(gh, `pr-${branch.replace(/\//g, '_')}.json`), JSON.stringify(o))
  pr(a.branch, { number: 41, state: 'OPEN', url: 'https://github.com/o/r/pull/41', baseRefName: 'main' })
  pr(b.branch, { number: 42, state: 'OPEN', url: 'https://github.com/o/r/pull/42', baseRefName: a.branch })
  writeFileSync(join(gh, `pr-${c.branch.replace(/\//g, '_')}.json`), 'no pull requests found for branch')
  await rig.rpc('prRefresh')
  await until(async () => (await rig.rpc('state')).workspaces.filter((w: any) => w.pr).length === 2, 'PRs scanned')
  assert.ok(Object.hasOwn(AGENT_NO, 'stackFold'), "the user's, never an agent's")
  await assert.rejects(rig.rpc('stackFold', { ws: c.id }), /nothing is stacked on fc/)
  assert.deepEqual((await rig.rpc('stackFold', { ws: a.id, dry: true })).kids.map((k: any) => [k.name, k.pr]), [['fb', 42], ['fc', undefined]], 'the list to confirm, the one below first')

  // R86: a child with a new file not in git: refused before anything moves, its path named
  writeFileSync(join(c.path, 'notes-new.txt'), 'not in git\n')
  const before = git(a.path, 'rev-parse', 'HEAD')
  await assert.rejects(rig.rpc('stackFold', { ws: a.id }), /fc has a new file not in git \(notes-new\.txt\): commit or remove it first/)
  assert.equal(git(a.path, 'rev-parse', 'HEAD'), before, 'nothing moved')
  assert.doesNotMatch(readFileSync(rig.env.FAKE_LOG, 'utf8'), /gh pr close/, 'no PR closed')
  rmSync(join(c.path, 'notes-new.txt'))
  writeFileSync(join(a.path, 'fa-scratch.txt'), 'its own\n') // the one folded into keeps its files: never a refusal

  // a conflict first: c's file changed on b's branch after c was cut, c changes it too: nothing moves, nothing pushed
  const conflictWorld = { aTip: git(a.path, 'rev-parse', 'HEAD'), remoteTip: git(remote, 'rev-parse', a.branch) }
  commit(c.path, 'b.txt', 'c wants this\n', 'C2')
  commit(b.path, 'b.txt', 'b wants that\n', 'B2')
  const cTip = git(c.path, 'rev-parse', 'HEAD')
  await assert.rejects(rig.rpc('stackFold', { ws: a.id }), /fc's commit [0-9a-f]{7} conflicts with fa .*: nothing moved/)
  rmSync(join(a.path, 'fa-scratch.txt'))
  assert.equal(git(a.path, 'rev-parse', 'HEAD'), conflictWorld.aTip, "its branch didn't move")
  assert.equal(git(c.path, 'rev-parse', 'HEAD'), cTip, "nor the child's")
  assert.equal(git(remote, 'rev-parse', a.branch), conflictWorld.remoteTip, 'nothing pushed')
  assert.equal(git(a.path, 'status', '--porcelain'), '', 'its worktree as it was')
  assert.deepEqual((await rig.rpc('state')).workspaces.filter((w: any) => [b.id, c.id].includes(w.id) && !w.archived).length, 2, 'none archived')

  // clean: c's clashing commit dropped. B's patch already on fa (as when the one below moved onto a new base): left out,
  // not a conflict. The push fails (its remote gone): folded here only, the others, their PRs and worktrees as they were
  git(c.path, 'reset', '-q', '--hard', 'HEAD~1')
  git(b.path, 'reset', '-q', '--hard', 'HEAD~1')
  git(a.path, 'cherry-pick', git(b.path, 'rev-parse', 'HEAD'))
  renameSync(remote, `${remote}.away`)
  const held = await rig.rpc('stackFold', { ws: a.id })
  assert.deepEqual([held.commits, held.pushed, held.folded], [1, undefined, []])
  assert.match(held.held, /^not pushed/)
  assert.doesNotMatch(readFileSync(rig.env.FAKE_LOG, 'utf8'), /gh pr close/)
  assert.equal((await rig.rpc('state')).workspaces.filter((w: any) => [b.id, c.id].includes(w.id) && !w.archived).length, 2, 'none archived')
  renameSync(`${remote}.away`, remote)
  // again, its remote back: nothing to pick twice, pushed, theirs closed, they archived
  const r = await rig.rpc('stackFold', { ws: a.id })
  assert.deepEqual([r.commits, r.pushed], [0, true])
  assert.deepEqual(git(a.path, 'log', '--format=%s', 'main..HEAD').split('\n'), ['C', 'B', 'A'])
  assert.equal(git(remote, 'rev-parse', a.branch), git(a.path, 'rev-parse', 'HEAD'), 'pushed')
  assert.match(readFileSync(rig.env.FAKE_LOG, 'utf8'), /^gh pr close 42 --comment Folded into #41$/m)
  const ws = (await rig.rpc('state')).workspaces
  assert.ok([b.id, c.id].every(id => !ws.some((w: any) => w.id === id && !w.archived)), 'both archived')
})
