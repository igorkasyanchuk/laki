// Extensions' events (widget.json's on), streams (stream: true) and push (laki widget push)
import type { EventSent } from '../src/shared/types.ts'
import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { test } from 'node:test'
import { fresh, onFreePort, sleep, until } from './helpers.ts'

const make = (rig: any, id: string, m: object) => {
  mkdirSync(join(rig.data, 'widgets', id), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', id, 'widget.json'), JSON.stringify(m))
}
const on = async (rig: any, ...ids: string[]) => {
  await rig.rpc('widgetReload')
  for (const id of ids) await rig.rpc('widgetSet', { id, on: true })
}
const dataOf = async (rig: any, id: string, ws?: string) => JSON.parse((await rig.rpc('widgetRuns', { id, data: true, ws })).data)

test('events: a turn runs a handler with the event on stdin, its data and toast; refresh; per workspace; the queue', async t => {
  const rig = await fresh(t)
  const home = rig.env.HOME
  make(rig, 'ev', {
    name: 'Events',
    fetch: 'printf \'{"n": "%s"}\' "$LAKI_REFRESH_REASON"',
    on: { 'turn.done': 'got', 'turn.waiting': 'refresh' },
    actions: { got: `cat > "${home}/got.json"; cp "$LAKI_EVENT_FILE" "${home}/file.json"; printf '{"data": {"said": "%s"}, "toast": "seen", "close": "prog"}' "$LAKI_EVENT"` },
  })
  make(rig, 'mine', { name: 'Mine', scope: 'workspace', fetch: 'echo "{}"', on: { 'turn.done': 'mark' }, actions: { mark: `touch "${home}/mark-$LAKI_WORKSPACE"` } })
  make(rig, 'slow', { name: 'Slow', on: { 'turn.done': 'q' }, actions: { q: `i=0; while [ ! -f "${home}/go" ] && [ $i -lt 400 ]; do sleep 0.05; i=$((i+1)); done; cat >> "${home}/q.log"; echo >> "${home}/q.log"` } }) // the first waits for go: every event queued behind it first, however slow the Mac
  await on(rig, 'ev', 'mine')
  const app = await rig.connect()
  t.after(() => app.ws.close())
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', name: 'one' })
  const b = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', name: 'two' })
  const ta = await until(() => rig.tab(a.id).then((t: any) => t?.last && t), "a's agent, its first turn over") // the fake's own hooks first
  await until(() => rig.tab(b.id).then((t: any) => t?.last), "b's too")
  await sleep(500) // their first turns' own handlers, still running
  for (const f of ['got.json', 'file.json', `mark-${a.id}`, `mark-${b.id}`]) rmSync(join(home, f), { force: true })

  // turn.done: the handler gets it on stdin and in its file, says data and a toast
  await rig.rpc('hook', { tab: ta.id, state: 'idle', payload: { last_assistant_message: 'all done' } })
  // written, not only made: cat's and cp's files are there empty a moment (file.json: its second step)
  const json = (f: string) => { try { return JSON.parse(readFileSync(join(home, f), 'utf8')) } catch {} }
  const [got, file] = await until(() => (g => g && (f => f && [g, f])(json('file.json')))(json('got.json')), 'the handler ran')
  assert.equal(got.event, 'turn.done')
  assert.equal(got.last, 'all done')
  assert.deepEqual([got.ws.id, got.ws.branch, got.tab.id, got.tab.agent], [a.id, a.branch, ta.id, 'claude'])
  assert.deepEqual(file, got)
  assert.deepEqual(await until(() => dataOf(rig, 'ev').then(d => d?.said && d)), { said: 'turn.done' })
  await until(() => app.events.find(e => e.ev === 'widget-say' && e.widget === 'ev' && e.toast === 'seen' && e.close === 'prog'), "the toast and the close, to the app's window")
  const runs = (await rig.rpc('widgetRuns', { id: 'ev' })).runs
  assert.equal(runs.find((r: any) => r.action === 'got').reason, 'event:turn.done')
  // per workspace: only its own workspace's, in that instance
  await until(() => existsSync(join(home, `mark-${a.id}`)), "a's instance")
  assert.ok(!existsSync(join(home, `mark-${b.id}`)))

  // turn.waiting: refresh, with its reason
  await rig.rpc('hook', { tab: ta.id, state: 'waiting', payload: { message: 'Claude needs your permission' } })
  await until(() => dataOf(rig, 'ev').then(d => d?.n === 'event:turn.waiting'), 'fetched for the wait')

  // the queue: one at a time, 20 waiting at most: the oldest past it dropped
  await on(rig, 'slow')
  await Promise.all(Array.from({ length: 25 }, () => rig.rpc('hook', { tab: ta.id, state: 'idle', payload: { last_assistant_message: 'x' } })))
  writeFileSync(join(home, 'go'), '')
  await until(() => existsSync(join(home, 'q.log')) && readFileSync(join(home, 'q.log'), 'utf8').trim().split('\n').length === 21, '21 handled', 15000)
  await sleep(400)
  assert.equal(readFileSync(join(home, 'q.log'), 'utf8').trim().split('\n').length, 21, '4 dropped')
  // U244: said on their records, never as reached, and counted today
  const recs = (await rig.rpc('widgetEvents')) as EventSent[]
  const lost = recs.filter(r => r.dropped?.includes('slow'))
  assert.equal(lost.length, 4)
  assert.ok(lost.every(r => !r.widgets.includes('slow')))
  assert.equal((await rig.rpc('state')).widgets.find((x: { id: string }) => x.id === 'slow').dropped, 4)
  assert.match((await rig.cli('widget', 'events')).out, /dropped by slow \(queue full\)/)
})

test('events: a PR\'s checks failing and its merge, once per head; nothing replayed after a restart', async t => {
  const rig = await fresh(t, { env: { LAKI_PR_SCAN_MS: '150' } }) // scans every 0.15 s, not the rig's 0.5
  const home = rig.env.HOME
  const gh = rig.env.FAKE_GH
  mkdirSync(gh)
  const pr = (head: string, state: string, conclusion: string) =>
    writeFileSync(join(gh, 'pr.json'), JSON.stringify({ number: 7, state, url: 'https://github.com/o/r/pull/7', title: 'Fix it', headRefOid: head, statusCheckRollup: [{ __typename: 'CheckRun', name: 'test', status: 'COMPLETED', conclusion, detailsUrl: 'https://ci.invalid/1' }, ...(conclusion === 'FAILURE' ? [{ __typename: 'CheckRun', name: 'build', status: 'COMPLETED', conclusion: 'CANCELLED' }] : [])] })) // cancelled: never in failing
  pr('aaa', 'OPEN', 'FAILURE')
  make(rig, 'prs', { name: 'PRs', on: { 'pr.checks.failed': 'log', 'pr.merged': 'log', 'pr.checks.passed': 'log' }, actions: { log: `node -e 'const e = JSON.parse(require("fs").readFileSync(0, "utf8")); console.log(e.event, e.pr.number, (e.failing || []).map(f => f.name).join())' >> "${home}/pr.log"` } })
  await on(rig, 'prs')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  const head = (h: string) => until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)?.pr?.head === h, `head ${h}`)
  const log = () => (existsSync(join(home, 'pr.log')) ? readFileSync(join(home, 'pr.log'), 'utf8') : '')
  await head('aaa')
  await sleep(500) // a few scans (3): the first one only noted it
  assert.equal(log(), '')
  pr('bbb', 'OPEN', 'FAILURE')
  await head('bbb')
  // a timeout says what was there
  const seenNow = async () => `pr.log ${JSON.stringify(log())}, its PR ${JSON.stringify((await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id)?.pr)}, its runs ${JSON.stringify(await rig.rpc('widgetRuns', { id: 'prs' }).catch((e: Error) => e.message)).slice(0, 1500)}`
  await until(async () => log() === 'pr.checks.failed 7 test\n' || Promise.reject(new Error(await seenNow())), 'failed on bbb')
  await sleep(500) // 3 scans more
  assert.equal(log(), 'pr.checks.failed 7 test\n', 'once per head')
  pr('bbb', 'MERGED', 'SUCCESS')
  await until(() => log().includes('pr.merged'), 'merged')
  await sleep(500)
  assert.equal(log(), 'pr.checks.failed 7 test\npr.checks.passed 7 \npr.merged 7 \n')
  await rig.stop()
  await rig.start()
  await head('bbb')
  await sleep(600)
  assert.equal(log(), 'pr.checks.failed 7 test\npr.checks.passed 7 \npr.merged 7 \n', 'a restart replays nothing')
})

