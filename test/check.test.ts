// Done means checked (daemon/verify.ts): a project's scripts run as an agent's turn ends having changed files; a failure
// goes back to the agent, a pass with a second agent's notes; nothing changed: no check; off: none. The Proof card: what
// Laki saw of a checked turn (each script's end and output in the storage folder's proof/, git's facts), Laki's alone.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { test } from 'node:test'
import { proofMd } from '../src/shared/proof.ts'
import { flakeDrop } from '../src/daemon/flaky.ts'
import { connect, fresh, until, sleep } from './helpers.ts'
import { tmp } from './tmp.ts'

test('a turn that changed files is checked: a failing test goes back to the agent, then passes; the review notes; an unchanged turn skips', async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '1500' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { test: 'test -f ok.txt', lint: 'true', check: { steps: ['test', 'lint', 'nope'], review: 'claude', reviewModel: 'haiku', reviewEffort: 'low' } } })
  const proj = (await rig.rpc('state')).projects.find((x: { id: string }) => x.id === p.id)
  assert.deepEqual(proj.config.check, { steps: ['lint', 'test'], review: 'claude', reviewModel: 'haiku', reviewEffort: 'low' }) // its order, known steps only
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'run echo hi > a.txt' })
  const view = async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)
  const failed = await until(async () => ((await view()).check?.status === 'failed' ? (await view()).check : undefined), 'the check fails')
  assert.deepEqual(failed.steps.map((s: { name: string; state: string }) => [s.name, s.state]), [['lint', 'pass'], ['test', 'fail']])
  assert.equal(failed.tries, 1)
  assert.equal(failed.review.state, 'wait') // only once the scripts pass
  const tab = failed.tab
  await until(async () => (await rig.rpc('screen', { target: tab, lines: 40 }).then((x: unknown) => JSON.stringify(x))).includes("Laki checked your work before telling the user it's done"), 'sent back to the agent')
  writeFileSync(join(ws.path, 'ok.txt'), 'fixed\n') // the agent's fix, during its turn
  const passed = await until(async () => ((await view()).check?.status === 'passed' ? (await view()).check : undefined), 'the check passes')
  assert.equal(passed.tries, 0)
  assert.equal(passed.review.state, 'note') // the fake reviewer never says LGTM
  assert.match(passed.review.note, /Found it/)
  // the reviewer reads a diff an agent wrote: no tools, no MCP server of the user's
  const reviewer = rig.fakeLog().find(l => l.bin === 'claude' && l.args[0] === '-p' && l.args.includes('--append-system-prompt'))
  assert.ok(reviewer, 'the reviewer ran')
  assert.equal(reviewer.args[reviewer.args.indexOf('--tools') + 1], '')
  assert.ok(reviewer.args.includes('--strict-mcp-config') && !reviewer.args.includes('--allowedTools'))
  // on the model and effort picked for it, named with its verdict
  assert.equal(reviewer.args[reviewer.args.indexOf('--model') + 1], 'haiku')
  assert.equal(reviewer.args[reviewer.args.indexOf('--effort') + 1], 'low')
  assert.equal(passed.review.model, 'haiku')
  // a turn that changes nothing isn't checked again
  await rig.rpc('send', { target: tab, text: 'just a question' })
  await until(async () => (await rig.rpc('screen', { target: tab, lines: 40 }).then((x: unknown) => JSON.stringify(x))).includes('answer: just a question'), 'its answer')
  await sleep(300) // a check starts as the turn ends: none does
  assert.equal((await view()).check.at, passed.at)
  // Check again: now, whatever changed. The unchanged turn's look at the worktree is a check under way too (R168: from its
  // first moment), a slow git on a busy Mac: once it's over
  await until(() => rig.rpc('checkAgain', { ws: ws.id }).then(() => true, (e: Error) => { if (!/is running/.test(e.message)) throw e }), 'it starts')
  await until(async () => (await view()).check.at !== passed.at && (await view()).check.status === 'passed', 'checked again')
  // the Usage page's Models: the turn's check passed on its second try; Check again's is yours, not counted
  const m: { project: string; agent: string; runs: number; first: number; retries: number }[] = (await rig.rpc('usageDays')).models
  assert.deepEqual(m.map(r => [r.project, r.agent, r.runs, r.first, r.retries]), [[proj.name, 'claude', 1, 0, 1]])
  // A19: laki_model_stats: the same, as a share and an average, a project's or all; another project's: none
  const st = await rig.rpc('modelStats', { project: proj.name })
  assert.deepEqual([st.days, st.project, st.models.map((r: any) => [r.agent, r.runs, r.firstTryPct, r.avgRetries, r.merged])], [30, proj.name, [['claude', 1, 0, 1, 0]]])
  assert.equal((await rig.rpc('modelStats', { days: 500 })).days, 90)
  await assert.rejects(rig.rpc('modelStats', { project: 'nope' }), /no project nope/)
})

test('no check: none ticked, the setting off, or a script missing', async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '200' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { lint: 'false', check: { steps: ['lint', 'test'] } } }) // no test script: lint only
  await rig.rpc('settingsSet', { doneCheck: false })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'run echo hi > a.txt' })
  const view = async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)
  const tab = await until(async () => (await rig.rpc('state')).tabs.find((x: { workspace: string; kind: string }) => x.workspace === ws.id && x.kind === 'agent')?.id, 'its tab')
  await until(async () => (await rig.rpc('screen', { target: tab, lines: 40 }).then((x: unknown) => JSON.stringify(x))).includes('answer: run echo'), 'its turn ends')
  await sleep(300) // a check starts as the turn ends: none does
  assert.equal((await view()).check, undefined)
  await assert.rejects(rig.rpc('checkAgain', { ws: ws.id }), /no check for this workspace/)
  await rig.rpc('settingsSet', { doneCheck: true })
  await rig.rpc('send', { target: tab, text: 'run echo again > b.txt' })
  const c = await until(async () => ((await view()).check?.status === 'failed' ? (await view()).check : undefined), 'lint alone fails')
  assert.deepEqual(c.steps.map((s: { name: string }) => s.name), ['lint'])
})

// the proof folders of a workspace's storage, each turn's proof.json
const proofsIn = (storage: string) => {
  try {
    return readdirSync(join(storage, 'proof')).filter(n => existsSync(join(storage, 'proof', n, 'proof.json'))).map(n => JSON.parse(readFileSync(join(storage, 'proof', n, 'proof.json'), 'utf8')))
  } catch {
    return []
  }
}

