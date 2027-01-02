// Deleted workspaces' trash (wsTrash.ts): a worktree deleted with an uncommitted file keeps it under refs/laki/trash/<id>;
// Restore makes the worktree again on its branch with the file back; past settings.wsTrashDays the record and its ref go
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until, shared } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

const hasRef = (repo: string, ref: string) => {
  try {
    return !!execFileSync('git', ['-C', repo, 'rev-parse', '-q', '--verify', ref], { encoding: 'utf8' }).trim()
  } catch {
    return false
  }
}

test('trash: a deleted worktree with an uncommitted file comes back with it; one past its days goes, its ref too; a clean one is not kept', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'draft' })
  writeFileSync(join(ws.path, 'draft.txt'), 'only here\n')
  assert.deepEqual(await rig.rpc('wsRm', { id: ws.id }), { ok: true, trashed: true })
  assert.ok(!existsSync(ws.path), 'its folder went')
  assert.ok(hasRef(rig.repo, `refs/laki/trash/${ws.id}`))
  const [rec] = await rig.rpc('wsTrashList')
  assert.equal(rec.id, ws.id)
  assert.equal(rec.dirty, 1)
  const back = await rig.rpc('wsTrashRestore', { id: ws.id })
  assert.equal(back.path, ws.path)
  assert.equal(readFileSync(join(back.path, 'draft.txt'), 'utf8'), 'only here\n')
  assert.equal(execFileSync('git', ['-C', back.path, 'branch', '--show-current'], { encoding: 'utf8' }).trim(), ws.branch)
  assert.deepEqual((await rig.rpc('state')).workspaces.filter((w: any) => w.id === ws.id).map((w: any) => w.name), [ws.name])
  assert.deepEqual(await rig.rpc('wsTrashList'), [])
  assert.ok(!hasRef(rig.repo, `refs/laki/trash/${ws.id}`), 'its ref went with Restore')
  // nothing of its own: deleted as before, nothing kept
  const clean = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'clean' })
  assert.equal((await rig.rpc('wsRm', { id: clean.id }))?.trashed, undefined)
  // past its days: tidied, its ref gone
  writeFileSync(join(back.path, 'draft.txt'), 'again\n')
  await rig.rpc('wsRm', { id: back.id })
  assert.equal((await rig.rpc('wsTrashList')).length, 1)
  await rig.rpc('wsTrashTidy', { now: Date.now() + 29 * 86400e3 })
  assert.equal((await rig.rpc('wsTrashList')).length, 1, 'within 30 days: kept')
  await rig.rpc('wsTrashTidy', { now: Date.now() + 31 * 86400e3 })
  assert.deepEqual(await rig.rpc('wsTrashList'), [])
  assert.ok(!hasRef(rig.repo, `refs/laki/trash/${back.id}`))
  // an agent's: the user's alone
  const other = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'other' })
  const tab = (await until(() => rig.tab(other.id), 'its agent')).id
  for (const m of ['wsTrashList', 'wsTrashRestore', 'wsTrashRm']) await assert.rejects(rig.rpc(m, { id: back.id, from: { ws: other.id, tab } }), /it's the user's/, m)
})

// its agent tab comes back with its chat and account: asleep (no agent starts by itself), resumed as a look wakes it, in
// that account's folder; a chat whose transcript is gone starts a new one and the workspace's log says so
test('trash: Restore brings its agent tab back asleep, its chat resumed on the first look; a gone chat starts anew', async t => {
  const rig = await world(t)
  await rig.rpc('settingsSet', { devMode: true }) // the workspace's log (devLog)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  mkdirSync(join(rig.env.HOME, '.claude'), { recursive: true })
  const a = await rig.rpc('accountAdd', { agent: 'claude', name: 'Work' })
  await rig.rpc('settingsSet', { presets: [{ name: 'claude', agent: 'claude' }, { name: 'work', agent: 'claude', account: a.id }] })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'work', name: 'chat' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat id')
  assert.equal(tab.account, a.id)
  const chats = join(rig.env.HOME, '.claude', 'projects', 'x')
  mkdirSync(chats, { recursive: true })
  writeFileSync(join(chats, `${tab.resumeId}.jsonl`), '{}\n') // its transcript, where claude keeps it
  writeFileSync(join(ws.path, 'draft.txt'), 'only here\n')
  assert.equal((await rig.rpc('wsRm', { id: ws.id })).trashed, true)
  const kept = (await rig.rpc('wsTrashList'))[0].tabs
  assert.deepEqual(kept, [{ kind: 'agent', name: tab.name, preset: 'claude', profile: 'work', account: a.id, resumeId: tab.resumeId, usedAt: kept[0].usedAt }])
  assert.ok(kept[0].usedAt <= Date.now())
  const starts = () => rig.fakeLog().filter(l => l.bin === 'claude' && l.args.includes('--resume')).length
  const before = starts()
  const back = await rig.rpc('wsTrashRestore', { id: ws.id })
  assert.equal(readFileSync(join(back.path, 'draft.txt'), 'utf8'), 'only here\n')
  const tabs = (await rig.rpc('state')).tabs.filter((x: any) => x.workspace === back.id)
  assert.equal(tabs.length, 1)
  assert.equal(tabs[0].resumeId, tab.resumeId)
  assert.equal(tabs[0].account, a.id)
  assert.equal(JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).tabs.find((x: any) => x.id === tabs[0].id).usedAt, kept[0].usedAt, 'its own: an old one stays asleep through a restart')
  await new Promise(r => setTimeout(r, 500))
  assert.equal(starts(), before, 'asleep: not started by itself')
  await rig.rpc('tabWake', { tab: tabs[0].id })
  const run = await until(() => rig.fakeLog().filter(l => l.bin === 'claude' && l.args.includes('--resume')).at(before), 'resumed as it was looked at')
  assert.equal(run.args[run.args.indexOf('--resume') + 1], tab.resumeId)
  assert.equal(run.env.CLAUDE_CONFIG_DIR, a.dir, "in its account's folder")
  // gone: its transcript removed before the restore
  const id2 = (await until(async () => (await rig.tab(back.id))?.resumeId, 'its chat id again')) as string
  writeFileSync(join(back.path, 'draft.txt'), 'again\n')
  await rig.rpc('wsRm', { id: back.id })
  rmSync(chats, { recursive: true, force: true })
  const again = await rig.rpc('wsTrashRestore', { id: back.id })
  const t2 = (await rig.rpc('state')).tabs.find((x: any) => x.workspace === again.id)
  assert.equal(t2.resumeId, undefined, 'a new chat')
  assert.ok((await rig.rpc('logs', { key: `ws:${again.id}` })).some((l: any) => l.text.includes(`chat (${id2}) is gone`)), 'said in its log')
})