test('streams: each line of JSON is its data, again after an exit with backoff, stopped when off', async t => {
  const rig = await fresh(t)
  make(rig, 'st', { name: 'Stream', stream: true, fetch: 'i=0; while [ $i -lt 3 ]; do i=$((i+1)); echo "{\\"n\\": $i}"; echo "a log line"; sleep 0.2; done; exit 1' })
  await rig.rpc('widgetReload')
  const app = await rig.connect()
  t.after(() => app.ws.close())
  await app.call('view', { tab: null, focused: true, shown: true })
  await rig.rpc('widgetSet', { id: 'st', on: true })
  assert.deepEqual(await until(() => dataOf(rig, 'st').then(d => d?.n === 3 && d), 'its lines'), { n: 3 })
  const ended = (n: number) => until(() => rig.rpc('widgetRuns', { id: 'st' }).then((r: any) => r.stream.restarts === n && r.stream.next && r), `exit ${n}`, 8000)
  let r = await ended(1)
  const gap = (r: any) => r.stream.next - (r.runs[0].at + r.runs[0].ms)
  assert.equal(r.runs[0].reason, 'stream')
  assert.equal(r.runs[0].error, 'exit 1')
  assert.ok(Math.abs(gap(r) - 1000) < 300, `1 s (${gap(r)})`)
  r = await ended(2)
  assert.ok(Math.abs(gap(r) - 2000) < 300, `then 2 s (${gap(r)})`)
  await until(() => rig.rpc('widgetRuns', { id: 'st' }).then((r: any) => r.stream.running), 'running again')
  assert.equal(JSON.parse(readFileSync(join(rig.data, 'widget-data', 'st.json'), 'utf8')).data.n, 3, 'kept in its store')
  // sample data by hand: the stream stops, its lines never write over it; Live starts it again
  await rig.rpc('widgetMock', { id: 'st', data: { n: 99 } })
  assert.equal((await rig.rpc('widgetRuns', { id: 'st' })).stream, undefined, 'mocked: no stream')
  await sleep(500) // a stream writes every 0.2 s
  assert.equal((await dataOf(rig, 'st'))?.n, 99, 'the sample data stays')
  await rig.rpc('widgetMock', { id: 'st', off: true })
  await until(() => rig.rpc('widgetRuns', { id: 'st' }).then((r: any) => r.stream?.running), 'Live: streaming again')
  await rig.rpc('widgetSet', { id: 'st', on: false })
  r = await rig.rpc('widgetRuns', { id: 'st' })
  assert.equal(r.stream, undefined, 'off: no stream')
  const at = (await rig.rpc('state')).widgets.find((w: any) => w.id === 'st').at
  await sleep(500)
  assert.equal((await rig.rpc('state')).widgets.find((w: any) => w.id === 'st').at, at, 'nothing more')
  // a script's async generator streams too; the starter checks out and streams
  make(rig, 'gen', { name: 'Gen', stream: true, script: 'gen.mjs' })
  writeFileSync(join(rig.data, 'widgets', 'gen', 'gen.mjs'), 'export default async function* () { yield { n: 1 }; await new Promise(r => setTimeout(r, 100)); yield { n: 2 }; await new Promise(r => setTimeout(r, 60000)) }\n')
  await on(rig, 'gen')
  await until(() => dataOf(rig, 'gen').then(d => d?.n === 2), 'yields as lines')
  assert.equal((await rig.cli('widget', 'new', 'Ticks', '--kind', 'stream')).code, 0)
  const check = await rig.cli('widget', 'check', 'ticks')
  assert.equal(check.code, 0, check.out)
  assert.match(check.out, /not run: it streams/)
  await until(() => dataOf(rig, 'ticks').then(d => d?.n >= 1), 'the starter streams')
  // check: a stream is global only; events by name, handlers by action
  make(rig, 'bad', { name: 'Bad', scope: 'workspace', stream: true, fetch: 'echo "{}"', on: { 'turn.don': 'nope', 'pr.merged': 'refresh' } })
  await rig.rpc('widgetReload')
  const ps = (await rig.rpc('widgetCheck', { id: 'bad' })).problems.filter((p: any) => p.level === 'error').map((p: any) => `${p.where}: ${p.text}`)
  assert.ok(ps.some((x: string) => /stream: a stream is global only/.test(x)), ps.join('\n'))
  assert.ok(ps.some((x: string) => /on\.turn\.don: no event turn\.don \(did you mean turn\.done\?\)/.test(x)), ps.join('\n'))
  assert.ok(ps.some((x: string) => /on\.turn\.don: refresh, or one of its actions/.test(x)), ps.join('\n'))
})