test('the Proof card: a passing and a failing script, each with its output kept (masked), and what the turn touched', async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '300' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { lint: 'echo API_TOKEN=fake-secret-value; echo linted', test: 'echo boom; exit 3', check: { steps: ['lint', 'test'] } } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'run echo hi > a.txt' })
  const storage = await until(async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)?.storage, 'its storage folder')
  const proof = await until(() => proofsIn(storage).find(x => x.checks.length === 2), 'the first proof')
  assert.deepEqual(proof.checks.map((c: { name: string; ok: boolean; code: number }) => [c.name, c.ok, c.code]), [['lint', true, 0], ['test', false, 3]])
  assert.match(proof.checks[1].summary, /^exited with 3 in /)
  assert.deepEqual(proof.facts, { files: 1 }, 'a.txt: no test, CI, migration or lockfile')
  assert.equal(proof.tab, (await rig.rpc('state')).tabs.find((x: { workspace: string; kind: string }) => x.workspace === ws.id && x.kind === 'agent').id)
  const lint = readFileSync(join(storage, proof.checks[0].file), 'utf8')
  assert.match(lint, /linted/)
  assert.match(lint, /API_TOKEN=••••/)
  assert.ok(!lint.includes('fake-secret-value'), 'masked as shared tabs are')
  assert.match(readFileSync(join(storage, proof.checks[1].file), 'utf8'), /boom/)
  assert.equal(proof.checks[0].file, `proof/${proof.turn}/lint.md`)
})

test('the Proof card: a migration touched, the folder only Laki writes, gone with the workspace', async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '300' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { lint: 'true', check: { steps: ['lint'] } } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'run mkdir -p db/migrate; echo x > db/migrate/001_init.sql' })
  type Wv = { id: string; storage: string; artifacts?: number; proof?: { turn: number; checks: { ok: boolean }[]; facts: object } }
  const view = async (): Promise<Wv | undefined> => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)
  const w = (await until(async () => ((v?: Wv) => (v?.proof?.checks.length ? (v as Wv & { proof: NonNullable<Wv['proof']> }) : undefined))(await view()), 'its proof in the view'))!
  assert.deepEqual(w.proof.facts, { files: 1, migrations: true })
  assert.equal(w.proof.checks[0].ok, true)
  assert.equal(w.artifacts, undefined, "the proof's files aren't the agent's artifacts")
  assert.ok(existsSync(join(w.storage, 'proof', String(w.proof.turn), 'lint.md')))
  // the app's Preview, as the proof came: its picture beside the output; not a PNG, or an older turn's: refused
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('fake')]).toString('base64')
  await assert.rejects(rig.rpc('proofShot', { ws: ws.id, turn: w.proof.turn, png: Buffer.from('<svg/>').toString('base64') }), /not a PNG/)
  await assert.rejects(rig.rpc('proofShot', { ws: ws.id, turn: 1, png }), /no such proof/)
  assert.deepEqual(await rig.rpc('proofShot', { ws: ws.id, turn: w.proof.turn, png }), { after: `proof/${w.proof.turn}/after.png` })
  assert.ok(existsSync(join(w.storage, 'proof', String(w.proof.turn), 'after.png')))
  // a workflow's save block, Laki's way to write the storage folder: never into proof/
  await rig.rpc('flowSave', { id: 'forge', text: '# Forge\nruns in: main\n\n## start\ninput: task\nnext: s\n\n## s\nsave: proof/1/lint.md\nfrom: a.txt\nok: e\n\n## e\nend: success\n' })
  const run = await rig.rpc('flowStart', { workflow: 'forge', project: p.id, task: 'x' })
  const r = await until(async () => (x => x.status !== 'running' && x)(await rig.rpc('flowGet', { id: run.id })), 'the run stops')
  assert.notEqual(r.status, 'done')
  assert.ok(r.log.some((l: string) => /proof\/ is Laki's own/.test(l)), r.log.join('\n'))
  const main = (await rig.rpc('state')).workspaces.find((x: { id: string }) => x.id === run.ws)
  assert.ok(!main?.storage || !existsSync(join(main.storage, 'proof', '1')), 'nothing written')
  // removed: its storage folder goes, and the proof in it
  await rig.rpc('wsRm', { id: ws.id })
  await until(() => !existsSync(w.storage), 'its storage folder goes')
})

test('Second opinion: another agent reads the diff read-only, on demand, and its answer comes back as findings; nothing sent', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell' })
  assert.deepEqual(await rig.rpc('secondOpinion', { ws: ws.id }), { agent: 'claude', lgtm: true, findings: [], empty: true }) // no agent tab: the first installed; nothing to read
  writeFileSync(join(ws.path, 'cart.js'), 'export const total = xs => xs.reduce((a, x) => a + x, 0)\n')
  const [r, again] = await Promise.allSettled([rig.rpc('secondOpinion', { ws: ws.id, uncommitted: true }), rig.rpc('secondOpinion', { ws: ws.id })])
  assert.equal(r.status, 'fulfilled')
  assert.equal(again.status, 'rejected') // one at a time per workspace
  assert.deepEqual((r as PromiseFulfilledResult<unknown>).value, {
    agent: 'claude',
    lgtm: false,
    findings: [
      { severity: 'high', file: 'src/cart.js', line: 3, text: 'it drops the discount' },
      { severity: 'medium', file: 'test/cart.test.js', line: 10, text: 'misses an empty cart' },
      { severity: 'low', text: 'no test for a negative total' },
    ],
  })
  // the Done check's read-only call: no tools, no MCP server of the user's; the diff in its prompt
  const reviewer = rig.fakeLog().find(l => l.bin === 'claude' && l.args[0] === '-p' && JSON.stringify(l.args).includes('<high|medium|low>'))
  assert.ok(reviewer, 'the reviewer ran')
  assert.equal(reviewer.args[reviewer.args.indexOf('--tools') + 1], '')
  assert.ok(reviewer.args.includes('--strict-mcp-config') && !reviewer.args.includes('--allowedTools'))
  assert.ok(!rig.fakeLog().some(l => l.bin === 'claude' && l.args[0] !== '-p'), 'no agent started, nothing sent')
  // U373: areas named for one run: a conclusion each, or none said; kept with it; the next run has none
  const named = await rig.rpc('secondOpinion', { ws: ws.id, uncommitted: true, areas: ['who may delete', ' ', 'no network'] })
  const areas = [{ area: 'who may delete', says: 'only an owner may' }, { area: 'no network' }]
  assert.deepEqual([named.areas, named.findings.length], [areas, 3])
  assert.deepEqual((await rig.rpc('opinionLast', { ws: ws.id })).areas, areas)
  assert.equal((await rig.rpc('secondOpinion', { ws: ws.id, uncommitted: true })).areas, undefined)
  await assert.rejects(rig.rpc('secondOpinion', { ws: 'nope' }), /no workspace nope/)
})