test("trash: git can't keep a dirty worktree's files (its ref can't be written): wsRm refuses, the folder and file stay; allowLose deletes it", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'draft' })
  writeFileSync(join(ws.path, 'draft.txt'), 'only here\n')
  // refs/laki/trash a file: git can't make refs/laki/trash/<id> under it
  mkdirSync(join(rig.repo, '.git', 'refs', 'laki'), { recursive: true })
  writeFileSync(join(rig.repo, '.git', 'refs', 'laki', 'trash'), 'not a folder\n')
  await assert.rejects(rig.rpc('wsRm', { id: ws.id }), /couldn't be kept in the trash .*nothing was deleted/)
  assert.equal(readFileSync(join(ws.path, 'draft.txt'), 'utf8'), 'only here\n', 'its file stays')
  assert.ok((await rig.rpc('state')).workspaces.some((w: any) => w.id === ws.id), 'still a workspace')
  assert.deepEqual(await rig.rpc('wsTrashList'), [])
  // the user's second yes: deleted without the trash
  assert.equal((await rig.rpc('wsRm', { id: ws.id, allowLose: true }))?.trashed, undefined)
  assert.ok(!existsSync(ws.path), 'its folder went')
})

test("trash: Restore keeps a tab's model, mode, queue and draft; its queue comes back held, nothing sent as it wakes", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'ctx', model: 'opus', perm: 'plan' })
  const tab = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat id')
  await rig.rpc('queueSet', { tab: tab.id, queue: ['next one', 'then this'], was: [] })
  await rig.rpc('tabDraft', { tab: tab.id, text: 'half typed' })
  writeFileSync(join(ws.path, 'wip.txt'), 'wip\n')
  assert.equal((await rig.rpc('wsRm', { id: ws.id })).trashed, true)
  const kept = (await rig.rpc('wsTrashList')).find((r: any) => r.id === ws.id).tabs[0]
  assert.deepEqual([kept.model, kept.perm, kept.queue, kept.draft], ['opus', 'plan', ['next one', 'then this'], 'half typed'])
  const back = await rig.rpc('wsTrashRestore', { id: ws.id })
  const t2 = (await rig.rpc('state')).tabs.find((x: any) => x.workspace === back.id)
  assert.deepEqual([t2.model, t2.perm, t2.queue, t2.queueHeld], ['opus', 'plan', ['next one', 'then this'], true])
  assert.equal((await rig.rpc('tabDraft', { tab: t2.id })).text, 'half typed')
  const runs = () => rig.fakeLog().filter(l => l.bin === 'claude')
  const before = runs().length
  await rig.rpc('tabWake', { tab: t2.id })
  const run = await until(() => runs().at(before), 'woken') // its chat file never written here: a new chat, its model kept
  assert.equal(run.args[run.args.indexOf('--model') + 1], 'opus')
  await new Promise(r => setTimeout(r, 500))
  assert.deepEqual((await rig.rpc('state')).tabs.find((x: any) => x.id === t2.id).queue, ['next one', 'then this'], 'held: not sent as it woke')
})

// branchTidy.ts: a merged branch Laki made goes with its workspace once that's gone for good (git branch -d); one with
// work of its own, checked out elsewhere, or kept by the trash stays (the trash's goes as its record does)
test('branches: a merged one Laki made goes with its workspace; unmerged, checked out elsewhere, or in the trash it stays', async t => {
  const rig = await world(t)
  const g = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, ...a], { env: rig.env, encoding: 'utf8' }).trim()
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const made = async (name: string, merge: boolean) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name })
    writeFileSync(join(ws.path, `${name}.txt`), `${name}\n`)
    g(ws.path, 'add', '-A')
    g(ws.path, 'commit', '-qm', name)
    if (merge) g(rig.repo, 'merge', '-q', '--no-ff', '-m', `merge ${name}`, ws.branch)
    return ws
  }
  const head = (b: string) => hasRef(rig.repo, `refs/heads/${b}`)
  const merged = await made('merged', true)
  assert.equal(g(rig.repo, 'branch', '--show-current'), merged.base, 'merged into its base')
  assert.equal((await rig.rpc('wsRm', { id: merged.id }))?.trashed, undefined)
  assert.ok(!head(merged.branch), 'its branch went: Laki made it and its base has it')
  await rig.rpc('settingsSet', { wsTrashDays: 0 }) // the trash off: its unpushed commit isn't kept there
  const mine = await made('mine', false)
  await rig.rpc('wsRm', { id: mine.id })
  assert.ok(head(mine.branch), 'work of its own: kept (git branch -d would refuse it)')
  const there = await made('there', true)
  const elsewhere = join(rig.repo, '..', 'elsewhere')
  g(rig.repo, 'worktree', 'add', '-q', '-f', elsewhere, there.branch)
  await rig.rpc('wsRm', { id: there.id })
  assert.ok(head(there.branch), 'checked out in another worktree: kept')
  g(rig.repo, 'worktree', 'remove', '--force', elsewhere)
  await rig.rpc('settingsSet', { wsTrashDays: 30 })
  const kept = await made('kept', true)
  writeFileSync(join(kept.path, 'draft.txt'), 'only here\n')
  assert.equal((await rig.rpc('wsRm', { id: kept.id }))?.trashed, true)
  assert.ok(head(kept.branch), 'in the trash: kept, Restore puts it back on it')
  await rig.rpc('wsTrashTidy', { now: Date.now() + 31 * 86400e3 })
  assert.ok(!head(kept.branch), 'gone for good past its days: its branch too')
  assert.match(rig.out, new RegExp(`its branch ${kept.branch} deleted \\(merged into ${kept.base}; made by its workspace\\)`), 'the trash kept it as made by Laki')
  assert.match(rig.out, new RegExp(`its branch ${merged.branch} deleted \\(merged into ${merged.base}; made by its workspace\\)`))
})

