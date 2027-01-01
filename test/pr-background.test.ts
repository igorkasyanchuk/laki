// PR work on a timer, against the fake gh: the scans' GitHub quota, a merged PR's workspace archived, idle ones archived.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, gitAtOnce, until, sleep, shared } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

test("the timer's scans spare GitHub's quota: a quiet PR waits, a low quota waits; Refresh asks at once", async t => {
  const rig = await fresh(t, { env: { LAKI_PR_BG: '1' } })
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  const pr = (o: object) => writeFileSync(join(gh, 'pr.json'), JSON.stringify({ number: 5, state: 'OPEN', url: 'https://example.invalid/pr/5', mergeable: 'MERGEABLE', statusCheckRollup: [{ __typename: 'CheckRun', name: 'test', status: 'COMPLETED', conclusion: 'SUCCESS' }], ...o }))
  const views = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(l => l.startsWith('gh pr view')).length
  pr({ statusCheckRollup: [{ __typename: 'CheckRun', name: 'test', status: 'IN_PROGRESS', conclusion: '' }] })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const prOf = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).pr
  // checks running: asked each scan
  await until(async () => (await prOf())?.number === 5 && views() >= 3, 'scanned while running')
  // done and as it was: quiet, the timer's scans leave it
  pr({})
  await until(async () => (await prOf())?.checks === 'pass', 'its checks pass')
  // its asks stop (each 500 ms while it isn't quiet): 2.5 s without one. Not a count from the moment it passed: the
  // daemon's start-up scan (main.ts, 2 s in) isn't the timer's, asks a quiet PR too, and once more after a scan it met
  let n = -1, since = 0
  await until(() => (views() !== n && ((n = views()), (since = Date.now())), Date.now() - since >= 2500), 'the quiet PR left alone', 10000)
  // Refresh (yours) asks at once
  const m = views()
  await rig.rpc('prRefresh')
  assert.equal(views(), m + 1)
  // its pace is yours (Settings › Pull requests › Check a quiet PR every, prQuiet minutes): a short one asks it again
  await rig.rpc('settingsSet', { prQuiet: 0.03 })
  const q = views()
  await until(() => views() > q, 'a quiet PR asked again after prQuiet', 6000)
  // ponytail: the default 5 minutes (PR_QUIET) aren't waited out here; the quota under FLOOR is
  assert.match(readFileSync(rig.env.FAKE_LOG, 'utf8'), /gh api rate_limit --jq \.resources\.graphql/)
})

test("a low GraphQL quota: the timer's scans wait for its reset, Laki's log says so with its own gh calls", async t => {
  const rig = await fresh(t, { env: { LAKI_PR_BG: '1', LAKI_PR_SCAN_MS: '200' } })
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  writeFileSync(join(gh, 'ratelimit.json'), JSON.stringify({ limit: 5000, remaining: 12, reset: Math.floor(Date.now() / 1000) + 3600 }))
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await until(() => /GraphQL quota has 12 left, the timer's scans wait until \d\d:\d\d \(Laki's own gh calls \d+ since/.test(rig.out), 'said')
  const views = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(l => l.startsWith('gh pr view')).length
  const n = views()
  await sleep(1000)
  assert.ok(views() <= n + 1, `none while low (a new branch's own scan aside): ${views() - n} more`) // the timer's: ~5 in that time (a scan every 0.2 s)
  const m = views()
  await rig.rpc('prRefresh') // yours: at once
  assert.equal(views(), m + 1)
})