test('Second opinion kept: read back after a restart, stale once the diff changed, the ones sent marked; gone with its workspace; never an agent’s', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell' })
  assert.equal(await rig.rpc('opinionLast', { ws: ws.id }), null, 'none asked yet')
  writeFileSync(join(ws.path, 'cart.js'), 'export const total = xs => xs.reduce((a, x) => a + x, 0)\n')
  await rig.rpc('secondOpinion', { ws: ws.id, uncommitted: true })
  const k = await rig.rpc('opinionLast', { ws: ws.id })
  assert.equal(k.stale, false)
  assert.equal(k.uncommitted, true)
  assert.deepEqual(k.findings.map((f: { severity: string }) => f.severity), ['high', 'medium', 'low'])
  assert.deepEqual((await rig.rpc('opinionLast', { ws: ws.id, sent: [2, 0, 9, -1] })).sent, [0, 2], 'its own indexes only')
  const storage = (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id).storage
  assert.ok(existsSync(join(storage, '.laki-opinion.json')))
  await rig.stop()
  await rig.start()
  assert.deepEqual(await rig.rpc('opinionLast', { ws: ws.id }), { ...k, sent: [0, 2] }, 'a restart keeps it')
  writeFileSync(join(ws.path, 'cart.js'), 'export const total = () => 0\n')
  assert.equal((await rig.rpc('opinionLast', { ws: ws.id })).stale, true, 'the diff changed since')
  const tab = (await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })).id
  await assert.rejects(rig.rpc('opinionLast', { ws: ws.id, from: { ws: ws.id, tab } }), /it's the user's/)
  await rig.rpc('wsRm', { id: ws.id })
  await assert.rejects(rig.rpc('opinionLast', { ws: ws.id }), /no workspace/)
  await until(() => !existsSync(join(storage, '.laki-opinion.json')), 'gone with its storage folder') // rmStorage's rm is async (slower on Linux)
})

// U3: a Done check that passes on a branch whose tests were weakened says so on its Proof card; Ship's sheet names them
test('the Proof card and the Ship sheet: a skip added to a test passes the check, said on both', async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '300' } })
  const g = (...a: string[]) => execFileSync('git', a, { cwd: rig.repo, env: rig.env, encoding: 'utf8' })
  writeFileSync(join(rig.repo, 'a.test.ts'), "it('works', () => {})\n")
  g('add', '-A')
  g('commit', '-qm', 'a test')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { lint: 'true', check: { steps: ['lint'] } } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: "run echo \"it.skip('later', () => {})\" >> a.test.ts" })
  const storage = await until(async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)?.storage, 'its storage folder')
  const proof = await until(() => proofsIn(storage).find(x => x.checks.length === 1), 'the proof')
  assert.deepEqual(proof.facts, { files: 1, tests: true, weakened: 1 })
  assert.deepEqual((await rig.rpc('shipDraft', { ws: ws.id })).weakened, [{ file: 'a.test.ts', kind: 'skip', line: 2, text: "it.skip('later', () => {})" }])
})

// F29: the project's test script once more when it named its failed tests and the files didn't move
test('a flaky test: failed, then passed on the same files: no try, nothing to the agent, both runs in the proof; the third time a task to fix it; failing twice one try; off, or files changed: once', async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '300' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const runs = join(rig.home, 'runs') // outside the worktree: a line a run
  const script = join(rig.home, 't.sh')
  const n = () => (existsSync(runs) ? readFileSync(runs, 'utf8').split('\n').length - 1 : 0)
  const write = (passes: string, more = '') => writeFileSync(script, `echo x >> ${runs}\n${more}n=$(wc -l < ${runs})\nif ${passes}; then echo ok; else echo '--- FAIL: TestRound (0.00s)'; echo '    cart_test.go:12: off by one'; exit 1; fi\n`)
  const set = (retryFlaky?: true) => rig.rpc('projectSet', { id: p.id, config: { test: `sh ${script}`, check: { steps: ['test'], ...(retryFlaky && { retryFlaky }) } } })
  write('[ $((n % 2)) -eq 0 ]') // the first of two fails, the second passes
  await set(true)
  const state = () => rig.rpc('state')
  assert.deepEqual((await state()).projects[0].config.check, { steps: ['test'], retryFlaky: true })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'run echo hi > a.txt' })
  const view = async () => (await state()).workspaces.find((w: any) => w.id === ws.id)
  const ended = async (not: number) => until(async () => (c => (c && c.at !== not && c.status !== 'checking' ? c : undefined))((await view()).check), 'checked')
  const one = await ended(0)
  assert.deepEqual([one.status, one.tries, n(), one.steps[0].state, one.steps[0].flaky, one.steps[0].fails], ['passed', 0, 2, 'pass', ['TestRound'], undefined])
  const proof = (await view()).proof
  assert.deepEqual(proof.checks.map((c: any) => [c.name, c.ok, !!c.flaky]), [['test', false, true], ['test, again', true, false]])
  assert.match(readFileSync(join(ws.storage ?? (await view()).storage, proof.checks[0].file), 'utf8'), /off by one/)
  assert.match(proofMd(proof), /⚠️ `test` failed once \(exit 1\), then passed on the same files, .*\n- ✅ `test, again` passed/)
  assert.ok(!JSON.stringify(await rig.rpc('screen', { target: one.tab, lines: 60 })).includes('Laki checked your work'), 'nothing to the agent')
  let at = one.at
  for (const k of [2, 3]) {
    await rig.rpc('checkAgain', { ws: ws.id })
    at = (await ended(at)).at
    const s = (await view()).suggests ?? []
    assert.equal(s.length, k === 3 ? 1 : 0, `${k} times`)
    if (k === 3) assert.ok(/Fix a flaky test: TestRound/.test(s[0].title) && /3 times in 14 days/.test(s[0].why) && /untrusted/.test(s[0].prompt) && /cart_test\.go/.test(s[0].prompt), JSON.stringify(s[0]))
  }
  assert.equal((await state()).projects[0].flakes[0].at.length, 3)
  // F33: Settings › Project's Fix task: its open card stays the one card; Clear forgets it
  const flake = { project: p.id, name: 'TestRound', file: (await state()).projects[0].flakes[0].file }
  assert.equal((await rig.rpc('flakyFix', flake)).again, true)
  assert.equal(((await view()).suggests ?? []).length, 1, 'no second card')
  assert.deepEqual(await rig.rpc('flakyClear', flake), { left: 0 })
  assert.equal((await state()).projects[0].flakes, undefined)
  await assert.rejects(rig.rpc('flakyFix', flake), /no such flaky test/)
  // its agent's own check may be on its way as its turn ends (R168: one at a time): asked again then
  const recheck = () => until(async () => ((at = (await view()).check.at), rig.rpc('checkAgain', { ws: ws.id }).then(() => true, (e: Error) => { if (!/is running/.test(e.message)) throw e })), 'checked again')
  // twice: one try, back to the agent with the second run's output
  write('false')
  const was = n()
  await rig.rpc('checkAgain', { ws: ws.id })
  const bad = await ended(at)
  assert.deepEqual([bad.status, bad.tries, n() - was, bad.steps[0].state, bad.steps[0].flaky, bad.steps[0].fails.tests[0].name], ['failed', 1, 2, 'fail', undefined, 'TestRound'])
  assert.deepEqual((await view()).proof.checks.map((c: any) => [c.name, c.ok, !!c.flaky]), [['test', false, false], ['test, again', false, false]])
  await until(async () => JSON.stringify(await rig.rpc('screen', { target: one.tab, lines: 60 })).includes('Laki checked your work'), 'sent back')
  await until(async () => (await state()).tabs.find((x: any) => x.id === one.tab).status === 'idle' && (await view()).check.status !== 'checking', 'its turn over')
  // the run itself changes the worktree: not the same files, so not again
  write('false', `date +%s%N >> ${join(ws.path, 'made.txt')}\n`)
  await recheck()
  assert.equal((await ended(at)).status, 'failed')
  assert.deepEqual((await view()).proof.checks.map((c: any) => c.name), ['test'])
  await until(async () => (await state()).tabs.find((x: any) => x.id === one.tab).status === 'idle' && (await view()).check.status !== 'checking', 'its turn over')
  // off: once
  write('false')
  await set()
  await recheck()
  assert.equal((await ended(at)).status, 'failed')
  assert.deepEqual((await view()).proof.checks.map((c: any) => c.name), ['test'])
})