test("branches: Clean up merged… lists Laki's merged branches with no workspace, each with its rule; deletes them only", async t => {
  const rig = await world(t)
  const g = (...a: string[]) => execFileSync('git', ['-C', rig.repo, ...a], { env: rig.env, encoding: 'utf8' }).trim()
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'live' }) // merged (nothing on it yet), but a workspace's
  const base = g('branch', '--show-current')
  g('branch', 'laki/old', base)
  g('branch', 'feature', base) // merged, but not Laki's
  g('checkout', '-q', '-b', 'laki/wip')
  writeFileSync(join(rig.repo, 'wip.txt'), 'wip\n')
  g('add', '-A')
  g('commit', '-qm', 'wip') // Laki's, unmerged
  g('checkout', '-q', base)
  const { list } = await rig.rpc('branchTidy', { dry: true })
  assert.deepEqual(list, [{ project: p.id, branch: 'laki/old', rule: "starts with laki/ (Settings' prefix)" }])
  const tab = (await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })).id
  await assert.rejects(rig.rpc('branchTidy', { dry: false, from: { ws: ws.id, tab } }), /it's the user's/)
  const r = await rig.rpc('branchTidy', { dry: false, only: list })
  assert.deepEqual(r.gone.map((b: any) => b.branch), ['laki/old'])
  assert.deepEqual(g('branch', '--format=%(refname:short)').split('\n').sort(), [base, 'feature', ws.branch, 'laki/wip'].sort())
  assert.deepEqual((await rig.rpc('branchTidy', { dry: true })).list, [])
})

// R109: git can't add a folder with a repo of its own and no commit (git init): archiving would lose every uncommitted
// file, so it's refused before anything stops, but on the user's second yes
test("archive: files git can't keep refuse it, the folder, files and tabs as they were; the user's allowLose archives it, an agent's is refused", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'nested' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  writeFileSync(join(ws.path, 'work.txt'), 'only here\n')
  mkdirSync(join(ws.path, 'inner'))
  execFileSync('git', ['init', '-q', join(ws.path, 'inner')])
  await assert.rejects(rig.rpc('wsArchive', { id: ws.id }), /nested was not archived: its uncommitted files couldn't be kept \((error|fatal): .*inner.*\)\. Nothing was deleted/)
  assert.equal(readFileSync(join(ws.path, 'work.txt'), 'utf8'), 'only here\n')
  const now = await rig.rpc('state')
  assert.ok(!now.workspaces.find((w: any) => w.id === ws.id).archived, 'not archived')
  assert.notEqual(now.tabs.find((x: any) => x.id === tab.id).status, 'exited', 'its tab still runs')
  await assert.rejects(rig.rpc('wsArchive', { id: ws.id, allowLose: true, from: { ws: ws.id, tab: tab.id } }), /an agent can't archive a workspace whose uncommitted files git can't keep/)
  assert.ok(existsSync(join(ws.path, 'work.txt')))
  await rig.rpc('wsArchive', { id: ws.id, allowLose: true })
  assert.ok((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).archived)
  assert.ok(!existsSync(ws.path), 'its folder went')
})

// R130: its own files first, the checkout's copy (settings.copyUntracked) only where it has none: with its branch moved on,
// the copy stood in their way
test('R130: Restore puts its own notes.txt back, not the checkout’s, its branch moved meanwhile; from the archive and the trash', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { copyUntracked: true })
  t.after(() => rig.rpc('settingsSet', { copyUntracked: undefined }).catch(() => {}))
  const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8', stdio: 'pipe' }).trim()
  writeFileSync(join(rig.repo, 'notes.txt'), 'the checkout’s\n')
  writeFileSync(join(rig.repo, 'local.env'), 'KEY=fake-one\n')
  t.after(() => ['notes.txt', 'local.env'].forEach(f => rmSync(join(rig.repo, f), { force: true })))
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'copies' })
  await until(() => existsSync(join(ws.path, 'notes.txt')), 'the copy')
  writeFileSync(join(ws.path, 'notes.txt'), 'its own\n')
  // a commit on its branch while it's away, made without a checkout of it
  const move = () => git(rig.repo, 'update-ref', `refs/heads/${ws.branch}`, git(rig.repo, 'commit-tree', `${ws.branch}^{tree}`, '-p', ws.branch, '-m', 'meanwhile'))
  const back = async () => {
    const w = (await rig.rpc('state')).workspaces.find((x: any) => x.id === ws.id)
    assert.equal(w.unrestored, undefined)
    assert.equal(readFileSync(join(ws.path, 'notes.txt'), 'utf8'), 'its own\n')
    assert.equal(readFileSync(join(ws.path, 'local.env'), 'utf8'), 'KEY=fake-one\n')
  }
  await rig.rpc('wsArchive', { id: ws.id })
  move()
  await rig.rpc('wsRestore', { id: ws.id })
  await back()
  assert.equal((await rig.rpc('wsRm', { id: ws.id })).trashed, true)
  move()
  await rig.rpc('wsTrashRestore', { id: ws.id })
  await back()
})

// R128: a merge or a rebase git paused is in the worktree's own git dir: it would go with the folder
test('R128: an archive is refused while a merge or a rebase is paused, its tabs running; aborted, it archives; a delete names it', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, GIT_SEQUENCE_EDITOR: 'sed -i.bak s/^pick/edit/' } }).trim()
  const add = (at: string, f: string, text: string) => (writeFileSync(join(at, f), text), git(at, 'add', f), git(at, 'commit', '-qm', `${f} ${text}`))
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'merging' })
  const tab = await until(() => rig.tab(a.id), 'its agent')
  const gitDir = git(a.path, 'rev-parse', '--absolute-git-dir')
  git(a.path, 'checkout', '-qb', 'other')
  add(a.path, 'one.txt', 'theirs')
  git(a.path, 'checkout', '-q', a.branch)
  add(a.path, 'one.txt', 'ours')
  assert.throws(() => git(a.path, 'merge', 'other'))
  await assert.rejects(rig.rpc('wsArchive', { id: a.id }), /merging was not archived: a merge is paused in it\. Continue or abort it first\. Nothing was removed/)
  assert.ok(existsSync(join(gitDir, 'MERGE_HEAD')))
  assert.equal((await rig.rpc('wsPeek', { id: a.id })).op, 'merge')
  const s = await rig.rpc('state')
  assert.ok(!s.workspaces.find((w: any) => w.id === a.id).archived)
  assert.notEqual(s.tabs.find((x: any) => x.id === tab.id).status, 'exited', 'its tab still runs')
  git(a.path, 'merge', '--abort')
  await rig.rpc('wsArchive', { id: a.id })
  assert.ok((await rig.rpc('state')).workspaces.find((w: any) => w.id === a.id).archived)
  // a rebase stopped at edit: nothing uncommitted, so Archive if clean would have taken it
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'editing' })
  add(b.path, 'two.txt', '1')
  add(b.path, 'two.txt', '2')
  git(b.path, 'rebase', '-i', 'HEAD~2')
  assert.equal(git(b.path, 'status', '--porcelain'), '', 'clean')
  await assert.rejects(rig.rpc('wsArchive', { id: b.id, ifClean: true }), /a rebase is paused in it/)
  assert.ok(existsSync(b.path))
  await rig.rpc('wsRm', { id: b.id }) // a delete is still yours to say
  assert.ok(!existsSync(b.path))
})