test("the timer's scan looks at 8 branches at a time at most, each head its own workspace's", async t => {
  const rig = await fresh(t, { env: { LAKI_PR_BG: '1', LAKI_PR_NONE_MS: '300' } })
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  writeFileSync(join(gh, 'pr.json'), 'no pull requests found for branch')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  assert.notEqual(p.git, false)
  const most = gitAtOnce(rig, 'for-each-ref --count=1')
  const git = (...a: string[]) => execFileSync('/usr/bin/git', a, { cwd: rig.repo, encoding: 'utf8' }).trim()
  for (let i = 0; i < 20; i++) {
    git('branch', `b${i}`)
    if (i % 2) git('update-ref', `refs/remotes/origin/b${i}`, 'HEAD') // pushed: asked; the others have no PR to ask for
  }
  for (let i = 0; i < 20; i++) await rig.rpc('wsNew', { project: p.id, preset: 'none', branch: `b${i}`, name: `w${i}` })
  const asks = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').flatMap(l => /^gh pr view (b\d+) /.exec(l)?.[1] ?? [])
  // the daemon's first scan (all of them asked) over, and each pushed one's none known for its head: nobody is asked
  let n = -1, since = 0
  await until(() => (asks().length !== n && ((n = asks().length), (since = Date.now())), Date.now() - since > 2500 && n > 0), 'all quiet', 20000)
  const moved = ['b1', 'b7', 'b13']
  const next = git('commit-tree', '-m', 'pushed', 'HEAD^{tree}')
  for (const b of moved) git('update-ref', `refs/remotes/origin/${b}`, next)
  await until(() => new Set(asks().slice(n)).size >= 3, 'the moved ones asked')
  await sleep(1500)
  assert.deepEqual([...new Set(asks().slice(n))].sort(), [...moved].sort(), "those three's alone")
  assert.ok(most() > 1 && most() <= 8, `${most()} at once`)
})

test('a merged PR archives its workspace once it is clean (archiveMerged), not with changes or unpushed commits; Undo stays', async t => {
  const rig = await world(t)
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const git = (...a: string[]) => execFileSync('git', a, { cwd: ws.path, env: rig.env, encoding: 'utf8' }).trim()
  const head = git('rev-parse', 'HEAD')
  writeFileSync(join(gh, 'pr.json'), JSON.stringify({ number: 8, state: 'MERGED', url: 'https://example.invalid/pr/8', headRefOid: head, statusCheckRollup: [] }))
  const c = await rig.connect()
  const live = async () => !(await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).archived
  const views = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('gh pr view').length
  const scans = async () => {
    const n = views()
    await until(() => views() > n + 1, 'two scans', 20000) // a loaded machine scans slower
  }
  await until(async () => (await rig.rpc('state')).workspaces[0].pr?.state === 'MERGED', 'scanned')
  await scans()
  assert.ok(await live(), 'off by default')
  writeFileSync(join(ws.path, 'wip.txt'), 'x') // first: a scan between the two would archive it clean
  await rig.rpc('settingsSet', { archiveMerged: true })
  await scans()
  assert.ok(await live(), 'uncommitted')
  git('add', '-A')
  git('commit', '-qm', 'wip')
  await scans()
  assert.ok(await live(), 'past the PR head')
  // a message of yours held in an idle agent's queue: archiving drops it (R183), so not on its own
  const tab = (await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })).id
  await until(async () => /> $/m.test(await rig.screen(tab)), 'its agent up')
  await rig.rpc('hook', { tab, state: 'running', payload: { hook_event_name: 'UserPromptSubmit', prompt: 'x' } })
  await rig.rpc('send', { target: tab, text: 'then this', whenIdle: true })
  await rig.rpc('stopAll', { tab })
  await rig.rpc('hook', { tab, state: 'idle', payload: { hook_event_name: 'Stop' } })
  git('reset', '-q', '--hard', head)
  await scans()
  assert.deepEqual([await live(), (await rig.tab(ws.id))?.queue], [true, ['then this']], 'a message waits')
  await rig.rpc('queueClear', { target: tab })
  await until(async () => !(await live()), 'archived')
  assert.ok(c.events.some(e => e.ev === 'archived' && e.ws === ws.id && e.pr === 8))
  await rig.rpc('wsRestore', { id: ws.id })
  await scans()
  assert.ok(await live(), 'once: an Undo stays')
  // a workspace made on the branch after its PR merged: not the one the merge ends
  await rig.rpc('wsArchive', { id: ws.id })
  writeFileSync(join(gh, 'pr.json'), JSON.stringify({ number: 8, state: 'MERGED', url: 'https://example.invalid/pr/8', headRefOid: head, mergedAt: new Date(Date.now() - 1000).toISOString(), statusCheckRollup: [] }))
  const again = await rig.rpc('wsNew', { project: p.id, preset: 'none', branch: ws.branch })
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === again.id)?.pr?.state === 'MERGED', 'scanned again')
  await scans()
  const it = (await rig.rpc('state')).workspaces.find((w: any) => w.id === again.id)
  assert.deepEqual([!!it.archived, it.mergedAt], [false, undefined], 'made after the merge: not its own')
  c.close()
})

