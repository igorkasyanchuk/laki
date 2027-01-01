// #B2: the weekly backup (daemon/dataBackup.ts backupTick): into Settings' folder once the newest .tgz there is a
// week old (LAKI_BACKUP_MS: the tick and the week, a test's), the newest four of its own kept, nothing else in the
// folder touched; a folder that isn't there: one notice, not one a tick; offered once after your first backup
import assert from 'node:assert/strict'
import fs, { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { syncBuiltinESMExports } from 'node:module'
import { test } from 'node:test'
import { connect, fresh, running, seen, sleep, until } from './helpers.ts'
import { tmp } from './tmp.ts'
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
  const work = () => app.events.filter((e: any) => e.ev === 'notice' && e.title === 'Back up unpushed work too?').length
  await rig.rpc('settingsSet', { backupEvery: 'off' })
  await rig.rpc('dataBackup', { file: join(folder, 'off.tgz') })
  await new Promise(ok => setTimeout(ok, 300))
  assert.equal(work(), 0, 'no weekly one to add it to')
  await rig.rpc('settingsSet', { backupEvery: 'weekly' })
  await rig.rpc('dataBackup', { file: join(folder, 'second.tgz') })
  await new Promise(ok => setTimeout(ok, 300))
  assert.equal(app.events.filter((e: any) => e.ev === 'notice' && e.title === 'Back up every week?').length, 1, 'offered once')
  await until(() => work() === 1, 'its offer')
})

test('#B2: the default folder (~/Documents/Laki backups) is made the first time, when ~/Documents is there; no folder set: that one', async t => {
  const rig = await fresh(t, { env: { LAKI_BACKUP_MS: '1000' } })
  mkdirSync(join(rig.home, 'Documents'))
  await rig.rpc('settingsSet', { backupEvery: 'weekly', backupDir: '' }) // the field emptied: its placeholder's folder, not none
  const folder = join(rig.home, 'Documents', 'Laki backups')
  await until(() => existsSync(folder) && readdirSync(folder).some(n => /^laki-weekly-.*\.tgz$/.test(n)), 'a backup in the folder it made', 20000)
})

test("R146: only Laki's own backups make the weekly one wait: another .tgz doesn't, one you made does, said once", async t => {
  const rig = await fresh(t, { env: { LAKI_BACKUP_MS: '1500' } })
  const [other, own] = [join(rig.home, 'other'), join(rig.home, 'own')]
  mkdirSync(other), mkdirSync(own)
  writeFileSync(join(other, 'foreign.tgz'), 'x')
  const later = new Date(Date.now() + 600_000) // fresh for as long as this runs
  utimesSync(join(other, 'foreign.tgz'), later, later)
  await rig.rpc('settingsSet', { backupEvery: 'weekly', backupDir: other })
  await until(() => readdirSync(other).some(n => n.startsWith('laki-weekly-')), 'made beside it', 20000)
  assert.ok(existsSync(join(other, 'foreign.tgz')))
  const mine = join(own, 'laki-backup-2026-12-01-090000.tgz')
  writeFileSync(mine, 'x')
  utimesSync(mine, later, later)
  await rig.rpc('settingsSet', { backupDir: own })
  await until(() => rig.out.includes(`weekly backup: not due, ${mine} is fresh`), 'said in the log', 20000)
  await new Promise(ok => setTimeout(ok, 3500))
  assert.deepEqual(readdirSync(own), ['laki-backup-2026-12-01-090000.tgz'])
  assert.equal(rig.out.split('weekly backup: not due').length, 2, 'once a day')
})

