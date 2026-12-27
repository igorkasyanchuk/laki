import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { connect, fresh, running, seen, until } from './helpers.ts'

test("B3: Uninstall Laki: the laki command and this Laki's skills removed, another Laki's kept; the daemon and the data last", async t => {
  const spots = mkdtempSync('/tmp/laki-cli-')
  t.after(() => rmSync(spots, { recursive: true, force: true }))
  const rig = await fresh(t, { env: { LAKI_CLI_DIRS: `${spots}/bin` } })
  const cli = (await rig.rpc('cliInstall')).path
  await rig.rpc('skillSet', { agent: 'claude', on: true })
  await rig.rpc('skillSet', { agent: 'codex', on: true, skill: 'laki-widget' })
  // gemini's skill drives another data folder's daemon (a dev build's): kept
  const theirs = join(rig.home, '.gemini/config/skills/laki')
  await rig.rpc('skillSet', { agent: 'gemini', on: true })
  writeFileSync(join(theirs, 'laki'), readFileSync(join(theirs, 'laki'), 'utf8').replace(/LAKI_HOME=[^']*/, 'LAKI_HOME=/elsewhere'))

  // a look changes nothing; the data only when asked
  const look = await rig.rpc('uninstall', {})
  const by = (rows: any[], id: string) => rows.find(r => r.id === id)
  assert.deepEqual(look.rows.map((r: any) => [r.id, r.state]), [['cli', 'todo'], ['skills', 'todo'], ['daemon', 'todo'], ['worktrees', 'none'], ['data', 'kept'], ['scratch', 'none'], ['next', 'todo']])
  assert.match(by(look.rows, 'skills').detail, /^Claude Code, Codex; Antigravity: another Laki's, kept$/)
  assert.equal(by(look.rows, 'next').detail, 'Quit Laki and move it to the Trash')
  assert.equal(by((await rig.rpc('uninstall', { data: true })).rows, 'data').state, 'todo')
  // laki uninstall without --yes off a terminal: the list and how, nothing removed
  const said = await rig.cli('uninstall')
  assert.equal(said.code, 0, said.err)
  assert.match(said.out, /○ laki command +/)
  assert.match(said.out, /laki uninstall --yes removes them \(--data: your data too\)/)
  assert.ok(existsSync(cli))

  // run: the command and this Laki's skills go now; another Laki's stays; the daemon (no stop) and the data later
  const app = await connect(rig)
  t.after(() => app.close())
  const r = await rig.rpc('uninstall', { run: true })
  assert.deepEqual(r.rows.map((x: any) => [x.id, x.state]), [['cli', 'done'], ['skills', 'done'], ['daemon', 'later'], ['worktrees', 'none'], ['data', 'kept'], ['scratch', 'none'], ['next', 'todo']])
  assert.ok(!existsSync(cli))
  assert.ok(!existsSync(join(rig.home, '.claude/skills/laki')))
  assert.ok(!existsSync(join(rig.home, '.codex/skills/laki-widget')))
  assert.ok(existsSync(join(theirs, 'SKILL.md')), "another Laki's skill: kept")
  assert.deepEqual((await rig.rpc('uninstall', {})).rows.slice(0, 2).map((x: any) => x.state), ['none', 'kept'])

  // a worktree: said, kept unless picked
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'tree' })
  // one of yours, imported: never Laki's to remove
  const mine = join(rig.home, 'my-tree')
  execFileSync('git', ['-C', rig.repo, 'worktree', 'add', '-q', '-b', 'mine', mine])
  await rig.rpc('worktreeImport', { project: p.id, paths: [realpathSync(mine)] })
  const trees = by((await rig.rpc('uninstall', {})).rows, 'worktrees')
  assert.deepEqual([trees.state, trees.detail], ['kept', '1 worktree Laki made: their uncommitted changes go too'])
  assert.match(by((await rig.rpc('uninstall', { data: true })).rows, 'data').detail, /data\/worktrees stays/)
  // with stop and data: the app is told (it quits), the daemon stops and its data folder goes, but its worktrees/
  const pid = rig.info().pid
  await rig.rpc('uninstall', { run: true, stop: true, data: true })
  await seen(app, (e: any) => e.ev === 'uninstalled', 'the app told')
  await until(() => !running(pid), 'the daemon stops')
  await until(() => !existsSync(join(rig.home, 'data/state.json')), 'the data folder goes')
  assert.deepEqual(readdirSync(join(rig.home, 'data')), ['worktrees'], 'all but the worktrees')
  assert.ok(existsSync(ws.path), 'the worktree stays')
  assert.ok(existsSync(mine), 'yours stays')
  assert.ok(existsSync(join(rig.home, 'repo')), 'repos stay')
})

test('B3: an agent may not uninstall Laki', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = (await until(() => rig.tab(ws.id))).id
  await assert.rejects(rig.rpc('uninstall', { run: true, from: { ws: ws.id, tab } }), /an agent can't uninstall Laki/)
})

// R190: a No project workspace's folder is the only copy of its files
test("R190: No project's files stay through My data unless picked too, a deleted workspace's as well", async t => {
  const rig = await fresh(t)
  const ws = await rig.rpc('wsNew', { noProject: true, preset: 'shell', name: 'plain' })
  writeFileSync(join(ws.path, 'plan.md'), 'mine')
  mkdirSync(join(rig.data, 'scratch/gone'), { recursive: true })
  writeFileSync(join(rig.data, 'scratch/gone/old.txt'), 'x')
  const row = async (o = {}) => (await rig.rpc('uninstall', o)).rows.find((r: any) => r.id === 'scratch')
  const r = await row()
  assert.equal(r.state, 'kept')
  assert.match(r.detail, /^2 folders of No project workspaces, [\d.]+ MB: the only copy of what's in them$/)
  assert.equal((await row({ scratch: true })).state, 'todo')
  assert.match((await rig.cli('uninstall')).out, /--scratch: No project workspaces' files too/)
  const pid = rig.info().pid
  await rig.rpc('uninstall', { run: true, stop: true, data: true })
  await until(() => !running(pid), 'the daemon stops')
  await until(() => !existsSync(join(rig.data, 'state.json')), 'the data folder goes')
  assert.deepEqual(readdirSync(rig.data), ['scratch'])
  assert.equal(readFileSync(join(ws.path, 'plan.md'), 'utf8'), 'mine')
})

test("R190: with scratch picked they go", async t => {
  const rig = await fresh(t)
  const ws = await rig.rpc('wsNew', { noProject: true, preset: 'shell', name: 'plain' })
  writeFileSync(join(ws.path, 'plan.md'), 'mine')
  const pid = rig.info().pid
  assert.equal((await rig.cli('uninstall', '--yes', '--data', '--scratch')).code, 0)
  await until(() => !running(pid), 'the daemon stops')
  await until(() => !existsSync(rig.data) || !readdirSync(rig.data).length, 'all of it goes').catch(e => assert.fail(`${e.message}: ${readdirSync(rig.data)}`))
})

test("S91: the app's own folder is a row of its own: kept without My data or a window, with its path and command; gone with My data from the app, which removes it as it quits", async t => {
  const rig = await fresh(t)
  const app = join(rig.home, process.platform === 'darwin' ? 'Library/Application Support/Laki' : '.config/Laki')
  const row = async (o: object) => (await rig.rpc('uninstall', o)).rows.find((r: any) => r.id === 'app')
  assert.equal(await row({}), undefined, 'none there')
  mkdirSync(app, { recursive: true }), writeFileSync(join(app, 'Cookies'), 'x'.repeat(50_000))
  assert.deepEqual((({ state, why }) => [state, why])(await row({ app })), ['kept', 'goes with My data'])
  assert.deepEqual((({ state, detail }) => [state, /Laki, 0\.\d MB/.test(detail)])(await row({ app, data: true })), ['todo', true])
  const cli = await row({ data: true })
  assert.deepEqual([cli.state, cli.cmd], ['kept', `rm -r '${app}'`])
  assert.match((await rig.cli('uninstall', '--data')).out, /Browser sign-ins and app files .*the app removes it[^]*by hand: rm -r/)
  // this data folder is one of LAKI_HOME's: the Laki with none has its own, and the same app folder: never this one's to take, nor its command said
  mkdirSync(join(rig.home, '.laki')), writeFileSync(join(rig.home, '.laki', 'state.json'), '{}')
  for (const o of [{ app, data: true }, { data: true }]) assert.deepEqual((({ state, why, cmd }) => [state, why, cmd])(await row(o)), ['kept', 'the Laki with its data in ~/.laki uses it too', undefined])
  assert.equal((await row({ app: join(rig.home, '.laki'), data: true })).state, 'todo', 'one of its own (--user-data-dir): as ever')
  rmSync(join(rig.home, '.laki'), { recursive: true })
  assert.equal((await rig.rpc('uninstall', { app, data: true, run: true })).rows.find((r: any) => r.id === 'app').state, 'later')
  assert.ok(existsSync(join(app, 'Cookies')), 'the daemon never touches it')
})