test('archiveIdle: a worktree untouched for the period goes, with Undo; each reason to keep one holds and is logged once', async t => {
  const rig = await world(t)
  await rig.rpc('settingsSet', { devMode: true }) // the workspace's log
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const git = (...a: string[]) => execFileSync('git', a, { cwd: ws.path, env: rig.env, encoding: 'utf8' }).trim()
  const days = (n: number) => Date.now() + n * 86400e3
  const tick = (n: number) => rig.rpc('archiveIdleTick', { now: days(n) })
  const c = await rig.connect()
  const set = (o: object) => rig.rpc('wsSet', { id: ws.id, ...o })
  assert.deepEqual(await tick(30), [], 'off by default')
  await rig.rpc('settingsSet', { archiveIdle: 7, archiveIdleKeepPR: false }) // the fake gh's open PR, once a scan comes: the next test's
  assert.deepEqual(await tick(6), [], 'not yet')

  // what keeps one, each lifted in turn
  await set({ pinned: true })
  assert.deepEqual(await tick(8), [], 'pinned')
  await set({ pinned: false, important: true })
  assert.deepEqual(await tick(8), [], 'important')
  assert.deepEqual(await tick(8), [], 'the same reason: logged once')
  await set({ important: false })
  writeFileSync(join(ws.path, 'wip.txt'), 'x')
  assert.deepEqual(await tick(8), [], 'uncommitted')
  git('add', '-A')
  git('commit', '-qm', 'wip')
  assert.deepEqual(await tick(6), [], 'a commit counts as touched')
  assert.deepEqual(await tick(8), [], 'unpushed')
  git('reset', '-q', '--hard', 'HEAD~1')
  const said = (await rig.rpc('logs', { key: `ws:${ws.id}` })).map((l: any) => l.text).filter((x: string) => x.startsWith('archive when idle'))
  assert.deepEqual(said, ['archive when idle: no, pinned', 'archive when idle: no, marked important', 'archive when idle: no, uncommitted changes', 'archive when idle: no, unpushed commits'], 'each reason, once')

  assert.deepEqual(await tick(8), [ws.id])
  const live = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)
  assert.ok((await live()).archived)
  await until(() => c.events.some(e => e.ev === 'archived' && e.ws === ws.id && e.idle === 7), 'the toast')

  // Undo: a full period from the restore
  const before = Date.now()
  await rig.rpc('wsRestore', { id: ws.id })
  assert.ok((await live()).touchedAt >= before)
  assert.deepEqual(await tick(6), [], 'not again until another full period')
  c.close()
})