test('R146: Needs attention: no backup after two weeks with workspaces; one made: none; a weekly one that stopped two weeks ago', async t => {
  const rig = await fresh(t, { env: { LAKI_HEALTH_MS: '1', ANTHROPIC_API_KEY: 'fake-secret', OPENAI_API_KEY: 'fake-secret' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const rows = async () => (await rig.rpc('health')).filter((r: any) => r.id.startsWith('backup')).map((r: any) => [r.id, r.section, r.spot])
  const edit = async (f: (s: any) => void) => {
    await rig.stop()
    const file = join(rig.data, 'state.json')
    const s = JSON.parse(readFileSync(file, 'utf8'))
    f(s)
    writeFileSync(file, JSON.stringify(s))
    await rig.start()
  }
  assert.deepEqual(await rows(), [], 'a new Laki')
  const DAY = 86400e3
  await edit(s => (s.workspaces[0].created = Date.now() - 20 * DAY))
  assert.deepEqual(await rows(), [['backup:none', 'general', 'Backup']])
  await rig.rpc('dataBackup', { file: join(rig.home, 'mine.tgz') }) // yours, by any name
  assert.equal((await rig.rpc('state')).backupLast.file, join(rig.home, 'mine.tgz'))
  assert.deepEqual(await rows(), [])
  const at = Date.now() - 15 * DAY
  await edit(s => ((s.backupLast.at = at), (s.settings = { ...s.settings, backupEvery: 'weekly', backupDir: join(rig.home, 'gone') })))
  assert.deepEqual(await rows(), [[`backup:${new Date(at).toISOString().slice(0, 10)}`, 'general', 'Backup']])
  await rig.rpc('settingsSet', { backupEvery: 'off' })
  assert.deepEqual(await rows(), [])
})

test('R258: a weekly one that left something out never pushes out the newest whole one; a whole one again: as ever', async () => {
  const { weeklyOver } = await import('../src/daemon/dataBackup.ts')
  const n = (d: number, partial = false) => `laki-weekly-2026-12-${String(d).padStart(2, '0')}-090000${partial ? '-partial' : ''}.tgz`
  const l = [n(1), n(8), ...[9, 10, 11, 12, 13].map(d => n(d, true))]
  assert.deepEqual(weeklyOver([...l, 'laki-backup-2026-01-01-090000.tgz', 'mine.tgz']), [n(1), n(9, true)], 'four newest, and the whole one of the 8th')
  assert.deepEqual(weeklyOver([...l.slice(1), n(14)]), [n(8), n(9, true), n(10, true)], 'a newer whole one: the old one goes')
  assert.deepEqual(weeklyOver([n(1, true), n(2, true)]), [])
})

test('R258: a project git fails on: the weekly backup is named partial, said once and in Needs attention, tried again sooner; whole once it can be', async t => {
  const rig = await fresh(t, { env: { LAKI_BACKUP_MS: '1500', LAKI_HEALTH_MS: '1' } })
  const app = await connect(rig)
  const folder = join(rig.home, 'backups')
  mkdirSync(folder)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('wsNew', { project: p.id, preset: 'none', local: true })
  const head = readFileSync(join(rig.repo, '.git/HEAD'))
  writeFileSync(join(rig.repo, '.git/HEAD'), 'ref: nonsense')
  await rig.rpc('settingsSet', { backupEvery: 'weekly', backupDir: folder, backupWork: true })
  const names = () => readdirSync(folder).filter(n => n.startsWith('laki-weekly-'))
  await until(() => names().filter(n => n.endsWith('-partial.tgz')).length >= 2, 'tried again', 30000)
  assert.ok(names().every(n => n.endsWith('-partial.tgz')))
  assert.match(JSON.parse(execFileSync('tar', ['-xzOf', join(folder, names()[0]), 'manifest.json'], { encoding: 'utf8' })).missing[0], /^repo/)
  const told = () => app.events.filter((e: any) => e.ev === 'notice' && e.title === 'The weekly backup is not whole')
  assert.equal(told().length, 1, 'once for the same names')
  assert.ok((await rig.rpc('health')).some((r: any) => r.id === 'backup:partial:repo' && /left out repo/.test(r.what)))
  writeFileSync(join(rig.repo, '.git/HEAD'), head)
  await until(() => names().some(n => !n.endsWith('-partial.tgz')), 'whole again', 30000)
  await until(async () => !(await rig.rpc('state')).backupLast.missing, 'its last one whole')
})

test("R47: a listing's bytes, bsdtar's and GNU tar's; noRoom keeps 50 MB over them", async () => {
  process.env.LAKI_HOME = join(tmpdir(), 'laki-none') // dataBackup.ts' import: never yours
  const { listedBytes, noRoom } = await import('../src/daemon/dataBackup.ts')
  const bsd = '-rw-------  0 igor   staff    1200 Dec 16 18:22 storage/a 5 Jan 1 x.md\ndrwx------  0 igor   staff       0 Dec  6  2025 notes/\n'
  const gnu = '-rw------- igor/domain users 300 2026-12-16 18:22 state.json\n'
  assert.equal(listedBytes(bsd + gnu), 1500)
  assert.equal(noRoom(1e9, 2e9), undefined)
  assert.match(noRoom(3e9, 3e9)!, /takes 3\.1 GB to unpack and 3\.0 GB is free/)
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

// R252, R253: into has two bots with a work folder and a vault (never in a backup) and a report.md of today; the backup an
// older report.md and a new.md. Aside has a full restored-work already: its rename, the last step, fails
const lateFail = async (t: import('node:test').TestContext) => {
  const home = tmp(t, 'laki-restore-')
  process.env.LAKI_HOME = join(home, 'data') // dataBackup.ts' import: never yours
  const { moveIn } = await import('../src/daemon/dataBackup.ts')
  const [into, stage, aside] = ['into', 'stage', 'aside'].map(n => join(home, n))
  const put = (at: string, text: string) => (mkdirSync(dirname(at), { recursive: true }), writeFileSync(at, text))
  for (const b of ['b1', 'b2']) {
    put(join(into, 'bots', b, 'chat.json'), `today ${b}`)
    put(join(into, 'bots', b, 'work', 'a', 'x.txt'), `work ${b}`)
    put(join(into, 'bots', b, '.vault', 'KEY'), `fake-secret ${b}`)
    put(join(stage, 'bots', b, 'chat.json'), `old ${b}`)
  }
  put(join(into, 'state.json'), '{"workspaces":[],"projects":[]}')
  put(join(stage, 'state.json'), '{"workspaces":[],"projects":[],"old":1}')
  put(join(into, 'storage', 'fix', 'report.md'), 'today')
  put(join(stage, 'storage', 'fix', 'report.md'), '12 Dec')
  put(join(stage, 'storage', 'fix', 'new.md'), 'new')
  put(join(stage, 'work', 'manifest.json'), '{}')
  put(join(into, 'restored-work', 'old.txt'), 'older')
  put(join(aside, 'restored-work', 'full.txt'), 'in the way')
  const words: string[] = []
  const restore = (kept = { stage: false }) => {
    const was = [console.log, console.error] as const
    console.log = console.error = (...a: unknown[]) => void words.push(a.join(' '))
    try {
      return moveIn(stage, aside, into, undefined, kept)
    } finally {
      ;[console.log, console.error] = was
    }
  }
  const read = (...p: string[]) => readFileSync(join(home, ...p), 'utf8')
  return { home, into, stage, aside, restore, words, read }
}

test("R252, R253: a restore that fails late puts back each bot's work and vault, and your own file in Artifacts", async t => {
  const r = await lateFail(t)
  const kept = { stage: false }
  assert.equal(r.restore(kept), false)
  for (const b of ['b1', 'b2']) assert.deepEqual([r.read('into', 'bots', b, 'chat.json'), r.read('into', 'bots', b, 'work', 'a', 'x.txt'), r.read('into', 'bots', b, '.vault', 'KEY')], [`today ${b}`, `work ${b}`, `fake-secret ${b}`])
  assert.equal(r.read('into', 'storage', 'fix', 'report.md'), 'today')
  assert.ok(!existsSync(join(r.into, 'storage', 'fix', 'new.md')), "the backup's new file gone again")
  assert.deepEqual([r.read('stage', 'storage', 'fix', 'report.md'), r.read('stage', 'storage', 'fix', 'new.md')], ['12 Dec', 'new'])
  assert.equal(r.read('into', 'restored-work', 'old.txt'), 'older', "an older restore's work stays")
  assert.equal(r.read('into', 'state.json'), '{"workspaces":[],"projects":[]}')
  assert.equal(kept.stage, false, 'all back: the stage may go')
  assert.ok(existsSync(join(r.aside, 'restored-work', 'full.txt')), 'aside stays while a file is in it')
})

test('R252, R253: one that can\'t go back: aside and the stage stay, the log names both and never says "as it was"', async t => {
  const r = await lateFail(t)
  const real = fs.renameSync
  t.after(() => {
    fs.renameSync = real
    syncBuiltinESMExports()
  })
  fs.renameSync = ((a: string, b: string) => {
    if (a === join(r.into, 'bots', 'b1', 'work') || a === join(r.aside, 'storage', 'fix', 'report.md')) throw new Error('disk trouble') // only the way back
    real(a, b)
  }) as typeof fs.renameSync
  syncBuiltinESMExports()
  const kept = { stage: false }
  assert.equal(r.restore(kept), false)
  assert.equal(kept.stage, true, 'apply leaves the stage')
  assert.equal(r.read('stage', 'bots', 'b1', 'work', 'a', 'x.txt'), 'work b1')
  assert.equal(r.read('aside', 'storage', 'fix', 'report.md'), 'today')
  assert.equal(r.read('into', 'bots', 'b2', 'work', 'a', 'x.txt'), 'work b2', 'the rest went back')
  const said = r.words.join('\n')
  assert.ok(said.includes(r.aside) && said.includes(r.stage), said)
  assert.doesNotMatch(said, /as it was|fake-secret/)
})

test("a restore's state.json keeps this Mac's own keys: written whole (writeAtomic), 0600, no temp file left", async () => {
  const home = mkdtempSync(join(tmpdir(), 'laki-restore-'))
  process.env.LAKI_HOME = join(home, 'data') // dataBackup.ts' import: never yours
  const { moveIn } = await import('../src/daemon/dataBackup.ts')
  const [into, stage] = [join(home, 'into'), join(home, 'stage')]
  for (const d of [into, stage]) mkdirSync(d)
  writeFileSync(join(into, 'state.json'), JSON.stringify({ projects: [], backupLast: 1, claudeTokenAt: { home: 9 } }), { mode: 0o644 })
  writeFileSync(join(stage, 'state.json'), JSON.stringify({ projects: [{ id: 'p1' }], backupLast: 2, claudeTokenAt: { home: 3 } }))
  assert.equal(moveIn(stage, join(home, 'aside'), into, ['state.json']), true)
  const now = JSON.parse(readFileSync(join(into, 'state.json'), 'utf8'))
  assert.deepEqual([now.projects, now.backupLast, now.claudeTokenAt], [[{ id: 'p1' }], 1, { home: 9 }], "the backup's, this Mac's own keys kept")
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

// R44: what extensions keep (their data, chats, a workspace's instance), workflows' history and the browser recordings go
// in; logs, kept copies and secrets never. Restored: a backup with none of them leaves this Mac's. Artifacts only when asked
test("R44: extensions' data, workflows' history and browser recordings in a backup and back; no secret, log nor artifact unless --artifacts; an older backup leaves them", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'one' })
  const shell = await rig.rpc('tabNew', { ws: ws.id, kind: 'shell' })
  const store = await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).storage ?? JSON.parse(readFileSync(join(rig.data, 'state.json'), 'utf8')).workspaces.find((w: any) => w.id === ws.id).storage, 'its storage folder')
  assert.ok(shell.id)
  const put = (at: string, text: string) => (mkdirSync(dirname(at), { recursive: true }), writeFileSync(at, text))
  const D = (...x: string[]) => join(rig.data, ...x)
  put(D('widget-data', 'clock.kv.json'), '{"streak":7}')
  put(D('widget-data', 'clock', 'ws', `${ws.id}.json`), '{"data":1}')
  put(D('widget-data', 'clock.log'), 'a log line')
  put(D('widget-data', 'clock.log.1'), 'an older one')
  put(D('widget-data', 'clock.history', '1', 'widget.json'), '{}')
  put(D('widget-data', 'laki'), '#!/bin/sh')
  put(D('widget-secrets.json'), '{"clock":{"token":"fake-secret-widget"}}')
  put(D('workflow-history', 'yours-x', '1.md'), '# x')
  put(join(store, 'flows', 'login.json'), '{"laki":"browser-flow","steps":[]}')
  put(join(store, 'reports', 'week.md'), '# Week')
  put(join(store, '.laki-secrets', 'k'), 'fake-secret-old')
  put(join(store, 'scratch', 'gen.py'), 'x')
  symlinkSync('/etc/hosts', join(store, 'reports', 'hosts'))
  const list = (f: string) => execFileSync('tar', ['-tzf', f], { encoding: 'utf8' }).split('\n').filter(n => n && !n.endsWith('/')).map(n => n.replace(/^\.\//, ''))
  const at = `storage/${basename(store)}`
  const file = join(rig.home, 'b.tgz')
  const r = await rig.rpc('dataBackup', { file })
  const names = list(file)
  for (const f of ['widget-data/clock.kv.json', `widget-data/clock/ws/${ws.id}.json`, 'workflow-history/yours-x/1.md', `${at}/flows/login.json`]) assert.ok(names.includes(f), f)
  assert.ok(!names.some(n => /\.log|\.history|widget-secrets|widget-data\/laki$|reports|secrets|scratch/.test(n)), names.join(' '))
  assert.deepEqual([r.manifest.counts.recordings, r.manifest.counts.artifacts], [1, undefined])
  // with the artifacts: their size first, nothing written by a dry run; never a link, its secrets or its scratch
  const dry = await rig.rpc('dataBackup', { dryRun: true })
  assert.equal(dry.artifacts.files, 2)
  assert.ok(dry.artifacts.bytes > 5)
  const full = join(rig.home, 'full.tgz')
  const said = await rig.cli('backup', full, '--artifacts')
  assert.equal(said.code, 0, said.err)
  assert.match(said.err, /artifacts: 2 files/)
  assert.deepEqual(list(full).filter(n => n.startsWith('storage/')).sort(), [`${at}/flows/login.json`, `${at}/reports/week.md`])
  const out = mkdtempSync(join(rig.home, 'x-'))
  execFileSync('tar', ['-xzf', full, '-C', out])
  assert.throws(() => execFileSync('grep', ['-rlF', 'fake-secret', out]), (e: { status?: number }) => e.status === 1, 'no secret in it')
  const asides: string[] = []
  const again = async (f: string) => {
    const { aside } = await rig.rpc('dataRestore', { file: f, force: true })
    assert.ok(!asides.includes(aside), 'a folder of its own, in the same second too')
    asides.push(aside)
    await until(() => !existsSync(D('daemon.lock')), 'the restore moved in and the daemon gone')
    assert.ok(asides.every(x => existsSync(join(x, 'state.json'))), "what was here kept, an earlier restore's too")
    await rig.stop()
    await rig.start()
  }
  // restored: what's in it back, what's here beside it stays
  put(D('widget-data', 'clock.kv.json'), '{"streak":0}')
  rmSync(join(store, 'flows'), { recursive: true })
  put(join(store, 'reports', 'week.md'), '# Changed')
  put(join(store, 'reports', 'new.md'), '# New')
  await again(full)
  assert.equal(readFileSync(D('widget-data', 'clock.kv.json'), 'utf8'), '{"streak":7}')
  assert.ok(existsSync(join(store, 'flows', 'login.json')), 'the recording back')
  assert.deepEqual(['week.md', 'new.md'].map(f => readFileSync(join(store, 'reports', f), 'utf8')), ['# Week', '# New'])
  // its agents write in that folder: a link they left there is never read nor written through
  const out2 = mkdtempSync(join(rig.home, 'y-'))
  for (const d of ['flows', 'reports']) rmSync(join(store, d), { recursive: true }), symlinkSync(out2, join(store, d))
  writeFileSync(join(out2, 'auth.json'), '{"t":"fake-secret"}')
  const through = join(rig.home, 'through.tgz')
  await rig.rpc('dataBackup', { file: through, artifacts: true })
  assert.deepEqual(list(through).filter(n => n.startsWith('storage/')), [], 'nothing read through a link')
  await again(full)
  assert.deepEqual(readdirSync(out2), ['auth.json'], 'nothing written through one')
  // R47: what wasn't put back is said as Laki starts, once
  const app = await connect(rig)
  const skipped = await until(() => app.events.find((e: any) => e.ev === 'notice' && /restored/.test(e.title)), 'the skipped files said')
  assert.equal(skipped.title, "2 files weren't restored")
  assert.match(skipped.text, /flows is a link there.*reports is a link there|reports is a link there.*flows is a link there/)
  await until(() => JSON.parse(readFileSync(D('state.json'), 'utf8')).restoreSkipped === undefined, 'not said again')
  for (const d of ['flows', 'reports']) rmSync(join(store, d))
  await again(full)
  put(join(store, 'reports', 'new.md'), '# New')
  // one from before they went in: this Mac's stay
  for (const d of ['widget-data', 'workflow-history', 'storage']) rmSync(join(out, d), { recursive: true })
  const old = join(rig.home, 'old.tgz')
  execFileSync('tar', ['-czf', old, '-C', out, ...readdirSync(out)])
  put(D('widget-data', 'clock.kv.json'), '{"streak":8}')
  // R47: the dry run says what stays, as it stays; too little room: refused before anything is unpacked
  const rows = (await rig.rpc('dataRestore', { file: old, dryRun: true })).rows
  assert.deepEqual(rows.find((r: any) => r.what === 'recordings'), { what: 'recordings', now: 1, backup: 1 })
  put(D('test-disk-full'), '')
  await assert.rejects(rig.rpc('dataRestore', { file: old, force: true }), /not enough disk space: the backup takes \d+ MB to unpack and 0 MB is free\. Nothing was changed/)
  rmSync(D('test-disk-full'))
  assert.deepEqual(readdirSync(rig.data).filter(n => n.startsWith('.restore-')), [])
  await again(old)
  assert.equal(readFileSync(D('widget-data', 'clock.kv.json'), 'utf8'), '{"streak":8}')
  assert.ok(existsSync(D('workflow-history', 'yours-x', '1.md')) && existsSync(join(store, 'flows', 'login.json')) && existsSync(join(store, 'reports', 'new.md')))
})

// R119: GNU tar's exit 1: a log grew while it was read, the archive whole. bsdtar (macOS') says nothing of it, so a tar of
// the test's own, the system's behind it, says it
test("R119: a backup is kept when tar only says a file changed as it was read, and restores; any other word or code is refused, nothing left", async t => {
  const rig = await fresh(t)
  const says = join(rig.home, 'tar-says')
  writeFileSync(join(rig.home, 'bin', 'tar'), `#!/bin/sh
/usr/bin/tar "$@" || exit
case "$1" in -czf) [ "$LC_ALL" = C ] || exit 9; [ -f '${says}' ] || exit 0; tail -n +2 '${says}' >&2; exit $(head -1 '${says}');; esac
`, { mode: 0o755 })
  await rig.rpc('projectAdd', { path: rig.repo })
  writeFileSync(join(rig.data, 'notes.md'), 'x')
  const changed = 'tar: ./bots/a/acts.jsonl: file changed as we read it'
  const file = (n: number) => join(rig.home, `b${n}.tgz`)
  const make = (n: number, code: number, ...lines: string[]) => (writeFileSync(says, [code, ...lines, ''].join('\n')), rig.rpc('dataBackup', { file: file(n) }))
  await make(1, 1, changed, 'tar: ./x\\303\\251.tmp: File removed before we read it', 'tar: Exiting with failure status due to previous errors')
  assert.ok(execFileSync('tar', ['-tzf', file(1)], { encoding: 'utf8' }).includes('state.json'))
  assert.match(rig.out, /backup: 2 files changed while it was made/)
  for (const [n, code, ...lines] of [[2, 2, changed], [3, 1, changed, 'tar: ./state.json: Cannot open: Permission denied'], [4, 1], [5, 1, 'tar: Exiting with failure status due to previous errors']] as [number, number, ...string[]][]) {
    await assert.rejects(make(n, code, ...lines), /tar: /, `${code} ${lines.join(' · ')}`)
    assert.deepEqual(readdirSync(rig.home).filter(f => f.startsWith(`b${n}.tgz`)), [], 'no file left')
  }
  // R190: a workspace's file gone since it was listed, in bsdtar's words and GNU's
  const went = 'tar: scratch/plain/a.db-journal: Cannot stat: No such file or directory'
  await make(6, 1, went, 'tar: Error exit delayed from previous errors.')
  await make(7, 2, went, 'tar: Exiting with failure status due to previous errors')
  await assert.rejects(make(8, 1, went.replace('scratch/plain/a.db-journal', 'state.json')), /tar: /)
  rmSync(says)
  const r = await rig.rpc('dataRestore', { file: file(1), dryRun: true })
  assert.equal(r.manifest.counts.projects, 1)
})

test("R190: No project's files are in a backup, 200 MB in all unless --artifacts; restored beside what's there, never over a newer one", async t => {
  const a = await fresh(t, { env: { LAKI_BACKUP_SCRATCH: '2000' } })
  const ws = await a.rpc('wsNew', { noProject: true, preset: 'shell', name: 'plain' })
  const put = (f: string, text: string, at: number) => (mkdirSync(dirname(join(ws.path, f)), { recursive: true }), writeFileSync(join(ws.path, f), text), utimesSync(join(ws.path, f), at, at))
  put('plan.md', 'the plan', 1_700_000_000)
  put('src/a.txt', 'a', 1_700_000_000)
  put('node_modules/x/index.js', 'x', 1_700_000_000)
  put('.git/HEAD', 'ref', 1_700_000_000)
  put('old.bin', 'o'.repeat(3000), 1_600_000_000) // past what it takes
  symlinkSync('/etc/hosts', join(ws.path, 'link'))
  const file = join(a.home, 'b.tgz')
  const r = await a.rpc('dataBackup', { file })
  assert.equal(r.manifest.counts.scratch, 2)
  assert.deepEqual(r.left, { files: 1, bytes: 3000 })
  const names = (f: string) => execFileSync('tar', ['-tzf', f], { encoding: 'utf8' }).split('\n').filter(n => n.startsWith('scratch/')).sort()
  assert.deepEqual(names(file), [`scratch/${ws.id}/plan.md`, `scratch/${ws.id}/src/a.txt`])
  const said = await a.cli('backup', join(a.home, 'all.tgz'), '--artifacts')
  assert.ok(names(join(a.home, 'all.tgz')).includes(`scratch/${ws.id}/old.bin`), said.err)
  assert.match(said.out, /3 of No project workspaces' files/)

  // one it can't read (a container's) stays out, said; the backup is made
  put('locked.db', 'x', 1_700_000_000)
  chmodSync(join(ws.path, 'locked.db'), 0)
  assert.deepEqual((await a.rpc('dataBackup', { file: join(a.home, 'c.tgz') })).left, { files: 2, bytes: 3001 })
  assert.deepEqual(names(join(a.home, 'c.tgz')), names(file))
  rmSync(join(ws.path, 'locked.db'), { force: true })

  // another Mac: a newer file of the same name stays, an older one goes aside
  const b = await fresh(t)
  const there = join(b.data, 'scratch', ws.id)
  mkdirSync(there, { recursive: true })
  writeFileSync(join(there, 'plan.md'), 'newer here')
  mkdirSync(join(there, 'src'))
  writeFileSync(join(there, 'src/a.txt'), 'older here')
  utimesSync(join(there, 'src/a.txt'), 1_600_000_000, 1_600_000_000)
  const look = await b.cli('restore', file, '--dry-run')
  assert.equal(look.code, 0, look.err)
  assert.equal(readFileSync(join(there, 'plan.md'), 'utf8'), 'newer here')
  const { pid } = b.info()
  const { aside } = await b.rpc('dataRestore', { file })
  await until(() => { try { return process.kill(pid, 0) && false } catch { return true } }, 'it stops')
  await until(() => readFileSync(join(there, 'src/a.txt'), 'utf8') === 'a', 'put back')
  assert.equal(readFileSync(join(there, 'plan.md'), 'utf8'), 'newer here')
  assert.equal(readFileSync(join(aside, 'scratch', ws.id, 'src/a.txt'), 'utf8'), 'older here')
  const s = JSON.parse(readFileSync(join(b.data, 'state.json'), 'utf8'))
  assert.equal(s.workspaces.find((w: any) => w.id === ws.id).path, there, "this Mac's folder")
  assert.equal(s.projects.find((p: any) => p.kind === 'scratch').path, join(b.data, 'scratch'))
  assert.match(s.restoreSkipped?.first?.[0] ?? '', /plan\.md: newer there/)

  // a path out of it is refused before anything is unpacked
  const bad = join(a.home, 'bad')
  mkdirSync(join(bad, 'scratch'), { recursive: true })
  writeFileSync(join(bad, 'manifest.json'), '{}')
  writeFileSync(join(a.home, 'out.txt'), 'x')
  execFileSync('tar', ['-czPf', join(a.home, 'bad.tgz'), '-C', bad, 'manifest.json', 'scratch/../../out.txt'])
  await assert.rejects(a.rpc('dataRestore', { file: join(a.home, 'bad.tgz') }), /not a Laki backup: it has scratch\/\.\.\//)
})

test("R256: laki restore of a slow archive: a caller that leaves changes nothing, an agent that began meanwhile stops it, and the next one goes in", async t => {
  const bin = tmp(t, 'slow-tar')
  const rig = await fresh(t)
  mkdirSync(join(rig.env.HOME, 'bin'), { recursive: true }) // first on the rig's PATH
  writeFileSync(join(rig.env.HOME, 'bin', 'tar'), `#!/bin/sh\ncase "$1" in -xzf) if [ -e "${bin}/slow" ]; then touch "${bin}/at"; while [ -e "${bin}/slow" ]; do sleep 0.05; done; fi;; esac\nexec /usr/bin/tar "$@"\n`, { mode: 0o755 })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const file = join(bin, 'b.tgz')
  await rig.rpc('dataBackup', { file })
  const { pid } = rig.info()
  const stages = () => readdirSync(rig.data).filter(n => n.startsWith('.restore-'))
  const slow = () => (rmSync(join(bin, 'at'), { force: true }), writeFileSync(join(bin, 'slow'), ''))
  const go = () => rmSync(join(bin, 'slow'))
  const read = () => until(() => existsSync(join(bin, 'at')), 'being read')
  // ⌃C midway
  slow()
  const { port } = rig.info()
  const stop = new AbortController()
  const asked = fetch(`http://127.0.0.1:${port}/rpc`, { method: 'POST', headers: { authorization: `Bearer ${rig.app}`, connection: 'close' }, body: JSON.stringify({ method: 'dataRestore', params: { file } }), signal: stop.signal }).catch(() => 'left')
  await read()
  stop.abort()
  assert.equal(await asked, 'left')
  await sleep(200)
  go()
  await until(() => !stages().length, 'the stage gone')
  await sleep(400)
  assert.equal(rig.info().pid, pid, 'no restart')
  assert.match(rig.out, /whoever asked left before it was read: nothing changed/)
  // an agent begins while it's read
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(async () => (x => x?.resumeId && x.status === 'idle' && x)(await rig.tab(ws.id)), 'its agent') as any
  slow()
  const second = rig.rpc('dataRestore', { file }).then(() => 'in', (e: Error) => e.message)
  await read()
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  go()
  assert.match(await second, /agents are working: stop them first/)
  assert.deepEqual(stages(), [])
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: { hook_event_name: 'Stop', last_assistant_message: 'Done.' } })
  assert.ok((await rig.rpc('dataRestore', { file })).rows.length)
  await until(() => !existsSync(join(rig.data, 'daemon.json')) || rig.info().pid !== pid, 'it restarts now')
})

test('R254: a restore cut off between two renames, between names or among the files: two starts later the data is one day’s, whole; its dated copies are of what came back; a mark not Laki’s moves nothing', async t => {
  const rig = await fresh(t, { env: { LAKI_TEST_RESTORE_KILL: '' } })
  const at = (...p: string[]) => join(rig.data, ...p)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'day one' })
  mkdirSync(at('notes'), { recursive: true })
  const folder: string = await until(async () => (await rig.rpc('state')).workspaces[0].storage, 'its storage folder')
  const write = (day: string) => (writeFileSync(at('notes', 'day.md'), day), writeFileSync(join(folder, 'day.txt'), day))
  write('one')
  await rig.rpc('settingsSet', { bots: true })
  const bot = await rig.rpc('botAdd', { name: 'Ada' })
  mkdirSync(at('bots', bot.id, '.vault'), { recursive: true }), writeFileSync(at('bots', bot.id, '.vault', 'K'), 'fake-secret')
  const file = join(rig.home, 'one.tgz')
  await rig.rpc('dataBackup', { file, artifacts: true })
  write('two')
  const two = await rig.rpc('wsNew', { project: p.id, preset: 'none', name: 'day two' })
  const day = async () => [(await rig.rpc('state')).workspaces.length, readFileSync(at('notes', 'day.md'), 'utf8'), readFileSync(join(folder, 'day.txt'), 'utf8')]
  const left = () => readdirSync(rig.data).filter(n => /^\.restore-|^restore\.json$/.test(n))
  const again = async (kill: string) => {
    await rig.stop()
    rig.env.LAKI_TEST_RESTORE_KILL = kill
    await rig.start()
    const { pid } = rig.info()
    await rig.rpc('dataRestore', { file, force: true })
    await until(() => !running(pid), 'it ended')
    assert.equal(left().length, 2, `cut off at ${kill}`)
    rig.env.LAKI_TEST_RESTORE_KILL = ''
    await rig.start(), await rig.stop(), await rig.start()
  }
  // the last: the bot's vault is back with it, and the files not begun
  for (const kill of ['/\\.restore-\\w+/state\\.json$', `${rig.data}/notes$`, '/\\.restore-\\w+/bots$', '/bots/[^/]+/.vault$']) {
    await again(kill)
    assert.deepEqual(await day(), [2, 'two', 'two'], kill)
    assert.deepEqual(left(), [], kill)
    assert.match(rig.out, /restore cut off: taken back/)
    assert.ok(existsSync(at('bots', bot.id, '.vault', 'K')), kill)
  }
  // what moveIn itself couldn't put back (R252): the bot's work, in the stage alone, is back in its place; your own file stays in aside, said. Finder's file among the bots stops nothing
  await rig.stop()
  const [half, yours] = [at('.restore-abc123'), at('backup-before-restore-1')]
  const mark = () => writeFileSync(at('restore.json'), JSON.stringify({ v: 1, stage: half, aside: yours, names: ['bots'], had: ['bots'], staged: ['bots'], phase: 'moving' }))
  mkdirSync(join(half, 'bots', bot.id, 'work'), { recursive: true }), writeFileSync(join(half, 'bots', bot.id, 'work', 'x.txt'), 'the only one')
  mkdirSync(join(yours, 'storage', 'fix'), { recursive: true }), writeFileSync(join(yours, 'storage', 'fix', 'report.md'), 'today')
  mark(), await rig.start(), await rig.stop()
  assert.equal(readFileSync(at('bots', bot.id, 'work', 'x.txt'), 'utf8'), 'the only one')
  assert.equal(readFileSync(join(yours, 'storage', 'fix', 'report.md'), 'utf8'), 'today')
  assert.ok(rig.out.includes(`but for what is in ${yours}`))
  fs.cpSync(at('bots'), join(yours, 'bots'), { recursive: true })
  for (const d of [at('bots'), join(yours, 'bots')]) writeFileSync(join(d, '.DS_Store'), 'x')
  mark(), await rig.start()
  assert.ok(!existsSync(join(yours, 'bots')) && existsSync(at('bots', bot.id, 'work', 'x.txt')))
  rmSync(yours, { recursive: true })
  // a path out of the data folder in the mark: nothing touched
  await rig.stop()
  const out = join(rig.home, 'outside')
  mkdirSync(out), writeFileSync(join(out, 'keep.txt'), 'x')
  for (const aside of [out, `${rig.data}/backup-before-restore-1/../../outside`]) writeFileSync(at('restore.json'), JSON.stringify({ v: 1, stage: at('.restore-abc123'), aside, names: ['notes'], had: ['notes'], staged: ['notes'], phase: 'done' })), await rig.start(), assert.ok(rig.out.includes("isn't one Laki wrote") && existsSync(at('restore.json')) && existsSync(join(out, 'keep.txt'))), await rig.stop()
  rmSync(at('restore.json'))
  // one it can't take back: said, both folders left, and no later start tries again over what you did since
  const [stage, aside] = [at('.restore-abc123'), at('backup-before-restore-1')]
  for (const d of [stage, aside]) mkdirSync(join(d, 'notes'), { recursive: true })
  writeFileSync(at('restore.json'), JSON.stringify({ v: 1, stage, aside, names: ['notes'], had: ['notes'], staged: ['notes'], phase: 'moving' }))
  await rig.start()
  assert.deepEqual([at('restore.json'), stage, aside].map(f => existsSync(f)), [false, true, true])
  assert.deepEqual(await day(), [2, 'two', 'two'])
  for (const d of [stage, aside]) rmSync(d, { recursive: true })
  assert.ok(readdirSync(rig.data).some(n => /^state\.json\.bak-/.test(n)), 'a copy of today, of day two')
  // every name in, the files under way: it goes on to the end
  await again('/\\.restore-\\w+/storage/.*day\\.txt$')
  assert.deepEqual(await day(), [1, 'one', 'one'])
  assert.deepEqual(left(), [])
  assert.ok(!(await rig.rpc('state')).workspaces.some((w: any) => w.id === two.id))
  // state.json gone after it: the copy that loads is the restored data's
  await rig.stop()
  rmSync(at('state.json'))
  await rig.start()
  assert.deepEqual((await rig.rpc('state')).workspaces.map((w: any) => w.id), [ws.id])
})
