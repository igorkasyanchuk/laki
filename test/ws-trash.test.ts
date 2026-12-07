// Deleted workspaces' trash (wsTrash.ts): a worktree deleted with an uncommitted file keeps it under refs/laki/trash/<id>;
// Restore makes the worktree again on its branch with the file back; past settings.wsTrashDays the record and its ref go
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { until, shared } from './helpers.ts'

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