test('archiveIdle keeps a workspace whose shell tab runs a program', async t => {
  const rig = await world(t)
  const c = await rig.connect() // shells are checked only while someone looks
  t.after(() => c.ws.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell', name: 'sh' })
  const shell = await until(() => rig.tab(ws.id, 'shell'), 'the shell tab')
  await until(async () => (await rig.screen(shell.id)).includes('$'), 'its prompt')
  await rig.rpc('settingsSet', { archiveIdle: 3, archiveIdleKeepPR: false, devMode: true }) // the fake gh's open PR
  await rig.rpc('input', { tab: shell.id, data: 'sleep 100\r' })
  await until(async () => (await rig.tab(ws.id, 'shell')).status === 'running', 'running', 5000)
  const tick = () => rig.rpc('archiveIdleTick', { now: Date.now() + 4 * 86400e3 })
  assert.deepEqual(await tick(), [], 'its job would be killed')
  assert.ok((await rig.rpc('logs', { key: `ws:${ws.id}` })).some((l: any) => l.text === 'archive when idle: no, a program is running in a terminal'))
  await rig.rpc('input', { tab: shell.id, data: '\x03' })
  await until(async () => (await rig.tab(ws.id, 'shell')).status === 'idle', 'back at its prompt', 5000)
  assert.deepEqual(await tick(), [ws.id])
})

test('archiveIdle keeps a workspace with a working agent, a queued message, a dev server or an open PR (unless told not to)', async t => {
  const rig = await fresh(t, { config: { run: 'sleep 100', test: 'sleep 100' } })
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi' })
  const tab = await until(async () => {
    const x = await rig.tab(ws.id)
    return x?.status === 'idle' && x
  }, 'first turn')
  await rig.rpc('settingsSet', { archiveIdle: 3 })
  const tick = () => rig.rpc('archiveIdleTick', { now: Date.now() + 4 * 86400e3 })
  await rig.rpc('hook', { tab: tab.id, state: 'running', payload: {} })
  assert.deepEqual(await tick(), [], 'an agent at work')
  await rig.rpc('send', { target: tab.id, text: 'later', whenIdle: true })
  assert.deepEqual(await tick(), [], 'a queued message')
  await rig.rpc('hook', { tab: tab.id, state: 'idle', payload: {} })
  await until(async () => {
    const x = await rig.tab(ws.id)
    return x.status === 'idle' && !x.queue?.length
  }, 'the queue delivered')
  const pr = { number: 3, state: 'OPEN', url: 'https://example.invalid/pr/3', headRefOid: 'a1', statusCheckRollup: [] }
  writeFileSync(join(gh, 'pr.json'), JSON.stringify(pr))
  await until(async () => (await rig.rpc('state')).workspaces[0].pr?.state === 'OPEN', 'scanned', 20000)
  assert.deepEqual(await tick(), [], 'an open PR')
  const dev = await rig.rpc('run', { ws: ws.id, anyway: true })
  await rig.rpc('settingsSet', { archiveIdleKeepPR: false })
  assert.deepEqual(await tick(), [], 'a dev server')
  await rig.rpc('tabClose', { id: dev.id })
  const script = await rig.rpc('run', { ws: ws.id, script: 'test' })
  assert.deepEqual(await tick(), [], 'a script')
  await rig.rpc('tabClose', { id: script.id })
  assert.deepEqual(await tick(), [ws.id], 'told not to keep it')
})

// F95: servesNow asks for every port of its tabs' processes, not only $PORT
test("archiveIdle: a port the agent's own process has (an MCP server's) keeps no workspace; a server its shell started does", async t => {
  const rig = await fresh(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi' })
  const tab = await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(ws.id)), 'first turn')
  const pty = (await rig.rpc('resources')).tabs.find((x: any) => x.tab === tab.id).procs[0].pid
  const ghost = 4194304 // no process: Linux's and macOS's pids stay below it
  const stand = (name: string, body: string) => (writeFileSync(join(rig.home, 'bin', name), `#!/bin/sh\n${body}`), chmodSync(join(rig.home, 'bin', name), 0o755))
  stand('ps', `/bin/ps "$@"\ncase "$*" in *rss=*) printf '%s\\n' '${ghost} ${pty} 1 0.0 node mcp.js' '${ghost + 1} ${pty} 1 0.0 /bin/zsh -c npm run dev' '${ghost + 2} ${ghost + 1} 1 0.0 node server.js' ;; esac\n`)
  const listens = (pid: number) => stand('lsof', `case "$*" in *${pid}*-Fpn*) printf 'p${pid}\\nn127.0.0.1:5173\\n'; exit 0 ;; esac\nexit 1\n`)
  await rig.rpc('settingsSet', { archiveIdle: 3, archiveIdleKeepPR: false })
  const tick = () => rig.rpc('archiveIdleTick', { now: Date.now() + 4 * 86400e3 })
  listens(ghost + 2)
  assert.deepEqual(await tick(), [], 'a dev server its shell started')
  listens(ghost)
  assert.deepEqual(await tick(), [ws.id], "the agent's own")
})