// R135: a folder that isn't there (a volume unplugged) was taken for a clean one
test("an archive if clean of a workspace whose folder isn't there is refused; its files are there once it's back; yours still goes", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'unplugged' })
  writeFileSync(join(ws.path, 'mine.txt'), 'x')
  renameSync(ws.path, `${ws.path}-away`)
  await assert.rejects(rig.rpc('wsArchive', { id: ws.id, ifClean: true }), /was not archived: its folder isn't at .+ now, so its uncommitted files can't be checked/)
  assert.ok(!(await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).archived)
  renameSync(`${ws.path}-away`, ws.path)
  assert.equal(readFileSync(join(ws.path, 'mine.txt'), 'utf8'), 'x')
  assert.equal((await rig.rpc('wsPeek', { id: ws.id })).dirty, 1)
  assert.deepEqual(await rig.rpc('wsArchive', { id: ws.id, ifClean: true }), { dirty: 1 })
  renameSync(ws.path, `${ws.path}-away`)
  await rig.rpc('wsArchive', { id: ws.id })
  assert.ok((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).archived)
})

// R110: commits on a detached HEAD are on no branch once the worktree goes: a branch of their own first
test('a detached HEAD: its commits kept on <branch>-detached by archive and delete, trash on or off; none made when a branch has them', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim()
  const heads = (sha: string) => git(rig.repo, 'for-each-ref', '--contains', sha, '--format=%(refname:short)', 'refs/heads').split('\n').filter(Boolean)
  const loose = (at: string, f: string) => (git(at, 'checkout', '-q', '--detach'), writeFileSync(join(at, f), `${f}\n`), git(at, 'add', f), git(at, 'commit', '-qm', f), git(at, 'rev-parse', 'HEAD'))
  // archived (clean by git status), then restored
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'loose' })
  const one = loose(a.path, 'one.txt')
  assert.deepEqual(heads(one), [])
  assert.deepEqual(await rig.rpc('wsArchive', { id: a.id, ifClean: true }), { detached: { branch: `${a.branch}-detached`, commits: 1 } })
  assert.deepEqual(heads(one), [`${a.branch}-detached`])
  await rig.rpc('wsRestore', { id: a.id })
  assert.deepEqual(heads(one), [`${a.branch}-detached`])
  // deleted, kept in the trash; then restored: the first name is taken
  const two = loose(a.path, 'two.txt')
  assert.deepEqual(await rig.rpc('wsRm', { id: a.id }), { ok: true, trashed: true, detached: { branch: `${a.branch}-detached-2`, commits: 1 } })
  await rig.rpc('wsTrashRestore', { id: a.id })
  assert.deepEqual(heads(two), [`${a.branch}-detached-2`])
  // the trash off
  await rig.rpc('settingsSet', { wsTrashDays: 0 })
  const three = loose(a.path, 'three.txt')
  assert.deepEqual(await rig.rpc('wsRm', { id: a.id }), { ok: true, detached: { branch: `${a.branch}-detached-3`, commits: 1 } })
  assert.deepEqual(heads(three), [`${a.branch}-detached-3`])
  // on its branch, or detached where a branch is: nothing made
  const count = () => git(rig.repo, 'for-each-ref', '--format=%(refname)', 'refs/heads').split('\n').length
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'plain' })
  const c = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'there' })
  git(c.path, 'checkout', '-q', '--detach')
  const n = count()
  for (const w of [b, c]) assert.equal((await rig.rpc('wsArchive', { id: w.id }))?.detached, undefined)
  assert.equal(count(), n)
})

// R111: a workspace's kept files are at refs/laki/trash/<its id>: a later one of the same id would write over them
test('trash: a new workspace never takes the id of one in the trash; an old pair of equal ids is kept side by side', async t => {
  const rig = await fresh(t) // state.json edited below, the daemon stopped
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
  const first = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'same' })
  assert.equal(first.id, 'same')
  git(first.path, 'branch', '-m', 'mine/first') // its laki/same free again
  await until(async () => (await rig.rpc('state')).workspaces[0].branch === 'mine/first', 'the rename followed')
  writeFileSync(join(first.path, 'first.txt'), 'first\n')
  assert.equal((await rig.rpc('wsRm', { id: 'same' })).trashed, true)
  const second = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'same' })
  assert.match(second.id, /^same-\w+$/)
  // as an earlier Laki left it: the live one with the trashed one's id
  await rig.stop()
  const file = join(rig.data, 'state.json')
  const state = JSON.parse(readFileSync(file, 'utf8'))
  state.workspaces.find((w: any) => w.id === second.id).id = 'same'
  writeFileSync(file, JSON.stringify(state))
  await rig.start()
  writeFileSync(join(second.path, 'second.txt'), 'second\n')
  assert.equal((await rig.rpc('wsRm', { id: 'same' })).trashed, true)
  const list = await rig.rpc('wsTrashList')
  assert.equal(list.length, 2)
  const [now, old] = [list.find((r: any) => r.id === 'same'), list.find((r: any) => r.id !== 'same')]
  assert.equal(old.branch, 'mine/first')
  // each its own file; the live one gone, its own id back
  const a = await rig.rpc('wsTrashRestore', { id: old.id })
  assert.equal(readFileSync(join(a.path, 'first.txt'), 'utf8'), 'first\n')
  assert.ok(!existsSync(join(a.path, 'second.txt')))
  const b = await rig.rpc('wsTrashRestore', { id: now.id })
  assert.equal(b.id, 'same')
  assert.equal(readFileSync(join(b.path, 'second.txt'), 'utf8'), 'second\n')
})

