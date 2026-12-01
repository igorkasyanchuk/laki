// Deleted workspaces' trash (wsTrash.ts): a worktree deleted with an uncommitted file keeps it under refs/laki/trash/<id>;
// Restore makes the worktree again on its branch with the file back; past settings.wsTrashDays the record and its ref go
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, until } from './helpers.ts'

const hasRef = (repo: string, ref: string) => {
  try {
    return !!execFileSync('git', ['-C', repo, 'rev-parse', '-q', '--verify', ref], { encoding: 'utf8' }).trim()
  } catch {
    return false
  }
}

test('trash: a deleted worktree with an uncommitted file comes back with it; one past its days goes, its ref too; a clean one is not kept', async t => {
  const rig = await fresh(t)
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