test('F65: idle past the period with unfinished work: why and how long on its view; a pinned one, one touched again or shipped: none', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi' })
  const tab = await until(async () => (x => x?.status === 'idle' && x)(await rig.tab(ws.id)), 'first turn')
  await rig.rpc('settingsSet', { archiveIdle: 7, archiveIdleKeepPR: false })
  const git = (...a: string[]) => execFileSync('git', a, { cwd: ws.path, env: rig.env, encoding: 'utf8' })
  const tick = (n = 9) => rig.rpc('archiveIdleTick', { now: Date.now() + n * 86400e3 })
  const left = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).left
  writeFileSync(join(ws.path, 'wip.txt'), 'x')
  await tick(6)
  assert.equal(await left(), undefined, 'not idle long enough')
  await tick()
  assert.deepEqual(await left(), { why: 'uncommitted changes', days: 9 })
  git('add', '-A'), git('commit', '-qm', 'wip')
  await tick()
  assert.deepEqual(await left(), { why: 'unpushed commits', days: 9 })
  await rig.rpc('wsSet', { id: ws.id, pinned: true })
  await tick()
  assert.equal(await left(), undefined, 'pinned: kept on purpose')
  await rig.rpc('wsSet', { id: ws.id, pinned: false })
  await tick()
  assert.ok(await left())
  // a new turn: gone at once, no tick needed
  await rig.rpc('send', { target: tab.id, text: 'go on' })
  await until(async () => !(await left()), 'touched again')
  await until(async () => (await rig.tab(ws.id)).status === 'idle' && (await rig.tab(ws.id)).last === 'answer: go on', 'its turn over')
  await tick()
  assert.ok(await left())
  // a commit of yours since, from a terminal: touched, not left (what was said before goes)
  execFileSync('git', ['commit', '-q', '--allow-empty', '-m', 'mine'], { cwd: ws.path, env: { ...rig.env, GIT_COMMITTER_DATE: new Date(Date.now() + 5 * 86400e3).toISOString() } })
  await tick()
  assert.equal(await left(), undefined)
  git('reset', '-q', '--hard', 'HEAD~1')
  // shipped: nothing left to say
  const remote = join(rig.home, 'left.git')
  execFileSync('git', ['init', '-q', '--bare', remote], { env: rig.env })
  git('remote', 'add', 'left', remote), git('push', '-q', 'left', 'HEAD')
  assert.deepEqual(await tick(), [ws.id])
  assert.equal(await left(), undefined)
})

test('F86: with Archive when idle off, a week-old commit on no remote is still left unshipped, a pinned one too; nothing archived; pushed or touched: none; at most once an hour', async t => {
  const rig = await world(t)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await rig.rpc('settingsSet', { archiveIdle: 0 })
  await rig.rpc('wsSet', { id: ws.id, pinned: true })
  const git = (...a: string[]) => execFileSync('git', a, { cwd: ws.path, env: rig.env, encoding: 'utf8' })
  let hour = 0
  const tick = (n = 8, anew = true) => rig.rpc('archiveIdleTick', { now: Date.now() + n * 86400e3 + (anew ? ++hour : hour) * 2 * 3600e3 })
  const it = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)
  await tick()
  assert.equal((await it()).left, undefined, 'nothing of its own')
  git('commit', '-q', '--allow-empty', '-m', 'mine')
  await tick(8, false)
  assert.equal((await it()).left, undefined, 'not looked at again within the hour')
  assert.deepEqual(await tick(), [])
  assert.deepEqual([(await it()).left, !!(await it()).archived], [{ why: 'unpushed commits', days: 8 }, false])
  await tick(5)
  assert.equal((await it()).left, undefined, 'not a week')
  const remote = join(rig.home, 'watch.git')
  execFileSync('git', ['init', '-q', '--bare', remote], { env: rig.env })
  git('remote', 'add', 'watch', remote), git('push', '-q', '-u', 'watch', 'HEAD')
  await tick()
  assert.equal((await it()).left, undefined, 'pushed')
  git('commit', '-q', '--allow-empty', '-m', 'one more')
  await tick()
  assert.deepEqual((await it()).left, { why: 'unpushed commits', days: 8, up: true }, 'its branch is there: Push')
  // its PR merged at that commit (squashed, its remote branch pruned): shipped; a commit after it isn't
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), JSON.stringify({ number: 9, state: 'MERGED', url: 'https://example.invalid/pr/9', headRefOid: git('rev-parse', 'HEAD').trim(), statusCheckRollup: [] }))
  await until(async () => (await rig.rpc('prRefresh', { ws: ws.id }), (await it()).pr?.state === 'MERGED'), 'its PR merged')
  await tick()
  assert.equal((await it()).left, undefined, 'merged')
  git('commit', '-q', '--allow-empty', '-m', 'after it')
  await tick()
  assert.equal((await it()).left?.why, 'unpushed commits')
})

// E146: n more of the timer's scans done, however long they take on this Mac; none at all: said
const scans = async (rig: { rpc: (m: string, p?: object) => Promise<any> }, n: number, ms = 20000) => {
  const from = (await rig.rpc('prScans')).timer
  await until(async () => (await rig.rpc('prScans')).timer >= from + n, `${n} more PR scans of the timer (none ran?)`, ms)
}
const startUp = (rig: { rpc: (m: string, p?: object) => Promise<any> }) => until(async () => (await rig.rpc('prScans')).other > 0, 'the start-up PR scan')

