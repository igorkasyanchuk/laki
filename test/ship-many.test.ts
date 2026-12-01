// Ship with thousands of files (ship.ts chunked, treePick's update-index on its stdin): no argument list past the OS's
// limit (E2BIG), the same picks and the same secret check
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { CHUNK, chunked } from '../src/daemon/ship.ts'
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