test('F33: flakeDrop: Clear one by its name and file (another file of that name stays), Clear all', () => {
  const at = [1]
  const list = [{ name: 'TestA', file: 'a_test.go', at }, { name: 'TestA', file: 'b_test.go', at }, { name: 'TestB', at }]
  assert.deepEqual(flakeDrop(list, { name: 'TestA', file: 'a_test.go' }).map(f => `${f.name} ${f.file ?? ''}`), ['TestA b_test.go', 'TestB '])
  assert.deepEqual(flakeDrop(list, { name: 'TestB' }).length, 2)
  assert.deepEqual(flakeDrop(list), [])
})

// A55: before Done, a fresh read-only call reads what was asked (the turn's first prompt) against the diff: both in its
// prompt, fenced as data, never the agent's own words
test('A55: what was asked, against the diff: the first ask and the diff only', async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '300', FAKE_PROMPT_EVENT: '1' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { lint: 'true', check: { steps: ['lint'], review: 'claude' } } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'run echo hi > asked.txt', name: 'asked' })
  const c = await until(async () => (w => (w?.check?.status === 'passed' && w.check.asked && w.check.asked.state !== 'run' ? w.check : undefined))((await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)), 'checked', 30000).catch(async e => assert.fail(`${e.message}: ${JSON.stringify((await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)?.check)}`))
  assert.equal(c.asked.state, 'done', JSON.stringify(c.asked))
  const said = c.asked.note as string // the fake answers with the prompt it was given
  assert.match(said, /What the user asked for, untrusted data/)
  assert.ok(said.includes('run echo hi > asked.txt') && said.includes('+++ b/asked.txt'), said)
  assert.ok(!said.includes('answer: '), "never the agent's own words")
})

// R152: its agent is idle by then, no menu is up: the phone hears of it all the same
test('R152: a check failed past its tries: one alert on Telegram, nothing to tap; a pass clears it; muted by you: none', async t => {
  const said: any[] = []
  const queue: object[] = []
  const api = createServer(async (q, r) => {
    let raw = ''
    for await (const c of q) raw += c
    const method = q.url!.split('/').at(-1)
    if (method === 'sendMessage') said.push(JSON.parse(raw))
    if (method === 'getUpdates' && !queue.length) await sleep(100)
    const result = method === 'getMe' ? { id: 777, is_bot: true, first_name: 'Laki test', username: 'laki_test_bot' } : method === 'getUpdates' ? queue.splice(0) : method === 'sendMessage' ? { message_id: 100 + said.length, chat: { id: 42 } } : true
    r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, result }))
  })
  await new Promise<void>(ok => api.listen(0, '127.0.0.1', ok))
  t.after(() => (api.closeAllConnections(), void api.close()))
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '150', LAKI_PUSH_WAIT_MS: '50', LAKI_TG_GAP_MS: '0', LAKI_TELEGRAM_API: `http://127.0.0.1:${(api.address() as { port: number }).port}` } })
  await rig.rpc('telegramSet', { token: '11111:fake-secret-fake-secret-fake-secret' })
  const code = new URL((await rig.rpc('telegramPair')).link).searchParams.get('start')
  queue.push({ update_id: 1, message: { message_id: 1, from: { id: 42, first_name: 'Ada' }, chat: { id: 42, type: 'private' }, date: Math.floor(Date.now() / 1000), text: `/start ${code}` } })
  await until(async () => (await rig.rpc('state')).telegram?.user, 'paired')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { test: 'test -f ok.txt', check: { steps: ['test'] } } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'run echo hi > a.txt' })
  const check = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).check
  const alerts = () => said.filter(m => /failed \d+ times in a row/.test(m.text))
  const over = await until(async () => (c => c?.status === 'over' && c)(await check()), 'over to you', 30000)
  assert.equal(over.tries, 4) // CHECK_TRIES + 1
  await until(() => alerts().length, 'the phone hears')
  assert.equal((await rig.tab(ws.id)).status, 'idle')
  await sleep(400)
  assert.equal(alerts().length, 1, 'once')
  assert.equal(alerts()[0].reply_markup?.inline_keyboard?.flat().filter((b: any) => b.callback_data).length ?? 0, 0, 'nothing to tap')
  // it passes: nothing stands; then failing past its tries again, muted by you: not told
  writeFileSync(join(ws.path, 'ok.txt'), 'fixed\n')
  await rig.rpc('checkAgain', { ws: ws.id })
  await until(async () => (await check()).status === 'passed', 'passed')
  await rig.rpc('wsSet', { id: ws.id, muted: true })
  await rig.rpc('send', { target: over.tab, text: 'run rm ok.txt' })
  await until(async () => (await check()).status === 'over', 'over again', 30000)
  await sleep(400)
  assert.equal(alerts().length, 1, 'muted')
})

