import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { VERSION } from '../src/shared/version.ts'
import { fresh, until } from './helpers.ts'

// R188: the data as it was before a new version touched it
test('R188: another version’s first start keeps one copy of the data, the newest two stay, and one brings a deleted note back', async t => {
  const rig = await fresh(t)
  const at = (...p: string[]) => join(rig.data, ...p)
  const copies = () => readdirSync(rig.data).filter(n => n.startsWith('before-')).sort()
  assert.equal(readFileSync(at('last-version'), 'utf8'), VERSION)
  assert.deepEqual(copies(), [], 'a first start: nothing to keep')
  await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { notes: true, bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Safe' })
  await rig.stop()
  mkdirSync(at('notes'), { recursive: true })
  writeFileSync(at('notes', 'mine.md'), 'keep me')
  mkdirSync(at('bots', bot.id, '.vault'), { recursive: true })
  writeFileSync(at('bots', bot.id, '.vault', 'k'), 'fake-secret')
  symlinkSync('/etc/hosts', at('notes', 'link.md'))
  mkdirSync(at('before-0.1.0.part')) // one cut short
  const update = async (from: string) => (writeFileSync(at('last-version'), from), await rig.start(), await rig.stop())
  const was = readFileSync(at('state.json'), 'utf8')
  await update('0.100.0')
  assert.deepEqual(copies(), ['before-0.100.0'])
  assert.equal(readFileSync(at('before-0.100.0', 'state.json'), 'utf8'), was, 'as it was before the start')
  assert.deepEqual([existsSync(at('before-0.100.0', 'notes', 'mine.md')), existsSync(at('before-0.100.0', 'notes', 'link.md')), existsSync(at('before-0.100.0', 'bots', bot.id)), existsSync(at('before-0.100.0', 'bots', bot.id, '.vault'))], [true, false, true, false])
  await rig.start(), await rig.stop()
  assert.deepEqual(copies(), ['before-0.100.0'], 'the same version again: none')
  await update('0.101.0')
  await update('0.102.0')
  assert.deepEqual(copies(), ['before-0.101.0', 'before-0.102.0'], 'the oldest went')
  // full: none, and the version is noted
  writeFileSync(at('test-disk-full'), '')
  await update('0.103.0')
  assert.deepEqual(copies(), ['before-0.101.0', 'before-0.102.0'])
  // back: the note deleted since is there again, today's data aside
  rmSync(at('test-disk-full')), rmSync(at('notes', 'mine.md'))
  writeFileSync(at('notes', 'new.md'), 'made since')
  await rig.start()
  assert.deepEqual((await rig.rpc('beforeCopies')).map((c: any) => c.from), ['0.102.0', '0.101.0'])
  const dry = await rig.rpc('dataRestore', { file: 'before-0.102.0', dryRun: true })
  assert.deepEqual(dry.rows.find((r: any) => r.what === 'projects'), { what: 'projects', now: 1, backup: 1 })
  // held, then given up: the next stop moves nothing
  await rig.rpc('dataRestore', { file: 'before-0.102.0', force: true, hold: true })
  await rig.rpc('restoreDrop')
  assert.ok(!readdirSync(rig.data).some(n => n.startsWith('.restore-')))
  await rig.rpc('dataRestore', { file: 'before-0.102.0', force: true, hold: true })
  await rig.stop()
  assert.equal(readFileSync(at('notes', 'mine.md'), 'utf8'), 'keep me')
  assert.equal(existsSync(at('notes', 'new.md')), false)
  const aside = await until(() => readdirSync(rig.data).find(n => n.startsWith('backup-before-restore-')), 'aside')
  assert.equal(readFileSync(at(String(aside), 'notes', 'new.md'), 'utf8'), 'made since')
  assert.ok(existsSync(at('before-0.102.0', 'notes', 'mine.md')), 'the copy stays')
})