// R113: git status, git add -A and Ship say nothing of an edit in a file marked skip-worktree or assume-unchanged
test('R113: an edit in a file git was told not to look at: Archive if clean counts it, archive and delete keep it for Restore; Ship does not have it', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const run = (at: string, ...a: string[]) => execFileSync('git', ['-C', at, ...a], { encoding: 'utf8' }).trim()
  const files = { 'config local.yml': '--skip-worktree', 'hush.yml': '--assume-unchanged', 'same.yml': '--skip-worktree', 'gone.yml': '--skip-worktree' }
  for (const f of Object.keys(files)) writeFileSync(join(rig.repo, f), 'theirs\n')
  run(rig.repo, 'add', '-A')
  run(rig.repo, 'commit', '-qm', 'configs')
  for (const f of ['config local.yml', 'hush.yml']) {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
    for (const [name, bit] of Object.entries(files)) run(ws.path, 'update-index', bit, name)
    rmSync(join(ws.path, 'gone.yml')) // deleted by hand: no edit
    writeFileSync(join(ws.path, 'same.yml'), 'theirs\n') // written again, the same
    assert.equal((await rig.rpc('wsArchive', { id: ws.id, ifClean: true }))?.dirty, undefined, 'nothing of its own')
    await rig.rpc('wsRestore', { id: ws.id })
    for (const [name, bit] of Object.entries(files)) run(ws.path, 'update-index', bit, name)
    writeFileSync(join(ws.path, f), 'mine\n')
    assert.equal(run(ws.path, 'status', '--porcelain'), '', 'git says nothing')
    const index = run(ws.path, 'ls-files', '-v')
    assert.deepEqual((await rig.rpc('shipDraft', { ws: ws.id })).files.map((x: any) => x.path), [])
    await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x' }), /nothing to ship: no changes/)
    // looked at by several at once: each sees it
    assert.deepEqual((await Promise.all(Array.from({ length: 6 }, () => rig.rpc('wsPeek', { id: ws.id })))).map((x: any) => x.dirty), Array(6).fill(1))
    assert.deepEqual(await rig.rpc('wsArchive', { id: ws.id, ifClean: true }), { dirty: 1 })
    assert.deepEqual([(await rig.rpc('wsPeek', { id: ws.id })).dirty, run(ws.path, 'ls-files', '-v')], [1, index], 'its own index as it was')
    await rig.rpc('wsArchive', { id: ws.id })
    assert.ok(!existsSync(ws.path))
    await rig.rpc('wsRestore', { id: ws.id })
    assert.equal(readFileSync(join(ws.path, f), 'utf8'), 'mine\n')
    // deleted: the same, marked again
    run(ws.path, 'update-index', files[f as keyof typeof files], f)
    assert.equal((await rig.rpc('wsRm', { id: ws.id })).trashed, true)
    await rig.rpc('wsTrashRestore', { id: ws.id })
    assert.equal(readFileSync(join(ws.path, f), 'utf8'), 'mine\n')
  }
})

// R114: the kept copy is taken once its tabs have ended, not while they still write
test('R114: what a tab still writes as its workspace is archived or deleted is in the copy Restore brings back', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  // counts into a file of the worktree and one outside it, always the pair; told to stop (SIGHUP), it takes a moment more
  const script = join(rig.home, 'count.sh')
  writeFileSync(script, "trap 'n=0' HUP\ni=0 n=-1\nwhile [ $n -ne 20 ]; do i=$((i+1)); echo $i > mine.txt; echo $i > \"$1\"; [ $n -ge 0 ] && n=$((n+1)); sleep 0.02; done\n")
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'count' })
  const count = async (name: string) => {
    const out = join(rig.home, name)
    const tab = await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })
    await until(async () => (await rig.screen(tab.id)).trim(), 'its prompt')
    await rig.rpc('input', { tab: tab.id, data: `exec sh '${script}' '${out}'\r` })
    await until(() => existsSync(out) && Number(readFileSync(out, 'utf8')) > 5, 'it counts')
    return { out: () => Number(readFileSync(out, 'utf8')), at: Number(readFileSync(out, 'utf8')) }
  }
  const mine = () => Number(readFileSync(join(ws.path, 'mine.txt'), 'utf8'))
  const a = await count('archived.txt')
  await rig.rpc('wsArchive', { id: ws.id })
  assert.ok(!existsSync(ws.path))
  await rig.rpc('wsRestore', { id: ws.id })
  assert.ok(mine() >= a.at + 20, 'its last writes too')
  assert.equal(mine(), a.out())
  rmSync(join(ws.path, 'mine.txt'))
  const b = await count('deleted.txt')
  assert.equal((await rig.rpc('wsRm', { id: ws.id })).trashed, true)
  assert.equal((await rig.rpc('wsTrashList')).filter((r: any) => r.id.startsWith(ws.id)).length, 1, 'one record')
  await rig.rpc('wsTrashRestore', { id: ws.id })
  assert.ok(mine() >= b.at + 20)
  assert.equal(mine(), b.out())
})

// one at a time: another archive or delete, while the first waits for its terminals, would remove the worktree under it
test('two archives or deletes of a workspace at once: the second is refused, the files kept once', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'twice' })
  writeFileSync(join(ws.path, 'mine.txt'), 'only here\n')
  const up = async () => {
    const tab = await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })
    await until(async () => (await rig.screen(tab.id)).trim(), 'its prompt')
    await rig.rpc('input', { tab: tab.id, data: `exec sh -c 'trap "sleep 1; exit" HUP; echo is-up; while :; do sleep 0.05; done'\r` }) // a second to end
    await until(async () => /^is-up/m.test(await rig.screen(tab.id)), 'it runs')
  }
  for (const [first, back] of [['wsArchive', 'wsRestore'], ['wsRm', 'wsTrashRestore']]) {
    await up()
    const going = rig.rpc(first, { id: ws.id })
    await new Promise(ok => setTimeout(ok, 300))
    for (const m of ['wsArchive', 'wsRm']) await assert.rejects(rig.rpc(m, { id: ws.id }), /twice is being archived or deleted already/)
    await going
    assert.ok(!existsSync(ws.path))
    await rig.rpc(back, { id: ws.id })
    assert.equal(readFileSync(join(ws.path, 'mine.txt'), 'utf8'), 'only here\n')
  }
})

// R385: what slows git here: a hook of the repo's own, a second before each ref it writes while <repo>/.git/slow is there
const slowRefs = (repo: string) => {
  const slow = join(repo, '.git', 'slow')
  mkdirSync(join(repo, '.git', 'hooks'), { recursive: true })
  writeFileSync(join(repo, '.git', 'hooks', 'reference-transaction'), `#!/bin/sh\n[ "$1" = prepared ] && [ -e '${slow}' ] && sleep 1\nexit 0\n`, { mode: 0o755 })
  return (on: boolean) => (on ? writeFileSync(slow, '') : rmSync(slow, { force: true }))
}

test('R385: an archived workspace is not restored while it is being deleted: its files are in the trash, and come back', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'race' })
  writeFileSync(join(ws.path, 'mine.txt'), 'only here\n')
  await rig.rpc('wsArchive', { id: ws.id })
  const slow = slowRefs(rig.repo)
  slow(true)
  const going = rig.rpc('wsRm', { id: ws.id })
  await new Promise(ok => setTimeout(ok, 400))
  await assert.rejects(rig.rpc('wsRestore', { id: ws.id }), /race is being archived or deleted already/)
  assert.ok(!existsSync(ws.path), 'nothing made')
  const r = await going
  slow(false)
  assert.equal(r.trashed, true)
  await rig.rpc('wsTrashRestore', { id: ws.id })
  assert.equal(readFileSync(join(ws.path, 'mine.txt'), 'utf8'), 'only here\n')
})

