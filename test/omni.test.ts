// Search everywhere (daemon/omni.ts omniSearch): a live worktree's diff (a changed line, a file's path), a note, and
// each kind alone; Recording mode leaves a private workspace's out; an agent can't call it (gates.ts)
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { diffHits } from '../src/daemon/omni.ts'
import { fresh, until } from './helpers.ts'

test("diffHits: a changed line with its line in the new file, a line taken out, a path; a file's /dev/null side never", () => {
  const d = ['diff --git a/src/cart.ts b/src/cart.ts', '--- a/src/cart.ts', '+++ b/src/cart.ts', '@@ -3 +3,2 @@', '-const ROUNDING = 1', '+const rounding = 2', '+// rounding again', 'diff --git a/rounding.md b/rounding.md', '--- /dev/null', '+++ b/rounding.md', '@@ -0,0 +1 @@', '+notes'].join('\n')
  assert.deepEqual(diffHits('w1', d, 'rounding'), [
    { kind: 'diff', ws: 'w1', path: 'src/cart.ts', text: 'const ROUNDING = 1', gone: true },
    { kind: 'diff', ws: 'w1', path: 'src/cart.ts', text: 'const rounding = 2', line: 3 },
    { kind: 'diff', ws: 'w1', path: 'src/cart.ts', text: '// rounding again', line: 4 },
    { kind: 'diff', ws: 'w1', path: 'rounding.md', text: '' },
  ])
  assert.equal(diffHits('w1', d, 'rounding', 2).length, 2, 'at most max')
  // a deleted file: its path and lines; a line taken out that starts with -- (SQL's comment) is a line, not a path
  const gone = ['diff --git a/old.sql b/old.sql', 'deleted file mode 100644', '--- a/old.sql', '+++ /dev/null', '@@ -1,2 +0,0 @@', '--- legacy rounding', '-select 1']
  assert.deepEqual(diffHits('w1', gone.join('\n'), 'legacy'), [{ kind: 'diff', ws: 'w1', path: 'old.sql', text: '-- legacy rounding', gone: true }])
})

test("omniSearch: a worktree's diff and a note at once, one kind by its pill; Recording mode hides a private workspace's; refused to an agent", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'cart' })
  writeFileSync(join(ws.path, 'README.md'), 'the zebracorn total is off by one\n')
  const note = await rig.rpc('noteNew', { title: 'Zebracorn plan' })
  await rig.rpc('noteSave', { id: note.id, md: 'ship the zebracorn fix' })
  const r = await until(async () => (x => x.hits.length >= 2 && x)(await rig.rpc('omniSearch', { q: 'ZEBRACORN' })), 'its hits')
  assert.deepEqual(
    r.hits.map((h: any) => [h.kind, h.kind === 'diff' ? h.path : h.title]),
    [['note', 'Zebracorn plan'], ['diff', 'README.md']],
  )
  assert.equal(r.hits.find((h: any) => h.kind === 'diff').line, 1)
  assert.deepEqual((await rig.rpc('omniSearch', { q: 'zebracorn', kinds: ['diff'] })).hits.map((h: any) => h.kind), ['diff'])
  assert.deepEqual((await rig.rpc('omniSearch', { q: 'zebracorn', kinds: ['note', 'spec'] })).hits.map((h: any) => h.kind), ['note'])
  await assert.rejects(rig.rpc('omniSearch', { q: ' ' }), /search for what/)
  const tab = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  await assert.rejects(rig.rpc('omniSearch', { q: 'zebracorn', from: { ws: ws.id, tab: tab.id } }), /search the user's chats, notes, specs/) // an agent's call
  // Recording mode: the private workspace's diff left out; off again: back
  await rig.rpc('wsSet', { id: ws.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  assert.deepEqual((await rig.rpc('omniSearch', { q: 'zebracorn', kinds: ['diff'] })).hits, [])
  await rig.rpc('settingsSet', { recording: false })
  assert.equal((await rig.rpc('omniSearch', { q: 'zebracorn', kinds: ['diff'] })).hits.length, 1)
  // R7: a worktree whose git is slow costs only its own hits: the other's stay, late says diff and how many came back;
  // asked again with the longer wait (the window does), its diff (still on its way: not begun again) is there too
  const slow = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'slow' })
  writeFileSync(join(slow.path, 'README.md'), 'a slow zebracorn\n')
  writeFileSync(join(slow.path, '.slowgit'), '')
  const real = execFileSync('which', ['git'], { encoding: 'utf8' }).trim()
  writeFileSync(join(rig.home, 'bin', 'git'), `#!/bin/sh\nif [ -f "$PWD/.slowgit" ]; then for a in "$@"; do [ "$a" = diff ] && sleep 1.5; done; fi\nexec ${real} "$@"\n`, { mode: 0o755 })
  const quick = await rig.rpc('omniSearch', { q: 'zebracorn', kinds: ['diff'] })
  assert.deepEqual([quick.hits.map((h: any) => h.ws), quick.late, quick.diffs], [[ws.id], ['diff'], { searched: 1, of: 2 }])
  const long = await rig.rpc('omniSearch', { q: 'zebracorn', kinds: ['diff'], wait: 60_000 }) // clamped to OMNI_WAIT
  assert.deepEqual([long.hits.map((h: any) => h.ws).sort(), long.late, long.diffs], [[ws.id, slow.id].sort(), undefined, undefined])
})

test("omniSearch: a new (untracked) file's lines are found at their line; a binary one's, one over 1 MB, a link's and a FIFO's aren't read", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'fresh' })
  writeFileSync(join(ws.path, 'notes.txt'), 'first\nthe quokkaline lives here\n')
  writeFileSync(join(ws.path, 'blob.bin'), Buffer.concat([Buffer.from([0, 1, 2]), Buffer.from(' quokkaline ')]))
  writeFileSync(join(ws.path, 'big.txt'), `${'x'.repeat(1 << 20)}\nquokkaline\n`)
  // a link (to a file outside, to a device) and a FIFO: never followed or read (a FIFO would hang the search)
  writeFileSync(join(rig.home, 'outside.txt'), 'quokkaline outside\n')
  symlinkSync(join(rig.home, 'outside.txt'), join(ws.path, 'out.txt'))
  symlinkSync('/dev/zero', join(ws.path, 'zero.txt'))
  execFileSync('mkfifo', [join(ws.path, 'pipe.txt')])
  writeFileSync(join(ws.path, 'odd "name".txt'), 'a quokkaline in an odd name\n')
  const r = await until(async () => (x => x.hits.length && x)(await rig.rpc('omniSearch', { q: 'quokkaline', kinds: ['diff'] })), 'its hit')
  assert.deepEqual(r.hits.map((h: any) => [h.path, h.line, h.text]).sort(), [['notes.txt', 2, 'the quokkaline lives here'], ['odd "name".txt', 1, 'a quokkaline in an odd name']])
  // a path still matches, binary or not
  assert.deepEqual((await rig.rpc('omniSearch', { q: 'blob.bin', kinds: ['diff'] })).hits.map((h: any) => h.path), ['blob.bin'])
})
