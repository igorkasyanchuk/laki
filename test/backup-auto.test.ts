// #B2: the weekly backup (daemon/dataBackup.ts backupTick): into Settings' folder once the newest .tgz there is a
// week old (LAKI_BACKUP_MS: the tick and the week, a test's), the newest four of its own kept, nothing else in the
// folder touched; a folder that isn't there: one notice, not one a tick; offered once after your first backup
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { connect, fresh, seen, until } from './helpers.ts'
import { execFileSync } from 'node:child_process'

test('#B2: a backup each interval, the newest four of its own kept, a foreign file and your own backup never removed; a missing folder: one notice', async t => {
  const rig = await fresh(t, { env: { LAKI_BACKUP_MS: '1500' } })
  const app = await connect(rig)
  const folder = join(rig.home, 'backups')
  mkdirSync(folder)
  writeFileSync(join(folder, 'notes.txt'), 'not Laki’s')
  const yours = join(folder, 'laki-backup-2026-01-01-090000.tgz') // a backup you made, long ago
  writeFileSync(yours, 'x')
  utimesSync(yours, new Date('2026-01-01'), new Date('2026-01-01'))
  await rig.rpc('settingsSet', { backupEvery: 'weekly', backupDir: folder })
  const mine = () => readdirSync(folder).filter(n => /^laki-weekly-\d{4}-\d{2}-\d{2}-\d{6}\.tgz$/.test(n)).sort()
  const made = new Set<string>()
  const watch = () => (mine().forEach(n => made.add(n)), made.size)
  await until(() => watch() >= 2, 'two ticks, two backups', 30000)
  const last = (await rig.rpc('state')).backupLast
  assert.ok(last && last.bytes > 0 && last.file.startsWith(folder), JSON.stringify(last))
  await until(() => watch() >= 5 && mine().length === 4, 'a fifth run, then the oldest of its own removed', 45000)
  assert.deepEqual(mine(), [...made].sort().slice(-4))
  assert.ok(readdirSync(folder).includes('notes.txt'), 'a foreign file never removed')
  assert.ok(readdirSync(folder).includes('laki-backup-2026-01-01-090000.tgz'), 'your own backup never removed')
  // a folder that isn't there: one notice, however many ticks
  await rig.rpc('settingsSet', { backupDir: join(rig.home, 'gone') })
  await seen(app, (e: any) => e.ev === 'notice' && e.title === "The weekly backup didn't run", 'a notice', 15000)
  const ticks = made.size
  await new Promise(ok => setTimeout(ok, 4000)) // two more ticks
  assert.equal(app.events.filter((e: any) => e.ev === 'notice' && e.title === "The weekly backup didn't run").length, 1, 'once')
  assert.equal(watch(), ticks, 'none made meanwhile')
  assert.match(rig.out, /weekly backup: failed: .*gone isn't there/)
})

test("#B2: off unless you turn it on, offered once after your first backup; an agent can't set it", async t => {
  const rig = await fresh(t)
  const app = await connect(rig)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = (await rig.rpc('state')).tabs.find((x: any) => x.workspace === ws.id).id
  await assert.rejects(rig.rpc('settingsSet', { backupEvery: 'weekly', from: { ws: ws.id, tab } }), /backupEvery|isn't an agent's to change|an agent/)
  await assert.rejects(rig.rpc('settingsSet', { backupEvery: 'daily' }), /weekly or off/)
  const folder = join(rig.home, 'mine')
  mkdirSync(folder)
  await rig.rpc('dataBackup', { file: join(folder, 'first.tgz') })
  const offer: any = await seen(app, (e: any) => e.ev === 'notice' && e.title === 'Back up every week?', 'the offer')
  assert.deepEqual(offer.choices, ['Every week', 'No'])
  await app.call('alertAnswer', { id: offer.id, choice: 'Every week' })
  await until(async () => (await rig.rpc('stateOwn')).settings.backupEvery === 'weekly', 'on')
  assert.equal((await rig.rpc('stateOwn')).settings.backupDir, folder)
  await rig.rpc('dataBackup', { file: join(folder, 'second.tgz') })
  await new Promise(ok => setTimeout(ok, 300))
  assert.equal(app.events.filter((e: any) => e.ev === 'notice' && e.title === 'Back up every week?').length, 1, 'offered once')
})

test('#B2: the default folder (~/Documents/Laki backups) is made the first time, when ~/Documents is there; no folder set: that one', async t => {
  const rig = await fresh(t, { env: { LAKI_BACKUP_MS: '1000' } })
  mkdirSync(join(rig.home, 'Documents'))
  await rig.rpc('settingsSet', { backupEvery: 'weekly', backupDir: '' }) // the field emptied: its placeholder's folder, not none
  const folder = join(rig.home, 'Documents', 'Laki backups')
  await until(() => existsSync(folder) && readdirSync(folder).some(n => /^laki-weekly-.*\.tgz$/.test(n)), 'a backup in the folder it made', 20000)
})

test("a restore's move that fails midway is rolled back: what was here is back, nothing half restored", async () => {
  const home = mkdtempSync(join(tmpdir(), 'laki-restore-'))
  process.env.LAKI_HOME = join(home, 'data') // dataBackup.ts' import: never yours
  const { moveIn } = await import('../src/daemon/dataBackup.ts')
  const [into, stage] = [join(home, 'into'), join(home, 'stage')]
  for (const d of [into, stage]) mkdirSync(d)
  for (const n of ['a', 'b']) writeFileSync(join(into, n), `old ${n}`), writeFileSync(join(stage, n), `new ${n}`)
  mkdirSync(join(stage, 'x'))
  writeFileSync(join(stage, 'x', 'y'), 'new y') // into has no x/: its move fails, after a and b moved
  assert.equal(moveIn(stage, join(home, 'aside'), into, ['a', 'b', 'x/y']), false)
  assert.deepEqual(['a', 'b'].map(n => readFileSync(join(into, n), 'utf8')), ['old a', 'old b'], 'what was here, back')
  assert.deepEqual(['a', 'b'].map(n => readFileSync(join(stage, n), 'utf8')), ['new a', 'new b'], "the backup's, back in the stage")
  assert.ok(!existsSync(join(home, 'aside')), 'nothing left aside')
  // all of it: moved in, what was here aside
  assert.equal(moveIn(stage, join(home, 'aside'), into, ['a', 'b']), true)
  assert.deepEqual(['a', 'b'].map(n => readFileSync(join(into, n), 'utf8')), ['new a', 'new b'])
  assert.deepEqual(['a', 'b'].map(n => readFileSync(join(home, 'aside', n), 'utf8')), ['old a', 'old b'])
  rmSync(home, { recursive: true, force: true })
})

test("a restore's state.json keeps this Mac's own keys: written whole (writeAtomic), 0600, no temp file left", async () => {
  const home = mkdtempSync(join(tmpdir(), 'laki-restore-'))
  process.env.LAKI_HOME = join(home, 'data') // dataBackup.ts' import: never yours
  const { moveIn } = await import('../src/daemon/dataBackup.ts')
  const [into, stage] = [join(home, 'into'), join(home, 'stage')]
  for (const d of [into, stage]) mkdirSync(d)
  writeFileSync(join(into, 'state.json'), JSON.stringify({ projects: [], backupLast: 1 }), { mode: 0o644 })
  writeFileSync(join(stage, 'state.json'), JSON.stringify({ projects: [{ id: 'p1' }], backupLast: 2 }))
  assert.equal(moveIn(stage, join(home, 'aside'), into, ['state.json']), true)
  const now = JSON.parse(readFileSync(join(into, 'state.json'), 'utf8'))
  assert.deepEqual([now.projects, now.backupLast], [[{ id: 'p1' }], 1], "the backup's, this Mac's own key kept")
  assert.equal(statSync(join(into, 'state.json')).mode & 0o777, 0o600)
  assert.deepEqual(readdirSync(into).filter(f => f.endsWith('.tmp')), [])
  rmSync(home, { recursive: true, force: true })
})

// L: a bot's folder in a backup (its chat, Activity and artifacts), never its vault (the secrets' files: excluded, their
// names in the manifest only); an archive with a .vault in it refused; restored on this Mac, its vault stays
test("a backup carries each bot's chat, Activity and artifacts, never its vault; an archive with a .vault refused; restored here, the vault stays", async t => {
  const rig = await fresh(t)
  const app = await connect(rig)
  t.after(() => app.ws.close())
  await rig.rpc('settingsSet', { bots: true })
  const b = await rig.rpc('botAdd', { name: 'Keeper' })
  const d = join(rig.data, 'bots', b.id)
  writeFileSync(join(d, 'acts.jsonl'), '{"at":1,"kind":"ask","label":"carry me"}\n')
  mkdirSync(join(d, 'artifacts'), { recursive: true })
  writeFileSync(join(d, 'artifacts', 'report.md'), '# Week\n')
  writeFileSync(join(d, 'chat.json'), '{"said":[{"role":"user","text":"carry me"}]}')
  mkdirSync(join(d, 'work'), { recursive: true })
  writeFileSync(join(d, 'work', '.env'), 'X=fake-secret') // its tools' folder: never in a backup, kept here
  const SECRET = 'ghp_fake_vault_carry'
  await app.call('botVaultSet', { id: b.id, name: 'GH_TOKEN', sites: 'api.github.com', value: SECRET })
  assert.ok(existsSync(join(d, '.vault', 'GH_TOKEN')), 'a file here (no Keychain in a test world)')
  const file = join(rig.home, 'b.tgz')
  const { manifest } = await rig.rpc('dataBackup', { file })
  assert.equal(manifest.counts.bots, 1)
  assert.ok(manifest.secrets.names.includes(`bot:${b.id}:GH_TOKEN`), 'its name, for setting it again')
  const names = execFileSync('tar', ['-tzf', file], { encoding: 'utf8' }).split('\n').map(n => n.replace(/^\.\//, '').replace(/\/$/, ''))
  for (const f of ['chat.json', 'acts.jsonl', 'artifacts/report.md']) assert.ok(names.includes(`bots/${b.id}/${f}`), f)
  assert.ok(!names.some(n => n.split('/').includes('.vault') || n.startsWith(`bots/${b.id}/work`)), names.join(' '))
  const out = mkdtempSync(join(rig.home, 'x-'))
  execFileSync('tar', ['-xzf', file, '-C', out])
  assert.throws(() => execFileSync('grep', ['-rlF', SECRET, out]), (e: { status?: number }) => e.status === 1, 'the value in no file of it')
  // an archive with a .vault: refused before anything is extracted
  const bad = mkdtempSync(join(rig.home, 'bad-'))
  mkdirSync(join(bad, 'bots', 'b1', '.vault'), { recursive: true })
  writeFileSync(join(bad, 'manifest.json'), JSON.stringify({ laki: '1.0.0', stateV: 1, made: Date.now(), counts: {} }))
  writeFileSync(join(bad, 'state.json'), '{}')
  writeFileSync(join(bad, 'bots', 'b1', '.vault', 'K'), 'fake-secret')
  execFileSync('tar', ['-czf', `${bad}.tgz`, '-C', bad, 'manifest.json', 'state.json', 'bots'])
  await assert.rejects(rig.rpc('dataRestore', { file: `${bad}.tgz`, dryRun: true }), /not a Laki backup: it has .*\.vault/)
  // restored on this Mac: its files back, its vault still its own
  writeFileSync(join(d, 'artifacts', 'report.md'), '# Changed\n')
  await rig.rpc('dataRestore', { file, force: true })
  await until(() => !existsSync(join(rig.data, 'daemon.lock')), 'the restore moved in and the daemon gone')
  await rig.stop()
  await rig.start()
  assert.equal(readFileSync(join(d, 'artifacts', 'report.md'), 'utf8'), '# Week\n')
  assert.equal(readFileSync(join(d, '.vault', 'GH_TOKEN'), 'utf8').trim(), SECRET, 'the vault kept on this Mac')
  assert.equal(readFileSync(join(d, 'work', '.env'), 'utf8'), 'X=fake-secret', 'its work folder too')
  assert.deepEqual((await rig.rpc('botVault', { id: b.id })).secrets.map((s: any) => s.name), ['GH_TOKEN'])
  // a backup from before bots went in (none in it): this Mac's bots stay where they are
  rmSync(join(out, 'bots'), { recursive: true })
  const old = join(rig.home, 'old.tgz')
  execFileSync('tar', ['-czf', old, '-C', out, ...readdirSync(out)])
  const dry = await rig.rpc('dataRestore', { file: old, dryRun: true })
  assert.deepEqual(dry.rows.find((r: any) => r.what === 'bots'), { what: 'bots', now: 1, backup: 1 })
  await rig.rpc('dataRestore', { file: old, force: true })
  await until(() => !existsSync(join(rig.data, 'daemon.lock')), 'the restore moved in and the daemon gone')
  await rig.stop()
  await rig.start()
  assert.equal(readFileSync(join(d, 'artifacts', 'report.md'), 'utf8'), '# Week\n', 'its folder kept')
  assert.ok(existsSync(join(d, '.vault', 'GH_TOKEN')))
})