test('R385: one being restored from the trash stays there till it is back: Delete says so, Delete all and the days leave it', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'coming' })
  writeFileSync(join(ws.path, 'mine.txt'), 'only here\n')
  await rig.rpc('wsRm', { id: ws.id })
  execFileSync('git', ['-C', rig.repo, 'branch', '-D', ws.branch], { stdio: 'pipe' }) // made again first: a ref written
  const slow = slowRefs(rig.repo)
  slow(true)
  const going = rig.rpc('wsTrashRestore', { id: ws.id })
  await new Promise(ok => setTimeout(ok, 400))
  await assert.rejects(rig.rpc('wsTrashRm', { id: ws.id }), /coming is being restored right now/)
  assert.equal(await rig.rpc('wsTrashRm', { all: true }), 0)
  await rig.rpc('wsTrashTidy', { now: Date.now() + 31 * 86400e3 })
  assert.ok(hasRef(rig.repo, `refs/laki/trash/${ws.id}`), 'its files are still there')
  slow(false)
  await going
  assert.equal(readFileSync(join(ws.path, 'mine.txt'), 'utf8'), 'only here\n')
  assert.deepEqual(await rig.rpc('wsTrashList'), [])
})

test('R385: the trash’s record is on disk before the folder goes; not restored from there till the delete is over', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const torn = join(rig.home, 'r385-torn')
  await rig.rpc('projectSet', { id: p.id, config: { teardown: `touch '${torn}'; sleep 1.5` } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'slow' })
  writeFileSync(join(ws.path, 'mine.txt'), 'only here\n')
  const going = rig.rpc('wsRm', { id: ws.id })
  await until(() => existsSync(torn), 'its teardown runs')
  const disk = JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8'))
  assert.deepEqual([disk.wsTrash?.map((r: { id: string }) => r.id), existsSync(join(ws.path, 'mine.txt'))], [[ws.id], true])
  await assert.rejects(rig.rpc('wsTrashRestore', { id: ws.id }), /slow is being archived or deleted already/)
  await going
  await rig.rpc('wsTrashRestore', { id: ws.id })
  assert.equal(readFileSync(join(ws.path, 'mine.txt'), 'utf8'), 'only here\n')
})

test('an archive refused once its tabs were stopped starts again what ran, never a setup or a script that had ended', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ran = join(rig.home, 'setup-ran')
  await rig.rpc('projectSet', { id: p.id, config: { setup: `echo x >> '${ran}'` } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'refused' })
  await until(() => existsSync(ran), 'its setup ran')
  writeFileSync(join(ws.path, 'mine.txt'), 'only here\n')
  const tab = await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })
  await until(async () => (await rig.screen(tab.id)).trim(), 'its prompt')
  // told to stop, it leaves a repo with no commit there: git add refuses the second look
  await rig.rpc('input', { tab: tab.id, data: `exec sh -c 'trap "git init -q inner; exit" HUP; echo is-up; while :; do sleep 0.05; done'\r` })
  await until(async () => /^is-up/m.test(await rig.screen(tab.id)), 'it runs')
  await assert.rejects(rig.rpc('wsArchive', { id: ws.id }), /refused was not archived: its uncommitted files couldn't be kept/)
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)?.status === 'idle', 'its shell is back')
  await new Promise(ok => setTimeout(ok, 500))
  assert.equal(readFileSync(ran, 'utf8'), 'x\n', 'the setup ran once')
  await rig.rpc('projectSet', { id: p.id, config: { setup: '' } })
  await rig.rpc('wsArchive', { id: ws.id, allowLose: true })
})

