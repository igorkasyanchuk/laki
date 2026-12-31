// Extensions' logs: off by default; on for all (Settings) or one (Keep a log); Laki's lines, runs and stderr with their
// levels, masked; laki widget log / logs (-f); rotated; kept through the trash, not by a remix; the user's switch only
import { strict as assert } from 'node:assert'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { viewOf } from '../src/shared/widget.ts'
import { fresh, until, sleep, shared } from './helpers.ts'

const world = shared() // one daemon for this file's tests (helpers.ts shared)

const make = (rig: any, id: string, m: object) => {
  mkdirSync(join(rig.data, 'widgets', id), { recursive: true })
  writeFileSync(join(rig.data, 'widgets', id, 'widget.json'), JSON.stringify(m))
}
// a read has the lines not written yet too (widgetLogs.ts readLog): none waited for
const logs = (rig: any, id: string, o: object = {}) => rig.rpc('widgetLogs', { id, ...o })

test('logs: nothing while off; Laki’s lines, a run’s line and its stderr with their levels, once on for all or for one', async t => {
  const rig = await world(t)
  make(rig, 'x', { name: 'X', fetch: 'echo "warn: careful" >&2; echo "plain line" >&2; echo "error: it broke" >&2; echo \'{"n": 1}\'', actions: { go: 'echo "debug: going" >&2; echo done' } })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'x', on: true })
  const run = () => until(async () => (await rig.rpc('widgetRun', { id: 'x' })).ok, 'a run of its own') // turning it on fetches (settings): "already fetching" until that's over
  await run()
  let r = await logs(rig, 'x')
  assert.deepEqual([r.on, r.lines], [false, []])
  assert.ok(!existsSync(join(rig.data, 'widget-data', 'x.log')), 'no file while off')
  assert.equal((await rig.rpc('state')).widgets.find((w: any) => w.id === 'x').log, undefined)

  // for every extension (Settings)
  await rig.rpc('settingsSet', { widgetLogs: true })
  await run()
  r = await logs(rig, 'x')
  assert.equal(r.on, true)
  const seen = r.lines.map((l: any) => `${l.level} ${l.src} ${l.text}`)
  assert.ok(seen.some((l: string) => /^info laki fetch \(manual\): echo/.test(l)), seen.join('\n'))
  assert.ok(seen.includes('warn fetch careful'), 'a line’s prefix is its level, taken off')
  assert.ok(seen.includes('info fetch plain line'))
  assert.ok(seen.includes('error fetch it broke'))
  assert.ok(seen.some((l: string) => /^info fetch ran \(manual\) in \d+ ms, exit 0, \d+ B$/.test(l)), 'the run’s line, at its end')
  assert.ok(seen.findIndex((l: string) => l.endsWith('it broke')) < seen.findIndex((l: string) => /ran \(manual\)/.test(l)), 'stderr before the run’s line')
  const ns = r.lines.map((l: any) => l.n)
  assert.deepEqual(ns, [...ns].sort((a, b) => a - b))
  await until(() => existsSync(join(rig.data, 'widget-data', 'x.log')), 'its file, at the next write (a batch every 500 ms)')
  assert.equal((statSync(join(rig.data, 'widget-data', 'x.log')).mode & 0o777).toString(8), '600')
  const v = (await rig.rpc('state')).widgets.find((w: any) => w.id === 'x')
  assert.equal(v.log, true)
  assert.ok(v.logErr > 0, 'an error line: Settings’ red tag')

  // from a cursor, a level, a source
  const next = r.next
  await rig.rpc('widgetAction', { id: 'x', action: 'go' })
  r = await logs(rig, 'x', { since: next })
  assert.ok(r.lines.every((l: any) => l.n > next))
  assert.ok(r.lines.some((l: any) => l.src === 'action:go' && l.level === 'debug' && l.text === 'going'))
  assert.deepEqual([...new Set((await logs(rig, 'x', { level: 'warn' })).lines.map((l: any) => l.level))].sort(), ['error', 'warn'])
  assert.ok((await logs(rig, 'x', { src: 'action' })).lines.every((l: any) => l.src === 'action:go'))

  // Settings off: this one only with its own switch; an agent can't set it
  await rig.rpc('settingsSet', { widgetLogs: false })
  assert.equal((await logs(rig, 'x')).on, false)
  await assert.rejects(rig.rpc('widgetSet', { id: 'x', log: true, agent: true }), /only you can change whether it keeps a log/)
  await rig.rpc('widgetSet', { id: 'x', log: true })
  const v2 = (await rig.rpc('state')).widgets.find((w: any) => w.id === 'x')
  assert.deepEqual([v2.log, v2.keepLog], [true, true])
  const before = (await logs(rig, 'x')).next
  await rig.rpc('widgetRun', { id: 'x' })
  assert.ok((await logs(rig, 'x', { since: before })).lines.length > 0)
  // off: the file stays until Clear
  await rig.rpc('widgetSet', { id: 'x', log: false })
  r = await logs(rig, 'x')
  assert.equal(r.on, false)
  assert.ok(r.lines.length > 0, 'kept')
  await rig.rpc('widgetLogClear', { id: 'x' })
  assert.deepEqual((await logs(rig, 'x')).lines, [])
})