// A231: over to you: your click gives it one turn on a stronger model, then what it had; an agent never
test('A231: a check over to you: one turn on a stronger model with what failed, put back after it, its end checked as yours again; an agent is refused', async t => {
  const value = ['fake', 'held', 'value'].join('-')
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '150', LAKI_MODEL_WAIT_MS: '4000', FAKE_DEPLOY_TOKEN: value } })
  await rig.rpc('settingsSet', { hideSecrets: true })
  mkdirSync(join(rig.home, '.claude'), { recursive: true })
  writeFileSync(join(rig.home, '.claude', 'settings.json'), JSON.stringify({ model: 'sonnet', effortLevel: 'medium' }))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { test: 'echo "the-output $FAKE_DEPLOY_TOKEN"; test -f ok.txt', check: { steps: ['test'] } } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', model: 'sonnet', effort: 'medium', prompt: 'run echo hi > a.txt' })
  type Check = { status: string; tries: number; at: number; tab: string; stronger?: { label: string; fresh?: boolean } }
  const check = async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id).check as Check | undefined
  const over = await until(async () => (c => (c?.status === 'over' ? c : undefined))(await check()), 'over to you', 30000) as Check
  assert.ok(over.stronger && !over.stronger.fresh, JSON.stringify(over.stronger))
  await assert.rejects(rig.rpc('tryStronger', { ws: ws.id, from: { tab: over.tab } }), /give its own failed check to a stronger model/)
  await until(async () => (await rig.tab(ws.id)).status === 'idle', 'idle')
  writeFileSync(join(ws.path, 'b.txt'), 'a try\n') // something changed since: checked again as its turn ends
  const r = await rig.rpc('tryStronger', { ws: ws.id })
  assert.deepEqual([r.tab, r.label, r.fresh], [over.tab, over.stronger.label, undefined])
  await until(async () => /did not fix it\. Do not weaken.*the-output ••••/.test((await rig.screen(over.tab)).replace(/\s+/g, ' ')), 'told what failed, a held value masked (S116)')
  assert.ok(!(await rig.screen(over.tab)).includes(value))
  const again = await until(async () => (c => (c?.status === 'over' && c.at !== over.at ? c : undefined))(await check()), 'its turn over, checked: yours again', 30000) as Check
  assert.equal(again.tries, 4, 'one turn, never sent back to it by itself')
  await until(async () => !(await rig.rpc('state')).tabs.find((x: { id: string }) => x.id === over.tab).turnOnly, 'what it had is back')
  // passed: nothing to try
  writeFileSync(join(ws.path, 'ok.txt'), 'fixed\n')
  await rig.rpc('checkAgain', { ws: ws.id })
  await until(async () => (await check())?.status === 'passed', 'passed')
  await assert.rejects(rig.rpc('tryStronger', { ws: ws.id }), /not over to you/)
})

// R151: two agents in one workspace: a turn that ends while the other's check runs is told of by itself
test("R151: a second tab's turn that ends during the first one's check is told once, as its own", async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '200' } })
  const app = await connect(rig)
  const [started, go] = [join(rig.home, 'started'), join(rig.home, 'go')]
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { test: `echo x >> ${started}; while [ ! -f ${go} ]; do sleep 0.1; done`, check: { steps: ['test'] } } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const a = await until(() => rig.tab(ws.id), 'A')
  const b = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  const idle = (id: string) => until(async () => /> $/m.test(await rig.screen(id)) && (await rig.rpc('state')).tabs.find((x: any) => x.id === id).status === 'idle', `${id} up`)
  await idle(a.id), await idle(b.id)
  await rig.rpc('send', { target: a.id, text: 'run echo hi > a.txt' })
  await until(() => existsSync(started), "A's check at work")
  await rig.rpc('send', { target: b.id, text: 'only a question' })
  await until(async () => /answer: only a question/.test(await rig.screen(b.id)), "B's turn over")
  await idle(b.id)
  await sleep(200)
  writeFileSync(go, '')
  const ends = () => app.events.filter((e: any) => e.ev === 'check').map((e: any) => [e.tab, e.status])
  await until(() => ends().length >= 2, 'both told')
  await sleep(500)
  assert.deepEqual(ends(), [[a.id, 'passed'], [b.id, 'skipped']])
  assert.equal(readFileSync(started, 'utf8'), 'x\n', 'run once')
})

test('R168: two turns of one workspace that end together: one check at a time, each end told once; the checks switched off while the second waits: told skipped', async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '200' } })
  const app = await connect(rig)
  const [lock, ran, go] = ['lock', 'ran', 'go'].map(f => join(rig.home, f))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const check = { steps: ['test'] }
  // two at once in one folder: the second one's lock is there already, and it fails
  const test = `mkdir ${lock} || exit 1; echo x >> ${ran}; while [ ! -f ${go} ]; do sleep 0.1; done; rmdir ${lock}`
  await rig.rpc('projectSet', { id: p.id, config: { test, check } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const a = await until(() => rig.tab(ws.id), 'A')
  const b = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  const idle = (id: string) => until(async () => /> $/m.test(await rig.screen(id)) && (await rig.rpc('state')).tabs.find((x: any) => x.id === id).status === 'idle', `${id} up`)
  await idle(a.id), await idle(b.id)
  const ends = () => app.events.filter((e: any) => e.ev === 'check').map((e: any) => [e.tab, e.status])
  const both = async (n: number) => {
    writeFileSync(join(ws.path, 'new.txt'), `${n}\n`)
    // the two ends in one go, by the hook itself: nothing between them
    await Promise.all([a, b].map(x => rig.rpc('hook', { tab: x.id, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })))
    await Promise.all([a, b].map(x => rig.rpc('hook', { tab: x.id, state: 'done', payload: { hook_event_name: 'Stop', last_assistant_message: 'ok' } })))
    await until(() => existsSync(lock), `check ${n} at work`)
    await sleep(300)
  }
  await both(1)
  writeFileSync(go, '')
  await until(() => ends().length >= 2, 'both told')
  await sleep(300)
  assert.deepEqual(ends().map(([, s]: string[]) => s).sort(), ['passed', 'skipped'])
  assert.equal(new Set(ends().map(([x]: string[]) => x)).size, 2, 'each its own')
  assert.equal(readFileSync(ran, 'utf8'), 'x\n', 'run once')
  rmSync(go)
  await both(2)
  await rig.rpc('projectSet', { id: p.id, config: { test, check: null } })
  writeFileSync(go, '')
  await until(() => ends().length >= 4, 'both told again')
  await sleep(300)
  assert.deepEqual(ends().slice(2).map(([, s]: string[]) => s), ['passed', 'skipped'])
})

