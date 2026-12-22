// Ship with thousands of files (ship.ts chunked, treePick's update-index on its stdin): no argument list past the OS's
// limit (E2BIG), the same picks and the same secret check
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { CHUNK, chunked } from '../src/daemon/ship.ts'
import { clipHash } from '../src/shared/osc52.ts'
import { fresh, until } from './helpers.ts'

test('chunked: at most CHUNK paths and 100 KB a part, every path once, in order', () => {
  const paths = Array.from({ length: 2600 }, (_, i) => `src/${'deep/'.repeat(40)}file-${i}.ts`)
  const parts = chunked(paths)
  assert.deepEqual(parts.flat(), paths)
  for (const p of parts) assert.ok(p.length <= CHUNK && p.reduce((n, x) => n + x.length + 1, 0) <= 100_000, `${p.length} paths`)
  assert.deepEqual(chunked([]), [])
  assert.deepEqual(chunked(['one']), [['one']])
})

test('ship: 5,000 picked files with long paths (past the 1 MB argument limit) commit and push; the secret check reads them all', async t => {
  const rig = await fresh(t)
  const remote = join(rig.home, 'remote.git')
  execFileSync('git', ['init', '-q', '--bare', remote], { env: rig.env })
  execFileSync('git', ['remote', 'add', 'origin', remote], { cwd: rig.repo, env: rig.env })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const files: string[] = []
  for (let i = 0; i < 5000; i++) {
    const rel = `gen/d${i % 20}/${'x'.repeat(200)}-${i}.txt`
    if (i < 20) mkdirSync(join(ws.path, 'gen', `d${i}`), { recursive: true })
    writeFileSync(join(ws.path, rel), `line ${i}\n`)
    files.push(rel)
  }
  writeFileSync(join(ws.path, 'not-picked.txt'), 'stays\n')
  // a secret among them: found, so held (the check read every file)
  writeFileSync(join(ws.path, files[4321]), 'AWS_SECRET_ACCESS_KEY=wJalrXUtnFEMI/K7MDENG/bPxRfiCYzEXAMPLEKEY\n')
  const held = await rig.rpc('ship', { ws: ws.id, message: 'Generated', files })
  assert.ok(held.secrets?.some((s: any) => s.file === files[4321]), JSON.stringify(held).slice(0, 300))
  writeFileSync(join(ws.path, files[4321]), 'line 4321\n')
  const tab = await rig.rpc('ship', { ws: ws.id, message: 'Generated', files })
  const ended = await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)), 'ship done', 60000)
  assert.equal(ended.code, 0, await rig.screen(tab.id))
  const pushed = execFileSync('git', ['ls-tree', '-r', '--name-only', ws.branch], { cwd: remote, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\n').filter(Boolean)
  assert.equal(pushed.filter(f => f.startsWith('gen/')).length, 5000)
  assert.ok(!pushed.includes('not-picked.txt'), 'only what was picked')
})

// U5: Ship's per-hunk boxes: only hunk 0 of a file with two goes in the commit; hunk 1 stays in the worktree, uncommitted
test('ship: hunks picks part of a file, the rest stays uncommitted; a new file or a bad index refused', async t => {
  const rig = await fresh(t)
  const lines = Array.from({ length: 40 }, (_, i) => `line ${i}`)
  writeFileSync(join(rig.repo, 'two.txt'), lines.join('\n') + '\n')
  execFileSync('git', ['add', 'two.txt'], { cwd: rig.repo, env: rig.env })
  execFileSync('git', ['commit', '-qm', 'two'], { cwd: rig.repo, env: rig.env })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const now = [...lines]
  now[2] = 'line 2 kept'
  now[35] = 'line 35 debug'
  writeFileSync(join(ws.path, 'two.txt'), now.join('\n') + '\n')
  writeFileSync(join(ws.path, 'new.txt'), 'new\n')
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', mode: 'commit', files: ['new.txt'], hunks: { 'new.txt': [0] } }), /ships whole/)
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', mode: 'commit', files: ['two.txt'], hunks: { 'two.txt': [5] } }), /changed since Ship read it/)
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', mode: 'commit', files: ['two.txt'], hunks: { 'two.txt': [] } }), /which hunks/)
  const tab = await rig.rpc('ship', { ws: ws.id, message: 'Only the first', mode: 'commit', files: ['two.txt'], hunks: { 'two.txt': [0] } })
  const ended = await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)), 'ship done', 60000)
  assert.equal(ended.code, 0, await rig.screen(tab.id))
  const committed = execFileSync('git', ['show', 'HEAD:two.txt'], { cwd: ws.path, encoding: 'utf8' })
  assert.match(committed, /^line 2 kept$/m)
  assert.match(committed, /^line 35$/m, 'hunk 1 not committed')
  const left = execFileSync('git', ['diff', 'HEAD', '--', 'two.txt'], { cwd: ws.path, encoding: 'utf8' })
  assert.match(left, /^\+line 35 debug$/m, 'hunk 1 still uncommitted')
  assert.doesNotMatch(left, /line 2 kept/)
  // the last hunk alone, past two that add lines: its place moved back by what they added
  writeFileSync(join(ws.path, 'two.txt'), [...lines.slice(0, 2), 'a', 'b', ...lines.slice(2, 18), 'c', ...lines.slice(18, 36), 'end', ...lines.slice(36)].join('\n') + '\n')
  const tab2 = await rig.rpc('ship', { ws: ws.id, message: 'Only the last', mode: 'commit', files: ['two.txt'], hunks: { 'two.txt': [2] } })
  const ended2 = await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === tab2.id)), 'ship done', 60000)
  assert.equal(ended2.code, 0, await rig.screen(tab2.id))
  assert.equal(execFileSync('git', ['show', 'HEAD:two.txt'], { cwd: ws.path, encoding: 'utf8' }), [...lines.slice(0, 2), 'line 2 kept', ...lines.slice(3, 36), 'end', ...lines.slice(36)].join('\n') + '\n') // hunk 0 (line 2 back, a and b) not in it
})