// R115: a Restore git can't finish: the files stay in git under a ref of their own, the workspace says so till they're back
test("R115: a Restore whose files don't come back keeps them at a ref no later archive touches; Try again, once what was in the way is gone; the trash's days end it", async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8', stdio: 'pipe' }).trim()
  const now = async (id: string) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id)
  const kept = (id: string) => git(rig.repo, 'for-each-ref', '--format=%(refname)', `refs/laki/unrestored/${id}-*`).split('\n').filter(Boolean)
  // meanwhile its branch gets a file where the kept one's folder must go
  const block = (branch: string) => {
    const at = join(rig.home, `elsewhere-${Math.random().toString(36).slice(2)}`)
    git(rig.repo, 'worktree', 'add', '-q', at, branch)
    writeFileSync(join(at, 'cfg'), 'a file\n')
    git(at, 'add', 'cfg')
    git(at, 'commit', '-qm', 'cfg is a file now')
    git(rig.repo, 'worktree', 'remove', '--force', at)
  }
  const make = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name })
    mkdirSync(join(ws.path, 'cfg'))
    writeFileSync(join(ws.path, 'cfg/x.txt'), 'only here\n')
    return ws
  }
  const app = await rig.connect()
  const ws = await make('stuck')
  const at = git(ws.path, 'rev-parse', 'HEAD')
  await rig.rpc('wsArchive', { id: ws.id })
  block(ws.branch)
  await rig.rpc('wsRestore', { id: ws.id })
  const [ref] = kept(ws.id)
  const u = (await now(ws.id)).unrestored
  assert.equal(u.ref, ref)
  assert.match(u.why, /could not apply|conflict|cfg/i)
  assert.ok(!hasRef(rig.repo, `refs/laki/archived/${ws.id}`), 'moved, not copied')
  await until(() => app.events.some(e => e.ev === 'notice' && /stuck: its uncommitted files didn't come back/.test(e.text)), 'said once')
  // archived and restored again, with other files of its own: that one's left alone
  git(ws.path, 'reset', '-q', '--hard'), git(ws.path, 'clean', '-qfd')
  writeFileSync(join(ws.path, 'later.txt'), 'later\n')
  await rig.rpc('wsArchive', { id: ws.id })
  await rig.rpc('wsRestore', { id: ws.id })
  assert.equal(readFileSync(join(ws.path, 'later.txt'), 'utf8'), 'later\n')
  assert.deepEqual([kept(ws.id), (await now(ws.id)).unrestored.ref], [[ref], ref])
  // Try again: the user's; still in the way: refused, all kept
  const tab = (await until(() => rig.tab(ws.id), 'its agent')).id
  await assert.rejects(rig.rpc('wsFilesBack', { ws: ws.id, from: { ws: ws.id, tab } }), /an agent can't put back a workspace's files/)
  await assert.rejects(rig.rpc('wsFilesBack', { ws: ws.id }), /its uncommitted files didn't come back/)
  assert.deepEqual(kept(ws.id), [ref])
  // the cause gone; a file of that name written here since: never over it
  git(ws.path, 'reset', '-q', '--hard', at), git(ws.path, 'clean', '-qfd')
  mkdirSync(join(ws.path, 'cfg'))
  writeFileSync(join(ws.path, 'cfg/x.txt'), 'newer\n')
  await assert.rejects(rig.rpc('wsFilesBack', { ws: ws.id }), /cfg\/x\.txt changed here since: commit or move it first/)
  assert.equal(readFileSync(join(ws.path, 'cfg/x.txt'), 'utf8'), 'newer\n')
  rmSync(join(ws.path, 'cfg'), { recursive: true })
  await rig.rpc('wsFilesBack', { ws: ws.id })
  assert.equal(readFileSync(join(ws.path, 'cfg/x.txt'), 'utf8'), 'only here\n')
  assert.deepEqual([kept(ws.id), (await now(ws.id)).unrestored], [[], undefined])
  // the trash's Restore: its record goes, the files don't; past the trash's days they do
  const gone = await make('binned')
  assert.equal((await rig.rpc('wsRm', { id: gone.id })).trashed, true)
  block(gone.branch)
  await rig.rpc('wsTrashRestore', { id: gone.id })
  assert.equal(kept(gone.id).length, 1)
  assert.equal((await now(gone.id)).unrestored.ref, kept(gone.id)[0])
  await rig.rpc('wsTrashTidy', { now: Date.now() + 29 * 86400e3 })
  assert.equal(kept(gone.id).length, 1, 'within 30 days')
  await rig.rpc('wsTrashTidy', { now: Date.now() + 31 * 86400e3 })
  assert.deepEqual([kept(gone.id), (await now(gone.id)).unrestored], [[], undefined])
})

// R116: a Restore the daemon's stop cut short: its worktree is there, the workspace still archived
test('R116: Restore goes on from a worktree a cut one left, its files back; another folder there is refused, untouched; asked twice at once it runs once', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: 'pipe' }).trim()
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'cut' })
  const { id: tab } = await until(async () => (x => x?.resumeId && x)(await rig.tab(ws.id)), 'its chat')
  const starts = () => rig.fakeLog().filter((x: any) => x.bin === 'claude' && x.tab === tab).length
  const archive = async (text: string) => (writeFileSync(join(ws.path, 'draft.txt'), text), await rig.rpc('wsArchive', { id: ws.id }))
  const back = () => readFileSync(join(ws.path, 'draft.txt'), 'utf8')
  await archive('one\n')
  git(rig.repo, 'worktree', 'add', '-q', ws.path, ws.branch)
  await rig.rpc('wsRestore', { id: ws.id })
  assert.equal(back(), 'one\n')
  // cut before its files were checked out: they come too
  await archive('two\n')
  git(rig.repo, 'worktree', 'add', '-q', '--no-checkout', ws.path, ws.branch)
  await rig.rpc('wsRestore', { id: ws.id })
  assert.equal(back(), 'two\n')
  assert.equal(git(ws.path, 'status', '--porcelain'), '?? draft.txt', 'every file of its branch is there')
  // someone else's folder, then this repo's worktree on another branch: refused, as they were
  await archive('three\n')
  mkdirSync(ws.path)
  writeFileSync(join(ws.path, 'theirs.txt'), 'theirs\n')
  await assert.rejects(rig.rpc('wsRestore', { id: ws.id }), /is there already, and it isn't this workspace's worktree: Laki won't write over it/)
  assert.deepEqual(readdirSync(ws.path), ['theirs.txt'])
  rmSync(ws.path, { recursive: true })
  git(rig.repo, 'worktree', 'add', '-q', '-b', 'mine', ws.path)
  await assert.rejects(rig.rpc('wsRestore', { id: ws.id }), /a worktree on mine, not /)
  assert.equal(git(ws.path, 'branch', '--show-current'), 'mine')
  git(rig.repo, 'worktree', 'remove', '--force', ws.path)
  // git's own reason, not its progress
  git(rig.repo, 'worktree', 'add', '-q', join(rig.home, 'other'), ws.branch)
  await assert.rejects(rig.rpc('wsRestore', { id: ws.id }), (e: Error) => /git worktree add failed: fatal: /.test(e.message) && !/Preparing/.test(e.message))
  git(rig.repo, 'worktree', 'remove', '--force', join(rig.home, 'other'))
  // two at once: one Restore, its tab started once
  const n = starts()
  const both = await Promise.all([rig.rpc('wsRestore', { id: ws.id }), rig.rpc('wsRestore', { id: ws.id })])
  assert.deepEqual(both.map(w => w.id), [ws.id, ws.id])
  assert.equal(back(), 'three\n')
  await until(() => starts() > n, 'its agent up')
  await new Promise(ok => setTimeout(ok, 500))
  assert.equal(starts(), n + 1)
})

// R121: a delete whose folder can't be removed whole (a folder in it with no write) goes on: its files stay in the trash,
// what's left is named; a locked worktree is refused before anything, and nothing is kept in the trash
test('trash: a delete that fails half way keeps what it kept; a locked one is refused, no record left', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const stuck = async (name: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name })
    writeFileSync(join(ws.path, 'wip.txt'), 'only here\n')
    mkdirSync(join(ws.path, 'ro'))
    writeFileSync(join(ws.path, 'ro', 'in.txt'), 'held\n')
    chmodSync(join(ws.path, 'ro'), 0o500)
    t.after(() => [ws.path, `${ws.path}-left`].forEach(d => existsSync(join(d, 'ro')) && chmodSync(join(d, 'ro'), 0o700)))
    return ws
  }
  const ws = await stuck('stuck')
  assert.deepEqual(await rig.rpc('wsRm', { id: ws.id }), { ok: true, trashed: true, left: ws.path })
  assert.ok(existsSync(join(ws.path, 'ro', 'in.txt')))
  assert.ok(!(await rig.rpc('state')).workspaces.some((w: any) => w.id === ws.id), 'deleted all the same')
  assert.ok(hasRef(rig.repo, `refs/laki/trash/${ws.id}`))
  assert.ok((await rig.rpc('wsTrashList')).some((r: any) => r.id === ws.id))
  await assert.rejects(rig.rpc('wsTrashRestore', { id: ws.id }), /is there already, and it isn't this workspace's worktree/)
  renameSync(ws.path, `${ws.path}-left`)
  await rig.rpc('wsTrashRestore', { id: ws.id })
  assert.equal(readFileSync(join(ws.path, 'wip.txt'), 'utf8'), 'only here\n')
  // an archive too
  const arch = await stuck('stuck-archive')
  assert.deepEqual(await rig.rpc('wsArchive', { id: arch.id }), { left: arch.path })
  renameSync(arch.path, `${arch.path}-left`)
  await rig.rpc('wsRestore', { id: arch.id })
  assert.equal(readFileSync(join(arch.path, 'wip.txt'), 'utf8'), 'only here\n')
  // locked: nothing removed, nothing in the trash
  const lock = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'lock' })
  writeFileSync(join(lock.path, 'wip.txt'), 'mine\n')
  execFileSync('git', ['-C', rig.repo, 'worktree', 'lock', lock.path])
  await assert.rejects(rig.rpc('wsRm', { id: lock.id }), /is locked.*nothing removed/)
  assert.ok(existsSync(join(lock.path, 'wip.txt')))
  assert.ok(!hasRef(rig.repo, `refs/laki/trash/${lock.id}`))
  assert.ok(!(await rig.rpc('wsTrashList')).some((r: any) => r.id === lock.id))
  execFileSync('git', ['-C', rig.repo, 'worktree', 'unlock', lock.path])
})