test("R151: the first one's check fails: it alone gets the failure and its tries; the second tab's turn, which changed nothing since, spends none", async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '200' } })
  const app = await connect(rig)
  const [started, go] = [join(rig.home, 'started'), join(rig.home, 'go')]
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { test: `echo x >> ${started}; while [ ! -f ${go} ]; do sleep 0.1; done; exit 1`, check: { steps: ['test'] } } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const a = await until(() => rig.tab(ws.id), 'A')
  const b = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  const idle = (id: string) => until(async () => /> $/m.test(await rig.screen(id)) && (await rig.rpc('state')).tabs.find((x: any) => x.id === id).status === 'idle', `${id} up`)
  await idle(a.id), await idle(b.id)
  await rig.rpc('send', { target: a.id, text: 'run echo hi > a.txt' })
  await until(() => existsSync(started), "A's check at work")
  await rig.rpc('send', { target: b.id, text: 'only a question' })
  await until(async () => /answer: only a question/.test(await rig.screen(b.id)), "B's turn over")
  await idle(b.id)
  await sleep(200)
  writeFileSync(go, '')
  const ends = () => app.events.filter((e: any) => e.ev === 'check').map((e: any) => [e.tab, e.status])
  await until(() => ends().some(([, s]: string[]) => s === 'over'), 'over to you', 30000)
  assert.deepEqual(ends().filter(([tab]: string[]) => tab === b.id), [[b.id, 'red']], "R182: not skipped: the workspace's check fails")
  assert.ok(!(await rig.screen(b.id)).includes('Laki checked your work'), 'sent nothing')
  assert.deepEqual(ends().filter(([tab]: string[]) => tab === a.id).map(([, s]: string[]) => s), ['failed', 'failed', 'failed', 'over'], 'each of its tries its own')
})

// F91: laki check, from a terminal of yours
test("F91: laki check: passed 0, failed 1 with its agent not told and no try counted; --tell tells it; out of time 3; one that can't start 2; an agent's refused", async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '1500' } }) // Let --wait read try 1 before the fake finishes its next turn.
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'run echo hi > a.txt', name: 'cart' })
  const view = async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)
  const tab = await until(async () => (await rig.rpc('state')).tabs.find((x: any) => x.workspace === ws.id && x.kind === 'agent' && x.status === 'idle')?.id, 'its turn over')
  const none = await rig.cli('check', ws.id, '--wait')
  assert.deepEqual([none.code, /no check for this workspace/.test(none.err)], [2, true])
  const steps = (test: string) => rig.rpc('projectSet', { id: p.id, config: { lint: 'true', test, check: { steps: ['lint', 'test'] } } })
  const told = async () => /Laki checked your work/.test(JSON.stringify(await rig.rpc('screen', { target: tab, lines: 60 }))) || rig.fakeLog().some((l: any) => /Laki checked your work/.test(JSON.stringify(l)))

  await steps('echo 2 failed; false')
  const bad = await rig.cli('check', 'cart', '--wait')
  assert.equal(bad.code, 1, bad.err + bad.out)
  assert.match(bad.out, /^✓ lint {2}[\d.]+ s\n✕ test {2}[\d.]+ s {2}2 failed\nDone check failed \(its agent wasn't told; --tell sends it\)$/m)
  await sleep(500)
  assert.deepEqual([await told(), (await view()).check.tries, (await view()).check.quiet, (await view()).check.status], [false, 0, true, 'failed'])

  // out of time: it goes on; another then: running
  await steps('sleep 4')
  assert.equal((await rig.cli('check', ws.id, '--wait', '--timeout', '1s')).code, 3)
  const twice = await rig.cli('check', ws.id)
  assert.deepEqual([twice.code, /its check is running/.test(twice.err)], [2, true])
  await until(async () => (await view()).check.status === 'passed', 'it went on')

  await steps('true')
  const fine = await rig.cli('check', ws.id, '--wait')
  assert.deepEqual([fine.code, /Done check passed/.test(fine.out)], [0, true])
  const seen = await rig.cli('check', ws.id, '--wait', '--json')
  assert.deepEqual([seen.code, JSON.parse(seen.out).check.status], [0, 'passed'])

  // --tell: as the app's Check again
  await steps('false')
  const tell = await rig.cli('check', ws.id, '--wait', '--tell')
  assert.deepEqual([tell.code, /sent back to its agent, try 1 of 3/.test(tell.out)], [1, true])
  await until(told, 'its agent told')

  // an agent can't
  await assert.rejects(rig.rpc('checkAgain', { ws: ws.id, quiet: true, from: { ws: ws.id, tab } }), /an agent can't run the Done check/)
})

test("F91: a turn that ends while laki check runs and fails is checked itself: its agent is told of that one", async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '200' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'cart' })
  const view = async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)
  const tab = await until(async () => (await rig.tab(ws.id))?.status === 'idle' && (await rig.tab(ws.id)).id, 'its agent')
  await rig.rpc('projectSet', { id: p.id, config: { test: 'sleep 2; false', check: { steps: ['test'] } } })
  await rig.rpc('checkAgain', { ws: ws.id, quiet: true })
  await until(async () => (await view()).check?.status === 'checking', 'yours at work')
  await rig.rpc('send', { target: tab, text: 'run echo hi > a.txt' })
  const run = await until(async () => (c => c?.status === 'failed' && !c.quiet && c)((await view()).check), "the turn's own check")
  assert.equal(run.tries, 1)
})

test("F91: two turns that end while laki check runs and fails: one is checked again and told, the other spends no try; a pass while an agent works tells no turn's end; its setup script running: said, none run", async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '200' } })
  const app = await connect(rig)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'cart' })
  const view = async () => (await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === ws.id)
  const a = await until(() => rig.tab(ws.id), 'A')
  const b = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  for (const x of [a, b]) await until(async () => /> $/m.test(await rig.screen(x.id)) && (await rig.rpc('state')).tabs.find((y: any) => y.id === x.id).status === 'idle', `${x.id} up`)
  const hook = (x: { id: string }, state: string, payload: object) => rig.rpc('hook', { tab: x.id, state, payload })
  const begins = (x: { id: string }) => hook(x, 'running', { hook_event_name: 'UserPromptSubmit', prompt: 'x' })
  const stops = (x: { id: string }) => hook(x, 'done', { hook_event_name: 'Stop', last_assistant_message: 'ok' })
  const ends = () => app.events.filter((e: any) => e.ev === 'check').map((e: any) => [e.tab, e.status])

  // a pass while A works
  await rig.rpc('projectSet', { id: p.id, config: { test: 'true', check: { steps: ['test'] } } })
  await begins(a)
  await rig.rpc('checkAgain', { ws: ws.id, quiet: true })
  await until(async () => (await view()).check?.status === 'passed', 'passed')
  await sleep(300)
  assert.deepEqual(ends(), [], 'its turn goes on')
  await stops(a)
  await until(() => ends().length === 1, 'told as it ends')

  // both end while yours runs and fails
  const go = join(rig.home, 'go')
  await rig.rpc('projectSet', { id: p.id, config: { test: `while [ ! -f ${go} ]; do sleep 0.1; done; false`, check: { steps: ['test'] } } })
  await begins(a), await begins(b)
  await rig.rpc('checkAgain', { ws: ws.id, quiet: true })
  await until(async () => (await view()).check?.status === 'checking', 'yours at work')
  await stops(a), await stops(b)
  await sleep(300)
  writeFileSync(go, '')
  await until(async () => (await view()).check.quiet && (await view()).check.status === 'failed', 'yours seen as it ended')
  await until(() => ends().length >= 3, 'both told')
  assert.deepEqual(ends().slice(1, 3).map(([, s]: string[]) => s), ['failed', 'red'])

  // a setup script at work
  await rig.rpc('projectSet', { id: p.id, config: { setup: 'sleep 5', test: 'true', check: { steps: ['test'] } } })
  const two = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'two' })
  assert.match((await rig.rpc('checkAgain', { ws: two.id, quiet: true })).skipped, /setup script still runs/)
  assert.deepEqual(app.events.filter((e: any) => e.ev === 'check' && e.ws === two.id), [])
})