test('push: data put there by the CLI, merged, per workspace; refused when off; hidden: true hides it', async t => {
  const rig = await fresh(t)
  make(rig, 'pu', { name: 'Pushed', ui: { type: 'text', value: '{{a}} {{b}}' } })
  make(rig, 'pw', { name: 'Pushed here', scope: 'workspace', ui: { type: 'text', value: '{{a}} on {{workspace.branch}}' } })
  await rig.rpc('widgetReload')
  assert.match((await rig.cli('widget', 'push', 'pu', '{"a": 1}')).err, /is off: turn it on first/)
  await on(rig, 'pu', 'pw')
  assert.equal((await rig.cli('widget', 'push', 'pu', '{"a": 1}')).out.trim(), 'pushed to pu')
  assert.deepEqual(await dataOf(rig, 'pu'), { a: 1 })
  assert.equal((await rig.cliIn('{"b": 2}', 'widget', 'push', 'pu', '-', '--merge')).code, 0)
  assert.deepEqual(await dataOf(rig, 'pu'), { a: 1, b: 2 })
  assert.match(await rig.rpc('widgetRender', { id: 'pu' }), /1 2/)
  assert.equal((await rig.rpc('widgetRuns', { id: 'pu' })).runs[0].reason, 'push')
  assert.match((await rig.cli('widget', 'push', 'pu', 'nope')).err, /not JSON: nope/)
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })
  assert.equal((await rig.cli('widget', 'push', 'pw', '{"a": "hi"}', '--ws', ws.id)).code, 0)
  assert.match(await rig.rpc('widgetRender', { id: 'pw', ws: ws.id }), new RegExp(`hi on ${ws.branch}`))
  assert.match((await rig.cli('widget', 'push', 'pw', '{}')).err, /is per workspace: which one/)
  // its data hides it (hidden: true): the view says so, for an instance too, until data says otherwise
  const pu = async () => (await rig.rpc('state')).widgets.find((w: any) => w.id === 'pu')
  await rig.cli('widget', 'push', 'pu', '{"hidden": true}', '--merge')
  assert.equal((await pu()).hidden, true)
  await rig.cli('widget', 'push', 'pu', '{"hidden": false}', '--merge')
  assert.equal((await pu()).hidden, undefined)
  await rig.cli('widget', 'push', 'pw', '{"hidden": true}', '--ws', ws.id)
  assert.equal((await rig.rpc('state')).widgets.find((w: any) => w.id === 'pw').inst[ws.id].hidden, true)
})

test('a fetch that times out ends what it started; a stream stopped in Resources ends its children too', async t => {
  const rig = await fresh(t, { env: { LAKI_WIDGET_TIMEOUT_MS: '800' } })
  const d = join(rig.data, 'widgets')
  make(rig, 'slow', { name: 'Slow', fetch: 'sleep 300 & echo $! > bg.pid; sleep 30; echo "{}"' })
  make(rig, 'st', { name: 'St', stream: true, fetch: 'sleep 300 & echo $! > bg.pid; while true; do echo \'{"n": 1}\'; sleep 0.3; done' })
  await on(rig, 'slow')
  const pid = (id: string) => until(() => (existsSync(join(d, id, 'bg.pid')) ? Number(readFileSync(join(d, id, 'bg.pid'), 'utf8')) : 0), `${id}'s child`)
  const alive = (p: number) => {
    try {
      process.kill(p, 0)
      return true
    } catch {
      return false
    }
  }
  const t0 = Date.now() // turned on: it fetches
  const w = await until(() => rig.rpc('state').then((v: any) => v.widgets.find((x: any) => x.id === 'slow')).then((x: any) => !x.running && x.error && x), 'timed out', 6000)
  assert.equal(w.error, 'timed out after 0.8 s')
  assert.ok(Date.now() - t0 < 5000, 'not held by the child that keeps its stdout')
  const bg = await pid('slow')
  await until(() => !alive(bg), 'its background sleep gone', 6000)

  const app = await rig.connect()
  t.after(() => app.ws.close())
  await app.call('view', { tab: null, focused: true, shown: true })
  await rig.rpc('widgetSet', { id: 'st', on: true })
  const child = await pid('st')
  assert.ok(alive(child))
  await rig.rpc('resourceStop', { key: 'stream:st' })
  await until(() => !alive(child), "the stream's child gone", 6000)
  assert.equal((await rig.rpc('widgetRuns', { id: 'st' })).stream.stopped, true)
})