// R124: Restore of an archived workspace whose branch is gone, with files of its own, with none, and from an archive made
// before Laki kept its head; Laki itself keeps a branch an archived one needs
test('archive: Restore makes a deleted branch again where it was; a branch an archived workspace needs stays', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const git = (cwd: string, ...a: string[]) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', env: rig.env, stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  const made = async (name: string, wip: boolean) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name })
    writeFileSync(join(ws.path, `${name}.txt`), 'committed\n')
    git(ws.path, 'add', '.'), git(ws.path, 'commit', '-qm', name)
    if (wip) writeFileSync(join(ws.path, 'wip.txt'), 'only here\n')
    return { ...ws, head: git(ws.path, 'rev-parse', 'HEAD') }
  }
  for (const [name, wip, old] of [['bg-wip', true, false], ['bg-clean', false, false], ['bg-old', true, true]] as const) {
    const ws = await made(name, wip)
    await rig.rpc('wsArchive', { id: ws.id })
    assert.equal(git(rig.repo, 'rev-parse', `refs/laki/archived-head/${ws.id}`), ws.head)
    if (old) git(rig.repo, 'update-ref', '-d', `refs/laki/archived-head/${ws.id}`)
    git(rig.repo, 'branch', '-D', ws.branch)
    const back = await rig.rpc('wsRestore', { id: ws.id })
    assert.equal(git(back.path, 'rev-parse', 'HEAD'), ws.head, name)
    assert.equal(git(back.path, 'branch', '--show-current'), ws.branch)
    if (wip) assert.equal(readFileSync(join(back.path, 'wip.txt'), 'utf8'), 'only here\n')
    assert.ok(!hasRef(rig.repo, `refs/laki/archived-head/${ws.id}`), 'its ref went with Restore')
  }
  // neither ref: said, with nothing made
  const lost = await made('bg-lost', false)
  await rig.rpc('wsArchive', { id: lost.id })
  git(rig.repo, 'update-ref', '-d', `refs/laki/archived-head/${lost.id}`), git(rig.repo, 'branch', '-D', lost.branch)
  await assert.rejects(rig.rpc('wsRestore', { id: lost.id }), new RegExp(`its branch ${lost.branch} is gone, and git has no commit it was on`))
  // archived A; B made on A's branch, merged and deleted: the branch stays, and A comes back
  const a = await made('bg-a', false)
  await rig.rpc('wsArchive', { id: a.id })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'bg-b', branch: a.branch })
  git(rig.repo, 'merge', '-q', '--no-edit', a.branch)
  await rig.rpc('wsRm', { id: b.id })
  assert.ok(hasRef(rig.repo, `refs/heads/${a.branch}`), 'kept for the archived one')
  assert.equal(git((await rig.rpc('wsRestore', { id: a.id })).path, 'rev-parse', 'HEAD'), a.head)
  // an archive deleted for good: its head's ref too
  const c = await made('bg-c', false)
  await rig.rpc('wsArchive', { id: c.id })
  await rig.rpc('wsRm', { id: c.id })
  await until(() => !hasRef(rig.repo, `refs/laki/archived-head/${c.id}`), 'its ref gone')
})

test('F83: laki rm says what it kept and how to bring it back; laki trash lists and restores; an ambiguous name and an agent are refused', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const make = async () => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'login' })
    writeFileSync(join(ws.path, 'made.txt'), `${ws.id}\n`)
    for (const a of [['add', '-A'], ['commit', '-qm', `made in ${ws.id}`]]) execFileSync('git', ['-C', ws.path, ...a], { env: rig.env })
    writeFileSync(join(ws.path, 'draft.txt'), 'only here\n')
    return rig.rpc('wsSet', { id: ws.id, name: 'sign-in' }).then(() => ws)
  }
  assert.equal((await rig.cli('trash')).out.trim(), 'No deleted workspaces')
  const one = await make()
  const gone = await rig.cli('rm', one.id, '--force')
  assert.equal(gone.out.trim(), `Deleted. Kept: 1 uncommitted file, 1 unpushed commit. laki trash restore ${one.id} brings it back`)
  assert.match((await rig.cli('trash')).out, new RegExp(`^${one.id} +sign-in +\\S+ +1 uncommitted file, 1 unpushed commit, deleted .+, 30 days left`))
  assert.equal(JSON.parse((await rig.cli('trash', '--json')).out)[0].id, one.id)
  assert.match((await rig.cli('restore', one.id)).err, new RegExp(`was deleted, not archived: laki trash restore ${one.id}`))
  const back = await rig.cli('trash', 'restore', 'sign-in')
  assert.equal(back.out.trim(), `${one.id}  ${one.path}`)
  assert.equal(readFileSync(join(one.path, 'draft.txt'), 'utf8'), 'only here\n')
  assert.equal(execFileSync('git', ['-C', one.path, 'log', '-1', '--format=%s'], { encoding: 'utf8' }).trim(), `made in ${one.id}`)
  // two of one name: its id is asked for
  const two = await make()
  for (const w of [one, two]) await rig.cli('rm', w.id, '--force')
  const both = await rig.cli('trash', 'restore', 'sign-in')
  assert.equal(both.code, 1)
  assert.match(both.err, /2 deleted workspaces are named sign-in: /)
  // an agent's tab: neither
  const own = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'agent' })
  const tab = (await rig.rpc('state')).tabs.find((x: { workspace: string }) => x.workspace === own.id)
  Object.assign(rig.env, { LAKI_WORKSPACE: own.id, LAKI_TAB: tab.id })
  for (const a of [['trash'], ['trash', 'restore', one.id]]) assert.match((await rig.cli(...a)).err, /an agent can't/, a.join(' '))
})