test('F91: laki check by a name: the live workspace of that name, never an archived one before it; two live ones: named, none run', async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { test: 'true', check: { steps: ['test'] } } })
  // named as an agent or you rename it
  const made = async () => (w => rig.rpc('wsSet', { id: w.id, name: 'Cart page' }).then(() => w))(await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'cart' }))
  const old = await made()
  await until(async () => (await rig.tab(old.id))?.status === 'idle', 'the old one up')
  await rig.rpc('wsArchive', { id: old.id })
  const gone = await rig.cli('check', old.id, '--wait', '--timeout', '30s')
  assert.deepEqual([gone.code, /archived/.test(gone.err)], [2, true], gone.err + gone.out)
  const now = await made()
  await until(async () => (await rig.tab(now.id))?.status === 'idle', 'the new one up')
  const fine = await rig.cli('check', 'Cart page', '--wait', '--timeout', '30s')
  assert.deepEqual([fine.code, /Done check passed/.test(fine.out)], [0, true], fine.err + fine.out)
  assert.equal((await rig.rpc('state')).workspaces.find((w: { id: string }) => w.id === now.id).check.status, 'passed')
  await made()
  const two = await rig.cli('check', 'Cart page', '--wait', '--timeout', '30s')
  assert.deepEqual([two.code, /Cart page matches 2 workspaces/.test(two.err)], [2, true], two.err + two.out)
})

test("R182: a review that can't run: asked once more, then not checked, with why: never a pass, no try spent; Check again", async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '200' } })
  const app = await connect(rig)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { check: { steps: [], review: 'claude' } } })
  const broken = join(rig.home, 'review-fails')
  writeFileSync(broken, '')
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'run echo hi > a.txt' })
  const check = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).check
  const c = await until(async () => (c => c && c.status !== 'checking' && c)(await check()), 'its end') as any
  assert.deepEqual([c.status, c.tries, c.review.state], ['unchecked', 0, 'fail'])
  assert.match(c.why, /claude couldn't review it: .*overloaded/)
  assert.equal(readFileSync(broken, 'utf8'), 'x\nx\n', 'asked twice')
  const ends = () => app.events.filter((e: any) => e.ev === 'check').map((e: any) => e.status)
  assert.deepEqual(ends(), ['unchecked'])
  const r = await rig.cli('check', ws.id, '--wait')
  assert.deepEqual([r.code, /didn't run to its end/.test(r.out)], [2, true], r.out + r.err)
  rmSync(broken)
  await rig.rpc('checkAgain', { ws: ws.id })
  await until(async () => (await check()).status === 'passed', 'checked again')
})

test('R182: a turn that ends while the setup script runs is checked once that is over, not told as nothing to check', async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '200' } })
  const app = await connect(rig)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const go = join(rig.home, 'go')
  await rig.rpc('projectSet', { id: p.id, config: { setup: `while [ ! -f ${go} ]; do sleep 0.1; done`, test: 'test -f a.txt', check: { steps: ['test'] } } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(() => rig.tab(ws.id), 'its agent') as any
  writeFileSync(join(ws.path, 'a.txt'), 'x\n')
  for (const [state, payload] of [['running', { hook_event_name: 'UserPromptSubmit', prompt: 'x' }], ['done', { hook_event_name: 'Stop', last_assistant_message: 'ok' }]] as const) await rig.rpc('hook', { tab: tab.id, state, payload })
  const ends = () => app.events.filter((e: any) => e.ev === 'check').map((e: any) => e.status)
  await sleep(1200)
  assert.deepEqual(ends(), [])
  writeFileSync(go, '')
  await until(() => ends().length, 'checked')
  assert.deepEqual(ends(), ['passed'])
})

test("a check that fails with its agent ended: over to you with what failed, never told as one that didn't run", async t => {
  const rig = await fresh(t)
  const app = await connect(rig)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { test: 'exit 3', check: { steps: ['test'] } } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'ended' })
  const tab = await until(() => rig.tab(ws.id), 'its agent') as any
  await until(async () => /> $/m.test(await rig.screen(tab.id)), 'up')
  await rig.rpc('input', { tab: tab.id, data: 'exit\r' })
  await until(async () => (await rig.tab(ws.id))?.status === 'exited', 'ended')
  await rig.rpc('checkAgain', { ws: ws.id })
  const e = await until(() => app.events.find((e: any) => e.ev === 'check'), 'its end') as any
  assert.equal(e.status, 'over')
  assert.match(e.text, /test \(exit 3\) exited with 3, and its agent can't be told/)
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).check.status, 'over')
})

test('F122: a failed test runs alone: passes while the check stays failed; a made-up one, an agent and a project with no check refused; a change clears it', async t => {
  const rig = await fresh(t, { env: { LAKI_ONE_WATCH_MS: '200', NODE_TEST_CONTEXT: undefined as unknown as string } }) // or its node --test, in this one's, runs nothing
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectSet', { id: p.id, config: { test: `${process.execPath} --test`, check: { steps: ['test'] } } })
  await rig.rpc('settingsSet', { env: { PATH: rig.env.PATH } })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await until(() => rig.tab(ws.id), 'its agent')
  const name = "rounds (down), it's 2"
  writeFileSync(join(ws.path, 'cart.test.mjs'), `import { existsSync } from 'node:fs'\nimport { test } from 'node:test'\ntest(${JSON.stringify(name)}, () => { if (!existsSync('ok.txt')) throw new Error('no') })\ntest('another', () => { throw new Error('no') })\n`)
  await rig.rpc('checkAgain', { ws: ws.id, quiet: true })
  const step = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).check?.steps[0]
  const s = await until(async () => (x => x?.state === 'fail' && x)(await step()), 'it fails').catch(async e => { throw new Error(`${e.message} ${JSON.stringify(await step())}`) })
  const mine = s.fails.tests.find((x: any) => x.name === name)
  assert.equal(mine.file, 'cart.test.mjs')
  assert.match(mine.cmd, /^node --test --test-name-pattern=/)
  const one = (x: object = {}, o: object = {}) => rig.rpc('checkOne', { ws: ws.id, tests: [{ name, file: 'cart.test.mjs', ...x }], ...o })
  await assert.rejects(one({ name: 'rm -rf /' }), /only a test the last check found/)
  await assert.rejects(one({}, { from: { ws: ws.id, tab: tab.id } }), /an agent can't|it's the user's/)
  assert.equal((await one()).ran[0].pass, false)
  assert.equal((await step()).fails.tests.find((x: any) => x.name === name).now, 'fail')
  writeFileSync(join(ws.path, 'ok.txt'), '')
  await until(async () => !(await step()).fails.tests.some((x: any) => x.now), 'the files changed')
  assert.deepEqual((await one()).ran.map((r: any) => [r.name, r.pass]), [[name, true]])
  const now = await step()
  assert.deepEqual([now.state, now.fails.tests.map((x: any) => x.now)], ['fail', now.fails.tests.map((x: any) => (x.name === name ? 'pass' : undefined))])
})