// P1: a branch on no remote has no PR to find: the timer's (bg) scans ask gh nothing for it till it's pushed, or once
// every UNPUSHED_EVERY (30 minutes); a scan of yours (Refresh) asks at once. NONE_EVERY at 0.3 s here: before P1 the
// timer asked again each 0.3 s
test("P1: a worktree whose branch was never pushed: no 'pr view' from the timer's scans; pushed, the next one asks; Refresh at once", async t => {
  const rig = await fresh(t, { env: { LAKI_PR_BG: '1', LAKI_PR_SCAN_MS: '200', LAKI_PR_NONE_MS: '300' } })
  mkdirSync(rig.env.FAKE_GH)
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const views = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(l => l.startsWith(`gh pr view ${ws.branch} `)).length
  await startUp(rig) // yours, not the timer's
  const n = views()
  await scans(rig, 5)
  assert.equal(views(), n, 'none while it is on no remote')
  await rig.rpc('prRefresh')
  assert.equal(views(), n + 1, 'Refresh: at once')
  const remote = join(rig.home, 'remote.git')
  execFileSync('git', ['init', '-q', '--bare', remote])
  execFileSync('git', ['-C', ws.path, 'push', '-q', remote, `${ws.branch}:${ws.branch}`])
  execFileSync('git', ['-C', ws.path, 'fetch', '-q', remote, `+refs/heads/${ws.branch}:refs/remotes/origin/${ws.branch}`]) // as a push to origin leaves it
  await until(() => views() > n + 1, 'asked once pushed', 20000)
})

test('P1: a branch on no remote is still asked once every UNPUSHED_EVERY (a PR opened from another machine)', async t => {
  const EVERY = 600_000
  const rig = await fresh(t, { env: { LAKI_PR_BG: '1', LAKI_PR_SCAN_MS: '200', LAKI_PR_NONE_MS: '300', LAKI_PR_UNPUSHED_MS: String(EVERY) } })
  mkdirSync(rig.env.FAKE_GH)
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const views = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(l => l.startsWith(`gh pr view ${ws.branch} `)).length
  await startUp(rig)
  await scans(rig, 1) // seen first: its time starts
  const n = views()
  await rig.rpc('prScans', { ahead: EVERY - 120_000 }) // less than this test can take
  await scans(rig, 3)
  assert.equal(views(), n, 'not yet')
  await rig.rpc('prScans', { ahead: EVERY + 1000 })
  await scans(rig, 3)
  assert.equal(views(), n + 1, 'once')
})

test('E146: with the timer off, waiting for its scans fails and says so', async t => {
  const rig = await fresh(t, { env: { LAKI_PR_BG: '1', LAKI_PR_SCAN_MS: '3600000' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  await assert.rejects(scans(rig, 1, 1000), /waiting for 1 more PR scans of the timer \(none ran\?\)/)
})

// P3: a branch on a remote with no PR: the timer asks gh again only once its remote head moves, or UNPUSHED_EVERY on;
// an event (a pick) asks at once
test("P3: a pushed branch with no PR: one 'pr view' over ten timer scans, one more as its remote head moves and after UNPUSHED_EVERY; a pick finds a new PR at once", async t => {
  const rig = await fresh(t, { env: { LAKI_PR_BG: '1', LAKI_PR_SCAN_MS: '200', LAKI_PR_NONE_MS: '300', LAKI_PR_UNPUSHED_MS: '9000' /* past the waits below, on a busy Mac too */, LAKI_PR_PICK_MS: '1' } })
  mkdirSync(rig.env.FAKE_GH)
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'no pull requests found')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const views = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n').filter(l => l.startsWith(`gh pr view ${ws.branch} `)).length
  const remote = join(rig.home, 'remote.git')
  execFileSync('git', ['init', '-q', '--bare', remote])
  const push = () => {
    execFileSync('git', ['-C', ws.path, 'push', '-q', remote, `${ws.branch}:${ws.branch}`])
    execFileSync('git', ['-C', ws.path, 'fetch', '-q', remote, `+refs/heads/${ws.branch}:refs/remotes/origin/${ws.branch}`]) // as a push to origin leaves it
  }
  push()
  await sleep(2500) // the start-up scan and wsNew's
  const n = await until(() => views() || 0, 'its first view')
  await sleep(2000) // ~10 timer scans
  t.diagnostic(`pr view over 10 scans: ${views() - n}`)
  assert.equal(views(), n, 'none again for the same head')
  writeFileSync(join(ws.path, 'more.txt'), 'x\n')
  execFileSync('git', ['-C', ws.path, 'add', '-A'])
  execFileSync('git', ['-C', ws.path, 'commit', '-qm', 'more'])
  push()
  await until(() => views() === n + 1, 'asked as its head moved', 3000)
  await sleep(1500)
  assert.equal(views(), n + 1, 'once')
  await until(() => views() === n + 2, 'asked again UNPUSHED_EVERY on', 13000)
  // a PR opened on GitHub for it: a pick (an event) finds it at once
  writeFileSync(join(rig.env.FAKE_GH, `pr-${ws.branch.replace(/\//g, '_')}.json`), JSON.stringify({ number: 7, state: 'OPEN', url: 'https://github.com/o/r/pull/7', headRefName: ws.branch, mergeable: 'MERGEABLE', statusCheckRollup: [] }))
  await rig.rpc('prRefresh', { ws: ws.id })
  await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).pr?.number === 7, 'its PR found')
})

