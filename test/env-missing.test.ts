// F119: the keys a workspace's .env lacks against its repo's example (shared/envFile.ts, daemon/envMissing.ts)
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { chmodSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { envLine, envMissing, envPairs } from '../src/shared/envFile.ts'
import { fresh, until } from './helpers.ts'

test('F119: envMissing: quotes, export, comments, CRLF, defaults, placeholders; envLine reads back', () => {
  const example = 'A=\r\nexport B=""\r\n# C=\r\nD=3000\r\nE= # what it is\r\nF=<your key>\r\nG=\'\'\r\nH="x y"\r\nI=changeme\r\n'
  assert.deepEqual(envMissing(example, []), ['A', 'B', 'E', 'F', 'G', 'I'])
  assert.deepEqual(envMissing(example, [...envPairs('export A=1\nB="2"\r\n#E=1\n G = 5').keys()]), ['E', 'F', 'I'])
  for (const v of ['plain-1', 'two words', 'a#b', "it's", '$HOME "x"']) assert.equal(execFileSync('/bin/sh', ['-c', `${envLine('K', v)}; printf %s "$K"`], { encoding: 'utf8' }), v)
})

test('F119: a key only the example has is said; Add writes it once, its mode kept, never through a link or said; Not needed is the project\'s; no .env: a copy', async t => {
  const rig = await fresh(t, { env: { LAKI_COPIED_MS: '150' } })
  const git = (...a: string[]) => execFileSync('git', a, { cwd: rig.repo, env: rig.env })
  writeFileSync(join(rig.repo, '.gitignore'), '.env\n')
  writeFileSync(join(rig.repo, '.worktreeinclude'), '.env\n')
  writeFileSync(join(rig.repo, '.env.example'), 'PORT=3000\nSTRIPE_WEBHOOK_KEY=\nGIVEN=\nOLD=\n')
  git('add', '-A')
  git('commit', '-qm', 'example')
  writeFileSync(join(rig.repo, '.env'), 'OLD=1')
  chmodSync(join(rig.repo, '.env'), 0o600)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { env: { GIVEN: 'yes' } } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const said = async (id = ws.id) => (await rig.rpc('state')).workspaces.find((w: any) => w.id === id).envMissing
  assert.deepEqual(await until(said, 'it says so'), [{ file: '.env', example: '.env.example', keys: ['STRIPE_WEBHOOK_KEY'] }])
  const add = (o: object = {}) => rig.rpc('envMissing', { ws: ws.id, act: 'add', file: '.env', key: 'STRIPE_WEBHOOK_KEY', value: 'fake-secret one', ...o })
  await assert.rejects(add({ from: { ws: ws.id, tab: tab.id } }), /an agent can't|it's the user's/)
  await assert.rejects(add({ value: 'a\nB=2' }), /one line/)
  await assert.rejects(add({ key: 'PATH' }), /not missing/)
  await assert.rejects(add({ file: '../.env' }), /not missing/)
  assert.deepEqual(await add({ checkout: true }), { left: [] })
  for (const at of [ws.path, rig.repo]) assert.equal(readFileSync(join(at, '.env'), 'utf8'), "OLD=1\nSTRIPE_WEBHOOK_KEY='fake-secret one'\n")
  assert.equal(statSync(join(ws.path, '.env')).mode & 0o777, 0o600)
  assert.equal(await said(), undefined)
  assert.ok(!JSON.stringify(await rig.rpc('state')).includes('fake-secret one'), 'no value in the view')
  assert.deepEqual(spawnSync('/usr/bin/grep', ['-rl', 'fake-secret one', rig.data], { encoding: 'utf8' }).stdout.split('\n').filter(x => x && !x.endsWith('/.env')), [], 'nor in a log or a file of Laki')

  // a teammate's new key; the .env a link now: read, never written
  writeFileSync(join(ws.path, '.env.example'), 'STRIPE_WEBHOOK_KEY=\nNEW=\nOTHER=\n')
  assert.deepEqual((await until(said, 'the new ones'))[0].keys, ['NEW', 'OTHER'])
  rmSync(join(ws.path, '.env'))
  symlinkSync(join(rig.repo, '.env'), join(ws.path, '.env'))
  await assert.rejects(add({ key: 'NEW' }), /is a link/)
  assert.deepEqual((await rig.rpc('envMissing', { ws: ws.id, act: 'skip', file: '.env', key: 'NEW' })).left[0].keys, ['OTHER'])

  // none at all: the example's copy
  rmSync(join(ws.path, '.env'))
  await until(async () => (await said())?.[0].none, 'no .env')
  assert.deepEqual(await rig.rpc('envMissing', { ws: ws.id, act: 'copy', file: '.env' }), { left: [] }, 'its keys are there now, for you to fill in')
  assert.equal(statSync(join(ws.path, '.env')).mode & 0o777, 0o600)

  // only one git follows beside it (.env.test): never where a value goes; a copy of the example is
  rmSync(join(ws.path, '.env'))
  writeFileSync(join(ws.path, '.env.test'), 'PORT=1\n')
  execFileSync('git', ['add', '-f', '.env.test'], { cwd: ws.path, env: rig.env })
  assert.deepEqual((await until(async () => (l => l?.[0].keys.includes('STRIPE_WEBHOOK_KEY') && l)(await said()), 'none of its own')).map((x: any) => [x.file, x.none]), [['.env', true]])
  await assert.rejects(add({ file: '.env.test' }), /not missing/)
  assert.equal(readFileSync(join(ws.path, '.env.test'), 'utf8'), 'PORT=1\n')
})