test('logs: laki widget log (exit 0 while off), a secret masked, laki widget logs -f, rotation, the trash, a remix', async t => {
  const rig = await fresh(t, { env: { LAKI_WIDGET_LOG_MAX: '4000', LAKI_WIDGET_LOG_MS: '30' } })
  make(rig, 'y', { name: 'Y', config: { token: { type: 'secret' }, api_key: 'zzzz9999', who: 'me' }, fetch: 'echo "using $WIDGET_TOKEN and $WIDGET_API_KEY for $WIDGET_WHO" >&2; echo {}' })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'y', on: true, config: { token: 'abcd1234' } })

  // off: nothing, and fine for a script
  let c = await rig.cli('widget', 'log', 'y', 'hello')
  assert.equal(c.code, 0, c.err)
  assert.deepEqual((await logs(rig, 'y')).lines, [])

  await rig.rpc('widgetSet', { id: 'y', log: true })
  c = await rig.cli('widget', 'log', 'y', '--level', 'warn', 'disk', 'nearly', 'full')
  assert.equal(c.code, 0, c.err)
  await rig.rpc('widgetRun', { id: 'y' })
  const r = await logs(rig, 'y')
  assert.ok(r.lines.some((l: any) => l.src === 'cli' && l.level === 'warn' && l.text === 'disk nearly full'))
  const line = r.lines.find((l: any) => /^using/.test(l.text))
  assert.equal(line.text, 'using •••• and •••• for me', 'a secret, and a setting named like one, masked')
  assert.ok(!JSON.stringify(r).includes('abcd1234'))

  // laki widget logs: the last lines; -f follows
  const ls = await rig.cli('widget', 'logs', 'y', '-n', '2')
  assert.equal(ls.code, 0, ls.err)
  assert.equal(ls.out.trim().split('\n').length, 2)
  const root = fileURLToPath(new URL('..', import.meta.url))
  const f = spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', join(root, 'src/cli/main.ts'), 'widget', 'logs', 'y', '-f'], { env: rig.env })
  t.after(() => f.kill())
  let out = ''
  f.stdout.on('data', d => (out += d))
  await until(() => out.includes('disk nearly full'), 'the last lines first')
  await rig.cli('widget', 'log', 'y', 'a new line')
  await until(() => out.includes('a new line'), '-f gets the new line')
  f.kill()

  // past LOG_MAX: <id>.log.1 and <id>.log, two at most; read across both, in order
  for (let i = 0; i < 6; i++) {
    await rig.rpc('widgetLog', { id: 'y', text: `line ${i} ${'x'.repeat(1900)}` }) // two a file: rotated more than once
    await sleep(80) // a flush between lines (LAKI_WIDGET_LOG_MS: 30): two a file, rotated more than once
  }
  const files = readdirSync(join(rig.data, 'widget-data')).filter(n => n.startsWith('y.log'))
  assert.deepEqual(files.sort(), ['y.log', 'y.log.1'])
  const all = (await logs(rig, 'y')).lines
  assert.ok(all.some((l: any) => l.text.startsWith('line 5')))
  assert.ok(!all.some((l: any) => l.text.startsWith('a new line')), 'the oldest went')

  // deleted: the log goes to the trash with it, and comes back; a remix starts without one
  const del = await rig.rpc('widgetRm', { id: 'y' })
  assert.ok(!existsSync(join(rig.data, 'widget-data', 'y.log')))
  await rig.rpc('widgetRestore', { trash: del.trash })
  assert.ok((await logs(rig, 'y')).lines.some((l: any) => l.text.startsWith('line 5')))
  const rx = await rig.rpc('widgetRemix', { id: 'y' })
  assert.deepEqual((await logs(rig, rx.id)).lines, [])
})

test("a secret is masked where a failing fetch's words show: its error and its run's stderr", async t => {
  const rig = await world(t)
  make(rig, 's', { name: 'S', config: { token: { type: 'secret' } }, fetch: 'echo "warn: using $WIDGET_TOKEN" >&2; [ -n "$OK" ] && echo {} || { echo "401 for $WIDGET_TOKEN" >&2; exit 1; }' })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 's', on: true, config: { token: 'sk-live-abcd1234' } })
  await until(async () => (x => x.error && !x.running)((await rig.rpc('state')).widgets.find((x: any) => x.id === 's')), 'its first fetch failed')
  const r = await rig.rpc('widgetRun', { id: 's' })
  assert.equal(r.error, '401 for ••••')
  const w = (await rig.rpc('state')).widgets.find((x: any) => x.id === 's')
  assert.equal(w.error, '401 for ••••')
  const run = (await rig.rpc('widgetRuns', { id: 's' })).runs[0]
  assert.deepEqual([run.error, run.stderr], ['401 for ••••', 'warn: using ••••\n401 for ••••'])
  assert.doesNotMatch(JSON.stringify(await rig.rpc('state')), /abcd1234/)
})