// U15: the sheet sends each picked hunk's fingerprint; an edit since that moved it (lines added above) matches none, so
// ship refuses, never shipping the hunk now at the index it read
test('ship: a picked hunk moved by an edit since the sheet read it is refused; read again, the same hunk ships', async t => {
  const rig = await fresh(t)
  const lines = Array.from({ length: 40 }, (_, i) => `line ${i}`)
  writeFileSync(join(rig.repo, 'two.txt'), lines.join('\n') + '\n')
  execFileSync('git', ['add', 'two.txt'], { cwd: rig.repo, env: rig.env })
  execFileSync('git', ['commit', '-qm', 'two'], { cwd: rig.repo, env: rig.env })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const now = [...lines]
  now[20] = 'line 20 kept'
  now[35] = 'line 35 debug'
  writeFileSync(join(ws.path, 'two.txt'), now.join('\n') + '\n')
  // the sheet's read: the daemon's diff, each hunk its @@ line and body (Diff.tsx diffByFile's hunks)
  const hunksOf = async () => {
    const d: string = (await rig.rpc('diff', { ws: ws.id, uncommitted: true })).diff
    const out: string[] = []
    for (const l of d.split('\n').slice(d.split('\n').findIndex(l => l.startsWith('@@')))) l.startsWith('@@') ? out.push(l) : (out[out.length - 1] += `\n${l}`)
    return out
  }
  const read = await hunksOf()
  assert.equal(read.length, 2)
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ws.path, encoding: 'utf8' })
  // meanwhile the agent adds lines at the top: a new hunk 0, the picked one moved down
  writeFileSync(join(ws.path, 'two.txt'), ['added a', 'added b', ...now].join('\n') + '\n')
  await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', mode: 'commit', files: ['two.txt'], hunks: { 'two.txt': [clipHash(read[0])] } }), /two\.txt changed since Ship read it: open Ship again/)
  assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ws.path, encoding: 'utf8' }), head, 'nothing committed')
  const again = await hunksOf()
  const pick = again.find(h => h.includes('+line 20 kept'))!
  const tab = await rig.rpc('ship', { ws: ws.id, message: 'Only line 20', mode: 'commit', files: ['two.txt'], hunks: { 'two.txt': [clipHash(pick)] } })
  const ended = await until(async () => (x => x?.status === 'exited' && x)((await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)), 'ship done', 60000)
  assert.equal(ended.code, 0, await rig.screen(tab.id))
  const committed = execFileSync('git', ['show', 'HEAD:two.txt'], { cwd: ws.path, encoding: 'utf8' })
  assert.match(committed, /^line 20 kept$/m)
  assert.doesNotMatch(committed, /added a|line 35 debug/, 'only the hunk picked')
})

// R122: a merge git stopped in: Ship would commit its conflict marks on one parent: refused, until it's done
test('ship: refused while a merge is paused; after it, the merge keeps both parents', async t => {
  const rig = await fresh(t)
  const git = (cwd: string, ...a: string[]) => execFileSync('git', a, { cwd, env: rig.env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  writeFileSync(join(ws.path, 'both.txt'), 'ours\n')
  git(ws.path, 'add', '.'), git(ws.path, 'commit', '-qm', 'ours')
  git(ws.path, 'checkout', '-q', '-b', 'theirs', 'HEAD~1')
  writeFileSync(join(ws.path, 'both.txt'), 'theirs\n')
  git(ws.path, 'add', '.'), git(ws.path, 'commit', '-qm', 'theirs')
  git(ws.path, 'checkout', '-q', ws.branch)
  assert.throws(() => git(ws.path, 'merge', 'theirs'), 'it conflicts')
  const head = git(ws.path, 'rev-parse', 'HEAD')
  for (const mode of ['commit', 'push', 'pr']) await assert.rejects(rig.rpc('ship', { ws: ws.id, message: 'x', mode }), /not shipped: a merge is paused in .* \(1 conflicted file\): resolve and continue it, or abort it, then ship/, mode)
  assert.equal(git(ws.path, 'rev-parse', 'HEAD'), head)
  assert.match(git(ws.path, 'status', '--porcelain'), /^AA both\.txt/m, 'still paused')
  await rig.rpc('shipDraft', { ws: ws.id })
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).gitOp?.conflicts.length === 1, 'the sheet knows it')
  writeFileSync(join(ws.path, 'both.txt'), 'ours and theirs\n')
  git(ws.path, 'add', '.'), git(ws.path, 'commit', '-qm', 'Merge theirs')
  writeFileSync(join(ws.path, 'more.txt'), 'more\n')
  const tab = await rig.rpc('ship', { ws: ws.id, message: 'More', mode: 'commit' })
  await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.id === tab.id)?.status === 'exited', 'ship done')
  assert.equal(git(ws.path, 'log', '-1', '--format=%s'), 'More')
  assert.equal(git(ws.path, 'log', '-1', '--format=%P', 'HEAD~1').split(' ').length, 2)
})