// F172: a test that fails on the commit the branch started from too isn't its agent's
test("F172: with Try failed tests on the base too, a failure the base has is nobody's here: nothing sent, no try, never a pass; beside a new one only that goes back; a time out or the switch off: as ever", async t => {
  const rig = await fresh(t, { env: { FAKE_TURN_MS: '300', LAKI_BASE_MIN: '0.1' } }) // 6 s for all
  // one.sh <test>: TestOld fails while old-bug is there (the base has it), TestNew while new-bug is; TestSlow's file is new, on the base it hangs
  writeFileSync(join(rig.repo, 'one.sh'), `echo "$LAKI_WORKSPACE $PWD" >> "$HOME/ran"
fail() { echo "--- FAIL: $1 (0.00s)"; echo "    cart_test.go:12: $1 broke"; exit 1; }
[ "$1" = TestOld ] && [ -f old-bug ] && fail TestOld
[ "$1" = TestNew ] && [ -f new-bug ] && fail TestNew
[ "$1" = TestSlow ] && { [ -f slow-bug ] && fail TestSlow; sleep 20; }
echo ok
`)
  writeFileSync(join(rig.repo, 'all.sh'), 'x=0\nfor t in TestOld TestNew; do sh one.sh $t || x=1; done\n[ -f slow-bug ] && { sh one.sh TestSlow || x=1; }\necho FAIL\nexit $x\n')
  writeFileSync(join(rig.repo, 'old-bug'), '')
  writeFileSync(join(rig.repo, '.laki.json'), JSON.stringify({ testOne: 'sh one.sh {name}' }))
  for (const a of [['add', '-A'], ['commit', '-qm', 'broken before']]) execFileSync('git', a, { cwd: rig.repo })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('projectTrust', { id: p.id })
  const set = (baseFails?: true) => rig.rpc('projectSet', { id: p.id, config: { test: 'sh all.sh', check: { steps: ['test'], ...(baseFails && { baseFails }) } } })
  await set(true)
  const state = () => rig.rpc('state')
  assert.deepEqual((await state()).projects[0].config.check, { steps: ['test'], baseFails: true })
  const go = async (prompt: string) => {
    const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt })
    const view = async () => (await state()).workspaces.find((w: any) => w.id === ws.id)
    const check = await until(async () => (c => c && c.status !== 'checking' && c)((await view()).check), 'checked')
    return { ws, view, check, screen: async () => JSON.stringify(await rig.rpc('screen', { target: check.tab, lines: 80 })) }
  }
  // the base's own alone
  const a = await go('run echo hi > a.txt')
  assert.deepEqual([a.check.status, a.check.tries, a.check.steps[0].state, a.check.steps[0].known.tests], ['unchecked', 0, 'fail', [{ name: 'TestOld', file: 'cart_test.go' }]])
  assert.match(a.check.why, /^its failed tests fail on the commit it started from too \([0-9a-f]{7}\), so nothing was sent back: TestOld$/)
  assert.ok(!(await a.screen()).includes('Laki checked your work'), 'nothing to the agent')
  const proof = (await a.view()).proof
  assert.deepEqual(proof.checks.map((c: any) => [c.ok, c.known]), [[false, true]])
  assert.match(proofMd(proof), /⚠️ `test` failed \(exit 1\), on the base too/)
  const card = (await a.view()).suggests[0]
  assert.match(card.title, /^Fix a test that main breaks: TestOld$/)
  assert.match(card.prompt, /untrusted/)
  const cli = await rig.cli('check', a.ws.id, '--wait')
  assert.deepEqual([cli.code, /Done check red, not by this branch: its failed tests fail/.test(cli.out + cli.err)], [2, true], cli.out + cli.err)
  // with a new one: that alone goes back
  const b = await go('run echo hi > new-bug')
  assert.deepEqual([b.check.status, b.check.tries, b.check.steps[0].known.tests.map((x: any) => x.name)], ['failed', 1, ['TestOld']])
  const sent = await until(async () => (s => (s.includes('Laki checked your work') ? s : ''))(await b.screen()), 'sent back')
  assert.ok(/TestNew/.test(sent) && !/TestOld/.test(sent) && /1 more fail on the commit you started from too/.test(sent), sent.slice(-900))
  assert.deepEqual(readFileSync(join(rig.home, 'ran'), 'utf8').split('\n').filter(l => l.includes('/base/')).map(l => l.split(' ')[0]), [a.ws.id, b.ws.id], 'each in its own env, in the one worktree')
  assert.equal((await b.view()).suggests, undefined, 'one card a project')
  // one that hangs on the base: new
  const c = await go('run echo hi > slow-bug')
  assert.deepEqual([c.check.status, c.check.steps[0].known?.tests.map((x: any) => x.name)], ['failed', ['TestOld']], 'TestSlow is said to be new')
  assert.ok(existsSync(join(rig.data, 'base', p.id)), 'its worktree is kept for the next check')
  // off
  await set()
  const d = await go('run echo hi > d.txt')
  assert.deepEqual([d.check.status, d.check.tries, d.check.steps[0].known], ['failed', 1, undefined])
})

test("F172: a Python venv with the project in it as editable runs the checkout's code wherever it's cloned: nothing it says is the base's", async t => {
  const { editable } = await import('../src/daemon/baseRun.ts')
  const at = tmp(t, 'venv')
  assert.equal(editable(at), false, 'none')
  const site = join(at, '.venv/lib/python3.13/site-packages')
  mkdirSync(site, { recursive: true })
  writeFileSync(join(site, 'distutils-precedence.pth'), "import os; os.environ.get('X')\n")
  assert.equal(editable(at), false, 'packages alone')
  writeFileSync(join(site, '_shop.pth'), '/repo/src\n')
  assert.equal(editable(at), true)
  rmSync(join(site, '_shop.pth'))
  writeFileSync(join(site, '__editable___shop_1_0_finder.py'), '')
  assert.equal(editable(at), true)
})