// P2: the timer's scan asks a project's open PRs in one gh pr list when two or more of its workspaces are scanned; one
// not in the list (merged since) keeps its own gh pr view
test("P2: three workspaces of one repo with open PRs cost one 'pr list' a timer scan and no 'pr view'; a merged one its own view", async t => {
  const rig = await fresh(t, { env: { LAKI_PR_BG: '1', LAKI_PR_SCAN_MS: '300', LAKI_GH_HOUR_MS: '1500' } })
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const wss: any[] = []
  for (const name of ['a', 'b', 'c', 'd']) wss.push(await rig.rpc('wsNew', { project: p.id, preset: 'none', name }))
  const running = [{ __typename: 'CheckRun', name: 'test', status: 'IN_PROGRESS', conclusion: '' }] // never quiet: asked each scan
  const prOf = (n: number, ws: any, o: object = {}) => ({ number: n, state: 'OPEN', url: `https://github.com/o/r/pull/${n}`, headRefName: ws.branch, headRepositoryOwner: { login: 'o' }, mergeable: 'MERGEABLE', statusCheckRollup: running, ...o })
  const own = (ws: any, pr: object) => writeFileSync(join(gh, `pr-${ws.branch.replace(/\//g, '_')}.json`), JSON.stringify(pr))
  wss.forEach((w, i) => own(w, prOf(i + 1, w)))
  const fork = prOf(9, wss[3], { isCrossRepository: true, headRepositoryOwner: { login: 'forker' } }) // a fork's of d's branch name: not d's
  writeFileSync(join(gh, 'prlist.json'), JSON.stringify([...wss.slice(0, 3).map((w, i) => prOf(i + 1, w)), fork])) // d's isn't open any more
  await until(async () => (await rig.rpc('state')).workspaces.filter((w: any) => w.pr?.number >= 1 && w.pr.number <= 4).length === 4, 'every PR found')
  const log = () => readFileSync(rig.env.FAKE_LOG, 'utf8').split('\n')
  const views = (ws: any) => log().filter(l => l.startsWith(`gh pr view ${ws.branch} `)).length
  const lists = () => log().filter(l => l.startsWith('gh pr list --state open --limit 100 --json ')).length
  own(wss[3], prOf(4, wss[3], { state: 'MERGED', mergedAt: new Date().toISOString() }))
  const [v, l] = [wss.map(views), lists()]
  await sleep(1800) // ~6 timer scans
  const [v2, l2] = [wss.map(views), lists()]
  t.diagnostic(`in 1.8 s: pr list ${l2 - l}, pr view ${v2.map((x, i) => x - v[i]).join(' ')}; ${rig.out.split('\n').filter(x => x.includes("gh: Laki's own calls")).slice(-2).join(' | ')}`)
  assert.ok(l2 - l >= 2, `a list each timer scan: ${l2 - l}`)
  assert.deepEqual(v2.slice(0, 3), v.slice(0, 3), 'no view for the three in the list')
  assert.ok(v2[3] > v[3], 'the merged one: its own view')
  assert.equal((await rig.rpc('state')).workspaces.find((w: any) => w.id === wss[3].id).pr.state, 'MERGED')
  // Refresh (every workspace): the list too, no view for the three in it
  const v3 = views(wss[0])
  await rig.rpc('prRefresh')
  await sleep(600)
  assert.equal(views(wss[0]), v3)
})