test("an extension run's gh calls: counted in its log line and Runs; GitHub's rate limit says how many gh calls Laki made", async t => {
  const rig = await world(t)
  make(rig, 'g', { name: 'G', fetch: 'gh api user >/dev/null; gh api user >/dev/null; echo \'{"n": 1}\'', actions: { limited: 'gh pr view x', none: 'echo hi' } })
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'g', on: true })
  await rig.rpc('settingsSet', { widgetLogs: true })
  await until(async () => (await rig.rpc('widgetRun', { id: 'g' })).ok, 'a run of its own') // turning it on fetches: "already fetching" until that's over
  let seen = (await logs(rig, 'g')).lines.map((l: any) => `${l.level} ${l.src} ${l.text}`)
  assert.ok(seen.some((l: string) => /^info fetch ran \(\w+\) in \d+ ms, exit 0, \d+ B, gh 2×$/.test(l)), seen.join('\n'))
  assert.equal((await rig.rpc('widgetRuns', { id: 'g' })).runs.find((r: any) => !r.action).gh, 2)
  await rig.rpc('widgetAction', { id: 'g', action: 'none' }) // no gh: nothing said (a fetch may follow it)
  assert.equal((await rig.rpc('widgetRuns', { id: 'g' })).runs.find((r: any) => r.action === 'none').gh, undefined)
  // gh turned away: the run's error, then how many Laki itself asked
  mkdirSync(rig.env.FAKE_GH, { recursive: true })
  writeFileSync(join(rig.env.FAKE_GH, 'pr.json'), 'GraphQL: API rate limit already exceeded for user ID 1.')
  await rig.rpc('widgetAction', { id: 'g', action: 'limited' })
  seen = (await logs(rig, 'g')).lines.map((l: any) => `${l.level} ${l.src} ${l.text}`)
  assert.ok(seen.some((l: string) => /^error action:limited failed \(action:limited\) in \d+ ms, exit 1, 0 B, gh 1×, rate-limit: GraphQL: API rate limit/.test(l)), seen.join('\n'))
  assert.ok(seen.some((l: string) => /^warn action:limited GitHub's rate limit: one quota for every gh of yours\. Laki's own gh calls: \d+ since \d\d:\d\d/.test(l)), seen.join('\n'))
})

test('F261: a JS page’s error: its tile’s and Check’s with the log off, its log’s with it on, by widget.html’s own line; gone as its files are read again, or it loads fine', async t => {
  const rig = await world(t)
  const html = '<p>shared</p>\n<template full>\n<div id="a"></div>\n<script>\nlaki.nope()\n</script>\n</template>\n<template preview><b>x</b></template>\n'
  make(rig, 'paged', { name: 'Paged', fetch: "echo '{}'" })
  writeFileSync(join(rig.data, 'widgets', 'paged', 'widget.html'), html)
  await rig.rpc('widgetReload')
  await rig.rpc('widgetSet', { id: 'paged', on: true })
  const err = async () => (await rig.rpc('state')).widgets.find((w: { id: string }) => w.id === 'paged').pageErr
  // the full view's page: the shared part, then its own; its 6th line is widget.html's 5th
  const own = viewOf(html, true)!.split('\n').indexOf('laki.nope()') + 1
  const post = (o: object = {}) => rig.rpc('widgetLog', { id: 'paged', src: 'page', level: 'error', text: 'TypeError: laki.nope is not a function', line: own, col: 6, full: true, ...o })
  assert.equal(await err(), undefined)
  await post()
  assert.equal(await err(), 'TypeError: laki.nope is not a function (widget.html:5:6)')
  assert.deepEqual((await logs(rig, 'paged')).lines.filter((l: { src: string }) => l.src === 'page'), [], 'its log is off')
  const said = (await rig.rpc('widgetCheck', { id: 'paged', run: false })).problems.filter((p: { level: string }) => p.level === 'error')
  assert.deepEqual(said.map((p: { text: string }) => p.text), ['its page, as it ran: TypeError: laki.nope is not a function (widget.html:5:6)'])
  // the other view loaded fine: not this one's word; this one: gone
  await rig.rpc('widgetLog', { id: 'paged', src: 'page', fine: true, full: false })
  assert.ok(await err())
  await rig.rpc('widgetLog', { id: 'paged', src: 'page', fine: true, full: true })
  assert.equal(await err(), undefined)
  // a page's own laki.log("error: …") is no script error
  await rig.rpc('widgetLog', { id: 'paged', src: 'page', text: 'error: mine' })
  assert.equal(await err(), undefined)
  await rig.rpc('widgetSet', { id: 'paged', log: true })
  await post({ line: 900 })
  assert.match(await err(), /\(line 900 of its page\)$/)
  assert.ok((await logs(rig, 'paged')).lines.some((l: { src: string; level: string; text: string }) => l.src === 'page' && l.level === 'error' && /line 900/.test(l.text)))
  writeFileSync(join(rig.data, 'widgets', 'paged', 'widget.html'), html.replace('laki.nope()', ''))
  await rig.rpc('widgetReload')
  assert.equal(await err(), undefined, 'written again')
})