test('refresh on an event fetches a url source too', async t => {
  let hits = 0
  const srv = createServer((_, r) => r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ hits: ++hits })))
  await new Promise<void>(r => srv.listen(0, '127.0.0.1', r))
  t.after(() => (srv.closeAllConnections(), srv.close()))
  const rig = await fresh(t)
  make(rig, 'u', { name: 'U', source: { kind: 'url', url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}/x` }, on: { 'turn.done': 'refresh' }, sample: { hits: 0 } })
  await on(rig, 'u')
  await until(() => dataOf(rig, 'u').then(d => d?.hits === 1), 'fetched as it was turned on')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const a = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', name: 'one' })
  const ta = await until(() => rig.tab(a.id).then((t: any) => t?.last && t), 'its first turn over')
  const n = (await dataOf(rig, 'u')).hits
  await rig.rpc('hook', { tab: ta.id, state: 'idle', payload: { last_assistant_message: 'done' } })
  await until(() => dataOf(rig, 'u').then(d => d?.hits > n), 'fetched again on turn.done')
  assert.equal((await rig.rpc('widgetRuns', { id: 'u' })).runs[0].reason, 'event:turn.done')
})

// an extension that keeps every event it gets, a line each
const keeper = (rig: any, id: string, events: string[], extra: object = {}) =>
  make(rig, id, { name: id, on: Object.fromEntries(events.map(e => [e, 'keep'])), actions: { keep: `printf '%s\\n' "$(cat)" >> "${rig.env.HOME}/${id}.log"` /* one write: a daemon stopped between two would join its line to the next */ }, ...extra })
const kept = (rig: any, id: string) => (f => (existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)) : []))(join(rig.env.HOME, `${id}.log`))

test('events: a new tab, a port newly listening (once), a ship, a usage limit; laki widget events lists them', async t => {
  const rig = await fresh(t, { config: { run: `exec node -e 'const s = require("http").createServer().listen(process.env.PORT, "127.0.0.1", () => console.log("listening " + s.address().port))'` }, env: { LAKI_PORT_SCAN_MS: '150' } }) // ports scanned every 0.15 s
  const remote = join(rig.home, 'remote.git')
  execFileSync('git', ['init', '-q', '--bare', remote], { env: rig.env })
  execFileSync('git', ['remote', 'add', 'origin', remote], { cwd: rig.repo, env: rig.env })
  keeper(rig, 'all', ['tab.new', 'port.open', 'ship.done', 'limit.hit'])
  await on(rig, 'all')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await onFreePort(rig, p.id)

  // tab.new: a shell, the dev server's tab
  const sh = await rig.rpc('tabNew', { ws: ws.id, preset: 'shell' })
  const dev = await rig.rpc('run', { ws: ws.id })
  await until(() => kept(rig, 'all').filter(e => e.event === 'tab.new').length >= 2, 'two tabs')
  const tabs = kept(rig, 'all').filter(e => e.event === 'tab.new')
  assert.deepEqual(tabs.map(e => [e.kind, e.tab.id, e.ws.id]), [['shell', sh.id, ws.id], ['dev', dev.id, ws.id]])

  // port.open: once, while it listens
  const port = Number((await until(async () => (await rig.screen(dev.id)).match(/listening (\d+)/), 'dev server up'))![1])
  const opened = await until(() => kept(rig, 'all').find(e => e.event === 'port.open'), 'port.open', 12000)
  assert.deepEqual([opened.port, opened.ws.id, typeof opened.pid, opened.command], [port, ws.id, 'number', 'node'])
  await sleep(600) // more scans (4)
  assert.equal(kept(rig, 'all').filter(e => e.event === 'port.open').length, 1, 'once per appearance')

  // ship.done: its exit and the PR
  writeFileSync(join(ws.path, 'feature.txt'), 'done\n')
  const ship = await rig.rpc('ship', { ws: ws.id, message: 'Add it' })
  const shipped = await until(() => kept(rig, 'all').find(e => e.event === 'ship.done'), 'ship.done', 15000)
  assert.deepEqual([shipped.ok, shipped.exit, shipped.tab.id, shipped.ws.id], [true, 0, ship.id, ws.id])
  assert.ok(kept(rig, 'all').some(e => e.event === 'tab.new' && e.kind === 'ship'))

  // limit.hit: once per limit
  const a = await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', prompt: 'limit now' })
  const hit = await until(() => kept(rig, 'all').find(e => e.event === 'limit.hit'), 'limit.hit', 12000)
  assert.deepEqual([hit.agent, hit.tab.id, hit.until > Date.now()], ['claude', a.id, true])
  await rig.rpc('hook', { tab: a.id, state: 'failed', payload: { error: 'rate_limit', error_details: "You've hit your usage limit. Try again in 2 hours." } })
  await sleep(300)
  assert.equal(kept(rig, 'all').filter(e => e.event === 'limit.hit').length, 1, 'the same limit read again: not again')

  // laki widget events: the newest first, with whom each reached
  const ls = await rig.rpc('widgetEvents')
  assert.equal(ls.find((e: any) => e.event === 'ship.done').widgets[0], 'all')
  const c = await rig.cli('widget', 'events')
  assert.match(c.out, /ship\.done {2}ws \S+ {2}→ all/)
})

test('events of your own: emit reaches others not itself, custom.*, workspace, too big, hops stop a loop; the schema takes custom names', async t => {
  const rig = await fresh(t)
  const home = rig.env.HOME
  keeper(rig, 'one', ['custom.deploy.done'])
  keeper(rig, 'any', ['custom.*'])
  // self emits on what it gets, and answers it too: never its own
  make(rig, 'self', { name: 'self', on: { 'custom.ping': 'go' }, actions: { go: `echo x >> "${home}/self.log"; "$LAKI_CLI" widget emit ping '{"again": true}'` } })
  // ping and pong answer each other: a loop, stopped by hops
  make(rig, 'ping', { name: 'ping', on: { 'custom.pong': 'go' }, actions: { go: `echo "$LAKI_EVENT_HOPS" >> "${home}/ping.log"; "$LAKI_CLI" widget emit ping` } })
  make(rig, 'pong', { name: 'pong', on: { 'custom.ping': 'go' }, actions: { go: `echo "$LAKI_EVENT_HOPS" >> "${home}/pong.log"; "$LAKI_CLI" widget emit pong` } })
  await on(rig, 'one', 'any', 'self')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'none' })

  let c = await rig.cli('widget', 'emit', 'deploy.done', '{"sha": "abc"}', '--ws', ws.id)
  assert.equal(c.code, 0, c.err)
  assert.match(c.out.trim(), /^custom\.deploy\.done: (one, any|any, one)$/)
  const got = await until(() => kept(rig, 'one')[0], 'one got it')
  assert.deepEqual([got.event, got.data, got.ws.id, got.from], ['custom.deploy.done', { sha: 'abc' }, ws.id, {}])
  await until(() => kept(rig, 'any').length === 1, 'custom.* too')
  await rig.rpc('widgetEmit', { name: 'custom.other' })
  await until(() => kept(rig, 'any').length === 2, 'custom.* gets every custom event')
  assert.equal(kept(rig, 'one').length, 1)

  // its own emit: never back to itself
  await rig.cli('widget', 'emit', 'ping')
  await until(() => existsSync(join(home, 'self.log')), 'self ran')
  await until(() => kept(rig, 'any').some(e => e.event === 'custom.ping' && e.from.widget === 'self'), 'its emit reached the others, from it')
  await sleep(400) // handed to it with the others, it would have run by now
  assert.equal(readFileSync(join(home, 'self.log'), 'utf8').trim().split('\n').length, 1, 'not its own')

  // names and sizes
  for (const bad of ['Deploy', '-x', 'a b', 'x'.repeat(42)]) await assert.rejects(rig.rpc('widgetEmit', { name: bad }), /an event's name is letters/)
  await assert.rejects(rig.rpc('widgetEmit', { name: 'big', data: { s: 'x'.repeat(70000) } }), /its data is over 64 KB/)
  const s = 'x'.repeat((64 << 10) - 20) // #34.6: just under 64 KB arrives whole, not cut for the event's own fields
  await rig.rpc('widgetEmit', { name: 'near', data: { s }, ws: ws.id })
  const near = await until(() => kept(rig, 'any').find(e => e.event === 'custom.near'), 'just under 64 KB arrives')
  assert.deepEqual([near.cut, near.data?.s?.length], [undefined, s.length])

  // a loop: each emit made while handling one is a hop more; past 3, dropped (and said in its log)
  await rig.rpc('widgetSet', { id: 'self', on: false })
  await on(rig, 'ping', 'pong')
  await rig.rpc('widgetSet', { id: 'ping', log: true })
  await rig.cli('widget', 'emit', 'ping')
  await until(() => (existsSync(join(home, 'ping.log')) ? readFileSync(join(home, 'ping.log'), 'utf8').trim().split('\n') : []).includes('3'), 'hops counted up')
  await until(async () => (await rig.rpc('widgetLogs', { id: 'ping' })).lines.some((l: any) => /emit custom\.ping: dropped, 4 hops/.test(l.text)), 'the drop logged')
  assert.deepEqual(readFileSync(join(home, 'pong.log'), 'utf8').trim().split('\n'), ['0', '2'])
  assert.deepEqual(readFileSync(join(home, 'ping.log'), 'utf8').trim().split('\n'), ['1', '3'])
  assert.ok((await rig.rpc('widgetEvents')).some((e: any) => e.refused?.[0] === '4 hops: dropped'))

  // widget.json: custom names and custom.* pass the check; a made-up built-in doesn't
  make(rig, 'chk', { name: 'chk', fetch: 'echo {}', sample: {}, on: { 'custom.a-b.c': 'refresh', 'custom.*': 'refresh', 'turn.don': 'refresh' } })
  await rig.rpc('widgetReload')
  const ps = (await rig.rpc('widgetCheck', { id: 'chk', run: false })).problems
  assert.deepEqual(ps.filter((x: any) => x.level === 'error').map((x: any) => x.where), ['widget.json on.turn.don'])
})

test("an agent's event: an action handler asks first (Always kept), a fetch doesn't; what an extension emits handling it stays the agent's without its env; an agent's run's flow.ended and MCP's emit are agents'", async t => {
  const rig = await fresh(t)
  const home = rig.env.HOME
  make(rig, 'act', { name: 'Act', fetch: 'echo "{}"', on: { 'custom.x': 'act' }, actions: { act: `echo "$LAKI_EVENT $LAKI_EVENT_AGENT" >> "${home}/act.log"` } })
  // relay's fetch drops its env's mark: the daemon knows whose event it handles anyway
  make(rig, 'relay', { name: 'Relay', scope: 'workspace', fetch: `env -u LAKI_EVENT_AGENT "$LAKI_CLI" widget emit relayed >/dev/null; echo "{}"`, on: { 'custom.x': 'refresh' } })
  await on(rig, 'act', 'relay')
  await rig.rpc('widgetSet', { id: 'act', log: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const relays = async () => (await rig.rpc('widgetEvents')).filter((e: any) => e.event === 'custom.relayed')
  await rig.rpc('settingsSet', { workflows: true })
  await rig.rpc('flowSave', { id: 'cmd', text: '# Cmd\nruns in: main · on: custom.relayed\n\n## start\nnext: go\n\n## go\nrun: echo hi\nok: e\nfail: e\n\n## e\nend: success\n' })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', name: 'one' })
  const tab = await until(() => rig.tab(ws.id))
  const emit = () => rig.rpc('widgetEmit', { name: 'x', ws: ws.id, from: { tab: tab.id, ws: ws.id } })

  // no window to ask in: act's action isn't run, said in its log; relay fetches, and its emit is the agent's: the
  // workflow with a run: block refuses it
  let before = (await relays()).length
  assert.deepEqual((await emit()).widgets.sort(), ['act', 'relay'])
  await until(async () => (await relays()).length > before, 'relay emitted again')
  const relayed = (await relays())[0]
  assert.equal(relayed.from.agent, 'claude')
  assert.match(relayed.refused.join('\n'), /cmd: an agent sent the event, and it runs commands/)
  await until(async () => (await rig.rpc('widgetLogs', { id: 'act' })).lines.some((l: any) => /event custom\.x from claude: action act not run: Laki's window isn't open/.test(l.text)), 'not run, said')
  assert.ok(!existsSync(join(home, 'act.log')))
  assert.ok((await rig.rpc('widgetEvents')).some((e: any) => e.event === 'custom.x' && e.refused?.some((r: string) => /^act: act not run: Laki's window isn't open/.test(r))), 'said in laki widget events')

  // a window: asked first; Deny runs nothing, Always runs it and keeps it for that workspace
  const app = await rig.connect()
  t.after(() => app.ws.close())
  const asked = new Set<string>()
  const ask = () => until(() => (m => m && (asked.add(m.req), m))(app.events.find(e => e.ev === 'toolAsk' && e.widget === 'act' && !asked.has(e.req))), 'asked')
  await emit()
  const a1 = await ask()
  assert.deepEqual([a1.action, a1.agent, a1.ask, a1.ws], ['act', 'claude', 'first', ws.id])
  await rig.rpc('widgetToolAnswer', { req: a1.req, allow: 'deny' })
  await sleep(500)
  assert.ok(!existsSync(join(home, 'act.log')), 'denied: not run')
  await emit()
  await rig.rpc('widgetToolAnswer', { req: (await ask()).req, allow: 'always' })
  await until(() => existsSync(join(home, 'act.log')) && readFileSync(join(home, 'act.log'), 'utf8').includes('\n'), 'allowed: run') // >> makes the file before echo writes it
  assert.equal(readFileSync(join(home, 'act.log'), 'utf8').trim(), 'custom.x claude')
  await emit()
  await until(() => readFileSync(join(home, 'act.log'), 'utf8').trim().split('\n').length === 2, 'Always: run unasked')
  assert.equal(app.events.filter(e => e.ev === 'toolAsk' && e.widget === 'act').length, 2)
  assert.deepEqual((await rig.rpc('state')).widgets.find((x: any) => x.id === 'act').tools, [{ action: 'act', description: "On an agent's event", ask: 'first', grants: [ws.id] }], 'its Always, to Revoke in Settings')
  // yours: never asked
  await rig.cli('widget', 'emit', 'x', '--ws', ws.id)
  await until(() => readFileSync(join(home, 'act.log'), 'utf8').includes('custom.x \n'), 'yours ran')
  assert.equal(app.events.filter(e => e.ev === 'toolAsk' && e.widget === 'act').length, 2, 'yours: not asked')

  // a run an agent started: its flow.ended is the agent's
  await rig.rpc('flowSave', { id: 'plain', text: '# Plain\nruns in: main\n\n## start\ninput: task\nnext: e\n\n## e\nend: success\n' })
  const run = await rig.rpc('flowStart', { workflow: 'plain', project: p.id, task: 'x', by: 'agent' })
  const ended = await until(async () => (await rig.rpc('widgetEvents')).find((e: any) => e.event === 'flow.ended'), 'flow.ended')
  assert.equal(ended.from?.agent, 'agent', JSON.stringify(ended))
  assert.equal((await rig.rpc('flowGet', { id: run.id })).by, 'agent')

  // MCP's emit, with no LAKI_TAB: an agent's
  const msgs = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } } },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'laki_more', arguments: { group: 'widgets' } } }, // laki_extension_emit: the widgets group's, opened first
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'laki_extension_emit', arguments: { name: 'viamcp' } } },
  ]
  const r = await rig.cliIn(msgs.map(m => JSON.stringify(m)).join('\n') + '\n', 'mcp')
  assert.equal(r.code, 0, r.err)
  const viaMcp = (await rig.rpc('widgetEvents')).find((e: any) => e.event === 'custom.viamcp')
  assert.equal(viaMcp.from?.agent, 'agent')
})

test("a workspace an agent made: its workspace.new and its tabs' tab.new are the agent's, so a workflow that runs commands doesn't start on them; yours still do", async t => {
  const rig = await fresh(t, { config: { setup: 'true', run: 'sleep 30' } })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  await rig.rpc('settingsSet', { workflows: true })
  await rig.rpc('flowSave', { id: 'cmd', text: '# Cmd\nruns in: main · on: workspace.new\n\n## start\nnext: go\n\n## go\nrun: echo hi\nok: e\nfail: e\n\n## e\nend: success\n' })
  await rig.rpc('flowSave', { id: 'wt', text: '# Wt\nruns in: worktree\n\n## start\ninput: task\nnext: a\n\n## a\nagent: claude\n> hi\nnext: e\n\n## e\nend: success\n' })
  const evs = async (name: string, ws: string) => (await rig.rpc('widgetEvents')).filter((e: any) => e.event === name && e.ws === ws).reverse() // oldest first
  const agentOf = (e: any) => e.from?.agent

  // yours: no one's, and it starts the workflow
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'hi', name: 'one' })
  const tab = await until(() => rig.tab(ws.id))
  const [mine] = await evs('workspace.new', ws.id)
  assert.deepEqual([agentOf(mine), mine.flows], [undefined, ['cmd']])
  assert.deepEqual((await evs('tab.new', ws.id)).map(agentOf), [undefined, undefined], 'its setup and agent tabs: yours')

  // an agent's laki new (its tab the caller): the agent's, the workflow refused; its setup and agent tabs' too
  const two = await rig.rpc('wsNew', { project: p.id, preset: 'claude', prompt: 'x', name: 'two', caller: { ws: ws.id, tab: tab.id } })
  const [made] = await evs('workspace.new', two.id)
  assert.deepEqual([agentOf(made), made.flows], ['claude', []])
  assert.match(made.refused.join('\n'), /cmd: an agent sent the event, and it runs commands/)
  assert.deepEqual((await evs('tab.new', two.id)).map(agentOf), ['claude', 'claude'])

  // tabNew: from an agent's tab, MCP's from (its preset unknown), yours
  const before = (await evs('tab.new', ws.id)).length
  await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', caller: { ws: ws.id, tab: tab.id } })
  await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', from: ws.id })
  await rig.rpc('tabNew', { ws: ws.id, preset: 'claude' })
  assert.deepEqual((await evs('tab.new', ws.id)).slice(before).map(agentOf), ['claude', 'agent', undefined])
  // an RPC can't say an agent for itself away: tabNew's agent is the caller's
  await rig.rpc('tabNew', { ws: ws.id, preset: 'claude', caller: { ws: ws.id, tab: tab.id }, agent: '' })
  assert.equal(agentOf((await evs('tab.new', ws.id)).at(-1)), 'claude')

  // a race from an agent: each of its workspaces
  const race = await rig.rpc('wsFan', { project: p.id, prompt: 'y', name: 'race', presets: ['claude', 'codex'], caller: { ws: ws.id, tab: tab.id } })
  for (const w of race) assert.equal(agentOf((await evs('workspace.new', w.id))[0]), 'claude', w.id)

  // laki run, laki ship and laki archive from an agent's tab: their tabs' tab.new, ship.done and workspace.archived
  const me = { ws: ws.id, tab: tab.id }
  await rig.rpc('run', { ws: two.id, anyway: true, caller: me })
  writeFileSync(join(two.path, 'shipped.txt'), 'x\n') // something to ship
  await rig.rpc('ship', { ws: two.id, message: 'm', from: me })
  assert.deepEqual((await evs('tab.new', two.id)).slice(2).map((e: any) => agentOf(e)), ['claude', 'claude'], 'its run and ship tabs')
  const [shipped] = await until(() => evs('ship.done', two.id).then(l => l.length && l), 'ship.done')
  assert.equal(agentOf(shipped), 'claude')
  await rig.rpc('wsArchive', { id: two.id, from: me })
  assert.equal(agentOf((await evs('workspace.archived', two.id))[0]), 'claude')
  await rig.rpc('run', { ws: ws.id, anyway: true })
  assert.equal(agentOf((await evs('tab.new', ws.id)).at(-1)), undefined, 'yours')

  // MCP's laki_new_workspace outside a Laki tab (no LAKI_WORKSPACE): an agent's all the same
  const msgs = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 't', version: '1' } } },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'laki_new_workspace', arguments: { project: p.id, prompt: 'z', preset: 'claude', name: 'viamcp' } } },
  ]
  const r = await rig.cliIn(msgs.map(m => JSON.stringify(m)).join('\n') + '\n', 'mcp')
  assert.equal(r.code, 0, r.err)
  const viaMcp = (await rig.rpc('state')).workspaces.find((w: any) => w.id === 'viamcp' || w.name === 'viamcp')
  assert.ok(viaMcp, r.out)
  assert.equal(agentOf((await evs('workspace.new', viaMcp.id))[0]), 'agent')

  // a run an agent started: the worktree it makes and its agent block's tab are the agent's
  const run = await rig.rpc('flowStart', { workflow: 'wt', project: p.id, task: 'x', by: 'agent' })
  const rws = await until(async () => (await rig.rpc('flowGet', { id: run.id })).ws, "the run's worktree")
  const [byRun] = await until(() => evs('workspace.new', rws).then(l => l.length && l), 'its workspace.new')
  assert.deepEqual([agentOf(byRun), byRun.flows], ['agent', []])
  const [blockTab] = await until(() => evs('tab.new', rws).then(l => l.length && l), "its agent block's tab")
  assert.equal(agentOf(blockTab), 'agent')
})

// F60: a new file among a workspace's artifacts, once; 20 a scan; what was there as the daemon started is no news
test('events: artifact.new: once per new file; none for a rewrite, a restart, scratch/ or a hidden file; 30 at once: 20', async t => {
  const rig = await fresh(t, { env: { LAKI_PORT_SCAN_MS: '150' } }) // the scan the artifacts go with
  keeper(rig, 'arts', ['artifact.new'])
  await on(rig, 'arts')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'shell' }) // a tab: its storage folder is made for one
  const storage: string = await until(async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).storage, 'its storage folder')
  const at = (...s: string[]) => join(storage, ...s)
  const got = () => kept(rig, 'arts')
  const count = async () => (await rig.rpc('state')).workspaces.find((w: any) => w.id === ws.id).artifacts
  await rig.rpc('linkRm', { ws: ws.id, url: 'https://none.invalid' }) // answers after a scan: the daemon's first one only learns what's there
  mkdirSync(at('scratch'), { recursive: true })
  writeFileSync(at('scratch', 'gen.py'), 'x')
  writeFileSync(at('.hidden.md'), 'x')
  mkdirSync(at('reports'))
  writeFileSync(at('reports', 'Totals.PDF'), 'one')
  await until(() => got().length, 'its event')
  assert.deepEqual([got()[0].path, got()[0].kind, got()[0].ws.id], ['reports/Totals.PDF', 'pdf', ws.id])
  writeFileSync(at('reports', 'Totals.PDF'), 'two, longer')
  writeFileSync(at('notes'), 'x') // a file with no extension, after the rewrite: its event says the rewrite's scan is over
  await until(() => got().length > 1, 'the next one')
  assert.deepEqual(got().map(e => [e.path, e.kind]), [['reports/Totals.PDF', 'pdf'], ['notes', '']])
  // a restart: what's there already is no news, what comes after is
  await rig.stop()
  writeFileSync(at('while-off.md'), 'x')
  await rig.start()
  await until(async () => (await count()) === 3, 'scanned again')
  writeFileSync(at('after.md'), 'x')
  await until(() => got().length > 2, 'one after the restart')
  assert.equal(got()[2].path, 'after.md')
  // 30 at once (a folder moved in): 20 events, the rest in its log
  const from = join(rig.home, 'batch')
  mkdirSync(from)
  for (let i = 0; i < 30; i++) writeFileSync(join(from, `f${i}.csv`), 'x')
  renameSync(from, at('batch'))
  await until(() => got().length >= 23, '20 of them')
  await until(async () => (await count()) === 34, 'all counted')
  writeFileSync(at('last.md'), 'x')
  await until(() => got().some(e => e.path === 'last.md'), 'the one after')
  assert.equal(got().length, 24, '20 of the 30')
  assert.match(rig.out, /10 more new files, no event for them/)
  // its folder can't be read for a while (a disk away): the same files back are no news
  chmodSync(storage, 0)
  await until(async () => !(await count()), 'a scan that read nothing')
  chmodSync(storage, 0o755)
  await until(async () => (await count()) === 35, 'back')
  writeFileSync(at('one-more.md'), 'x')
  await until(() => got().some(e => e.path === 'one-more.md'), 'its event')
  assert.equal(got().length, 25)
})

// F73: a task an agent suggests, once; the same one again is no news
test('events: suggest.new: once per suggestion, with its workspace and whose it is', async t => {
  const rig = await fresh(t)
  keeper(rig, 'sug', ['suggest.new'])
  await on(rig, 'sug')
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude' })
  const tab = await rig.tab(ws.id)
  const add = (title: string, who: object = { ws: ws.id }) => rig.rpc('suggest', { title, why: 'it failed twice', prompt: 'x'.repeat(3000), ...who })
  const a = await add('Fix the flaky test')
  assert.equal((await add('fix the flaky  test')).again, true)
  const e = await until(() => kept(rig, 'sug')[0], 'its event')
  assert.deepEqual([e.id, e.title, e.why, e.prompt.length, e.ws.id, e.from], [a.id, 'Fix the flaky test', 'it failed twice', 2000, ws.id, undefined])
  // an agent's says so
  await add('Bump the lockfile', { from: { tab: tab.id } })
  const sent = (await rig.rpc('widgetEvents')).filter((x: any) => x.event === 'suggest.new').reverse()
  assert.deepEqual(sent.map((x: any) => [x.ws, x.from?.agent]), [[ws.id, undefined], [ws.id, tab.name]])
})

test('F136: turn.start as a turn begins, then its turn.done: its prompt cut, secrets out, none in Recording mode; no second one for Laki’s nudge or continue; a workflow on it runs once, its own agent’s turns start none', async t => {
  const rig = await fresh(t, { env: { LAKI_NUDGE_MS: '300', LAKI_CONTINUE_MS: '200', FAKE_PROMPT_EVENT: '1' } })
  await rig.rpc('settingsSet', { workflows: true, continueOnError: true })
  const p = await rig.rpc('projectAdd', { path: rig.repo })
  const ws = await rig.rpc('wsNew', { project: p.id, preset: 'claude', name: 'one' })
  const tab = (await rig.tab(ws.id)).id
  await until(async () => /> $/m.test(await rig.screen(tab)), 'the agent up')
  let after = 0
  const turn = async (text: string) => {
    after = (await rig.rpc('events', {})).next
    await rig.rpc('send', { target: tab, text })
    const got: any[] = []
    await until(async () => {
      const r = await rig.rpc('events', { after, wait: 1, type: ['turn.start', 'turn.done', 'turn.failed'] })
      after = r.next
      got.push(...r.events.filter((e: any) => e.ws.id === ws.id))
      return got.some(e => e.event === 'turn.done')
    }, `the turn of ${text.slice(0, 20)}`, 15_000)
    return got
  }
  const secret = ['sk', 'ant', 'api03', 'x'.repeat(40)].join('-')
  const [a, b] = await turn(`use ${secret} ${'word '.repeat(200)}`)
  assert.deepEqual([a.event, b.event, a.tab.id, a.tab.agent], ['turn.start', 'turn.done', tab, 'claude'])
  assert.ok(!a.prompt.includes(secret) && /^use \S+ word word/.test(a.prompt), a.prompt.slice(0, 80))
  assert.equal(a.prompt.length, 500)
  // Laki's nudge, and its continue after an API error: the same turn goes on
  assert.deepEqual((await turn('todo Fix it;Test it')).map(e => e.event), ['turn.start', 'turn.done'])
  assert.deepEqual((await turn('apierror please')).map(e => e.event), ['turn.start', 'turn.failed', 'turn.done'])
  // Recording mode: that it began, never its words
  await rig.rpc('wsSet', { id: ws.id, private: true })
  await rig.rpc('settingsSet', { recording: true })
  await rig.rpc('send', { target: tab, text: 'the launch date' })
  await until(async () => (t => t.status !== 'running' && /launch date/.test(t.last ?? ''))(await rig.tab(ws.id)), 'its turn over')
  await rig.rpc('settingsSet', { recording: false }) // as it was sent to extensions: heard again now it may be
  const [quiet] = (await rig.rpc('events', { after, type: 'turn.start' })).events
  assert.deepEqual([quiet.event, 'prompt' in quiet], ['turn.start', false])
  // a workflow on it: once, though its own agent begins a turn too
  await rig.rpc('flowSave', { id: 'began', text: '# began\nruns in: worktree · on: turn.start\n\n## start\nnext: a\n\n## a\nagent: claude\n> hello\nnext: e\nerror: e\n\n## e\nend: success\n' })
  await turn('go')
  const runs = async () => ((await rig.rpc('state')).flows ?? []).filter((r: any) => r.workflow === 'began')
  await until(async () => (l => l.length > 0 && l.every((r: any) => r.status === 'done'))(await runs()), 'its run over', 30_000)
  await sleep(500)
  assert.equal((await runs()).length, 1)
  assert.deepEqual((await rig.rpc('widgetEvents')).filter((e: any) => e.event === 'turn.start' && e.ws !== ws.id).map((e: any) => e.refused), [['began: its own run sent it']])
})
